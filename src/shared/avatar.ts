/** Avatar and name customisation. Pure, so both the main process and tests can use it. */

export interface AvatarStyle {
  /** Background colour as #rrggbb. Defaults to a colour derived from the seed. */
  color?: string;
  /** An animated bot design, or 'letter' for the plain initial. Chats default to a bot. */
  bot?: BotId | 'letter';
  /** A short glyph (usually one emoji) shown instead of the initial. */
  emoji?: string;
  /** A small picture as a data URL. Wins over colour and emoji. */
  image?: string;
}

export const BOT_IDS = ['sprocket', 'visor', 'cyclops', 'boxy', 'dome', 'pixel'] as const;
export type BotId = (typeof BOT_IDS)[number];

export const AVATAR_COLORS = ['#f9670e', '#f0384b', '#f4378f', '#14b8a6', '#8b5cf6', '#3b82f6', '#eab308', '#22c55e', '#64748b', '#0ea5e9'];
export const AVATAR_EMOJIS = ['🤖', '🦊', '🐙', '🦉', '🐼', '🐸', '🦁', '🐳', '🌵', '🔥', '⚡', '🌙', '⭐', '🧠', '🛠️', '📚', '🎨', '🎧', '🧪', '🚀', '💡', '🧭', '🍀', '👾'];

export const MAX_NAME_LENGTH = 60;
/** About 150 KB of base64. The renderer downsizes uploads well under this. */
export const MAX_IMAGE_CHARS = 200_000;

const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Trims, collapses whitespace and caps the length. Returns '' for blank input. */
export function cleanName(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH) : '';
}

/** Keeps only valid fields; returns undefined when nothing valid is left. */
export function cleanAvatar(value: unknown): AvatarStyle | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const input = value as Record<string, unknown>;
  const avatar: AvatarStyle = {};
  if (typeof input.color === 'string' && HEX.test(input.color)) avatar.color = input.color.toLowerCase();
  if (input.bot === 'letter' || BOT_IDS.includes(input.bot as BotId)) avatar.bot = input.bot as AvatarStyle['bot'];
  if (typeof input.emoji === 'string') {
    const glyph = input.emoji.trim();
    // A few code points covers emoji with skin tones or variation selectors, not sentences.
    if (glyph && [...glyph].length <= 8 && !/[<>]/.test(glyph)) avatar.emoji = glyph;
  }
  if (typeof input.image === 'string' && input.image.length <= MAX_IMAGE_CHARS && IMAGE_DATA_URL.test(input.image)) {
    avatar.image = input.image;
  }
  return Object.keys(avatar).length ? avatar : undefined;
}
