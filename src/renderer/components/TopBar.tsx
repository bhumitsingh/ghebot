import type { AvatarStyle, PermissionMode, WindowAction } from '../../shared/types';
import { Avatar } from './Avatar';
import { CloseIcon, MaximizeIcon, MinimizeIcon } from './Icons';

interface TopBarProps {
  conversationId: string | null;
  title: string;
  /** The bot's job, shown above its name. */
  job?: string;
  avatar?: AvatarStyle;
  onCustomize(): void;
  running: boolean;
  model: string;
  mode: PermissionMode;
  onOpenSettings(): void;
}

const MODE_LABEL: Record<PermissionMode, string> = { ask: 'Ask', 'auto-edit': 'Auto-edit', 'read-only': 'Read-only' };
const MODE_CODE: Record<PermissionMode, string> = { ask: 'ask_first', 'auto-edit': 'auto_edit', 'read-only': 'read_only' };

/** Minimize, maximize and close for the frameless window. Sits at the window's top-right corner. */
export function WindowControls() {
  const control = (action: WindowAction) => void window.agent.windowControl(action);
  return (
    <div className="window-controls no-drag">
      <button title="Minimize" onClick={() => control('minimize')}><MinimizeIcon /></button>
      <button title="Maximize" onClick={() => control('maximize')}><MaximizeIcon /></button>
      <button title="Close" onClick={() => control('close')}><CloseIcon /></button>
    </div>
  );
}

export function TopBar({ conversationId, title, job, avatar, onCustomize, running, model, mode, onOpenSettings }: TopBarProps) {
  return (
    <header className="topbar">
      <button className="chat-title" title="Customize this bot's name, avatar and job" onClick={onCustomize} disabled={!conversationId}>
        {conversationId && <Avatar seed={conversationId} label={title} look={avatar} size={44} defaultToBot active={running} />}
        <span className="chat-title-text">
          <span className="kicker">{job ? job : 'your bot'}</span>
          <span className="chat-headline">
            {title}.{running && <span className="chat-headline-status"> On it.</span>}
          </span>
        </span>
      </button>
      <button className={`mode-chip mode-${mode}`} onClick={onOpenSettings} title={`${model} · permission mode: ${MODE_LABEL[mode]} (opens Model & workspace settings)`}>
        {MODE_CODE[mode]} · {model.split('/').pop()}
      </button>
    </header>
  );
}
