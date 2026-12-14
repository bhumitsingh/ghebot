/** Emoji reactions: a bot may put one emoji on a user's message. Shared by the main process and tests. */

const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
/** Letters, digits and spaces mean text, not an emoji. Keycap and flag sequences are rare enough to skip. */
const TEXTLIKE = /[\p{L}\p{N}\s<>]/u;

/** One emoji (skin tones and joined sequences included), or undefined for anything else. */
export function cleanEmoji(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const emoji = value.trim();
  const points = [...emoji];
  if (points.length === 0 || points.length > 8) return undefined;
  if (!PICTOGRAPHIC.test(emoji) || TEXTLIKE.test(emoji)) return undefined;
  return emoji;
}

/** What the bot is told when reactions are on. Kept short: the point is restraint. */
export const REACTIONS_PROMPT =
  'You can react to the user\'s latest message with one emoji by calling the react tool. Do it only when an emoji clearly fits (thanks, good news, a joke, a finished job). Most messages get no reaction, and never more than one.';
