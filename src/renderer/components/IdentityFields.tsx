import { useEffect, useState } from 'react';
import { MAX_JOB_LENGTH, MAX_NOTE_LENGTH, MAX_NOTES, MAX_STYLE_LENGTH, type ChatIdentity } from '../../shared/identity';
import { CloseIcon } from './Icons';

interface IdentityFieldsProps {
  /** Which chat; switching chats resets the fields. */
  chatId: string;
  identity?: ChatIdentity;
  onChange(identity: ChatIdentity | null): void;
}

/** Job, answering style and remembered notes for a chat's bot. Saves on blur, like the name. */
export function IdentityFields({ chatId, identity, onChange }: IdentityFieldsProps) {
  const [job, setJob] = useState(identity?.job ?? '');
  const [style, setStyle] = useState(identity?.style ?? '');
  const [note, setNote] = useState('');
  const notes = identity?.notes ?? [];

  // Reset when switching chats, or when the bot changes its own identity mid-chat.
  useEffect(() => {
    setJob(identity?.job ?? '');
    setStyle(identity?.style ?? '');
  }, [chatId, identity?.job, identity?.style]);

  const save = (change: Partial<ChatIdentity>) => {
    const next: ChatIdentity = { ...identity, ...change };
    const empty = !next.job?.trim() && !next.style?.trim() && !next.notes?.length;
    onChange(empty ? null : next);
  };

  const addNote = () => {
    const text = note.trim();
    if (!text) return;
    if (!notes.some((existing) => existing.toLowerCase() === text.toLowerCase())) save({ notes: [...notes, text] });
    setNote('');
  };

  return (
    <>
      <label className="side-field">
        <span>Job</span>
        <textarea
          rows={3}
          value={job}
          maxLength={MAX_JOB_LENGTH}
          placeholder="What this bot is for, e.g. Keep the Electron build green and fix failing builds."
          onChange={(event) => setJob(event.target.value)}
          onBlur={() => job.trim() !== (identity?.job ?? '') && save({ job: job.trim() || undefined })}
        />
      </label>

      <label className="side-field">
        <span>How it answers</span>
        <input
          value={style}
          maxLength={MAX_STYLE_LENGTH}
          placeholder="e.g. Short answers. Show the failing command first."
          onChange={(event) => setStyle(event.target.value)}
          onBlur={() => style.trim() !== (identity?.style ?? '') && save({ style: style.trim() || undefined })}
          onKeyDown={(event) => event.key === 'Enter' && (event.currentTarget as HTMLInputElement).blur()}
        />
        <small>You can also just tell the bot, e.g. “your job is…” or “remember that…”.</small>
      </label>

      <div className="side-field">
        <span>
          Remembers <span className="muted">{notes.length ? `${notes.length}/${MAX_NOTES}` : ''}</span>
        </span>
        {notes.length > 0 && (
          <ul className="note-list">
            {notes.map((item) => (
              <li key={item}>
                <span>{item}</span>
                <button
                  className="circle-button small"
                  title="Forget"
                  aria-label={`Forget: ${item}`}
                  onClick={() => save({ notes: notes.filter((existing) => existing !== item) })}
                >
                  <CloseIcon size={11} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {notes.length < MAX_NOTES && (
          <input
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Add something to remember, then press Enter"
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && addNote()}
            onBlur={addNote}
          />
        )}
      </div>
    </>
  );
}
