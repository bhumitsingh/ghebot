import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { Connection } from '../../shared/connections';

/** Model Context Protocol client, over stdio or streamable HTTP. Only the parts ghebot uses: tools. */

const PROTOCOL_VERSION = '2025-06-18';
const REQUEST_TIMEOUT_MS = 30_000;
/** The first start of an npx or uvx server downloads it before it can answer. */
const INITIALIZE_TIMEOUT_MS = 90_000;
const timeoutFor = (method: string): number => (method === 'initialize' ? INITIALIZE_TIMEOUT_MS : REQUEST_TIMEOUT_MS);
const MAX_TOOL_PAGES = 20;

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpClient {
  request(method: string, params?: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>;
  notify(method: string, params?: Record<string, unknown>): void;
  close(): void;
}

interface RpcMessage {
  id?: number | string | null;
  method?: string;
  result?: unknown;
  error?: { code?: number; message?: string };
}

/** Pulls the reply to `id` out of an SSE body, or a plain JSON body. */
export function parseRpcResponse(body: string, contentType: string, id: number): RpcMessage | undefined {
  if (!contentType.includes('text/event-stream')) {
    const parsed = JSON.parse(body) as RpcMessage | RpcMessage[];
    return (Array.isArray(parsed) ? parsed : [parsed]).find((message) => message.id === id);
  }
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (!data) continue;
    const message = JSON.parse(data) as RpcMessage;
    if (message.id === id) return message;
  }
  return undefined;
}

/** Speaks newline-delimited JSON-RPC to a child process. The process is started directly, never through a shell. */
export class StdioClient implements McpClient {
  private readonly process: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout }>();
  private buffer = '';
  private nextId = 1;
  private stderrTail = '';
  private closed = false;

  constructor(command: string, args: string[]) {
    this.process = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true });
    this.process.stdout.setEncoding('utf8');
    this.process.stdout.on('data', (chunk: string) => this.onData(chunk));
    this.process.stderr.setEncoding('utf8');
    this.process.stderr.on('data', (chunk: string) => (this.stderrTail = (this.stderrTail + chunk).slice(-2000)));
    this.process.on('error', (error: NodeJS.ErrnoException) =>
      this.fail(error.code === 'ENOENT' ? new Error(`"${command}" was not found. Install it, or make sure it is on your PATH.`) : error),
    );
    this.process.on('exit', (code) => this.fail(new Error(`The server stopped (exit ${code ?? 'signal'}). ${this.stderrTail.trim()}`.trim())));
  }

  request(method: string, params?: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new Error('The server is not running.'));
      const finish = (settle: () => void) => {
        const entry = this.pending.get(id);
        if (entry) clearTimeout(entry.timer);
        this.pending.delete(id);
        settle();
      };
      const timer = setTimeout(() => finish(() => reject(new Error(`${method} timed out.`))), timeoutFor(method));
      this.pending.set(id, { resolve: (value) => finish(() => resolve(value)), reject: (error) => finish(() => reject(error)), timer });
      signal?.addEventListener('abort', () => this.pending.get(id)?.reject(new Error('Cancelled.')), { once: true });
      this.write({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method: string, params?: Record<string, unknown>): void {
    this.write({ jsonrpc: '2.0', method, params });
  }

  close(): void {
    this.fail(new Error('Stopped.'));
    this.process.kill();
  }

  private write(message: unknown): void {
    if (!this.closed) this.process.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let newline: number;
    while ((newline = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (line) this.onMessage(line);
    }
  }

  private onMessage(line: string): void {
    let message: RpcMessage;
    try {
      message = JSON.parse(line) as RpcMessage;
    } catch {
      return;
    }
    // Requests from the server: answer ping, refuse the rest, so the server does not wait on us.
    if (message.method && message.id !== undefined && message.id !== null) {
      const reply = message.method === 'ping' ? { result: {} } : { error: { code: -32601, message: 'Not supported by ghebot.' } };
      this.write({ jsonrpc: '2.0', id: message.id, ...reply });
      return;
    }
    if (typeof message.id !== 'number') return;
    const entry = this.pending.get(message.id);
    if (!entry) return;
    if (message.error) entry.reject(new Error(message.error.message ?? 'The server reported an error.'));
    else entry.resolve(message.result);
  }

  private fail(error: Error): void {
    if (this.closed) return;
    this.closed = true;
    for (const [id, entry] of this.pending) {
      this.pending.delete(id);
      clearTimeout(entry.timer);
      entry.reject(error);
    }
  }
}

/** Posts each message to the endpoint. The server may answer with JSON or with an SSE stream. */
export class HttpClient implements McpClient {
  private sessionId: string | null = null;
  private nextId = 1;

  constructor(
    private readonly url: string,
    private readonly token?: string,
  ) {}

  async request(method: string, params?: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    const id = this.nextId++;
    const response = await this.post({ jsonrpc: '2.0', id, method, params }, signal);
    const body = await response.text();
    const message = parseRpcResponse(body, response.headers.get('content-type') ?? '', id);
    if (!message) throw new Error(`${method}: no reply from the server.`);
    if (message.error) throw new Error(message.error.message ?? 'The server reported an error.');
    return message.result;
  }

  notify(method: string, params?: Record<string, unknown>): void {
    void this.post({ jsonrpc: '2.0', method, params }).catch(() => undefined);
  }

  close(): void {
    if (!this.sessionId) return;
    const headers = this.headers();
    void fetch(this.url, { method: 'DELETE', headers, signal: AbortSignal.timeout(5_000) }).catch(() => undefined);
    this.sessionId = null;
  }

  private headers(): Record<string, string> {
    return {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': PROTOCOL_VERSION,
      ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
      ...(this.sessionId ? { 'mcp-session-id': this.sessionId } : {}),
    };
  }

  private async post(message: unknown, signal?: AbortSignal): Promise<Response> {
    const method = (message as { method?: string }).method ?? '';
    const timeout = AbortSignal.timeout(timeoutFor(method));
    const response = await fetch(this.url, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(message),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const session = response.headers.get('mcp-session-id');
    if (session) this.sessionId = session;
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);
    return response;
  }
}

/** Starts the server, completes the handshake and lists its tools. */
export async function openClient(connection: Connection, token: string | undefined): Promise<{ client: McpClient; tools: McpTool[] }> {
  const client: McpClient =
    connection.transport === 'stdio'
      ? new StdioClient(connection.command ?? '', connection.args ?? [])
      : new HttpClient(connection.url ?? '', token);
  try {
    await client.request('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'ghebot', version: '1.0.0' },
    });
    client.notify('notifications/initialized');
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_TOOL_PAGES; page++) {
      const result = (await client.request('tools/list', cursor ? { cursor } : {})) as { tools?: McpTool[]; nextCursor?: string };
      tools.push(...(result.tools ?? []));
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    return { client, tools };
  } catch (error) {
    client.close();
    throw error;
  }
}

/** Text from a tools/call result. Other content types are named, not sent. */
export function textOf(result: unknown): string {
  const content = (result as { content?: Array<{ type?: string; text?: string }> } | undefined)?.content ?? [];
  return content
    .map((part) => (part.type === 'text' ? (part.text ?? '') : `[${part.type ?? 'unknown'} content]`))
    .join('\n')
    .slice(0, 20_000);
}
