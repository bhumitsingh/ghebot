import { utilityProcess, type UtilityProcess } from 'electron';
import path from 'node:path';
import type { WorkerRequest, WorkerResponse } from './exec-worker';

interface Pending {
  resolve(output: string): void;
  reject(error: Error): void;
}

/**
 * Owns the exec worker process. Starts it on first use, routes results back to
 * callers, and fails in-flight commands (then restarts on next use) if it dies.
 */
export class ExecHost {
  private child: UtilityProcess | null = null;
  private readonly pending = new Map<string, Pending>();

  private ensureChild(): UtilityProcess {
    if (this.child) return this.child;
    const child = utilityProcess.fork(path.join(__dirname, 'exec-worker.js'), [], { serviceName: 'agent-desk-exec' });
    child.on('message', (response: WorkerResponse) => {
      const entry = this.pending.get(response.id);
      if (!entry) return;
      this.pending.delete(response.id);
      if (response.ok) entry.resolve(response.output);
      else entry.reject(new Error(response.error));
    });
    child.on('exit', (code) => {
      if (this.child === child) this.child = null;
      for (const entry of this.pending.values()) entry.reject(new Error(`The command runner stopped unexpectedly (exit code ${code}).`));
      this.pending.clear();
    });
    this.child = child;
    return child;
  }

  run = (command: string, cwd: string, signal: AbortSignal): Promise<string> => {
    if (signal.aborted) return Promise.reject(new Error('Cancelled.'));
    const child = this.ensureChild();
    const id = crypto.randomUUID();
    return new Promise<string>((resolve, reject) => {
      const onAbort = () => child.postMessage({ type: 'cancel', id } satisfies WorkerRequest);
      signal.addEventListener('abort', onAbort, { once: true });
      this.pending.set(id, {
        resolve: (output) => {
          signal.removeEventListener('abort', onAbort);
          resolve(output);
        },
        reject: (error) => {
          signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      });
      child.postMessage({ type: 'run', id, command, cwd } satisfies WorkerRequest);
    });
  };

  dispose(): void {
    this.child?.kill();
    this.child = null;
  }
}
