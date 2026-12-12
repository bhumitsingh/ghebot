import type { HelperBotId } from '../../shared/bots';

/** Static configuration for one kind of sub-agent (spec 6.5, with Phase 2 seams from 7.5). */
export interface BotDefinition {
  id: HelperBotId;
  name: string;
  /** One line, shown to the lead so it can pick the right bot. */
  role: string;
  systemPrompt: string;
  /** Tool names this bot may use. Intersected with the lead's tools; `delegate` is always removed. */
  tools: string[];
  maxSteps: number;
  /** Only commands that pass the read-only check, and those run without asking. */
  readOnlyCommands?: boolean;
  /** Phase 2 seams. Version 1 ignores them: same model as the chat, the lead as parent, the shared runner. */
  model?: string;
  reportsTo?: string;
  runner?: 'shared' | 'sandbox' | 'vm';
}
