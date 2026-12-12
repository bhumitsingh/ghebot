import { describe, expect, it } from 'vitest';
import { toAnthropicMessages } from '../src/main/providers/anthropic';
import { parseArgs, toOpenAIMessages } from '../src/main/providers/openai-compatible';
import { readSse } from '../src/main/providers/types';
import type { ChatMessage } from '../src/shared/types';

const history: ChatMessage[] = [
  { id: '1', role: 'user', content: 'list files' },
  { id: '2', role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'read_file', args: { path: 'a.txt' } }] },
  { id: '3', role: 'tool', content: 'hello', toolCallId: 'c1' },
  { id: '4', role: 'assistant', content: 'It says hello.' },
];

describe('toOpenAIMessages', () => {
  it('maps tool calls and tool results to the chat-completions shape', () => {
    const out = toOpenAIMessages('be nice', history) as Array<Record<string, unknown>>;
    expect(out[0]).toEqual({ role: 'system', content: 'be nice' });
    expect(out[2]).toMatchObject({ role: 'assistant', tool_calls: [{ id: 'c1', function: { name: 'read_file' } }] });
    expect(out[3]).toEqual({ role: 'tool', tool_call_id: 'c1', content: 'hello' });
  });
});

describe('toAnthropicMessages', () => {
  it('merges consecutive tool results into one user message', () => {
    const messages: ChatMessage[] = [
      { id: 'a', role: 'assistant', content: '', toolCalls: [{ id: 'x', name: 'f', args: {} }, { id: 'y', name: 'g', args: {} }] },
      { id: 'b', role: 'tool', content: 'r1', toolCallId: 'x' },
      { id: 'c', role: 'tool', content: 'r2', toolCallId: 'y', isError: true },
    ];
    const out = toAnthropicMessages(messages);
    expect(out).toHaveLength(2);
    expect(out[1].role).toBe('user');
    expect(out[1].content).toEqual([
      { type: 'tool_result', tool_use_id: 'x', content: 'r1' },
      { type: 'tool_result', tool_use_id: 'y', content: 'r2', is_error: true },
    ]);
  });
});

describe('parseArgs', () => {
  it('parses objects, treats empty input as empty, and keeps broken JSON visible', () => {
    expect(parseArgs('{"path":"a"}')).toEqual({ path: 'a' });
    expect(parseArgs('')).toEqual({});
    expect(parseArgs('[1]')).toEqual({});
    expect(parseArgs('{"path":')).toHaveProperty('__parseError');
  });
});

describe('readSse', () => {
  it('yields data payloads even when events are split across chunks', async () => {
    const encoder = new TextEncoder();
    const chunks = ['data: {"a":1}\n', '\ndata: {"b"', ':2}\n\ndata: [DONE]\n\n'];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
    const seen: string[] = [];
    for await (const data of readSse(body)) seen.push(data);
    expect(seen).toEqual(['{"a":1}', '{"b":2}', '[DONE]']);
  });
});
