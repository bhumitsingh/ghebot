import { useEffect, useState } from 'react';
import { MAX_NAME_LENGTH, type AvatarStyle } from '../../shared/avatar';
import { Avatar } from './Avatar';
import { AvatarEditor } from './AvatarEditor';
import type { ChatIdentity } from '../../shared/identity';
import { CloseIcon } from './Icons';
import { IdentityFields } from './IdentityFields';
import { WindowControls } from './TopBar';

export interface CustomizeTarget {
  kind: 'chat' | 'profile';
  /** Seed for the default colour. */
  seed: string;
  name: string;
  /** Shown in the name field when it is blank, e.g. the automatic title. */
  namePlaceholder: string;
  avatar?: AvatarStyle;
  /** Chats only. */
  identity?: ChatIdentity;
}

interface CustomizePanelProps {
  target: CustomizeTarget;
  onRename(name: string): void;
  onChangeAvatar(avatar: AvatarStyle | null): void;
  onChangeIdentity?(identity: ChatIdentity | null): void;
  onClose(): void;
  /** The panel takes the window's top-right corner while open, so it carries the window controls. */
  showWindowControls: boolean;
}

/** Side panel for a chat's or the user's name and avatar. Changes save as you make them. */
export function CustomizePanel({ target, onRename, onChangeAvatar, onChangeIdentity, onClose, showWindowControls }: CustomizePanelProps) {
  const [name, setName] = useState(target.name);
  const isChat = target.kind === 'chat';
  const shape = isChat ? 'square' : 'circle';

  // Switching to another chat or to the profile resets the field.
  useEffect(() => {
    setName(target.name);
  }, [target.kind, target.seed, target.name]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const commitName = () => {
    if (name.trim() !== target.name) onRename(name);
  };

  const label = name.trim() || target.namePlaceholder;

  return (
    <aside className="side-panel" aria-label={isChat ? 'Customize bot' : 'Your profile'}>
      <header className="side-panel-header">
        <h2>{isChat ? 'Customize bot' : 'Your profile'}</h2>
        <div className="side-panel-actions">
          <button className="circle-button small" title="Close panel" onClick={onClose}>
            <CloseIcon />
          </button>
          {showWindowControls && <WindowControls />}
        </div>
      </header>

      <div className="side-panel-body">
        <div className="side-panel-preview">
          <Avatar seed={target.seed} label={label} look={target.avatar} size={88} shape={shape} defaultToBot={isChat} active />
          <span className="side-panel-preview-name">{label}</span>
        </div>

        <label className="side-field">
          <span>{isChat ? 'Bot name' : 'Display name'}</span>
          <input
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder={target.namePlaceholder}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => event.key === 'Enter' && (event.currentTarget as HTMLInputElement).blur()}
          />
          <small>{isChat ? 'Leave blank to name it after your first message.' : 'Leave blank to use your computer’s user name.'}</small>
        </label>

        {isChat && onChangeIdentity && <IdentityFields chatId={target.seed} identity={target.identity} onChange={onChangeIdentity} />}

        <AvatarEditor seed={target.seed} avatar={target.avatar} isBot={isChat} onChange={onChangeAvatar} />
      </div>
    </aside>
  );
}
