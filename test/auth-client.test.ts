import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The client keeps its session in Electron's userData folder; point that at a temp folder, with no keychain.
const paths = vi.hoisted(() => ({ userData: '' }));
vi.mock('electron', () => ({
  app: { getPath: () => paths.userData },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: () => Buffer.alloc(0), decryptString: () => '' },
}));

/** A port nothing listens on yet. */
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', () => resolve()));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

const port = await freePort();
paths.userData = mkdtempSync(path.join(tmpdir(), 'ghebot-auth-client-'));
process.env.GHEBOT_SERVER = `http://127.0.0.1:${port}`;
const { AuthClient } = await import('../src/main/auth');
const { createSignInServer } = await import('../server/main.ts');

const stops: Array<() => void> = [];
afterAll(() => {
  stops.forEach((stop) => stop());
  rmSync(paths.userData, { recursive: true, force: true });
  delete process.env.GHEBOT_SERVER;
});

describe('auth client', () => {
  it('starts the server again when it cannot be reached, then retries once', async () => {
    let calls = 0;
    const client = new AuthClient(async () => {
      calls += 1;
      const { server, close } = createSignInServer(path.join(paths.userData, 'accounts.sqlite'));
      await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve()));
      stops.push(() => server.close(() => close()));
      return true;
    });
    const result = await client.signUp('takeover@example.com', 'long enough');
    expect(result.ok).toBe(true);
    expect(calls).toBe(1);
    expect((await client.state()).email).toBe('takeover@example.com');
  });

  it('reports the server as unreachable when it cannot be started', async () => {
    const elsewhere = await freePort();
    process.env.GHEBOT_SERVER = `http://127.0.0.1:${elsewhere}`;
    vi.resetModules();
    const { AuthClient: Fresh } = await import('../src/main/auth');
    const client = new Fresh(async () => false);
    const result = await client.signIn('a@b.co', 'long enough');
    expect(result).toMatchObject({ ok: false });
    expect(result.ok ? '' : result.error).toMatch(/Cannot reach the sign-in server/);
  });
});
