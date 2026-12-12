import crypto from 'node:crypto';
import { decrypt, encrypt } from './secrets';
import { readJson, userDataFile, writeJsonAtomic } from './store';
import { MAX_VAULT_ENTRIES, MAX_VAULT_NAME, MAX_VAULT_VALUE } from '../shared/vault';
import type { VaultEntry } from '../shared/types';


interface StoredEntry extends VaultEntry {
  /** Encrypted with the OS keychain when available. Never leaves the main process. */
  value: string;
}

/** Cleans a secret's name: trimmed, single-spaced, capped. */
export function cleanVaultName(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_VAULT_NAME) : '';
}

/**
 * Named secrets for the user (API keys, tokens). Values are encrypted and are never sent to the
 * renderer after they are saved, so the list shows names and dates only.
 */
export class VaultStore {
  private readonly file = userDataFile('vault.json');
  private entries: StoredEntry[] | null = null;

  private async all(): Promise<StoredEntry[]> {
    if (!this.entries) this.entries = await readJson<StoredEntry[]>(this.file, []);
    return this.entries;
  }

  async list(): Promise<VaultEntry[]> {
    return (await this.all()).map(({ id, name, updatedAt }) => ({ id, name, updatedAt })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Adds a secret, or replaces the value (and optionally the name) of an existing one. */
  async save(input: { id?: string; name: unknown; value: unknown }): Promise<VaultEntry> {
    const name = cleanVaultName(input.name);
    if (!name) throw new Error('Give the secret a name.');
    if (typeof input.value !== 'string' || !input.value.trim()) throw new Error('The secret is empty.');
    if (input.value.length > MAX_VAULT_VALUE) throw new Error(`Secrets are limited to ${MAX_VAULT_VALUE} characters.`);

    const list = await this.all();
    const clash = list.find((entry) => entry.name.toLowerCase() === name.toLowerCase() && entry.id !== input.id);
    if (clash) throw new Error(`There is already a secret named "${name}".`);

    const entry: StoredEntry = {
      id: input.id && list.some((item) => item.id === input.id) ? input.id : crypto.randomUUID(),
      name,
      updatedAt: Date.now(),
      value: encrypt(input.value.trim()),
    };
    const index = list.findIndex((item) => item.id === entry.id);
    if (index === -1) {
      if (list.length >= MAX_VAULT_ENTRIES) throw new Error(`The vault holds at most ${MAX_VAULT_ENTRIES} secrets.`);
      list.push(entry);
    } else {
      list[index] = entry;
    }
    await writeJsonAtomic(this.file, list);
    return { id: entry.id, name: entry.name, updatedAt: entry.updatedAt };
  }

  async remove(id: string): Promise<void> {
    this.entries = (await this.all()).filter((entry) => entry.id !== id);
    await writeJsonAtomic(this.file, this.entries);
  }

  /** For the main process only: the plain value, used when a tool needs it. Not exposed over IPC. */
  async reveal(id: string): Promise<string | null> {
    const entry = (await this.all()).find((item) => item.id === id);
    return entry ? decrypt(entry.value) : null;
  }
}
