import { app } from 'electron';
import { decrypt, encrypt, keychainAvailable } from './secrets';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  type Appearance,
  type GeneralSettings,
  DEFAULT_NIM_MODEL,
  NIM_BASE_URL,
  RETIRED_NIM_MODELS,
  type AppSettings,
  type Conversation,
  type ConversationPatch,
  type ConversationSummary,
  type PermissionSettings,
  type PublicSettings,
  type ProviderSettings,
  type SettingsUpdate,
  type UserProfile,
} from '../shared/types';
import { cleanAvatar, cleanName } from '../shared/avatar';
import { cleanIdentity } from '../shared/identity';
import { cleanRules, type AutoReviewRule } from '../shared/autoReview';
import { previewOf } from '../shared/preview';
import { collectArtifacts } from '../shared/artifacts';
import { cleanConnection, cleanConnections, MAX_CONNECTIONS, type Connection } from '../shared/connections';
import { cleanSlot, layoutBots, slotKey } from '../shared/hub';
import { cleanSectionName, cleanSections, DEFAULT_SECTION_NAME, isSectionId, MAX_SECTIONS, type BotSection } from '../shared/sections';

interface StoredSettings {
  provider: {
    providerId: AppSettings['provider']['providerId'];
    baseUrl: string;
    model: string;
    transcriptionModel?: string;
    /** One encrypted key per provider, so switching providers keeps each key. */
    apiKeys?: Record<string, string>;
    /** Written before per-provider keys existed; it belongs to the stored providerId. */
    apiKeyEncrypted?: string;
  };
  workspace: string;
  systemPrompt: string;
  /** Absent in settings files written before permissions existed. */
  permissions?: PermissionSettings;
  /** Absent in settings files written before profiles existed. */
  profile?: UserProfile;
  /** Absent in settings files written before helper bots existed; treated as on. */
  delegation?: boolean;
  general?: Partial<GeneralSettings>;
  autoReview?: AutoReviewRule[];
  /** Absent in settings files written before connections existed. */
  connections?: unknown;
  /** Encrypted, one per connection id. */
  connectionTokens?: Record<string, string>;
}

const DEFAULT_GENERAL: GeneralSettings = { appearance: 'system', spellcheck: true, hardwareAcceleration: true, reactions: true, artifacts: true };

/** Keeps only valid values, so a hand-edited or older settings file still loads. */
export function cleanGeneral(value: Partial<GeneralSettings> | undefined): GeneralSettings {
  const general = { ...DEFAULT_GENERAL, ...(value ?? {}) };
  return {
    appearance: APPEARANCES.includes(general.appearance) ? general.appearance : DEFAULT_GENERAL.appearance,
    spellcheck: typeof general.spellcheck === 'boolean' ? general.spellcheck : DEFAULT_GENERAL.spellcheck,
    hardwareAcceleration: typeof general.hardwareAcceleration === 'boolean' ? general.hardwareAcceleration : DEFAULT_GENERAL.hardwareAcceleration,
    reactions: typeof general.reactions === 'boolean' ? general.reactions : DEFAULT_GENERAL.reactions,
    artifacts: typeof general.artifacts === 'boolean' ? general.artifacts : DEFAULT_GENERAL.artifacts,
    ...(typeof general.microphoneId === 'string' && general.microphoneId ? { microphoneId: general.microphoneId.slice(0, 300) } : {}),
  };
}

const APPEARANCES: Appearance[] = ['system', 'light', 'dark'];

const DEFAULT_PERMISSIONS: PermissionSettings = { mode: 'ask', denylist: [] };

const DEFAULT_SYSTEM_PROMPT =
  'You are a careful desktop assistant. Use the tools when they help. Explain what you are about to do before running a command or writing a file.';

export function userDataFile(name: string): string {
  return path.join(app.getPath('userData'), name);
}

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

/** Writes to the same file run one at a time, so overlapping saves cannot interleave. */
const writeQueues = new Map<string, Promise<void>>();

export function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  const body = JSON.stringify(data, null, 2);
  const previous = writeQueues.get(file) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      // A unique temp name per write keeps a failed write from clobbering another.
      const temp = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(temp, body, { encoding: 'utf8', mode: 0o600 });
      await fs.rename(temp, file);
    });
  writeQueues.set(file, next);
  return next;
}

/** Reads per-provider keys, and the single key of older settings files, which belongs to the stored provider. */
function decryptKeys(apiKeys: Record<string, string> | undefined, legacy: string | undefined, providerId: string): Record<string, string> {
  const keys = decryptMap(apiKeys);
  if (legacy && !keys[providerId]) keys[providerId] = decrypt(legacy);
  return keys;
}

