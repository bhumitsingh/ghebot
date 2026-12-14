import type { WindowAction } from '../../shared/types';
import { WindowControls } from './TopBar';

export type MainView = 'chat' | 'hive' | 'library';

const TABS: Array<{ view: MainView; label: string }> = [
  { view: 'chat', label: 'chat.page' },
  { view: 'hive', label: 'hive.section' },
  { view: 'library', label: 'library.section' },
];

interface TabStripProps {
  view: MainView;
  onView(view: MainView): void;
  onOpenSettings(): void;
  /** Bots with a turn running now, and all bots. */
  running: number;
  total: number;
  /** Bots waiting on an approval. */
  waiting: number;
  showWindowControls: boolean;
}

/**
 * The strip across the top of the window: the main views, settings, a status line and the window
 * controls. It is the window's drag area; its buttons opt out.
 */
export function TabStrip({ view, onView, onOpenSettings, running, total, waiting, showWindowControls }: TabStripProps) {
  const control = (action: WindowAction) => void window.agent.windowControl(action);
  const status = [`${total} ${total === 1 ? 'bot' : 'bots'}`, `${running} running`, ...(waiting ? [`${waiting} need you`] : [])].join(' · ');
  return (
    <nav className="tab-strip drag" aria-label="Views" onDoubleClick={(event) => event.target === event.currentTarget && control('maximize')}>
      {TABS.map((tab) => (
        <button key={tab.view} type="button" className={`tab ${view === tab.view ? 'active' : ''}`} aria-current={view === tab.view ? 'page' : undefined} onClick={() => onView(tab.view)}>
          {tab.label}
        </button>
      ))}
      <button type="button" className="tab" onClick={onOpenSettings}>
        settings.section
      </button>
      <span className="tab-strip-fill" />
      <span className={`tab-strip-status ${waiting ? 'alert' : ''}`} role="status">
        console · {status}
      </span>
      {showWindowControls && <WindowControls />}
    </nav>
  );
}
