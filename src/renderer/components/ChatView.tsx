import { useEffect, useRef } from 'react';
import type { AvatarStyle, ChatMessage, ConversationPatch } from '../../shared/types';
import { Avatar } from './Avatar';
import { DelegationCard, type LiveDelegation } from './DelegationCard';
import { ErrorCard } from './ErrorCard';
import { USE_CASE_SECTION_ORDER, USE_CASE_SECTIONS, USE_CASES, type UseCase } from '../../shared/useCases';
import { IdentityCard } from './IdentityCard';
import { resultFor, ToolCard } from './ToolCard';
import { ArtifactCard, type ArtifactSelection } from './Artifacts';
import type { Artifact } from '../../shared/artifacts';
import type { ApprovalDecision, ApprovalRequest } from '../../shared/types';
import { ApprovalRow } from './ApprovalRow';

interface ChatViewProps {
  /** Starts the chosen use case in this bot: name, job, and a starter prompt in the composer. */
  onUseCase(useCase: UseCase): void;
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
  /** Every artifact in this chat, for the artifact cards. */
  artifacts: Artifact[];
  onOpenArtifact(selection: ArtifactSelection): void;
  /** An approval from this bot, shown at the end of the chat. */
  approval?: ApprovalRequest;
  /** How many approvals this bot has waiting, the shown one included. */
  approvalsWaiting: number;
  onApproval(decision: ApprovalDecision): void;
}

const AVATAR_SIZE = 28;

export function ChatView({ onUseCase, conversationId, title, messages, streaming, running, error, userName, chatAvatar, userAvatar: userLook, onRetry, onFixKey, onOpenSettings, onUndo, delegations, artifacts, onOpenArtifact, approval, approvalsWaiting, onApproval }: ChatViewProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, streaming, error, delegations, approval]);

  // Tool results show inside their cards. A turn that only reacted with an emoji has nothing to show.
  const onlyReacted = (message: ChatMessage) => !message.content && Boolean(message.toolCalls?.length) && message.toolCalls!.every((call) => call.name === 'react');
  const visible = messages.filter((message) => message.role !== 'tool' && !onlyReacted(message));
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
            <div className="use-cases">
              {USE_CASE_SECTION_ORDER.map((section) => (
                <section key={section}>
                  <h3>{USE_CASE_SECTIONS[section]}</h3>
                  <div className="use-case-grid">
                    {USE_CASES.filter((useCase) => useCase.section === section).map((useCase) => (
                      <button key={useCase.id} type="button" className="use-case" onClick={() => onUseCase(useCase)} title={useCase.summary}>
                        <strong>{useCase.title}</strong>
                        <span>{useCase.summary}</span>
                        {useCase.needsApps && <em>Needs {useCase.needsApps.join(', ')}</em>}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}

        {visible.map((message, index) =>
          message.role === 'user' ? (
            <div key={message.id} className="msg-row msg-row-user">
              {startsRun(index) ? userAvatar : spacer}
              <div className="msg msg-user">
                <div className="msg-bubble">{message.content}</div>
                {message.reaction && (
                  <span className="msg-reaction" title={`${title} reacted`}>
                    {message.reaction}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div key={message.id} className="msg-row">
              {startsRun(index) ? assistantAvatar : spacer}
              <div className="msg msg-assistant">
              {message.content && <div className="msg-text">{message.content}</div>}
              {message.toolCalls?.map((call) => {
                const result = resultFor(messages, call.id);
                if (call.name === 'react') return null;
                if (call.name === 'artifact') return <ArtifactCard key={call.id} call={call} result={result} artifacts={artifacts} onOpen={onOpenArtifact} />;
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

        {approval && <ApprovalRow key={approval.id} request={approval} waiting={approvalsWaiting} onAnswer={onApproval} />}
        {error && <ErrorCard key={error} message={error} onRetry={onRetry} onFixKey={onFixKey} onOpenSettings={onOpenSettings} />}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
