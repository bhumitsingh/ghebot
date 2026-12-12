import { HELPER_BOT_IDS, isHelperBotId, type DelegationRecord, type HelperBotId } from '../../shared/bots';
import type { AgentEvent } from '../../shared/types';
import type { TurnDeps } from '../agent';
import type { AgentTool, ToolOutput } from '../tools/types';
import { BOT_PRESETS } from './presets';
import { runBot } from './run-bot';

/** The most of a helper's answer the lead reads. The card keeps the full answer (spec 6.2). */
export const MAX_DELEGATION_RESULT_CHARS = 8_000;

export function capAnswer(answer: string, max = MAX_DELEGATION_RESULT_CHARS): string {
  if (answer.length <= max) return answer;
  return `${answer.slice(0, max)}\n[Shortened: the full answer is ${answer.length} characters and is shown to the user on the delegation card.]`;
}

type DelegationEvent = Extract<AgentEvent, { type: 'delegation-start' | 'delegation-event' | 'delegation-end' }>;
type WithoutChat<T> = T extends unknown ? Omit<T, 'conversationId'> : never;

export interface DelegateToolOptions {
  /** The lead's turn dependencies. A function, because the tool is part of them. */
  lead(): TurnDeps;
  emit(event: WithoutChat<DelegationEvent>): void;
}

/** The section added to the lead's system prompt (spec 6.1). */
export function delegationPrompt(): string {
  const bots = HELPER_BOT_IDS.map((id) => `- ${id} (${BOT_PRESETS[id].name}): ${BOT_PRESETS[id].role}.`).join('\n');
  return [
    '## Helper bots',
    'You can hand a self-contained subtask to a helper bot with the delegate tool:',
    bots,
    'Delegate when a subtask needs many steps whose details the user does not need to see, such as reading many files or checking a change. ' +
      'Answer simple questions and quick lookups yourself. A helper sees only the task you write, so include every fact it needs. ' +
      'One helper works at a time. Read its answer before telling the user what it found.',
  ].join('\n');
}

/**
 * Starts one helper run and returns its answer to the lead. Helpers cannot delegate,
 * because their tool lists never include this tool.
 */
export function createDelegateTool(options: DelegateToolOptions): AgentTool {
  let active = false;

  return {
    spec: {
      name: 'delegate',
      description:
        `Hand a self-contained subtask to a helper bot (${HELPER_BOT_IDS.join(', ')}) and get its final answer back. ` +
        'The helper sees only your task text and its own instructions, not this conversation.',
      parameters: {
        type: 'object',
        properties: {
          bot: { type: 'string', enum: [...HELPER_BOT_IDS], description: 'Which helper does the task.' },
          task: { type: 'string', description: 'Complete instructions, including every fact, path and constraint the helper needs.' },
        },
        required: ['bot', 'task'],
      },
    },
    // The helper's own tool calls go through the permission policy one by one.
    requiresApproval: false,
    describe: (args) => ({ tool: 'delegate', summary: `Ask ${String(args.bot)} to: ${String(args.task ?? '').slice(0, 200)}`, detail: '' }),
    async run(args, ctx): Promise<ToolOutput> {
      if (!isHelperBotId(args.bot)) throw new Error(`Unknown bot "${String(args.bot)}". Use one of: ${HELPER_BOT_IDS.join(', ')}.`);
      const task = typeof args.task === 'string' ? args.task.trim() : '';
      if (!task) throw new Error('The task is empty. Write complete instructions for the helper.');
      if (active) throw new Error('Another helper is already working in this chat. Wait for its answer, then delegate again.');

      const botId: HelperBotId = args.bot;
      const bot = BOT_PRESETS[botId];
      const callId = ctx.callId ?? crypto.randomUUID();
      active = true;
      options.emit({ type: 'delegation-start', callId, bot: botId, task });

      let record: DelegationRecord;
      let failure: string | undefined;
      try {
        const result = await runBot(bot, task, options.lead(), ctx.signal, {
          onText: (delta) => options.emit({ type: 'delegation-event', callId, event: { type: 'text', delta } }),
          onMessage: (message) => options.emit({ type: 'delegation-event', callId, event: { type: 'message', message } }),
        });
        // A provider error ends the helper's run, not the lead's turn (spec 6.8).
        failure = result.status === 'error' ? result.error : result.status === 'step-limit' ? `used all ${bot.maxSteps} steps without a final answer` : undefined;
        const status = result.status === 'done' ? 'done' : result.status === 'stopped' ? 'stopped' : 'failed';
        record = { bot: botId, task, status, messages: result.messages, answer: result.text };
      } finally {
        active = false;
      }

      options.emit({ type: 'delegation-end', callId, status: record.status, answer: record.answer || failure || '' });
      return { ...delegationResult(bot.name, record, failure), delegation: failure && !record.answer ? { ...record, answer: failure } : record };
    },
  };
}

/** What the lead reads back, by outcome. */
function delegationResult(name: string, record: DelegationRecord, failure: string | undefined): { content: string; isError: boolean } {
  const answer = capAnswer(record.answer.trim());
  switch (record.status) {
    case 'done':
      return { content: answer || `${name} finished without an answer.`, isError: !answer };
    case 'stopped':
      return { content: `Stopped by the user before ${name} finished.${answer ? `\nPartial answer:\n${answer}` : ''}`, isError: true };
    case 'failed':
      return { content: `${name} failed: ${failure ?? 'unknown error'}.${answer ? `\nLast thing it said:\n${answer}` : ''}`, isError: true };
  }
}
