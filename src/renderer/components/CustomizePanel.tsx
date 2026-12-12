import { useEffect, useRef, useState } from 'react';
import { AVATAR_COLORS, AVATAR_EMOJIS, BOT_IDS, MAX_NAME_LENGTH, type AvatarStyle } from '../../shared/avatar';
import { Avatar, defaultColor, faceOf } from './Avatar';
import { BOT_NAMES, BotFace } from './BotFace';
import type { ChatIdentity } from '../../shared/identity';
import { CloseIcon } from './Icons';
import { IdentityFields } from './IdentityFields';
import { WindowControls } from './TopBar';

/** Uploaded pictures are cropped to a square and shrunk to this many pixels a side. */
const IMAGE_SIZE = 160;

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

/** Reads an image file, centre-crops it to a square and returns a small WebP data URL. */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = IMAGE_SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not process the image.');
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.85);
}

/** Side panel for a chat's or the user's name and avatar. Changes save as you make them. */
export function CustomizePanel({ target, onRename, onChangeAvatar, onChangeIdentity, onClose, showWindowControls }: CustomizePanelProps) {
  const [name, setName] = useState(target.name);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const isChat = target.kind === 'chat';
  const avatar = target.avatar ?? {};
  const shape = isChat ? 'square' : 'circle';

  // Switching to another chat or to the profile resets the field.
  useEffect(() => {
    setName(target.name);
    setImageError(null);
  }, [target.kind, target.seed, target.name]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const commitName = () => {
    if (name.trim() !== target.name) onRename(name);
  };

  // Colour is kept across choices. A picture, bot, emoji or letter replaces whichever face was there.
  const pick = (change: Partial<AvatarStyle>) => {
    const { image: _image, bot: _bot, emoji: _emoji, ...rest } = avatar;
    const keepFace = 'color' in change ? { image: avatar.image, bot: avatar.bot, emoji: avatar.emoji } : {};
    onChangeAvatar({ ...rest, ...keepFace, ...change });
  };
  const face = faceOf(target.avatar, target.seed, isChat);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    try {
      onChangeAvatar({ ...avatar, image: await shrinkImage(file) });
    } catch {
      setImageError('That file could not be read as an image.');
    }
  };

  const currentColor = avatar.color ?? defaultColor(target.seed);
  const label = name.trim() || target.namePlaceholder;

  return (
    <aside className="side-panel" aria-label={isChat ? 'Customize chat' : 'Your profile'}>
      <header className="side-panel-header">
        <h2>{isChat ? 'Customize chat' : 'Your profile'}</h2>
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
          <span>{isChat ? 'Chat name' : 'Display name'}</span>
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

        <section className="side-section">
          <h3>Bot</h3>
          <div className="bot-grid">
            {BOT_IDS.map((bot) => (
              <button
                key={bot}
                className={`bot-option ${face === bot ? 'selected' : ''}`}
                title={BOT_NAMES[bot]}
                onClick={() => pick({ bot })}
              >
                <span className="bot-option-face" style={{ background: currentColor, borderRadius: shape === 'circle' ? '50%' : 14 }}>
                  <BotFace bot={bot} />
                </span>
                <span className="bot-option-name">{BOT_NAMES[bot]}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="side-section">
          <h3>Picture</h3>
          <div className="side-row">
            <button className="pill-button" onClick={() => fileInput.current?.click()}>
              {avatar.image ? 'Change picture' : 'Upload picture'}
            </button>
            {avatar.image && (
              <button className="pill-button" onClick={() => pick({ bot: isChat ? undefined : 'letter' })}>
                Remove
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(event) => {
                void upload(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
          {imageError && <p className="side-error">{imageError}</p>}
        </section>

        <section className="side-section">
          <h3>Color</h3>
          <div className="swatches">
            {AVATAR_COLORS.map((color) => (
              <button
                key={color}
                className={`swatch ${face !== 'image' && currentColor === color ? 'selected' : ''}`}
                style={{ background: color }}
                title={color}
                onClick={() => pick({ color })}
              />
            ))}
          </div>
        </section>

        <section className="side-section">
          <h3>Emoji</h3>
          <div className="emoji-grid">
            <button className={`emoji-option ${face === 'letter' ? 'selected' : ''}`} title="Use the first letter" onClick={() => pick({ bot: 'letter' })}>
              Aa
            </button>
            {AVATAR_EMOJIS.map((emoji) => (
              <button key={emoji} className={`emoji-option ${face === 'emoji' && avatar.emoji === emoji ? 'selected' : ''}`} onClick={() => pick({ emoji })}>
                {emoji}
              </button>
            ))}
          </div>
        </section>

        <button className="link-button" onClick={() => onChangeAvatar(null)} disabled={!target.avatar}>
          Reset avatar
        </button>
      </div>
    </aside>
  );
}
