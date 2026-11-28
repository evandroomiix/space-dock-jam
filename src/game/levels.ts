import { canShipLaunch, getShipCells } from './engine';
import type { Direction, GridPoint, LevelConfig, Ship, ShipColor } from './types';

const COLORS: ShipColor[] = ['cyan', 'magenta', 'amber', 'emerald', 'violet'];

/**
 * Generates a guaranteed 100% solvable level deterministically from a seed/level number.
 * Strategy:
 * 1. Place non-overlapping ships on the grid (respecting asteroids).
 * 2. Simulate a valid launch sequence to ensure no deadlocks exist on the board.
 * 3. Construct the astronaut queue in the exact order ships can be boarded within `dockCount`.
 */
export function generateProceduralLevel(
  levelNumber: number,
  options?: {
    name?: string;
    subtitle?: string;
    gridSize?: number;
    dockCount?: number;
    targetShips?: number;
    asteroidCount?: number;
  }
): LevelConfig {
  let seed = levelNumber * 9301 + 49297;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const randInt = (min: number, max: number) =>
    Math.floor(rand() * (max - min + 1)) + min;

  const gridSize =
    options?.gridSize ??
    (levelNumber <= 2 ? 4 : levelNumber <= 5 ? 5 : levelNumber <= 8 ? 6 : 7);
  const dockCount = options?.dockCount ?? (levelNumber % 3 === 0 ? 4 : 5);
  const targetShips =
    options?.targetShips ?? Math.min(16, 4 + Math.floor(levelNumber * 1.2));
  const asteroidCount =
    options?.asteroidCount ??
    (levelNumber < 4 ? 0 : Math.min(4, Math.floor((levelNumber - 2) / 2)));

  for (let attempt = 0; attempt < 40; attempt++) {
    const occupied = new Set<string>();
    const asteroids: GridPoint[] = [];

    // Place asteroids away from outer corners
    for (let a = 0; a < asteroidCount; a++) {
      for (let tries = 0; tries < 20; tries++) {
        const r = randInt(1, gridSize - 2);
        const c = randInt(1, gridSize - 2);
        const key = `${r},${c}`;
        if (!occupied.has(key)) {
          occupied.add(key);
          asteroids.push({ row: r, col: c });
          break;
        }
      }
    }

    const ships: Ship[] = [];
    const directions: Direction[] = ['up', 'down', 'left', 'right'];

    for (let i = 0; i < targetShips * 6 && ships.length < targetShips; i++) {
      const length: 2 | 3 = rand() < 0.7 ? 2 : 3;
      const dir = directions[randInt(0, 3)];
      const isVertical = dir === 'up' || dir === 'down';

      const maxRow = isVertical ? gridSize - length : gridSize - 1;
      const maxCol = isVertical ? gridSize - 1 : gridSize - length;
      if (maxRow < 0 || maxCol < 0) continue;

      const row = randInt(0, maxRow);
      const col = randInt(0, maxCol);
      const color = COLORS[ships.length % Math.min(COLORS.length, 3 + Math.floor(levelNumber / 3))];

      const candidate: Ship = {
        id: `s-${levelNumber}-${ships.length + 1}`,
        color,
        row,
        col,
        length,
        direction: dir,
        capacity: length === 2 ? 4 : 6,
      };

      const cells = getShipCells(candidate);
      if (cells.every((pt) => !occupied.has(`${pt.row},${pt.col}`))) {
        cells.forEach((pt) => occupied.add(`${pt.row},${pt.col}`));
        ships.push(candidate);
      }
    }

    if (ships.length < Math.max(4, targetShips - 2)) continue;

    // Verify all ships can be launched in *some* order (peeling algorithm)
    let remaining = [...ships];
    const launchOrder: Ship[] = [];
    while (remaining.length > 0) {
      const free = remaining.filter((s) =>
        canShipLaunch(s, remaining, gridSize, asteroids)
      );
      if (free.length === 0) break;
      const picked = free[randInt(0, free.length - 1)];
      launchOrder.push(picked);
      remaining = remaining.filter((s) => s.id !== picked.id);
    }

    if (remaining.length > 0) {
      // Deadlocked board, retry with new layout
      continue;
    }

    // Build a guaranteed-solvable astronaut queue from the valid launchOrder!
    // We simulate docking ships in launchOrder (keeping at most `dockCount` active)
    // and interleaving their passengers slightly so it feels like a real puzzle.
    const queue: ShipColor[] = [];
    const activeDocks: { color: ShipColor; left: number }[] = [];
    let nextShipIdx = 0;

    while (nextShipIdx < launchOrder.length || activeDocks.length > 0) {
      while (activeDocks.length < Math.min(2, dockCount) && nextShipIdx < launchOrder.length) {
        const s = launchOrder[nextShipIdx++];
        activeDocks.push({ color: s.color, left: s.capacity });
      }

      if (activeDocks.length === 0) break;

      // Pick a docked ship to emit 1..2 passengers
      const dIdx = randInt(0, activeDocks.length - 1);
      const burst = Math.min(activeDocks[dIdx].left, randInt(1, 2));
      for (let b = 0; b < burst; b++) {
        queue.push(activeDocks[dIdx].color);
      }
      activeDocks[dIdx].left -= burst;
      if (activeDocks[dIdx].left <= 0) {
        activeDocks.splice(dIdx, 1);
      }
    }

    return {
      id: levelNumber,
      name: options?.name ?? `Setor ${levelNumber}`,
      subtitle: options?.subtitle ?? `Hangar ${gridSize}×${gridSize} • ${ships.length} Naves`,
      gridSize,
      dockCount,
      ships,
      asteroids,
      queue,
    };
  }

  // Fallback ultra-safe level
  return {
    id: levelNumber,
    name: options?.name ?? `Setor ${levelNumber}`,
    subtitle: 'Missão Padrão',
    gridSize: 4,
    dockCount: 4,
    ships: [
      { id: 'f1', color: 'cyan', row: 0, col: 0, length: 2, direction: 'left', capacity: 4 },
      { id: 'f2', color: 'magenta', row: 1, col: 2, length: 2, direction: 'right', capacity: 4 },
      { id: 'f3', color: 'amber', row: 2, col: 0, length: 2, direction: 'down', capacity: 4 },
      { id: 'f4', color: 'emerald', row: 0, col: 3, length: 2, direction: 'up', capacity: 4 },
    ],
    asteroids: [],
    queue: [
      'cyan', 'cyan', 'magenta', 'magenta',
      'cyan', 'cyan', 'magenta', 'magenta',
      'amber', 'amber', 'emerald', 'emerald',
      'amber', 'amber', 'emerald', 'emerald',
    ],
  };
}

