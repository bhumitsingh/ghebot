/**
 * Artifacts: pages, documents, diagrams and code a bot makes for the user to view or keep.
 * They are not stored apart from the chat. Each `artifact` tool call that succeeded is one
 * version, so the versions are worked out from the chat's messages, the same way everywhere.
 */
import type { AvatarStyle, ChatMessage, Conversation } from './types';

export const ARTIFACT_TOOL = 'artifact';

export const ARTIFACT_KINDS = ['html', 'markdown', 'svg', 'mermaid', 'code'] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  html: 'Page',
  markdown: 'Document',
  svg: 'Image',
  mermaid: 'Diagram',
  code: 'Code',
};

/** Large enough for a full single-file page, small enough to keep the chat file sane. */
export const MAX_ARTIFACT_CHARS = 200_000;
export const MAX_ARTIFACT_TITLE = 80;
const MAX_EDITS = 20;

export interface ArtifactVersion {
  /** The tool call that made this version. */
  callId: string;
  title: string;
  kind: ArtifactKind;
  /** Code artifacts only, e.g. "python". */
  language?: string;
  content: string;
  /** Position among all artifact versions in the chat, oldest first. */
  order: number;
  /** When it was saved, if the chat recorded it. */
  createdAt?: number;
}

export interface Artifact {
  id: string;
  versions: ArtifactVersion[];
}

export type ArtifactResult = { ok: true; version: Omit<ArtifactVersion, 'callId' | 'order' | 'createdAt'>; created: boolean } | { ok: false; error: string };

export function latest(artifact: Artifact): ArtifactVersion {
  return artifact.versions[artifact.versions.length - 1];
}

/** Lower-case letters, digits and dashes, so ids are stable and readable. */
export function cleanArtifactId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return id || null;
}

