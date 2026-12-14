import { useEffect, useRef, useState } from 'react';
import type { ProviderPreset } from '../../shared/providers';
import { AUTO_REVIEW_LABELS, AUTO_REVIEW_TOOLS, MAX_AUTO_REVIEW_RULES, ruleProblem, type AutoReviewRule, type AutoReviewTool } from '../../shared/autoReview';
import type { Appearance, PermissionMode, PublicSettings, SettingsUpdate, UsageSummary, UsageTotals, VaultEntry } from '../../shared/types';
import { HELPER_BOTS } from '../../shared/bots';
import { isSelectOpen, Select } from './Select';
import { Switch } from './Switch';
import { MAX_VAULT_ENTRIES, MAX_VAULT_VALUE } from '../../shared/vault';
import { MAX_CONNECTIONS, type ConnectionState, type ConnectionTransport, type PublicConnection } from '../../shared/connections';
import { CATALOG_CATEGORIES, CONNECTION_CATALOG, type CatalogCategory, type CatalogEntry } from '../../shared/connectionCatalog';
import { ConnectionIcon } from '../connectionIcons';
import type { ConnectionInput } from '../../shared/api';
import { SearchIcon } from './Icons';
import { KeyringWarning } from './KeyringWarning';
import { BUILTIN_DENIED_PROGRAMS } from '../../shared/denylist';

export type SettingsPane = 'general' | 'auto-review' | 'vault' | 'connections' | 'usage' | 'model';

const PANES: Array<{ id: SettingsPane; label: string; hint: string }> = [
  { id: 'general', label: 'General', hint: 'Appearance, spelling, microphone, the GPU, reactions, artifacts and helper bots' },
  { id: 'auto-review', label: 'Auto-review', hint: 'Rules for which actions ask you first' },
  { id: 'vault', label: 'Vault', hint: 'Named secrets, kept encrypted' },
  { id: 'connections', label: 'Connections', hint: 'Connect apps and tools. Changes save at once, and every tool call asks you first.' },
  { id: 'usage', label: 'Usage', hint: 'Tokens used by bots and their helpers' },
  { id: 'model', label: 'Model & workspace', hint: 'Provider, key, folder and permissions' },
];

interface SettingsWindowProps {
  settings: PublicSettings;
  initialPane?: SettingsPane;
  onSave(update: SettingsUpdate): Promise<boolean>;
  /** Settings saved by a pane on its own (Connections), so the window's copy stays current. */
  onSettingsChange(settings: PublicSettings): void;
  onClose(): void;
}

