import { describe, expect, it } from 'vitest';
import { previewOf } from '../src/shared/preview';

describe('previewOf', () => {
  it('uses the newest user or assistant text, flattened to one line', () => {
    expect(
      previewOf([
        { id: '1', role: 'user', content: 'first' },
        { id: '2', role: 'assistant', content: 'line one\n\n  line two' },
        { id: '3', role: 'tool', content: 'tool output', toolCallId: 'x' },
      ]),
    ).toBe('line one line two');
  });

  it('describes a tool-only assistant turn', () => {
    expect(previewOf([{ id: '1', role: 'assistant', content: '', toolCalls: [{ id: 'x', name: 'read_file', args: {} }] }])).toBe('Used read_file');
  });

  it('handles an empty chat', () => {
    expect(previewOf([])).toBe('No messages yet');
  });
});