function cleanLanguage(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const language = value.trim().toLowerCase().replace(/[^a-z0-9+#.-]/g, '').slice(0, 24);
  return language || undefined;
}

function cleanTitle(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const title = value.replace(/\s+/g, ' ').trim().slice(0, MAX_ARTIFACT_TITLE);
  return title || undefined;
}

function isKind(value: unknown): value is ArtifactKind {
  return typeof value === 'string' && (ARTIFACT_KINDS as readonly string[]).includes(value);
}

/**
 * Applies one artifact call to the artifact's current version, if there is one.
 * New artifacts need a title, a kind and full content. Updates take either full content
 * or a list of edits, each replacing text that appears exactly once.
 */
export function applyArtifactCall(current: ArtifactVersion | undefined, args: Record<string, unknown>): ArtifactResult {
  if (!current && args.content === undefined && args.edits !== undefined) {
    return { ok: false, error: 'There is no artifact with this id to edit. Send full content to create it.' };
  }
  const title = cleanTitle(args.title) ?? current?.title;
  if (!title) return { ok: false, error: 'A new artifact needs a title.' };
  const kind = args.kind === undefined && current ? current.kind : args.kind;
  if (!isKind(kind)) return { ok: false, error: `kind must be one of: ${ARTIFACT_KINDS.join(', ')}.` };
  const language = kind === 'code' ? (cleanLanguage(args.language) ?? current?.language) : undefined;

  let content: string;
  if (typeof args.content === 'string') {
    if (args.edits !== undefined) return { ok: false, error: 'Send either content or edits, not both.' };
    content = args.content;
  } else if (Array.isArray(args.edits)) {
    if (!current) return { ok: false, error: 'There is no artifact with this id to edit. Send full content to create it.' };
    if (args.edits.length === 0 || args.edits.length > MAX_EDITS) return { ok: false, error: `Send between 1 and ${MAX_EDITS} edits.` };
    content = current.content;
    for (const [index, edit] of args.edits.entries()) {
      const { old: before, new: after } = (edit ?? {}) as { old?: unknown; new?: unknown };
      if (typeof before !== 'string' || !before || typeof after !== 'string') return { ok: false, error: `Edit ${index + 1} needs "old" and "new" text.` };
      const first = content.indexOf(before);
      if (first === -1) return { ok: false, error: `Edit ${index + 1}: the "old" text was not found.` };
      if (content.indexOf(before, first + 1) !== -1) return { ok: false, error: `Edit ${index + 1}: the "old" text appears more than once. Include more of the text around it.` };
      content = content.slice(0, first) + after + content.slice(first + before.length);
    }
  } else {
    return { ok: false, error: 'Send content (the whole artifact) or edits.' };
  }

  if (!content.trim()) return { ok: false, error: 'The artifact is empty.' };
  if (content.length > MAX_ARTIFACT_CHARS) return { ok: false, error: `The artifact is too long (over ${MAX_ARTIFACT_CHARS.toLocaleString('en')} characters).` };
  return { ok: true, version: { title, kind, ...(language ? { language } : {}), content }, created: !current };
}

/** Every artifact in a chat with all its versions, in the order they were first made. */
export function collectArtifacts(messages: readonly ChatMessage[]): Artifact[] {
  const results = new Map<string, ChatMessage>();
  for (const message of messages) {
    if (message.role === 'tool' && message.toolCallId) results.set(message.toolCallId, message);
  }
  const artifacts = new Map<string, Artifact>();
  let order = 0;
  for (const message of messages) {
    if (message.role !== 'assistant') continue;
    for (const call of message.toolCalls ?? []) {
      if (call.name !== ARTIFACT_TOOL) continue;
      const result = results.get(call.id);
      if (!result || result.isError) continue;
      const id = cleanArtifactId(call.args.id);
      if (!id) continue;
      const existing = artifacts.get(id);
      const applied = applyArtifactCall(existing ? latest(existing) : undefined, call.args);
      if (!applied.ok) continue;
      const version: ArtifactVersion = { ...applied.version, callId: call.id, order: order++, ...(result.createdAt ? { createdAt: result.createdAt } : {}) };
      if (existing) existing.versions.push(version);
      else artifacts.set(id, { id, versions: [version] });
    }
  }
  return [...artifacts.values()];
}

/** One artifact as the library lists it: its latest version and the bot that made it. */
export interface LibraryItem {
  botId: string;
  botTitle: string;
  botAvatar?: AvatarStyle;
  id: string;
  title: string;
  kind: ArtifactKind;
  language?: string;
  content: string;
  versions: number;
  /** When the latest version was saved. Older chats fall back to the bot's last change. */
  updatedAt: number;
}

/** Every artifact from every bot, newest change first. */
export function libraryItems(conversations: readonly Conversation[]): LibraryItem[] {
  const items: LibraryItem[] = [];
  for (const bot of conversations) {
    for (const artifact of collectArtifacts(bot.messages)) {
      const newest = latest(artifact);
      items.push({
        botId: bot.id,
        botTitle: bot.title,
        ...(bot.avatar ? { botAvatar: bot.avatar } : {}),
        id: artifact.id,
        title: newest.title,
        kind: newest.kind,
        ...(newest.language ? { language: newest.language } : {}),
        content: newest.content,
        versions: artifact.versions.length,
        updatedAt: newest.createdAt ?? bot.updatedAt,
      });
    }
  }
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

const CODE_EXTENSIONS: Record<string, string> = {
  javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', tsx: 'tsx', jsx: 'jsx', python: 'py', py: 'py', rust: 'rs', go: 'go',
  java: 'java', kotlin: 'kt', swift: 'swift', ruby: 'rb', php: 'php', c: 'c', cpp: 'cpp', 'c++': 'cpp', 'c#': 'cs', csharp: 'cs',
  bash: 'sh', sh: 'sh', shell: 'sh', sql: 'sql', json: 'json', yaml: 'yaml', yml: 'yml', toml: 'toml', css: 'css', html: 'html',
};

/** File extension for saving a version. */
export function artifactExtension(kind: ArtifactKind, language?: string): string {
  if (kind === 'html') return 'html';
  if (kind === 'markdown') return 'md';
  if (kind === 'svg') return 'svg';
  if (kind === 'mermaid') return 'mmd';
  return (language && CODE_EXTENSIONS[language]) ?? 'txt';
}

/** A safe file name from the title. */
export function artifactFileName(title: string, kind: ArtifactKind, language?: string): string {
  const base = title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'artifact';
  return `${base}.${artifactExtension(kind, language)}`;
}

export const ARTIFACTS_PROMPT = [
  'Artifacts: when the user asks for something meant to be viewed or kept on its own — a web page, a document, a diagram, an SVG image, or a complete code file — put it in an artifact with the `artifact` tool instead of writing it in the chat. Keep the chat reply to a sentence or two about what you made.',
  'Artifacts open in a sealed viewer with no network: no external scripts, stylesheets, fonts or images. Put everything inline (data: URIs are fine). HTML artifacts may use inline <script> and <style>.',
  'To change an artifact, call the tool again with the same id. Use edits for small changes and full content for rewrites. Short questions, explanations and small snippets stay in the chat.',
].join(' ');
