import { promises as fs } from 'node:fs';
import { decrypt, encrypt } from './secrets';
import { userDataFile, writeJsonAtomic, readJson } from './store';
import type { AuthResult, AuthState } from '../shared/auth';

/**
 * Where the sign-in server runs. By default the app starts its own on this address. Set GHEBOT_SERVER to use
 * another server instead (use https:// for anything beyond this computer: passwords are sent in the request).
 */
export const SERVER_URL = (process.env.GHEBOT_SERVER ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const TIMEOUT_MS = 10_000;

interface StoredSession {
  email: string;
  /** Encrypted with the OS keychain when it is available, like the API keys. */
  token: string;
}

/** Keeps the signed-in session on this computer and talks to the sign-in server. */
export class AuthClient {
  private readonly file = userDataFile('session.json');
  private session: { email: string; token: string } | null | undefined;

  /**
   * `ensureServer` is called once when the server cannot be reached, to start the app's own server again.
   * This happens when this copy was using another copy's server (port already taken) and that copy quit.
   */
  constructor(private readonly ensureServer?: () => Promise<boolean>) {}

  /** The stored session, read once. Signing in is local: no network is needed to open the app again. */
  private async current(): Promise<{ email: string; token: string } | null> {
    if (this.session === undefined) {
      const stored = await readJson<StoredSession | null>(this.file, null);
      this.session = stored?.token ? { email: stored.email, token: decrypt(stored.token) } : null;
    }
    return this.session;
  }

  async state(): Promise<AuthState> {
    const session = await this.current();
    return { signedIn: Boolean(session), email: session?.email, server: SERVER_URL };
  }

  /** The bearer token for the chat gate. Null when nobody is signed in. */
  async token(): Promise<string | null> {
    return (await this.current())?.token ?? null;
  }

  signIn(email: string, password: string): Promise<AuthResult> {
    return this.authenticate('/signin', { email, password });
  }

  signUp(email: string, password: string): Promise<AuthResult> {
    return this.authenticate('/signup', { email, password });
  }

  async signOut(): Promise<void> {
    const token = await this.token();
    if (token) await this.request('/signout', {}, token).catch(() => undefined);
    this.session = null;
    await fs.rm(this.file, { force: true });
  }

  private async authenticate(route: string, body: Record<string, unknown>): Promise<AuthResult> {
    try {
      const response = await this.request(route, body).catch(async (error: unknown) => {
        if (!(await this.ensureServer?.())) throw error;
        return this.request(route, body);
      });
      const data = (await response.json()) as { token?: string; account?: { email: string }; error?: string };
      if (!response.ok || !data.token || !data.account) return { ok: false, error: data.error ?? 'Sign-in failed.' };
      this.session = { email: data.account.email, token: data.token };
      await writeJsonAtomic(this.file, { email: data.account.email, token: encrypt(data.token) } satisfies StoredSession);
      return { ok: true, state: await this.state() };
    } catch {
      const hint = process.env.GHEBOT_SERVER ? 'Check that it is running.' : 'Restart ghebot to start it again.';
      return { ok: false, error: `Cannot reach the sign-in server at ${SERVER_URL}. ${hint}` };
    }
  }

  private request(route: string, body: Record<string, unknown>, token?: string): Promise<Response> {
    return fetch(`${SERVER_URL}${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
}
