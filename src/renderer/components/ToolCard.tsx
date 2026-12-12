import type { ChatMessage, ToolCall } from '../../shared/types';
import { ChevronIcon } from './Icons';

/** Finds the tool result that answers a given call, if it has arrived yet. */
export function resultFor(messages: ChatMessage[], callId: string): ChatMessage | undefined {
  return messages.find((message) => message.role === 'tool' && message.toolCallId === callId);
}

/** One-line description of a tool call for its collapsed card. */
function callSummary(name: string, args: Record<string, unknown>): string {
  if (name === 'run_command') return String(args.command ?? '');
  if (name === 'web_fetch') return String(args.url ?? '');
  if (typeof args.path === 'string') return args.path;
  return '';
}

/** A collapsible card for one tool call and its result. */
export function ToolCard({ call, result }: { call: ToolCall; result?: ChatMessage }) {
  const state = result ? (result.isError ? 'failed' : 'done') : 'running';
  return (
    <details className={`tool-card tool-${state}`}>
      <summary>
        <ChevronIcon />
        <span className="tool-name">{call.name.replace(/_/g, ' ')}</span>
        <span className="tool-arg">{callSummary(call.name, call.args)}</span>
        <span className="tool-state">{state}</span>
      </summary>
      <pre>{JSON.stringify(call.args, null, 2)}</pre>
      {result && <pre className="tool-result">{result.content}</pre>}
    </details>
  );
}
