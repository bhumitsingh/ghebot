import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentEvent,
  ApprovalDecision,
  ApprovalRequest,
  ChatMessage,
  ConversationPatch,
  ConversationSummary,
  PublicSettings,
  SettingsUpdate,
} from '../shared/types';
import { ApprovalDialog } from './components/ApprovalDialog';
import { ChatView } from './components/ChatView';
import { CustomizePanel, type CustomizeTarget } from './components/CustomizePanel';
import { Composer } from './components/Composer';
import { KeySetupDialog } from './components/KeySetupDialog';
import { describeError } from '../shared/errors';
import { presetFor } from '../shared/providers';
import type { UseCase } from '../shared/useCases';
import type { BotSection } from '../shared/sections';
import type { LiveDelegation } from './components/DelegationCard';
import { SettingsWindow, type SettingsPane } from './components/SettingsWindow';
import { NewBotDialog, type NewBotInput } from './components/NewBotDialog';
import { BotHub } from './components/BotHub';
import { AuthScreen } from './components/AuthScreen';
import type { AuthState } from '../shared/auth';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { TabStrip, type MainView } from './components/TabStrip';
import { routeApprovals } from './approvals';
import { ArtifactPanel, type ArtifactSelection } from './components/Artifacts';
import { collectArtifacts, ARTIFACT_KIND_LABELS, type ArtifactKind, type LibraryItem } from '../shared/artifacts';
import { Library, MAKE_PROMPTS, markArtifactOpened } from './components/Library';
import { useVoice } from './useVoice';

const ONBOARDED_KEY = 'agent-desk.onboarded';

/**
 * Whether to ask for a key. Hosted providers always need one. A generic OpenAI-compatible
 * server may be local and keyless, so it is only asked about once, or never when sending.
 */
function needsKey(settings: PublicSettings, sending = false): boolean {
  if (settings.provider.hasApiKey) return false;
  if (!presetFor(settings.provider.providerId)?.keyOptional) return true;
  return !sending && localStorage.getItem(ONBOARDED_KEY) !== '1';
}

