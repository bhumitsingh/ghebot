import type { DelegationRecord } from '../../shared/bots';
import type { ConversationPatch } from '../../shared/types';
import type { ToolSpec } from '../providers/types';

export interface ApprovalPrompt {
  tool: string;
  summary: string;
  detail: string;
  /** The helper bot asking, when it is not the lead agent. */
  agent?: string;
  /** The bot whose chat asked. Lets the hub show that bot as waiting. */
  conversationId?: string;
}

/** Runs one shell command and resolves with its combined output and exit status. */
export type ExecFn = (command: string, cwd: string, signal: AbortSignal) => Promise<string>;

export interface ToolContext {
  workspace: string;
  signal: AbortSignal;
  /** Where shell commands actually run. In the app this is the exec worker process. */
  exec: ExecFn;
  /** The id of the call being run, for tools that report progress against it. */
  callId?: string;
}

export interface AgentTool {
  spec: ToolSpec;
  /** Tools that change state or run code go through the permission policy. */
  readonly requiresApproval: boolean;
  /** Human-readable description of what a call will do, shown in the approval dialog. */
  describe(args: Record<string, unknown>, ctx: ToolContext): ApprovalPrompt;
  /** Returns text the model will read, optionally with a patch that undoes a change to the chat. Throw to report a failure. */
  run(args: Record<string, unknown>, ctx: ToolContext): Promise<string | ToolOutput>;
}

export interface ToolOutput {
  content: string;
  /** Report a failure the model should read, while still returning the data below. */
  isError?: boolean;
  /** Applied by the chat's Undo button. */
  undo?: ConversationPatch;
  /** A finished sub-agent run, kept for the delegation card. */
  delegation?: DelegationRecord;
}
