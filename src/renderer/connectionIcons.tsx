import type { JSX } from 'react';
import type { SimpleIcon } from 'simple-icons';
import { catalogEntry } from '../shared/connectionCatalog';
import {
  siAirtable, siAnthropic, siAsana, siAtlassian, siBitbucket, siBox, siBrave, siClickup, siCloudflare, siConfluence, siDatadog,
  siDiscord, siDocker, siDropbox, siElasticsearch, siFigma, siGit, siGithub, siGitlab, siGmail, siGoogle, siGooglecalendar,
  siGoogledocs, siGoogledrive, siGooglesheets, siGrafana, siHubspot, siHuggingface, siIntercom, siJira, siKubernetes, siLinear,
  siMiro, siMongodb, siMysql, siNetlify, siNodedotjs, siNotion, siNpm, siObsidian, siPagerduty, siPerplexity, siPostgresql,
  siPython, siReddit, siRedis, siSentry, siShopify, siSnowflake, siSpotify, siSqlite, siStripe, siSupabase, siTelegram, siTodoist,
  siTrello, siVercel, siWhatsapp, siWikipedia, siX, siYoutube, siZapier, siZoom,
} from 'simple-icons';

/**
 * Logos for connections. Brand marks come from Simple Icons (CC0); only the ones listed here are bundled.
 * `keys` are whole words matched against a custom connection's name, address and command.
 */
const BRANDS: Array<{ icon: SimpleIcon; keys: string[] }> = [
  { icon: siGithub, keys: ['github', 'githubcopilot'] },
  { icon: siGitlab, keys: ['gitlab'] },
  { icon: siBitbucket, keys: ['bitbucket'] },
  { icon: siGit, keys: ['git'] },
  { icon: siCloudflare, keys: ['cloudflare'] },
  { icon: siHuggingface, keys: ['huggingface', 'hugging', 'hf'] },
  { icon: siNotion, keys: ['notion'] },
  { icon: siLinear, keys: ['linear'] },
  { icon: siJira, keys: ['jira'] },
  { icon: siConfluence, keys: ['confluence'] },
  { icon: siAtlassian, keys: ['atlassian'] },
  { icon: siGmail, keys: ['gmail'] },
  { icon: siGooglecalendar, keys: ['calendar', 'gcal'] },
  { icon: siGoogledrive, keys: ['drive', 'gdrive'] },
  { icon: siGoogledocs, keys: ['docs', 'gdocs'] },
  { icon: siGooglesheets, keys: ['sheets', 'gsheets'] },
  { icon: siGoogle, keys: ['google'] },
  { icon: siDropbox, keys: ['dropbox'] },
  { icon: siBox, keys: ['box'] },
  { icon: siFigma, keys: ['figma'] },
  { icon: siMiro, keys: ['miro'] },
  { icon: siStripe, keys: ['stripe'] },
  { icon: siShopify, keys: ['shopify'] },
  { icon: siHubspot, keys: ['hubspot'] },
  { icon: siIntercom, keys: ['intercom'] },
  { icon: siZapier, keys: ['zapier'] },
  { icon: siSentry, keys: ['sentry'] },
  { icon: siDatadog, keys: ['datadog'] },
  { icon: siGrafana, keys: ['grafana'] },
  { icon: siPagerduty, keys: ['pagerduty'] },
  { icon: siPostgresql, keys: ['postgres', 'postgresql', 'pg'] },
  { icon: siMysql, keys: ['mysql'] },
  { icon: siSqlite, keys: ['sqlite'] },
  { icon: siMongodb, keys: ['mongo', 'mongodb'] },
  { icon: siRedis, keys: ['redis'] },
  { icon: siSnowflake, keys: ['snowflake'] },
  { icon: siElasticsearch, keys: ['elasticsearch', 'elastic'] },
  { icon: siSupabase, keys: ['supabase'] },
  { icon: siVercel, keys: ['vercel'] },
  { icon: siNetlify, keys: ['netlify'] },
  { icon: siDocker, keys: ['docker'] },
  { icon: siKubernetes, keys: ['kubernetes', 'k8s', 'kubectl'] },
  { icon: siNpm, keys: ['npm'] },
  { icon: siNodedotjs, keys: ['node', 'nodejs'] },
  { icon: siPython, keys: ['python', 'uvx', 'pip'] },
  { icon: siDiscord, keys: ['discord'] },
  { icon: siTelegram, keys: ['telegram'] },
  { icon: siWhatsapp, keys: ['whatsapp'] },
  { icon: siTrello, keys: ['trello'] },
  { icon: siAsana, keys: ['asana'] },
  { icon: siClickup, keys: ['clickup'] },
  { icon: siTodoist, keys: ['todoist'] },
  { icon: siAirtable, keys: ['airtable'] },
  { icon: siObsidian, keys: ['obsidian'] },
  { icon: siZoom, keys: ['zoom'] },
  { icon: siYoutube, keys: ['youtube'] },
  { icon: siSpotify, keys: ['spotify'] },
  { icon: siReddit, keys: ['reddit'] },
  { icon: siWikipedia, keys: ['wikipedia', 'wiki'] },
  { icon: siX, keys: ['twitter', 'x'] },
  { icon: siBrave, keys: ['brave'] },
  { icon: siPerplexity, keys: ['perplexity'] },
  { icon: siAnthropic, keys: ['anthropic', 'claude'] },
];

