/** Sign-in state the renderer shows. The token never leaves the main process. */
export interface AuthState {
  signedIn: boolean;
  email?: string;
  /** The sign-in server this app talks to, shown on the sign-in screen. */
  server: string;
}

export type AuthResult = { ok: true; state: AuthState } | { ok: false; error: string };