/** True when a saved connection with this id points at the same server, so its token may be kept. */
function sameTarget(saved: Connection[], next: Connection): boolean {
  const previous = saved.find((item) => item.id === next.id);
  return Boolean(previous) && previous!.transport === next.transport && previous!.url === next.url && previous!.command === next.command;
}

function decryptMap(encrypted: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(encrypted ?? {}).map(([id, value]) => [id, decrypt(value)]));
}

/** Drops entries with no value, so a cleared key or token is not written at all. */
function encryptMap(plain: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(plain).filter(([, value]) => value).map(([id, value]) => [id, encrypt(value)]));
}

function withoutKey(provider: ProviderSettings): Omit<ProviderSettings, 'apiKey'> {
  const copy: ProviderSettings = { ...provider };
  delete copy.apiKey;
  return copy;
}

function defaultStored(): StoredSettings {
  return {
    provider: { providerId: 'nvidia-nim', baseUrl: NIM_BASE_URL, model: DEFAULT_NIM_MODEL },
    workspace: process.env.HOME ?? process.cwd(),
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    permissions: DEFAULT_PERMISSIONS,
  };
}

/** Settings live in userData. API keys are encrypted with the OS keychain when it is available. */
export class SettingsStore {
  private readonly file = userDataFile('settings.json');
  private cache: AppSettings | null = null;
  /** Decrypted keys by provider id. Kept in memory only. */
  private keys: Record<string, string> = {};
  /** Decrypted connection tokens by connection id. Kept in memory only. */
  private connectionTokens: Record<string, string> = {};

  async load(): Promise<AppSettings> {
    if (this.cache) return this.cache;
    const stored = await readJson<StoredSettings>(this.file, defaultStored());
    const { apiKeys, apiKeyEncrypted, ...provider } = stored.provider;
    this.keys = decryptKeys(apiKeys, apiKeyEncrypted, provider.providerId);
    this.connectionTokens = decryptMap(stored.connectionTokens);
    this.cache = {
      ...stored,
      connections: cleanConnections(stored.connections),
      permissions: { ...DEFAULT_PERMISSIONS, ...stored.permissions },
      delegation: stored.delegation ?? true,
      general: cleanGeneral(stored.general),
      autoReview: cleanRules(stored.autoReview),
      profile: { name: cleanName(stored.profile?.name), avatar: cleanAvatar(stored.profile?.avatar) },
      provider: {
        ...provider,
        model: provider.providerId === 'nvidia-nim' && RETIRED_NIM_MODELS.includes(provider.model) ? DEFAULT_NIM_MODEL : provider.model,
        apiKey: this.keys[provider.providerId],
      },
    };
    return this.cache;
  }

  async update(update: SettingsUpdate): Promise<PublicSettings> {
    const current = await this.load();
    // A null or blank key clears the stored key; a missing key keeps it.
    const { apiKey: keyUpdate, ...providerUpdate } = update.provider ?? {};
    const providerId = providerUpdate.providerId ?? current.provider.providerId;
    const next: AppSettings = {
      ...current,
      workspace: update.workspace ?? current.workspace,
      systemPrompt: update.systemPrompt ?? current.systemPrompt,
      delegation: typeof update.delegation === 'boolean' ? update.delegation : current.delegation,
      general: update.general ? cleanGeneral({ ...current.general, ...update.general }) : current.general,
      autoReview: update.autoReview ? cleanRules(update.autoReview) : current.autoReview,
      permissions: { ...current.permissions, ...(update.permissions ?? {}) },
      profile: applyProfile(current.profile, update.profile),
      provider: { ...current.provider, ...providerUpdate },
    };
    // The key belongs to the provider it was typed for. A blank or null key clears that provider's key.
    if (keyUpdate !== undefined) this.keys = { ...this.keys, [providerId]: keyUpdate || '' };
    next.provider.apiKey = this.keys[providerId] || undefined;
    this.cache = next;
    await this.write(next);
    return this.toPublic(next);
  }

  /**
   * Replaces the connection list. A token that is missing keeps the stored one for that connection.
   * A blank or null token clears it. Tokens of removed connections are dropped.
   */
  async saveConnections(input: unknown): Promise<{ settings: PublicSettings; connections: Connection[] }> {
    const current = await this.load();
    const items = Array.isArray(input) ? input.slice(0, MAX_CONNECTIONS) : [];
    const connections: Connection[] = [];
    const tokens: Record<string, string> = {};
    for (const item of items) {
      const connection = cleanConnection(item);
      if (!connection || connections.some((other) => other.id === connection.id)) continue;
      connections.push(connection);
      const token = (item as { token?: unknown }).token;
      if (typeof token === 'string' && token.trim()) tokens[connection.id] = token.trim().slice(0, 4000);
      else if (token === undefined && this.connectionTokens[connection.id] && sameTarget(current.connections, connection)) {
        tokens[connection.id] = this.connectionTokens[connection.id];
      }
    }
    this.connectionTokens = tokens;
    const next: AppSettings = { ...current, connections };
    this.cache = next;
    await this.write(next);
    return { settings: this.toPublic(next), connections };
  }

