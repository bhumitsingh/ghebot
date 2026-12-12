import { HELPER_BOTS, type HelperBotId } from '../../shared/bots';
import type { BotDefinition } from './types';

const ANSWER_RULES =
  'You were given one task by the lead agent, who will read your final answer and pass on what matters to the user. ' +
  'You cannot ask questions: if something is missing, make a sensible assumption and say so. ' +
  'Finish with a concise final answer that stands on its own: what you found or did, with file paths and evidence. ' +
  'Do not repeat whole files.';

export const BOT_PRESETS: Record<HelperBotId, BotDefinition> = {
  researcher: {
    id: 'researcher',
    ...HELPER_BOTS.researcher,
    systemPrompt:
      'You are the Researcher. Gather and summarise information by reading files, listing folders and fetching pages. You never change anything. ' +
      ANSWER_RULES,
    tools: ['read_file', 'list_files', 'web_fetch'],
    maxSteps: 8,
  },
  coder: {
    id: 'coder',
    ...HELPER_BOTS.coder,
    systemPrompt:
      'You are the Coder. Make the change you were asked for, keeping it as small as the task allows, then check it (for example by running the tests). ' +
      'Writes and commands may need the user’s approval; if one is denied, work around it or explain what is left. ' +
      ANSWER_RULES,
    tools: ['read_file', 'list_files', 'write_file', 'run_command'],
    maxSteps: 12,
  },
  reviewer: {
    id: 'reviewer',
    ...HELPER_BOTS.reviewer,
    systemPrompt:
      'You are the Reviewer. Check the work you were pointed at for bugs, missing cases and risky changes. You can read files and run read-only commands ' +
      '(such as git diff, git log, ls, grep); anything else is refused. Report findings most serious first, each with the file and line and why it matters. ' +
      'Say plainly if you found nothing. ' +
      ANSWER_RULES,
    tools: ['read_file', 'list_files', 'run_command'],
    maxSteps: 8,
    readOnlyCommands: true,
  },
};
