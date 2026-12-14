/**
 * Ready-made connections shown in Settings → Connections, like Grok Bot's Connect apps.
 * Only servers that work without an OAuth sign-in are listed, since ghebot cannot do that sign-in yet.
 * Local servers need Node.js (npx) or uv (uvx) on the PATH.
 */
export type CatalogCategory = 'developer' | 'files' | 'knowledge' | 'utilities';

export const CATALOG_CATEGORIES: Record<CatalogCategory, string> = {
  developer: 'Developer tools',
  files: 'Files & data',
  knowledge: 'Knowledge',
  utilities: 'Utilities',
};

export interface CatalogEntry {
  id: string;
  name: string;
  category: CatalogCategory;
  description: string;
  /** Tile colour for a drawn icon. */
  color: string;
  /** A Simple Icons slug for a brand logo, or `glyph:<name>` for a drawn icon. */
  icon: string;
  transport: 'stdio' | 'http';
  command?: string;
  /** `{path}` is replaced with the folder the user picks. */
  args?: string[];
  url?: string;
  token?: { required: boolean; label: string; url?: string };
  /** A folder the server works in. Asked for before connecting. */
  path?: { label: string };
  /** What must be installed for a local server. */
  needs?: 'Node.js' | 'uv';
  recommended?: boolean;
}

export const CONNECTION_CATALOG: CatalogEntry[] = [
  {
    id: 'github',
    name: 'GitHub',
    category: 'developer',
    description: 'Read repositories, issues and pull requests, and open new ones.',
    color: '#24292f',
    icon: 'github',
    transport: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    token: { required: true, label: 'Personal access token', url: 'https://github.com/settings/personal-access-tokens' },
    recommended: true,
  },
  {
    id: 'playwright',
    name: 'Browser (Playwright)',
    category: 'developer',
    description: 'Opens pages in a real browser, clicks, types and reads what is on screen.',
    color: '#2ead33',
    icon: 'glyph:browser',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@playwright/mcp@latest'],
    needs: 'Node.js',
    recommended: true,
  },
  {
    id: 'git',
    name: 'Git',
    category: 'developer',
    description: 'Status, diffs, logs and commits for one local repository.',
    color: '#f05033',
    icon: 'git',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-git', '--repository', '{path}'],
    path: { label: 'Repository folder' },
    needs: 'uv',
  },
  {
    id: 'context7',
    name: 'Context7',
    category: 'developer',
    description: 'Current documentation and code examples for libraries.',
    color: '#0f766e',
    icon: 'glyph:book',
    transport: 'http',
    url: 'https://mcp.context7.com/mcp',
    recommended: true,
  },
  {
    id: 'cloudflare-docs',
    name: 'Cloudflare Docs',
    category: 'developer',
    description: 'Searches the Cloudflare developer documentation.',
    color: '#f38020',
    icon: 'cloudflare',
    transport: 'http',
    url: 'https://docs.mcp.cloudflare.com/mcp',
  },
  {
    id: 'filesystem',
    name: 'Files',
    category: 'files',
    description: 'Reads, writes and searches files inside one folder you choose.',
    color: '#3b82f6',
    icon: 'glyph:folder',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', '{path}'],
    path: { label: 'Folder the bot may use' },
    needs: 'Node.js',
    recommended: true,
  },
  {
    id: 'memory',
    name: 'Memory',
    category: 'files',
    description: 'A local knowledge graph the bot can add facts to and search.',
    color: '#8b5cf6',
    icon: 'glyph:graph',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
    needs: 'Node.js',
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    category: 'knowledge',
    description: 'Searches models, datasets, Spaces and papers.',
    color: '#ffb000',
    icon: 'huggingface',
    transport: 'http',
    url: 'https://huggingface.co/mcp',
    token: { required: false, label: 'Access token (optional)', url: 'https://huggingface.co/settings/tokens' },
    recommended: true,
  },
  {
    id: 'fetch',
    name: 'Fetch',
    category: 'utilities',
    description: 'Downloads a web page and turns it into Markdown.',
    color: '#0ea5e9',
    icon: 'glyph:download',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-fetch'],
    needs: 'uv',
  },
  {
    id: 'time',
    name: 'Time',
    category: 'utilities',
    description: 'Current time and time-zone conversions.',
    color: '#64748b',
    icon: 'glyph:clock',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-time'],
    needs: 'uv',
  },
  {
    id: 'sequential-thinking',
    name: 'Sequential thinking',
    category: 'utilities',
    description: 'Helps the bot plan a hard problem step by step.',
    color: '#ec4899',
    icon: 'glyph:steps',
    transport: 'stdio',
    command: 'npx',
    args: ['-y', '@modelcontextprotocol/server-sequential-thinking'],
    needs: 'Node.js',
  },
];

export const catalogEntry = (id: string | undefined): CatalogEntry | undefined => CONNECTION_CATALOG.find((entry) => entry.id === id);
