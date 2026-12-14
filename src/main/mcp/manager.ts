import { EXTERNAL_TOOL_PREFIX, type Connection, type ConnectionState } from '../../shared/connections';
import type { AgentTool } from '../tools/types';
import { openClient, textOf, type McpClient, type McpTool } from './client';

/** Long enough for npx or uvx to download a server the first time. */
const CONNECT_TIMEOUT_MS = 90_000;

interface Live {
  /** What the server was started with. A change to any of it restarts the server. */
  key: string;
  client: McpClient;
  tools: McpTool[];
}

/** Tool names may contain letters, digits, underscores and dashes, up to 64 characters. */
const slug = (text: string, max: number): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, max);

/** Starts, restarts and stops the connections, and turns their tools into agent tools. */
export class ConnectionManager {
  private live = new Map<string, Live>();
  private states = new Map<string, ConnectionState>();

  constructor(private readonly onStates: (states: ConnectionState[]) => void = () => undefined) {}

  private queue: Promise<unknown> = Promise.resolve();

  /**
   * Brings the running servers in line with the saved list. Servers that did not change keep running.
   * Reloads run one at a time, so a save during a slow first start cannot start a server twice.
   */
  reload(connections: Connection[], tokens: Record<string, string>): Promise<ConnectionState[]> {
    const run = this.queue.then(() => this.reloadNow(connections, tokens));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async reloadNow(connections: Connection[], tokens: Record<string, string>): Promise<ConnectionState[]> {
    const wanted = new Map(connections.filter((connection) => connection.enabled).map((connection) => [connection.id, connection]));
    for (const [id, running] of this.live) {
      const connection = wanted.get(id);
      if (!connection || keyOf(connection, tokens[id]) !== running.key) {
        running.client.close();
        this.live.delete(id);
      }
    }
    for (const id of [...this.states.keys()]) if (!connections.some((connection) => connection.id === id)) this.states.delete(id);

    await Promise.all(
      connections.map(async (connection) => {
        if (!connection.enabled) return this.setState({ id: connection.id, state: 'off', tools: 0 });
        if (this.live.has(connection.id)) return;
        this.setState({ id: connection.id, state: 'connecting', tools: 0 });
        try {
          const opening = openClient(connection, tokens[connection.id]);
          const { client, tools } = await withTimeout(opening, CONNECT_TIMEOUT_MS, () => {
            // A server that starts after the deadline must not keep running unseen.
            opening.then((late) => late.client.close(), () => undefined);
          });
          this.live.set(connection.id, { key: keyOf(connection, tokens[connection.id]), client, tools });
          this.setState({ id: connection.id, state: 'ready', tools: tools.length });
        } catch (error) {
          this.setState({ id: connection.id, state: 'error', tools: 0, error: error instanceof Error ? error.message : String(error) });
        }
      }),
    );
    this.onStates(this.statesList());
    return this.statesList();
  }

  statesList(): ConnectionState[] {
    return [...this.states.values()];
  }

  /** Agent tools for every connected server. Each one asks for approval, like the built-in writes and commands. */
  tools(connections: Connection[]): AgentTool[] {
    const names = new Set<string>();
    const result: AgentTool[] = [];
    for (const connection of connections) {
      const running = this.live.get(connection.id);
      if (!running) continue;
      for (const tool of running.tools) {
        let name = `${EXTERNAL_TOOL_PREFIX}${slug(connection.name, 20)}_${slug(tool.name, 36)}`.slice(0, 64);
        for (let n = 2; names.has(name); n++) name = `${name.slice(0, 60)}_${n}`;
        names.add(name);
        result.push(adapt(name, connection, tool, running.client));
      }
    }
    return result;
  }

  stopAll(): void {
    for (const running of this.live.values()) running.client.close();
    this.live.clear();
  }

  private setState(state: ConnectionState): void {
    this.states.set(state.id, state);
  }
}

function keyOf(connection: Connection, token: string | undefined): string {
  return JSON.stringify([connection.transport, connection.command, connection.args, connection.url, token ?? '']);
}

function adapt(name: string, connection: Connection, tool: McpTool, client: McpClient): AgentTool {
  return {
    spec: {
      name,
      description: `[${connection.name}] ${tool.description ?? tool.name}`.slice(0, 1000),
      // A server's schema goes to the model provider as is; a malformed one would break every request.
      parameters: isObjectSchema(tool.inputSchema) ? tool.inputSchema : { type: 'object', properties: {} },
    },
    requiresApproval: true,
    describe: (args) => ({
      tool: name,
      summary: `Use ${connection.name}: ${tool.name}`,
      detail: shownArguments(args),
    }),
    run: async (args, ctx) => {
      const result = await client.request('tools/call', { name: tool.name, arguments: args }, ctx.signal);
      const isError = Boolean((result as { isError?: boolean } | undefined)?.isError);
      const content = textOf(result);
      if (isError) throw new Error(content || `${tool.name} failed.`);
      return content;
    },
  };
}

/** The arguments as the approval dialog shows them. Anything cut off is said to be cut off. */
function shownArguments(args: Record<string, unknown>): string {
  const full = JSON.stringify(args, null, 2);
  const limit = 4000;
  return full.length <= limit ? full : `${full.slice(0, limit)}\n… ${full.length - limit} more characters are not shown. Deny if you cannot check them.`;
}

function isObjectSchema(schema: unknown): schema is Record<string, unknown> {
  return Boolean(schema) && typeof schema === 'object' && !Array.isArray(schema) && (schema as { type?: unknown }).type === 'object';
}

function withTimeout<T>(promise: Promise<T>, ms: number, onLate: () => void): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onLate();
      reject(new Error('The server did not start in time.'));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
