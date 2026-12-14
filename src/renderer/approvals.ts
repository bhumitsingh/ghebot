import type { ApprovalRequest } from '../shared/types';
import type { MainView } from './components/TabStrip';

/**
 * Where each waiting approval shows. A request from the bot you are looking at goes in its chat;
 * everything else (another bot, no bot named, or the hive or library on screen) uses the dialog.
 * Each place shows the oldest request it has.
 */
export function routeApprovals(queue: readonly ApprovalRequest[], activeId: string | null, view: MainView): { inline?: ApprovalRequest; dialog?: ApprovalRequest } {
  const inChat = (request: ApprovalRequest) => view === 'chat' && activeId !== null && request.conversationId === activeId;
  const inline = queue.find(inChat);
  const dialog = queue.find((request) => !inChat(request));
  return { ...(inline ? { inline } : {}), ...(dialog ? { dialog } : {}) };
}
