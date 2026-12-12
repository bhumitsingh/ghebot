import { describe, expect, it } from 'vitest';
import { cleanAvatar, cleanName, MAX_NAME_LENGTH } from '../src/shared/avatar';

describe('cleanName', () => {
  it('trims, collapses spaces and caps the length', () => {
    expect(cleanName('  Build   helper \n')).toBe('Build helper');
    expect(cleanName('x'.repeat(200))).toHaveLength(MAX_NAME_LENGTH);
  });
  it('turns non-strings into a blank name', () => {
    expect(cleanName(42)).toBe('');
  });
});

describe('cleanAvatar', () => {
  it('keeps valid colour, emoji and image fields', () => {
    const image = 'data:image/webp;base64,AAAA';
    expect(cleanAvatar({ color: '#AABBCC', emoji: '🦊', image })).toEqual({ color: '#aabbcc', emoji: '🦊', image });
  });
  it('drops invalid fields and returns undefined when nothing is left', () => {
    expect(cleanAvatar({ color: 'red', emoji: 'a very long sentence', image: 'https://example.com/x.png' })).toBeUndefined();
    expect(cleanAvatar(null)).toBeUndefined();
  });
  it('rejects SVG and oversized images', () => {
    expect(cleanAvatar({ image: 'data:image/svg+xml;base64,AAAA' })).toBeUndefined();
    expect(cleanAvatar({ image: `data:image/png;base64,${'A'.repeat(300_000)}` })).toBeUndefined();
  });
});

describe('cleanAvatar bots', () => {
  it('keeps known bot designs and the letter choice', () => {
    expect(cleanAvatar({ bot: 'cyclops' })).toEqual({ bot: 'cyclops' });
    expect(cleanAvatar({ bot: 'letter' })).toEqual({ bot: 'letter' });
  });
  it('drops unknown bot names', () => {
    expect(cleanAvatar({ bot: 'grok' })).toBeUndefined();
  });
});
