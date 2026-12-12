import { useEffect, useRef } from 'react';
import type { AvatarStyle, ChatMessage, ConversationPatch } from '../../shared/types';
import { Avatar } from './Avatar';
import { DelegationCard, type LiveDelegation } from './DelegationCard';
import { ErrorCard } from './ErrorCard';
import { IdentityCard } from './IdentityCard';
import { resultFor, ToolCard } from './ToolCard';

interface ChatViewProps {
  conversationId: string | null;
  title: string;
  messages: ChatMessage[];
  streaming: string;
  running: boolean;
  error: string | null;
  /** Shown on the user's own messages. */
  userName: string;
  chatAvatar?: AvatarStyle;
  userAvatar?: AvatarStyle;
  onRetry(): void;
  onFixKey(): void;
  onOpenSettings(): void;
  onUndo(patch: ConversationPatch): void;
  /** Helper runs in progress, by delegate call id. */
  delegations: Record<string, LiveDelegation>;
}

const AVATAR_SIZE = 28;

export function ChatView({ conversationId, title, messages, streaming, running, error, userName, chatAvatar, userAvatar: userLook, onRetry, onFixKey, onOpenSettings, onUndo, delegations }: ChatViewProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, streaming, error, delegations]);

  const visible = messages.filter((message) => message.role !== 'tool');
  const empty = visible.length === 0 && !running && !streaming;
  // The assistant wears the chat's avatar, the user their own initial.
  const assistantAvatar = <Avatar seed={conversationId ?? 'agent'} label={title} look={chatAvatar} size={AVATAR_SIZE} defaultToBot />;
  const workingAvatar = <Avatar seed={conversationId ?? 'agent'} label={title} look={chatAvatar} size={AVATAR_SIZE} defaultToBot active />;
  const userAvatar = <Avatar seed="user" label={userName} look={userLook} size={AVATAR_SIZE} shape="circle" />;
  const spacer = <span className="avatar-spacer" style={{ width: AVATAR_SIZE }} />;
  // Only the first message in a run from the same side shows its avatar.
  const startsRun = (index: number) => index === 0 || visible[index - 1].role !== visible[index].role;

  return (
    <div className="chat-scroll">
      <div className="chat-column">
        {empty && !error && (
          <div className="empty-state">
            {conversationId && <Avatar seed={conversationId} label={title} look={chatAvatar} size={64} defaultToBot />}
            <h2>What can I do for you?</h2>
            <p>Ask a question, or have it read and edit files, run commands, or fetch a page. Changes ask for your approval first.</p>
          </div>
        )}

        {visible.map((message, index) =>
          message.role === 'user' ? (
            <div key={message.id} className="msg-row msg-row-user">
              {startsRun(index) ? userAvatar : spacer}
              <div className="msg msg-user">
                <div className="msg-bubble">{message.content}</div>
              </div>
            </div>
          ) : (
            <div key={message.id} className="msg-row">
              {startsRun(index) ? assistantAvatar : spacer}
              <div className="msg msg-assistant">
              {message.content && <div className="msg-text">{message.content}</div>}
              {message.toolCalls?.map((call) => {
                const result = resultFor(messages, call.id);
                if (call.name === 'update_identity') return <IdentityCard key={call.id} result={result} onUndo={onUndo} />;
                if (call.name === 'delegate') return <DelegationCard key={call.id} call={call} result={result} live={delegations[call.id]} />;
                return <ToolCard key={call.id} call={call} result={result} />;
              })}
              </div>
            </div>
          ),
        )}

        {(streaming || (running && !streaming)) && (
          <div className="msg-row">
            {visible.at(-1)?.role === 'assistant' ? spacer : workingAvatar}
            <div className="msg msg-assistant">
              {streaming ? <div className="msg-text">{streaming}<span className="caret" /></div> : <div className="thinking"><span /><span /><span /></div>}
            </div>
          </div>
        )}

        {error && <ErrorCard key={error} message={error} onRetry={onRetry} onFixKey={onFixKey} onOpenSettings={onOpenSettings} />}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
