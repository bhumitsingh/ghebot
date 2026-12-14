/** Shown wherever a key is entered when the OS keyring is missing and keys are stored only base64-encoded. */
export function KeyringWarning() {
  return (
    <div className="keyring-warning" role="alert">
      <strong>No system keyring found</strong>
      <span>
        Keys and connection tokens are saved only base64-encoded, not encrypted, so anyone who can read your settings file can read them. Install and unlock
        a keyring (for example GNOME Keyring or KWallet), then restart ghebot and save your keys again.
      </span>
    </div>
  );
}
