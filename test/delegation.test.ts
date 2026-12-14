import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { MAX_STEPS, runTurn, type TurnDeps } from '../src/main/agent';
import { capAnswer, createDelegateTool, delegationPrompt, MAX_DELEGATION_RESULT_CHARS } from '../src/main/agents/delegate';
import { BOT_PRESETS } from '../src/main/agents/presets';
import { botTools, runBot } from '../src/main/agents/run-bot';
import type { ModelProvider, StreamEvent, StreamRequest } from '../src/main/providers/types';
import { ALL_TOOLS } from '../src/main/tools';
import { createIdentityTool } from '../src/main/tools/identity';
import type { AgentEvent, ApprovalDecision, ChatMessage, Conversation } from '../src/shared/types';

/** A provider that answers by looking at each request: scripted per system prompt, so lead and helper can differ. */
function routedProvider(route: (request: StreamRequest, call: number) => StreamEvent[]) {
  const requests: StreamRequest[] = [];
  const provider: ModelProvider = {
    id: 'routed',
    async *stream(request) {
      requests.push({ ...request, messages: [...request.messages] });
      for (const event of route(request, requests.length - 1)) {
        if (event.type === 'text' && event.delta === '__THROW__') throw new Error('Model request failed (503): overloaded');
        yield event;
      }
    },
  };
  return { provider, requests };
}

const say = (text: string): StreamEvent[] => [{ type: 'text', delta: text }, { type: 'done' }];
const call = (id: string, name: string, args: Record<string, unknown>): StreamEvent[] => [{ type: 'tool_call', call: { id, name, args } }, { type: 'done' }];
const isHelper = (request: StreamRequest) => request.system.startsWith('You are the ');
const lastMessage = (request: StreamRequest) => request.messages.at(-1)!;

function setup(provider: ModelProvider, options: { workspace?: string; decision?: ApprovalDecision; events?: AgentEvent[] } = {}) {
  const requestApproval = vi.fn().mockResolvedValue(options.decision ?? 'deny');
  const events = options.events ?? [];
  const conversation: Conversation = { id: 'c', title: 'New chat', createdAt: 0, updatedAt: 0, messages: [{ id: 'u', role: 'user', content: 'go' }] };
  const identityTool = createIdentityTool('c', { get: async () => conversation, update: async () => null }, () => {});
  const delegateTool = createDelegateTool({ lead: () => deps, emit: (event) => events.push({ ...event, conversationId: 'c' } as AgentEvent) });
  const deps: TurnDeps = {
    provider,
    settings: {
      provider: { providerId: 'nvidia-nim', baseUrl: '', model: 'm' },
      workspace: options.workspace ?? os.tmpdir(),
      systemPrompt: 'LEAD',
      permissions: { mode: 'ask', denylist: [] },
      profile: { name: '' },
      delegation: true,
      general: { appearance: 'system', spellcheck: true, hardwareAcceleration: true, reactions: true, artifacts: true },
      autoReview: [],
      connections: [],
    },
    tools: [...ALL_TOOLS, identityTool, delegateTool],
    grants: new Set(),
    exec: vi.fn().mockResolvedValue('ran\n[exit code 0]'),
    requestApproval,
    emit: (event) => events.push(event),
  };
  return { deps, conversation, requestApproval, events };
}

const toolResult = (conversation: Conversation, callId: string) => conversation.messages.find((message) => message.role === 'tool' && message.toolCallId === callId);

