import { app, BrowserWindow, dialog, protocol } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ARTIFACT_KINDS, artifactFileName, MAX_ARTIFACT_CHARS, MAX_ARTIFACT_TITLE, type ArtifactKind } from '../../shared/artifacts';
import { ARTIFACT_ORIGIN, ARTIFACT_SCHEME, artifactDocument, MERMAID_PATH, type ArtifactDocument, type ArtifactTheme, type ArtifactViewInput } from './document';

/**
 * Serves artifact pages from their own origin, ghebot-artifact://view. The pages get no preload
 * and no Node, and their Content-Security-Policy blocks every network request. In the chat
 * window they also sit in a sandboxed iframe, so they cannot reach the app's page.
 */

/** Must run before the app is ready. */
export function registerArtifactScheme(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: ARTIFACT_SCHEME, privileges: { standard: true, secure: true } }]);
}

/** Recently rendered pages, by random token. Old ones drop off. */
const pages = new Map<string, ArtifactDocument>();
/** The library shows a live preview per card, so keep enough for a full screen of them and the panel. */
const MAX_PAGES = 200;
let mermaidScript: Promise<Buffer> | null = null;

function mermaidFile(): string {
  return path.join(app.getAppPath(), 'node_modules', 'mermaid', 'dist', 'mermaid.min.js');
}

function respond(body: string | Buffer, contentType: string, csp: string, status = 200): Response {
  return new Response(typeof body === 'string' ? body : new Uint8Array(body), {
    status,
    headers: {
      'content-type': contentType,
      'content-security-policy': csp,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    },
  });
}

/** Call once the app is ready. */
export function handleArtifactScheme(): void {
  protocol.handle(ARTIFACT_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'view' || request.method !== 'GET') return respond('Not found', 'text/plain', "default-src 'none'", 404);
    if (url.pathname === MERMAID_PATH) {
      mermaidScript ??= fs.readFile(mermaidFile());
      try {
        return respond(await mermaidScript, 'text/javascript; charset=utf-8', "default-src 'none'");
      } catch {
        mermaidScript = null;
        return respond('Mermaid is not installed.', 'text/plain', "default-src 'none'", 404);
      }
    }
    const page = pages.get(url.pathname.slice(1));
    if (!page) return respond('This artifact view has expired. Open it again.', 'text/plain', "default-src 'none'", 404);
    return respond(page.body, page.contentType, page.csp);
  });
}

/** Checks a request from the renderer. Throws on anything that is not a valid artifact. */
export function cleanViewInput(value: unknown): ArtifactViewInput {
  const input = (value ?? {}) as Record<string, unknown>;
  const kind = input.kind as ArtifactKind;
  if (!(ARTIFACT_KINDS as readonly string[]).includes(kind)) throw new Error('Unknown artifact kind.');
  if (typeof input.content !== 'string' || input.content.length > MAX_ARTIFACT_CHARS) throw new Error('Artifact content is missing or too long.');
  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, MAX_ARTIFACT_TITLE) : 'Artifact';
  const theme: ArtifactTheme = input.theme === 'dark' ? 'dark' : 'light';
  const language = typeof input.language === 'string' ? input.language.slice(0, 24) : undefined;
  return { kind, title, content: input.content, theme, ...(language ? { language } : {}) };
}

/** Renders a version and returns the address the viewer loads. */
export function viewUrl(input: ArtifactViewInput): string {
  const token = crypto.randomUUID();
  pages.set(token, artifactDocument(input));
  while (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value as string);
  return `${ARTIFACT_ORIGIN}/${token}`;
}

/** Opens a version in a window of its own, still with no preload and no network. */
export function openArtifactWindow(input: ArtifactViewInput): void {
  const url = viewUrl(input);
  const win = new BrowserWindow({
    width: 1100,
    height: 780,
    title: input.title,
    autoHideMenuBar: true,
    backgroundColor: input.theme === 'dark' ? '#0b0b0b' : '#f5f3ee',
    icon: path.join(app.getAppPath(), 'resources', 'icon.png'),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // The page may not navigate anywhere, including to another artifact.
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.on('will-redirect', (event) => event.preventDefault());
  win.on('page-title-updated', (event) => event.preventDefault());
  void win.loadURL(url);
}

/** Asks where to save a version, then writes it. Returns the path, or null if cancelled. */
export async function saveArtifact(input: ArtifactViewInput, parent: BrowserWindow | null): Promise<string | null> {
  const options = { defaultPath: path.join(app.getPath('downloads'), artifactFileName(input.title, input.kind, input.language)) };
  const result = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return null;
  await fs.writeFile(result.filePath, input.content, 'utf8');
  return result.filePath;
}