export function App() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [sections, setSections] = useState<BotSection[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState('');
  /** Chats with a turn in progress. A chat keeps running while you look at another one. */
  const [runningIds, setRunningIds] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [showSettings, setShowSettings] = useState<SettingsPane | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [customizing, setCustomizing] = useState<'chat' | 'profile' | null>(null);
  /** Helper runs in the open chat, by delegate call id. Cleared when switching chats; finished runs are read from the saved result. */
  const [delegations, setDelegations] = useState<Record<string, LiveDelegation>>({});
  const [creatingBot, setCreatingBot] = useState(false);
  /** Which main view is on screen. Settings opens as a window over it. */
  const [view, setView] = useState<MainView>('chat');
  /** The artifact open in the side panel, if any. It shares the right-hand column with the customise panel. */
  const [artifactView, setArtifactView] = useState<ArtifactSelection | null>(null);
  const [keySetup, setKeySetup] = useState<'welcome' | 'missing' | 'rejected' | null>(null);
  const [appInfo, setAppInfo] = useState({ platform: 'linux', userName: 'You' });
  /** null until the session is checked. Until someone is signed in, only the sign-in screen shows. */
  const [authState, setAuthState] = useState<AuthState | null>(null);
  const activeRef = useRef<string | null>(null);
  activeRef.current = activeId;

  const setRunning = useCallback((id: string, running: boolean) => {
    setRunningIds((current) => {
      const next = new Set(current);
      if (running) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const refreshList = useCallback(async () => {
    setConversations(await window.agent.listConversations());
  }, []);

  const openConversation = useCallback(async (id: string) => {
    const conversation = await window.agent.getConversation(id);
    setActiveId(id);
    setMessages(conversation?.messages ?? []);
    setDelegations({});
    setArtifactView(null);
    setStreaming('');
    setError(null);
  }, []);

  const newChat = useCallback(async () => {
    const conversation = await window.agent.createConversation();
    await refreshList();
    await openConversation(conversation.id);
  }, [openConversation, refreshList]);

  // Initial load. The ref keeps React StrictMode's double effect run from creating two chats.
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void (async () => {
      setAppInfo(await window.agent.getAppInfo());
      setAuthState(await window.agent.getAuthState());
      setSections(await window.agent.listSections());
      const loadedSettings = await window.agent.getSettings();
      setSettings(loadedSettings);
      if (needsKey(loadedSettings)) setKeySetup('welcome');
      const list = await window.agent.listConversations();
      setConversations(list);
      if (list.length) await openConversation(list[0].id);
      else await newChat();
    })();
  }, [newChat, openConversation]);

  // Agent events stream in while a turn runs.
  useEffect(() => {
    return window.agent.onEvent((event: AgentEvent) => {
      if (event.type === 'done') {
        setRunning(event.conversationId, false);
        void refreshList();
      }
      if (event.type === 'conversation') {
        setConversations((list) => list.map((item) => (item.id === event.summary.id ? event.summary : item)));
        return;
      }
      if (event.conversationId !== activeRef.current) return;
      switch (event.type) {
        case 'text':
          setStreaming((current) => current + event.delta);
          break;
        case 'message':
          setMessages((current) => (current.some((message) => message.id === event.message.id) ? current : [...current, event.message]));
          if (event.message.role === 'assistant') setStreaming('');
          break;
        case 'delegation-start':
          setDelegations((current) => ({
            ...current,
            [event.callId]: { bot: event.bot, task: event.task, status: 'running', messages: [], streaming: '' },
          }));
          break;
        case 'delegation-event':
          setDelegations((current) => {
            const run = current[event.callId];
            if (!run) return current;
            const next =
              event.event.type === 'text'
                ? { ...run, streaming: run.streaming + event.event.delta }
                : {
                    ...run,
                    streaming: event.event.message.role === 'assistant' ? '' : run.streaming,
                    messages: [...run.messages, event.event.message],
                  };
            return { ...current, [event.callId]: next };
          });
          break;
        case 'delegation-end':
          setDelegations((current) =>
            current[event.callId]
              ? { ...current, [event.callId]: { ...current[event.callId], status: event.status, streaming: '', answer: event.answer } }
              : current,
          );
          break;
        case 'reaction':
          setMessages((current) => current.map((message) => (message.id === event.messageId ? { ...message, reaction: event.emoji } : message)));
          break;
        case 'error':
          // Stopping a reply is not a failure worth a card.
          if (describeError(event.error).kind !== 'stopped') setError(event.error);
          break;
        case 'done':
          setStreaming('');
          break;
      }
    });
  }, [refreshList, setRunning]);

  useEffect(() => window.agent.onApprovalRequest((request) => setApprovals((queue) => [...queue, request])), []);

  const answerApproval = async (id: string, decision: ApprovalDecision) => {
    setApprovals((queue) => queue.filter((request) => request.id !== id));
    await window.agent.respondToApproval(id, decision);
  };

  const sendMessage = async (text: string) => {
    if (!activeId) return;
    if (settings && needsKey(settings, true)) {
      // Keep the message in the box and ask for a key instead of sending a request that will fail.
      setDraft(text);
      setKeySetup('missing');
      return;
    }
    setDraft('');
    setError(null);
    setRunning(activeId, true);
    // The user's message comes back from the main process as an agent event, so it is not added here.
    try {
      await window.agent.sendMessage(activeId, text);
    } catch (sendError) {
      setRunning(activeId, false);
      setError(sendError instanceof Error ? sendError.message : String(sendError));
    }
  };

  const retry = () => {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    if (lastUser) void sendMessage(lastUser.content);
    else setError(null);
  };

  const voice = useVoice(
    (text) => setDraft((current) => (current ? `${current} ${text}` : text)),
    (message) => setError(message),
    settings?.general.microphoneId,
  );

  const saveSettings = async (update: SettingsUpdate): Promise<boolean> => {
    setSettings(await window.agent.updateSettings(update));
    return true;
  };

  // Appearance follows the General pane. "System" tracks the OS; the CSS keys off data-theme.
  const appearance = settings?.general.appearance ?? 'system';
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = appearance === 'dark' || (appearance === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    if (appearance !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [appearance]);

  // Ctrl+, opens Settings. Ctrl+Shift+, opens the current chat's bot settings.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Match the physical comma key: with Shift held, the typed character is `<` on US layouts.
      if (!(event.ctrlKey || event.metaKey) || event.code !== 'Comma') return;
      event.preventDefault();
      if (event.shiftKey) setCustomizing((current) => (current === 'chat' ? null : 'chat'));
      else setShowSettings((current) => (current ? null : 'general'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pickWorkspace = async () => {
    const picked = await window.agent.pickWorkspace();
    if (picked) await saveSettings({ workspace: picked });
  };

  /** Makes a bot with the name and avatar chosen in the dialog, and opens its chat. */
  const createBot = async ({ name, avatar }: NewBotInput) => {
    const conversation = await window.agent.createConversation();
    await window.agent.updateConversation(conversation.id, { title: name, avatar });
    await refreshList();
    setView('chat');
    await openConversation(conversation.id);
    setCreatingBot(false);
  };

  const deleteConversation = async (id: string) => {
    await window.agent.deleteConversation(id);
    await refreshList();
    if (id === activeId) {
      const list = await window.agent.listConversations();
      if (list.length) await openConversation(list[0].id);
      else await newChat();
    }
  };

  const artifacts = useMemo(() => collectArtifacts(messages), [messages]);
  // A version made while you watch opens in the panel. Opening a chat with old artifacts does not.
  const seenArtifact = useRef<{ chat: string | null; order: number }>({ chat: null, order: -1 });
  useEffect(() => {
    let newest: { id: string; order: number } | null = null;
    for (const artifact of artifacts) {
      for (const version of artifact.versions) if (!newest || version.order > newest.order) newest = { id: artifact.id, order: version.order };
    }
    const seen = seenArtifact.current;
    const order = newest?.order ?? -1;
    if (newest && seen.chat === activeId && order > seen.order) {
      setCustomizing(null);
      setArtifactView({ id: newest.id, version: null });
    }
    seenArtifact.current = { chat: activeId, order };
  }, [artifacts, activeId]);

  // The library sorts by when you last looked at an artifact.
  const shownArtifact = artifactView && view === 'chat' && !customizing ? artifactView.id : null;
  useEffect(() => {
    if (activeId && shownArtifact && artifacts.some((artifact) => artifact.id === shownArtifact)) markArtifactOpened(activeId, shownArtifact);
  }, [activeId, shownArtifact, artifacts]);

  const openLibraryItem = async (item: LibraryItem) => {
    setView('chat');
    setCustomizing(null);
    await openConversation(item.botId);
    setArtifactView({ id: item.id, version: null });
  };

  /** A new bot for the chosen kind, with the start of a request in the message box. */
  const makeArtifact = async (kind: ArtifactKind) => {
    const conversation = await window.agent.createConversation();
    await window.agent.updateConversation(conversation.id, { title: `New ${ARTIFACT_KIND_LABELS[kind].toLowerCase()}` });
    await refreshList();
    setView('chat');
    await openConversation(conversation.id);
    setDraft(MAKE_PROMPTS[kind]);
  };

  const waitingCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const request of approvals) if (request.conversationId) counts.set(request.conversationId, (counts.get(request.conversationId) ?? 0) + 1);
    return counts;
  }, [approvals]);
  const waitingIds = useMemo(() => new Set(approvals.map((request) => request.conversationId).filter((id): id is string => Boolean(id))), [approvals]);

  const active = conversations.find((conversation) => conversation.id === activeId);
  const title = active?.title ?? 'New bot';
  const running = activeId ? runningIds.has(activeId) : false;
  const profile = settings?.profile;
  const userName = profile?.name || appInfo.userName;

  const updateBot = async (id: string, patch: ConversationPatch) => {
    const updated = await window.agent.updateConversation(id, patch);
    if (updated) setConversations((list) => list.map((item) => (item.id === updated.id ? updated : item)));
  };

  /** Names this bot after a use case, sets its job and puts the starter prompt in the composer. Nothing is sent. */
  const startUseCase = async (useCase: UseCase) => {
    if (!activeId) return;
    await updateBot(activeId, { title: useCase.title, identity: { ...active?.identity, job: useCase.job } });
    setDraft(useCase.prompt);
  };

  const createSection = async (): Promise<BotSection | undefined> => {
    try {
      const section = await window.agent.createSection('');
      setSections((list) => [...list, section]);
      return section;
    } catch (sectionError) {
      setError(sectionError instanceof Error ? sectionError.message : String(sectionError));
      return undefined;
    }
  };

  const renameSection = async (id: string, name: string) => {
    const renamed = await window.agent.renameSection(id, name);
    if (renamed) setSections((list) => list.map((section) => (section.id === id ? renamed : section)));
  };

  /** The bots in it move out of the section; none are deleted. */
  const deleteSection = async (id: string) => {
    await window.agent.deleteSection(id);
    setSections((list) => list.filter((section) => section.id !== id));
    await refreshList();
  };

  const updateChat = async (patch: ConversationPatch) => {
    if (activeId) await updateBot(activeId, patch);
  };

  const customizeTarget: CustomizeTarget | null =
    customizing === 'chat' && active
      ? {
          kind: 'chat',
          seed: active.id,
          name: active.titleLocked ? active.title : '',
          namePlaceholder: active.title,
          avatar: active.avatar,
          identity: active.identity,
        }
      : customizing === 'profile'
        ? { kind: 'profile', seed: 'user', name: profile?.name ?? '', namePlaceholder: appInfo.userName, avatar: profile?.avatar }
        : null;

  const showArtifact = Boolean(artifactView && !customizeTarget && view === 'chat' && artifacts.length);
  const routed = routeApprovals(approvals, activeId, view);
  const dialogBot = routed.dialog?.conversationId ? conversations.find((bot) => bot.id === routed.dialog!.conversationId) : undefined;

  if (authState && !authState.signedIn) {
    return <AuthScreen state={authState} onSignedIn={setAuthState} />;
  }

  return (
    <div className={`app platform-${appInfo.platform}`}>
      <TabStrip
        view={view}
        onView={setView}
        onOpenSettings={() => setShowSettings('general')}
        running={runningIds.size}
        total={conversations.length}
        waiting={waitingIds.size}
        showWindowControls={appInfo.platform !== 'darwin'}
      />
      <div className={`app-body ${customizeTarget ? 'with-panel' : showArtifact ? 'with-artifact' : ''}`}>
      <Sidebar
        bots={conversations}
        sections={sections}
        onMoveBot={(id, sectionId) => void updateBot(id, { sectionId })}
        onCreateSection={createSection}
        onRenameSection={(id, name) => void renameSection(id, name)}
        onDeleteSection={(id) => void deleteSection(id)}
        activeId={activeId}
        runningIds={runningIds}
        waitingCounts={waitingCounts}
        userName={userName}
        userAvatar={profile?.avatar}
        onOpenProfile={() => setCustomizing((current) => (current === 'profile' ? null : 'profile'))}
        onSelect={(id) => {
          setView('chat');
          void openConversation(id);
        }}
        onNew={() => setCreatingBot(true)}
        onSignOut={async () => {
          await window.agent.signOut();
          setAuthState(await window.agent.getAuthState());
        }}
        onDelete={(id) => void deleteConversation(id)}
        onRename={(id, name) => void updateBot(id, { title: name })}
        onTogglePin={(id, pinned) => void updateBot(id, { pinned })}
        onOpenSettings={() => setShowSettings('general')}
      />
      <main className="main">
        {view === 'library' ? (
          <Library bots={conversations} onOpen={(item) => void openLibraryItem(item)} onMake={(kind) => void makeArtifact(kind)} />
        ) : view === 'hive' ? (
          <BotHub
            bots={conversations}
            activeId={activeId}
            runningIds={runningIds}
            waitingIds={waitingIds}
            onOpen={(id) => {
              setView('chat');
              void openConversation(id);
            }}
            onMove={(id, slot) => void updateBot(id, { hubSlot: slot })}
            onNew={() => setCreatingBot(true)}
          />
        ) : (<>
        <TopBar
          conversationId={activeId}
          title={title}
          job={active?.identity?.job}
          avatar={active?.avatar}
          running={running}
          onCustomize={() => setCustomizing((current) => (current === 'chat' ? null : 'chat'))}
          model={settings?.provider.model ?? ''}
          mode={settings?.permissions.mode ?? 'ask'}
          onOpenSettings={() => setShowSettings('general')}
        />
        <ChatView
          onUseCase={(useCase) => void startUseCase(useCase)}
          conversationId={activeId}
          title={title}
          messages={messages}
          streaming={streaming}
          running={running}
          error={error}
          userName={userName}
          chatAvatar={active?.avatar}
          userAvatar={profile?.avatar}
          onRetry={retry}
          onUndo={(patch) => void updateChat(patch)}
          delegations={delegations}
          artifacts={artifacts}
          onOpenArtifact={(selection) => {
            setCustomizing(null);
            setArtifactView(selection);
          }}
          approval={routed.inline}
          approvalsWaiting={approvals.filter((request) => request.conversationId === activeId).length}
          onApproval={(decision) => routed.inline && void answerApproval(routed.inline.id, decision)}
          onFixKey={() => setKeySetup(error && describeError(error).kind === 'auth' ? 'rejected' : 'missing')}
          onOpenSettings={() => setShowSettings('general')}
        />
        <Composer
          value={draft}
          placeholder={title === 'New bot' ? 'Message your new bot' : `Message ${title}`}
          running={running}
          recording={voice.recording}
          transcribing={voice.busy}
          onChange={setDraft}
          onSend={(text) => void sendMessage(text)}
          onStop={() => activeId && void window.agent.stopGeneration(activeId)}
          onToggleVoice={voice.toggle}
          workspace={settings?.workspace ?? ''}
          onPickWorkspace={() => void pickWorkspace()}
          onOpenSettings={() => setShowSettings('general')}
        />
</>)}
      </main>
      {showArtifact && artifactView && (
        <ArtifactPanel
          artifacts={artifacts}
          selection={artifactView}
          onSelect={setArtifactView}
          onClose={() => setArtifactView(null)}
        />
      )}
      {customizeTarget && (
        <CustomizePanel
          target={customizeTarget}
          onRename={(name) =>
            void (customizeTarget.kind === 'chat' ? updateChat({ title: name }) : saveSettings({ profile: { name } }))
          }
          onChangeAvatar={(avatar) =>
            void (customizeTarget.kind === 'chat' ? updateChat({ avatar }) : saveSettings({ profile: { avatar } }))
          }
          onChangeIdentity={(identity) => void updateChat({ identity })}
          onClose={() => setCustomizing(null)}
        />
      )}
      </div>

      {routed.dialog && (
        <ApprovalDialog
          request={routed.dialog}
          pendingCount={approvals.length}
          botName={dialogBot?.title}
          onGoToBot={
            dialogBot
              ? () => {
                  setView('chat');
                  void openConversation(dialogBot.id);
                }
              : undefined
          }
          onAnswer={(decision) => void answerApproval(routed.dialog!.id, decision)}
        />
      )}
      {keySetup && settings && (
        <KeySetupDialog
          settings={settings}
          reason={keySetup}
          onSave={async (update) => {
            await saveSettings(update);
            setError(null);
          }}
          onClose={() => {
            localStorage.setItem(ONBOARDED_KEY, '1');
            setKeySetup(null);
          }}
        />
      )}
      {showSettings && settings && (
        <SettingsWindow settings={settings} initialPane={showSettings} onSave={saveSettings} onSettingsChange={setSettings} onClose={() => setShowSettings(null)} />
      )}
      {creatingBot && <NewBotDialog onCreate={createBot} onClose={() => setCreatingBot(false)} />}
    </div>
  );
}
