import type { ApprovalDecision, ApprovalRequest } from '../../shared/types';

interface ApprovalDialogProps {
  request: ApprovalRequest;
  pendingCount: number;
  /** The bot that asked, when it is not the one on screen. */
  botName?: string;
  onGoToBot?(): void;
  onAnswer(decision: ApprovalDecision): void;
}

/** What the agent wants to do, in a line. Shared by the dialog and the in-chat row. */
export function approvalTitle(request: ApprovalRequest): string {
  const tool = request.tool.replace(/_/g, ' ');
  return request.agent ? `${request.agent} wants to ${tool}` : `Approve ${tool}?`;
}

/** The three answers, in the order they are offered. */
export function ApprovalButtons({ request, onAnswer, autoFocus }: { request: ApprovalRequest; onAnswer(decision: ApprovalDecision): void; autoFocus?: boolean }) {
  return (
    <div className="approval-buttons">
      <button className="pill-button primary" onClick={() => onAnswer('once')} autoFocus={autoFocus}>
        Allow once
      </button>
      {request.scopeLabel && (
        <button className="pill-button" onClick={() => onAnswer('session')} title={`Stop asking about ${request.scopeLabel} in this chat until the app restarts or the bot is deleted`}>
          Allow {request.scopeLabel} in this chat
        </button>
      )}
      <button className="pill-button deny" onClick={() => onAnswer('deny')}>
        Deny
      </button>
    </div>
  );
}

/** Approvals from a bot you are not looking at, or while the hive or library is on screen. */
export function ApprovalDialog({ request, pendingCount, botName, onGoToBot, onAnswer }: ApprovalDialogProps) {
  return (
    <div className="modal-backdrop">
      <div
        className="modal approval alert-strip"
        data-strip={`approval.dialog${pendingCount > 1 ? ` · ${pendingCount} waiting` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-title"
      >
        {botName && (
          <div className="approval-from">
            <span className="approval-from-name">{botName}</span>
            {onGoToBot && (
              <button className="link-button" onClick={onGoToBot}>
                go to bot →
              </button>
            )}
          </div>
        )}
        <h2 id="approval-title">{approvalTitle(request)}</h2>
        <p className="summary">{request.summary}</p>
        {request.detail && <pre>{request.detail}</pre>}
        <ApprovalButtons request={request} onAnswer={onAnswer} autoFocus />
      </div>
    </div>
  );
}
