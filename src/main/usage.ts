import type { ChatMessage, Conversation, TokenUsage, UsageSummary, UsageTotals } from '../shared/types';

const EMPTY = (): UsageTotals => ({ input: 0, output: 0, reported: false });

function add(target: UsageTotals, usage: TokenUsage | undefined): void {
  if (!usage) return;
  target.input += usage.input;
  target.output += usage.output;
  target.reported = true;
}

/** Every message in a chat, including the helpers' own histories stored on their delegate results. */
function allMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.flatMap((message) => [message, ...(message.delegation?.messages ?? [])]);
}

/**
 * Token totals for the usage pane. A chat counts its own model calls and its helpers'; a helper
 * total counts only that helper's calls. `reported` is false where no provider sent counts.
 */
export function summarizeUsage(conversations: Conversation[]): UsageSummary {
  const total = EMPTY();
  const bots: Record<string, UsageTotals> = {};
  const chats: UsageSummary['chats'] = [];

  for (const conversation of conversations) {
    const chat = { id: conversation.id, title: conversation.title, ...EMPTY() };
    for (const message of allMessages(conversation.messages)) {
      add(chat, message.usage);
    }
    for (const message of conversation.messages) {
      const bot = message.delegation?.bot;
      if (!bot) continue;
      bots[bot] ??= EMPTY();
      for (const inner of message.delegation!.messages) add(bots[bot], inner.usage);
    }
    if (chat.reported) add(total, chat);
    if (chat.input || chat.output || chat.reported) chats.push(chat);
  }

  return { total, chats: chats.sort((a, b) => b.input + b.output - (a.input + a.output)), bots };
}