  /** What the connection manager needs: the saved list and the decrypted tokens. */
  async runtimeConnections(): Promise<{ connections: Connection[]; tokens: Record<string, string> }> {
    const settings = await this.load();
    return { connections: settings.connections, tokens: { ...this.connectionTokens } };
  }

  /** Writes the whole file. Keys and connection tokens are encrypted; nothing secret goes to disk in plain text. */
  private async write(next: AppSettings): Promise<void> {
    const apiKeys = encryptMap(this.keys);
    const connectionTokens = encryptMap(this.connectionTokens);
    await writeJsonAtomic(this.file, {
      ...next,
      provider: { ...withoutKey(next.provider), ...(Object.keys(apiKeys).length ? { apiKeys } : {}) },
      ...(Object.keys(connectionTokens).length ? { connectionTokens } : {}),
    } satisfies StoredSettings);
  }

  toPublic(settings: AppSettings): PublicSettings {
    const { apiKey, ...provider } = settings.provider;
    return {
      workspace: settings.workspace,
      systemPrompt: settings.systemPrompt,
      delegation: settings.delegation,
      general: settings.general,
      autoReview: settings.autoReview,
      permissions: settings.permissions,
      profile: settings.profile,
      provider: { ...provider, hasApiKey: Boolean(apiKey) },
      connections: settings.connections.map((connection) => ({ ...connection, hasToken: Boolean(this.connectionTokens[connection.id]) })),
      keychainAvailable: keychainAvailable(),
    };
  }
}

function applyProfile(current: UserProfile, update: SettingsUpdate['profile']): UserProfile {
  if (!update) return current;
  return {
    name: update.name === undefined ? current.name : cleanName(update.name),
    avatar: update.avatar === undefined ? current.avatar : update.avatar === null ? undefined : cleanAvatar(update.avatar),
  };
}

/** The automatic title: the start of the first user message. */
export function autoTitle(conversation: Conversation): string {
  const firstUser = conversation.messages.find((message) => message.role === 'user');
  return firstUser ? firstUser.content.slice(0, 60).replace(/\s+/g, ' ').trim() || 'New bot' : 'New bot';
}

function summaryOf({ id, title, updatedAt, messages, avatar, titleLocked, identity, pinned, sectionId, hubSlot }: Conversation): ConversationSummary {
  const artifacts = collectArtifacts(messages).length;
  return {
    id,
    title,
    updatedAt,
    preview: previewOf(messages),
    ...(avatar ? { avatar } : {}),
    ...(titleLocked ? { titleLocked } : {}),
    ...(identity ? { identity } : {}),
    ...(pinned ? { pinned } : {}),
    ...(sectionId ? { sectionId } : {}),
    ...(hubSlot ? { hubSlot } : {}),
    ...(artifacts ? { artifacts } : {}),
  };
}

/** Conversations are kept in one JSON file. Fine for a personal desktop app; swap for SQLite if they grow large. */
export class ConversationStore {
  private readonly file = userDataFile('conversations.json');
  private conversations: Conversation[] | null = null;

  private async all(): Promise<Conversation[]> {
    if (!this.conversations) {
      const stored = await readJson<Conversation[]>(this.file, []);
      // Bots saved before the "New bot" name still carry "New chat". Give them the current default.
      for (const bot of stored) {
        if (!bot.titleLocked && bot.title === 'New chat') bot.title = autoTitle(bot);
      }
      this.conversations = stored;
    }
    return this.conversations;
  }

  private async persist(): Promise<void> {
    await writeJsonAtomic(this.file, await this.all());
  }

  /** Every saved chat, with messages. Used for the usage pane only. */
  async everything(): Promise<Conversation[]> {
    return this.all();
  }

