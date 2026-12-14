import { afterEach, describe, expect, it, vi } from 'vitest';
import { isPrivateHost, webFetchTool } from '../src/main/tools/web';
import type { ToolContext } from '../src/main/tools/types';

const ctx: ToolContext = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };

function redirect(location: string, status = 302): Response {
  return new Response(null, { status, headers: { location } });
}

describe('isPrivateHost', () => {
  it.each(['localhost', '127.0.0.1', '10.1.2.3', '192.168.0.1', '172.16.0.1', '169.254.169.254', '[::1]', '::ffff:7f00:1', '::ffff:127.0.0.1', 'fe80::1', 'printer.local'])(
    'blocks %s',
    (host) => expect(isPrivateHost(host)).toBe(true),
  );
  it.each(['example.com', '8.8.8.8', '172.32.0.1', '2606:4700::1111'])('allows %s', (host) => expect(isPrivateHost(host)).toBe(false));
});

describe('web_fetch redirects', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('refuses a redirect to 127.0.0.1 without requesting it', async () => {
    const fetchMock = vi.fn(async (_url: URL, _init?: RequestInit) => redirect('http://127.0.0.1:8080/admin'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(webFetchTool.run({ url: 'https://example.com/go' }, ctx)).rejects.toThrow(/private network/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('refuses a redirect to a link-local metadata address after several public hops', async () => {
    const responses = [redirect('https://b.example.com/'), redirect('/relative'), redirect('http://169.254.169.254/latest/meta-data', 307)];
    const fetchMock = vi.fn(async (_url: URL, _init?: RequestInit) => responses.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    await expect(webFetchTool.run({ url: 'https://a.example.com/' }, ctx)).rejects.toThrow(/private network/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toBe('https://b.example.com/relative');
  });

  it('follows redirects between public hosts', async () => {
    const responses = [redirect('https://www.example.com/'), new Response('<p>Hello</p>', { headers: { 'content-type': 'text/html' } })];
    vi.stubGlobal('fetch', vi.fn(async () => responses.shift()!));
    await expect(webFetchTool.run({ url: 'https://example.com/' }, ctx)).resolves.toBe('Hello');
  });

  it('refuses a redirect to a non-http scheme', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => redirect('file:///etc/passwd')));
    await expect(webFetchTool.run({ url: 'https://example.com/' }, ctx)).rejects.toThrow(/Only http and https/);
  });

  it('stops after too many redirects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => redirect('https://example.com/again')));
    await expect(webFetchTool.run({ url: 'https://example.com/' }, ctx)).rejects.toThrow(/redirects/);
  });
});
