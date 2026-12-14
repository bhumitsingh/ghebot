import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Electron is only available inside the app. Stand in for the parts these modules use.
const userData = { dir: '' };
vi.mock('electron', () => ({
  app: { getPath: () => userData.dir },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (value: string) => Buffer.from(`ENC:${value}`, 'utf8'),
    decryptString: (buffer: Buffer) => buffer.toString('utf8').replace(/^ENC:/, ''),
  },
}));

const { cleanRules, pathMatches, ruleFor, ruleProblem } = await import('../src/shared/autoReview');
const { decide } = await import('../src/main/tools/policy');
const { summarizeUsage } = await import('../src/main/usage');
const { VaultStore, cleanVaultName } = await import('../src/main/vault');
const { cleanGeneral } = await import('../src/main/store');
const { OpenAICompatibleProvider } = await import('../src/main/providers/openai-compatible');
const { AnthropicProvider } = await import('../src/main/providers/anthropic');
const { MAX_VAULT_VALUE } = await import('../src/shared/vault');
import type { AutoReviewRule } from '../src/shared/autoReview';
import type { ChatMessage, Conversation } from '../src/shared/types';

const rule = (over: Partial<AutoReviewRule>): AutoReviewRule => ({ id: over.id ?? `${over.tool}-${over.pattern}-${over.action}`, tool: 'run_command', pattern: 'npm', action: 'allow', ...over });

describe('Auto-review rules', () => {
  it('keeps well-formed rules and drops the rest', () => {
    const cleaned = cleanRules([
      rule({ pattern: '  npm ' }),
      rule({ pattern: 'npm' }),
      rule({ pattern: 'npm test' }),
      rule({ pattern: './ls' }),
      rule({ pattern: '' }),
      { tool: 'web_fetch', pattern: 'x', action: 'allow' },
      { tool: 'write_file', pattern: 'docs/*', action: 'maybe' },
      'junk',
    ]);
    expect(cleaned.map((item) => [item.tool, item.pattern])).toEqual([['run_command', 'npm']]);
    expect(cleanRules('nope')).toEqual([]);
  });

  it('explains why a shell rule with a space or slash cannot be saved', () => {
    expect(ruleProblem({ tool: 'run_command', pattern: 'npm test' })).toMatch(/space/);
    expect(ruleProblem({ tool: 'run_command', pattern: '/usr/bin/ls' })).toMatch(/slash/);
    expect(ruleProblem({ tool: 'run_command', pattern: 'bin\\ls' })).toMatch(/slash/);
    expect(ruleProblem({ tool: 'run_command', pattern: 'npm' })).toBeNull();
    // Paths are what file rules are made of.
    expect(ruleProblem({ tool: 'write_file', pattern: 'docs/*' })).toBeNull();
  });

  it('matches folder prefixes and exact paths', () => {
    expect(pathMatches('docs/*', 'docs/guide/intro.md')).toBe(true);
    expect(pathMatches('docs/*', 'src/docs.md')).toBe(false);
    expect(pathMatches('README.md', 'README.md')).toBe(true);
    expect(pathMatches('README.md', 'README.md.bak')).toBe(false);
  });

  it('lets "Ask first" win over "Always allow"', () => {
    const rules = [rule({ pattern: 'npm', action: 'allow' }), rule({ pattern: 'npm', action: 'ask', id: 'ask' })];
    expect(ruleFor(rules, 'run_command', { programs: ['npm'] })).toBe('ask');
  });

  it('allows a compound command only when every program is covered', () => {
    const rules = [rule({ pattern: 'npm' })];
    expect(ruleFor(rules, 'run_command', { programs: ['npm'] })).toBe('allow');
    expect(ruleFor(rules, 'run_command', { programs: ['npm', 'rm'] })).toBeUndefined();
  });

  it('applies to the policy: allow skips the prompt, ask forces it, nothing overrides a refusal', () => {
    const allow = [rule({ pattern: 'npm' })];
    expect(decide('run_command', { command: 'npm test' }, 'ask', [], new Set(), true, { rules: allow })).toEqual({ action: 'run' });

    const ask = [rule({ pattern: 'npm', action: 'ask' })];
    expect(decide('run_command', { command: 'npm test' }, 'auto-edit', [], new Set(), true, { rules: ask })).toMatchObject({ action: 'ask' });

    // The denylist and the built-in denied programs still refuse, even with an allow rule.
    expect(decide('run_command', { command: 'sudo ls' }, 'ask', [], new Set(), true, { rules: [rule({ pattern: 'sudo' })] })).toMatchObject({ action: 'refuse' });
    expect(decide('run_command', { command: 'npm test' }, 'ask', ['npm'], new Set(), true, { rules: allow })).toMatchObject({ action: 'refuse' });
    expect(decide('run_command', { command: 'npm test' }, 'read-only', [], new Set(), true, { rules: allow })).toMatchObject({ action: 'refuse' });
  });

  it('keeps the read-only helper limits ahead of allow rules', () => {
    const options = { agent: 'reviewer', readOnlyCommands: true, rules: [rule({ pattern: 'npm' })] };
    expect(decide('run_command', { command: 'npm install x' }, 'ask', [], new Set(), true, options)).toMatchObject({ action: 'refuse' });
  });

  it('matches file writes against the workspace-relative path', () => {
    const workspace = path.join(os.tmpdir(), 'ws');
    const rules = [rule({ tool: 'write_file', pattern: 'docs/*', action: 'allow' })];
    expect(decide('write_file', { path: 'docs/a.md', content: '' }, 'ask', [], new Set(), true, { rules, workspace })).toEqual({ action: 'run' });
    expect(decide('write_file', { path: './docs/a.md', content: '' }, 'ask', [], new Set(), true, { rules, workspace })).toEqual({ action: 'run' });
    expect(decide('write_file', { path: '../docs/a.md', content: '' }, 'ask', [], new Set(), true, { rules, workspace })).toMatchObject({ action: 'ask' });
    expect(decide('write_file', { path: 'src/a.ts', content: '' }, 'ask', [], new Set(), true, { rules, workspace })).toMatchObject({ action: 'ask' });
  });

  it('asks for file writes with an ask rule even in auto-edit mode', () => {
    const rules = [rule({ tool: 'write_file', pattern: 'config.json', action: 'ask' })];
    expect(decide('write_file', { path: 'config.json', content: '' }, 'auto-edit', [], new Set(), true, { rules, workspace: '/tmp/ws' })).toMatchObject({ action: 'ask' });
  });
});