/** Settings in panes, laid out like Grok Bot's: a list of panes on the left, the chosen one on the right. */
export function SettingsWindow({ settings, initialPane = 'general', onSave, onClose, onSettingsChange }: SettingsWindowProps) {
  const [pane, setPane] = useState<SettingsPane>(initialPane);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [general, setGeneral] = useState(settings.general);
  const [rules, setRules] = useState<AutoReviewRule[]>(settings.autoReview);
  const [delegation, setDelegation] = useState(settings.delegation);
  const [restartNeeded, setRestartNeeded] = useState(false);
  const pickerWasOpen = useRef(false);

  useEffect(() => {
    // A dropdown that handled Escape marks the event; only close the window when nothing else did.
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !event.defaultPrevented && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async (update: SettingsUpdate) => {
    // Every save sends the rules, so a rule that would be dropped blocks all saves until it is fixed.
    if (rules.some((rule) => ruleProblem(rule))) {
      setPane('auto-review');
      setError('Fix the highlighted Auto-review rules before saving.');
      return false;
    }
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
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        // A click that only dismisses an open dropdown must not also close the window.
        if (event.target === event.currentTarget) pickerWasOpen.current = isSelectOpen();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pickerWasOpen.current) onClose();
        pickerWasOpen.current = false;
      }}
    >
      <div className="modal settings-window" data-strip="settings.section" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(event) => event.stopPropagation()}>
        <header className="settings-top">
          <h2 id="settings-title">Settings.</h2>
          <button className="circle-button small" title="Close settings" aria-label="Close settings" onClick={onClose}>
            ×
          </button>
        </header>

        <nav className="settings-pills" aria-label="Settings panes">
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
            {pane === 'connections' && <ConnectionsPane settings={settings} onSettingsChange={onSettingsChange} />}
            {pane === 'usage' && <UsagePane />}
            {pane === 'model' && <ModelPane settings={settings} onSave={save} onClose={onClose} />}
          </div>

          {/* Panes with their own save button (Model, Connections) or nothing to save (Vault, Usage) skip this footer. */}
          {(pane === 'general' || pane === 'auto-review') && (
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
      <div className="settings-field">
        <span className="settings-field-label">Appearance</span>
        <Select<Appearance>
          aria-label="Appearance"
          value={general.appearance}
          onChange={(appearance) => onChange({ appearance })}
          options={[
            { value: 'system', label: 'Follow system' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>

      <SettingRow
        title="Emoji reactions"
        hint="Bots react to your messages with one emoji, only when it fits."
        label="Emoji reactions"
        checked={general.reactions}
        onChange={(reactions) => onChange({ reactions })}
      />

      <SettingRow
        title="Artifacts"
        hint="Bots put pages, documents, diagrams and code files in a side panel, with versions. They open sealed, with no network."
        label="Artifacts"
        checked={general.artifacts}
        onChange={(artifacts) => onChange({ artifacts })}
      />

      <SettingRow
        title="Check spelling while typing"
        hint="Underlines misspelled words in the message box and fields."
        label="Check spelling while typing"
        checked={general.spellcheck}
        onChange={(spellcheck) => onChange({ spellcheck })}
      />

      <div className="settings-field">
        <span className="settings-field-label">Microphone</span>
        <Select<string>
          aria-label="Microphone"
          value={general.microphoneId ?? ''}
          onChange={(value) => onChange({ microphoneId: value || undefined })}
          options={[
            { value: '', label: 'System default' },
            ...microphones.map((device, index) => ({ value: device.deviceId, label: device.label || `Microphone ${index + 1}` })),
          ]}
        />
        <span className="settings-field-hint">Used for push-to-talk. If the chosen microphone is unplugged, the system default is used.</span>
      </div>

      <SettingRow
        title="Use hardware acceleration"
        hint="Lets the graphics card draw the window. Turn it off if the window flickers or stays blank. Takes effect after a restart."
        label="Use hardware acceleration"
        checked={general.hardwareAcceleration}
        onChange={(hardwareAcceleration) => onChange({ hardwareAcceleration })}
      />
      {restartNeeded && (
        <div className="restart-note">
          <span>Restart ghebot to apply the graphics setting.</span>
          <button className="pill-button" onClick={onRestart}>Restart now</button>
        </div>
      )}

      <SettingRow
        title="Let the agent use helper bots"
        hint={`${Object.values(HELPER_BOTS).map((bot) => bot.name).join(', ')} work on subtasks. Their actions still ask for approval.`}
        label="Let the agent use helper bots"
        checked={delegation}
        onChange={onDelegation}
      />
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
        {rules.map((rule, index) => {
          const problem = ruleProblem(rule);
          return (
          <li key={rule.id} className="rule-row">
            <Select<AutoReviewTool>
              aria-label="Action"
              value={rule.tool}
              onChange={(tool) => update(index, { tool })}
              options={AUTO_REVIEW_TOOLS.map((tool) => ({ value: tool, label: AUTO_REVIEW_LABELS[tool] }))}
            />
            <input
              value={rule.pattern}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? `rule-problem-${rule.id}` : undefined}
              aria-label="Match"
              placeholder={rule.tool === 'run_command' ? 'program, e.g. npm' : 'path, e.g. docs/*'}
              onChange={(event) => update(index, { pattern: event.target.value })}
            />
            <Select<AutoReviewRule['action']>
              aria-label="Decision"
              value={rule.action}
              onChange={(action) => update(index, { action })}
              options={[
                { value: 'allow', label: 'Always allow' },
                { value: 'ask', label: 'Ask first' },
              ]}
            />
            <button className="circle-button small" title="Remove rule" aria-label="Remove rule" onClick={() => onChange(rules.filter((_, position) => position !== index))}>
              ×
            </button>
            {problem && (
              <span id={`rule-problem-${rule.id}`} className="rule-problem" role="alert">
                {problem}
              </span>
            )}
          </li>
          );
        })}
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

      <h4>Bots</h4>
      {usage.chats.length === 0 ? (
        <p className="muted small">No token counts yet.</p>
      ) : (
        <table className="usage-table">
          <thead>
            <tr>
              <th>Bot</th>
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
      <strong className={totals.reported ? undefined : 'usage-stat-empty'}>{totals.reported ? value.toLocaleString() : 'not reported'}</strong>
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
        <Select<ProviderPreset['id']>
          aria-label="Provider"
          value={providerId}
          onChange={applyPreset}
          options={presets.map((preset) => ({ value: preset.id, label: preset.label }))}
        />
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
      {!settings.keychainAvailable && <KeyringWarning />}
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
        <Select<PermissionMode>
          aria-label="Permission mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'ask', label: 'Ask before every file write and command' },
            { value: 'auto-edit', label: 'Auto-approve file writes in the workspace; ask for commands' },
            { value: 'read-only', label: 'Read-only: never write files or run commands' },
          ]}
        />
      </label>
      <label className="side-field">
        <span>
          Extra denied commands <span className="muted">(one per line: a program like <code>docker</code>, or a phrase like <code>push --force</code>)</span>
        </span>
        <textarea rows={3} value={denylist} placeholder={'docker\npush --force'} onChange={(event) => setDenylist(event.target.value)} />
        <span className="muted small">
          Always blocked: the programs {BUILTIN_DENIED_PROGRAMS.join(', ')} (including variants like <code>mkfs.ext4</code>); recursive deletes of /, ~ or
          $HOME; <code>dd</code> or redirects onto disk devices; fork bombs; piping <code>curl</code> or <code>wget</code> into a shell; and
          <code> chmod 777 /</code>.
        </span>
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

const statesById = (states: ConnectionState[]): Record<string, ConnectionState> => Object.fromEntries(states.map((state) => [state.id, state]));

function statusText(state: ConnectionState | undefined): { text: string; tone: 'ok' | 'error' | 'muted' } {
  if (!state) return { text: 'Not started', tone: 'muted' };
  if (state.state === 'ready') return { text: `Connected · ${state.tools} ${state.tools === 1 ? 'tool' : 'tools'}`, tone: 'ok' };
  if (state.state === 'connecting') return { text: 'Connecting…', tone: 'muted' };
  if (state.state === 'error') return { text: state.error ?? 'Could not connect.', tone: 'error' };
  return { text: 'Off', tone: 'muted' };
}

/** What gets saved for a connection. Leaving out the token keeps the stored one. */
const asInput = ({ hasToken: _stored, ...connection }: PublicConnection): ConnectionInput => connection;

/** The part of a catalog entry being set up: a folder, a token, or both. */
interface SetupDraft {
  entry: CatalogEntry;
  path: string;
  token: string;
}

/**
 * Apps and tools from MCP servers, laid out like Grok Bot's Connect apps: your connections, then a searchable
 * catalog with a Connect button on each card. Every change saves at once and restarts only the servers it touches.
 */
function ConnectionsPane({ settings, onSettingsChange }: { settings: PublicSettings; onSettingsChange(settings: PublicSettings): void }) {
  const [list, setList] = useState<PublicConnection[]>(settings.connections);
  const [states, setStates] = useState<Record<string, ConnectionState>>({});
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CatalogCategory | 'all'>('all');
  const [setup, setSetup] = useState<SetupDraft | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tokenDrafts, setTokenDrafts] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState({ open: false, name: '', transport: 'stdio' as ConnectionTransport, target: '', token: '' });

  useEffect(() => {
    void window.agent.getConnectionStates().then((current) => setStates(statesById(current)));
  }, []);

  /** Saves the whole list. `busy` names the card that shows "Connecting…" meanwhile. */
  const persist = async (next: ConnectionInput[], busy: string): Promise<boolean> => {
    setBusyId(busy);
    setError(null);
    try {
      const result = await window.agent.saveConnections(next);
      setList(result.settings.connections);
      onSettingsChange(result.settings);
      setStates(statesById(result.states));
      return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const connectEntry = async (entry: CatalogEntry, folder: string, token: string) => {
    const id = crypto.randomUUID();
    const connection: ConnectionInput =
      entry.transport === 'stdio'
        ? { id, name: entry.name, transport: 'stdio', command: entry.command, args: (entry.args ?? []).map((arg) => (arg === '{path}' ? folder : arg)), enabled: true, catalogId: entry.id }
        : { id, name: entry.name, transport: 'http', url: entry.url, enabled: true, catalogId: entry.id, ...(token.trim() ? { token: token.trim() } : {}) };
    if (await persist([...list.map(asInput), connection], entry.id)) setSetup(null);
  };

  const startConnect = (entry: CatalogEntry) => {
    if (list.length >= MAX_CONNECTIONS) return setError(`Up to ${MAX_CONNECTIONS} connections.`);
    if (entry.path || entry.token) setSetup({ entry, path: entry.path ? settings.workspace : '', token: '' });
    else void connectEntry(entry, '', '');
  };

  const addCustom = async () => {
    const address = custom.target.trim();
    if (!custom.name.trim()) return setError('Give the connection a name.');
    if (list.length >= MAX_CONNECTIONS) return setError(`Up to ${MAX_CONNECTIONS} connections.`);
    if (custom.transport === 'stdio' && !address) return setError('Enter the command that starts the server.');
    if (custom.transport === 'http' && !/^https?:\/\/\S+$/.test(address)) return setError('The address must start with http:// or https://.');
    const id = crypto.randomUUID();
    const [command, ...args] = address.split(/\s+/);
    const connection: ConnectionInput =
      custom.transport === 'stdio'
        ? { id, name: custom.name.trim(), transport: 'stdio', command, args, enabled: true }
        : { id, name: custom.name.trim(), transport: 'http', url: address, enabled: true, ...(custom.token.trim() ? { token: custom.token.trim() } : {}) };
    if (await persist([...list.map(asInput), connection], id)) setCustom({ open: false, name: '', transport: 'stdio', target: '', token: '' });
  };

  const added = new Set(list.map((item) => item.catalogId).filter(Boolean));
  const connected = list.filter((item) => states[item.id]?.state === 'ready').length;
  const needle = query.trim().toLowerCase();
  const matches = CONNECTION_CATALOG.filter(
    (entry) =>
      (category === 'all' || entry.category === category) &&
      (!needle || entry.name.toLowerCase().includes(needle) || entry.description.toLowerCase().includes(needle)),
  );
  const sections: Array<{ title: string; entries: CatalogEntry[] }> =
    needle || category !== 'all'
      ? [{ title: needle ? 'Results' : CATALOG_CATEGORIES[category as CatalogCategory], entries: matches }]
      : [
          { title: 'Recommended for you', entries: matches.filter((entry) => entry.recommended) },
          ...(Object.keys(CATALOG_CATEGORIES) as CatalogCategory[]).map((key) => ({
            title: CATALOG_CATEGORIES[key],
            entries: matches.filter((entry) => entry.category === key && !entry.recommended),
          })),
        ].filter((section) => section.entries.length > 0);

  const card = (entry: CatalogEntry) => {
    const isAdded = added.has(entry.id);
    const isSetup = setup?.entry.id === entry.id;
    return (
      <div key={entry.id} className={`app-card ${isSetup ? 'expanded' : ''}`}>
        <div className="app-card-main">
          <ConnectionIcon name={entry.name} catalogId={entry.id} size={40} />
          <div className="app-text">
            <strong>{entry.name}</strong>
            <span title={entry.description}>{entry.description}</span>
            {entry.needs && <em>Needs {entry.needs}</em>}
          </div>
          <button
            type="button"
            className="pill-button app-connect"
            disabled={isAdded || busyId !== null || isSetup}
            onClick={() => startConnect(entry)}
          >
            {busyId === entry.id ? 'Connecting…' : isAdded ? 'Added' : 'Connect'}
          </button>
        </div>
        {isSetup && setup && (
          <div className="app-setup">
            {entry.path && (
              <label className="side-field">
                <span>{entry.path.label}</span>
                <input value={setup.path} onChange={(event) => setSetup({ ...setup, path: event.target.value })} />
              </label>
            )}
            {entry.token && (
              <label className="side-field">
                <span>
                  {entry.token.label}
                  {entry.token.url && (
                    <>
                      {' · '}
                      <a href={entry.token.url} target="_blank" rel="noreferrer">Create one</a>
                    </>
                  )}
                </span>
                <input type="password" autoComplete="off" value={setup.token} onChange={(event) => setSetup({ ...setup, token: event.target.value })} />
              </label>
            )}
            <div className="connection-actions">
              <button type="button" className="pill-button" onClick={() => setSetup(null)}>Cancel</button>
              <button
                type="button"
                className="pill-button primary"
                disabled={busyId !== null || (entry.path && !setup.path.trim()) || (entry.token?.required && !setup.token.trim()) || false}
                onClick={() => void connectEntry(entry, setup.path.trim(), setup.token)}
              >
                {busyId === entry.id ? 'Connecting…' : 'Connect'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="settings-section connections-pane">
      <div className="apps-toolbar">
        <label className="apps-search">
          <SearchIcon size={16} />
          <input placeholder="Search apps and tools" aria-label="Search apps and tools" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <span className="apps-count">{connected} connected</span>
      </div>
      <div className="apps-filters" role="tablist" aria-label="Categories">
        {(['all', ...Object.keys(CATALOG_CATEGORIES)] as Array<CatalogCategory | 'all'>).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={category === key} className={`apps-filter ${category === key ? 'active' : ''}`} onClick={() => setCategory(key)}>
            {key === 'all' ? 'All' : CATALOG_CATEGORIES[key]}
          </button>
        ))}
      </div>
      {error && <p className="settings-error" role="alert">{error}</p>}

      {list.length > 0 && (
        <section className="apps-section">
          <h4>Your connections</h4>
          {list.map((item) => {
            const status = statusText(busyId === item.id ? { id: item.id, state: 'connecting', tools: 0 } : states[item.id]);
            return (
              <div key={item.id} className="connection-card">
                <div className="connection-head">
                  <ConnectionIcon name={item.name} catalogId={item.catalogId} detail={`${item.url ?? ''} ${item.command ?? ''} ${(item.args ?? []).join(' ')}`} size={30} />
                  <div className="connection-title">
                    <span className="setting-row-title">{item.name}</span>
                    <span className={`connection-status ${status.tone}`} title={status.text}>{status.text}</span>
                  </div>
                  <Switch
                    checked={item.enabled}
                    aria-label={`Use ${item.name}`}
                    disabled={busyId !== null}
                    onChange={(on) => void persist(list.map((other) => (other.id === item.id ? { ...asInput(other), enabled: on } : asInput(other))), item.id)}
                  />
                  <button
                    type="button"
                    className="circle-button small"
                    title={`Remove ${item.name}`}
                    aria-label={`Remove ${item.name}`}
                    disabled={busyId !== null}
                    onClick={() => window.confirm(`Remove ${item.name}? Its saved token is deleted too.`) && void persist(list.filter((other) => other.id !== item.id).map(asInput), item.id)}
                  >
                    ×
                  </button>
                </div>
                {item.transport === 'http' && (
                  <label className="side-field">
                    <span>Token</span>
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder={item.hasToken ? 'Saved. Type a new one to replace it.' : 'None'}
                      value={tokenDrafts[item.id] ?? ''}
                      onChange={(event) => setTokenDrafts({ ...tokenDrafts, [item.id]: event.target.value })}
                      onBlur={() => {
                        const token = tokenDrafts[item.id]?.trim();
                        if (!token) return;
                        setTokenDrafts({ ...tokenDrafts, [item.id]: '' });
                        void persist(list.map((other) => (other.id === item.id ? { ...asInput(other), token } : asInput(other))), item.id);
                      }}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </section>
      )}

      {sections.map((section) => (
        <section key={section.title} className="apps-section">
          <h4>{section.title}</h4>
          <div className="app-grid">{section.entries.map(card)}</div>
        </section>
      ))}
      {sections.length === 0 && <p className="muted">No apps match.</p>}

      <section className="apps-section">
        <h4>Custom server</h4>
        {!custom.open ? (
          <button type="button" className="pill-button apps-custom-button" onClick={() => setCustom({ ...custom, open: true })}>
            Add an MCP server by hand
          </button>
        ) : (
          <div className="connection-card connection-form">
            <div className="custom-name-row">
              <ConnectionIcon name={custom.name || 'New connection'} detail={custom.target} size={40} />
              <label className="side-field">
                <span>Name</span>
                <input value={custom.name} placeholder="e.g. Notes" onChange={(event) => setCustom({ ...custom, name: event.target.value })} />
              </label>
            </div>
            <label className="side-field">
              <span>Type</span>
              <Select<ConnectionTransport>
                aria-label="Connection type"
                value={custom.transport}
                onChange={(transport) => setCustom({ ...custom, transport })}
                options={[
                  { value: 'stdio', label: 'Local program (stdio)' },
                  { value: 'http', label: 'Remote address (HTTP)' },
                ]}
              />
            </label>
            <label className="side-field">
              <span>{custom.transport === 'stdio' ? 'Command, with its arguments separated by spaces' : 'Server address'}</span>
              <input
                value={custom.target}
                placeholder={custom.transport === 'stdio' ? 'e.g. node /path/to/server.js' : 'https://example.com/mcp'}
                onChange={(event) => setCustom({ ...custom, target: event.target.value })}
              />
            </label>
            {custom.transport === 'http' && (
              <label className="side-field">
                <span>Token (optional)</span>
                <input type="password" autoComplete="off" value={custom.token} onChange={(event) => setCustom({ ...custom, token: event.target.value })} />
              </label>
            )}
            <div className="connection-actions">
              <button type="button" className="pill-button" onClick={() => setCustom({ ...custom, open: false })}>Cancel</button>
              <button type="button" className="pill-button primary" disabled={busyId !== null} onClick={() => void addCustom()}>
                {busyId && !CONNECTION_CATALOG.some((entry) => entry.id === busyId) ? 'Connecting…' : 'Connect'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** A setting with a title, a short explanation and a switch on the right. */
function SettingRow({ title, hint, label, checked, onChange }: { title: string; hint: string; label: string; checked: boolean; onChange(value: boolean): void }) {
  return (
    <div className="setting-row">
      <div className="setting-row-text">
        <span className="setting-row-title">{title}</span>
        <span className="settings-field-hint">{hint}</span>
      </div>
      <Switch checked={checked} onChange={onChange} aria-label={label} />
    </div>
  );
}
