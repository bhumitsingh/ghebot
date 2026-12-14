import { useEffect, useRef, useState } from 'react';
import { MAX_NAME_LENGTH, type AvatarStyle } from '../../shared/avatar';
import { Avatar, defaultColor, faceOf } from './Avatar';
import { AvatarEditor } from './AvatarEditor';

export interface NewBotInput {
  /** Blank means the bot is named after its first message. */
  name: string;
  avatar: AvatarStyle;
}

interface NewBotDialogProps {
  onCreate(input: NewBotInput): Promise<void>;
  onClose(): void;
}

/** Asks for a name and an avatar before a bot is made, like Grok Bot's Create New Bot. */
export function NewBotDialog({ onCreate, onClose }: NewBotDialogProps) {
  // The bot does not exist yet, so a temporary seed picks the default colour and face shown in the preview.
  const [seed] = useState(() => crypto.randomUUID());
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<AvatarStyle | undefined>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => nameInput.current?.focus(), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !saving && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const create = async () => {
    setSaving(true);
    setError(null);
    // Save the colour and face the preview shows, so the new bot looks exactly like it did here.
    const face = faceOf(avatar, seed, true);
    const look: AvatarStyle = {
      ...avatar,
      color: avatar?.color ?? defaultColor(seed),
      ...(face !== 'image' && face !== 'emoji' && face !== 'letter' && !avatar?.bot ? { bot: face } : {}),
    };
    try {
      await onCreate({ name: name.trim(), avatar: look });
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : String(createError));
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <form
        className="modal new-bot-dialog"
        data-strip="new_bot.dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-bot-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (!saving) void create();
        }}
      >
        <h2 id="new-bot-title">New bot.</h2>

        <div className="new-bot-top">
          <Avatar seed={seed} label={name.trim() || 'New bot'} look={avatar} size={72} defaultToBot active />
          <label className="side-field">
            <span>Bot name</span>
            <input
              ref={nameInput}
              value={name}
              maxLength={MAX_NAME_LENGTH}
              placeholder="e.g. Inbox manager"
              onChange={(event) => setName(event.target.value)}
            />
            <small>Leave blank to name it after your first message.</small>
          </label>
        </div>

        <div className="new-bot-editor">
          <AvatarEditor seed={seed} avatar={avatar} isBot onChange={(next) => setAvatar(next ?? undefined)} />
        </div>

        {error && <p className="side-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="pill-button" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="pill-button primary" disabled={saving}>{saving ? 'Creating…' : 'Create bot'}</button>
        </div>
      </form>
    </div>
  );
}
