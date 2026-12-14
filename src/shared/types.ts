/** Shared between main, preload and renderer. Keep this file free of Node or DOM APIs. */
import type { AvatarStyle } from './avatar';
import type { DelegationRecord, DelegationStatus, HelperBotId } from './bots';
import type { ChatIdentity } from './identity';
import type { AutoReviewRule } from './autoReview';
import type { Connection, PublicConnection } from './connections';
import type { HubSlot } from './hub';
import type { ProviderId } from './providers';

export type { AutoReviewRule, AutoReviewAction, AutoReviewTool } from './autoReview';

export type { AvatarStyle } from './avatar';
export type { ChatIdentity } from './identity';

export type Role = 'user' | 'assistant' | 'tool';

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  /** Present on assistant messages that requested tools. */
  toolCalls?: ToolCall[];
  /** Present on tool messages: which call this result answers. */
  toolCallId?: string;
  /** Present on tool messages when the tool failed. */
  isError?: boolean;
  /** Present on tool messages that changed the chat: the patch that puts it back. */
  undo?: ConversationPatch;
  /** Present on delegate results: the helper's run, for the card. Never sent to the model. */
  delegation?: DelegationRecord;
  /** Present on assistant messages when the provider reported token counts for the reply. */
  usage?: TokenUsage;
  /** On user messages: the bot's emoji reaction. At most one. */
  reaction?: string;
  /** When a tool result arrived. Absent on messages saved before this was recorded. */
  createdAt?: number;
}

export interface TokenUsage {
  input: number;
  output: number;
}

/** What the sidebar shows for each chat. */
export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: number;
  /** Last user or assistant text, flattened to one line. */
  preview: string;
  avatar?: AvatarStyle;
  /** Only set when the user named the chat. */
  titleLocked?: boolean;
  identity?: ChatIdentity;
  /** Pinned bots sort to the top of the sidebar. */
  pinned?: boolean;
  /** The sidebar section the bot is filed under. Absent means no section. */
  sectionId?: string;
  hubSlot?: HubSlot;
  /** How many artifacts the bot has made. Absent when none. */
  artifacts?: number;
}

/** Changes from the customise panel or update_identity. A blank title goes back to the automatic one; null resets. */
export interface ConversationPatch {
  title?: string;
  avatar?: AvatarStyle | null;
  identity?: ChatIdentity | null;
  pinned?: boolean;
  /** null takes the bot out of its section. */
  sectionId?: string | null;
  /** null sends the bot back to the next free place in the hub. */
  hubSlot?: HubSlot | null;
}

export type WindowAction = 'minimize' | 'maximize' | 'close';

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /** True once the user names the chat, so the automatic title stops replacing it. */
  titleLocked?: boolean;
  avatar?: AvatarStyle;
  identity?: ChatIdentity;
  pinned?: boolean;
  sectionId?: string;
  hubSlot?: HubSlot;
}

export type { ProviderId } from './providers';

export interface ProviderSettings {
  providerId: ProviderId;
  baseUrl: string;
  model: string;
  /** Never sent to the renderer in plain text; see `hasApiKey`. */
  apiKey?: string;
  /** Transcription model for voice input, if the provider supports it. */
  transcriptionModel?: string;
}

/**
 * read-only: the agent may read and fetch, but never write files or run commands.
 * ask: every write and command needs approval (default).
 * auto-edit: file writes inside the workspace run without asking; commands still ask.
 */
export type PermissionMode = 'read-only' | 'ask' | 'auto-edit';

export interface PermissionSettings {
  mode: PermissionMode;
  /** Extra programs or phrases that are always refused, on top of the built-in denylist. */
  denylist: string[];
}

/** How the user appears in the app. A blank name means the computer's user name. */
export interface UserProfile {
  name: string;
  avatar?: AvatarStyle;
}

export type Appearance = 'system' | 'light' | 'dark';

