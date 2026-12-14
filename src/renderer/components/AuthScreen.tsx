import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AuthResult, AuthState } from '../../shared/auth';

interface AuthScreenProps {
  state: AuthState;
  onSignedIn(state: AuthState): void;
}

/** Full-window sign-in and sign-up. The chat stays locked until this succeeds. */
export function AuthScreen({ state, onSignedIn }: AuthScreenProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => emailInput.current?.focus(), [mode]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const call = mode === 'signin' ? window.agent.signIn : window.agent.signUp;
    const result: AuthResult = await call(email.trim(), password);
    setBusy(false);
    if (result.ok) onSignedIn(result.state);
    else setError(result.error);
  };

  const signingUp = mode === 'signup';
  return (
    <div className="auth-screen">
      <section className="auth-hero" aria-hidden>
        <span className="kicker">000 · ghebot</span>
        <h2 className="auth-headline">
          Bots that work.
          <br />
          Proven,
          <br />
          not promised.
        </h2>
        <p className="auth-tagline">They run on your computer, show every step, and ask before they touch anything.</p>
        <div className="auth-tags">
          <span className="tag accent">LOCAL_FIRST</span>
          <span className="tag">ASK_BEFORE_ACT</span>
          <span className="tag">OPEN_MODELS</span>
        </div>
      </section>

      <form className="auth-card" onSubmit={(event) => void submit(event)} aria-labelledby="auth-title">
        <h1 id="auth-title">{signingUp ? 'Create account' : 'Sign in'}</h1>
        <p className="auth-hint">{signingUp ? 'An email and a password of at least 8 characters.' : 'Your bots stay on this computer.'}</p>

        <label className="side-field">
          <span>Email</span>
          <input
            ref={emailInput}
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
          />
        </label>
        <label className="side-field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            placeholder="8 characters or more"
            required
            minLength={signingUp ? 8 : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>

        {error && <p className="side-error" role="alert">{error}</p>}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? 'Please wait…' : signingUp ? 'Create account' : "Let's go"}
        </button>
        <button
          type="button"
          className="auth-switch"
          onClick={() => {
            setMode(signingUp ? 'signin' : 'signup');
            setError(null);
          }}
          disabled={busy}
        >
          {signingUp ? 'Have an account? Sign in' : 'New here? Create an account'}
        </button>
        <p className="auth-server">Server: {state.server}</p>
      </form>
    </div>
  );
}
