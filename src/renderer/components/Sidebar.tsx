import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import type { AvatarStyle, ConversationSummary } from '../../shared/types';
import type { BotSection } from '../../shared/sections';
import { AccountMenu } from './AccountMenu';
import { Avatar } from './Avatar';
import { CaretDownIcon, HiveIcon, LibraryIcon, PinIcon, PlusIcon, SearchIcon, SettingsIcon, TrashIcon } from './Icons';

interface SidebarProps {
  /** One entry per bot. Each bot has exactly one chat, so its id is also its chat's id. */
  bots: ConversationSummary[];
  sections: BotSection[];
  activeId: string | null;
  runningIds: ReadonlySet<string>;
  userName: string;
  userAvatar?: AvatarStyle;
  onOpenProfile(): void;
  onSelect(id: string): void;
  onNew(): void;
  /** Shows or hides the bot hub in the main area. */
  hubOpen: boolean;
  onToggleHub(): void;
  libraryOpen: boolean;
  onToggleLibrary(): void;
  onDelete(id: string): void;
  onRename(id: string, name: string): void;
  onTogglePin(id: string, pinned: boolean): void;
  /** null takes the bot out of its section. */
  onMoveBot(id: string, sectionId: string | null): void;
  /** Resolves with the new section, or undefined if it could not be made. */
  onCreateSection(): Promise<BotSection | undefined>;
  onRenameSection(id: string, name: string): void;
  onDeleteSection(id: string): void;
  onOpenSettings(): void;
  onSignOut?(): void;
}

type Menu = { x: number; y: number } & ({ kind: 'bot'; id: string } | { kind: 'section'; id: string });

/** Drag data type for a bot row, so drops of other things are ignored. */
const BOT_DRAG = 'application/x-ghebot-bot';
const COLLAPSED_KEY = 'ghebot.collapsedSections';

