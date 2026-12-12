/**
 * Runs in an Electron utility process (see exec-host.ts). Shell commands execute
 * here, so a hung or crashing command cannot block or take down the main process.
 */
import { runShell } from './tools/shell';

export type WorkerRequest = { type: 'run'; id: string; command: string; cwd: string } | { type: 'cancel'; id: string };
export type WorkerResponse = { id: string; ok: true; output: string } | { id: string; ok: false; error: string };

const running = new Map<string, AbortController>();
const port = process.parentPort;

port.on('message', (event: { data: WorkerRequest }) => {
  const request = event.data;
  if (request.type === 'cancel') {
    running.get(request.id)?.abort();
    return;
  }
  const controller = new AbortController();
  running.set(request.id, controller);
  runShell(request.command, request.cwd, controller.signal)
    .then((output) => port.postMessage({ id: request.id, ok: true, output } satisfies WorkerResponse))
    .catch((error: unknown) =>
      port.postMessage({ id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) } satisfies WorkerResponse),
    )
    .finally(() => running.delete(request.id));
});
