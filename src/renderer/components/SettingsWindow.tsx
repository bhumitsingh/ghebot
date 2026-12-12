import { useEffect, useState } from 'react';
import type { ProviderPreset } from '../../main/providers/registry';
import { AUTO_REVIEW_LABELS, AUTO_REVIEW_TOOLS, MAX_AUTO_REVIEW_RULES, type AutoReviewRule, type AutoReviewTool } from '../../shared/autoReview';
import type { Appearance, PermissionMode, PublicSettings, SettingsUpdate, UsageSummary, UsageTotals, VaultEntry } from '../../shared/types';
import { HELPER_BOTS } from '../../shared/bots';
import { MAX_VAULT_ENTRIES, MAX_VAULT_VALUE } from '../../shared/vault';

export type SettingsPane = 'general' | 'auto-review' | 'vault' | 'usage' | 'model';

const PANES: Array<{ id: SettingsPane; label: string; hint: string }> = [
  { id: 'general', label: 'General', hint: 'Appearance, spelling, microphone and the GPU' },
  { id: 'auto-review', label: 'Auto-review', hint: 'Rules for which actions ask you first' },
  { id: 'vault', label: 'Vault', hint: 'Named secrets, kept encrypted' },
  { id: 'usage', label: 'Usage', hint: 'Tokens used by chats and helper bots' },
  { id: 'model', label: 'Model & workspace', hint: 'Provider, key, folder and permissions' },
];

interface SettingsWindowProps {
  settings: PublicSettings;
  initialPane?: SettingsPane;
  onSave(update: SettingsUpdate): Promise<boolean>;
  onClose(): void;
}

/** Settings in panes, laid out like Grok Bot's: a list of panes on the left, the chosen one on the right. */
export function SettingsWindow({ settings, initialPane = 'general', onSave, onClose }: SettingsWindowProps) {
  const [pane, setPane] = useState<SettingsPane>(initialPane);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [general, setGeneral] = useState(settings.general);
  const [rules, setRules] = useState<AutoReviewRule[]>(settings.autoReview);
  const [delegation, setDelegation] = useState(settings.delegation);
  const [restartNeeded, setRestartNeeded] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async (update: SettingsUpdate) => {
    setSaving(true);
    setError(null);
    try {
      await onSave({ general, autoReview: rules, delegation, ...update });
      // The GPU setting only applies after a restart, so keep the window open and offer one.
      if (general.hardwareAcceleration !== settings.general.hardwareAcceleration) setRestartNeeded(true);
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const current = PANES.find((item) => item.id === pane)!;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings-window" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(event) => event.stopPropagation()}>
        <nav className="settings-nav" aria-label="Settings panes">
          <h2 id="settings-title">Settings</h2>
          {PANES.map((item) => (
            <button key={item.id} className={`settings-pane-button ${item.id === pane ? 'active' : ''}`} aria-current={item.id === pane} onClick={() => setPane(item.id)}>
              {item.label}
            </button>
          ))}
        </nav>

        <section className="settings-content">
          <header className="settings-content-head">
            <div>
              <h3>{current.label}</h3>
              <p className="muted small">{current.hint}</p>
            </div>
            <button className="circle-button small" title="Close settings" aria-label="Close settings" onClick={onClose}>
              ×
            </button>
          </header>

          <div className="settings-body">
            {pane === 'general' && (
              <GeneralPane
                general={general}
                onChange={(change) => setGeneral({ ...general, ...change })}
                delegation={delegation}
                onDelegation={setDelegation}
                restartNeeded={restartNeeded}
                onRestart={() => void window.agent.restartApp()}
              />
            )}
            {pane === 'auto-review' && <AutoReviewPane rules={rules} onChange={setRules} />}
            {pane === 'vault' && <VaultPane />}
            {pane === 'usage' && <UsagePane />}
            {pane === 'model' && <ModelPane settings={settings} onSave={save} onClose={onClose} />}
          </div>

          {pane !== 'vault' && pane !== 'usage' && pane !== 'model' && (
            <footer className="settings-footer">
              {error && <span className="settings-error" role="alert">{error}</span>}
              <button className="pill-button" onClick={onClose}>Cancel</button>
              <button
                className="pill-button primary"
                disabled={saving}
                onClick={() => {
                  const gpuChanged = general.hardwareAcceleration !== settings.general.hardwareAcceleration;
                  void save({}).then((ok) => ok && !gpuChanged && onClose());
                }}
              >
                Save
              </button>
            </footer>
          )}
        </section>
      </div>
    </div>
  );
}

function GeneralPane({
  general,
  onChange,
  delegation,
  onDelegation,
  restartNeeded,
  onRestart,
}: {
  general: PublicSettings['general'];
  onChange(change: Partial<PublicSettings['general']>): void;
  delegation: boolean;
  onDelegation(value: boolean): void;
  restartNeeded: boolean;
  onRestart(): void;
}) {
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => setMicrophones(devices.filter((device) => device.kind === 'audioinput')))
      .catch(() => setMicrophones([]));
  }, []);

  return (
    <div className="settings-section">
      <label className="side-field">
        <span>Appearance</span>
        <select value={general.appearance} onChange={(event) => onChange({ appearance: event.target.value as Appearance })}>
          <option value="system">Follow system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>

      <label className="check-row">
        <input type="checkbox" checked={general.spellcheck} onChange={(event) => onChange({ spellcheck: event.target.checked })} />
        <span>
          Check spelling while typing
          <span className="muted small">Underlines misspelled words in the message box and fields.</span>
        </span>
      </label>

      <label className="side-field">
        <span>Microphone</span>
        <select value={general.microphoneId ?? ''} onChange={(event) => onChange({ microphoneId: event.target.value || undefined })}>
          <option value="">System default</option>
          {microphones.map((device, index) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || `Microphone ${index + 1}`}
            </option>
          ))}
        </select>
        <small>Used for push-to-talk. If the chosen microphone is unplugged, the system default is used.</small>
      </label>

      <label className="check-row">
        <input type="checkbox" checked={general.hardwareAcceleration} onChange={(event) => onChange({ hardwareAcceleration: event.target.checked })} />
        <span>
          Use hardware acceleration
          <span className="muted small">Lets the graphics card draw the window. Turn it off if the window flickers or stays blank. Takes effect after a restart.</span>
        </span>
      </label>
      {restartNeeded && (
        <div className="restart-note">
          <span>Restart Agent Desk to apply the graphics setting.</span>
          <button className="pill-button" onClick={onRestart}>Restart now</button>
        </div>
      )}

      <label className="check-row">
        <input type="checkbox" checked={delegation} onChange={(event) => onDelegation(event.target.checked)} />
        <span>
          Let the agent use helper bots
          <span className="muted small"> {Object.values(HELPER_BOTS).map((bot) => bot.name).join(', ')} work on subtasks. Their actions still ask for approval.</span>
        </span>
      </label>
    </div>
  );
}

