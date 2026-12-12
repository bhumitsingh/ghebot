import type { ChatMessage, ToolCall } from '../../shared/types';
import { ProviderError, readSse, type ModelProvider, type StreamEvent, type StreamRequest } from './types';
import { parseArgs } from './openai-compatible';

type AnthropicBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

/**
 * Converts canonical history to Anthropic's Messages format. Consecutive tool
 * results are merged into one user message, as the API requires.
 */
export function toAnthropicMessages(messages: ChatMessage[]): Array<{ role: 'user' | 'assistant'; content: AnthropicBlock[] }> {
  const out: Array<{ role: 'user' | 'assistant'; content: AnthropicBlock[] }> = [];
  for (const message of messages) {
    if (message.role === 'tool') {
      const block: AnthropicBlock = {
        type: 'tool_result',
        tool_use_id: message.toolCallId ?? '',
        content: message.content,
        ...(message.isError ? { is_error: true } : {}),
      };
      const last = out.at(-1);
      if (last?.role === 'user' && last.content.every((item) => item.type === 'tool_result')) {
        last.content.push(block);
      } else {
        out.push({ role: 'user', content: [block] });
      }
    } else if (message.role === 'assistant') {
      const content: AnthropicBlock[] = [];
      if (message.content) content.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.args });
      }
      if (content.length) out.push({ role: 'assistant', content });
    } else {
      out.push({ role: 'user', content: [{ type: 'text', text: message.content }] });
    }
  }
  return out;
}

export class AnthropicProvider implements ModelProvider {
  readonly id = 'anthropic';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  async *stream(request: StreamRequest): AsyncGenerator<StreamEvent> {
    const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/messages`, {
      method: 'POST',
      signal: request.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: request.model,
        max_tokens: 4096,
        stream: true,
        system: request.system || undefined,
        messages: toAnthropicMessages(request.messages),
        tools: request.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.parameters,
        })),
      }),
    });
    if (!response.ok || !response.body) {
      throw new ProviderError(`Model request failed (${response.status}): ${await response.text()}`, response.status);
    }

    // Tool input streams as JSON fragments keyed by content-block index.
    const toolBlocks = new Map<number, { id: string; name: string; json: string }>();
    // Input tokens arrive with message_start, output tokens with message_delta.
    let inputTokens = 0;
    for await (const data of readSse(response.body)) {
      const event = JSON.parse(data) as {
        type: string;
        index?: number;
        message?: { usage?: { input_tokens?: number } };
        usage?: { output_tokens?: number };
        content_block?: { type: string; id?: string; name?: string };
        delta?: { type: string; text?: string; partial_json?: string };
      };
      if (event.type === 'message_start') {
        inputTokens = event.message?.usage?.input_tokens ?? 0;
      } else if (event.type === 'message_delta' && event.usage) {
        yield { type: 'usage', input: inputTokens, output: event.usage.output_tokens ?? 0 };
      } else if (event.type === 'content_block_start' && event.content_block?.type === 'tool_use' && event.index !== undefined) {
        toolBlocks.set(event.index, {
          id: event.content_block.id ?? '',
          name: event.content_block.name ?? '',
          json: '',
        });
      } else if (event.type === 'content_block_delta' && event.delta) {
        if (event.delta.type === 'text_delta' && event.delta.text) {
          yield { type: 'text', delta: event.delta.text };
        } else if (event.delta.type === 'input_json_delta' && event.index !== undefined) {
          const block = toolBlocks.get(event.index);
          if (block) block.json += event.delta.partial_json ?? '';
        }
      } else if (event.type === 'content_block_stop' && event.index !== undefined) {
        const block = toolBlocks.get(event.index);
        if (block) {
          const call: ToolCall = { id: block.id, name: block.name, args: parseArgs(block.json) };
          toolBlocks.delete(event.index);
          yield { type: 'tool_call', call };
        }
      }
    }
    yield { type: 'done' };
  }
}
