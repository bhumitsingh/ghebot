import type { ChatMessage, ToolCall } from '../../shared/types';
import { ProviderError, readSse, type ModelProvider, type StreamEvent, type StreamRequest } from './types';

interface OpenAIToolCallDelta {
  index: number;
  id?: string;
  function?: { name?: string; arguments?: string };
}

interface OpenAIChunk {
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  choices?: Array<{
    delta?: { content?: string | null; tool_calls?: OpenAIToolCallDelta[] };
    finish_reason?: string | null;
  }>;
}

/** Converts canonical history to the OpenAI chat-completions message format. */
export function toOpenAIMessages(system: string, messages: ChatMessage[]): unknown[] {
  const out: unknown[] = [];
  if (system) out.push({ role: 'system', content: system });
  for (const message of messages) {
    if (message.role === 'tool') {
      out.push({ role: 'tool', tool_call_id: message.toolCallId, content: message.content });
    } else if (message.role === 'assistant' && message.toolCalls?.length) {
      out.push({
        role: 'assistant',
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.args) },
        })),
      });
    } else {
      out.push({ role: message.role, content: message.content });
    }
  }
  return out;
}

/**
 * Works with any server that speaks the OpenAI chat-completions API:
 * NVIDIA NIM, OpenAI, xAI, OpenRouter, vLLM, Ollama and similar.
 */
export class OpenAICompatibleProvider implements ModelProvider {
  readonly id = 'openai-compatible';

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string | undefined,
  ) {}

  async *stream(request: StreamRequest): AsyncGenerator<StreamEvent> {
    const send = (includeUsage: boolean) =>
      fetch(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        signal: request.signal,
        headers: {
          'content-type': 'application/json',
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: request.model,
          stream: true,
          // Ask for token counts in the last chunk. Some servers reject the option, so it is retried without.
          ...(includeUsage ? { stream_options: { include_usage: true } } : {}),
          messages: toOpenAIMessages(request.system, request.messages),
          ...(request.tools.length
            ? {
                tools: request.tools.map((tool) => ({
                  type: 'function',
                  function: { name: tool.name, description: tool.description, parameters: tool.parameters },
                })),
              }
            : {}),
        }),
      });
    let response = await send(true);
    if (response.status === 400 && /stream_options/i.test(await response.clone().text())) response = await send(false);
    if (!response.ok || !response.body) {
      throw new ProviderError(`Model request failed (${response.status}): ${await response.text()}`, response.status);
    }

    const pending = new Map<number, { id: string; name: string; args: string }>();
    for await (const data of readSse(response.body)) {
      if (data === '[DONE]') break;
      const chunk = JSON.parse(data) as OpenAIChunk;
      if (chunk.usage) yield { type: 'usage', input: chunk.usage.prompt_tokens ?? 0, output: chunk.usage.completion_tokens ?? 0 };
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      if (choice.delta?.content) yield { type: 'text', delta: choice.delta.content };
      for (const delta of choice.delta?.tool_calls ?? []) {
        const entry = pending.get(delta.index) ?? { id: '', name: '', args: '' };
        if (delta.id) entry.id = delta.id;
        if (delta.function?.name) entry.name += delta.function.name;
        if (delta.function?.arguments) entry.args += delta.function.arguments;
        pending.set(delta.index, entry);
      }
    }

    for (const entry of [...pending.entries()].sort(([a], [b]) => a - b).map(([, value]) => value)) {
      const call: ToolCall = {
        id: entry.id || `call_${crypto.randomUUID()}`,
        name: entry.name,
        args: parseArgs(entry.args),
      };
      yield { type: 'tool_call', call };
    }
    yield { type: 'done' };
  }

  async transcribe(audio: Uint8Array, mimeType: string, model: string): Promise<string> {
    const form = new FormData();
    const bytes = new ArrayBuffer(audio.byteLength);
    new Uint8Array(bytes).set(audio);
    form.append('file', new Blob([bytes], { type: mimeType }), `speech.${mimeType.includes('ogg') ? 'ogg' : 'webm'}`);
    form.append('model', model);
    const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/audio/transcriptions`, {
      method: 'POST',
      headers: this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {},
      body: form,
    });
    if (!response.ok) {
      throw new ProviderError(`Transcription failed (${response.status}): ${await response.text()}`, response.status);
    }
    const body = (await response.json()) as { text?: string };
    return body.text ?? '';
  }
}

/** Tool arguments arrive as a JSON string; an empty or broken string becomes an empty object. */
export function parseArgs(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return { __parseError: raw };
  }
}
