import type { ApprovalDecision, ApprovalRequest } from '../../shared/types';

interface ApprovalDialogProps {
  request: ApprovalRequest;
  pendingCount: number;
  onAnswer(decision: ApprovalDecision): void;
}

export function ApprovalDialog({ request, pendingCount, onAnswer }: ApprovalDialogProps) {
  return (
    <div className="modal-backdrop">
      <div className="modal approval" role="dialog" aria-modal="true" aria-labelledby="approval-title">
        <h2 id="approval-title">
          {request.agent ? `${request.agent} wants to ${request.tool.replace('_', ' ')}` : `Approve ${request.tool.replace('_', ' ')}?`}
        </h2>
        <p className="summary">{request.summary}</p>
        {request.detail && <pre>{request.detail}</pre>}
        {pendingCount > 1 && <p className="muted small">{pendingCount - 1} more waiting after this one.</p>}
        <div className="modal-actions">
          <button className="pill-button" onClick={() => onAnswer('deny')}>Deny</button>
          {request.scopeLabel && (
            <button className="pill-button" onClick={() => onAnswer('session')} title={`Stop asking about ${request.scopeLabel} until this chat is closed or the app restarts`}>
              Allow {request.scopeLabel} in this chat
            </button>
          )}
          <button className="pill-button primary" onClick={() => onAnswer('once')} autoFocus>Allow once</button>
        </div>
      </div>
    </div>
  );
}