function loadCollapsed(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/**
 * The bot list. Pinned bots come first, then bots in no section, then each section, like Grok Bot's sidebar.
 * Sections collapse, rename on double-click, and take bots by drag and drop or from the right-click menu.
 */
export function Sidebar(props: SidebarProps) {
  const { bots, sections, activeId, runningIds, userName, userAvatar, onOpenProfile, onSelect, onNew, hubOpen, onToggleHub, libraryOpen, onToggleLibrary, onDelete, onRename, onTogglePin, onMoveBot, onCreateSection, onRenameSection, onDeleteSection, onOpenSettings } = props;
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  /** The bot or section whose name is being edited in place, and the draft text. */
  const [renaming, setRenaming] = useState<{ kind: 'bot' | 'section'; id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [accountAnchor, setAccountAnchor] = useState<DOMRect | null>(null);
  const userRowRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed);
  /** The group a dragged bot is over: a section id, or '' for "no section". */
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsed]));
  }, [collapsed]);

  // The menu closes on any outside click, Escape, scroll or resize.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onPointer = (event: MouseEvent) => !menuRef.current?.contains(event.target as Node) && close();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    menuRef.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [menu]);

  const finishRename = () => {
    if (!renaming) return;
    if (renaming.kind === 'bot') onRename(renaming.id, renaming.text.trim());
    else if (renaming.text.trim()) onRenameSection(renaming.id, renaming.text.trim());
    setRenaming(null);
  };

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (needle ? bots.filter((bot) => bot.title.toLowerCase().includes(needle) || bot.preview.toLowerCase().includes(needle)) : bots),
    [bots, needle],
  );
  const sectionIds = new Set(sections.map((section) => section.id));
  const inSection = (bot: ConversationSummary) => (bot.sectionId && sectionIds.has(bot.sectionId) ? bot.sectionId : null);
  const pinned = visible.filter((bot) => bot.pinned);
  const loose = visible.filter((bot) => !bot.pinned && !inSection(bot));
  const groups = sections
    .map((section) => ({ section, items: visible.filter((bot) => !bot.pinned && inSection(bot) === section.id) }))
    // While searching, sections with no match are hidden.
    .filter((group) => !needle || group.items.length > 0);

  const openMenuAt = (event: ReactMouseEvent | ReactKeyboardEvent, target: Omit<Menu, 'x' | 'y'>) => {
    event.preventDefault();
    event.stopPropagation();
    const point =
      'clientX' in event && event.clientX
        ? { x: event.clientX, y: event.clientY }
        : (() => {
            const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
            return { x: rect.left + 24, y: rect.bottom };
          })();
    // Keep the menu on screen.
    setMenu({ ...target, x: Math.min(point.x, window.innerWidth - 230), y: Math.min(point.y, window.innerHeight - 320) } as Menu);
  };

  /** Shift+F10 and the context-menu key open the same menu as a right-click. */
  const menuKey = (event: ReactKeyboardEvent, target: Omit<Menu, 'x' | 'y'>) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openMenuAt(event, target);
  };

  const newSectionWith = async (botId?: string) => {
    setMenu(null);
    const section = await onCreateSection();
    if (!section) return;
    if (botId) onMoveBot(botId, section.id);
    setCollapsed((current) => {
      const next = new Set(current);
      next.delete(section.id);
      return next;
    });
    setRenaming({ kind: 'section', id: section.id, text: '' });
  };

  const dropProps = (sectionId: string | null) => ({
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(BOT_DRAG)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDropTarget(sectionId ?? '');
    },
    onDragLeave: (event: DragEvent) => {
      if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) setDropTarget(null);
    },
    onDrop: (event: DragEvent) => {
      const id = event.dataTransfer.getData(BOT_DRAG);
      setDropTarget(null);
      if (!id) return;
      event.preventDefault();
      const bot = bots.find((item) => item.id === id);
      if (bot && inSection(bot) !== sectionId) onMoveBot(id, sectionId);
    },
  });

  const row = (bot: ConversationSummary) => (
    <div
      key={bot.id}
      role="button"
      tabIndex={0}
      draggable={renaming?.id !== bot.id}
      className={`chat-row ${bot.id === activeId ? 'selected' : ''} ${menu?.kind === 'bot' && menu.id === bot.id ? 'menu-open' : ''}`}
      onClick={() => onSelect(bot.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSelect(bot.id);
        menuKey(event, { kind: 'bot', id: bot.id });
      }}
      onContextMenu={(event) => openMenuAt(event, { kind: 'bot', id: bot.id })}
      onDragStart={(event) => {
        event.dataTransfer.setData(BOT_DRAG, bot.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={() => setDropTarget(null)}
    >
      <Avatar seed={bot.id} label={bot.title} look={bot.avatar} defaultToBot active={runningIds.has(bot.id)} />
      <div className="chat-row-text">
        {renaming?.kind === 'bot' && renaming.id === bot.id ? (
          <input
            className="chat-row-rename no-drag"
            autoFocus
            aria-label="Bot name"
            placeholder={bot.title}
            value={renaming.text}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onChange={(event) => setRenaming({ kind: 'bot', id: bot.id, text: event.target.value })}
            onBlur={finishRename}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') finishRename();
              if (event.key === 'Escape') setRenaming(null);
            }}
          />
        ) : (
          <span
            className="chat-row-title"
            title="Double-click to rename"
            onDoubleClick={(event) => {
              event.stopPropagation();
              setRenaming({ kind: 'bot', id: bot.id, text: bot.titleLocked ? bot.title : '' });
            }}
          >
            {bot.title}
          </span>
        )}
        <span className="chat-row-preview" title={runningIds.has(bot.id) ? undefined : bot.preview}>{runningIds.has(bot.id) ? 'Working…' : bot.preview}</span>
      </div>
      <button
        className={`row-action ${bot.pinned ? 'pinned' : ''}`}
        title={bot.pinned ? 'Unpin bot' : 'Pin bot'}
        aria-pressed={Boolean(bot.pinned)}
        onClick={(event) => {
          event.stopPropagation();
          onTogglePin(bot.id, !bot.pinned);
        }}
      >
        <PinIcon />
      </button>
      <button
        className="row-action"
        title="Delete bot"
        onClick={(event) => {
          event.stopPropagation();
          if (window.confirm(`Delete “${bot.title}” and its chat?`)) onDelete(bot.id);
        }}
      >
        <TrashIcon />
      </button>
    </div>
  );

  const menuBot = menu?.kind === 'bot' ? bots.find((bot) => bot.id === menu.id) : undefined;
  const menuSection = menu?.kind === 'section' ? sections.find((section) => section.id === menu.id) : undefined;
  const act = (action: () => void) => () => {
    setMenu(null);
    action();
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-top drag">
        {!searching && (
          <span className="wordmark" aria-label="ghebot">
            ghebot
          </span>
        )}
        {searching && (
          <input
            className="sidebar-search no-drag"
            autoFocus
            placeholder="Search bots"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setQuery('');
                setSearching(false);
              }
            }}
          />
        )}
        <button
          className={`circle-button no-drag ${searching ? 'active' : ''}`}
          title="Search bots"
          onClick={() => {
            setSearching((value) => !value);
            setQuery('');
          }}
        >
          <SearchIcon />
        </button>
        <button className={`circle-button no-drag ${hubOpen ? 'active' : ''}`} title={hubOpen ? 'Back to chat' : 'Bot hub'} aria-pressed={hubOpen} onClick={onToggleHub}>
          <HiveIcon />
        </button>
        <button className={`circle-button no-drag ${libraryOpen ? 'active' : ''}`} title={libraryOpen ? 'Back to chat' : 'Library'} aria-pressed={libraryOpen} onClick={onToggleLibrary}>
          <LibraryIcon />
        </button>
        <button className="circle-button no-drag new-bot-button" title="New bot" onClick={onNew}>
          <PlusIcon />
        </button>
      </div>

      <nav className="chat-list">
        {pinned.length > 0 && (
          <section className="bot-group" aria-label="Pinned">
            <h3 className="section-label">Pinned</h3>
            {pinned.map(row)}
          </section>
        )}

        <section className={`bot-group loose ${dropTarget === '' ? 'drop-target' : ''}`} aria-label="Bots" {...dropProps(null)}>
          {loose.map(row)}
        </section>

        {groups.map(({ section, items }) => {
          const isCollapsed = collapsed.has(section.id) && !needle;
          const isRenaming = renaming?.kind === 'section' && renaming.id === section.id;
          return (
            <section key={section.id} className={`bot-group ${dropTarget === section.id ? 'drop-target' : ''}`} aria-label={section.name} {...dropProps(section.id)}>
              <div
                className="bot-section-head"
                onContextMenu={(event) => openMenuAt(event, { kind: 'section', id: section.id })}
                onDoubleClick={() => setRenaming({ kind: 'section', id: section.id, text: section.name })}
              >
                {isRenaming ? (
                  <input
                    className="chat-row-rename section-rename"
                    autoFocus
                    aria-label="Section name"
                    placeholder={section.name}
                    value={renaming.text}
                    onChange={(event) => setRenaming({ kind: 'section', id: section.id, text: event.target.value })}
                    onBlur={finishRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') finishRename();
                      if (event.key === 'Escape') setRenaming(null);
                    }}
                  />
                ) : (
                  <button
                    className="bot-section-toggle"
                    aria-expanded={!isCollapsed}
                    title="Double-click to rename"
                    onClick={() =>
                      setCollapsed((current) => {
                        const next = new Set(current);
                        if (next.has(section.id)) next.delete(section.id);
                        else next.add(section.id);
                        return next;
                      })
                    }
                    onKeyDown={(event) => menuKey(event, { kind: 'section', id: section.id })}
                  >
                    <span className={`bot-section-caret ${isCollapsed ? 'collapsed' : ''}`}>
                      <CaretDownIcon size={12} />
                    </span>
                    <span className="bot-section-name">{section.name}</span>
                    <span className="bot-section-count">{items.length}</span>
                  </button>
                )}
                <button className="row-action" title="Section options" aria-label={`Options for ${section.name}`} onClick={(event) => openMenuAt(event, { kind: 'section', id: section.id })}>
                  ⋯
                </button>
              </div>
              {!isCollapsed && items.map(row)}
              {!isCollapsed && items.length === 0 && <p className="bot-section-empty">Drag bots here</p>}
            </section>
          );
        })}

        {visible.length === 0 && <p className="sidebar-empty">{query ? 'No bots match.' : 'No bots yet.'}</p>}

        {!needle && (
          <button className="new-section-button" onClick={() => void newSectionWith()}>
            <PlusIcon size={14} /> New section
          </button>
        )}
      </nav>

      {menu && (
        <div ref={menuRef} className="context-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
          {menuBot && (
            <>
              <button role="menuitem" onClick={act(() => setRenaming({ kind: 'bot', id: menuBot.id, text: menuBot.titleLocked ? menuBot.title : '' }))}>Rename bot</button>
              <button role="menuitem" onClick={act(() => onTogglePin(menuBot.id, !menuBot.pinned))}>{menuBot.pinned ? 'Unpin' : 'Pin to top'}</button>
              <div className="context-menu-label">Move to section</div>
              {sections.map((section) => (
                <button key={section.id} role="menuitemradio" aria-checked={inSection(menuBot) === section.id} disabled={inSection(menuBot) === section.id} onClick={act(() => onMoveBot(menuBot.id, section.id))}>
                  <span className="context-menu-check">{inSection(menuBot) === section.id ? '✓' : ''}</span>
                  {section.name}
                </button>
              ))}
              <button role="menuitem" onClick={() => void newSectionWith(menuBot.id)}>
                <span className="context-menu-check">+</span>
                New section…
              </button>
              {inSection(menuBot) && (
                <button role="menuitem" onClick={act(() => onMoveBot(menuBot.id, null))}>
                  <span className="context-menu-check" />
                  Remove from section
                </button>
              )}
              <div className="context-menu-divider" />
              <button role="menuitem" className="danger" onClick={act(() => window.confirm(`Delete “${menuBot.title}” and its chat?`) && onDelete(menuBot.id))}>Delete bot</button>
            </>
          )}
          {menuSection && (
            <>
              <button role="menuitem" onClick={act(() => setRenaming({ kind: 'section', id: menuSection.id, text: menuSection.name }))}>Rename section</button>
              <div className="context-menu-divider" />
              <button
                role="menuitem"
                className="danger"
                onClick={act(() => window.confirm(`Delete the section “${menuSection.name}”? Its bots are kept and move out of it.`) && onDeleteSection(menuSection.id))}
              >
                Delete section
              </button>
            </>
          )}
        </div>
      )}

      <div className="sidebar-bottom">
        <button
          ref={userRowRef}
          className="user-button"
          title="Account"
          aria-haspopup="menu"
          aria-expanded={accountAnchor !== null}
          onClick={() => setAccountAnchor((current) => (current ? null : userRowRef.current?.getBoundingClientRect() ?? null))}
        >
          <Avatar seed="user" label={userName} look={userAvatar} size={32} shape="circle" />
          <span className="user-name">{userName}</span>
        </button>
        {accountAnchor && (
          <AccountMenu
            userName={userName}
            anchor={accountAnchor}
            onProfile={onOpenProfile}
            onSettings={onOpenSettings}
            onSignOut={props.onSignOut}
            onClose={() => setAccountAnchor(null)}
          />
        )}
        <button className="circle-button" title="Settings" onClick={onOpenSettings}>
          <SettingsIcon />
        </button>
      </div>
    </aside>
  );
}
