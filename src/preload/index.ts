import { contextBridge, ipcRenderer } from 'electron';
import type { AgentApi } from '../shared/api';
import type { AgentEvent, ApprovalRequest } from '../shared/types';

/** The only bridge between the sandboxed renderer and the main process. Each method maps to one IPC channel. */
const api: AgentApi = {
  listConversations: () => ipcRenderer.invoke('conversations:list'),
  getConversation: (id) => ipcRenderer.invoke('conversations:get', id),
  createConversation: () => ipcRenderer.invoke('conversations:create'),
  deleteConversation: (id) => ipcRenderer.invoke('conversations:delete', id),
  listSections: () => ipcRenderer.invoke('sections:list'),
  createSection: (name) => ipcRenderer.invoke('sections:create', name),
  renameSection: (id, name) => ipcRenderer.invoke('sections:rename', id, name),
  deleteSection: (id) => ipcRenderer.invoke('sections:delete', id),
  updateConversation: (id, patch) => ipcRenderer.invoke('conversations:update', id, patch),
  sendMessage: (conversationId, text) => ipcRenderer.invoke('chat:send', conversationId, text),
  stopGeneration: (conversationId) => ipcRenderer.invoke('chat:stop', conversationId),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  getAuthState: () => ipcRenderer.invoke('auth:state'),
  signIn: (email, password) => ipcRenderer.invoke('auth:signin', email, password),
  signUp: (email, password) => ipcRenderer.invoke('auth:signup', email, password),
  signOut: () => ipcRenderer.invoke('auth:signout'),
  updateSettings: (update) => ipcRenderer.invoke('settings:update', update),
  saveConnections: (connections) => ipcRenderer.invoke('connections:save', connections),
  getConnectionStates: () => ipcRenderer.invoke('connections:states'),
  getProviderPresets: () => ipcRenderer.invoke('providers:presets'),
  listVault: () => ipcRenderer.invoke('vault:list'),
  saveVaultEntry: (input) => ipcRenderer.invoke('vault:save', input),
  deleteVaultEntry: (id) => ipcRenderer.invoke('vault:delete', id),
  getUsage: () => ipcRenderer.invoke('usage:get'),
  restartApp: () => ipcRenderer.invoke('app:restart'),
  testConnection: (candidate) => ipcRenderer.invoke('providers:test', candidate),
  pickWorkspace: () => ipcRenderer.invoke('workspace:pick'),
  transcribe: (audio, mimeType) => ipcRenderer.invoke('voice:transcribe', audio, mimeType),
  respondToApproval: (id, decision) => ipcRenderer.invoke('approval:respond', id, decision),
  onEvent(listener) {
    const handler = (_: unknown, event: AgentEvent) => listener(event);
    ipcRenderer.on('agent:event', handler);
    return () => ipcRenderer.off('agent:event', handler);
  },
  onApprovalRequest(listener) {
    const handler = (_: unknown, request: ApprovalRequest) => listener(request);
    ipcRenderer.on('approval:request', handler);
    return () => ipcRenderer.off('approval:request', handler);
  },
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  listLibrary: () => ipcRenderer.invoke('artifacts:library'),
  viewArtifact: (input) => ipcRenderer.invoke('artifacts:view', input),
  openArtifactWindow: (input) => ipcRenderer.invoke('artifacts:window', input),
  saveArtifact: (input) => ipcRenderer.invoke('artifacts:save', input),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  onVoiceToggle(listener) {
    const handler = () => listener();
    ipcRenderer.on('voice:toggle', handler);
    return () => ipcRenderer.off('voice:toggle', handler);
  },
};

contextBridge.exposeInMainWorld('agent', api);
