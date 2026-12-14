import { useEffect, useRef, useState } from 'react';
import { CHANGELOG } from '../../shared/changelog';
import { InfoDialog } from './InfoDialog';

interface AccountMenuProps {
  userName: string;
  /** Where the menu opens, measured from the user row's bounding box. */
  anchor: DOMRect;
  onProfile(): void;
  onSettings(): void;
  /** Present when someone is signed in. */
  onSignOut?(): void;
  onClose(): void;
}

type Info = 'changelog' | 'support' | null;

const UNAVAILABLE = {
  plan: 'ghebot is free and runs on this computer, so there are no plans to upgrade.',
  ios: 'ghebot runs on the desktop only.',
  account: 'Adding a second account is not supported yet. Sign out to use a different account.',
  signOut: 'Nobody is signed in.',
};

/** Account menu opened from the user row, with the same items as Grok Bot's. */
export function AccountMenu({ userName, anchor, onProfile, onSettings, onSignOut, onClose }: AccountMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [info, setInfo] = useState<Info>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !info) onClose();
    };
    const onDown = (event: MouseEvent) => {
      // The info dialogs are modal, and the user row toggles the menu itself.
      const target = event.target as Element;
      if (info || menuRef.current?.contains(target) || target.closest('.user-button')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [info, onClose]);

  const run = (action: () => void) => () => {
    action();
    onClose();
  };

  return (
    <>
      {!info && (
      <div
        ref={menuRef}
        className="context-menu account-menu"
        role="menu"
        aria-label={`Account for ${userName}`}
        style={{ left: anchor.left, bottom: window.innerHeight - anchor.top + 6 }}
      >
        <div className="context-menu-label">{userName}</div>
        <button role="menuitem" onClick={run(onProfile)}>Edit profile</button>
        <div className="context-menu-divider" />
        <button role="menuitem" disabled title={UNAVAILABLE.plan}>Upgrade plan</button>
        <button role="menuitem" disabled title={UNAVAILABLE.ios}>Get the iOS app</button>
        <button role="menuitem" onClick={() => setInfo('changelog')}>Changelog</button>
        <button role="menuitem" onClick={() => setInfo('support')}>Support</button>
        <button role="menuitem" onClick={run(onSettings)}>Settings</button>
        <div className="context-menu-divider" />
        <button role="menuitem" disabled title={UNAVAILABLE.account}>Add account</button>
        {onSignOut ? (
          <button role="menuitem" onClick={run(onSignOut)}>Sign out</button>
        ) : (
          <button role="menuitem" disabled title={UNAVAILABLE.signOut}>Sign out</button>
        )}
      </div>
      )}

      {info === 'changelog' && (
        <InfoDialog title="Changelog" onClose={() => { setInfo(null); onClose(); }}>
          {CHANGELOG.map((entry) => (
            <section key={entry.version} className="changelog-entry">
              <h3>
                {entry.version} <span className="muted small">{entry.date}</span>
              </h3>
              <ul>
                {entry.changes.map((change) => <li key={change}>{change}</li>)}
              </ul>
            </section>
          ))}
        </InfoDialog>
      )}
      {info === 'support' && (
        <InfoDialog title="Support" onClose={() => { setInfo(null); onClose(); }}>
          <p>Shortcuts: Ctrl+, opens Settings, and Ctrl+Shift+, opens customise for the open bot.</p>
          <p>Your bots, chats and settings are stored on this computer. Clearing the app's data folder removes them.</p>
          <p className="muted small">If a model request fails, the error card shows the provider's message. Use Show details to copy it.</p>
        </InfoDialog>
      )}
    </>
  );
}
