import { useEffect, useRef, useState } from 'react';
import type { ProviderPreset } from '../../shared/providers';
import { describeError, type FriendlyError } from '../../shared/errors';
import type { PublicSettings, SettingsUpdate } from '../../shared/types';
import { BotFace } from './BotFace';
import { KeyringWarning } from './KeyringWarning';

interface KeySetupDialogProps {
  settings: PublicSettings;
  /** Why the screen opened: first launch, or a chat that failed for lack of a valid key. */
  reason: 'welcome' | 'missing' | 'rejected';
  onSave(update: SettingsUpdate): Promise<void>;
  onClose(): void;
}

type Status = { state: 'idle' } | { state: 'checking' } | { state: 'failed'; error: FriendlyError } | { state: 'connected' };

const HEADINGS: Record<KeySetupDialogProps['reason'], { title: string; text: string }> = {
  welcome: { title: 'Welcome to ghebot', text: 'Connect a model provider to start chatting. Your key is encrypted and stays on this computer.' },
  missing: { title: 'Add an API key first', text: 'Your provider needs a key before it can answer. Your message is kept in the box.' },
  rejected: { title: 'Your API key was rejected', text: 'Paste a new key, or pick another provider.' },
};

export function KeySetupDialog({ settings, reason, onSave, onClose }: KeySetupDialogProps) {
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [providerId, setProviderId] = useState(settings.provider.providerId);
  const [baseUrl, setBaseUrl] = useState(settings.provider.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [reveal, setReveal] = useState(false);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  // Bumped on each failure so the shake animation replays.
  const [shakes, setShakes] = useState(0);
  const keyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void window.agent.getProviderPresets().then(setPresets);
    keyInput.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && status.state !== 'checking' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, status.state]);

  const preset = presets.find((item) => item.id === providerId);
  // Local servers (Ollama, vLLM) may need no key.
  const keyOptional = Boolean(preset?.keyOptional);
  const canConnect = status.state !== 'checking' && status.state !== 'connected' && (keyOptional || apiKey.trim().length > 0);

  const choose = (next: ProviderPreset) => {
    setProviderId(next.id);
    setBaseUrl(next.baseUrl);
    setStatus({ state: 'idle' });
    keyInput.current?.focus();
  };

  const save = async () => {
    await onSave({
      provider: {
        providerId,
        baseUrl,
        // Switching provider resets the model to that provider's default.
        ...(providerId !== settings.provider.providerId && preset ? { model: preset.model } : {}),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      },
    });
  };

  const connect = async () => {
    if (!canConnect) return;
    setStatus({ state: 'checking' });
    const result = await window.agent.testConnection({ providerId, baseUrl, apiKey: apiKey.trim() || undefined });
    if (!result.ok) {
      setStatus({ state: 'failed', error: describeError(result.error) });
      setShakes((count) => count + 1);
      window.setTimeout(() => keyInput.current?.select(), 0);
      return;
    }
    await save();
    setStatus({ state: 'connected' });
    window.setTimeout(onClose, 900);
  };

  const saveAnyway = async () => {
    await save();
    onClose();
  };

  const heading = HEADINGS[reason];

  return (
    <div className="modal-backdrop onboarding-backdrop">
      <form
        key={shakes}
        className={`modal onboarding ${status.state === 'failed' && shakes > 0 ? 'shake' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <div className={`onboarding-mascot ${status.state}`}>
          <BotFace bot="sprocket" active={status.state === 'checking'} delay={0} />
        </div>
        <div className="onboarding-heading">
          <h2 id="onboarding-title">{status.state === 'connected' ? "You're connected" : heading.title}</h2>
          <p className="muted">
            {status.state === 'connected'
              ? 'Say hello whenever you are ready.'
              : reason === 'welcome' && !settings.keychainAvailable
                ? 'Connect a model provider to start chatting. Your key stays on this computer.'
                : heading.text}
          </p>
        </div>

        <div className="provider-choices" role="radiogroup" aria-label="Provider">
          {presets.map((item) => (
            <button
              type="button"
              key={item.id}
              role="radio"
              aria-checked={item.id === providerId}
              className={`provider-choice ${item.id === providerId ? 'selected' : ''}`}
              onClick={() => choose(item)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {keyOptional && (
          <label>
            Base URL
            <input value={baseUrl} spellCheck={false} onChange={(event) => setBaseUrl(event.target.value)} />
          </label>
        )}

        <label>
          <span className="label-row">
            API key {keyOptional && <span className="muted small">(optional for local servers)</span>}
            {preset?.keyUrl && (
              <a className="small" href={preset.keyUrl} target="_blank" rel="noreferrer">
                Get a key ↗
              </a>
            )}
          </span>
          <span className="key-field">
            <input
              ref={keyInput}
              type={reveal ? 'text' : 'password'}
              value={apiKey}
              autoComplete="off"
              spellCheck={false}
              placeholder={settings.provider.hasApiKey ? 'A key is saved. Paste a new one to replace it.' : 'Paste your key'}
              aria-invalid={status.state === 'failed'}
              onChange={(event) => {
                setApiKey(event.target.value);
                if (status.state === 'failed') setStatus({ state: 'idle' });
              }}
            />
            <button type="button" className="link-button" onClick={() => setReveal((value) => !value)}>
              {reveal ? 'Hide' : 'Show'}
            </button>
          </span>
        </label>

        {!settings.keychainAvailable && <KeyringWarning />}

        {status.state === 'failed' && (
          <div className="onboarding-error" role="alert">
            <strong>{status.error.title}</strong>
            <span>{status.error.detail}</span>
          </div>
        )}

        <div className="modal-actions">
          {status.state === 'failed' && status.error.kind !== 'auth' ? (
            <button type="button" className="pill-button" onClick={() => void saveAnyway()}>Save anyway</button>
          ) : (
            <button type="button" className="pill-button" disabled={status.state === 'checking'} onClick={onClose}>
              {reason === 'welcome' ? 'Skip for now' : 'Cancel'}
            </button>
          )}
          <button type="submit" className={`pill-button primary ${status.state}`} disabled={!canConnect}>
            {status.state === 'checking' ? (
              <>
                <span className="spinner" aria-hidden /> Checking…
              </>
            ) : status.state === 'connected' ? (
              'Connected ✓'
            ) : (
              'Connect'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