/** Grok Bot's General pane, plus Auto-review rules. */
export interface GeneralSettings {
  appearance: Appearance;
  spellcheck: boolean;
  /** Device id from the browser's audio input list. Undefined means the system default. */
  microphoneId?: string;
  /** Off skips the GPU. Changing it needs a restart. */
  hardwareAcceleration: boolean;
  /** Bots may react to your messages with one emoji, only when it fits. */
  reactions: boolean;
  /** Bots may put pages, documents, diagrams and code in artifacts shown in a side panel. */
  artifacts: boolean;
}

export interface AppSettings {
  provider: ProviderSettings;
  /** MCP servers whose tools the agent can call. Their tokens are kept apart from this list. */
  connections: Connection[];
  general: GeneralSettings;
  autoReview: AutoReviewRule[];
  workspace: string;
  systemPrompt: string;
  permissions: PermissionSettings;
  profile: UserProfile;
  /** Let the agent hand subtasks to helper bots. */
  delegation: boolean;
}

/** A saved secret. Its value is never sent to the renderer after it is saved. */
export interface VaultEntry {
  id: string;
  name: string;
  updatedAt: number;
}

/** Token counts for the usage pane. `reported` is false for chats whose provider sent no counts. */
export interface UsageTotals extends TokenUsage {
  reported: boolean;
}

export interface UsageSummary {
  total: UsageTotals;
  chats: Array<UsageTotals & { id: string; title: string }>;
  /** Helper bots, by id. Counts only the helpers' own model calls. */
  bots: Record<string, UsageTotals>;
}

/** What the renderer sees of settings: the key is replaced by a flag. */
export interface PublicSettings extends Omit<AppSettings, 'provider' | 'connections'> {
  provider: Omit<ProviderSettings, 'apiKey'> & { hasApiKey: boolean };
  connections: PublicConnection[];
  /** False when the OS keyring is unavailable and secrets are only base64-encoded on disk. */
  keychainAvailable: boolean;
}

export interface SettingsUpdate {
  general?: Partial<GeneralSettings>;
  autoReview?: AutoReviewRule[];
  provider?: Partial<Omit<ProviderSettings, 'apiKey'>> & { apiKey?: string | null };
  workspace?: string;
  systemPrompt?: string;
  permissions?: Partial<PermissionSettings>;
  delegation?: boolean;
  /** A null avatar resets it. */
  profile?: { name?: string; avatar?: AvatarStyle | null };
}

export interface ApprovalRequest {
  id: string;
  tool: string;
  summary: string;
  detail: string;
  /** What "Allow for this chat" would cover, e.g. "all file writes" or "the npm command". */
  scopeLabel: string;
  /** The helper bot asking, when it is not the lead agent. */
  agent?: string;
  /** The bot whose chat asked, so the hub can show it as waiting. */
  conversationId?: string;
}

/** once: run this call. session: run it and stop asking for the same scope in this chat. */
export type ApprovalDecision = 'deny' | 'once' | 'session';

/** Events streamed from the agent to the renderer during a turn. */
export type AgentEvent =
  | { type: 'text'; conversationId: string; delta: string }
  | { type: 'message'; conversationId: string; message: ChatMessage }
  | { type: 'error'; conversationId: string; error: string }
  /** A helper bot started, made progress on, or finished a delegated task (keyed by the delegate call). */
  | { type: 'delegation-start'; conversationId: string; callId: string; bot: HelperBotId; task: string }
  | { type: 'delegation-event'; conversationId: string; callId: string; event: { type: 'text'; delta: string } | { type: 'message'; message: ChatMessage } }
  | { type: 'delegation-end'; conversationId: string; callId: string; status: Exclude<DelegationStatus, 'running'>; answer: string }
  /** The chat's name, avatar or identity changed during a turn. */
  | { type: 'conversation'; conversationId: string; summary: ConversationSummary }
  /** The bot reacted to a user message with an emoji. */
  | { type: 'reaction'; conversationId: string; messageId: string; emoji: string }
  | { type: 'done'; conversationId: string };

export const NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NIM_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
/** Earlier defaults NVIDIA has since retired. Saved settings still naming one move to the current default. */
export const RETIRED_NIM_MODELS: readonly string[] = ['meta/llama-3.3-70b-instruct'];
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5';
