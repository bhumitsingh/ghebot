import { AVATAR_COLORS, BOT_IDS, type AvatarStyle, type BotId } from '../../shared/avatar';
import { BotFace } from './BotFace';

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/** The colour a seed gets when the user has not picked one. */
export function defaultColor(seed: string): string {
  return AVATAR_COLORS[hash(seed) % 8];
}

/** The bot a chat gets when the user has not picked one. */
export function defaultBot(seed: string): BotId {
  return BOT_IDS[(hash(seed) >>> 3) % BOT_IDS.length];
}

/** Initial of the first word, or a dot for empty titles. */
function initialOf(label: string): string {
  const word = label.trim().match(/[\p{L}\p{N}]/u);
  return word ? word[0].toUpperCase() : '•';
}

/** Which kind of face an avatar shows, in priority order: picture, emoji, bot, letter. */
export function faceOf(look: AvatarStyle | undefined, seed: string, defaultToBot: boolean): 'image' | 'emoji' | BotId | 'letter' {
  if (look?.image) return 'image';
  if (look?.emoji) return 'emoji';
  if (look?.bot) return look.bot;
  return defaultToBot ? defaultBot(seed) : 'letter';
}

interface AvatarProps {
  /** Stable key for the default colour and bot, e.g. a conversation id. */
  seed: string;
  label: string;
  /** The user's choices from the customise panel. */
  look?: AvatarStyle;
  size?: number;
  /** Rounded square (chats) or circle (people). */
  shape?: 'square' | 'circle';
  /** Chats show a bot unless the user picked something else; people show their initial. */
  defaultToBot?: boolean;
  /** The agent behind this avatar is working. */
  active?: boolean;
}

export function Avatar({ seed, label, look, size = 36, shape = 'square', defaultToBot = false, active = false }: AvatarProps) {
  const radius = shape === 'circle' ? '50%' : Math.round(size * 0.32);
  const face = faceOf(look, seed, defaultToBot);
  if (face === 'image') {
    return <img className="avatar avatar-image" src={look!.image} alt="" width={size} height={size} style={{ borderRadius: radius }} draggable={false} />;
  }
  const isBot = face !== 'emoji' && face !== 'letter';
  return (
    <span
      className={`avatar ${isBot ? 'avatar-bot' : ''}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * (face === 'emoji' ? 0.56 : 0.42)),
        background: look?.color ?? defaultColor(seed),
        borderRadius: radius,
        // Percent padding would resolve against the parent's width, so it is set in pixels.
        padding: isBot ? 2 * Math.round(size * 0.035) : undefined,
      }}
      aria-hidden
    >
      {isBot ? <BotFace bot={face} active={active} delay={(hash(seed) % 4000) / 1000} /> : face === 'emoji' ? look!.emoji : initialOf(label)}
    </span>
  );
}
