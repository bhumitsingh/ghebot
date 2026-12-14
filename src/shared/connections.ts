/**
 * Connections: MCP servers whose tools the agent can call. Shared by main (runtime) and the renderer (settings).
 * Tokens are never part of this type; the store keeps them encrypted and the renderer only sees `hasToken`.
 */
export type ConnectionTransport = 'stdio' | 'http';

export interface Connection {
  id: string;
  name: string;
  transport: ConnectionTransport;
  /** stdio: the program to start. It runs directly, not through a shell. */
  command?: string;
  /** stdio: arguments, one per item. */
  args?: string[];
  /** http: the server's MCP endpoint. */
  url?: string;
  enabled: boolean;
  /** Set when the connection was added from the catalog. */
  catalogId?: string;
}

export interface PublicConnection extends Connection {
  hasToken: boolean;
}

export interface ConnectionState {
  id: string;
  state: 'off' | 'connecting' | 'ready' | 'error';
  /** Number of tools the server offers, once ready. */
  tools: number;
  error?: string;
}

export const MAX_CONNECTIONS = 10;

/** Tools from connections are named with this prefix, so policy and the untrusted-output check can spot them. */
export const EXTERNAL_TOOL_PREFIX = 'mcp_';

export const isExternalTool = (name: string): boolean => name.startsWith(EXTERNAL_TOOL_PREFIX);

const NAME_MAX = 60;
const COMMAND_MAX = 300;
const ARG_MAX = 300;
const ARGS_MAX = 20;
const URL_MAX = 500;

/** Keeps only valid fields. Returns null for a connection that cannot run. */
export function cleanConnection(value: unknown): Connection | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = typeof raw.id === 'string' && /^[\w-]{1,80}$/.test(raw.id) ? raw.id : crypto.randomUUID();
  const name = typeof raw.name === 'string' ? raw.name.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, NAME_MAX) : '';
  if (!name) return null;
  const enabled = raw.enabled !== false;
  const catalog = typeof raw.catalogId === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.catalogId) ? { catalogId: raw.catalogId } : {};
  if (raw.transport === 'stdio') {
    const command = typeof raw.command === 'string' ? raw.command.trim().slice(0, COMMAND_MAX) : '';
    if (!command) return null;
    const args = Array.isArray(raw.args)
      ? raw.args.filter((arg): arg is string => typeof arg === 'string').slice(0, ARGS_MAX).map((arg) => arg.slice(0, ARG_MAX))
      : [];
    return { id, name, transport: 'stdio', command, args, enabled, ...catalog };
  }
  if (raw.transport === 'http') {
    const url = typeof raw.url === 'string' ? raw.url.trim().slice(0, URL_MAX) : '';
    if (!/^https?:\/\/\S+$/.test(url)) return null;
    return { id, name, transport: 'http', url, enabled, ...catalog };
  }
  return null;
}

/** Cleans a saved list: drops invalid entries and duplicate ids, and caps the count. */
export function cleanConnections(value: unknown): Connection[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: Connection[] = [];
  for (const item of value) {
    const connection = cleanConnection(item);
    if (!connection || seen.has(connection.id) || result.length >= MAX_CONNECTIONS) continue;
    seen.add(connection.id);
    result.push(connection);
  }
  return result;
}
