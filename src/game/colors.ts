import type { ShipColor } from './types';

export interface ColorTheme {
  name: string;
  bg: string;
  border: string;
  glow: string;
  solid: string;
  text: string;
}

export const SHIP_COLORS: Record<ShipColor, ColorTheme> = {
  cyan: {
    name: 'Ciano',
    bg: 'linear-gradient(135deg, #06b6d4 0%, #0284c7 100%)',
    border: '#67e8f9',
    glow: 'rgba(6, 182, 212, 0.5)',
    solid: '#22d3ee',
    text: '#083344',
  },
  magenta: {
    name: 'Magenta',
    bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
    border: '#f9a8d4',
    glow: 'rgba(236, 72, 153, 0.5)',
    solid: '#f472b6',
    text: '#500724',
  },
  amber: {
    name: 'Âmbar',
    bg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    border: '#fde68a',
    glow: 'rgba(245, 158, 11, 0.5)',
    solid: '#fbbf24',
    text: '#451a03',
  },
  emerald: {
    name: 'Esmeralda',
    bg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    border: '#6ee7b7',
    glow: 'rgba(16, 185, 129, 0.5)',
    solid: '#34d399',
    text: '#022c22',
  },
  violet: {
    name: 'Violeta',
    bg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
    border: '#c4b5fd',
    glow: 'rgba(139, 92, 246, 0.5)',
    solid: '#a78bfa',
    text: '#2e1065',
  },
};
