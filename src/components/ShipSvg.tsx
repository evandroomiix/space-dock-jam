import { SHIP_COLORS } from '../game/colors';
import type { Direction, ShipColor } from '../game/types';

interface ShipSvgProps {
  color: ShipColor;
  length: 2 | 3;
  direction: Direction;
  capacity: number;
  boarded?: number;
  isLaunching?: boolean;
  showArrow?: boolean;
}

/**
 * Chunky 3D-style top-down Spaceship with a crisp white directional arrow
 * on the roof, glossy cockpit, side fins, and 3D hull depth.
 */
export function ShipSvg({
  color,
  length,
  direction,
  capacity,
  boarded = 0,
  isLaunching = false,
  showArrow = true,
}: ShipSvgProps) {
  const theme = SHIP_COLORS[color];
  const isHeavy = length === 3;
  const isHorizontal = direction === 'left' || direction === 'right';
  const height = isHeavy ? 144 : 96;
  const width = 54;

  const rotation =
    direction === 'up'
      ? 0
      : direction === 'right'
        ? 90
        : direction === 'down'
          ? 180
          : 270;

  const gradId = `hull3d-${color}-${length}-${direction}`;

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
            <stop offset="50%" stopColor={theme.solid} />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* Thruster exhaust / smoke when launching */}
        {isLaunching && (
          <g className="thruster-flame">
            <circle cx="19" cy={height + 10} r="7" fill="rgba(255,255,255,0.75)" />
            <circle cx="35" cy={height + 14} r="6" fill="rgba(255,255,255,0.65)" />
            <path
              d={`M 16 ${height - 6} L 20 ${height + 24} L 24 ${height - 6} Z`}
              fill="#fde047"
            />
            <path
              d={`M 30 ${height - 6} L 34 ${height + 24} L 38 ${height - 6} Z`}
              fill="#fb923c"
            />
          </g>
        )}

        {/* 3D Drop Shadow / Bottom Hull Thickness */}
        <rect
          x="7"
          y="10"
          width={width - 14}
          height={height - 12}
          rx="14"
          fill="rgba(2, 6, 23, 0.6)"
        />

        {/* Side fins */}
        <path
          d={`M 9 ${height * 0.45} L 2 ${height * 0.65} L 2 ${height * 0.85} L 10 ${height * 0.8} Z`}
          fill={theme.solid}
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
        <path
          d={`M ${width - 9} ${height * 0.45} L ${width - 2} ${height * 0.65} L ${width - 2} ${height * 0.85} L ${width - 10} ${height * 0.8} Z`}
          fill={theme.solid}
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />

        {/* Main 3D Hull */}
        <rect
          x="7"
          y="4"
          width={width - 14}
          height={height - 12}
          rx="14"
          fill={`url(#${gradId})`}
          stroke={theme.border}
          strokeWidth="2.5"
        />

        {/* Glossy Roof Highlight */}
        <rect
          x="12"
          y="28"
          width={width - 24}
          height={height - 46}
          rx="9"
          fill="rgba(255, 255, 255, 0.16)"
        />

        {/* Front Cockpit Windshield */}
        <path
          d="M 14 14 Q 27 8 40 14 L 38 24 Q 27 21 16 24 Z"
          fill="#0f172a"
          stroke="#e2e8f0"
          strokeWidth="1.8"
        />
        <path
          d="M 19 15 Q 27 12 35 15"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Crisp White Directional Arrow on the Roof (Bus Fever style!) */}
        {showArrow && (
          <g transform={`translate(${width / 2}, ${height * 0.56})`}>
            <path
              d="M 0 -18 L 12 -3 L 5 -3 L 5 16 L -5 16 L -5 -3 L -12 -3 Z"
              fill="#ffffff"
              stroke="rgba(15, 23, 42, 0.35)"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Seat Pips when docked (if not showing arrow) */}
        {!showArrow && (
          <g>
            {Array.from({ length: capacity }).map((_, i) => {
              const col = i % 2;
              const row = Math.floor(i / 2);
              const x = col === 0 ? 15 : 29;
              const y = 34 + row * (isHeavy ? 26 : 22);
              const filled = i < boarded;
              return (
                <rect
                  key={i}
                  x={x}
                  y={y}
                  width="10"
                  height="14"
                  rx="4"
                  fill={filled ? '#ffffff' : 'rgba(15, 23, 42, 0.55)'}
                  stroke="rgba(255,255,255,0.65)"
                  strokeWidth="1.2"
                />
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}
