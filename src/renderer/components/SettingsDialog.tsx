import { useEffect, useState } from 'react';
import type { ProviderPreset } from '../../main/providers/registry';
import type { PermissionMode, PublicSettings, SettingsUpdate } from '../../shared/types';

interface SettingsDialogProps {
  settings: PublicSettings;
  onSave(update: SettingsUpdate): Promise<void>;
  onClose(): void;
}

export function SettingsDialog({ settings, onSave, onClose }: SettingsDialogProps) {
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
  const [delegation, setDelegation] = useState(settings.delegation);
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
      await onSave({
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
        delegation,
        permissions: {
          mode,
          denylist: denylist.split('\n').map((line) => line.trim()).filter(Boolean),
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <h2>Settings</h2>
        <label>
          Provider
          <select value={providerId} onChange={(event) => applyPreset(event.target.value)}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.label}</option>
            ))}
          </select>
        </label>
        <label>
          Base URL
          <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        </label>
        <label>
          Model
          <input value={model} onChange={(event) => setModel(event.target.value)} />
        </label>
        <label>
          Transcription model (voice input, OpenAI-compatible servers)
          <input value={transcriptionModel} placeholder="e.g. whisper-1" onChange={(event) => setTranscriptionModel(event.target.value)} />
        </label>
        <label>
          API key {settings.provider.hasApiKey && <span className="muted small">(saved; leave blank to keep)</span>}
          <input type="password" value={apiKey} autoComplete="off" onChange={(event) => setApiKey(event.target.value)} />
        </label>
        <label>
          Workspace folder
          <div className="row">
            <input value={workspace} onChange={(event) => setWorkspace(event.target.value)} />
            <button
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
        <label>
          Permission mode
          <select value={mode} onChange={(event) => setMode(event.target.value as PermissionMode)}>
            <option value="ask">Ask before every file write and command</option>
            <option value="auto-edit">Auto-approve file writes in the workspace; ask for commands</option>
            <option value="read-only">Read-only: never write files or run commands</option>
          </select>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={delegation} onChange={(event) => setDelegation(event.target.checked)} />
          <span>
            Let the agent use helper bots
            <span className="muted small"> Researcher, Coder and Reviewer work on subtasks in their own context. Their actions still ask for approval.</span>
          </span>
        </label>
        <label>
          Extra denied commands <span className="muted small">(one per line: a program like <code>docker</code>, or a phrase like <code>push --force</code>)</span>
          <textarea rows={3} value={denylist} placeholder={'docker\npush --force'} onChange={(event) => setDenylist(event.target.value)} />
          <span className="muted small">Always blocked: sudo, su, mkfs, shutdown/reboot, rm -rf / or ~, writes to disk devices, piping downloads into a shell.</span>
        </label>
        <label>
          System prompt
          <textarea rows={4} value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} />
        </label>
        <div className="modal-actions">
          <button className="pill-button" onClick={onClose}>Cancel</button>
          <button className="pill-button primary" onClick={save} disabled={saving}>Save</button>
        </div>
      </div>
    </div>
  );
}
