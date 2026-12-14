import { useEffect, useMemo, useRef, useState } from 'react';
import { ARTIFACT_KIND_LABELS, ARTIFACT_KINDS, type ArtifactKind, type LibraryItem } from '../../shared/artifacts';
import type { ConversationSummary } from '../../shared/types';
import { ArtifactKindIcon, useTheme } from './Artifacts';
import { Avatar } from './Avatar';
import { GridIcon, ListIcon, SearchIcon } from './Icons';
import { Select } from './Select';
import { WindowControls } from './TopBar';

const OPENED_KEY = 'ghebot:artifact-opened';

type OpenedMap = Record<string, number>;

function readOpened(): OpenedMap {
  try {
    const value = JSON.parse(localStorage.getItem(OPENED_KEY) ?? '{}') as unknown;
    return value && typeof value === 'object' ? (value as OpenedMap) : {};
  } catch {
    return {};
  }
}

const openedKey = (botId: string, id: string) => `${botId}/${id}`;

/** Remembers when an artifact was last opened, for "Opened 5m ago" and the Recently opened sort. */
export function markArtifactOpened(botId: string, id: string): void {
  const opened = readOpened();
  opened[openedKey(botId, id)] = Date.now();
  // Keep the newest 500 so the entry cannot grow without end.
  const kept = Object.entries(opened).sort((a, b) => b[1] - a[1]).slice(0, 500);
  localStorage.setItem(OPENED_KEY, JSON.stringify(Object.fromEntries(kept)));
}

export function timeAgo(time: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Starter prompts for the "Make something new" tiles. The user finishes the sentence. */
export const MAKE_PROMPTS: Record<ArtifactKind, string> = {
  html: 'Make a web page that ',
  markdown: 'Write a document about ',
  mermaid: 'Draw a diagram of ',
  svg: 'Draw an SVG image of ',
  code: 'Write a code file that ',
};

const TAB_LABELS: Record<ArtifactKind, string> = { html: 'Pages', markdown: 'Docs', mermaid: 'Diagrams', svg: 'Images', code: 'Code' };

type Sort = 'opened' | 'updated' | 'name';
const SORTS: Array<{ value: Sort; label: string }> = [
  { value: 'opened', label: 'Recently opened' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'name', label: 'Name' },
];

/**
 * Preview addresses by artifact, version and theme, so switching tabs or searching does not build the
 * page again. Kept well under the main process's own limit, so a cached address has not expired.
 */
const thumbnailUrls = new Map<string, string>();
const MAX_CACHED_THUMBNAILS = 100;

/** A small live preview. It loads only once the card scrolls into view, and never takes input. */
function Thumbnail({ item }: { item: LibraryItem }) {
  const look = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: '200px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || item.kind === 'code') return;
    const key = `${item.botId}/${item.id}/${item.versions}/${look}`;
    const cached = thumbnailUrls.get(key);
    if (cached) {
      setUrl(cached);
      return;
    }
    let live = true;
    void window.agent
      .viewArtifact({ kind: item.kind, title: item.title, content: item.content, theme: look, ...(item.language ? { language: item.language } : {}) })
      .then((next) => {
        thumbnailUrls.set(key, next);
        while (thumbnailUrls.size > MAX_CACHED_THUMBNAILS) thumbnailUrls.delete(thumbnailUrls.keys().next().value as string);
        if (live) setUrl(next);
      });
    return () => {
      live = false;
    };
  }, [visible, look, item.botId, item.id, item.versions, item.kind, item.title, item.content, item.language]);

  return (
    <div ref={box} className={`library-thumb kind-${item.kind}`} aria-hidden>
      {item.kind === 'code' ? (
        <pre className="library-thumb-code">{item.content.slice(0, 1200)}</pre>
      ) : url ? (
        <iframe className="library-thumb-frame" src={url} title="" sandbox="allow-scripts" tabIndex={-1} loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        <span className="library-thumb-icon"><ArtifactKindIcon kind={item.kind} size={30} /></span>
      )}
    </div>
  );
}

interface LibraryProps {
  bots: ConversationSummary[];
  onOpen(item: LibraryItem): void;
  onMake(kind: ArtifactKind): void;
  showWindowControls: boolean;
}

