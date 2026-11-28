import { SHIP_COLORS } from '../game/colors';
import type { ShipColor } from '../game/types';

interface SpaceQueueTrackProps {
  queue: ShipColor[];
}

/**
 * Curved U-shaped orbital walkway at the top of the screen,
 * packed with colored astronauts leading down to the boarding gate.
 */
export function SpaceQueueTrack({ queue }: SpaceQueueTrackProps) {
  // Show up to 28 astronauts along the curved U-track
  // Index 0 is at the bottom-center gate; higher indices wind up both sides!
  const visible = queue.slice(0, 28);

  // Precomputed points along a symmetric U-loop path (viewBox 0..380 x 0..135)
  // Index 0 is right at the boarding gate (center bottom: x=190, y=114)
  const getPoint = (idx: number) => {
    if (idx === 0) return { x: 190, y: 112, scale: 1.18 };
    // Alternate/wind along left-to-right U-curve:
    // Let's place them smoothly from bottom-center -> left curve -> top-left,
    // and when > 14, also wrap on the right curve!
    if (idx <= 14) {
      const t = idx / 14; // 0..1
      const angle = Math.PI * 0.5 + t * Math.PI * 0.78;
      const rx = 148;
      const ry = 54;
      const x = 190 + Math.cos(angle) * rx;
      const y = 60 + Math.sin(angle) * ry - (t > 0.72 ? (t - 0.72) * 140 : 0);
      return { x, y, scale: 1 };
    } else {
      const t = (idx - 14) / 14;
      const angle = Math.PI * 0.5 - t * Math.PI * 0.78;
      const rx = 148;
      const ry = 54;
      const x = 190 + Math.cos(angle) * rx;
      const y = 60 + Math.sin(angle) * ry - (t > 0.72 ? (t - 0.72) * 140 : 0);
      return { x, y, scale: 0.96 };
    }
  };

  return (
    <div className="curved-queue-wrap">
      <svg viewBox="0 0 380 132" className="curved-queue-svg">
        {/* Outer space station deck */}
        <defs>
          <linearGradient id="trackRoad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
        </defs>

        {/* U-shaped curved walkway */}
        <path
          d="M 42 -10 L 42 56 C 42 108, 110 116, 190 116 C 270 116, 338 108, 338 56 L 338 -10"
          fill="none"
          stroke="#475569"
          strokeWidth="36"
          strokeLinecap="round"
        />
        <path
          d="M 42 -10 L 42 56 C 42 108, 110 116, 190 116 C 270 116, 338 108, 338 56 L 338 -10"
          fill="none"
          stroke="url(#trackRoad)"
          strokeWidth="28"
          strokeLinecap="round"
        />

        {/* Boarding Gate Exit */}
        <rect
          x="164"
          y="108"
          width="52"
          height="24"
          rx="6"
          fill="#1e293b"
          stroke="#38bdf8"
          strokeWidth="2"
        />

        {/* Render astronauts back-to-front so index 0 is on top */}
        {[...visible].reverse().map((color, revIdx) => {
          const idx = visible.length - 1 - revIdx;
          const pt = getPoint(idx);
          const theme = SHIP_COLORS[color];
          return (
            <g
              key={`${idx}-${color}`}
              transform={`translate(${pt.x}, ${pt.y}) scale(${pt.scale})`}
              className={idx === 0 ? 'queue-head-astro' : ''}
            >
              {/* Shoulders / Suit */}
              <ellipse
                cx="0"
                cy="4"
                rx="10"
                ry="7"
                fill={theme.solid}
                stroke={theme.border}
                strokeWidth="1.5"
              />
              {/* Helmet */}
              <circle
                cx="0"
                cy="-3"
                r="8"
                fill={theme.solid}
                stroke="#ffffff"
                strokeWidth="1.8"
              />
              {/* Visor */}
              <rect
                x="-5"
                y="-6"
                width="10"
                height="5"
                rx="2.5"
                fill="#0f172a"
                stroke="#bae6fd"
                strokeWidth="0.9"
              />
            </g>
          );
        })}
      </svg>

      <div className="queue-count-badge">
        {queue.length} na fila
      </div>
    </div>
  );
}
