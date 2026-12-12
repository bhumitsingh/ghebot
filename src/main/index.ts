import { app, BrowserWindow, dialog, globalShortcut, ipcMain, session, shell, type OpenDialogOptions } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VaultStore } from './vault';
import { summarizeUsage } from './usage';
import { runTurn, type TurnDeps } from './agent';
import { ExecHost } from './exec-host';
import { ConversationStore, SettingsStore } from './store';
import { createProvider, PROVIDER_PRESETS, testConnection } from './providers/registry';
import { ALL_TOOLS } from './tools';
import { createIdentityTool } from './tools/identity';
import { createDelegateTool, delegationPrompt } from './agents/delegate';
import { identityPrompt } from '../shared/identity';
import type { ApprovalPrompt } from './tools/types';
import type { AgentEvent, ApprovalDecision, ApprovalRequest, ChatMessage, ConversationPatch, SettingsUpdate, WindowAction } from '../shared/types';

/**
 * Keep saved chats, settings and the encrypted API key where they were before the
 * project was renamed to ghebot. The OS keyring entry for the key is tied to this path,
 * so moving it would make the key unreadable.
 */
app.setPath('userData', path.join(app.getPath('appData'), 'agent-desk'));

/**
 * Hardware acceleration has to be decided before the app starts, so it is read from the
 * settings file directly. Changing it in Settings asks for a restart.
 */
if (readHardwareAcceleration() === false) app.disableHardwareAcceleration();

function readHardwareAcceleration(): boolean | undefined {
  try {
    const stored = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8')) as { general?: { hardwareAcceleration?: unknown } };
    return typeof stored.general?.hardwareAcceleration === 'boolean' ? stored.general.hardwareAcceleration : undefined;
  } catch {
    return undefined;
  }
}

const VOICE_SHORTCUT = 'CommandOrControl+Shift+Space';

const settings = new SettingsStore();
const conversations = new ConversationStore();
const vault = new VaultStore();
const runs = new Map<string, AbortController>();
const pendingApprovals = new Map<string, (decision: ApprovalDecision) => void>();
/** "Allow for this chat" grants, per conversation. Kept in memory only: a restart asks again. */
const chatGrants = new Map<string, Set<string>>();
const execHost = new ExecHost();
let mainWindow: BrowserWindow | null = null;

function send(channel: string, payload: unknown): void {
  mainWindow?.webContents.send(channel, payload);
}

function emit(event: AgentEvent): void {
  send('agent:event', event);
}

/** Pauses the agent until the renderer answers the approval dialog. */
function requestApproval(prompt: ApprovalPrompt & { scopeLabel: string }): Promise<ApprovalDecision> {
  const request: ApprovalRequest = { id: crypto.randomUUID(), ...prompt };
  return new Promise((resolve) => {
    pendingApprovals.set(request.id, resolve);
    send('approval:request', request);
  });
}

function grantsFor(conversationId: string): Set<string> {
  let grants = chatGrants.get(conversationId);
  if (!grants) {
    grants = new Set();
    chatGrants.set(conversationId, grants);
  }
  return grants;
}

async function sendMessage(conversationId: string, text: string): Promise<void> {
  const controller = new AbortController();
  runs.set(conversationId, controller);
  try {
    const conversation = await conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found.');

    const current = await settings.load();
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text };
    conversation.messages.push(userMessage);
    emit({ type: 'message', conversationId, message: userMessage });

    // The chat's identity goes after the user's own system prompt. An automatic title is not a name.
    const identity = identityPrompt(conversation.titleLocked ? conversation.title : undefined, conversation.identity);
    const identityTool = createIdentityTool(conversationId, conversations, (summary) => emit({ type: 'conversation', conversationId, summary }));
    const delegateTool = current.delegation
      ? createDelegateTool({ lead: () => deps, emit: (event) => emit({ ...event, conversationId } as AgentEvent) })
      : null;
    const systemPrompt = [current.systemPrompt, identity, delegateTool ? delegationPrompt() : ''].filter(Boolean).join('\n\n');
    const deps: TurnDeps = {
      provider: createProvider(current.provider),
      settings: { ...current, systemPrompt },
      tools: [...ALL_TOOLS, identityTool, ...(delegateTool ? [delegateTool] : [])],
      grants: grantsFor(conversationId),
      exec: execHost.run,
      requestApproval,
      emit,
    };
    await runTurn(conversation, deps, controller.signal);
    await conversations.save(conversation);
  } catch (error) {
    emit({ type: 'error', conversationId, error: error instanceof Error ? error.message : String(error) });
  } finally {
    runs.delete(conversationId);
    emit({ type: 'done', conversationId });
  }
}

