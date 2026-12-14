import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ConversationSummary } from '../../shared/types';
import { HEX_H, HEX_W, firstFreeSlot, freeNeighbors, nearestFreeSlot, slotCenter, slotKey, slotPosition, type HubSlot, layoutBots } from '../../shared/hub';
import { Avatar } from './Avatar';
import { PlusIcon } from './Icons';
import { WindowControls } from './TopBar';

/** Pointer movement under this many pixels is a click, not a drag. */
const DRAG_THRESHOLD = 5;
const ZOOM_STEPS = [0.6, 0.8, 1, 1.2, 1.4];

interface BotHubProps {
  bots: ConversationSummary[];
  activeId: string | null;
  runningIds: ReadonlySet<string>;
  /** Bots waiting for the user to answer an approval. */
  waitingIds: ReadonlySet<string>;
  onOpen(id: string): void;
  onMove(id: string, slot: HubSlot): void;
  onNew(): void;
  /** The window is frameless, so the hub carries the minimise, maximise and close buttons like the top bar does. */
  showWindowControls: boolean;
}

type View = 'honeycomb' | 'list';

interface Drag {
  id: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  moved: boolean;
}

const hexPoints = `75,2 148,44 148,128 75,170 2,128 2,44`;

const STATUS_LABEL = { running: 'running', waiting: 'needs you', idle: 'idle' } as const;
const STATUS_COLOR = { running: '#f9670e', waiting: '#d4ff3a', idle: '#9a9a9a' } as const;

