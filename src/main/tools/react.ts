import type { Conversation } from '../../shared/types';
import { cleanEmoji } from '../../shared/reactions';
import type { AgentTool } from './types';

/**
 * Lets the bot put one emoji on the user's latest message. It changes nothing outside the chat,
 * so it needs no approval, and the chat hides its tool card.
 */
export function createReactTool(conversation: Conversation, onReact: (messageId: string, emoji: string) => void): AgentTool {
  return {
    spec: {
      name: 'react',
      description:
        "Add one emoji reaction to the user's latest message. Only when an emoji clearly fits; most messages need none. At most one reaction per message.",
      parameters: {
        type: 'object',
        properties: { emoji: { type: 'string', description: 'A single emoji, such as 🔥 or 🙏.' } },
        required: ['emoji'],
      },
    },
    requiresApproval: false,
    describe: (args) => ({ tool: 'react', summary: `React with ${String(args.emoji ?? '')}`, detail: '' }),
    run: async (args) => {
      const emoji = cleanEmoji(args.emoji);
      if (!emoji) throw new Error('Use a single emoji.');
      const target = [...conversation.messages].reverse().find((message) => message.role === 'user');
      if (!target) throw new Error('There is no message to react to.');
      if (target.reaction) throw new Error('You already reacted to this message.');
      target.reaction = emoji;
      onReact(target.id, emoji);
      return `Reacted with ${emoji}.`;
    },
  };
}
