/** Built-in helper bots the lead agent can delegate to. Shared so the renderer can draw them. */
import type { AvatarStyle } from './avatar';
import type { ChatMessage } from './types';

export const HELPER_BOT_IDS = ['researcher', 'coder', 'reviewer'] as const;
export type HelperBotId = (typeof HELPER_BOT_IDS)[number];

/** What the chat shows for each helper. Fixed per id, so a bot always looks the same. */
export const HELPER_BOTS: Record<HelperBotId, { name: string; role: string; avatar: AvatarStyle }> = {
  researcher: { name: 'Researcher', role: 'Reads and gathers information without changing anything', avatar: { bot: 'cyclops', color: '#3b82f6' } },
  coder: { name: 'Coder', role: 'Makes a scoped change and checks it', avatar: { bot: 'boxy', color: '#22c55e' } },
  reviewer: { name: 'Reviewer', role: 'Checks work for bugs and gaps', avatar: { bot: 'visor', color: '#8b5cf6' } },
};

export const isHelperBotId = (value: unknown): value is HelperBotId => typeof value === 'string' && (HELPER_BOT_IDS as readonly string[]).includes(value);

export type DelegationStatus = 'running' | 'done' | 'failed' | 'stopped';

/** A finished delegation, stored on the delegate tool's result message so the card survives a restart. */
export interface DelegationRecord {
  bot: HelperBotId;
  task: string;
  status: Exclude<DelegationStatus, 'running'>;
  /** The sub-agent's own history. Never sent to the lead's model. */
  messages: ChatMessage[];
  /** The full final answer, before the cap applied to what the lead reads. */
  answer: string;
}
