import { app, BrowserWindow, dialog, globalShortcut, ipcMain, session, shell, type OpenDialogOptions } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VaultStore } from './vault';
import { summarizeUsage } from './usage';
import { runTurn, type TurnDeps } from './agent';
import { ExecHost } from './exec-host';
import { ConversationStore, SectionStore, SettingsStore, userDataFile } from './store';
import { createProvider, testConnection } from './providers/registry';
import { PROVIDER_PRESETS, presetFor } from '../shared/providers';
import { ALL_TOOLS } from './tools';
import { ConnectionManager } from './mcp/manager';
import { AuthClient } from './auth';
import { startLocalSignInServer, type LocalServer } from './signin-server';
import type { AuthResult, AuthState } from '../shared/auth';
import { createIdentityTool } from './tools/identity';
import { createReactTool } from './tools/react';
import { REACTIONS_PROMPT } from '../shared/reactions';
import { createArtifactTool } from './tools/artifact';
import { ARTIFACTS_PROMPT, libraryItems } from '../shared/artifacts';
import { cleanViewInput, handleArtifactScheme, openArtifactWindow, registerArtifactScheme, saveArtifact, viewUrl } from './artifacts/viewer';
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

/** Artifact pages get their own origin. The scheme has to be declared before the app is ready. */
registerArtifactScheme();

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
const sections = new SectionStore();
const vault = new VaultStore();
const runs = new Map<string, AbortController>();
const pendingApprovals = new Map<string, (decision: ApprovalDecision) => void>();
/** "Allow for this chat" grants, per conversation. Kept in memory only: a restart asks again. */
const chatGrants = new Map<string, Set<string>>();
const execHost = new ExecHost();
/** MCP servers from Settings → Connections. Started on launch and restarted when the list changes. */
const mcp = new ConnectionManager();
/** The sign-in server running inside the app, unless GHEBOT_SERVER points at another one. */
let signInServer: LocalServer | null = null;
/** Settles once the launch attempt to start the sign-in server is over, so the session check can reach it. */
let signInServerStarting: Promise<boolean> = Promise.resolve(false);

/** Starts the app's own sign-in server, or takes over the port if the copy that held it has quit. */
async function ensureSignInServer(): Promise<boolean> {
  if (process.env.GHEBOT_SERVER) return false;
  try {
    const next = await startLocalSignInServer(userDataFile('accounts.sqlite'));
    if (next.status === 'started') signInServer?.close();
    signInServer = next;
    return true;
  } catch (error) {
    console.error('The sign-in server did not start:', error);
    return false;
  }
}

/** Sign-in for the app. Chat stays locked until an account is signed in. */
const auth = new AuthClient(ensureSignInServer);
let mainWindow: BrowserWindow | null = null;

function send(channel: string, payload: unknown): void {
  mainWindow?.webContents.send(channel, payload);
}

function emit(event: AgentEvent): void {
  send('agent:event', event);
}

