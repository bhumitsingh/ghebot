/**
 * Accounts for the sign-in server: email and password, passwords hashed with scrypt, sessions kept as hashes.
 * Plain functions over one SQLite file, so tests can run it against a temporary database.
 */
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SESSION_DAYS = 30;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 256;
const MAX_EMAIL = 254;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AccountError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface Account {
  id: string;
  email: string;
}

export interface Accounts {
  signUp(email: unknown, password: unknown): Account & { token: string };
  signIn(email: unknown, password: unknown): Account & { token: string };
  signOut(token: string): void;
  /** The account a session token belongs to, or null if it is unknown or expired. */
  whoAmI(token: string): Account | null;
  close(): void;
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** scrypt with a random salt. The result carries its own parameters, so they can change later. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !n || !r || !p || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = scryptSync(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function checkEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!email || email.length > MAX_EMAIL || !EMAIL.test(email)) throw new AccountError('Enter a valid email address.', 400);
  return email;
}

function checkPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < MIN_PASSWORD) throw new AccountError(`The password must be at least ${MIN_PASSWORD} characters.`, 400);
  if (value.length > MAX_PASSWORD) throw new AccountError('That password is too long.', 400);
  return value;
}

export function openAccounts(file: string): Accounts {
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES accounts(id),
      expires_at INTEGER NOT NULL
    );
  `);

  const startSession = (accountId: string): string => {
    const token = randomBytes(32).toString('base64url');
    const expires = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
    db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), accountId, expires);
    return token;
  };

  // A fixed hash, checked when the email is unknown, so a missing account takes as long as a wrong password.
  const decoy = hashPassword(randomUUID());

  return {
    signUp(emailInput, passwordInput) {
      const email = checkEmail(emailInput);
      const password = checkPassword(passwordInput);
      const existing = db.prepare('SELECT id FROM accounts WHERE email = ?').get(email);
      if (existing) throw new AccountError('An account with that email already exists.', 409);
      const id = randomUUID();
      db.prepare('INSERT INTO accounts (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)').run(id, email, hashPassword(password), Date.now());
      return { id, email, token: startSession(id) };
    },

    signIn(emailInput, passwordInput) {
      const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
      const password = typeof passwordInput === 'string' ? passwordInput : '';
      const row = db.prepare('SELECT id, email, password_hash FROM accounts WHERE email = ?').get(email) as
        | { id: string; email: string; password_hash: string }
        | undefined;
      // An unknown email still runs one scrypt check, so it takes about as long as a wrong password.
      if (!row) {
        verifyPassword(password, decoy);
        throw new AccountError('Email or password is wrong.', 401);
      }
      if (!verifyPassword(password, row.password_hash)) throw new AccountError('Email or password is wrong.', 401);
      return { id: row.id, email: row.email, token: startSession(row.id) };
    },

    signOut(token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    },

    whoAmI(token) {
      const row = db
        .prepare(
          `SELECT accounts.id, accounts.email, sessions.expires_at FROM sessions
           JOIN accounts ON accounts.id = sessions.account_id WHERE sessions.token_hash = ?`,
        )
        .get(sha256(token)) as { id: string; email: string; expires_at: number } | undefined;
      if (!row) return null;
      if (row.expires_at < Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
        return null;
      }
      return { id: row.id, email: row.email };
    },

    close() {
      db.close();
    },
  };
}
