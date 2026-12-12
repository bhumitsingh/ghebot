import type { JSX } from 'react';
import type { BotId } from '../../shared/avatar';

/**
 * Animated bot faces, drawn on the avatar's colour. Idle bots blink and glance around;
 * an active bot (the agent is working) looks around faster and talks.
 * Animations live in styles.css under "Bot faces" and stop with prefers-reduced-motion.
 */

const FACE = '#fbfbfb';
const INK = '#161616';

function Sprocket() {
  return (
    <>
      <g className="bot-bob">
        <line x1="50" y1="16" x2="50" y2="28" stroke={FACE} strokeWidth="4" strokeLinecap="round" />
        <circle cx="50" cy="13" r="5.5" fill={FACE} />
      </g>
      <rect x="20" y="27" width="60" height="52" rx="19" fill={FACE} />
      <g className="bot-look">
        <g className="bot-blink">
          <circle cx="38" cy="51" r="7" fill={INK} />
          <circle cx="62" cy="51" r="7" fill={INK} />
        </g>
      </g>
      <rect className="bot-talk" x="42" y="64" width="16" height="4.5" rx="2.25" fill={INK} />
    </>
  );
}

function Visor() {
  return (
    <>
      <circle cx="16" cy="53" r="5" fill={FACE} />
      <circle cx="84" cy="53" r="5" fill={FACE} />
      <rect x="19" y="24" width="62" height="58" rx="26" fill={FACE} />
      <rect x="26" y="40" width="48" height="19" rx="9.5" fill={INK} />
      <g className="bot-scan">
        <rect x="31" y="45" width="12" height="9" rx="4.5" fill="#7ef0ff" />
      </g>
      <rect className="bot-talk" x="43" y="67" width="14" height="4" rx="2" fill={INK} opacity="0.55" />
    </>
  );
}

function Cyclops() {
  return (
    <>
      <line x1="34" y1="26" x2="28" y2="14" stroke={FACE} strokeWidth="4" strokeLinecap="round" />
      <line x1="66" y1="26" x2="72" y2="14" stroke={FACE} strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="55" r="31" fill={FACE} />
      <g className="bot-look bot-look-wide">
        <g className="bot-blink">
          <circle cx="50" cy="51" r="14" fill={INK} />
          <circle cx="55" cy="46" r="4.5" fill={FACE} />
        </g>
      </g>
      <rect className="bot-talk" x="43" y="71" width="14" height="4" rx="2" fill={INK} />
    </>
  );
}

function Boxy() {
  return (
    <>
      <rect x="11" y="44" width="10" height="18" rx="3.5" fill={FACE} />
      <rect x="79" y="44" width="10" height="18" rx="3.5" fill={FACE} />
      <rect x="20" y="22" width="60" height="60" rx="11" fill={FACE} />
      <g className="bot-look">
        <g className="bot-blink">
          <rect x="31" y="38" width="13" height="15" rx="3.5" fill={INK} />
          <rect x="56" y="38" width="13" height="15" rx="3.5" fill={INK} />
        </g>
      </g>
      <g className="bot-talk">
        <rect x="34" y="64" width="32" height="4" rx="2" fill={INK} />
        <rect x="34" y="71" width="32" height="3" rx="1.5" fill={INK} opacity="0.35" />
      </g>
    </>
  );
}

function Dome() {
  return (
    <>
      <path d="M18 68 A32 32 0 0 1 82 68 Z" fill={FACE} />
      <rect x="15" y="64" width="70" height="17" rx="6" fill={FACE} />
      <g className="bot-look">
        <g className="bot-blink">
          <ellipse cx="40" cy="52" rx="5.5" ry="8" fill={INK} />
          <ellipse cx="60" cy="52" rx="5.5" ry="8" fill={INK} />
        </g>
      </g>
      <circle className="bot-light bot-light-1" cx="37" cy="72.5" r="3.2" fill={INK} />
      <circle className="bot-light bot-light-2" cx="50" cy="72.5" r="3.2" fill={INK} />
      <circle className="bot-light bot-light-3" cx="63" cy="72.5" r="3.2" fill={INK} />
    </>
  );
}

function Pixel() {
  return (
    <>
      <rect x="44" y="12" width="12" height="12" fill={FACE} />
      <rect x="18" y="24" width="64" height="58" rx="8" fill={FACE} />
      <g className="bot-look">
        <g className="bot-blink bot-blink-steps">
          <rect x="30" y="40" width="14" height="14" fill={INK} />
          <rect x="56" y="40" width="14" height="14" fill={INK} />
        </g>
      </g>
      <g className="bot-talk">
        <rect x="36" y="64" width="7" height="7" fill={INK} />
        <rect x="46.5" y="64" width="7" height="7" fill={INK} />
        <rect x="57" y="64" width="7" height="7" fill={INK} />
      </g>
    </>
  );
}

const FACES: Record<BotId, () => JSX.Element> = { sprocket: Sprocket, visor: Visor, cyclops: Cyclops, boxy: Boxy, dome: Dome, pixel: Pixel };

export const BOT_NAMES: Record<BotId, string> = {
  sprocket: 'Sprocket',
  visor: 'Visor',
  cyclops: 'Cyclops',
  boxy: 'Boxy',
  dome: 'Dome',
  pixel: 'Pixel',
};

interface BotFaceProps {
  bot: BotId;
  /** The agent is working: livelier animation. */
  active?: boolean;
  /** Offsets the animation so bots on screen do not blink in unison. Seconds. */
  delay?: number;
}

export function BotFace({ bot, active = false, delay = 0 }: BotFaceProps) {
  const Face = FACES[bot];
  return (
    <svg
      className={`bot bot-${bot} ${active ? 'active' : ''}`}
      viewBox="0 0 100 100"
      width="100%"
      height="100%"
      style={{ ['--bot-delay' as string]: `${-delay}s` }}
      aria-hidden
    >
      <Face />
    </svg>
  );
}