function registerIpc(): void {
  ipcMain.handle('conversations:list', () => conversations.list());
  ipcMain.handle('conversations:get', (_event, id: string) => conversations.get(id));
  ipcMain.handle('conversations:create', () => conversations.create());
  ipcMain.handle('conversations:delete', (_event, id: string) => {
    runs.get(id)?.abort();
    chatGrants.delete(id);
    return conversations.remove(id);
  });
  ipcMain.handle('conversations:update', (_event, id: string, patch: ConversationPatch) => conversations.update(String(id), patch ?? {}));
  ipcMain.handle('chat:send', (_event, conversationId: string, text: string) => {
    if (typeof text !== 'string' || !text.trim()) throw new Error('Message is empty.');
    if (runs.has(conversationId)) throw new Error('This chat is already running. Stop it first.');
    // Fire and forget: progress and errors arrive as agent:event messages.
    void sendMessage(conversationId, text.trim());
  });
  ipcMain.handle('chat:stop', (_event, conversationId: string) => runs.get(conversationId)?.abort());

  ipcMain.handle('settings:get', async () => settings.toPublic(await settings.load()));
  ipcMain.handle('settings:update', async (_event, update: SettingsUpdate) => {
    const saved = await settings.update(update);
    await applyGeneral(saved.general);
    return saved;
  });
  ipcMain.handle('vault:list', () => vault.list());
  ipcMain.handle('vault:save', (_event, input: { id?: string; name: unknown; value: unknown }) => vault.save(input ?? { name: '', value: '' }));
  ipcMain.handle('vault:delete', (_event, id: string) => vault.remove(String(id)));
  ipcMain.handle('usage:get', async () => summarizeUsage(await conversations.everything()));
  ipcMain.handle('app:restart', () => {
    app.relaunch();
    app.exit(0);
  });
  ipcMain.handle('providers:presets', () => PROVIDER_PRESETS);
  ipcMain.handle('providers:test', async (_event, candidate: { providerId?: unknown; baseUrl?: unknown; apiKey?: unknown }) => {
    const preset = PROVIDER_PRESETS.find((item) => item.id === candidate?.providerId);
    if (!preset) return { ok: false, error: 'Unknown provider.' };
    const baseUrl = typeof candidate.baseUrl === 'string' && /^https?:\/\//.test(candidate.baseUrl) ? candidate.baseUrl : preset.baseUrl;
    const apiKey = typeof candidate.apiKey === 'string' ? candidate.apiKey.trim() : undefined;
    // Keep the user's model when they stay on the same provider; otherwise test with the preset's default.
    const current = (await settings.load()).provider;
    const model = current.providerId === preset.id ? current.model : preset.model;
    return testConnection({ providerId: preset.id, baseUrl, apiKey, model });
  });
  ipcMain.handle('workspace:pick', async () => {
    const options: OpenDialogOptions = { properties: ['openDirectory'] };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  ipcMain.handle('voice:transcribe', async (_event, audio: ArrayBuffer, mimeType: string) => {
    const current = await settings.load();
    const provider = createProvider(current.provider);
    if (!provider.transcribe) throw new Error('The selected provider does not support transcription.');
    const model = current.provider.transcriptionModel || 'whisper-1';
    return provider.transcribe(new Uint8Array(audio), mimeType, model);
  });

  ipcMain.handle('app:info', () => ({ platform: process.platform, userName: os.userInfo().username }));
  ipcMain.handle('window:control', (event, action: WindowAction) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    if (action === 'minimize') window.minimize();
    else if (action === 'maximize') window.isMaximized() ? window.unmaximize() : window.maximize();
    else if (action === 'close') window.close();
  });

  ipcMain.handle('approval:respond', (_event, id: string, decision: ApprovalDecision) => {
    const resolve = pendingApprovals.get(id);
    pendingApprovals.delete(id);
    // Anything other than an explicit allow counts as a denial.
    resolve?.(decision === 'once' || decision === 'session' ? decision : 'deny');
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    title: 'Agent Desk',
    // Frameless: the renderer draws its own title area and window controls.
    frame: false,
    backgroundColor: '#121212',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }
  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const resolve of pendingApprovals.values()) resolve('deny');
    pendingApprovals.clear();
  });
}

/** Applies the settings that take effect while the app runs. */
async function applyGeneral(general: { spellcheck: boolean }): Promise<void> {
  session.defaultSession.setSpellCheckerEnabled(general.spellcheck);
}

app.whenReady().then(async () => {
  registerIpc();
  createWindow();
  await applyGeneral((await settings.load()).general);
  // Push-to-talk: the renderer starts or stops recording when this fires.
  globalShortcut.register(VOICE_SHORTCUT, () => send('voice:toggle', null));
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  execHost.dispose();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
