import type { AvatarStyle, PermissionMode, WindowAction } from '../../shared/types';
import { Avatar } from './Avatar';
import { CloseIcon, MaximizeIcon, MinimizeIcon } from './Icons';

interface TopBarProps {
  conversationId: string | null;
  title: string;
  avatar?: AvatarStyle;
  onCustomize(): void;
  running: boolean;
  model: string;
  mode: PermissionMode;
  showWindowControls: boolean;
  onOpenSettings(): void;
}

const MODE_LABEL: Record<PermissionMode, string> = { ask: 'Ask', 'auto-edit': 'Auto-edit', 'read-only': 'Read-only' };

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

export function TopBar({ conversationId, title, avatar, onCustomize, running, model, mode, showWindowControls, onOpenSettings }: TopBarProps) {
  const control = (action: WindowAction) => void window.agent.windowControl(action);
  return (
    <header className="topbar drag" onDoubleClick={(event) => event.target === event.currentTarget && control('maximize')}>
      <div className="topbar-spacer" />
      <button className="title-pill no-drag" title="Customize this bot's name, avatar and job" onClick={onCustomize} disabled={!conversationId}>
        {conversationId && <Avatar seed={conversationId} label={title} look={avatar} size={24} defaultToBot active={running} />}
        <span className="title-pill-stack">
          <span className="title-pill-text">{title}</span>
          {conversationId && <span className={`title-status ${running ? 'on' : ''}`}>{running ? '● On it' : '● Idle'}</span>}
        </span>
      </button>
      <div className="topbar-right">
        <button className={`pill-button no-drag mode-${mode}`} onClick={onOpenSettings} title={`${model} · permission mode: ${MODE_LABEL[mode]} (opens Settings)`}>
          <span className="mode-dot" />
          {MODE_LABEL[mode]} · {model.split('/').pop()}
        </button>
        {showWindowControls && <WindowControls />}
      </div>
    </header>
  );
}
