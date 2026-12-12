import net from 'node:net';
import type { AgentTool } from './types';

const MAX_CHARS = 20_000;

/** True for loopback, link-local and private-network hosts, which the model must not reach. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;
  if (net.isIP(host) === 4) {
    const [a, b] = host.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (net.isIP(host) === 6) {
    return host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80');
  }
  return false;
}

/** Strips scripts, styles and tags and collapses whitespace. Good enough for reading articles. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export const webFetchTool: AgentTool = {
  spec: {
    name: 'web_fetch',
    description: 'Fetch a public http(s) URL and return its readable text (max 20,000 characters).',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', description: 'Absolute http or https URL.' } },
      required: ['url'],
    },
  },
  requiresApproval: false,
  describe: (args) => ({ tool: 'web_fetch', summary: `Fetch ${String(args.url)}`, detail: '' }),
  async run(args, ctx) {
    let url: URL;
    try {
      url = new URL(String(args.url));
    } catch {
      throw new Error('"url" must be an absolute URL.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https URLs are allowed.');
    if (isPrivateHost(url.hostname)) throw new Error('Requests to local or private network addresses are blocked.');

    const response = await fetch(url, {
      signal: ctx.signal,
      redirect: 'follow',
      headers: { 'user-agent': 'agent-desk/0.1 (+local desktop agent)' },
    });
    if (!response.ok) throw new Error(`Fetch failed with status ${response.status}.`);
    const contentType = response.headers.get('content-type') ?? '';
    const raw = await response.text();
    const text = contentType.includes('html') ? htmlToText(raw) : raw;
    return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n[truncated]` : text;
  },
};
