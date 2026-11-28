import { SHIP_COLORS } from '../game/colors';
import type { ShipColor } from '../game/types';

interface AstronautSvgProps {
  color: ShipColor;
  isFirst?: boolean;
}

export function AstronautSvg({ color, isFirst = false }: AstronautSvgProps) {
  const theme = SHIP_COLORS[color];
  return (
    <div
      className={`astro-char ${isFirst ? 'first' : ''}`}
      title={`Astronauta ${theme.name}`}
    >
      <svg viewBox="0 0 36 44" width="32" height="38">
        {/* Backpack */}
        <rect
          x="5"
          y="19"
          width="26"
          height="14"
          rx="5"
          fill={theme.solid}
          stroke={theme.border}
          strokeWidth="1.5"
        />
        {/* Legs */}
        <rect x="10" y="32" width="6" height="9" rx="3" fill={theme.solid} stroke={theme.border} strokeWidth="1.2" />
        <rect x="20" y="32" width="6" height="9" rx="3" fill={theme.solid} stroke={theme.border} strokeWidth="1.2" />
        {/* Torso */}
        <rect
          x="9"
          y="20"
          width="18"
          height="15"
          rx="6"
          fill={theme.solid}
          stroke={theme.border}
          strokeWidth="1.5"
        />
        {/* Helmet */}
        <circle
          cx="18"
          cy="13"
          r="10"
          fill={theme.solid}
          stroke="#ffffff"
          strokeWidth="2"
        />
        {/* Visor */}
        <rect
          x="11"
          y="9"
          width="14"
          height="8"
          rx="4"
          fill="#0f172a"
          stroke="#bae6fd"
          strokeWidth="1.2"
        />
        {/* Visor shine */}
        <path
          d="M 13 11.5 L 17 11.5"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
