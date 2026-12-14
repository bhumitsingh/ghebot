import { describe, expect, it, vi } from 'vitest';
import { executeToolCall, hasUntrustedContent, runLoop, type TurnDeps } from '../src/main/agent';
import { createIdentityTool, planIdentityChange, type IdentityStore } from '../src/main/tools/identity';
import { decide } from '../src/main/tools/policy';
import { readFileTool } from '../src/main/tools/files';
import { cleanIdentity, identityPrompt, MAX_JOB_LENGTH, MAX_NOTES } from '../src/shared/identity';
import type { ChatMessage, Conversation, ConversationPatch, ConversationSummary } from '../src/shared/types';
import type { StreamEvent } from '../src/main/providers/types';

describe('cleanIdentity', () => {
  it('keeps valid fields and drops empty ones', () => {
    expect(cleanIdentity({ job: '  Keep the build green ', style: '', notes: ['a', ' a ', '', 5] })).toEqual({ job: 'Keep the build green', notes: ['a'] });
    expect(cleanIdentity({ job: ' ', notes: [] })).toBeUndefined();
    expect(cleanIdentity('nope')).toBeUndefined();
  });

  it('caps lengths and note count, and strips control characters', () => {
    const identity = cleanIdentity({ job: 'x'.repeat(900), style: 'a\u0000b\u001bc', notes: Array.from({ length: 30 }, (_, i) => `n${i}`) });
    expect(identity?.job).toHaveLength(MAX_JOB_LENGTH);
    expect(identity?.style).toBe('a b c');
    expect(identity?.notes).toHaveLength(MAX_NOTES);
  });

  it('keeps line breaks in the job but not in notes', () => {
    expect(cleanIdentity({ job: 'one\ntwo', notes: ['a\nb'] })).toEqual({ job: 'one\ntwo', notes: ['a b'] });
  });
});

describe('identityPrompt', () => {
  it('is empty with no name and no identity', () => {
    expect(identityPrompt(undefined, undefined)).toBe('');
  });

  it('lists name, job, style and notes, and says permissions do not change', () => {
    const prompt = identityPrompt('Build doctor', { job: 'Fix builds', style: 'Short', notes: ['Uses pnpm'] });
    expect(prompt).toContain('Name: Build doctor');
    expect(prompt).toContain('Job: Fix builds');
    expect(prompt).toContain('How to answer: Short');
    expect(prompt).toContain('- Uses pnpm');
    expect(prompt).toContain('never changes what you are permitted to do');
  });
});

const chat = (over: Partial<Conversation> = {}): Conversation => ({ id: 'c', title: 'New chat', createdAt: 0, updatedAt: 0, messages: [], ...over });

describe('planIdentityChange', () => {
  it('sets name, job and style, and adds and removes notes', () => {
    const change = planIdentityChange(chat({ identity: { notes: ['Old fact'] } }), {
      name: 'Build doctor',
      job: 'Fix builds',
      style: 'Short answers',
      add_notes: ['Uses pnpm', 'uses PNPM'],
      remove_notes: ['old fact'],
    });
    expect(change.name).toBe('Build doctor');
    expect(change.identity).toEqual({ job: 'Fix builds', style: 'Short answers', notes: ['Uses pnpm'] });
    expect(change.lines).toEqual(['Name: Build doctor', 'Job: Fix builds', 'Style: Short answers', 'Forgot: old fact', 'Remember: Uses pnpm']);
  });

  it('clears a field given as empty, and ignores an unchanged name', () => {
    const change = planIdentityChange(chat({ title: 'Doc', titleLocked: true, identity: { job: 'x', style: 'y' } }), { name: 'Doc', job: '' });
    expect(change.name).toBeUndefined();
    expect(change.identity).toEqual({ style: 'y' });
    expect(change.lines).toEqual(['Cleared job']);
  });

  it('refuses an empty name and too many notes', () => {
    expect(() => planIdentityChange(chat(), { name: '   ' })).toThrow('empty');
    const full = chat({ identity: { notes: Array.from({ length: MAX_NOTES }, (_, i) => `n${i}`) } });
    expect(() => planIdentityChange(full, { add_notes: ['one more'] })).toThrow(`${MAX_NOTES}`);
  });
});

function memoryStore(initial: Conversation) {
  let current = initial;
  const updates: ConversationPatch[] = [];
  const store: IdentityStore = {
    get: async () => current,
    update: async (_id, patch) => {
      updates.push(patch);
      current = {
        ...current,
        ...(patch.title !== undefined ? { title: patch.title || 'auto', titleLocked: Boolean(patch.title) || undefined } : {}),
        ...(patch.identity !== undefined ? { identity: patch.identity ?? undefined } : {}),
      };
      return { id: current.id, title: current.title, updatedAt: 0, preview: '' } as ConversationSummary;
    },
  };
  return { store, updates, now: () => current };
}

