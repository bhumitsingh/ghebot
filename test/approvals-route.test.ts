import { describe, expect, it } from 'vitest';
import type { ApprovalRequest } from '../src/shared/types';
import { routeApprovals } from '../src/renderer/approvals';

const ask = (id: string, conversationId?: string): ApprovalRequest => ({
  id,
  tool: 'write_file',
  summary: `request ${id}`,
  detail: '',
  scopeLabel: 'file writes',
  ...(conversationId ? { conversationId } : {}),
});

describe('routeApprovals', () => {
  it('shows a request for the open bot in the chat', () => {
    expect(routeApprovals([ask('a', 'bot1')], 'bot1', 'chat')).toEqual({ inline: ask('a', 'bot1') });
  });

  it('uses the dialog for another bot', () => {
    expect(routeApprovals([ask('a', 'bot2')], 'bot1', 'chat')).toEqual({ dialog: ask('a', 'bot2') });
  });

  it('can show one in the chat and another in the dialog at once', () => {
    const result = routeApprovals([ask('a', 'bot2'), ask('b', 'bot1')], 'bot1', 'chat');
    expect(result.inline?.id).toBe('b');
    expect(result.dialog?.id).toBe('a');
  });

  it('uses the dialog while the hive or library is showing', () => {
    expect(routeApprovals([ask('a', 'bot1')], 'bot1', 'hive')).toEqual({ dialog: ask('a', 'bot1') });
    expect(routeApprovals([ask('a', 'bot1')], 'bot1', 'library')).toEqual({ dialog: ask('a', 'bot1') });
  });

  it('uses the dialog when the request names no bot', () => {
    expect(routeApprovals([ask('a')], 'bot1', 'chat')).toEqual({ dialog: ask('a') });
  });

  it('shows the oldest request for the open bot first', () => {
    const result = routeApprovals([ask('a', 'bot1'), ask('b', 'bot1')], 'bot1', 'chat');
    expect(result.inline?.id).toBe('a');
    expect(result.dialog).toBeUndefined();
  });

  it('moves a request to the dialog when you switch bots', () => {
    const queue = [ask('a', 'bot1')];
    expect(routeApprovals(queue, 'bot1', 'chat').inline?.id).toBe('a');
    expect(routeApprovals(queue, 'bot2', 'chat').dialog?.id).toBe('a');
  });

  it('returns nothing for an empty queue', () => {
    expect(routeApprovals([], 'bot1', 'chat')).toEqual({});
  });
});
