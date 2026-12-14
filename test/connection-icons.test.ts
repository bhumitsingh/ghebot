import { describe, expect, it } from 'vitest';
import { brandBySlug, brandFor } from '../src/renderer/connectionIcons';
import { CONNECTION_CATALOG } from '../src/shared/connectionCatalog';

describe('connection logos', () => {
  it('finds a brand from the name first', () => {
    expect(brandFor('Notion workspace')?.slug).toBe('notion');
    expect(brandFor('Linear issues', 'https://example.com')?.slug).toBe('linear');
  });

  it('falls back to the address or command', () => {
    expect(brandFor('Notes', 'https://mcp.notion.com/mcp')?.slug).toBe('notion');
    expect(brandFor('Code host', 'https://api.githubcopilot.com/mcp/')?.slug).toBe('github');
    expect(brandFor('Repo', 'uvx mcp-server-git --repository /tmp')?.slug).toBe('git');
  });

  it('prefers a service over the program that runs it', () => {
    expect(brandFor('Tracker', 'npx -y @company/linear-mcp')?.slug).toBe('linear');
    expect(brandFor('My server', 'node server.js')?.slug).toBe('nodedotjs');
  });

  it('matches whole words only', () => {
    expect(brandFor('Digital notes')).toBeUndefined();
    expect(brandFor('Boxes of things')).toBeUndefined();
  });

  it('gives every catalog entry a logo or a drawn icon', () => {
    for (const entry of CONNECTION_CATALOG) {
      if (entry.icon.startsWith('glyph:')) expect(['browser', 'book', 'folder', 'graph', 'download', 'clock', 'steps']).toContain(entry.icon.slice(6));
      else expect(brandBySlug(entry.icon), entry.id).toBeDefined();
    }
  });
});