function AutoReviewPane({ rules, onChange }: { rules: AutoReviewRule[]; onChange(rules: AutoReviewRule[]): void }) {
  const update = (index: number, change: Partial<AutoReviewRule>) => onChange(rules.map((rule, position) => (position === index ? { ...rule, ...change } : rule)));
  const add = () =>
    onChange([...rules, { id: crypto.randomUUID(), tool: 'run_command', pattern: '', action: 'allow' }]);

  return (
    <div className="settings-section">
      <p className="muted small">
        Rules decide which actions wait for your approval. <strong>Always allow</strong> skips the prompt for a match; <strong>Ask first</strong> always prompts, and wins over an allow rule.
        Denied commands, read-only mode and the read-only helper limits still apply. Rules only change prompts, never what is refused.
      </p>
      {rules.length === 0 && <p className="muted small">No rules yet. Approval prompts work as usual.</p>}
      <ul className="rule-list">
        {rules.map((rule, index) => (
          <li key={rule.id} className="rule-row">
            <select value={rule.tool} onChange={(event) => update(index, { tool: event.target.value as AutoReviewTool })} aria-label="Action">
              {AUTO_REVIEW_TOOLS.map((tool) => (
                <option key={tool} value={tool}>
                  {AUTO_REVIEW_LABELS[tool]}
                </option>
              ))}
            </select>
            <input
              value={rule.pattern}
              aria-label="Match"
              placeholder={rule.tool === 'run_command' ? 'program, e.g. npm' : 'path, e.g. docs/*'}
              onChange={(event) => update(index, { pattern: event.target.value })}
            />
            <select value={rule.action} onChange={(event) => update(index, { action: event.target.value as AutoReviewRule['action'] })} aria-label="Decision">
              <option value="allow">Always allow</option>
              <option value="ask">Ask first</option>
            </select>
            <button className="circle-button small" title="Remove rule" aria-label="Remove rule" onClick={() => onChange(rules.filter((_, position) => position !== index))}>
              ×
            </button>
          </li>
        ))}
      </ul>
      {rules.length < MAX_AUTO_REVIEW_RULES && (
        <button className="pill-button" onClick={add}>
          Add rule
        </button>
      )}
    </div>
  );
}

