import { safeStorage } from 'electron';

/**
 * Encrypts a secret with the OS keychain when it is available. Without a keychain the value
 * is only base64-encoded, and the `plain:` prefix says so; the Settings UI reports that.
 */
export function encrypt(value: string): string {
  return safeStorage.isEncryptionAvailable()
    ? `enc:${safeStorage.encryptString(value).toString('base64')}`
    : `plain:${Buffer.from(value, 'utf8').toString('base64')}`;
}

export function decrypt(value: string): string {
  if (value.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(value.slice(4), 'base64'));
  return Buffer.from(value.slice(6), 'base64').toString('utf8');
}

export function keychainAvailable(): boolean {
  return safeStorage.isEncryptionAvailable();
}