describe('bot tools', () => {
  it('gives each bot only its allowlist, intersected with the lead’s tools', () => {
    const names = (id: keyof typeof BOT_PRESETS) => botTools(BOT_PRESETS[id], ALL_TOOLS).map((tool) => tool.spec.name).sort();
    expect(names('researcher')).toEqual(['list_files', 'read_file', 'web_fetch']);
    expect(names('coder')).toEqual(['list_files', 'read_file', 'run_command', 'write_file']);
    expect(names('reviewer')).toEqual(['list_files', 'read_file', 'run_command']);
    // A lead without web_fetch cannot give it to the researcher.
    expect(botTools(BOT_PRESETS.researcher, ALL_TOOLS.filter((tool) => tool.spec.name !== 'web_fetch')).map((tool) => tool.spec.name)).not.toContain('web_fetch');
  });

  it('never gives a bot delegate or update_identity, even if its definition lists them', () => {
    const { deps } = setup(routedProvider(() => say('x')).provider);
    const greedy = { ...BOT_PRESETS.coder, tools: ['delegate', 'update_identity', 'read_file'] };
    expect(botTools(greedy, deps.tools).map((tool) => tool.spec.name)).toEqual(['read_file']);
  });
});

describe('delegation', () => {
  it('sends each helper only its allowlisted tools, its own prompt, and only the task', async () => {
    const { provider, requests } = routedProvider((request) => {
      if (isHelper(request)) return say('Found 3 files.');
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'researcher', task: 'Count the files' });
    });
    const { deps, conversation } = setup(provider);
    await runTurn(conversation, deps, new AbortController().signal);

    const helper = requests.find(isHelper)!;
    expect(helper.tools.map((tool) => tool.name).sort()).toEqual(['list_files', 'read_file', 'web_fetch']);
    expect(helper.system).toContain('You are the Researcher');
    expect(helper.messages).toEqual([expect.objectContaining({ role: 'user', content: 'Count the files' })]);
    expect(toolResult(conversation, 'd1')).toMatchObject({ content: 'Found 3 files.', isError: false });
  });

  it('keeps the helper’s messages out of the lead’s history', async () => {
    const { provider, requests } = routedProvider((request) => {
      if (isHelper(request)) return request.messages.length === 1 ? call('h1', 'list_files', {}) : say('SECRET-HELPER-ANSWER');
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'researcher', task: 't' });
    });
    const { deps, conversation } = setup(provider);
    await runTurn(conversation, deps, new AbortController().signal);

    const leadFollowUp = requests.filter((request) => !isHelper(request)).at(-1)!;
    expect(leadFollowUp.messages.map((message) => message.toolCallId ?? message.role)).toEqual(['user', 'assistant', 'd1']);
    expect(JSON.stringify(leadFollowUp.messages.map(({ delegation: _d, ...rest }) => rest))).not.toContain('h1');
    // The helper's run is stored on the result for the card.
    const record = toolResult(conversation, 'd1')!.delegation!;
    expect(record).toMatchObject({ bot: 'researcher', task: 't', status: 'done', answer: 'SECRET-HELPER-ANSWER' });
    expect(record.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
  });

  it('refuses nested delegation: helpers never see the delegate tool', async () => {
    const { provider, requests } = routedProvider((request) => {
      if (isHelper(request)) return request.messages.length === 1 ? call('n', 'delegate', { bot: 'coder', task: 'x' }) : say('ok');
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'researcher', task: 't' });
    });
    const { deps, conversation } = setup(provider);
    await runTurn(conversation, deps, new AbortController().signal);
    const helperRequests = requests.filter(isHelper);
    expect(helperRequests.every((request) => !request.tools.some((tool) => tool.name === 'delegate'))).toBe(true);
    const nested = toolResult(conversation, 'd1')!.delegation!.messages.find((message) => message.toolCallId === 'n');
    expect(nested).toMatchObject({ content: 'Unknown tool "delegate".', isError: true });
    expect(helperRequests).toHaveLength(2);
  });

  it('ends a helper at its step limit with an error result, and the lead carries on', async () => {
    let helperCalls = 0;
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) {
        helperCalls += 1;
        return [{ type: 'text', delta: `looking ${helperCalls}` }, ...call(`h${helperCalls}`, 'list_files', {})];
      }
      return lastMessage(request).role === 'tool' ? say('Lead finished anyway') : call('d1', 'delegate', { bot: 'reviewer', task: 't' });
    });
    const events: AgentEvent[] = [];
    const { deps, conversation } = setup(provider, { events });
    await runTurn(conversation, deps, new AbortController().signal);
    expect(helperCalls).toBe(Math.min(BOT_PRESETS.reviewer.maxSteps, MAX_STEPS));
    expect(toolResult(conversation, 'd1')).toMatchObject({ isError: true, delegation: { status: 'failed' } });
    expect(toolResult(conversation, 'd1')!.content).toContain('used all 8 steps');
    expect(toolResult(conversation, 'd1')!.content).toContain('looking 8');
    expect(conversation.messages.at(-1)).toMatchObject({ role: 'assistant', content: 'Lead finished anyway' });
    expect(events.some((event) => event.type === 'error')).toBe(false);
  });

  it('turns a helper’s provider error into a result for the lead, not a chat error', async () => {
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) return say('__THROW__');
      return lastMessage(request).role === 'tool' ? say('Handled') : call('d1', 'delegate', { bot: 'researcher', task: 't' });
    });
    const events: AgentEvent[] = [];
    const { deps, conversation } = setup(provider, { events });
    await runTurn(conversation, deps, new AbortController().signal);
    expect(toolResult(conversation, 'd1')).toMatchObject({ isError: true, delegation: { status: 'failed', answer: 'Model request failed (503): overloaded' } });
    expect(conversation.messages.at(-1)!.content).toBe('Handled');
    expect(events.find((event) => event.type === 'delegation-end')).toMatchObject({ status: 'failed' });
  });

  it('names the helper in approval prompts, and a denial goes back to the helper, which carries on', async () => {
    const workspace = await mkdtemp(path.join(os.tmpdir(), 'delegate-'));
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) {
        return request.messages.length === 1 ? call('w', 'write_file', { path: 'x.txt', content: 'x' }) : say(`saw: ${lastMessage(request).content}`);
      }
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'coder', task: 't' });
    });
    const { deps, conversation, requestApproval } = setup(provider, { workspace, decision: 'deny' });
    await runTurn(conversation, deps, new AbortController().signal);
    expect(requestApproval).toHaveBeenCalledOnce();
    expect(requestApproval.mock.calls[0][0]).toMatchObject({ tool: 'write_file', agent: 'Coder' });
    expect(toolResult(conversation, 'd1')).toMatchObject({ content: 'saw: The user denied this action.', isError: false });
  });

  it('runs the reviewer’s read-only commands without asking, and refuses the rest', async () => {
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) {
        if (request.messages.length === 1) return [...call('c1', 'run_command', { command: 'git status' }).slice(0, 1), ...call('c2', 'run_command', { command: 'npm install x' })];
        return say('reviewed');
      }
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'reviewer', task: 't' });
    });
    const { deps, conversation, requestApproval } = setup(provider, { decision: 'once' });
    await runTurn(conversation, deps, new AbortController().signal);
    const helperMessages = toolResult(conversation, 'd1')!.delegation!.messages;
    expect(helperMessages.find((message) => message.toolCallId === 'c1')).toMatchObject({ isError: false });
    expect(helperMessages.find((message) => message.toolCallId === 'c2')!.content).toContain('Only read-only commands');
    expect(requestApproval).not.toHaveBeenCalled();
    expect(deps.exec).toHaveBeenCalledOnce();
  });

  it('keeps one command grant per bot', async () => {
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) return request.messages.length === 1 ? call('c', 'run_command', { command: 'npm test' }) : say('ok');
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'coder', task: 't' });
    });
    const { deps, conversation } = setup(provider, { decision: 'session' });
    await runTurn(conversation, deps, new AbortController().signal);
    expect([...deps.grants]).toEqual(['coder:run_command:npm']);
  });

  it('stops the helper when the chat is stopped', async () => {
    const controller = new AbortController();
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) {
        controller.abort();
        return call('h', 'list_files', {});
      }
      return call('d1', 'delegate', { bot: 'researcher', task: 't' });
    });
    const events: AgentEvent[] = [];
    const { deps, conversation } = setup(provider, { events });
    await runTurn(conversation, deps, controller.signal);
    expect(events.find((event) => event.type === 'delegation-end')).toMatchObject({ status: 'stopped' });
    expect(toolResult(conversation, 'd1')).toMatchObject({ isError: true, delegation: { status: 'stopped' } });
  });

  it('caps the answer the lead reads but keeps the full one on the record', async () => {
    const long = 'x'.repeat(MAX_DELEGATION_RESULT_CHARS + 500);
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) return say(long);
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'researcher', task: 't' });
    });
    const { deps, conversation } = setup(provider);
    await runTurn(conversation, deps, new AbortController().signal);
    const result = toolResult(conversation, 'd1')!;
    expect(result.content.length).toBeLessThan(MAX_DELEGATION_RESULT_CHARS + 200);
    expect(result.content).toContain('Shortened');
    expect(result.delegation!.answer).toBe(long);
    expect(capAnswer('short')).toBe('short');
  });

  it('runs one helper at a time and rejects bad arguments', async () => {
    const { provider } = routedProvider(() => say('x'));
    const { deps } = setup(provider);
    const tool = deps.tools.find((item) => item.spec.name === 'delegate')!;
    const ctx = { workspace: '/tmp', signal: new AbortController().signal, exec: async () => '' };
    await expect(tool.run({ bot: 'janitor', task: 'x' }, ctx)).rejects.toThrow('Use one of: researcher, coder, reviewer');
    await expect(tool.run({ bot: 'coder', task: '  ' }, ctx)).rejects.toThrow('empty');

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    deps.provider = { id: 'slow', async *stream() { await gate; yield { type: 'text', delta: 'done' }; yield { type: 'done' }; } };
    const first = tool.run({ bot: 'researcher', task: 'a' }, ctx);
    await expect(tool.run({ bot: 'researcher', task: 'b' }, ctx)).rejects.toThrow('already working');
    release();
    await expect(first).resolves.toMatchObject({ content: 'done' });
  });

  it('emits start, progress and end events keyed by the delegate call', async () => {
    const workspace = await mkdtemp(path.join(os.tmpdir(), 'delegate-'));
    await writeFile(path.join(workspace, 'a.txt'), 'hello');
    const { provider } = routedProvider((request) => {
      if (isHelper(request)) return request.messages.length === 1 ? call('h', 'read_file', { path: 'a.txt' }) : say('It says hello');
      return lastMessage(request).role === 'tool' ? say('Done') : call('d1', 'delegate', { bot: 'researcher', task: 'Read a.txt' });
    });
    const events: AgentEvent[] = [];
    const { deps, conversation } = setup(provider, { workspace, events });
    await runTurn(conversation, deps, new AbortController().signal);
    const kinds = events.filter((event) => event.type.startsWith('delegation')).map((event) => (event.type === 'delegation-event' ? `${event.type}:${event.event.type}` : event.type));
    expect(kinds[0]).toBe('delegation-start');
    expect(kinds.at(-1)).toBe('delegation-end');
    expect(kinds).toContain('delegation-event:message');
    expect(kinds).toContain('delegation-event:text');
    expect(events.filter((event) => 'callId' in event).every((event) => (event as { callId: string }).callId === 'd1')).toBe(true);
  });

  it('describes the bots in the lead’s prompt', () => {
    const prompt = delegationPrompt();
    for (const name of ['researcher', 'coder', 'reviewer']) expect(prompt).toContain(`- ${name}`);
    expect(prompt).toContain('self-contained');
  });

  it('runBot works on its own as well', async () => {
    const { provider } = routedProvider(() => say('direct'));
    const { deps } = setup(provider);
    const seen: ChatMessage[] = [];
    const result = await runBot(BOT_PRESETS.researcher, 'task', deps, new AbortController().signal, { onText: () => {}, onMessage: (message) => seen.push(message) });
    expect(result).toMatchObject({ status: 'done', text: 'direct' });
    expect(seen).toHaveLength(1);
  });
});
