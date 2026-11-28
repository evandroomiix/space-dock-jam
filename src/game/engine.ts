import type { Direction, DockShip, GridPoint, LevelConfig, Ship, ShipColor } from './types';

export function getShipCells(ship: Ship): GridPoint[] {
  const cells: GridPoint[] = [];
  const isVertical = ship.direction === 'up' || ship.direction === 'down';
  for (let i = 0; i < ship.length; i++) {
    cells.push({
      row: isVertical ? ship.row + i : ship.row,
      col: isVertical ? ship.col : ship.col + i,
    });
  }
  return cells;
}

export function getDirectionDelta(dir: Direction): GridPoint {
  switch (dir) {
    case 'up':
      return { row: -1, col: 0 };
    case 'down':
      return { row: 1, col: 0 };
    case 'left':
      return { row: 0, col: -1 };
    case 'right':
      return { row: 0, col: 1 };
  }
}

/**
 * Returns true if the ship has an unobstructed straight-line path
 * from its nose all the way to the edge of the grid.
 */
export function canShipLaunch(
  ship: Ship,
  allShips: Ship[],
  gridSize: number,
  asteroids: GridPoint[] = []
): boolean {
  const occupied = new Set<string>();
  for (const other of allShips) {
    if (other.id === ship.id) continue;
    for (const cell of getShipCells(other)) {
      occupied.add(`${cell.row},${cell.col}`);
    }
  }
  for (const ast of asteroids) {
    occupied.add(`${ast.row},${ast.col}`);
  }

  const delta = getDirectionDelta(ship.direction);
  let r: number;
  let c: number;

  if (ship.direction === 'up') {
    r = ship.row - 1;
    c = ship.col;
  } else if (ship.direction === 'down') {
    r = ship.row + ship.length;
    c = ship.col;
  } else if (ship.direction === 'left') {
    r = ship.row;
    c = ship.col - 1;
  } else {
    r = ship.row;
    c = ship.col + ship.length;
  }

  while (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
    if (occupied.has(`${r},${c}`)) {
      return false;
    }
    r += delta.row;
    c += delta.col;
  }

  return true;
}

export interface BoardingResult {
  docks: (DockShip | null)[];
  queue: ShipColor[];
  boardedCount: number;
  departedColors: ShipColor[];
}

/**
 * Boards matching astronauts from the front of the queue into docked ships.
 * Full ships automatically depart from their dock.
 */
export function processBoarding(
  initialDocks: (DockShip | null)[],
  initialQueue: ShipColor[]
): BoardingResult {
  const docks = initialDocks.map((d) => (d ? { ...d } : null));
  const queue = [...initialQueue];
  let boardedCount = 0;
  const departedColors: ShipColor[] = [];

  let changed = true;
  while (changed && queue.length > 0) {
    changed = false;
    const nextPassenger = queue[0];
    const dockIdx = docks.findIndex(
      (d) => d !== null && d.color === nextPassenger && d.boarded < d.capacity
    );

    if (dockIdx !== -1) {
      const dockShip = docks[dockIdx]!;
      dockShip.boarded += 1;
      queue.shift();
      boardedCount += 1;
      changed = true;

      if (dockShip.boarded >= dockShip.capacity) {
        departedColors.push(dockShip.color);
        docks[dockIdx] = null;
      }
    }
  }

  return { docks, queue, boardedCount, departedColors };
}

export function isStuck(
  ships: Ship[],
  docks: (DockShip | null)[],
  queue: ShipColor[],
  gridSize: number,
  asteroids: GridPoint[]
): boolean {
  if (queue.length === 0 && ships.length === 0) return false;

  const hasFreeDock = docks.some((d) => d === null);
  if (!hasFreeDock) {
    // Check if front passenger can board any docked ship
    if (queue.length > 0) {
      const canBoard = docks.some(
        (d) => d !== null && d.color === queue[0] && d.boarded < d.capacity
      );
      if (canBoard) return false;
    }
    return true;
  }

  // Has free dock, check if at least one ship can launch
  if (ships.length > 0) {
    const anyLaunchable = ships.some((s) =>
      canShipLaunch(s, ships, gridSize, asteroids)
    );
    if (!anyLaunchable) return true;
  }

  return false;
}

interface SolverNode {
  ships: Ship[];
  docks: (DockShip | null)[];
  queue: ShipColor[];
  firstMoveId: string | null;
}

/**
 * BFS solver to find a winning first move (hint) or verify level solvability.
 */
export function solveFromState(
  ships: Ship[],
  docks: (DockShip | null)[],
  queue: ShipColor[],
  gridSize: number,
  asteroids: GridPoint[] = [],
  maxStates = 5000
): { solvable: boolean; hintShipId: string | null } {
  const initialBoarded = processBoarding(docks, queue);
  if (initialBoarded.queue.length === 0 && ships.length === 0) {
    return { solvable: true, hintShipId: null };
  }

  const visited = new Set<string>();
  const encode = (sList: Ship[], dList: (DockShip | null)[], qLen: number) => {
    const sIds = sList.map((s) => s.id).sort().join(',');
    const dStr = dList
      .map((d) => (d ? `${d.color[0]}${d.capacity - d.boarded}` : '_'))
      .sort()
      .join('|');
    return `${sIds}#${dStr}#${qLen}`;
  };

  const bfsQueue: SolverNode[] = [
    {
      ships,
      docks: initialBoarded.docks,
      queue: initialBoarded.queue,
      firstMoveId: null,
    },
  ];
  visited.add(encode(ships, initialBoarded.docks, initialBoarded.queue.length));

  let explored = 0;
  while (bfsQueue.length > 0 && explored < maxStates) {
    const node = bfsQueue.shift()!;
    explored += 1;

    const freeDockIdx = node.docks.findIndex((d) => d === null);
    if (freeDockIdx === -1) continue;

    // Prioritize ships whose color is near the front of the queue
    const launchable = node.ships.filter((s) =>
      canShipLaunch(s, node.ships, gridSize, asteroids)
    );
    launchable.sort((a, b) => {
      const idxA = node.queue.indexOf(a.color);
      const idxB = node.queue.indexOf(b.color);
      const scoreA = idxA === -1 ? 999 : idxA;
      const scoreB = idxB === -1 ? 999 : idxB;
      return scoreA - scoreB;
    });

    for (const ship of launchable) {
      const nextShips = node.ships.filter((s) => s.id !== ship.id);
      const nextDocks = node.docks.map((d) => (d ? { ...d } : null));
      nextDocks[freeDockIdx] = {
        id: ship.id,
        color: ship.color,
        capacity: ship.capacity,
        boarded: 0,
      };

      const res = processBoarding(nextDocks, node.queue);
      const firstMove = node.firstMoveId ?? ship.id;

      if (res.queue.length === 0 && nextShips.length === 0) {
        return { solvable: true, hintShipId: firstMove };
      }

      const key = encode(nextShips, res.docks, res.queue.length);
      if (!visited.has(key)) {
        visited.add(key);
        bfsQueue.push({
          ships: nextShips,
          docks: res.docks,
          queue: res.queue,
          firstMoveId: firstMove,
        });
      }
    }
  }

  return { solvable: false, hintShipId: null };
}

export function isLevelSolvable(level: LevelConfig): boolean {
  const emptyDocks: (DockShip | null)[] = Array.from(
    { length: level.dockCount },
    () => null
  );
  return solveFromState(
    level.ships,
    emptyDocks,
    level.queue,
    level.gridSize,
    level.asteroids,
    8000
  ).solvable;
}