function VaultPane() {
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const refresh = () => void window.agent.listVault().then(setEntries);
  useEffect(refresh, []);

  const submit = async () => {
    setError(null);
    setSaved(null);
    try {
      const entry = await window.agent.saveVaultEntry({ id: editing ?? undefined, name, value });
      setSaved(`Saved "${entry.name}". The value is now hidden.`);
      setName('');
      setValue('');
      setEditing(null);
      refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the secret.');
    }
  };

  const remove = async (entry: VaultEntry) => {
    if (!window.confirm(`Delete "${entry.name}"? This cannot be undone.`)) return;
    await window.agent.deleteVaultEntry(entry.id);
    refresh();
  };

  return (
    <div className="settings-section">
      <p className="muted small">
        Keep API keys and tokens here instead of in chats or files. Saved values are never shown again, so a blank field is not proof of anything; replace the value to change it.
        Up to {MAX_VAULT_ENTRIES} secrets, {MAX_VAULT_VALUE} characters each.
      </p>

      {entries.length > 0 && (
        <ul className="rule-list">
          {entries.map((entry) => (
            <li key={entry.id} className="rule-row vault-row">
              <span className="vault-name">{entry.name}</span>
              <span className="muted small">Updated {new Date(entry.updatedAt).toLocaleDateString()}</span>
              <span className="vault-value">••••••••</span>
              <button className="link-button small" onClick={() => { setEditing(entry.id); setName(entry.name); setValue(''); setSaved(null); }}>
                Replace
              </button>
              <button className="link-button small danger-text" onClick={() => void remove(entry)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="vault-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h4>{editing ? 'Replace a secret' : 'Add a secret'}</h4>
        <input value={name} placeholder="Name, e.g. GitHub token" maxLength={60} onChange={(event) => setName(event.target.value)} aria-label="Secret name" />
        <input
          type="password"
          value={value}
          placeholder={editing ? 'New value' : 'Paste the value'}
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_VAULT_VALUE}
          onChange={(event) => setValue(event.target.value)}
          aria-label="Secret value"
        />
        {error && <span className="settings-error" role="alert">{error}</span>}
        {saved && <span className="muted small">{saved}</span>}
        <div className="modal-actions">
          {editing && (
            <button type="button" className="pill-button" onClick={() => { setEditing(null); setName(''); setValue(''); }}>
              Cancel
            </button>
          )}
          <button type="submit" className="pill-button primary" disabled={!name.trim() || !value.trim()}>
            {editing ? 'Replace' : 'Save secret'}
          </button>
        </div>
      </form>
    </div>
  );
}

function UsagePane() {
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void window.agent.getUsage().then(setUsage).catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="settings-error">Usage could not be loaded.</p>;
  if (!usage) return <p className="muted small">Loading…</p>;

  const helpers = Object.entries(HELPER_BOTS).map(([id, bot]) => ({ id, name: bot.name, totals: usage.bots[id] }));
  return (
    <div className="settings-section">
      <div className="usage-grid">
        <Stat label="Input tokens" totals={usage.total} value={usage.total.input} />
        <Stat label="Output tokens" totals={usage.total} value={usage.total.output} />
      </div>
      <p className="muted small">
        Counts come from the model provider's reply. Providers that don't report counts show as “not reported”. Figures cover the chats saved on this computer.
      </p>

      <h4>Helper bots</h4>
      <table className="usage-table">
        <thead>
          <tr>
            <th>Bot</th>
            <th>Input</th>
            <th>Output</th>
          </tr>
        </thead>
        <tbody>
          {helpers.map((helper) => (
            <tr key={helper.id}>
              <td>{helper.name}</td>
              <td>{helper.totals?.reported ? helper.totals.input.toLocaleString() : 'not reported'}</td>
              <td>{helper.totals?.reported ? helper.totals.output.toLocaleString() : 'not reported'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h4>Chats</h4>
      {usage.chats.length === 0 ? (
        <p className="muted small">No token counts yet.</p>
      ) : (
        <table className="usage-table">
          <thead>
            <tr>
              <th>Chat</th>
              <th>Input</th>
              <th>Output</th>
            </tr>
          </thead>
          <tbody>
            {usage.chats.slice(0, 20).map((chat) => (
              <tr key={chat.id}>
                <td className="usage-chat">{chat.title}</td>
                <td>{chat.reported ? chat.input.toLocaleString() : 'not reported'}</td>
                <td>{chat.reported ? chat.output.toLocaleString() : 'not reported'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Stat({ label, totals, value }: { label: string; totals: UsageTotals; value: number }) {
  return (
    <div className="usage-stat">
      <span className="muted small">{label}</span>
      <strong>{totals.reported ? value.toLocaleString() : 'not reported'}</strong>
    </div>
  );
}

function ModelPane({ settings, onSave, onClose }: { settings: PublicSettings; onSave(update: SettingsUpdate): Promise<boolean>; onClose(): void }) {
  const [presets, setPresets] = useState<ProviderPreset[]>([]);
  const [providerId, setProviderId] = useState(settings.provider.providerId);
  const [baseUrl, setBaseUrl] = useState(settings.provider.baseUrl);
  const [model, setModel] = useState(settings.provider.model);
  const [transcriptionModel, setTranscriptionModel] = useState(settings.provider.transcriptionModel ?? '');
  const [apiKey, setApiKey] = useState('');
  const [workspace, setWorkspace] = useState(settings.workspace);
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt);
  const [mode, setMode] = useState<PermissionMode>(settings.permissions.mode);
  const [denylist, setDenylist] = useState(settings.permissions.denylist.join('\n'));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void window.agent.getProviderPresets().then(setPresets);
  }, []);

  const applyPreset = (id: string) => {
    const preset = presets.find((item) => item.id === id);
    setProviderId(id as ProviderPreset['id']);
    if (preset) {
      setBaseUrl(preset.baseUrl);
      setModel(preset.model);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const ok = await onSave({
        provider: {
          providerId,
          baseUrl,
          model,
          transcriptionModel,
          // Blank means "keep the stored key". An explicit null would clear it.
          ...(apiKey ? { apiKey } : {}),
        },
        workspace,
        systemPrompt,
        permissions: {
          mode,
          denylist: denylist.split('\n').map((line) => line.trim()).filter(Boolean),
        },
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="settings-section"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="side-field">
        <span>Provider</span>
        <select value={providerId} onChange={(event) => applyPreset(event.target.value)}>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
      <label className="side-field">
        <span>Base URL</span>
        <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
      </label>
      <label className="side-field">
        <span>Model</span>
        <input value={model} onChange={(event) => setModel(event.target.value)} />
      </label>
      <label className="side-field">
        <span>Transcription model (voice input, OpenAI-compatible servers)</span>
        <input value={transcriptionModel} placeholder="e.g. whisper-1" onChange={(event) => setTranscriptionModel(event.target.value)} />
      </label>
      <label className="side-field">
        <span>
          API key {settings.provider.hasApiKey && <span className="muted">(saved; leave blank to keep)</span>}
        </span>
        <input type="password" value={apiKey} autoComplete="off" onChange={(event) => setApiKey(event.target.value)} />
      </label>
      <label className="side-field">
        <span>Workspace folder</span>
        <div className="row">
          <input value={workspace} onChange={(event) => setWorkspace(event.target.value)} />
          <button
            type="button"
            className="pill-button"
            onClick={async () => {
              const picked = await window.agent.pickWorkspace();
              if (picked) setWorkspace(picked);
            }}
          >
            Choose…
          </button>
        </div>
      </label>
      <label className="side-field">
        <span>Permission mode</span>
        <select value={mode} onChange={(event) => setMode(event.target.value as PermissionMode)}>
          <option value="ask">Ask before every file write and command</option>
          <option value="auto-edit">Auto-approve file writes in the workspace; ask for commands</option>
          <option value="read-only">Read-only: never write files or run commands</option>
        </select>
      </label>
      <label className="side-field">
        <span>
          Extra denied commands <span className="muted">(one per line: a program like <code>docker</code>, or a phrase like <code>push --force</code>)</span>
        </span>
        <textarea rows={3} value={denylist} placeholder={'docker\npush --force'} onChange={(event) => setDenylist(event.target.value)} />
        <span className="muted small">Always blocked: sudo, su, mkfs, shutdown/reboot, rm -rf / or ~, writes to disk devices, piping downloads into a shell.</span>
      </label>
      <label className="side-field">
        <span>System prompt</span>
        <textarea rows={4} value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} />
      </label>
      <div className="settings-footer">
        <button type="button" className="pill-button" onClick={onClose}>Cancel</button>
        <button type="submit" className="pill-button primary" disabled={saving}>Save</button>
      </div>
    </form>
  );
}
