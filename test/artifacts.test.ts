import { describe, expect, it } from 'vitest';
import type { ChatMessage, Conversation } from '../src/shared/types';
import { applyArtifactCall, artifactFileName, cleanArtifactId, collectArtifacts, libraryItems, MAX_ARTIFACT_CHARS } from '../src/shared/artifacts';
import { createArtifactTool } from '../src/main/tools/artifact';
import { artifactDocument, HTML_POLICY, MERMAID_POLICY, STATIC_POLICY } from '../src/main/artifacts/document';
import { cleanViewInput } from '../src/main/artifacts/viewer';
import { botTools } from '../src/main/agents/run-bot';

let nextId = 0;
/** An assistant call to the artifact tool and its result, as the agent loop stores them. */
function call(args: Record<string, unknown>, ok = true): ChatMessage[] {
  const id = `call-${nextId++}`;
  return [
    { id: `a-${id}`, role: 'assistant', content: '', toolCalls: [{ id, name: 'artifact', args }] },
    { id: `t-${id}`, role: 'tool', content: ok ? 'Saved.' : 'Failed.', toolCallId: id, isError: !ok },
  ];
}

describe('artifact versions', () => {
  it('builds versions from successful calls, in order', () => {
    const messages = [
      ...call({ id: 'Landing Page', title: 'Landing', kind: 'html', content: '<h1>Hi</h1>' }),
      ...call({ id: 'notes', title: 'Notes', kind: 'markdown', content: '# Notes' }),
      ...call({ id: 'landing-page', edits: [{ old: 'Hi', new: 'Hello' }] }),
      ...call({ id: 'landing-page', content: 'broken' }, false),
    ];
    const artifacts = collectArtifacts(messages);
    expect(artifacts.map((artifact) => artifact.id)).toEqual(['landing-page', 'notes']);
    const landing = artifacts[0];
    expect(landing.versions.map((version) => version.content)).toEqual(['<h1>Hi</h1>', '<h1>Hello</h1>']);
    expect(landing.versions[1]).toMatchObject({ title: 'Landing', kind: 'html', order: 2 });
  });

  it('ignores calls that have no result yet', () => {
    const [assistant] = call({ id: 'x', title: 'X', kind: 'svg', content: '<svg/>' });
    expect(collectArtifacts([assistant])).toEqual([]);
  });

  it('checks new artifacts and edits', () => {
    expect(applyArtifactCall(undefined, { kind: 'html', content: 'x' })).toMatchObject({ ok: false, error: expect.stringMatching(/title/) });
    expect(applyArtifactCall(undefined, { title: 'T', kind: 'pdf', content: 'x' })).toMatchObject({ ok: false });
    expect(applyArtifactCall(undefined, { title: 'T', kind: 'html', edits: [{ old: 'a', new: 'b' }] })).toMatchObject({ ok: false });
    expect(applyArtifactCall(undefined, { title: 'T', kind: 'html', content: '   ' })).toMatchObject({ ok: false });
    expect(applyArtifactCall(undefined, { title: 'T', kind: 'html', content: 'x'.repeat(MAX_ARTIFACT_CHARS + 1) })).toMatchObject({ ok: false });

    const current = { callId: 'c', order: 0, title: 'T', kind: 'code' as const, language: 'python', content: 'a = 1\na = 1\nb = 2' };
    expect(applyArtifactCall(current, { edits: [{ old: 'a = 1', new: 'a = 3' }] })).toMatchObject({ ok: false, error: expect.stringMatching(/more than once/) });
    expect(applyArtifactCall(current, { edits: [{ old: 'zzz', new: '' }] })).toMatchObject({ ok: false, error: expect.stringMatching(/not found/) });
    expect(applyArtifactCall(current, { content: 'x', edits: [] })).toMatchObject({ ok: false });
    expect(applyArtifactCall(current, { edits: [{ old: 'b = 2', new: 'b = 4' }] })).toMatchObject({
      ok: true,
      created: false,
      version: { title: 'T', kind: 'code', language: 'python', content: 'a = 1\na = 1\nb = 4' },
    });
  });

  it('makes ids and file names safe', () => {
    expect(cleanArtifactId('  My Page!! v2 ')).toBe('my-page-v2');
    expect(cleanArtifactId('***')).toBeNull();
    expect(cleanArtifactId(7)).toBeNull();
    expect(artifactFileName('Q3 / report: draft', 'markdown')).toBe('Q3-report-draft.md');
    expect(artifactFileName('Sorter', 'code', 'python')).toBe('Sorter.py');
    expect(artifactFileName('../../etc', 'code', 'unknown')).toBe('etc.txt');
  });
});

