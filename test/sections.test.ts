import { describe, expect, it } from 'vitest';
import { cleanSectionName, cleanSections, DEFAULT_SECTION_NAME, isSectionId, MAX_SECTION_NAME, MAX_SECTIONS } from '../src/shared/sections';

describe('sections', () => {
  it('cleans names to one short line', () => {
    expect(cleanSectionName('  Client\nwork  ')).toBe('Client work');
    expect(cleanSectionName('x'.repeat(100))).toHaveLength(MAX_SECTION_NAME);
    expect(cleanSectionName(42)).toBe('');
  });

  it('keeps valid sections, names blank ones, and drops bad or duplicate ids', () => {
    const cleaned = cleanSections([
      { id: 'a', name: 'Work' },
      { id: 'a', name: 'Again' },
      { id: 'b', name: '   ' },
      { id: '../x', name: 'Bad id' },
      null,
    ]);
    expect(cleaned).toEqual([
      { id: 'a', name: 'Work' },
      { id: 'b', name: DEFAULT_SECTION_NAME },
    ]);
  });

  it('caps the number of sections', () => {
    const many = Array.from({ length: MAX_SECTIONS + 5 }, (_, i) => ({ id: `s${i}`, name: `S${i}` }));
    expect(cleanSections(many)).toHaveLength(MAX_SECTIONS);
    expect(cleanSections('nope')).toEqual([]);
  });

  it('accepts only plain ids', () => {
    expect(isSectionId('3f2a-b_c')).toBe(true);
    expect(isSectionId('a/b')).toBe(false);
    expect(isSectionId('')).toBe(false);
  });
});