/** Every artifact from every bot, to search, filter and open. */
export function Library({ bots, onOpen, onMake, showWindowControls }: LibraryProps) {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ArtifactKind | 'all'>('all');
  const [bot, setBot] = useState('any');
  const [sort, setSort] = useState<Sort>('opened');
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (localStorage.getItem('ghebot:library-layout') === 'list' ? 'list' : 'grid'));
  const [opened] = useState(readOpened);
  const search = useRef<HTMLInputElement>(null);

  // The bot list changes when a turn ends, which is when new artifacts appear.
  useEffect(() => {
    void window.agent.listLibrary().then(setItems);
  }, [bots]);

  useEffect(() => localStorage.setItem('ghebot:library-layout', layout), [layout]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openedAt = (item: LibraryItem) => opened[openedKey(item.botId, item.id)];

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = (items ?? []).filter(
      (item) =>
        (tab === 'all' || item.kind === tab) &&
        (bot === 'any' || item.botId === bot) &&
        words.every((word) => `${item.title} ${item.botTitle} ${ARTIFACT_KIND_LABELS[item.kind]} ${item.language ?? ''}`.toLowerCase().includes(word)),
    );
    const recent = (item: LibraryItem) => Math.max(openedAt(item) ?? 0, item.updatedAt);
    return list.sort((a, b) =>
      sort === 'name' ? a.title.localeCompare(b.title) : sort === 'updated' ? b.updatedAt - a.updatedAt : recent(b) - recent(a),
    );
    // openedAt reads a snapshot taken when the library opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, tab, bot, sort]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: items?.length ?? 0 };
    for (const item of items ?? []) result[item.kind] = (result[item.kind] ?? 0) + 1;
    return result;
  }, [items]);

  const botOptions = [{ value: 'any', label: 'Any bot' }, ...bots.filter((b) => items?.some((item) => item.botId === b.id)).map((b) => ({ value: b.id, label: b.title }))];

  const caption = (item: LibraryItem) => {
    const at = openedAt(item);
    return sort !== 'updated' && at ? `Opened ${timeAgo(at)}` : `Updated ${timeAgo(item.updatedAt)}`;
  };

  return (
    <section className="library" aria-label="Library">
      <div className="hub-titlebar drag">{showWindowControls && <WindowControls />}</div>
      <div className="library-scroll">
        <header className="library-head">
          <div>
            <h2>Library</h2>
            <p>
              {counts.all} {counts.all === 1 ? 'artifact' : 'artifacts'} from your bots
            </p>
          </div>
          <label className="library-search">
            <SearchIcon size={16} />
            <input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" aria-label="Search the library" spellCheck={false} />
            <kbd>Ctrl F</kbd>
          </label>
        </header>

        <div className="library-bar">
          <div className="library-tabs" role="tablist" aria-label="Kind">
            {(['all', ...ARTIFACT_KINDS] as const).map((kind) => (
              <button key={kind} role="tab" aria-selected={tab === kind} className={tab === kind ? 'active' : ''} onClick={() => setTab(kind)}>
                {kind === 'all' ? 'All' : TAB_LABELS[kind]}
                {counts[kind] ? <span className="library-tab-count">{counts[kind]}</span> : null}
              </button>
            ))}
          </div>
          <div className="library-controls">
            <Select aria-label="Bot" className="library-select" value={bot} options={botOptions} onChange={setBot} />
            <Select aria-label="Sort" className="library-select" value={sort} options={SORTS} onChange={(value) => setSort(value as Sort)} />
            <div className="library-layout" role="group" aria-label="Layout">
              <button title="Grid" aria-pressed={layout === 'grid'} className={layout === 'grid' ? 'active' : ''} onClick={() => setLayout('grid')}>
                <GridIcon />
              </button>
              <button title="List" aria-pressed={layout === 'list'} className={layout === 'list' ? 'active' : ''} onClick={() => setLayout('list')}>
                <ListIcon />
              </button>
            </div>
          </div>
        </div>

        <section className="library-make" aria-label="Make something new">
          <h3>Make something new</h3>
          <div className="library-make-row">
            {(['html', 'markdown', 'mermaid', 'svg', 'code'] as const).map((kind) => (
              <button key={kind} type="button" className={`library-make-tile make-${kind}`} onClick={() => onMake(kind)}>
                <ArtifactKindIcon kind={kind} size={30} />
                <span>{ARTIFACT_KIND_LABELS[kind]}</span>
              </button>
            ))}
          </div>
        </section>

        {items === null ? (
          <p className="library-empty">Loading…</p>
        ) : shown.length === 0 ? (
          <div className="library-empty">
            {items.length === 0 ? (
              <>
                <strong>Nothing here yet</strong>
                <span>Ask a bot for a page, a document, a diagram or a code file. It lands here.</span>
              </>
            ) : (
              <>
                <strong>No matches</strong>
                <span>Try another search or filter.</span>
              </>
            )}
          </div>
        ) : layout === 'grid' ? (
          <div className="library-grid">
            {shown.map((item) => (
              <button key={`${item.botId}/${item.id}`} type="button" className="library-card" onClick={() => onOpen(item)}>
                <Thumbnail item={item} />
                <span className="library-card-meta">
                  <span className="library-card-kind">
                    {ARTIFACT_KIND_LABELS[item.kind]}
                    {item.language ? ` · ${item.language}` : ''}
                    {item.versions > 1 ? ` · v${item.versions}` : ''}
                  </span>
                  <span className="library-card-title">{item.title}</span>
                  <span className="library-card-sub">
                    <Avatar seed={item.botId} label={item.botTitle} look={item.botAvatar} size={18} defaultToBot />
                    <span className="library-card-bot">{item.botTitle}</span>
                    <span>· {caption(item)}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <ul className="library-list">
            {shown.map((item) => (
              <li key={`${item.botId}/${item.id}`}>
                <button type="button" className="library-row" onClick={() => onOpen(item)}>
                  <span className="artifact-card-icon"><ArtifactKindIcon kind={item.kind} size={18} /></span>
                  <span className="library-row-title">{item.title}</span>
                  <span className="library-row-kind">
                    {ARTIFACT_KIND_LABELS[item.kind]}
                    {item.versions > 1 ? ` · v${item.versions}` : ''}
                  </span>
                  <span className="library-row-bot">
                    <Avatar seed={item.botId} label={item.botTitle} look={item.botAvatar} size={20} defaultToBot />
                    {item.botTitle}
                  </span>
                  <span className="library-row-time">{caption(item)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
