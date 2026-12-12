import type { ChatMessage } from './types';

/** The newest user or assistant text, on one line, for the sidebar. */
export function previewOf(messages: ChatMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === 'tool') continue;
    const text = message.content.replace(/\s+/g, ' ').trim();
    if (text) return text.slice(0, 140);
    if (message.toolCalls?.length) return `Used ${message.toolCalls.map((call) => call.name).join(', ')}`;
  }
  return 'No messages yet';
}
