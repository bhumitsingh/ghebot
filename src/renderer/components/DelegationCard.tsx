import { HELPER_BOTS, isHelperBotId, type DelegationStatus, type HelperBotId } from '../../shared/bots';
import { describeError } from '../../shared/errors';
import type { ChatMessage, ToolCall } from '../../shared/types';
import { Avatar } from './Avatar';
import { ChevronIcon } from './Icons';
import { resultFor, ToolCard } from './ToolCard';

/** A helper run as it streams in, before its record is saved on the delegate result. */
export interface LiveDelegation {
  bot: HelperBotId;
  task: string;
  status: DelegationStatus;
  messages: ChatMessage[];
  streaming: string;
  answer?: string;
}

interface DelegationCardProps {
  call: ToolCall;
  /** The delegate tool's result, once the helper has finished. */
  result?: ChatMessage;
  live?: LiveDelegation;
}

const STATUS_LABEL: Record<DelegationStatus, string> = { running: 'working', done: 'done', failed: 'failed', stopped: 'stopped' };

/** Replaces the plain tool card for `delegate` calls (spec 6.6). */
export function DelegationCard({ call, result, live }: DelegationCardProps) {
  const record = result?.delegation;
  const bot: HelperBotId = record?.bot ?? live?.bot ?? (isHelperBotId(call.args.bot) ? call.args.bot : 'researcher');
  const info = HELPER_BOTS[bot];
  const task = record?.task ?? live?.task ?? String(call.args.task ?? '');
  // A result without a record means the call was refused before a helper started (bad bot, empty task).
  const status: DelegationStatus = record?.status ?? (result ? 'failed' : (live?.status ?? 'running'));
  const messages = record?.messages ?? live?.messages ?? [];
  const streaming = record ? '' : (live?.streaming ?? '');
  const answer = record?.answer ?? live?.answer ?? (result && !record ? result.content : '');
  const steps = messages.filter((message) => message.role === 'assistant');
  const toolCount = steps.reduce((count, message) => count + (message.toolCalls?.length ?? 0), 0);

  return (
    <details className={`delegation-card delegation-${status}`}>
      <summary>
        <Avatar seed={bot} label={info.name} look={info.avatar} size={30} defaultToBot active={status === 'running'} />
        <span className="delegation-head">
          <span className="delegation-title">
            <strong>{info.name}</strong>
            <span className={`delegation-state state-${status}`}>{STATUS_LABEL[status]}</span>
            {toolCount > 0 && <span className="muted small">{toolCount} tool {toolCount === 1 ? 'call' : 'calls'}</span>}
          </span>
          <span className="delegation-task">{task}</span>
        </span>
        <ChevronIcon />
      </summary>

      <div className="delegation-body">
        <section>
          <h4>Task</h4>
          <p className="delegation-text">{task}</p>
        </section>

        {(steps.length > 0 || streaming) && (
          <section>
            <h4>Steps</h4>
            <div className="delegation-steps">
              {steps.map((message, index) => (
                <div key={message.id} className="delegation-step">
                  {/* The last message of a finished run is the answer, shown below instead. */}
                  {message.content && !(index === steps.length - 1 && !message.toolCalls?.length && status !== 'running') && (
                    <p className="delegation-text muted">{message.content}</p>
                  )}
                  {message.toolCalls?.map((toolCall) => <ToolCard key={toolCall.id} call={toolCall} result={resultFor(messages, toolCall.id)} />)}
                </div>
              ))}
              {streaming && (
                <p className="delegation-text muted">
                  {streaming}
                  <span className="caret" />
                </p>
              )}
            </div>
          </section>
        )}

        {status !== 'running' && (
          <section>
            <h4>{status === 'done' ? 'Answer' : status === 'stopped' ? 'Stopped' : 'What went wrong'}</h4>
            <p className="delegation-text">{status === 'failed' && answer ? failureText(answer) : answer || 'No answer.'}</p>
          </section>
        )}
      </div>
    </details>
  );
}

/** Provider errors read better through the same wording as the chat's error cards. */
function failureText(answer: string): string {
  const friendly = describeError(answer);
  return friendly.kind === 'unknown' ? answer : `${friendly.title}. ${friendly.detail}`;
}