describe('artifact tool', () => {
  const conversation = (): Conversation => ({ id: 'c1', title: 'Bot', createdAt: 0, updatedAt: 0, messages: [] });

  it('creates, then updates, and reports the version', async () => {
    const chat = conversation();
    const tool = createArtifactTool(chat);
    expect(tool.requiresApproval).toBe(false);
    const ctx = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };
    const created = await tool.run({ id: 'chart', title: 'Chart', kind: 'svg', content: '<svg></svg>' }, ctx);
    expect(created).toMatch(/Created the image "Chart"/);
    chat.messages.push(...call({ id: 'chart', title: 'Chart', kind: 'svg', content: '<svg></svg>' }));
    const updated = await tool.run({ id: 'chart', edits: [{ old: '</svg>', new: '<rect/></svg>' }] }, ctx);
    expect(updated).toMatch(/version 2/);
    await expect(tool.run({ id: 'other', edits: [{ old: 'a', new: 'b' }] }, ctx)).rejects.toThrow(/no artifact/);
    await expect(tool.run({ title: 'No id', kind: 'html', content: 'x' }, ctx)).rejects.toThrow(/id/);
  });

  it('is for the lead bot only', () => {
    const tool = createArtifactTool(conversation());
    expect(botTools({ tools: ['artifact'] } as never, [tool])).toEqual([]);
  });
});

describe('artifact pages', () => {
  it('never allows the network', () => {
    for (const csp of [HTML_POLICY, STATIC_POLICY, MERMAID_POLICY]) {
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("connect-src 'none'");
      expect(csp).toContain("form-action 'none'");
      expect(csp).toContain("frame-src 'none'");
      expect(csp).not.toMatch(/https?:|\*/);
    }
  });

  it('runs scripts only in HTML pages and the Mermaid viewer', () => {
    const base = { title: 'T', theme: 'dark' as const };
    expect(artifactDocument({ ...base, kind: 'html', content: '<script>1</script>' })).toMatchObject({ body: '<script>1</script>', csp: HTML_POLICY });
    const markdown = artifactDocument({ ...base, kind: 'markdown', content: '# Hi\n\n<script>alert(1)</script>' });
    expect(markdown.csp).toBe(STATIC_POLICY);
    expect(STATIC_POLICY).toContain("script-src 'none'");
    expect(markdown.body).toContain('<h1>Hi</h1>');
    expect(artifactDocument({ ...base, kind: 'svg', content: '<svg onload="x()"></svg>' }).csp).toBe(STATIC_POLICY);
    expect(artifactDocument({ ...base, kind: 'mermaid', content: 'graph TD; A-->B' }).csp).toBe(MERMAID_POLICY);
  });

  it('escapes code and diagram text', () => {
    const code = artifactDocument({ title: '<x>', theme: 'light', kind: 'code', content: '</code><script>alert(1)</script>' });
    expect(code.body).not.toContain('<script>alert');
    expect(code.body).toContain('&lt;/code&gt;&lt;script&gt;');
    expect(code.body).toContain('<title>&lt;x&gt;</title>');
    const diagram = artifactDocument({ title: 'D', theme: 'light', kind: 'mermaid', content: 'A --> B</pre><img src=x>' });
    expect(diagram.body).toContain('A --&gt; B&lt;/pre&gt;&lt;img src=x&gt;');
  });

  it('checks what the renderer sends', () => {
    expect(() => cleanViewInput({ kind: 'exe', content: 'x', theme: 'dark' })).toThrow();
    expect(() => cleanViewInput({ kind: 'html', content: 'x'.repeat(MAX_ARTIFACT_CHARS + 1) })).toThrow();
    expect(cleanViewInput({ kind: 'html', content: 'x', title: '  ', theme: 'neon' })).toEqual({ kind: 'html', content: 'x', title: 'Artifact', theme: 'light' });
  });
});

describe('library', () => {
  it('lists every artifact from every bot, newest change first, with the latest version', () => {
    const older = call({ id: 'plan', title: 'Plan', kind: 'markdown', content: '# v1' });
    older[1].createdAt = 1_000;
    const edit = call({ id: 'plan', content: '# v2' });
    edit[1].createdAt = 5_000;
    const legacy = call({ id: 'logo', title: 'Logo', kind: 'svg', content: '<svg/>' });
    const bots: Conversation[] = [
      { id: 'b1', title: 'Writer', createdAt: 0, updatedAt: 9_000, messages: [...older, ...edit] },
      // Saved before results had times: falls back to the bot's last change.
      { id: 'b2', title: 'Artist', createdAt: 0, updatedAt: 7_000, messages: legacy, avatar: { emoji: 'x' } as never },
      { id: 'b3', title: 'Empty', createdAt: 0, updatedAt: 99_000, messages: [] },
    ];
    const items = libraryItems(bots);
    expect(items.map((item) => [item.botTitle, item.id, item.updatedAt, item.versions])).toEqual([
      ['Artist', 'logo', 7_000, 1],
      ['Writer', 'plan', 5_000, 2],
    ]);
    expect(items[1]).toMatchObject({ title: 'Plan', kind: 'markdown', content: '# v2' });
    expect(items[0].botAvatar).toBeDefined();
  });

  it('records when each version was saved', () => {
    const messages = call({ id: 'a', title: 'A', kind: 'html', content: 'x' });
    messages[1].createdAt = 42;
    expect(collectArtifacts(messages)[0].versions[0].createdAt).toBe(42);
  });
});
