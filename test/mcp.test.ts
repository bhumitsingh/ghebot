import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanConnection, cleanConnections, isExternalTool, MAX_CONNECTIONS, type Connection } from '../src/shared/connections';
import { parseRpcResponse, openClient, textOf } from '../src/main/mcp/client';
import { ConnectionManager } from '../src/main/mcp/manager';
import { decide } from '../src/main/tools/policy';

const server = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'echo-mcp-server.mjs');
const echo: Connection = { id: 'echo-1', name: 'Echo', transport: 'stdio', command: process.execPath, args: [server], enabled: true };
const ctx = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };

describe('connection model', () => {
  it('keeps valid stdio and http connections', () => {
    expect(cleanConnection({ id: 'a', name: 'Files', transport: 'stdio', command: 'node', args: ['x.js'], enabled: true })).toMatchObject({ transport: 'stdio', command: 'node' });
    expect(cleanConnection({ id: 'b', name: 'Remote', transport: 'http', url: 'https://example.com/mcp' })).toMatchObject({ transport: 'http', enabled: true });
  });

  it('refuses connections that cannot run', () => {
    expect(cleanConnection({ name: 'No command', transport: 'stdio' })).toBeNull();
    expect(cleanConnection({ name: 'Plain', transport: 'http', url: 'ftp://example.com' })).toBeNull();
    expect(cleanConnection({ name: '', transport: 'http', url: 'https://example.com' })).toBeNull();
  });

  it('drops duplicate ids and caps the list', () => {
    const many = Array.from({ length: MAX_CONNECTIONS + 5 }, (_, i) => ({ id: `c${i}`, name: `S${i}`, transport: 'http', url: 'https://example.com' }));
    expect(cleanConnections(many)).toHaveLength(MAX_CONNECTIONS);
    expect(cleanConnections([{ id: 'same', name: 'A', transport: 'http', url: 'https://a.test' }, { id: 'same', name: 'B', transport: 'http', url: 'https://b.test' }])).toHaveLength(1);
  });

  it('names connection tools with the external prefix', () => {
    expect(isExternalTool('mcp_echo_echo')).toBe(true);
    expect(isExternalTool('run_command')).toBe(false);
  });
});

describe('RPC replies', () => {
  it('reads a plain JSON reply', () => {
    expect(parseRpcResponse('{"jsonrpc":"2.0","id":3,"result":{"ok":true}}', 'application/json', 3)?.result).toEqual({ ok: true });
  });

  it('finds the reply to the request among SSE events', () => {
    const body = 'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\ndata: {"jsonrpc":"2.0","id":7,"result":{"n":1}}\n\n';
    expect(parseRpcResponse(body, 'text/event-stream', 7)?.result).toEqual({ n: 1 });
    expect(parseRpcResponse(body, 'text/event-stream', 8)).toBeUndefined();
  });

  it('joins text content and names other content', () => {
    expect(textOf({ content: [{ type: 'text', text: 'hi' }, { type: 'image' }] })).toBe('hi\n[image content]');
  });
});

describe('stdio server', () => {
  let stop: (() => void) | undefined;
  afterEach(() => {
    stop?.();
    stop = undefined;
  });

  it('lists tools and calls one', async () => {
    const { client, tools } = await openClient(echo, undefined);
    stop = () => client.close();
    expect(tools.map((tool) => tool.name)).toEqual(['echo', 'fail']);
    expect(textOf(await client.request('tools/call', { name: 'echo', arguments: { text: 'hello' } }))).toBe('hello');
  });

  it('reports a server that cannot start', async () => {
    await expect(openClient({ ...echo, command: '/nonexistent/program' }, undefined)).rejects.toThrow();
  });
});

describe('ConnectionManager', () => {
  it('starts a server, exposes its tools and runs one', async () => {
    const manager = new ConnectionManager();
    const states = await manager.reload([echo], {});
    expect(states).toEqual([{ id: 'echo-1', state: 'ready', tools: 2 }]);
    const tools = manager.tools([echo]);
    expect(tools.map((tool) => tool.spec.name)).toEqual(['mcp_echo_echo', 'mcp_echo_fail']);
    expect(tools.every((tool) => tool.requiresApproval)).toBe(true);
    expect(await tools[0].run({ text: 'via manager' }, ctx)).toBe('via manager');
    await expect(tools[1].run({}, ctx)).rejects.toThrow('It broke.');
    manager.stopAll();
  });

  it('stops a server that is switched off, and removes its tools', async () => {
    const manager = new ConnectionManager();
    await manager.reload([echo], {});
    const states = await manager.reload([{ ...echo, enabled: false }], {});
    expect(states).toEqual([{ id: 'echo-1', state: 'off', tools: 0 }]);
    expect(manager.tools([{ ...echo, enabled: false }])).toEqual([]);
    manager.stopAll();
  });

  it('reports an error for a server that fails to start', async () => {
    const manager = new ConnectionManager();
    const [state] = await manager.reload([{ ...echo, command: '/nonexistent/program' }], {});
    expect(state.state).toBe('error');
    expect(state.error).toBeTruthy();
    manager.stopAll();
  });
});

describe('policy for connection tools', () => {
  it('refuses them in read-only mode and asks otherwise', () => {
    expect(decide('mcp_echo_echo', {}, 'read-only', [], new Set(), true)).toMatchObject({ action: 'refuse' });
    expect(decide('mcp_echo_echo', {}, 'ask', [], new Set(), true)).toMatchObject({ action: 'ask' });
  });

  it('asks every time: a chat grant never covers a connection tool', () => {
    const decision = decide('mcp_echo_echo', {}, 'auto-edit', [], new Set(['mcp_echo_echo']), true);
    expect(decision).toEqual({ action: 'ask', grantKey: null, scopeLabel: '' });
  });

  it('says so when the arguments shown for approval are cut off', async () => {
    const manager = new ConnectionManager();
    await manager.reload([echo], {});
    const [tool] = manager.tools([echo]);
    const prompt = tool.describe({ text: 'x'.repeat(6000) }, ctx);
    expect(prompt.detail).toMatch(/more characters are not shown/);
    expect(tool.describe({ text: 'short' }, ctx).detail).not.toMatch(/not shown/);
    manager.stopAll();
  });
});

describe('connection catalog', () => {
  it('has unique ids and only valid connections', async () => {
    const { CONNECTION_CATALOG } = await import('../src/shared/connectionCatalog');
    expect(new Set(CONNECTION_CATALOG.map((entry) => entry.id)).size).toBe(CONNECTION_CATALOG.length);
    for (const entry of CONNECTION_CATALOG) {
      const args = (entry.args ?? []).map((arg) => (arg === '{path}' ? '/tmp' : arg));
      const connection = cleanConnection({ id: entry.id, name: entry.name, transport: entry.transport, command: entry.command, args, url: entry.url, catalogId: entry.id });
      expect(connection, entry.id).not.toBeNull();
      expect(connection?.catalogId).toBe(entry.id);
      if (entry.url) expect(entry.url, entry.id).toMatch(/^https:\/\//);
      // A folder placeholder must come with a prompt for the folder.
      expect(Boolean(entry.args?.includes('{path}')), entry.id).toBe(Boolean(entry.path));
    }
  });
});