describe('General settings', () => {
  it('falls back to defaults for missing or invalid values', () => {
    expect(cleanGeneral(undefined)).toEqual({ appearance: 'system', spellcheck: true, hardwareAcceleration: true, reactions: true, artifacts: true });
    expect(
      cleanGeneral({ appearance: 'neon' as never, spellcheck: 'yes' as never, hardwareAcceleration: false, reactions: 'sure' as never }),
    ).toEqual({
      appearance: 'system',
      spellcheck: true,
      hardwareAcceleration: false,
      reactions: true,
      artifacts: true,
    });
    // Emoji reactions are on by default, and switching them off is remembered.
    expect(cleanGeneral({ reactions: false }).reactions).toBe(false);
    // Artifacts too.
    expect(cleanGeneral({ artifacts: false }).artifacts).toBe(false);
    expect(cleanGeneral({ artifacts: 'no' as never }).artifacts).toBe(true);
    expect(cleanGeneral({ microphoneId: 'abc' })).toMatchObject({ microphoneId: 'abc' });
    expect(cleanGeneral({ microphoneId: '' })).not.toHaveProperty('microphoneId');
  });
});

describe('Usage', () => {
  const message = (id: string, role: ChatMessage['role'], extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, role, content: '', ...extra });
  const conversation = (id: string, title: string, messages: ChatMessage[]): Conversation => ({ id, title, createdAt: 0, updatedAt: 0, messages });

  it('totals chats and counts helper calls under the helper, not the lead', () => {
    const helperRun: ChatMessage[] = [
      message('h1', 'assistant', { usage: { input: 30, output: 5 } }),
      message('h2', 'assistant', { usage: { input: 40, output: 7 } }),
    ];
    const delegate = message('d', 'tool', { toolCallId: 'd', delegation: { bot: 'researcher', task: 't', status: 'done', messages: helperRun, answer: 'x' } });
    const usage = summarizeUsage([
      conversation('c1', 'Build doctor', [message('u', 'user'), message('a', 'assistant', { usage: { input: 100, output: 20 } }), delegate]),
      conversation('c2', 'No counts', [message('u2', 'user'), message('a2', 'assistant')]),
    ]);
    expect(usage.total).toEqual({ input: 170, output: 32, reported: true });
    expect(usage.bots.researcher).toEqual({ input: 70, output: 12, reported: true });
    expect(usage.bots.coder).toBeUndefined();
    expect(usage.chats.map((chat) => chat.id)).toEqual(['c1']);
    expect(usage.chats[0]).toMatchObject({ title: 'Build doctor', input: 170, output: 32, reported: true });
  });

  it('reports nothing when no provider sent counts', () => {
    const usage = summarizeUsage([conversation('c', 'x', [message('a', 'assistant')])]);
    expect(usage.total.reported).toBe(false);
    expect(usage.chats).toEqual([]);
  });
});