/** Pauses the agent until the renderer answers the approval dialog. */
function requestApproval(prompt: ApprovalPrompt & { scopeLabel: string; conversationId?: string }): Promise<ApprovalDecision> {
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
    const reactTool = current.general.reactions
      ? createReactTool(conversation, (messageId, emoji) => emit({ type: 'reaction', conversationId, messageId, emoji }))
      : null;
    const artifactTool = current.general.artifacts ? createArtifactTool(conversation) : null;
    const systemPrompt = [current.systemPrompt, identity, delegateTool ? delegationPrompt() : '', reactTool ? REACTIONS_PROMPT : '', artifactTool ? ARTIFACTS_PROMPT : '']
      .filter(Boolean)
      .join('\n\n');
    const deps: TurnDeps = {
      provider: createProvider(current.provider),
      settings: { ...current, systemPrompt },
      tools: [...ALL_TOOLS, ...mcp.tools(current.connections), identityTool, ...(delegateTool ? [delegateTool] : []), ...(reactTool ? [reactTool] : []), ...(artifactTool ? [artifactTool] : [])],
      grants: grantsFor(conversationId),
      exec: execHost.run,
      requestApproval: (prompt) => requestApproval({ ...prompt, conversationId }),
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
  ipcMain.handle('conversations:update', async (_event, id: string, patch: ConversationPatch) => {
    const change = { ...(patch ?? {}) };
    // A bot can only be filed under a section that exists.
    if (typeof change.sectionId === 'string' && !(await sections.has(change.sectionId))) delete change.sectionId;
    return conversations.update(String(id), change);
  });
  ipcMain.handle('sections:list', () => sections.list());
  ipcMain.handle('sections:create', (_event, name: unknown) => sections.create(name));
  ipcMain.handle('sections:rename', (_event, id: string, name: unknown) => sections.rename(String(id), name));
  ipcMain.handle('sections:delete', async (_event, id: string) => {
    await sections.remove(String(id));
    await conversations.clearSection(String(id));
  });
  // The first call checks the saved session with the server and signs out if it has expired.
  ipcMain.handle('auth:state', async (): Promise<AuthState> => {
    await signInServerStarting;
    return auth.checkedState();
  });
  ipcMain.handle('auth:signin', (_event, email: unknown, password: unknown): Promise<AuthResult> =>
    auth.signIn(String(email ?? ''), String(password ?? '')),
  );
  ipcMain.handle('auth:signup', (_event, email: unknown, password: unknown): Promise<AuthResult> =>
    auth.signUp(String(email ?? ''), String(password ?? '')),
  );
  ipcMain.handle('auth:signout', () => auth.signOut());
  ipcMain.handle('chat:send', async (_event, conversationId: string, text: string) => {
    if (!(await auth.token())) throw new Error('Sign in to chat.');
    if (typeof text !== 'string' || !text.trim()) throw new Error('Message is empty.');
    if (runs.has(conversationId)) throw new Error('This chat is already running. Stop it first.');
    // Fire and forget: progress and errors arrive as agent:event messages.
    void sendMessage(conversationId, text.trim());
  });
  ipcMain.handle('artifacts:library', async () => libraryItems(await conversations.everything()));
  ipcMain.handle('artifacts:view', (_event, input: unknown) => viewUrl(cleanViewInput(input)));
  ipcMain.handle('artifacts:window', (_event, input: unknown) => openArtifactWindow(cleanViewInput(input)));
  ipcMain.handle('artifacts:save', (_event, input: unknown) => saveArtifact(cleanViewInput(input), mainWindow));
  ipcMain.handle('chat:stop', (_event, conversationId: string) => runs.get(conversationId)?.abort());

  ipcMain.handle('settings:get', async () => settings.toPublic(await settings.load()));
  ipcMain.handle('connections:save', async (_event, input: unknown) => {
    const saved = await settings.saveConnections(input);
    const runtime = await settings.runtimeConnections();
    const states = await mcp.reload(runtime.connections, runtime.tokens);
    return { settings: saved.settings, states };
  });
  ipcMain.handle('connections:states', () => mcp.statesList());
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
    const preset = typeof candidate?.providerId === 'string' ? presetFor(candidate.providerId) : undefined;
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
    title: 'ghebot',
    // Shown on X11 and in some docks. GNOME on Wayland reads the icon from ghebot.desktop instead.
    icon: path.join(app.getAppPath(), 'resources', 'icon.png'),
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
  handleArtifactScheme();
  signInServerStarting = ensureSignInServer();
  registerIpc();
  createWindow();
  await applyGeneral((await settings.load()).general);
  const runtime = await settings.runtimeConnections();
  void mcp.reload(runtime.connections, runtime.tokens);
  // Push-to-talk: the renderer starts or stops recording when this fires.
  globalShortcut.register(VOICE_SHORTCUT, () => send('voice:toggle', null));
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  execHost.dispose();
  mcp.stopAll();
  signInServer?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
