import { describe, expect, it } from 'vitest';
import { runShell } from '../src/main/tools/shell';

const posix = process.platform !== 'win32';

describe.runIf(posix)('runShell', () => {
  it('returns output and the exit code', async () => {
    const result = await runShell('echo out; echo err 1>&2; exit 3', '/tmp', new AbortController().signal);
    expect(result).toContain('out');
    expect(result).toContain('err');
    expect(result).toMatch(/\[exit code 3\]$/);
  });

  it('cancels promptly even when the shell has a child holding the pipes', async () => {
    const controller = new AbortController();
    const started = Date.now();
    const pending = runShell('sleep 30; echo never', '/tmp', controller.signal);
    setTimeout(() => controller.abort(), 200);
    const result = await pending;
    expect(result).toMatch(/\[cancelled\]$/);
    expect(result).not.toContain('never');
    expect(Date.now() - started).toBeLessThan(5_000);
  });

  it('stops commands that run past the timeout, including background children', async () => {
    const started = Date.now();
    const result = await runShell('sleep 30 & sleep 30; echo never', '/tmp', new AbortController().signal, 300);
    expect(result).toMatch(/timed out after 0.3s/);
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
