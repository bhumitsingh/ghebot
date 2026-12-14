import type { ReactNode } from 'react';

interface InfoDialogProps {
  title: string;
  onClose(): void;
  children: ReactNode;
}

/** A small read-only dialog for things like the changelog and help. */
export function InfoDialog({ title, onClose, children }: InfoDialogProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal info-dialog" data-strip="info.dialog" role="dialog" aria-modal="true" aria-labelledby="info-dialog-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="info-dialog-title">{title}</h2>
        <div className="info-body">{children}</div>
        <div className="modal-actions">
          <button className="pill-button primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
