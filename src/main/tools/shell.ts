import { spawn } from 'node:child_process';
import { resolveInWorkspace } from './paths';
import type { AgentTool } from './types';

export const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_CHARS = 20_000;
/** After SIGTERM, how long a command gets to exit before SIGKILL. */
const KILL_GRACE_MS = 2_000;

/**
 * Runs one shell command with a timeout and bounded output. Never called without approval.
 * On POSIX the command gets its own process group, so cancelling or timing out
 * stops everything it started (a plain kill would only stop the wrapping shell,
 * leaving children holding the output pipes open).
 */
export function runShell(command: string, cwd: string, signal: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
  return new Promise((resolve, reject) => {
    const posix = process.platform !== 'win32';
    const child = spawn(command, { cwd, shell: true, env: process.env, detached: posix });
    let output = '';
    let stopReason: 'timeout' | 'cancelled' | null = null;
    let killTimer: NodeJS.Timeout | undefined;

    const append = (chunk: Buffer) => {
      if (output.length < MAX_OUTPUT_CHARS) output += chunk.toString('utf8');
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);

    const killTree = (sig: NodeJS.Signals) => {
      if (child.pid === undefined) return;
      try {
        if (posix) process.kill(-child.pid, sig);
        else child.kill(sig);
      } catch {
        // Already gone.
      }
    };
    const stop = (reason: 'timeout' | 'cancelled') => {
      if (stopReason) return;
      stopReason = reason;
      killTree('SIGTERM');
      killTimer = setTimeout(() => killTree('SIGKILL'), KILL_GRACE_MS);
    };

    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    const onAbort = () => stop('cancelled');
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      clearTimeout(timer);
      clearTimeout(killTimer);
      signal.removeEventListener('abort', onAbort);
    };
    child.on('error', (error) => {
      cleanup();
      reject(error);
    });
    child.on('close', (code, exitSignal) => {
      cleanup();
      const trimmed = output.length > MAX_OUTPUT_CHARS ? `${output.slice(0, MAX_OUTPUT_CHARS)}\n[output truncated]` : output;
      const status =
        stopReason === 'timeout'
          ? `timed out after ${timeoutMs / 1000}s and was stopped`
          : stopReason === 'cancelled'
            ? 'cancelled'
            : exitSignal
              ? `killed by ${exitSignal}`
              : `exit code ${code ?? 'unknown'}`;
      resolve(`${trimmed}\n[${status}]`.trimStart());
    });
  });
}

export const runCommandTool: AgentTool = {
  spec: {
    name: 'run_command',
    description:
      'Run a shell command in a directory inside the workspace. Requires user approval. Returns combined stdout and stderr.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The shell command to run.' },
        cwd: { type: 'string', description: 'Working directory relative to the workspace root. Defaults to the root.' },
      },
      required: ['command'],
    },
  },
  requiresApproval: true,
  describe(args, ctx) {
    const command = String(args.command ?? '');
    const cwd = typeof args.cwd === 'string' && args.cwd ? resolveInWorkspace(ctx.workspace, args.cwd) : ctx.workspace;
    return { tool: 'run_command', summary: `Run: ${command}`, detail: `cwd: ${cwd}` };
  },
  async run(args, ctx) {
    const command = String(args.command ?? '').trim();
    if (!command) throw new Error('A non-empty "command" argument is required.');
    const cwd = typeof args.cwd === 'string' && args.cwd ? resolveInWorkspace(ctx.workspace, args.cwd) : ctx.workspace;
    return ctx.exec(command, cwd, ctx.signal);
  },
};
