import { useEffect, useState } from 'react';
import type { ChatMessage, ToolCall } from '../../shared/types';
import { ARTIFACT_KIND_LABELS, cleanArtifactId, latest, type Artifact, type ArtifactKind, type ArtifactVersion } from '../../shared/artifacts';
import type { ArtifactViewRequest } from '../../shared/api';
import { ChevronIcon, CloseIcon } from './Icons';
import { Select } from './Select';
import { WindowControls } from './TopBar';

/** Which artifact the panel shows, and which version. A null version follows the latest. */
export interface ArtifactSelection {
  id: string;
  version: number | null;
}

type IconProps = { size?: number };
const stroke = (size: number) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
});

/** One small glyph per kind of artifact. */
export function ArtifactKindIcon({ kind, size = 20 }: IconProps & { kind: ArtifactKind }) {
  switch (kind) {
    case 'html':
      return <svg {...stroke(size)}><rect x="3" y="4.5" width="18" height="15" rx="2" /><path d="M3 9h18M6.5 6.8h.01M9 6.8h.01" /></svg>;
    case 'markdown':
      return <svg {...stroke(size)}><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z" /><path d="M14 3.5V8h4M9.5 12h6M9.5 15.5h6" /></svg>;
    case 'svg':
      return <svg {...stroke(size)}><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><circle cx="9" cy="9" r="1.8" /><path d="m20.5 15-5-5-9 10.5" /></svg>;
    case 'mermaid':
      return <svg {...stroke(size)}><rect x="3" y="3.5" width="7" height="5" rx="1" /><rect x="14" y="15.5" width="7" height="5" rx="1" /><rect x="14" y="3.5" width="7" height="5" rx="1" /><path d="M10 6h4M6.5 8.5V18h7.5" /></svg>;
    case 'code':
      return <svg {...stroke(size)}><path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5l-3 14" /></svg>;
  }
}

function currentTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** The app's theme, kept current when it changes. */
export function useTheme(): 'light' | 'dark' {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(currentTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

function request(version: ArtifactVersion, theme: 'light' | 'dark'): ArtifactViewRequest {
  return { kind: version.kind, title: version.title, content: version.content, theme, ...(version.language ? { language: version.language } : {}) };
}

/** The chat card for one artifact call. Clicking it opens that version in the panel. */
export function ArtifactCard({ call, result, artifacts, onOpen }: { call: ToolCall; result?: ChatMessage; artifacts: Artifact[]; onOpen(selection: ArtifactSelection): void }) {
  const id = cleanArtifactId(call.args.id);
  const artifact = artifacts.find((item) => item.id === id);
  const index = artifact?.versions.findIndex((version) => version.callId === call.id) ?? -1;
  const version = artifact && index >= 0 ? artifact.versions[index] : undefined;
  const name = version?.title ?? (typeof call.args.title === 'string' ? call.args.title : id ?? 'Artifact');

  if (!result || !version || !artifact) {
    const failed = Boolean(result?.isError);
    return (
      <div className={`artifact-card ${failed ? 'artifact-failed' : 'artifact-working'}`} title={failed ? result?.content : undefined}>
        <span className="artifact-card-icon">{typeof call.args.kind === 'string' && call.args.kind in ARTIFACT_KIND_LABELS ? <ArtifactKindIcon kind={call.args.kind as ArtifactKind} /> : <ArtifactKindIcon kind="code" />}</span>
        <span className="artifact-card-text">
          <strong>{name}</strong>
          <span>{failed ? `Not saved: ${result?.content ?? ''}` : 'Writing…'}</span>
        </span>
      </div>
    );
  }

  return (
    <button type="button" className="artifact-card" onClick={() => onOpen({ id: artifact.id, version: index })}>
      <span className="artifact-card-icon"><ArtifactKindIcon kind={version.kind} /></span>
      <span className="artifact-card-text">
        <strong>{version.title}</strong>
        <span>
          {ARTIFACT_KIND_LABELS[version.kind]}
          {version.language ? ` · ${version.language}` : ''}
          {artifact.versions.length > 1 ? ` · v${index + 1}` : ''}
        </span>
      </span>
      <span className="artifact-card-open">Open</span>
    </button>
  );
}

interface ArtifactPanelProps {
  artifacts: Artifact[];
  selection: ArtifactSelection;
  onSelect(selection: ArtifactSelection): void;
  onClose(): void;
  showWindowControls: boolean;
}

/** Side panel with the artifact's sealed preview, its source, and its versions. */
export function ArtifactPanel({ artifacts, selection, onSelect, onClose, showWindowControls }: ArtifactPanelProps) {
  const theme = useTheme();
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [url, setUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const artifact = artifacts.find((item) => item.id === selection.id) ?? artifacts[artifacts.length - 1];
  const count = artifact?.versions.length ?? 0;
  const index = artifact ? Math.min(selection.version ?? count - 1, count - 1) : -1;
  const version = artifact ? (artifact.versions[index] ?? latest(artifact)) : undefined;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Each version and theme gets a fresh sealed page from the main process.
  useEffect(() => {
    if (!version) return;
    let live = true;
    setUrl(null);
    void window.agent.viewArtifact(request(version, theme)).then((next) => live && setUrl(next));
    return () => {
      live = false;
    };
    // A new message rebuilds the artifact list; only a different version or theme needs a new page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version?.callId, theme]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!artifact || !version) return null;

  const go = (next: number) => onSelect({ id: artifact.id, version: next >= count - 1 ? null : next });
  const copy = async () => {
    await navigator.clipboard.writeText(version.content);
    setNotice('Copied');
  };
  const save = async () => {
    const saved = await window.agent.saveArtifact(request(version, theme));
    if (saved) setNotice('Saved');
  };

  return (
    <aside className="side-panel artifact-panel" aria-label="Artifact">
      <header className="side-panel-header artifact-panel-header">
        <div className="artifact-panel-title">
          <span className="artifact-panel-icon"><ArtifactKindIcon kind={version.kind} size={18} /></span>
          {artifacts.length > 1 ? (
            <Select
              className="artifact-picker"
              aria-label="Artifact"
              value={artifact.id}
              options={artifacts.map((item) => ({ value: item.id, label: latest(item).title }))}
              onChange={(id) => onSelect({ id, version: null })}
            />
          ) : (
            <h2 title={version.title}>{version.title}</h2>
          )}
        </div>
        <div className="side-panel-actions">
          <button className="circle-button small" title="Close panel" onClick={onClose}>
            <CloseIcon />
          </button>
          {showWindowControls && <WindowControls />}
        </div>
      </header>

      <div className="artifact-toolbar">
        <div className="artifact-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'active' : ''} onClick={() => setTab('preview')}>
            Preview
          </button>
          <button role="tab" aria-selected={tab === 'code'} className={tab === 'code' ? 'active' : ''} onClick={() => setTab('code')}>
            Code
          </button>
        </div>
        {count > 1 && (
          <div className="artifact-versions" aria-label="Versions">
            <button title="Older version" className="back" disabled={index === 0} onClick={() => go(index - 1)}>
              <ChevronIcon size={14} />
            </button>
            <span>
              v{index + 1} / {count}
            </span>
            <button title="Newer version" disabled={index === count - 1} onClick={() => go(index + 1)}>
              <ChevronIcon size={14} />
            </button>
          </div>
        )}
        <div className="artifact-actions">
          {notice && <span className="artifact-notice" role="status">{notice}</span>}
          <button onClick={() => void copy()} title="Copy the source">Copy</button>
          <button onClick={() => void save()} title="Save to a file">Save</button>
          <button onClick={() => void window.agent.openArtifactWindow(request(version, theme))} title="Open in its own window">Window</button>
        </div>
      </div>

      <div className="artifact-body">
        {tab === 'preview' ? (
          url ? (
            <iframe
              key={url}
              className="artifact-frame"
              title={`${version.title} preview`}
              src={url}
              // Scripts may run, but the page gets its own opaque origin: no access to the app, its storage or its window.
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              allow=""
            />
          ) : (
            <div className="artifact-loading">Loading…</div>
          )
        ) : (
          <pre className="artifact-source"><code>{version.content}</code></pre>
        )}
      </div>
      <footer className="artifact-footer">
        Sealed viewer: no network, no access to ghebot.
        {index !== count - 1 && (
          <button className="link-button" onClick={() => go(count - 1)}>
            Go to latest
          </button>
        )}
      </footer>
    </aside>
  );
}
