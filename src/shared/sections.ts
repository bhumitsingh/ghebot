/** Sidebar sections: named groups of bots, like Grok Bot's sections. Shared by main (storage) and the renderer. */
export interface BotSection {
  id: string;
  name: string;
}

export const MAX_SECTIONS = 30;
export const MAX_SECTION_NAME = 40;
export const DEFAULT_SECTION_NAME = 'New section';

/** One line, no control characters, capped. Blank means "keep the current name". */
export function cleanSectionName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return [...value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, MAX_SECTION_NAME).join('').trim();
}

export const isSectionId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);

/** Drops invalid entries and duplicate ids from a saved list. */
export function cleanSections(value: unknown): BotSection[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: BotSection[] = [];
  for (const item of value) {
    const raw = item as Partial<BotSection> | null;
    if (!raw || !isSectionId(raw.id) || seen.has(raw.id) || result.length >= MAX_SECTIONS) continue;
    seen.add(raw.id);
    result.push({ id: raw.id, name: cleanSectionName(raw.name) || DEFAULT_SECTION_NAME });
  }
  return result;
}
