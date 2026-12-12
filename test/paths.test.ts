import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveInWorkspace } from '../src/main/tools/paths';
import { isPrivateHost, htmlToText } from '../src/main/tools/web';

const root = path.resolve('/tmp/ws-root');

describe('resolveInWorkspace', () => {
  it('resolves a plain relative path inside the workspace', () => {
    expect(resolveInWorkspace(root, 'src/index.ts')).toBe(path.join(root, 'src', 'index.ts'));
  });

  it('rejects parent-directory escapes', () => {
    expect(() => resolveInWorkspace(root, '../secret.txt')).toThrow(/outside the workspace/);
    expect(() => resolveInWorkspace(root, 'a/../../secret.txt')).toThrow(/outside the workspace/);
  });

  it('rejects absolute paths outside the workspace', () => {
    expect(() => resolveInWorkspace(root, '/etc/passwd')).toThrow(/outside the workspace/);
  });

  it('rejects empty or non-string paths', () => {
    expect(() => resolveInWorkspace(root, '')).toThrow();
    expect(() => resolveInWorkspace(root, 42)).toThrow();
  });
});

describe('isPrivateHost', () => {
  it.each(['localhost', 'api.localhost', 'printer.local', '127.0.0.1', '10.1.2.3', '192.168.0.5', '172.20.1.1', '169.254.169.254', '[::1]', 'fd00::1'])(
    'blocks %s',
    (host) => expect(isPrivateHost(host)).toBe(true),
  );

  it.each(['example.com', '8.8.8.8', '172.32.0.1', 'integrate.api.nvidia.com'])('allows %s', (host) => {
    expect(isPrivateHost(host)).toBe(false);
  });
});

describe('htmlToText', () => {
  it('drops scripts and styles and decodes common entities', () => {
    const html = '<style>p{}</style><p>Hi &amp; <b>bye</b></p><script>alert(1)</script>';
    expect(htmlToText(html)).toBe('Hi & bye');
  });
});