/** The bot hub: each bot is a hexagon you can open or drag to a new place. Same data as the sidebar. */
export function BotHub({ bots, activeId, runningIds, waitingIds, onOpen, onMove, onNew, showWindowControls }: BotHubProps) {
  const [view, setView] = useState<View>('honeycomb');
  const [zoomIndex, setZoomIndex] = useState(ZOOM_STEPS.indexOf(1));
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const zoom = ZOOM_STEPS[zoomIndex];
  /** How far the honeycomb is dragged from the middle, in screen pixels. */
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<{ startX: number; startY: number; from: { x: number; y: number } } | null>(null);

  // Slots from the store. A bot without one (only before its first list) takes the next free place.
  const slots = useMemo(() => layoutBots(bots.map((bot) => ({ id: bot.id, hubSlot: bot.hubSlot }))).slots, [bots]);
  const occupied = useMemo(() => new Set([...slots.values()].map(slotKey)), [slots]);
  const origin = slotCenter({ col: 0, row: 0 });
  const newSlot = useMemo(() => freeNeighbors(occupied, [...slots.values()])[0] ?? firstFreeSlot(occupied), [occupied, slots]);

  const statusOf = (id: string): keyof typeof STATUS_LABEL => (waitingIds.has(id) ? 'waiting' : runningIds.has(id) ? 'running' : 'idle');
  const counts = { running: 0, waiting: 0, idle: 0 };
  for (const bot of bots) counts[statusOf(bot.id)] += 1;

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const started = { id, startX: event.clientX, startY: event.clientY, dx: 0, dy: 0, moved: false };
    dragRef.current = started;
    setDrag(started);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current) return;
    const dx = (event.clientX - current.startX) / zoom;
    const dy = (event.clientY - current.startY) / zoom;
    const moved = current.moved || Math.hypot(dx, dy) * zoom > DRAG_THRESHOLD;
    const next = { ...current, dx, dy, moved };
    dragRef.current = next;
    setDrag(next);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (!current) return;
    if (!current.moved) return onOpen(current.id);
    const slot = slots.get(current.id);
    if (!slot) return;
    // Drop where the hexagon now sits, in grid pixels, and snap to the nearest free place.
    const center = slotCenter(slot);
    const dropped = { x: center.x + current.dx, y: center.y + current.dy };
    const free = new Set(occupied);
    free.delete(slotKey(slot));
    const target = nearestFreeSlot(dropped, free);
    if (slotKey(target) !== slotKey(slot)) onMove(current.id, target);
  };

  // Centre the honeycomb on everything it shows (bots and the New bot hexagon), not on slot (0, 0),
  // so a hive that grew to one side still sits in the middle of the view.
  const middle = useMemo(() => {
    const corners = [...slots.values(), newSlot].map(slotPosition);
    if (corners.length === 0) return origin;
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    return { x: (Math.min(...xs) + Math.max(...xs) + HEX_W) / 2, y: (Math.min(...ys) + Math.max(...ys) + HEX_H) / 2 };
  }, [slots, newSlot]); // origin is a fixed point

  const place = (slot: HubSlot) => {
    const corner = slotPosition(slot);
    return { left: corner.x - middle.x, top: corner.y - middle.y };
  };

  return (
    <section className="hub" aria-label="Bot hub">
      <div className="hub-titlebar drag">{showWindowControls && <WindowControls />}</div>
      <header className="hub-head">
        <div>
          <h2>The hive</h2>
          <p>{bots.length} {bots.length === 1 ? 'bot' : 'bots'} · drag to rearrange · click to talk</p>
        </div>
        <div className="hub-views" role="tablist" aria-label="View">
          <button type="button" role="tab" aria-selected={view === 'honeycomb'} className={view === 'honeycomb' ? 'active' : ''} onClick={() => setView('honeycomb')}>
            Honeycomb
          </button>
          <button type="button" role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}>
            List
          </button>
        </div>
      </header>

      {view === 'list' ? (
        <ul className="hub-list">
          {bots.map((bot) => (
            <li key={bot.id}>
              <button type="button" className={`hub-list-row ${bot.id === activeId ? 'selected' : ''}`} onClick={() => onOpen(bot.id)}>
                <Avatar seed={bot.id} label={bot.title} look={bot.avatar} size={32} defaultToBot />
                <span className="hub-list-name">{bot.title}</span>
                {bot.artifacts ? <span className="hub-list-artifacts">{artifactLabel(bot.artifacts)}</span> : null}
                <span className="hub-status" style={{ color: 'var(--text-secondary)' }}>
                  <span className="hub-dot" style={{ background: STATUS_COLOR[statusOf(bot.id)] }} />
                  {STATUS_LABEL[statusOf(bot.id)]}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="hub-list-row hub-list-new" onClick={onNew}>
              <PlusIcon size={16} /> New bot
            </button>
          </li>
        </ul>
      ) : (
        <div
          className="hub-viewport"
          onPointerDown={(event) => {
            // Only the empty background pans; hexagons and controls handle their own pointer.
            if (event.target !== event.currentTarget || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            panRef.current = { startX: event.clientX, startY: event.clientY, from: pan };
          }}
          onPointerMove={(event) => {
            const start = panRef.current;
            if (start) setPan({ x: start.from.x + event.clientX - start.startX, y: start.from.y + event.clientY - start.startY });
          }}
          onPointerUp={() => {
            panRef.current = null;
          }}
          onPointerCancel={() => {
            panRef.current = null;
          }}
        >
          <div className="hub-stage" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
            {bots.map((bot) => {
              const slot = slots.get(bot.id);
              if (!slot) return null;
              const status = statusOf(bot.id);
              const dragging = drag?.id === bot.id && drag.moved;
              const offset = dragging ? { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.05)`, zIndex: 5 } : {};
              return (
                <button
                  key={bot.id}
                  type="button"
                  className={`hub-hex status-${status} ${dragging ? 'dragging' : ''} ${bot.id === activeId ? 'open' : ''}`}
                  style={{ ...place(slot), ...offset }}
                  aria-label={`Open chat with ${bot.title}, ${STATUS_LABEL[status]}`}
                  onPointerDown={(event) => onPointerDown(event, bot.id)}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={() => {
                    dragRef.current = null;
                    setDrag(null);
                  }}
                  onKeyDown={(event) => event.key === 'Enter' && onOpen(bot.id)}
                >
                  <svg className="hub-hex-bg" width={HEX_W} height={HEX_H} viewBox={`0 0 ${HEX_W} ${HEX_H}`} aria-hidden>
                    <polygon points={hexPoints} />
                  </svg>
                  <span className="hub-hex-body">
                    <Avatar seed={bot.id} label={bot.title} look={bot.avatar} size={56} defaultToBot />
                    <span className="hub-name">{bot.title}</span>
                    {bot.artifacts ? <span className="hub-artifacts" title={artifactLabel(bot.artifacts)}>{bot.artifacts}</span> : null}
                    <span className="hub-status">
                      <span className="hub-dot" style={{ background: STATUS_COLOR[status] }} />
                      {STATUS_LABEL[status]}
                    </span>
                  </span>
                </button>
              );
            })}

            <button type="button" className="hub-hex hub-new" style={place(newSlot)} aria-label="Create a new bot" onClick={onNew}>
              <svg className="hub-hex-bg" width={HEX_W} height={HEX_H} viewBox={`0 0 ${HEX_W} ${HEX_H}`} aria-hidden>
                <polygon points={hexPoints} />
              </svg>
              <span className="hub-hex-body">
                <span className="hub-new-plus">
                  <PlusIcon size={22} />
                </span>
                <span className="hub-name">New bot</span>
                <span className="hub-status">Add to hive</span>
              </span>
            </button>
          </div>

          <div className="hub-legend" aria-label="Status">
            <span><span className="hub-dot" style={{ background: STATUS_COLOR.running }} />Running {counts.running}</span>
            <span><span className="hub-dot" style={{ background: STATUS_COLOR.idle }} />Idle {counts.idle}</span>
            <span><span className="hub-dot" style={{ background: STATUS_COLOR.waiting }} />Needs you {counts.waiting}</span>
          </div>
          <div className="hub-zoom" role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex((index) => Math.max(0, index - 1))}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" disabled={zoomIndex === ZOOM_STEPS.length - 1} onClick={() => setZoomIndex((index) => Math.min(ZOOM_STEPS.length - 1, index + 1))}>+</button>
            <button
              type="button"
              aria-label="Reset zoom and position"
              title="Reset zoom and position"
              onClick={() => {
                setZoomIndex(ZOOM_STEPS.indexOf(1));
                setPan({ x: 0, y: 0 });
              }}
            >
              ⊙
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function artifactLabel(count: number): string {
  return `${count} artifact${count === 1 ? '' : 's'}`;
}
