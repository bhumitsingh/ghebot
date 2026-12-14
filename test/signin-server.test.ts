import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startLocalSignInServer } from '../src/main/signin-server';

let dir: string;
const cleanup: Array<() => void> = [];
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'ghebot-embedded-'));
});
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
  rmSync(dir, { recursive: true, force: true });
});

/** A port nothing is listening on right now. */
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', () => resolve()));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

describe('sign-in server inside the app', () => {
  it('starts on a free port and serves sign-up', async () => {
    const port = await freePort();
    const server = await startLocalSignInServer(path.join(dir, 'a.sqlite'), '127.0.0.1', port);
    cleanup.push(server.close);
    expect(server.status).toBe('started');
    const response = await fetch(`http://127.0.0.1:${port}/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.co', password: 'long enough' }),
    });
    expect(response.status).toBe(201);
  });

  it('uses a ghebot server that already has the port', async () => {
    const port = await freePort();
    const first = await startLocalSignInServer(path.join(dir, 'a.sqlite'), '127.0.0.1', port);
    cleanup.push(first.close);
    const second = await startLocalSignInServer(path.join(dir, 'b.sqlite'), '127.0.0.1', port);
    expect(second.status).toBe('existing');
  });

  it('fails when something else has the port', async () => {
    const port = await freePort();
    const other: Server = createServer((_req, res) => res.end('not ghebot'));
    await new Promise<void>((resolve) => other.listen(port, '127.0.0.1', () => resolve()));
    cleanup.push(() => other.close());
    await expect(startLocalSignInServer(path.join(dir, 'a.sqlite'), '127.0.0.1', port)).rejects.toThrow();
  });
});
