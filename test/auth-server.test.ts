import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword, openAccounts, verifyPassword } from '../server/accounts.ts';
import { attemptLimiter, createSignInServer } from '../server/main.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'ghebot-accounts-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('passwords', () => {
  it('verifies the right password and rejects others', () => {
    const stored = hashPassword('correct horse');
    expect(verifyPassword('correct horse', stored)).toBe(true);
    expect(verifyPassword('wrong horse', stored)).toBe(false);
    expect(stored).not.toContain('correct horse');
  });

  it('gives each hash its own salt', () => {
    expect(hashPassword('same password')).not.toBe(hashPassword('same password'));
  });
});

describe('accounts', () => {
  it('signs up, then signs in and out', () => {
    const accounts = openAccounts(path.join(dir, 'a.sqlite'));
    const made = accounts.signUp('Ada@Example.com', 'long enough');
    expect(made.email).toBe('ada@example.com');
    expect(accounts.whoAmI(made.token)?.email).toBe('ada@example.com');
    accounts.signOut(made.token);
    expect(accounts.whoAmI(made.token)).toBeNull();
    const again = accounts.signIn('ada@example.com', 'long enough');
    expect(accounts.whoAmI(again.token)?.id).toBe(made.id);
    accounts.close();
  });

  it('refuses a duplicate email, a short password and a bad email', () => {
    const accounts = openAccounts(path.join(dir, 'a.sqlite'));
    accounts.signUp('a@b.co', 'long enough');
    expect(() => accounts.signUp('A@b.co', 'long enough')).toThrow(/already exists/);
    expect(() => accounts.signUp('c@d.co', 'short')).toThrow(/at least 8/);
    expect(() => accounts.signUp('not-an-email', 'long enough')).toThrow(/valid email/);
    accounts.close();
  });

  it('gives the same message for an unknown email and a wrong password', () => {
    const accounts = openAccounts(path.join(dir, 'a.sqlite'));
    accounts.signUp('a@b.co', 'long enough');
    const unknown = () => accounts.signIn('nobody@b.co', 'long enough');
    const wrong = () => accounts.signIn('a@b.co', 'not the password');
    expect(unknown).toThrow('Email or password is wrong.');
    expect(wrong).toThrow('Email or password is wrong.');
    accounts.close();
  });

  it('stores only a hash of the session token', () => {
    const file = path.join(dir, 'a.sqlite');
    const accounts = openAccounts(file);
    const made = accounts.signUp('a@b.co', 'long enough');
    accounts.close();
    const db = new DatabaseSync(file);
    const rows = JSON.stringify(db.prepare('SELECT * FROM sessions').all());
    db.close();
    expect(rows).not.toContain(made.token);
  });

  it('limits attempts per address', () => {
    const allow = attemptLimiter(3, 60_000);
    expect([allow('a'), allow('a'), allow('a'), allow('a')]).toEqual([true, true, true, false]);
    expect(allow('b')).toBe(true);
  });
});

describe('sign-in server', () => {
  async function start() {
    const { server, close } = createSignInServer(path.join(dir, 'http.sqlite'));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const { port } = server.address() as AddressInfo;
    return { base: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => (close(), resolve()))) };
  }
  const post = (base: string, route: string, body: unknown, token?: string) =>
    fetch(`${base}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  it('signs up, reads the account, signs out', async () => {
    const { base, close } = await start();
    try {
      const signup = await post(base, '/signup', { email: 'ada@example.com', password: 'long enough' });
      expect(signup.status).toBe(201);
      const { token, account } = (await signup.json()) as { token: string; account: { email: string } };
      expect(account.email).toBe('ada@example.com');
      const me = await fetch(`${base}/me`, { headers: { authorization: `Bearer ${token}` } });
      expect(me.status).toBe(200);
      expect(((await me.json()) as { account: { email: string } }).account.email).toBe('ada@example.com');
      await post(base, '/signout', {}, token);
      expect((await fetch(`${base}/me`, { headers: { authorization: `Bearer ${token}` } })).status).toBe(401);
    } finally {
      await close();
    }
  });

  it('rejects a wrong password and a missing session', async () => {
    const { base, close } = await start();
    try {
      await post(base, '/signup', { email: 'a@b.co', password: 'long enough' });
      const bad = await post(base, '/signin', { email: 'a@b.co', password: 'nope nope' });
      expect(bad.status).toBe(401);
      expect((await fetch(`${base}/me`)).status).toBe(401);
    } finally {
      await close();
    }
  });

  it('refuses a body that is not a JSON object', async () => {
    const { base, close } = await start();
    try {
      expect((await post(base, '/signin', '[1,2]')).status).toBe(400);
      expect((await post(base, '/signin', '{not json')).status).toBe(400);
    } finally {
      await close();
    }
  });

  it('answers unknown routes with 404', async () => {
    const { base, close } = await start();
    try {
      expect((await fetch(`${base}/nope`)).status).toBe(404);
    } finally {
      await close();
    }
  });
});