function createSpiralLevel(): LevelConfig {
  const ships: Ship[] = [
    { id: 'sp-1', color: 'cyan', row: 0, col: 0, length: 2, direction: 'right', capacity: 4 },
    { id: 'sp-2', color: 'magenta', row: 0, col: 2, length: 2, direction: 'right', capacity: 4 },
    { id: 'sp-3', color: 'amber', row: 0, col: 4, length: 2, direction: 'right', capacity: 4 },
    { id: 'sp-4', color: 'emerald', row: 1, col: 5, length: 2, direction: 'down', capacity: 4 },
    { id: 'sp-5', color: 'violet', row: 3, col: 5, length: 2, direction: 'down', capacity: 4 },
    { id: 'sp-6', color: 'cyan', row: 5, col: 0, length: 2, direction: 'left', capacity: 4 },
    { id: 'sp-7', color: 'magenta', row: 5, col: 2, length: 2, direction: 'left', capacity: 4 },
    { id: 'sp-8', color: 'amber', row: 5, col: 4, length: 2, direction: 'left', capacity: 4 },
    { id: 'sp-9', color: 'emerald', row: 1, col: 0, length: 2, direction: 'up', capacity: 4 },
    { id: 'sp-10', color: 'violet', row: 3, col: 0, length: 2, direction: 'up', capacity: 4 },
    { id: 'sp-11', color: 'cyan', row: 1, col: 1, length: 2, direction: 'right', capacity: 4 },
    { id: 'sp-12', color: 'magenta', row: 1, col: 3, length: 2, direction: 'down', capacity: 4 },
    { id: 'sp-13', color: 'amber', row: 2, col: 1, length: 2, direction: 'down', capacity: 4 },
    { id: 'sp-14', color: 'emerald', row: 3, col: 2, length: 2, direction: 'right', capacity: 4 },
    { id: 'sp-15', color: 'violet', row: 4, col: 1, length: 2, direction: 'left', capacity: 4 },
    { id: 'sp-16', color: 'cyan', row: 4, col: 3, length: 2, direction: 'right', capacity: 4 },
  ];

  // Valid peel order: sp-3, sp-2, sp-6, sp-7, sp-9, sp-8, sp-1, sp-10, sp-5, sp-4, sp-15, sp-16, sp-14, sp-12, sp-11, sp-13
  const order = ['sp-3', 'sp-2', 'sp-6', 'sp-7', 'sp-9', 'sp-8', 'sp-1', 'sp-10', 'sp-5', 'sp-4', 'sp-15', 'sp-16', 'sp-14', 'sp-12', 'sp-11', 'sp-13'];
  const queue: ShipColor[] = [];
  for (const id of order) {
    const s = ships.find((x) => x.id === id)!;
    for (let i = 0; i < s.capacity; i++) queue.push(s.color);
  }

  return {
    id: 2,
    name: 'Espiral Orbital',
    subtitle: 'Desmonte a espiral de fora para dentro',
    gridSize: 6,
    dockCount: 4,
    ships,
    asteroids: [],
    queue,
  };
}

