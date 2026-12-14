import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The client keeps its session in Electron's userData folder; point that at a temp folder, with no keychain.
const paths = vi.hoisted(() => ({ userData: '' }));
vi.mock('electron', () => ({
  app: { getPath: () => paths.userData },
  safeStorage: { isEncryptionAvailable: () => false, encryptString: () => Buffer.alloc(0), decryptString: () => '' },
}));

/** A stand-in sign-in server: /signin always succeeds, /me answers with `meStatus`. */
const fake = { meStatus: 200, meCalls: 0 };
const server: Server = createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (req.url === '/signin') return res.end(JSON.stringify({ token: 'tok', account: { email: 'a@b.co' } }));
  if (req.url === '/me') {
    fake.meCalls += 1;
    res.statusCode = fake.meStatus;
    return res.end(JSON.stringify(fake.meStatus === 200 ? { account: { email: 'a@b.co' } } : { error: 'Sign in first.' }));
  }
  res.statusCode = 404;
  res.end('{}');
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const { port } = server.address() as AddressInfo;

paths.userData = mkdtempSync(path.join(tmpdir(), 'ghebot-auth-session-'));
process.env.GHEBOT_SERVER = `http://127.0.0.1:${port}`;
const { AuthClient } = await import('../src/main/auth');

afterAll(() => {
  server.close();
  rmSync(paths.userData, { recursive: true, force: true });
  delete process.env.GHEBOT_SERVER;
});

/** Signs in with one client, then returns a fresh client that reads the saved session, as on the next launch. */
async function relaunch(): Promise<InstanceType<typeof AuthClient>> {
  await new AuthClient().signIn('a@b.co', 'long enough');
  return new AuthClient();
}

describe('session check on launch', () => {
  beforeEach(() => {
    fake.meStatus = 200;
    fake.meCalls = 0;
  });

  it('keeps a session the server still accepts', async () => {
    const client = await relaunch();
    expect((await client.checkedState()).signedIn).toBe(true);
    expect(fake.meCalls).toBe(1);
    // Checked once per launch.
    await client.checkedState();
    expect(fake.meCalls).toBe(1);
  });

  it('signs out when the server says the session expired', async () => {
    const client = await relaunch();
    fake.meStatus = 401;
    expect((await client.checkedState()).signedIn).toBe(false);
    expect(await client.token()).toBeNull();
    // The saved session is gone too, so the next launch starts signed out.
    expect((await new AuthClient().state()).signedIn).toBe(false);
  });

  it('stays signed in on a server fault and checks again next time', async () => {
    const client = await relaunch();
    fake.meStatus = 500;
    expect((await client.checkedState()).signedIn).toBe(true);
    fake.meStatus = 401;
    expect((await client.checkedState()).signedIn).toBe(false);
  });

  it('stays signed in when the server cannot be reached', async () => {
    await new AuthClient().signIn('a@b.co', 'long enough');
    const offline = await (async () => {
      vi.resetModules();
      // A port nothing listens on.
      const probe = createServer();
      await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', () => resolve()));
      const unused = (probe.address() as AddressInfo).port;
      await new Promise<void>((resolve) => probe.close(() => resolve()));
      process.env.GHEBOT_SERVER = `http://127.0.0.1:${unused}`;
      const { AuthClient: Offline } = await import('../src/main/auth');
      process.env.GHEBOT_SERVER = `http://127.0.0.1:${port}`;
      return new Offline();
    })();
    expect(await offline.verify()).toBe('unknown');
    expect((await offline.checkedState()).signedIn).toBe(true);
    expect(await offline.token()).toBe('tok');
  });
});
