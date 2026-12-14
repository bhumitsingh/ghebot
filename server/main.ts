/**
 * The sign-in server for ghebot. Routes: POST /signup, POST /signin, POST /signout, GET /me. JSON in and out.
 * The app starts it inside its main process (src/main/signin-server.ts). `npm run server` starts it on its
 * own (server/cli.ts). This file has no side effects, so both can import it.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { AccountError, openAccounts } from './accounts.ts';

export const DEFAULT_HOST = '127.0.0.1';
export const DEFAULT_PORT = 8787;
const MAX_BODY = 16 * 1024;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;

/** Counts sign-in and sign-up attempts per address, so a password cannot be guessed endlessly. */
export function attemptLimiter(max = MAX_ATTEMPTS, windowMs = WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return (key: string): boolean => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new AccountError('The request is too large.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const parsed = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new AccountError('The request must be a JSON object.', 400));
      }
    });
    req.on('error', reject);
  });
}

const bearer = (req: IncomingMessage): string | null => {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

export function createSignInServer(dbFile: string) {
  const accounts = openAccounts(dbFile);
  const limit = attemptLimiter();

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'POST' && (url.pathname === '/signup' || url.pathname === '/signin')) {
        const body = await readJson(req);
        const address = typeof body.email === 'string' ? body.email.toLowerCase() : '';
        if (!limit(`${url.pathname}:${address}`)) throw new AccountError('Too many attempts. Try again in a few minutes.', 429);
        const result = url.pathname === '/signup' ? accounts.signUp(body.email, body.password) : accounts.signIn(body.email, body.password);
        return send(res, url.pathname === '/signup' ? 201 : 200, { token: result.token, account: { id: result.id, email: result.email } });
      }
      if (req.method === 'POST' && url.pathname === '/signout') {
        const token = bearer(req);
        if (token) accounts.signOut(token);
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET' && url.pathname === '/me') {
        const token = bearer(req);
        const account = token ? accounts.whoAmI(token) : null;
        if (!account) throw new AccountError('Sign in first.', 401);
        return send(res, 200, { account });
      }
      send(res, 404, { error: 'Not found.' });
    } catch (error) {
      if (error instanceof AccountError) return send(res, error.status, { error: error.message });
      console.error(error);
      send(res, 500, { error: 'Something went wrong on the server.' });
    }
  });

  return { server, close: () => {
    server.close();
    accounts.close();
  } };
}
