import type {
  AgentEvent,
  ApprovalDecision,
  ApprovalRequest,
  Conversation,
  ConversationPatch,
  ConversationSummary,
  PublicSettings,
  SettingsUpdate,
  UsageSummary,
  VaultEntry,
  WindowAction,
} from './types';
import type { ProviderPreset } from '../shared/providers';
import type { ConnectionResult } from '../main/providers/registry';
import type { ConnectionState } from './connections';
import type { BotSection } from './sections';
import type { AuthResult, AuthState } from './auth';

/** One artifact version, as the panel asks main to show or save it. */
export interface ArtifactViewRequest {
  kind: import('./artifacts').ArtifactKind;
  title: string;
  content: string;
  language?: string;
  theme: 'light' | 'dark';
}

/** One connection as the settings pane edits it. A token is set only when the user types one. */
export type ConnectionInput = import('./connections').Connection & { token?: string | null };

/** The surface the preload script exposes as `window.agent`. */
export interface AgentApi {
  listConversations(): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<Conversation | null>;
  createConversation(): Promise<Conversation>;
  deleteConversation(id: string): Promise<void>;
  listSections(): Promise<BotSection[]>;
  createSection(name: string): Promise<BotSection>;
  /** A blank name keeps the current one. */
  renameSection(id: string, name: string): Promise<BotSection | null>;
  /** Bots in the section move out of it; they are not deleted. */
  deleteSection(id: string): Promise<void>;
  updateConversation(id: string, patch: ConversationPatch): Promise<ConversationSummary | null>;
  sendMessage(conversationId: string, text: string): Promise<void>;
  stopGeneration(conversationId: string): Promise<void>;
  getSettings(): Promise<PublicSettings>;
  getAuthState(): Promise<AuthState>;
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(email: string, password: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  updateSettings(update: SettingsUpdate): Promise<PublicSettings>;
  /** Replaces the connection list. Tokens travel only in this call; the reply carries each server's state. */
  saveConnections(connections: ConnectionInput[]): Promise<{ settings: PublicSettings; states: ConnectionState[] }>;
  getConnectionStates(): Promise<ConnectionState[]>;
  getProviderPresets(): Promise<ProviderPreset[]>;
  listVault(): Promise<VaultEntry[]>;
  saveVaultEntry(input: { id?: string; name: string; value: string }): Promise<VaultEntry>;
  deleteVaultEntry(id: string): Promise<void>;
  getUsage(): Promise<UsageSummary>;
  restartApp(): Promise<void>;
  /** Checks a key against a provider without saving it. */
  testConnection(candidate: { providerId: string; baseUrl?: string; apiKey?: string }): Promise<ConnectionResult>;
  pickWorkspace(): Promise<string | null>;
  transcribe(audio: ArrayBuffer, mimeType: string): Promise<string>;
  respondToApproval(id: string, decision: ApprovalDecision): Promise<void>;
  onEvent(listener: (event: AgentEvent) => void): () => void;
  onApprovalRequest(listener: (request: ApprovalRequest) => void): () => void;
  onVoiceToggle(listener: () => void): () => void;
  windowControl(action: WindowAction): Promise<void>;
  /** Every artifact from every bot, for the library. */
  listLibrary(): Promise<import('./artifacts').LibraryItem[]>;
  /** Renders an artifact version and returns the address of its sealed page. */
  viewArtifact(input: ArtifactViewRequest): Promise<string>;
  openArtifactWindow(input: ArtifactViewRequest): Promise<void>;
  /** Returns where it was saved, or null if the user cancelled. */
  saveArtifact(input: ArtifactViewRequest): Promise<string | null>;
  getAppInfo(): Promise<{ platform: string; userName: string }>;
}
