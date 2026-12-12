import { useState } from 'react';
import type { ChatMessage, ConversationPatch } from '../../shared/types';

interface IdentityCardProps {
  /** The tool result, once it arrives. */
  result?: ChatMessage;
  onUndo(patch: ConversationPatch): void;
}

/** Shown in place of a tool card when the bot saves its name, job, style or notes. */
export function IdentityCard({ result, onUndo }: IdentityCardProps) {
  const [undone, setUndone] = useState(false);
  if (!result) return <div className="identity-card pending">Updating its identity…</div>;
  if (result.isError) return <div className="identity-card failed">Couldn’t update its identity: {result.content}</div>;

  const lines = result.content.split('\n').filter((line) => line && line !== 'Saved.');
  if (!lines.length) return null;
  return (
    <div className={`identity-card ${undone ? 'undone' : ''}`}>
      <div className="identity-card-head">
        <span className="identity-card-title">{undone ? 'Identity change undone' : 'Updated its identity'}</span>
        {result.undo && !undone && (
          <button
            className="link-button small"
            onClick={() => {
              setUndone(true);
              onUndo(result.undo!);
            }}
          >
            Undo
          </button>
        )}
      </div>
      <ul>
        {lines.map((line) => {
          const [label, ...rest] = line.split(': ');
          return rest.length ? (
            <li key={line}>
              <span className="muted">{label}</span> {rest.join(': ')}
            </li>
          ) : (
            <li key={line}>{line}</li>
          );
        })}
      </ul>
    </div>
  );
}
