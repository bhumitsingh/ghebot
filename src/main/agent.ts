import type { DelegationRecord } from '../shared/bots';
import type { AgentEvent, AppSettings, ApprovalDecision, ChatMessage, Conversation, ConversationPatch, TokenUsage, ToolCall } from '../shared/types';
import type { ModelProvider, ToolSpec } from './providers/types';
import { decide, type PolicyOptions } from './tools/policy';
import type { AgentTool, ApprovalPrompt, ExecFn, ToolContext } from './tools/types';
import { isExternalTool } from '../shared/connections';

/** Upper bound on model round-trips per user message, so a confused model cannot loop forever. */
export const MAX_STEPS = 12;

export interface TurnDeps {
  provider: ModelProvider;
  settings: AppSettings;
  tools: AgentTool[];
  /** Standing "Allow for this chat" grants. Mutated when the user picks that option. */
  grants: Set<string>;
  exec: ExecFn;
  requestApproval(prompt: ApprovalPrompt & { scopeLabel: string }): Promise<ApprovalDecision>;
  emit(event: AgentEvent): void;
  /** Set for sub-agents: who is asking, and whether it may only run read-only commands. */
  policy?: PolicyOptions;
}

export function toolSpecs(tools: AgentTool[]): ToolSpec[] {
  return tools.map((tool) => tool.spec);
}

const newId = (): string => crypto.randomUUID();

/** Tools whose results carry text from outside the conversation, which may try to steer the agent. */
export const UNTRUSTED_RESULT_TOOLS = new Set(['read_file', 'run_command', 'web_fetch']);

/** True once the history holds a result from a tool that returns outside text. */
export function hasUntrustedContent(messages: ChatMessage[]): boolean {
  const untrustedCalls = new Set(
    messages
      .flatMap((message) => message.toolCalls ?? [])
      .filter((call) => UNTRUSTED_RESULT_TOOLS.has(call.name) || isExternalTool(call.name))
      .map((call) => call.id),
  );
  return messages.some((message) => message.role === 'tool' && message.toolCallId !== undefined && untrustedCalls.has(message.toolCallId));
}

/** One agent's view of a conversation: what it is told, what it remembers, and what it may use. */
export interface LoopOptions {
  system: string;
  /** The agent's own history. Mutated in place as the loop runs. */
  messages: ChatMessage[];
  tools: AgentTool[];
  maxSteps: number;
  onText(delta: string): void;
  onMessage(message: ChatMessage): void;
}

/**
 * How a loop ended. `text` is the last assistant text produced, so a caller can
 * pass on a partial answer when the loop was stopped or ran out of steps.
 */
export type LoopResult =
  | { status: 'done'; text: string }
  | { status: 'stopped'; text: string }
  | { status: 'step-limit'; text: string };

/**
 * The agent loop shared by the lead and (later) sub-agents: streams model output,
 * executes requested tools under the permission policy, and feeds results back
 * until the model answers without tools, the signal aborts, or steps run out.
 */
