export type ShipColor = 'cyan' | 'magenta' | 'amber' | 'emerald' | 'violet';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface GridPoint {
  row: number;
  col: number;
}

export interface Ship {
  id: string;
  color: ShipColor;
  row: number;
  col: number;
  length: 2 | 3;
  direction: Direction;
  capacity: number;
}

export interface DockShip {
  id: string;
  color: ShipColor;
  capacity: number;
  boarded: number;
}

export interface LevelConfig {
  id: number;
  name: string;
  subtitle: string;
  gridSize: number;
  dockCount: number;
  ships: Ship[];
  asteroids: GridPoint[];
  queue: ShipColor[];
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameSnapshot {
  ships: Ship[];
  docks: (DockShip | null)[];
  queue: ShipColor[];
  moves: number;
}
