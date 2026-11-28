import { SHIP_COLORS } from '../game/colors';
import type { Direction, ShipColor } from '../game/types';

interface ShipSvgProps {
  color: ShipColor;
  length: 2 | 3;
  direction: Direction;
  capacity: number;
  boarded?: number;
  isLaunching?: boolean;
}

/**
 * Detailed top-down SVG Spaceship.
 * Drawn facing UP by default, then rotated cleanly to match `direction`
 * without stretching on horizontal ships.
 */
export function ShipSvg({
  color,
  length,
  direction,
  capacity,
  boarded = 0,
  isLaunching = false,
}: ShipSvgProps) {
  const theme = SHIP_COLORS[color];
  const isHeavy = length === 3;
  const isHorizontal = direction === 'left' || direction === 'right';
  const height = isHeavy ? 156 : 104;
  const width = 52;

  const rotation =
    direction === 'up'
      ? 0
      : direction === 'right'
        ? 90
        : direction === 'down'
          ? 180
          : 270;

  const rows = capacity / 2;
  const seatStartY = isHeavy ? 50 : 40;
  const seatGapY = isHeavy ? 24 : 20;
  const gradId = `hull-${color}-${length}-${direction}`;

  return (
    <div
      className="ship-svg-wrap"
      style={{
        width: isHorizontal ? `${100 / length}%` : '100%',
        height: isHorizontal ? `${length * 100}%` : '100%',
        transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: '100%',
          height: '100%',
          overflow: 'visible',
          display: 'block',
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={theme.border} />
            <stop offset="55%" stopColor={theme.solid} />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* Thruster flames when launching / departing */}
        {isLaunching && (
          <g className="thruster-flame">
            <path
              d={`M 13 ${height - 6} L 17 ${height + 24} L 21 ${height - 6} Z`}
              fill="#fde047"
            />
            <path
              d={`M 31 ${height - 6} L 35 ${height + 24} L 39 ${height - 6} Z`}
              fill="#fb923c"
            />
            <path
              d={`M 20 ${height - 6} L 26 ${height + 34} L 32 ${height - 6} Z`}
              fill="#38bdf8"
              opacity="0.95"
            />
          </g>
        )}

        {/* Side wings */}
        <path
          d={`M 9 ${height * 0.42} L 1 ${height * 0.68} L 1 ${height * 0.85} L 10 ${height * 0.78} Z`}
          fill={theme.solid}
          stroke={theme.border}
          strokeWidth="1.5"
        />
        <path
          d={`M ${width - 9} ${height * 0.42} L ${width - 1} ${height * 0.68} L ${width - 1} ${height * 0.85} L ${width - 10} ${height * 0.78} Z`}
          fill={theme.solid}
          stroke={theme.border}
          strokeWidth="1.5"
        />

        {/* Engine nozzles */}
        <rect
          x="13"
          y={height - 10}
          width="8"
          height="7"
          rx="2"
          fill="#334155"
          stroke="#94a3b8"
          strokeWidth="1"
        />
        <rect
          x="31"
          y={height - 10}
          width="8"
          height="7"
          rx="2"
          fill="#334155"
          stroke="#94a3b8"
          strokeWidth="1"
        />

        {/* Main fuselage */}
        <path
          d={`
            M 26 4
            C 38 14, 43 28, 43 44
            L 43 ${height - 14}
            Q 43 ${height - 7} 35 ${height - 7}
            L 17 ${height - 7}
            Q 9 ${height - 7} 9 ${height - 14}
            L 9 44
            C 9 28, 14 14, 26 4
            Z
          `}
          fill={`url(#${gradId})`}
          stroke={theme.border}
          strokeWidth="2"
        />

        {/* Cockpit windshield */}
        <path
          d="M 26 11 C 32 16, 35 23, 35 30 L 17 30 C 17 23, 20 16, 26 11 Z"
          fill="#0f172a"
          stroke="#e2e8f0"
          strokeWidth="1.5"
        />
        <path
          d="M 22 16 Q 26 13 30 16"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Passenger seats / windows */}
        {Array.from({ length: rows }).map((_, rIdx) => {
          const y = seatStartY + rIdx * seatGapY;
          return [0, 1].map((cIdx) => {
            const seatNum = rIdx * 2 + cIdx;
            const isOccupied = seatNum < boarded;
            const x = cIdx === 0 ? 15 : 29;
            return (
              <g key={seatNum}>
                <rect
                  x={x}
                  y={y}
                  width="8"
                  height="11"
                  rx="3"
                  fill={isOccupied ? '#f8fafc' : 'rgba(15, 23, 42, 0.58)'}
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1"
                />
                {isOccupied && (
                  <rect
                    x={x + 1.5}
                    y={y + 2}
                    width="5"
                    height="3.5"
                    rx="1.5"
                    fill="#0f172a"
                  />
                )}
              </g>
            );
          });
        })}
      </svg>
    </div>
  );
}