export async function runLoop(options: LoopOptions, deps: TurnDeps, signal: AbortSignal): Promise<LoopResult> {
  const { messages, tools, onText, onMessage } = options;
  let lastText = '';

  for (let step = 0; step < options.maxSteps; step += 1) {
    if (signal.aborted) return { status: 'stopped', text: lastText };

    let text = '';
    let usage: TokenUsage | undefined;
    const toolCalls: ToolCall[] = [];
    for await (const event of deps.provider.stream({
      model: deps.settings.provider.model,
      system: options.system,
      messages,
      tools: toolSpecs(tools),
      signal,
    })) {
      if (event.type === 'text') {
        text += event.delta;
        onText(event.delta);
      } else if (event.type === 'tool_call') {
        toolCalls.push(event.call);
      } else if (event.type === 'usage') {
        usage = { input: event.input, output: event.output };
      }
    }

    const assistant: ChatMessage = {
      id: newId(),
      role: 'assistant',
      content: text,
      ...(toolCalls.length ? { toolCalls } : {}),
      ...(usage ? { usage } : {}),
    };
    messages.push(assistant);
    onMessage(assistant);
    if (text) lastText = text;

    if (toolCalls.length === 0) return { status: 'done', text };

    for (const call of toolCalls) {
      if (signal.aborted) return { status: 'stopped', text: lastText };
      const stepDeps: TurnDeps = { ...deps, tools, policy: { ...deps.policy, untrustedContentSeen: hasUntrustedContent(messages) } };
      const result = await executeToolCall(call, stepDeps, signal);
      const message: ChatMessage = {
        id: newId(),
        role: 'tool',
        content: result.content,
        toolCallId: call.id,
        isError: result.isError,
        createdAt: Date.now(),
        ...(result.undo ? { undo: result.undo } : {}),
        ...(result.delegation ? { delegation: result.delegation } : {}),
      };
      messages.push(message);
      onMessage(message);
    }
  }

  return { status: 'step-limit', text: lastText };
}

/**
 * Runs one user turn for the lead agent. Mutates `conversation.messages` in place
 * and returns when the turn ends.
 */
export async function runTurn(conversation: Conversation, deps: TurnDeps, signal: AbortSignal): Promise<void> {
  const { emit } = deps;
  const conversationId = conversation.id;
  const result = await runLoop(
    {
      system: deps.settings.systemPrompt,
      messages: conversation.messages,
      tools: deps.tools,
      maxSteps: MAX_STEPS,
      onText: (delta) => emit({ type: 'text', conversationId, delta }),
      onMessage: (message) => emit({ type: 'message', conversationId, message }),
    },
    deps,
    signal,
  );
  if (result.status === 'step-limit') {
    emit({ type: 'error', conversationId, error: `Stopped after ${MAX_STEPS} tool steps without a final answer.` });
  }
}

/**
 * Runs one tool call. Unknown tools, bad arguments, policy refusals and denied
 * approvals all become error results the model can read and react to.
 */
export async function executeToolCall(
  call: ToolCall,
  deps: TurnDeps,
  signal: AbortSignal,
): Promise<{ content: string; isError: boolean; undo?: ConversationPatch; delegation?: DelegationRecord }> {
  // Look the tool up in this agent's own list, so a bot cannot call a tool it was not given.
  const tool = deps.tools.find((candidate) => candidate.spec.name === call.name);
  if (!tool) return { content: `Unknown tool "${call.name}".`, isError: true };
  if ('__parseError' in call.args) {
    return { content: `Tool arguments were not valid JSON: ${String(call.args.__parseError).slice(0, 300)}`, isError: true };
  }

  try {
    const ctx: ToolContext = { workspace: deps.settings.workspace, signal, exec: deps.exec, callId: call.id };
    const { mode, denylist } = deps.settings.permissions;
    const decision = decide(call.name, call.args, mode, denylist, deps.grants, tool.requiresApproval, {
      ...deps.policy,
      rules: deps.settings.autoReview,
      workspace: deps.settings.workspace,
    });

    if (decision.action === 'refuse') return { content: decision.reason, isError: true };
    if (decision.action === 'ask') {
      const answer = await deps.requestApproval({ ...tool.describe(call.args, ctx), scopeLabel: decision.grantKey ? decision.scopeLabel : '' });
      if (answer === 'deny') return { content: 'The user denied this action.', isError: true };
      if (answer === 'session' && decision.grantKey) deps.grants.add(decision.grantKey);
    }
    const output = await tool.run(call.args, ctx);
    if (typeof output === 'string') return { content: output, isError: false };
    return {
      content: output.content,
      isError: Boolean(output.isError),
      ...(output.undo ? { undo: output.undo } : {}),
      ...(output.delegation ? { delegation: output.delegation } : {}),
    };
  } catch (error) {
    return { content: error instanceof Error ? error.message : String(error), isError: true };
  }
}
