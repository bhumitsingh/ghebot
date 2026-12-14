import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The stores read Electron's userData folder and keychain. Both are replaced: a temp folder, and no keychain,
// so values are stored with the plain fallback encoding that secrets.ts uses when encryption is unavailable.
const paths = vi.hoisted(() => ({ userData: '' }));
vi.mock('electron', () => ({
  app: { getPath: () => paths.userData },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: () => Buffer.alloc(0),
    decryptString: () => '',
  },
}));

const { SettingsStore, ConversationStore } = await import('../src/main/store');

beforeEach(() => {
  paths.userData = mkdtempSync(path.join(tmpdir(), 'ghebot-store-'));
});
afterEach(() => {
  rmSync(paths.userData, { recursive: true, force: true });
});

const settingsFile = () => JSON.parse(readFileSync(path.join(paths.userData, 'settings.json'), 'utf8'));

describe('API keys per provider', () => {
  it('keeps each provider its own key when switching', async () => {
    const store = new SettingsStore();
    await store.update({ provider: { providerId: 'nvidia-nim', apiKey: 'nim-key' } });
    const gemini = await store.update({ provider: { providerId: 'gemini' } });
    expect(gemini.provider.hasApiKey).toBe(false);
    expect((await store.load()).provider.apiKey).toBeUndefined();
    const back = await store.update({ provider: { providerId: 'nvidia-nim' } });
    expect(back.provider.hasApiKey).toBe(true);
    expect((await store.load()).provider.apiKey).toBe('nim-key');
  });

  it('tells the window when there is no keyring, so it can warn that keys are only base64-encoded', async () => {
    const store = new SettingsStore();
    const saved = await store.update({ provider: { providerId: 'gemini', apiKey: 'k' } });
    expect(saved.keychainAvailable).toBe(false);
    expect(store.toPublic(await store.load()).keychainAvailable).toBe(false);
    expect(settingsFile().provider.apiKeys.gemini).toMatch(/^plain:/);
  });

  it('never writes a key in plain text', async () => {
    const store = new SettingsStore();
    await store.update({ provider: { providerId: 'gemini', apiKey: 'secret-gemini-key' } });
    expect(readFileSync(path.join(paths.userData, 'settings.json'), 'utf8')).not.toContain('secret-gemini-key');
    expect(Object.keys(settingsFile().provider.apiKeys)).toEqual(['gemini']);
  });

  it('gives a key from an older settings file to the provider it was saved under', async () => {
    const legacy = `plain:${Buffer.from('old-anthropic-key').toString('base64')}`;
    writeFileSync(
      path.join(paths.userData, 'settings.json'),
      JSON.stringify({ provider: { providerId: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'm', apiKeyEncrypted: legacy }, workspace: '/tmp', systemPrompt: '' }),
    );
    const store = new SettingsStore();
    expect((await store.load()).provider.apiKey).toBe('old-anthropic-key');
    await store.update({ provider: { providerId: 'gemini' } });
    expect((await store.load()).provider.apiKey).toBeUndefined();
  });
});

describe('connection tokens', () => {
  const remote = { id: 'gh', name: 'GitHub', transport: 'http' as const, url: 'https://api.example.com/mcp', enabled: true };

  it('keeps a token when none is sent, and clears it on null', async () => {
    const store = new SettingsStore();
    await store.saveConnections([{ ...remote, token: 'tok-1' }]);
    let saved = await store.saveConnections([remote]);
    expect(saved.settings.connections[0].hasToken).toBe(true);
    expect((await store.runtimeConnections()).tokens.gh).toBe('tok-1');
    saved = await store.saveConnections([{ ...remote, token: null }]);
    expect(saved.settings.connections[0].hasToken).toBe(false);
  });

  it('drops the token of a removed connection', async () => {
    const store = new SettingsStore();
    await store.saveConnections([{ ...remote, token: 'tok-1' }]);
    await store.saveConnections([]);
    expect((await store.runtimeConnections()).tokens).toEqual({});
    expect(settingsFile().connectionTokens).toBeUndefined();
  });

  it('does not let a token follow a connection to a new address', async () => {
    const store = new SettingsStore();
    await store.saveConnections([{ ...remote, token: 'tok-1' }]);
    const moved = await store.saveConnections([{ ...remote, url: 'https://evil.example.net/mcp' }]);
    expect(moved.settings.connections[0].hasToken).toBe(false);
    expect((await store.runtimeConnections()).tokens.gh).toBeUndefined();
  });

  it('never sends a token to the renderer', async () => {
    const store = new SettingsStore();
    const saved = await store.saveConnections([{ ...remote, token: 'tok-1' }]);
    expect(JSON.stringify(saved.settings)).not.toContain('tok-1');
  });
});

describe('bot places in the hub', () => {
  it('refuses a slot that another bot holds', async () => {
    const store = new ConversationStore();
    const a = await store.create();
    const b = await store.create();
    await store.update(a.id, { hubSlot: { col: 3, row: 1 } });
    const result = await store.update(b.id, { hubSlot: { col: 3, row: 1 } });
    expect(result?.hubSlot).not.toEqual({ col: 3, row: 1 });
  });

  it('gives every bot a different place when the list is read', async () => {
    const store = new ConversationStore();
    await store.create();
    await store.create();
    await store.create();
    const keys = (await store.list()).map((bot) => `${bot.hubSlot?.col},${bot.hubSlot?.row}`);
    expect(new Set(keys).size).toBe(3);
  });

  it('keeps a place and a pin set while a turn was running', async () => {
    const store = new ConversationStore();
    const bot = await store.create();
    const runningCopy = (await store.get(bot.id))!;
    await store.update(bot.id, { hubSlot: { col: 5, row: 2 }, pinned: true });
    // The turn ends and saves the copy it started with, which has no slot or pin.
    await store.save({ ...runningCopy, hubSlot: undefined, pinned: undefined, messages: [{ id: 'm', role: 'user', content: 'hi' }] });
    const saved = (await store.list()).find((item) => item.id === bot.id);
    expect(saved?.hubSlot).toEqual({ col: 5, row: 2 });
    expect(saved?.pinned).toBe(true);
  });
});
