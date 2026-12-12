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
import type { ConnectionResult, ProviderPreset } from '../main/providers/registry';

/** The surface the preload script exposes as `window.agent`. */
export interface AgentApi {
  listConversations(): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<Conversation | null>;
  createConversation(): Promise<Conversation>;
  deleteConversation(id: string): Promise<void>;
  updateConversation(id: string, patch: ConversationPatch): Promise<ConversationSummary | null>;
  sendMessage(conversationId: string, text: string): Promise<void>;
  stopGeneration(conversationId: string): Promise<void>;
  getSettings(): Promise<PublicSettings>;
  updateSettings(update: SettingsUpdate): Promise<PublicSettings>;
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
  getAppInfo(): Promise<{ platform: string; userName: string }>;
}
