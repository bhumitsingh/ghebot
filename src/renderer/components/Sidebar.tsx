import { useMemo, useState } from 'react';
import type { AvatarStyle, ConversationSummary } from '../../shared/types';
import { Avatar } from './Avatar';
import { PlusIcon, SearchIcon, SettingsIcon, TrashIcon } from './Icons';

interface SidebarProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  runningIds: ReadonlySet<string>;
  userName: string;
  userAvatar?: AvatarStyle;
  onOpenProfile(): void;
  onSelect(id: string): void;
  onNew(): void;
  onDelete(id: string): void;
  onOpenSettings(): void;
}

const DAY = 24 * 60 * 60 * 1000;

/** Buckets chats by recency, newest group first. */
function groupByDate(conversations: ConversationSummary[], now = Date.now()) {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const groups: Array<{ label: string; items: ConversationSummary[] }> = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Older', items: [] },
  ];
  for (const conversation of conversations) {
    const at = conversation.updatedAt;
    const index = at >= startOfToday ? 0 : at >= startOfToday - DAY ? 1 : at >= startOfToday - 7 * DAY ? 2 : 3;
    groups[index].items.push(conversation);
  }
  return groups.filter((group) => group.items.length > 0);
}

export function Sidebar({ conversations, activeId, runningIds, userName, userAvatar, onOpenProfile, onSelect, onNew, onDelete, onOpenSettings }: SidebarProps) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? conversations.filter((item) => item.title.toLowerCase().includes(needle) || item.preview.toLowerCase().includes(needle))
      : conversations;
    return groupByDate(filtered);
  }, [conversations, query]);

  return (
    <aside className="sidebar">
      <div className="sidebar-top drag">
        {searching && (
          <input
            className="sidebar-search no-drag"
            autoFocus
            placeholder="Search chats"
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
          title="Search chats"
          onClick={() => {
            setSearching((value) => !value);
            setQuery('');
          }}
        >
          <SearchIcon />
        </button>
        <button className="circle-button no-drag" title="New chat" onClick={onNew}>
          <PlusIcon />
        </button>
      </div>

      <nav className="chat-list">
        {groups.map((group) => (
          <section key={group.label}>
            <h3 className="section-label">{group.label}</h3>
            {group.items.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                className={`chat-row ${item.id === activeId ? 'selected' : ''}`}
                onClick={() => onSelect(item.id)}
                onKeyDown={(event) => event.key === 'Enter' && onSelect(item.id)}
              >
                <Avatar seed={item.id} label={item.title} look={item.avatar} defaultToBot active={runningIds.has(item.id)} />
                <div className="chat-row-text">
                  <span className="chat-row-title">{item.title}</span>
                  <span className="chat-row-preview">{runningIds.has(item.id) ? 'Working…' : item.preview}</span>
                </div>
                <button
                  className="row-action"
                  title="Delete chat"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (window.confirm(`Delete “${item.title}”?`)) onDelete(item.id);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            ))}
          </section>
        ))}
        {groups.length === 0 && <p className="sidebar-empty">{query ? 'No chats match.' : 'No chats yet.'}</p>}
      </nav>

      <div className="sidebar-bottom">
        <button className="user-button" title="Edit your name and avatar" onClick={onOpenProfile}>
          <Avatar seed="user" label={userName} look={userAvatar} size={32} shape="circle" />
          <span className="user-name">{userName}</span>
        </button>
        <button className="circle-button" title="Settings" onClick={onOpenSettings}>
          <SettingsIcon />
        </button>
      </div>
    </aside>
  );
}
