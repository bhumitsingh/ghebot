import { describe, expect, it } from 'vitest';
import { cleanEmoji } from '../src/shared/reactions';
import { createReactTool } from '../src/main/tools/react';
import { decide } from '../src/main/tools/policy';
import type { Conversation } from '../src/shared/types';

const ctx = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };

function chat(): Conversation {
  return {
    id: 'c1',
    title: 'Bot',
    createdAt: 0,
    updatedAt: 0,
    messages: [
      { id: 'u1', role: 'user', content: 'first' },
      { id: 'a1', role: 'assistant', content: 'ok' },
      { id: 'u2', role: 'user', content: 'we shipped it!' },
    ],
  };
}

describe('emoji check', () => {
  it('accepts single emoji, skin tones and joined sequences', () => {
    expect(cleanEmoji('🔥')).toBe('🔥');
    expect(cleanEmoji(' 👍🏽 ')).toBe('👍🏽');
    expect(cleanEmoji('👩‍💻')).toBe('👩‍💻');
  });

  it('refuses text, numbers, long strings and markup', () => {
    for (const value of ['', 'ok', 'fire 🔥', '123', '🔥'.repeat(9), '<b>', 42, null]) expect(cleanEmoji(value), String(value)).toBeUndefined();
  });
});

describe('react tool', () => {
  it("puts the emoji on the user's latest message and reports it", async () => {
    const conversation = chat();
    const seen: Array<[string, string]> = [];
    const tool = createReactTool(conversation, (id, emoji) => seen.push([id, emoji]));
    await tool.run({ emoji: '🚀' }, ctx);
    expect(conversation.messages[2].reaction).toBe('🚀');
    expect(conversation.messages[0].reaction).toBeUndefined();
    expect(seen).toEqual([['u2', '🚀']]);
  });

  it('allows only one reaction per message', async () => {
    const tool = createReactTool(chat(), () => undefined);
    const conversation = chat();
    const once = createReactTool(conversation, () => undefined);
    await once.run({ emoji: '🎉' }, ctx);
    await expect(once.run({ emoji: '🔥' }, ctx)).rejects.toThrow('already reacted');
    expect(conversation.messages[2].reaction).toBe('🎉');
    await expect(tool.run({ emoji: 'great' }, ctx)).rejects.toThrow('single emoji');
  });

  it('needs no approval and is never refused by read-only mode', () => {
    const tool = createReactTool(chat(), () => undefined);
    expect(tool.requiresApproval).toBe(false);
    expect(decide('react', { emoji: '🔥' }, 'read-only', [], new Set(), tool.requiresApproval)).toEqual({ action: 'run' });
  });
});
