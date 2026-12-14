import { useRef, useState } from 'react';
import { AVATAR_COLORS, AVATAR_EMOJIS, BOT_IDS, type AvatarStyle } from '../../shared/avatar';
import { defaultColor, faceOf } from './Avatar';
import { BOT_NAMES, BotFace } from './BotFace';

/** Uploaded pictures are cropped to a square and shrunk to this many pixels a side. */
const IMAGE_SIZE = 160;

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

interface AvatarEditorProps {
  /** Stable key for the default colour and bot, e.g. the bot's id. */
  seed: string;
  avatar: AvatarStyle | undefined;
  /** Bots show a bot face by default and a rounded square; people show a letter and a circle. */
  isBot: boolean;
  /** A null avatar resets to the default. */
  onChange(avatar: AvatarStyle | null): void;
}

/** The bot, picture, colour and emoji pickers. Shared by the customise panel and the new-bot dialog. */
export function AvatarEditor({ seed, avatar: current, isBot, onChange }: AvatarEditorProps) {
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const avatar = current ?? {};
  const shape = isBot ? 'square' : 'circle';
  const face = faceOf(current, seed, isBot);
  const currentColor = avatar.color ?? defaultColor(seed);

  // Colour is kept across choices. A picture, bot, emoji or letter replaces whichever face was there.
  const pick = (change: Partial<AvatarStyle>) => {
    const { image: _image, bot: _bot, emoji: _emoji, ...rest } = avatar;
    const keepFace = 'color' in change ? { image: avatar.image, bot: avatar.bot, emoji: avatar.emoji } : {};
    onChange({ ...rest, ...keepFace, ...change });
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    try {
      onChange({ ...avatar, image: await shrinkImage(file) });
    } catch {
      setImageError('That file could not be read as an image.');
    }
  };

  return (
    <>
      <section className="side-section">
        <h3>Bot</h3>
        <div className="bot-grid">
          {BOT_IDS.map((bot) => (
            <button key={bot} type="button" className={`bot-option ${face === bot ? 'selected' : ''}`} title={BOT_NAMES[bot]} onClick={() => pick({ bot })}>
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
          <button type="button" className="pill-button" onClick={() => fileInput.current?.click()}>
            {avatar.image ? 'Change picture' : 'Upload picture'}
          </button>
          {avatar.image && (
            <button type="button" className="pill-button" onClick={() => pick({ bot: isBot ? undefined : 'letter' })}>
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
              type="button"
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
          <button type="button" className={`emoji-option ${face === 'letter' ? 'selected' : ''}`} title="Use the first letter" onClick={() => pick({ bot: 'letter' })}>
            Aa
          </button>
          {AVATAR_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" className={`emoji-option ${face === 'emoji' && avatar.emoji === emoji ? 'selected' : ''}`} onClick={() => pick({ emoji })}>
              {emoji}
            </button>
          ))}
        </div>
      </section>

      <button type="button" className="link-button" onClick={() => onChange(null)} disabled={!current}>
        Reset avatar
      </button>
    </>
  );
}