  async list(): Promise<ConversationSummary[]> {
    await this.assignHubSlots();
    return (await this.all())
      .map(summaryOf)
      .sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.updatedAt - a.updatedAt);
  }

  async get(id: string): Promise<Conversation | null> {
    return (await this.all()).find((conversation) => conversation.id === id) ?? null;
  }

  /** Gives every bot a place in the hub. Bots that already have one keep it. */
  private async assignHubSlots(): Promise<void> {
    const list = await this.all();
    const { assigned } = layoutBots(list.map((bot) => ({ id: bot.id, hubSlot: bot.hubSlot })));
    if (assigned.length === 0) return;
    for (const { id, slot } of assigned) {
      const bot = list.find((item) => item.id === id);
      if (bot) bot.hubSlot = slot;
    }
    await this.persist();
  }

  async create(): Promise<Conversation> {
    const now = Date.now();
    const conversation: Conversation = { id: crypto.randomUUID(), title: 'New bot', createdAt: now, updatedAt: now, messages: [] };
    (await this.all()).unshift(conversation);
    await this.persist();
    return conversation;
  }

  async remove(id: string): Promise<void> {
    this.conversations = (await this.all()).filter((conversation) => conversation.id !== id);
    await this.persist();
  }

  /** Takes every bot out of a deleted section. The bots themselves stay. */
  async clearSection(sectionId: string): Promise<void> {
    let changed = false;
    for (const conversation of await this.all()) {
      if (conversation.sectionId !== sectionId) continue;
      delete conversation.sectionId;
      changed = true;
    }
    if (changed) await this.persist();
  }

  /** Renames a chat or changes its avatar or identity. Returns null if the chat is gone. */
  async update(id: string, patch: ConversationPatch): Promise<ConversationSummary | null> {
    const list = await this.all();
    const index = list.findIndex((item) => item.id === id);
    if (index === -1) return null;
    const next: Conversation = { ...list[index] };
    if (patch.title !== undefined) {
      const name = cleanName(patch.title);
      next.titleLocked = Boolean(name) || undefined;
      next.title = name || autoTitle(next);
    }
    if (patch.avatar !== undefined) next.avatar = patch.avatar === null ? undefined : cleanAvatar(patch.avatar);
    if (patch.identity !== undefined) next.identity = patch.identity === null ? undefined : cleanIdentity(patch.identity);
    if (patch.pinned !== undefined) next.pinned = patch.pinned || undefined;
    if (patch.sectionId !== undefined) next.sectionId = isSectionId(patch.sectionId) ? patch.sectionId : undefined;
    if (patch.hubSlot !== undefined) {
      // A slot already held by another bot is refused: the bot keeps its place and the hub redraws.
      const slot = patch.hubSlot === null ? undefined : cleanSlot(patch.hubSlot);
      const taken = slot && list.some((other) => other.id !== id && other.hubSlot && slotKey(other.hubSlot) === slotKey(slot));
      if (!taken) next.hubSlot = slot;
    }
    list[index] = next;
    await this.persist();
    return summaryOf(next);
  }

  /**
   * Saves a conversation after a turn. The title comes from the first user message
   * unless the user named the chat. The name and avatar are read from the stored copy,
   * because they may have changed in the panel while the turn was running.
   */
  async save(conversation: Conversation): Promise<void> {
    const list = await this.all();
    const index = list.findIndex((item) => item.id === conversation.id);
    // Deleted while the turn ran: do not bring it back.
    if (index === -1) return;
    const stored = list[index];
    const updated: Conversation = {
      ...conversation,
      titleLocked: stored.titleLocked,
      avatar: stored.avatar,
      identity: stored.identity,
      pinned: stored.pinned,
      sectionId: stored.sectionId,
      hubSlot: stored.hubSlot,
      title: stored.titleLocked ? stored.title : autoTitle(conversation),
      updatedAt: Date.now(),
    };
    list[index] = updated;
    await this.persist();
  }
}


/** Sidebar sections, kept in their own file. Which bot is in which section is stored on the bot. */
export class SectionStore {
  private readonly file = userDataFile('sections.json');
  private sections: BotSection[] | null = null;

  private async all(): Promise<BotSection[]> {
    if (!this.sections) this.sections = cleanSections(await readJson<unknown>(this.file, []));
    return this.sections;
  }

  private async persist(): Promise<void> {
    await writeJsonAtomic(this.file, await this.all());
  }

  async list(): Promise<BotSection[]> {
    return (await this.all()).map((section) => ({ ...section }));
  }

  async has(id: string): Promise<boolean> {
    return (await this.all()).some((section) => section.id === id);
  }

  async create(name: unknown): Promise<BotSection> {
    const list = await this.all();
    if (list.length >= MAX_SECTIONS) throw new Error(`You can have up to ${MAX_SECTIONS} sections.`);
    const section: BotSection = { id: crypto.randomUUID(), name: cleanSectionName(name) || DEFAULT_SECTION_NAME };
    list.push(section);
    await this.persist();
    return { ...section };
  }

  /** A blank name keeps the current one. Returns null if the section is gone. */
  async rename(id: string, name: unknown): Promise<BotSection | null> {
    const section = (await this.all()).find((item) => item.id === id);
    if (!section) return null;
    section.name = cleanSectionName(name) || section.name;
    await this.persist();
    return { ...section };
  }

  async remove(id: string): Promise<void> {
    this.sections = (await this.all()).filter((section) => section.id !== id);
    await this.persist();
  }
}