describe('Vault', () => {
  beforeEach(async () => {
    userData.dir = await mkdtemp(path.join(os.tmpdir(), 'vault-'));
  });

  it('stores names and encrypted values, and never lists the value', async () => {
    const vault = new VaultStore();
    const saved = await vault.save({ name: '  GitHub   token ', value: 'ghp_secret' });
    expect(saved).toMatchObject({ name: 'GitHub token' });
    expect(await vault.list()).toEqual([saved]);
    expect(JSON.stringify(await vault.list())).not.toContain('ghp_secret');
    expect(await vault.reveal(saved.id)).toBe('ghp_secret');
  });

  it('replaces a value in place and keeps the id', async () => {
    const vault = new VaultStore();
    const first = await vault.save({ name: 'Key', value: 'one' });
    const second = await vault.save({ id: first.id, name: 'Key', value: 'two' });
    expect(second.id).toBe(first.id);
    expect((await vault.list()).length).toBe(1);
    expect(await vault.reveal(first.id)).toBe('two');
  });

  it('refuses duplicate names (ignoring case), empty values and oversized values', async () => {
    const vault = new VaultStore();
    await vault.save({ name: 'Key', value: 'one' });
    await expect(vault.save({ name: 'key', value: 'two' })).rejects.toThrow('already a secret');
    await expect(vault.save({ name: '  ', value: 'x' })).rejects.toThrow('name');
    await expect(vault.save({ name: 'Blank', value: '   ' })).rejects.toThrow('empty');
    await expect(vault.save({ name: 'Big', value: 'x'.repeat(MAX_VAULT_VALUE + 1) })).rejects.toThrow('limited');
  });

  it('removes an entry', async () => {
    const vault = new VaultStore();
    const entry = await vault.save({ name: 'Gone', value: 'x' });
    await vault.remove(entry.id);
    expect(await vault.list()).toEqual([]);
    expect(await vault.reveal(entry.id)).toBeNull();
  });

  it('cleans names', () => {
    expect(cleanVaultName(42)).toBe('');
    expect(cleanVaultName('  a  b ')).toBe('a b');
  });
});

describe('provider token counts', () => {
  afterEach(() => vi.unstubAllGlobals());

  const sse = (lines: string[]) => new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(new TextEncoder().encode(`data: ${line}\n\n`));
      controller.close();
    },
  });

  async function collect(provider: { stream(request: never): AsyncGenerator<unknown> }) {
    const events: unknown[] = [];
    for await (const event of provider.stream({ model: 'm', system: '', messages: [], tools: [] } as never)) events.push(event);
    return events;
  }

  it('asks OpenAI-compatible servers for usage and reports it', async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(sse([
        JSON.stringify({ choices: [{ delta: { content: 'hi' } }] }),
        JSON.stringify({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } }),
        '[DONE]',
      ]), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetch);
    const events = await collect(new OpenAICompatibleProvider('http://x/v1', 'k'));
    expect(JSON.parse(fetch.mock.calls[0][1].body).stream_options).toEqual({ include_usage: true });
    expect(events).toContainEqual({ type: 'usage', input: 12, output: 3 });
  });

  it('retries without stream_options when a server rejects them', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"error":"unknown field stream_options"}', { status: 400 }))
      .mockResolvedValueOnce(new Response(sse([JSON.stringify({ choices: [{ delta: { content: 'ok' } }] }), '[DONE]']), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const events = await collect(new OpenAICompatibleProvider('http://x/v1', undefined));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).not.toHaveProperty('stream_options');
    expect(events).toContainEqual({ type: 'text', delta: 'ok' });
  });

  it('reads Anthropic input and output counts from the stream', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(sse([
          JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: 40 } } }),
          JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'hey' } }),
          JSON.stringify({ type: 'message_delta', usage: { output_tokens: 9 } }),
          JSON.stringify({ type: 'message_stop' }),
        ]), { status: 200 }),
      ),
    );
    const events = await collect(new AnthropicProvider('https://a/v1', 'k'));
    expect(events).toContainEqual({ type: 'usage', input: 40, output: 9 });
  });
});
