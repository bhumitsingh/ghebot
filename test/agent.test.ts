import { access, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { executeToolCall, MAX_STEPS, runLoop, runTurn, type LoopOptions, type TurnDeps } from '../src/main/agent';
import type { ModelProvider, StreamEvent } from '../src/main/providers/types';
import { readFileTool, writeFileTool } from '../src/main/tools/files';
import { runCommandTool } from '../src/main/tools/shell';
import type { AgentEvent, ApprovalDecision, Conversation, PermissionMode, ToolCall } from '../src/shared/types';

function scriptedProvider(turns: StreamEvent[][]): ModelProvider {
  let turn = 0;
  return {
    id: 'scripted',
    async *stream() {
      for (const event of turns[Math.min(turn, turns.length - 1)]) yield event;
      turn += 1;
    },
  };
}

interface DepsOptions {
  workspace?: string;
  mode?: PermissionMode;
  denylist?: string[];
  decision?: ApprovalDecision;
  turns?: StreamEvent[][];
  events?: AgentEvent[];
}

function makeDeps(options: DepsOptions = {}) {
  const requestApproval = vi.fn().mockResolvedValue(options.decision ?? 'deny');
  const exec = vi.fn().mockResolvedValue('ran\n[exit code 0]');
  const deps: TurnDeps = {
    provider: scriptedProvider(options.turns ?? []),
    settings: {
      provider: { providerId: 'nvidia-nim', baseUrl: 'http://unused', model: 'm' },
      workspace: options.workspace ?? os.tmpdir(),
      systemPrompt: '',
      permissions: { mode: options.mode ?? 'ask', denylist: options.denylist ?? [] },
      profile: { name: '' },
      delegation: false,
      general: { appearance: 'system', spellcheck: true, hardwareAcceleration: true, reactions: true, artifacts: true },
      autoReview: [],
      connections: [],
    },
    tools: [readFileTool, writeFileTool, runCommandTool],
    grants: new Set(),
    exec,
    requestApproval,
    emit: (event) => options.events?.push(event),
  };
  return { deps, requestApproval, exec };
}

const signal = () => new AbortController().signal;
const tempWorkspace = () => mkdtemp(path.join(os.tmpdir(), 'agent-test-'));
const exists = (file: string) => access(file).then(() => true, () => false);

function conversation(): Conversation {
  return { id: 'c', title: 'New chat', createdAt: 0, updatedAt: 0, messages: [{ id: 'u', role: 'user', content: 'go' }] };
}

describe('executeToolCall', () => {
  it('reports unknown tools as errors the model can read', async () => {
    const { deps } = makeDeps();
    const result = await executeToolCall({ id: '1', name: 'nope', args: {} }, deps, signal());
    expect(result).toEqual({ content: 'Unknown tool "nope".', isError: true });
  });

  it('never runs write_file when the user denies approval', async () => {
    const workspace = await tempWorkspace();
    const { deps, requestApproval } = makeDeps({ workspace, decision: 'deny' });
    const call: ToolCall = { id: '1', name: 'write_file', args: { path: 'out.txt', content: 'x' } };
    const result = await executeToolCall(call, deps, signal());
    expect(requestApproval).toHaveBeenCalledOnce();
    expect(requestApproval.mock.calls[0][0]).toMatchObject({ tool: 'write_file', scopeLabel: 'all file writes' });
    expect(result.isError).toBe(true);
    expect(await exists(path.join(workspace, 'out.txt'))).toBe(false);
  });

  it('reads files without asking for approval', async () => {
    const workspace = await tempWorkspace();
    await writeFile(path.join(workspace, 'a.txt'), 'hello');
    const { deps, requestApproval } = makeDeps({ workspace });
    const result = await executeToolCall({ id: '1', name: 'read_file', args: { path: 'a.txt' } }, deps, signal());
    expect(result).toEqual({ content: 'hello', isError: false });
    expect(requestApproval).not.toHaveBeenCalled();
  });

  it('remembers "Allow for this chat" and stops asking for the same scope', async () => {
    const workspace = await tempWorkspace();
    const { deps, requestApproval } = makeDeps({ workspace, decision: 'session' });
    await executeToolCall({ id: '1', name: 'write_file', args: { path: 'a.txt', content: '1' } }, deps, signal());
    await executeToolCall({ id: '2', name: 'write_file', args: { path: 'b.txt', content: '2' } }, deps, signal());
    expect(requestApproval).toHaveBeenCalledOnce();
    expect(deps.grants.has('write_file')).toBe(true);
    expect(await exists(path.join(workspace, 'b.txt'))).toBe(true);
  });

  it('asks again after "Allow once"', async () => {
    const workspace = await tempWorkspace();
    const { deps, requestApproval } = makeDeps({ workspace, decision: 'once' });
    await executeToolCall({ id: '1', name: 'write_file', args: { path: 'a.txt', content: '1' } }, deps, signal());
    await executeToolCall({ id: '2', name: 'write_file', args: { path: 'b.txt', content: '2' } }, deps, signal());
    expect(requestApproval).toHaveBeenCalledTimes(2);
  });

  it('runs approved commands through the injected exec function', async () => {
    const workspace = await tempWorkspace();
    const { deps, exec } = makeDeps({ workspace, decision: 'once' });
    const result = await executeToolCall({ id: '1', name: 'run_command', args: { command: 'npm test' } }, deps, signal());
    expect(result.isError).toBe(false);
    expect(exec).toHaveBeenCalledWith('npm test', workspace, expect.anything());
  });

  it('refuses denylisted commands without asking or running them', async () => {
    const { deps, requestApproval, exec } = makeDeps({ decision: 'once' });
    const result = await executeToolCall({ id: '1', name: 'run_command', args: { command: 'sudo rm -rf /tmp/x' } }, deps, signal());
    expect(result.isError).toBe(true);
    expect(requestApproval).not.toHaveBeenCalled();
    expect(exec).not.toHaveBeenCalled();
  });

  it('refuses writes in read-only mode without asking', async () => {
    const workspace = await tempWorkspace();
    const { deps, requestApproval } = makeDeps({ workspace, mode: 'read-only', decision: 'once' });
    const result = await executeToolCall({ id: '1', name: 'write_file', args: { path: 'a.txt', content: '1' } }, deps, signal());
    expect(result.content).toMatch(/read-only/);
    expect(requestApproval).not.toHaveBeenCalled();
    expect(await exists(path.join(workspace, 'a.txt'))).toBe(false);
  });

  it('writes without asking in auto-edit mode', async () => {
    const workspace = await tempWorkspace();
    const { deps, requestApproval } = makeDeps({ workspace, mode: 'auto-edit' });
    const result = await executeToolCall({ id: '1', name: 'write_file', args: { path: 'a.txt', content: '1' } }, deps, signal());
    expect(result.isError).toBe(false);
    expect(requestApproval).not.toHaveBeenCalled();
  });
});

describe('runTurn', () => {
  it('streams text and stops when the model makes no tool calls', async () => {
    const events: AgentEvent[] = [];
    const { deps } = makeDeps({ events, turns: [[{ type: 'text', delta: 'Hi' }, { type: 'done' }]] });
    const conv = conversation();
    await runTurn(conv, deps, signal());
    expect(conv.messages.at(-1)).toMatchObject({ role: 'assistant', content: 'Hi' });
    expect(events.map((event) => event.type)).toEqual(['text', 'message']);
  });

  it('stops with an error after MAX_STEPS tool rounds', async () => {
    const loop: StreamEvent[] = [{ type: 'tool_call', call: { id: 'x', name: 'missing', args: {} } }, { type: 'done' }];
    const events: AgentEvent[] = [];
    const { deps } = makeDeps({ events, turns: [loop] });
    await runTurn(conversation(), deps, signal());
    expect(events.at(-1)).toMatchObject({ type: 'error' });
    expect(events.filter((event) => event.type === 'message')).toHaveLength(MAX_STEPS * 2);
  });
});

describe('runLoop', () => {
  const options = (overrides: Partial<LoopOptions> = {}): LoopOptions => ({
    system: 'sys',
    messages: [{ id: 'u', role: 'user', content: 'go' }],
    tools: [readFileTool],
    maxSteps: 3,
    onText: () => {},
    onMessage: () => {},
    ...overrides,
  });

  it('returns the final answer when the model stops calling tools', async () => {
    const { deps } = makeDeps({ turns: [[{ type: 'text', delta: 'All done' }, { type: 'done' }]] });
    expect(await runLoop(options(), deps, signal())).toEqual({ status: 'done', text: 'All done' });
  });

  it('reports the step limit with the last text produced', async () => {
    const turn: StreamEvent[] = [{ type: 'text', delta: 'still looking' }, { type: 'tool_call', call: { id: 'x', name: 'missing', args: {} } }, { type: 'done' }];
    const { deps } = makeDeps({ turns: [turn] });
    const messages: LoopOptions['messages'] = [{ id: 'u', role: 'user', content: 'go' }];
    const result = await runLoop(options({ messages }), deps, signal());
    expect(result).toEqual({ status: 'step-limit', text: 'still looking' });
    expect(messages).toHaveLength(1 + 3 * 2);
  });

  it('stops before the next step once the signal aborts', async () => {
    const controller = new AbortController();
    controller.abort();
    const { deps } = makeDeps({ turns: [[{ type: 'text', delta: 'x' }, { type: 'done' }]] });
    expect(await runLoop(options(), deps, controller.signal)).toEqual({ status: 'stopped', text: '' });
  });

  it('uses its own system prompt and history, not the deps settings', async () => {
    const seen: { system: string; count: number }[] = [];
    const { deps } = makeDeps();
    deps.provider = {
      id: 'spy',
      async *stream(request) {
        seen.push({ system: request.system, count: request.messages.length });
        yield { type: 'text', delta: 'ok' };
        yield { type: 'done' };
      },
    };
    await runLoop(options({ system: 'bot prompt' }), deps, signal());
    expect(seen).toEqual([{ system: 'bot prompt', count: 1 }]);
  });

  it('refuses a tool that exists but was not given to this agent', async () => {
    const workspace = await tempWorkspace();
    const turn: StreamEvent[] = [{ type: 'tool_call', call: { id: 'w', name: 'write_file', args: { path: 'x.txt', content: 'x' } } }, { type: 'done' }];
    const { deps, requestApproval } = makeDeps({ workspace, decision: 'once', turns: [turn, [{ type: 'text', delta: 'ok' }, { type: 'done' }]] });
    const messages: LoopOptions['messages'] = [{ id: 'u', role: 'user', content: 'go' }];
    await runLoop(options({ messages, tools: [readFileTool] }), deps, signal());
    expect(messages.find((message) => message.role === 'tool')).toMatchObject({ content: 'Unknown tool "write_file".', isError: true });
    expect(requestApproval).not.toHaveBeenCalled();
    expect(await exists(path.join(workspace, 'x.txt'))).toBe(false);
  });
});