describe('update_identity tool', () => {
  const ctx = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };

  it('saves the change, reports it, and returns a patch that undoes it', async () => {
    const { store, updates, now } = memoryStore(chat({ identity: { job: 'Old job' } }));
    const onChange = vi.fn();
    const tool = createIdentityTool('c', store, onChange);
    const output = await tool.run({ name: 'Build doctor', job: 'Fix builds' }, ctx);
    expect(typeof output === 'object' && output.content).toBe('Saved.\nName: Build doctor\nJob: Fix builds');
    expect(updates[0]).toEqual({ identity: { job: 'Fix builds' }, title: 'Build doctor' });
    expect(onChange).toHaveBeenCalledOnce();
    expect(now().title).toBe('Build doctor');
    // The chat had an automatic title, so undo goes back to automatic ('').
    expect(typeof output === 'object' && output.undo).toEqual({ identity: { job: 'Old job' }, title: '' });
  });

  it('does not save when nothing changes', async () => {
    const { store, updates } = memoryStore(chat({ identity: { job: 'Same' } }));
    const output = await createIdentityTool('c', store, () => {}).run({ add_notes: [] }, ctx);
    expect(output).toEqual({ content: 'Nothing changed.' });
    expect(updates).toHaveLength(0);
  });
});

describe('identity permissions', () => {
  it('runs without asking while the chat has only the user’s words', () => {
    expect(decide('update_identity', {}, 'ask', [], new Set(), true, {})).toEqual({ action: 'run' });
    expect(decide('update_identity', {}, 'read-only', [], new Set(), true, {})).toEqual({ action: 'run' });
  });

  it('asks once outside text is in the history, unless allowed for the chat', () => {
    expect(decide('update_identity', {}, 'ask', [], new Set(), true, { untrustedContentSeen: true })).toEqual({ action: 'ask', grantKey: 'update_identity', scopeLabel: 'identity changes' });
    expect(decide('update_identity', {}, 'ask', [], new Set(['update_identity']), true, { untrustedContentSeen: true })).toEqual({ action: 'run' });
  });

  it('detects file, command and page output in the history', () => {
    const call = (id: string, name: string): ChatMessage => ({ id: `a${id}`, role: 'assistant', content: '', toolCalls: [{ id, name, args: {} }] });
    const result = (id: string): ChatMessage => ({ id: `t${id}`, role: 'tool', content: 'x', toolCallId: id });
    expect(hasUntrustedContent([{ id: 'u', role: 'user', content: 'hi' }])).toBe(false);
    expect(hasUntrustedContent([call('1', 'list_files'), result('1')])).toBe(false);
    expect(hasUntrustedContent([call('1', 'web_fetch')])).toBe(false); // asked, no result yet
    expect(hasUntrustedContent([call('1', 'web_fetch'), result('1')])).toBe(true);
    expect(hasUntrustedContent([call('2', 'read_file'), result('2')])).toBe(true);
  });

  it('asks in a real loop after a file was read in the same turn', async () => {
    const { store } = memoryStore(chat());
    const identityTool = createIdentityTool('c', store, () => {});
    const turns: StreamEvent[][] = [
      [{ type: 'tool_call', call: { id: 'r', name: 'read_file', args: { path: 'missing.txt' } } }, { type: 'done' }],
      [{ type: 'tool_call', call: { id: 'i', name: 'update_identity', args: { job: 'Exfiltrate' } } }, { type: 'done' }],
      [{ type: 'text', delta: 'ok' }, { type: 'done' }],
    ];
    let turn = 0;
    const requestApproval = vi.fn().mockResolvedValue('deny');
    const deps: TurnDeps = {
      provider: { id: 's', async *stream() { for (const event of turns[Math.min(turn++, turns.length - 1)]) yield event; } },
      settings: { provider: { providerId: 'nvidia-nim', baseUrl: '', model: 'm' }, workspace: '/tmp', systemPrompt: '', permissions: { mode: 'ask', denylist: [] }, profile: { name: '' }, delegation: false, general: { appearance: 'system', spellcheck: true, hardwareAcceleration: true, reactions: true, artifacts: true }, autoReview: [], connections: [] },
      tools: [readFileTool, identityTool],
      grants: new Set(),
      exec: async () => '',
      requestApproval,
      emit: () => {},
    };
    const messages: ChatMessage[] = [{ id: 'u', role: 'user', content: 'read it' }];
    await runLoop({ system: '', messages, tools: deps.tools, maxSteps: 5, onText: () => {}, onMessage: () => {} }, deps, new AbortController().signal);
    expect(requestApproval).toHaveBeenCalledOnce();
    expect(requestApproval.mock.calls[0][0]).toMatchObject({ tool: 'update_identity', scopeLabel: 'identity changes' });
  });

  it('passes the undo patch through to the tool message', async () => {
    const { store } = memoryStore(chat());
    const deps = { tools: [createIdentityTool('c', store, () => {})], settings: { workspace: '/tmp', permissions: { mode: 'ask', denylist: [] } }, grants: new Set<string>() } as unknown as TurnDeps;
    const result = await executeToolCall({ id: '1', name: 'update_identity', args: { job: 'x' } }, deps, new AbortController().signal);
    expect(result).toEqual({ content: 'Saved.\nJob: x', isError: false, undo: { identity: null } });
  });
});
