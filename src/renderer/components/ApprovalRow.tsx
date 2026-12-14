import type { ApprovalDecision, ApprovalRequest } from '../../shared/types';
import { ApprovalButtons, approvalTitle } from './ApprovalDialog';

/** An approval from the bot on screen, shown at the end of its chat instead of in a dialog. */
export function ApprovalRow({ request, waiting, onAnswer }: { request: ApprovalRequest; waiting: number; onAnswer(decision: ApprovalDecision): void }) {
  return (
    <div className="approval-row" role="group" aria-label="Approval needed">
      <div className="approval-row-head">
        <span className="tag alert">APPROVAL_NEEDED</span>
        <span className="approval-row-title">{approvalTitle(request)}</span>
        {waiting > 1 && <span className="approval-row-more">+{waiting - 1} more</span>}
      </div>
      <p className="approval-row-summary">{request.summary}</p>
      {request.detail && (
        <details className="approval-row-detail">
          <summary>details</summary>
          <pre>{request.detail}</pre>
        </details>
      )}
      <ApprovalButtons request={request} onAnswer={onAnswer} autoFocus />
    </div>
  );
}
