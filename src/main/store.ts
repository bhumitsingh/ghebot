import { app } from 'electron';
import { decrypt, encrypt } from './secrets';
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
  type SettingsUpdate,
  type UserProfile,
} from '../shared/types';
import { cleanAvatar, cleanName } from '../shared/avatar';
import { cleanIdentity } from '../shared/identity';
import { cleanRules, type AutoReviewRule } from '../shared/autoReview';
import { previewOf } from '../shared/preview';

interface StoredSettings {
  provider: { providerId: AppSettings['provider']['providerId']; baseUrl: string; model: string; transcriptionModel?: string; apiKeyEncrypted?: string };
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
}

const DEFAULT_GENERAL: GeneralSettings = { appearance: 'system', spellcheck: true, hardwareAcceleration: true };

/** Keeps only valid values, so a hand-edited or older settings file still loads. */
export function cleanGeneral(value: Partial<GeneralSettings> | undefined): GeneralSettings {
  const general = { ...DEFAULT_GENERAL, ...(value ?? {}) };
  return {
    appearance: APPEARANCES.includes(general.appearance) ? general.appearance : DEFAULT_GENERAL.appearance,
    spellcheck: typeof general.spellcheck === 'boolean' ? general.spellcheck : DEFAULT_GENERAL.spellcheck,
    hardwareAcceleration: typeof general.hardwareAcceleration === 'boolean' ? general.hardwareAcceleration : DEFAULT_GENERAL.hardwareAcceleration,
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

  async load(): Promise<AppSettings> {
    if (this.cache) return this.cache;
    const stored = await readJson<StoredSettings>(this.file, defaultStored());
    const { apiKeyEncrypted, ...provider } = stored.provider;
    this.cache = {
      ...stored,
      permissions: { ...DEFAULT_PERMISSIONS, ...stored.permissions },
      delegation: stored.delegation ?? true,
      general: cleanGeneral(stored.general),
      autoReview: cleanRules(stored.autoReview),
      profile: { name: cleanName(stored.profile?.name), avatar: cleanAvatar(stored.profile?.avatar) },
      provider: {
        ...provider,
        model: provider.providerId === 'nvidia-nim' && RETIRED_NIM_MODELS.includes(provider.model) ? DEFAULT_NIM_MODEL : provider.model,
        apiKey: apiKeyEncrypted ? decrypt(apiKeyEncrypted) : undefined,
      },
    };
    return this.cache;
  }

  async update(update: SettingsUpdate): Promise<PublicSettings> {
    const current = await this.load();
    // A null or blank key clears the stored key; a missing key keeps it.
    const { apiKey: keyUpdate, ...providerUpdate } = update.provider ?? {};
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
    if (keyUpdate !== undefined) {
      next.provider.apiKey = keyUpdate || undefined;
    }
    this.cache = next;
    const { apiKey, ...provider } = next.provider;
    await writeJsonAtomic(this.file, {
      ...next,
      provider: { ...provider, ...(apiKey ? { apiKeyEncrypted: encrypt(apiKey) } : {}) },
    } satisfies StoredSettings);
    return this.toPublic(next);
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
  return firstUser ? firstUser.content.slice(0, 60).replace(/\s+/g, ' ').trim() || 'New chat' : 'New chat';
}

function summaryOf({ id, title, updatedAt, messages, avatar, titleLocked, identity }: Conversation): ConversationSummary {
  return {
    id,
    title,
    updatedAt,
    preview: previewOf(messages),
    ...(avatar ? { avatar } : {}),
    ...(titleLocked ? { titleLocked } : {}),
    ...(identity ? { identity } : {}),
  };
}

/** Conversations are kept in one JSON file. Fine for a personal desktop app; swap for SQLite if they grow large. */
export class ConversationStore {
  private readonly file = userDataFile('conversations.json');
  private conversations: Conversation[] | null = null;

  private async all(): Promise<Conversation[]> {
    if (!this.conversations) this.conversations = await readJson<Conversation[]>(this.file, []);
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
    return (await this.all())
      .map(summaryOf)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async get(id: string): Promise<Conversation | null> {
    return (await this.all()).find((conversation) => conversation.id === id) ?? null;
  }

  async create(): Promise<Conversation> {
    const now = Date.now();
    const conversation: Conversation = { id: crypto.randomUUID(), title: 'New chat', createdAt: now, updatedAt: now, messages: [] };
    (await this.all()).unshift(conversation);
    await this.persist();
    return conversation;
  }

  async remove(id: string): Promise<void> {
    this.conversations = (await this.all()).filter((conversation) => conversation.id !== id);
    await this.persist();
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
      title: stored.titleLocked ? stored.title : autoTitle(conversation),
      updatedAt: Date.now(),
    };
    list[index] = updated;
    await this.persist();
  }
}

