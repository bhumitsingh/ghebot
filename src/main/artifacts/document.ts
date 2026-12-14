import { marked } from 'marked';
import { ARTIFACT_KINDS, MAX_ARTIFACT_CHARS, type ArtifactKind } from '../../shared/artifacts';

export const ARTIFACT_SCHEME = 'ghebot-artifact';
/** Artifact pages are served from this origin. It holds nothing but artifacts and the Mermaid script. */
export const ARTIFACT_ORIGIN = `${ARTIFACT_SCHEME}://view`;
export const MERMAID_PATH = '/_lib/mermaid.min.js';

export type ArtifactTheme = 'light' | 'dark';

export interface ArtifactViewInput {
  kind: ArtifactKind;
  title: string;
  content: string;
  language?: string;
  theme: ArtifactTheme;
}

export interface ArtifactDocument {
  body: string;
  contentType: string;
  /** Sent as the Content-Security-Policy header. Nothing may reach the network. */
  csp: string;
}

/** Shared by every kind: no network, no forms, no frames, no plugins. Only scripts differ. */
function policy(scripts: string): string {
  return [
    "default-src 'none'",
    `script-src ${scripts}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    'media-src data: blob:',
    "connect-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ');
}

export const HTML_POLICY = policy("'unsafe-inline' 'unsafe-eval'");
export const STATIC_POLICY = policy("'none'");
export const MERMAID_POLICY = policy(`${ARTIFACT_ORIGIN} 'unsafe-inline'`);

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** The console palette, so documents match the app around them. */
const PALETTE: Record<ArtifactTheme, { paper: string; ink: string; muted: string; line: string; code: string; accent: string }> = {
  light: { paper: '#ffffff', ink: '#0b1f14', muted: '#476553', line: '#8faa95', code: '#f2f5ef', accent: '#0e7a3a' },
  dark: { paper: '#0a1a12', ink: '#cff5d8', muted: '#8fb8a0', line: '#2b5a40', code: '#050c08', accent: '#5cff8a' },
};

/** A plain page in ghebot's colours, for the kinds ghebot lays out itself. */
function shell(title: string, theme: ArtifactTheme, inner: string, head = ''): string {
  const c = PALETTE[theme];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root { color-scheme: ${theme}; }
html, body { margin: 0; background: ${c.paper}; color: ${c.ink}; }
body { font: 15px/1.6 'Space Grotesk', system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 28px 32px 48px; }
.doc { max-width: 760px; margin: 0 auto; }
h1, h2, h3 { line-height: 1.2; margin: 1.4em 0 0.5em; }
h1 { font-size: 34px; font-weight: 300; letter-spacing: -0.02em; color: ${c.accent}; }
a { color: ${c.accent}; }
pre, code { font-family: ui-monospace, 'JetBrains Mono', monospace; font-size: 13px; }
:not(pre) > code { background: ${c.code}; padding: 1px 5px; border-radius: 4px; }
pre { background: ${c.code}; padding: 14px 16px; border-radius: 8px; overflow: auto; }
blockquote { margin: 0; padding-left: 14px; border-left: 3px solid ${c.line}; color: ${c.muted}; }
table { border-collapse: collapse; } th, td { border: 1px solid ${c.line}; padding: 6px 10px; text-align: left; }
img, svg { max-width: 100%; height: auto; }
.center { min-height: calc(100vh - 76px); display: grid; place-items: center; }
pre.listing { background: none; padding: 0; margin: 0; white-space: pre; line-height: 1.55; }
</style>${head}</head><body>${inner}</body></html>`;
}

/** Turns one artifact version into the page the viewer shows. */
export function artifactDocument(input: ArtifactViewInput): ArtifactDocument {
  const { kind, title, content, theme } = input;
  if (!(ARTIFACT_KINDS as readonly string[]).includes(kind)) throw new Error('Unknown artifact kind.');
  if (typeof content !== 'string' || content.length > MAX_ARTIFACT_CHARS) throw new Error('Artifact content is missing or too long.');
  const html = 'text/html; charset=utf-8';
  switch (kind) {
    case 'html':
      return { body: content, contentType: html, csp: HTML_POLICY };
    case 'markdown':
      // Raw HTML in the markdown is kept, but the page may run no scripts at all.
      return { body: shell(title, theme, `<main class="doc">${marked.parse(content, { async: false })}</main>`), contentType: html, csp: STATIC_POLICY };
    case 'svg':
      return { body: shell(title, theme, `<div class="center">${content}</div>`), contentType: html, csp: STATIC_POLICY };
    case 'mermaid': {
      const setup = `<script src="${ARTIFACT_ORIGIN}${MERMAID_PATH}"></script><script>mermaid.initialize({ startOnLoad: true, securityLevel: 'strict', theme: '${theme === 'dark' ? 'dark' : 'neutral'}' });</script>`;
      return { body: shell(title, theme, `<div class="center"><pre class="mermaid">${escapeHtml(content)}</pre></div>${setup}`), contentType: html, csp: MERMAID_POLICY };
    }
    case 'code':
      return { body: shell(title, theme, `<pre class="listing"><code>${escapeHtml(content)}</code></pre>`), contentType: html, csp: STATIC_POLICY };
  }
}
