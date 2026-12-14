import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpIcon, FolderIcon, MicIcon, PlusIcon, SettingsIcon, StopIcon } from './Icons';

interface ComposerProps {
  value: string;
  placeholder: string;
  running: boolean;
  recording: boolean;
  transcribing: boolean;
  onChange(value: string): void;
  onSend(text: string): void;
  onStop(): void;
  onToggleVoice(): void;
  /** Current workspace folder, shown in the + menu. */
  workspace: string;
  onPickWorkspace(): void;
  onOpenSettings(): void;
}

const MAX_HEIGHT = 200;

export function Composer(props: ComposerProps) {
  const { value, placeholder, running, recording, transcribing, onChange, onSend, onStop, onToggleVoice } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);

  // Grow with the text up to a limit, like a chat input should.
  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, MAX_HEIGHT)}px`;
  }, [value]);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed || running) return;
    onSend(trimmed);
  };

  const handleKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className="composer-wrap">
      <div className={`composer ${value.includes('\n') || value.length > 90 ? 'tall' : ''}`}>
        <div className="composer-menu-anchor">
          <button className="circle-button small" title="More" onClick={() => setMenuOpen((open) => !open)}>
            <PlusIcon size={17} />
          </button>
          {menuOpen && (
            <>
              <div className="menu-scrim" onClick={() => setMenuOpen(false)} />
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => { setMenuOpen(false); props.onPickWorkspace(); }}>
                  <FolderIcon />
                  <span className="menu-item-text">
                    Change workspace folder
                    <span className="menu-item-sub" title={props.workspace}>{props.workspace}</span>
                  </span>
                </button>
                <button role="menuitem" onClick={() => { setMenuOpen(false); props.onOpenSettings(); }}>
                  <SettingsIcon size={16} /> Settings
                </button>
              </div>
            </>
          )}
        </div>
        <span className="composer-prompt" aria-hidden>&gt;</span>
        <textarea
          ref={textarea}
          aria-label={placeholder}
          value={value}
          placeholder={recording ? 'Listening…' : transcribing ? 'Transcribing…' : placeholder}
          rows={1}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKey}
        />
        <button
          className={`circle-button small ${recording ? 'recording' : ''}`}
          onClick={onToggleVoice}
          disabled={transcribing}
          title={recording ? 'Stop dictation' : 'Dictate (Ctrl/Cmd+Shift+Space)'}
        >
          <MicIcon size={17} />
        </button>
        {running ? (
          <button className="accent-button" onClick={onStop} title="Stop">
            <StopIcon />
          </button>
        ) : (
          <button className="accent-button send-button" onClick={submit} disabled={!value.trim()} title="Send (Enter)">
            <ArrowUpIcon />
          </button>
        )}
      </div>
    </div>
  );
}