export const CAMPAIGN_LEVELS: LevelConfig[] = [
  generateProceduralLevel(1, {
    name: 'Primeiro Embarque',
    subtitle: 'Aprenda a liberar a pista de decolagem',
    gridSize: 5,
    dockCount: 4,
    targetShips: 7,
    asteroidCount: 0,
  }),
  createSpiralLevel(),
  generateProceduralLevel(3, {
    name: 'Tráfego Solar',
    subtitle: 'Apenas 4 docas disponíveis!',
    gridSize: 6,
    dockCount: 4,
    targetShips: 12,
    asteroidCount: 0,
  }),
  generateProceduralLevel(4, {
    name: 'Cinturão de Asteroides',
    subtitle: 'Rochas espaciais bloqueiam a passagem',
    gridSize: 5,
    dockCount: 4,
    targetShips: 7,
    asteroidCount: 2,
  }),
  generateProceduralLevel(5, {
    name: 'Estação Ômega',
    subtitle: 'Naves pesadas de 6 lugares entram em cena',
    gridSize: 5,
    dockCount: 5,
    targetShips: 8,
    asteroidCount: 2,
  }),
  generateProceduralLevel(6, {
    name: 'Cruzamento Quântico',
    subtitle: 'Planeje duas jogadas à frente',
    gridSize: 6,
    dockCount: 4,
    targetShips: 10,
    asteroidCount: 2,
  }),
  generateProceduralLevel(7, {
    name: 'Congestionamento Estelar',
    subtitle: 'Hangar lotado, espaço apertado',
    gridSize: 6,
    dockCount: 5,
    targetShips: 11,
    asteroidCount: 3,
  }),
  generateProceduralLevel(8, {
    name: 'Núcleo da Nebulosa',
    subtitle: 'Alta densidade de naves e asteroides',
    gridSize: 6,
    dockCount: 4,
    targetShips: 12,
    asteroidCount: 3,
  }),
  generateProceduralLevel(9, {
    name: 'Operação Hiperespaço',
    subtitle: 'Frota completa em manobra',
    gridSize: 7,
    dockCount: 5,
    targetShips: 14,
    asteroidCount: 3,
  }),
  generateProceduralLevel(10, {
    name: 'Desafio Comandante',
    subtitle: 'O teste definitivo da frota orbital',
    gridSize: 7,
    dockCount: 4,
    targetShips: 15,
    asteroidCount: 4,
  }),
];

export function getLevel(levelId: number): LevelConfig {
  const found = CAMPAIGN_LEVELS.find((l) => l.id === levelId);
  if (found) return found;
  return generateProceduralLevel(levelId);
}