const BY_SLUG = new Map(BRANDS.map((brand) => [brand.icon.slug, brand.icon]));

/** Words in a name, host or command, split on anything that is not a letter or digit. */
const words = (text: string): Set<string> => new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));

/**
 * The brand a custom connection most likely belongs to. The name counts first, then the address or command,
 * so "Notes" pointing at mcp.notion.com still finds Notion. Runners like node or python count only as a last resort.
 */
export function brandFor(name: string, detail = ''): SimpleIcon | undefined {
  const runners = new Set(['node', 'nodejs', 'npm', 'python', 'uvx', 'pip']);
  for (const source of [words(name), words(detail)]) {
    const found = BRANDS.find((brand) => brand.keys.some((key) => !runners.has(key) && source.has(key)));
    if (found) return found.icon;
  }
  const all = words(`${name} ${detail}`);
  return BRANDS.find((brand) => brand.keys.some((key) => runners.has(key) && all.has(key)))?.icon;
}

export const brandBySlug = (slug: string): SimpleIcon | undefined => BY_SLUG.get(slug);

/** Relative luminance, 0 (black) to 1 (white), for picking a tile that keeps the logo visible. */
function luminance(hex: string): number {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A brand logo on a light tile, or a dark tile when the logo itself is very light. */
export function BrandTile({ icon, size }: { icon: SimpleIcon; size: number }) {
  const light = luminance(icon.hex) > 0.6;
  return (
    <span className="connection-icon" style={{ width: size, height: size, background: light ? '#1f1f1f' : '#ffffff' }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}>
        <path d={icon.path} fill={`#${icon.hex}`} />
      </svg>
    </span>
  );
}

/** FNV-1a: a small, stable hash so the same name always draws the same icon. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/**
 * An icon made from the connection's name: a colour, and a 5×5 pattern mirrored left to right,
 * like a GitHub identicon. Used when no logo matches.
 */
export function GeneratedTile({ seed, size }: { seed: string; size: number }) {
  const value = hash(seed.trim().toLowerCase() || 'connection');
  const hue = value % 360;
  // 15 bits fill the left three columns; the right two mirror them.
  let bits = (value >>> 9) & 0x7fff;
  if ((bits & 0x7fff).toString(2).split('1').length - 1 < 4) bits |= 0b010101010101010;
  const cells: Array<[number, number]> = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      if ((bits >> (row * 3 + col)) & 1) {
        cells.push([col, row]);
        if (col < 2) cells.push([4 - col, row]);
      }
    }
  }
  return (
    <span
      className="connection-icon"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue} 70% 56%), hsl(${(hue + 40) % 360} 72% 40%))` }}
      aria-hidden
    >
      <svg viewBox="0 0 5 5" width={size * 0.56} height={size * 0.56} shapeRendering="crispEdges">
        {cells.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="rgba(255,255,255,0.92)" />
        ))}
      </svg>
    </span>
  );
}

/** Drawn icons for catalog entries that are not a brand. White strokes on the entry's colour. */
const GLYPHS: Record<string, JSX.Element> = {
  browser: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 9h17M6.8 6.8h.01M9.3 6.8h.01" />
    </>
  ),
  book: (
    <>
      <path d="M5.5 4.5h9a3 3 0 0 1 3 3v12h-9.5a2.5 2.5 0 0 1-2.5-2.5z" />
      <path d="M5.5 17a2.5 2.5 0 0 1 2.5-2.5h9.5" />
    </>
  ),
  folder: <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />,
  graph: (
    <>
      <circle cx="6" cy="7" r="2.2" />
      <circle cx="18" cy="7" r="2.2" />
      <circle cx="12" cy="17.5" r="2.2" />
      <path d="M8.2 7h7.6M7.2 8.9l3.7 6.7M16.8 8.9l-3.7 6.7" />
    </>
  ),
  download: <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  steps: (
    <>
      <path d="M9.5 6.5h9.5M9.5 12h9.5M9.5 17.5h9.5" />
      <circle cx="5.5" cy="6.5" r="1.3" />
      <circle cx="5.5" cy="12" r="1.3" />
      <circle cx="5.5" cy="17.5" r="1.3" />
    </>
  ),
};

function GlyphTile({ glyph, color, size }: { glyph: JSX.Element; color: string; size: number }) {
  return (
    <span className="connection-icon" style={{ width: size, height: size, background: color }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {glyph}
      </svg>
    </span>
  );
}

/**
 * The icon for a connection. Catalog entries use their own logo or drawn icon. Anything else gets a brand logo
 * when its name, address or command names a known service, and otherwise an icon generated from its name.
 */
export function ConnectionIcon({ name, catalogId, detail = '', size = 40 }: { name: string; catalogId?: string; detail?: string; size?: number }) {
  const entry = catalogEntry(catalogId);
  if (entry?.icon.startsWith('glyph:')) {
    const glyph = GLYPHS[entry.icon.slice('glyph:'.length)];
    if (glyph) return <GlyphTile glyph={glyph} color={entry.color} size={size} />;
  }
  const brand = entry ? brandBySlug(entry.icon) : brandFor(name, detail);
  if (brand) return <BrandTile icon={brand} size={size} />;
  return <GeneratedTile seed={name} size={size} />;
}
