import { useEffect, useRef } from 'react';
import { SHIP_COLORS } from '../game/colors';
import { canShipLaunch } from '../game/engine';
import type { Direction, DockShip, GridPoint, Ship, ShipColor } from '../game/types';

export interface FlyingShipAnim {
  id: string;
  ship: Ship;
  targetDockKey: string; // 'vip' | 'dock-0' | ...
  waypoints: { x: number; y: number; angle: number }[];
  progress: number; // 0..1
  onArrive: () => void;
}

export interface DepartingShipAnim {
  dockKey: string;
  ship: DockShip;
  x: number;
  y: number;
  vy: number;
  alpha: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

interface GameCanvasProps {
  gridSize: number;
  ships: Ship[];
  asteroids: GridPoint[];
  docks: (DockShip | null)[];
  vipDock: DockShip | null;
  queue: ShipColor[];
  hintShipId: string | null;
  blockedShipId: string | null;
  vipMode: boolean;
  flyingShips: FlyingShipAnim[];
  departingShips: DepartingShipAnim[];
  onShipClick: (ship: Ship) => void;
}

const LOGICAL_W = 440;
const LOGICAL_H = 660;

// Zone constants
const QUEUE_H = 132;
const RUNWAY_Y = 132;
const RUNWAY_H = 88;
const HANGAR_Y = 232;
const HANGAR_PAD = 16;
const HANGAR_SIZE = LOGICAL_W - HANGAR_PAD * 2; // 408

function dirToAngle(dir: Direction): number {
  switch (dir) {
    case 'up':
      return 0;
    case 'right':
      return Math.PI / 2;
    case 'down':
      return Math.PI;
    case 'left':
      return -Math.PI / 2;
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGlossyShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  color: ShipColor,
  showArrow: boolean,
  capacity: number,
  boarded: number,
  isHinted: boolean
) {
  const theme = SHIP_COLORS[color];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft 3D drop shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  roundRectPath(ctx, -w / 2 + 2, -h / 2 + 5, w, h, Math.min(11, w * 0.32));
  ctx.fill();

  // Hint glow
  if (isHinted) {
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 16;
  }

  // Side wings / fins
  ctx.fillStyle = theme.solid;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.2;
  // Left fin
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 2, -h * 0.05);
  ctx.lineTo(-w / 2 - 4, h * 0.25);
  ctx.lineTo(-w / 2 - 4, h * 0.4);
  ctx.lineTo(-w / 2 + 2, h * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right fin
  ctx.beginPath();
  ctx.moveTo(w / 2 - 2, -h * 0.05);
  ctx.lineTo(w / 2 + 4, h * 0.25);
  ctx.lineTo(w / 2 + 4, h * 0.4);
  ctx.lineTo(w / 2 - 2, h * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main glossy hull
  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, theme.border);
  grad.addColorStop(0.55, theme.solid);
  grad.addColorStop(1, theme.solid);

  ctx.fillStyle = grad;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, Math.min(11, w * 0.32));
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isHinted ? '#fef08a' : theme.border;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Glossy roof bevel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundRectPath(ctx, -w / 2 + 4, -h / 2 + h * 0.24, w - 8, h * 0.64, 6);
  ctx.fill();

  // Cockpit windshield
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -w * 0.32, -h / 2 + 5, w * 0.64, Math.max(8, h * 0.14), 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Windshield reflection
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.18, -h / 2 + 8);
  ctx.lineTo(w * 0.18, -h / 2 + 8);
  ctx.stroke();

  if (showArrow) {
    // Crisp white directional arrow on roof
    const aw = Math.min(11, w * 0.32);
    const ah = Math.min(16, h * 0.22);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -ah + 2);
    ctx.lineTo(aw, -2);
    ctx.lineTo(aw * 0.42, -2);
    ctx.lineTo(aw * 0.42, ah);
    ctx.lineTo(-aw * 0.42, ah);
    ctx.lineTo(-aw * 0.42, -2);
    ctx.lineTo(-aw, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Docked seat indicators
    const rows = capacity / 2;
    const seatW = Math.max(5, w * 0.22);
    const seatH = Math.max(6, (h * 0.55) / rows - 3);
    for (let i = 0; i < capacity; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = col === 0 ? -seatW - 2 : 2;
      const sy = -h * 0.16 + row * (seatH + 3);
      ctx.fillStyle = i < boarded ? '#ffffff' : 'rgba(15, 23, 42, 0.5)';
      roundRectPath(ctx, sx, sy, seatW, seatH, 2.5);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function getDockPosition(dockKey: string, dockCount: number) {
  const totalSlots = dockCount + 1; // VIP + regular docks
  const slotW = 54;
  const gap = 8;
  const totalW = totalSlots * slotW + (totalSlots - 1) * gap;
  const startX = (LOGICAL_W - totalW) / 2 + slotW / 2;
  const idx = dockKey === 'vip' ? 0 : parseInt(dockKey.replace('dock-', ''), 10) + 1;
  return {
    x: startX + idx * (slotW + gap),
    y: RUNWAY_Y + RUNWAY_H / 2,
    angle: -0.18,
  };
}

export function getShipCenter(ship: Ship, gridSize: number) {
  const cell = HANGAR_SIZE / gridSize;
  const isVert = ship.direction === 'up' || ship.direction === 'down';
  const wCells = isVert ? 1 : ship.length;
  const hCells = isVert ? ship.length : 1;
  return {
    x: HANGAR_PAD + (ship.col + wCells / 2) * cell,
    y: HANGAR_Y + (ship.row + hCells / 2) * cell,
    cell,
  };
}

export function GameCanvas({
  gridSize,
  ships,
  asteroids,
  docks,
  vipDock,
  queue,
  hintShipId,
  blockedShipId,
  vipMode,
  flyingShips,
  departingShips,
  onShipClick,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const stateRef = useRef({
    gridSize,
    ships,
    asteroids,
    docks,
    vipDock,
    queue,
    hintShipId,
    blockedShipId,
    vipMode,
    flyingShips,
    departingShips,
  });

  stateRef.current = {
    gridSize,
    ships,
    asteroids,
    docks,
    vipDock,
    queue,
    hintShipId,
    blockedShipId,
    vipMode,
    flyingShips,
    departingShips,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    let rafId = 0;
    let lastTime = performance.now();

    const spawnSmoke = (x: number, y: number, color = 'rgba(255,255,255,0.8)') => {
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.6,
        radius: 3 + Math.random() * 4,
        color,
        alpha: 0.85,
        decay: 0.032,
      });
    };

    const render = (now: number) => {
      const dt = Math.min(32, now - lastTime) / 16.67;
      lastTime = now;

      const s = stateRef.current;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 1. Background Spaceport Deck
      const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(0.35, '#1e293b');
      bgGrad.addColorStop(1, '#0b1120');
      ctx.fillStyle = bgGrad;
      roundRectPath(ctx, 0, 0, LOGICAL_W, LOGICAL_H, 20);
      ctx.fill();

      // 2. Curved U-Shaped Walkway (Top)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(46, -10);
      ctx.lineTo(46, 56);
      ctx.bezierCurveTo(46, 114, 120, 118, LOGICAL_W / 2, 118);
      ctx.bezierCurveTo(LOGICAL_W - 120, 118, LOGICAL_W - 46, 114, LOGICAL_W - 46, 56);
      ctx.lineTo(LOGICAL_W - 46, -10);

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 42;
      ctx.stroke();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 34;
      ctx.stroke();

      // Boarding Gate
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      roundRectPath(ctx, LOGICAL_W / 2 - 26, 108, 52, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Draw Astronauts along U-track
      const visibleQ = s.queue.slice(0, 28);
      for (let rev = visibleQ.length - 1; rev >= 0; rev--) {
        const idx = rev;
        const color = visibleQ[idx];
        const theme = SHIP_COLORS[color];
        let ax = LOGICAL_W / 2;
        let ay = 112;
        let scale = 1;

        if (idx === 0) {
          ay = 112 + Math.sin(now * 0.007) * 2;
          scale = 1.15;
        } else if (idx <= 14) {
          const t = idx / 14;
          const angle = Math.PI * 0.5 + t * Math.PI * 0.78;
          ax = LOGICAL_W / 2 + Math.cos(angle) * 172;
          ay = 58 + Math.sin(angle) * 56 - (t > 0.72 ? (t - 0.72) * 145 : 0);
        } else {
          const t = (idx - 14) / 14;
          const angle = Math.PI * 0.5 - t * Math.PI * 0.78;
          ax = LOGICAL_W / 2 + Math.cos(angle) * 172;
          ay = 58 + Math.sin(angle) * 56 - (t > 0.72 ? (t - 0.72) * 145 : 0);
        }

        ctx.save();
        ctx.translate(ax, ay);
        ctx.scale(scale, scale);

        // Suit shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 9, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shoulders
        ctx.fillStyle = theme.solid;
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 3, 9, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Helmet
        ctx.fillStyle = theme.solid;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -3, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Visor
        ctx.fillStyle = '#0f172a';
        roundRectPath(ctx, -4.5, -5.5, 9, 4.5, 2);
        ctx.fill();

        ctx.restore();
      }

      // Queue counter pill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, LOGICAL_W / 2 - 42, 8, 84, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${s.queue.length} na fila`, LOGICAL_W / 2, 19);

      // 3. Orbital Runway Strip (Middle)
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, RUNWAY_Y, LOGICAL_W, RUNWAY_H);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, RUNWAY_Y);
      ctx.lineTo(LOGICAL_W, RUNWAY_Y);
      ctx.moveTo(0, RUNWAY_Y + RUNWAY_H);
      ctx.lineTo(LOGICAL_W, RUNWAY_Y + RUNWAY_H);
      ctx.stroke();

      // Draw Angled Docks (VIP + regular)
      const totalDocks = s.docks.length;
      for (let i = 0; i <= totalDocks; i++) {
        const key = i === 0 ? 'vip' : `dock-${i - 1}`;
        const pos = getDockPosition(key, totalDocks);
        const dockShip = i === 0 ? s.vipDock : s.docks[i - 1];

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(pos.angle);

        ctx.fillStyle = i === 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(15, 23, 42, 0.42)';
        ctx.strokeStyle = i === 0 ? '#fbbf24' : 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 2;
        if (i > 0 && !dockShip) ctx.setLineDash([5, 4]);
        roundRectPath(ctx, -24, -34, 48, 68, 9);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);

        if (i === 0 && !dockShip) {
          ctx.fillStyle = '#fbbf24';
          ctx.font = '900 12px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('VIP', 0, 0);
        }
        ctx.restore();

        if (dockShip) {
          drawGlossyShip(
            ctx,
            pos.x,
            pos.y,
            26,
            dockShip.capacity === 6 ? 54 : 44,
            pos.angle,
            dockShip.color,
            false,
            dockShip.capacity,
            dockShip.boarded,
            false
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 10px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${dockShip.boarded}/${dockShip.capacity}`, pos.x, pos.y + 34);
        }
      }

      // 4. Hangar Grid (Bottom)
      const cell = HANGAR_SIZE / s.gridSize;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.strokeStyle = s.vipMode ? '#fbbf24' : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = s.vipMode ? 3 : 1.5;
      roundRectPath(ctx, HANGAR_PAD - 4, HANGAR_Y - 4, HANGAR_SIZE + 8, HANGAR_SIZE + 8, 14);
      ctx.fill();
      ctx.stroke();

      // Subtle grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let g = 1; g < s.gridSize; g++) {
        const p = HANGAR_PAD + g * cell;
        ctx.beginPath();
        ctx.moveTo(p, HANGAR_Y);
        ctx.lineTo(p, HANGAR_Y + HANGAR_SIZE);
        ctx.stroke();

        const py = HANGAR_Y + g * cell;
        ctx.beginPath();
        ctx.moveTo(HANGAR_PAD, py);
        ctx.lineTo(HANGAR_PAD + HANGAR_SIZE, py);
        ctx.stroke();
      }

      // Asteroids
      for (const ast of s.asteroids) {
        const ax = HANGAR_PAD + (ast.col + 0.5) * cell;
        const ay = HANGAR_Y + (ast.row + 0.5) * cell;
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ax, ay, cell * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Compact Ships in Hangar
      const flyingIds = new Set(s.flyingShips.map((f) => f.id));
      const shipThickness = Math.min(34, cell * 0.62);

      for (const ship of s.ships) {
        if (flyingIds.has(ship.id)) continue;
        const center = getShipCenter(ship, s.gridSize);
        const shipLen = ship.length * cell - Math.max(8, cell * 0.16);
        let ox = 0;
        if (s.blockedShipId === ship.id) {
          ox = Math.sin(now * 0.08) * 4;
        }
        drawGlossyShip(
          ctx,
          center.x + ox,
          center.y,
          shipThickness,
          shipLen,
          dirToAngle(ship.direction),
          ship.color,
          true,
          ship.capacity,
          0,
          s.hintShipId === ship.id
        );
      }

      // 5. Flying Ships (Real Waypoint Flight + Smoke Trail!)
      for (let i = s.flyingShips.length - 1; i >= 0; i--) {
        const fly = s.flyingShips[i];
        fly.progress = Math.min(1, fly.progress + 0.038 * dt);

        const pts = fly.waypoints;
        const totalSegs = pts.length - 1;
        const segFloat = fly.progress * totalSegs;
        const segIdx = Math.min(totalSegs - 1, Math.floor(segFloat));
        const localT = segFloat - segIdx;
        const p0 = pts[segIdx];
        const p1 = pts[segIdx + 1];

        const fx = p0.x + (p1.x - p0.x) * localT;
        const fy = p0.y + (p1.y - p0.y) * localT;
        const fAngle = p0.angle + (p1.angle - p0.angle) * localT;

        // Shrink smoothly as it approaches the dock
        const scale = 1 - fly.progress * 0.18;
        spawnSmoke(fx, fy, 'rgba(255,255,255,0.75)');

        drawGlossyShip(
          ctx,
          fx,
          fy,
          shipThickness * scale,
          (fly.ship.length * cell - 10) * (1 - fly.progress * 0.3),
          fAngle,
          fly.ship.color,
          false,
          fly.ship.capacity,
          0,
          false
        );

        if (fly.progress >= 1) {
          const cb = fly.onArrive;
          s.flyingShips.splice(i, 1);
          cb();
        }
      }

      // 6. Departing Ships (Blast off upward!)
      for (let i = s.departingShips.length - 1; i >= 0; i--) {
        const dep = s.departingShips[i];
        dep.vy -= 0.45 * dt;
        dep.y += dep.vy * dt;
        dep.alpha -= 0.03 * dt;

        spawnSmoke(dep.x, dep.y + 20, '#fde047');

        ctx.save();
        ctx.globalAlpha = Math.max(0, dep.alpha);
        drawGlossyShip(
          ctx,
          dep.x,
          dep.y,
          26,
          dep.ship.capacity === 6 ? 54 : 44,
          0,
          dep.ship.color,
          false,
          dep.ship.capacity,
          dep.ship.capacity,
          false
        );
        ctx.restore();

        if (dep.alpha <= 0) {
          s.departingShips.splice(i, 1);
        }
      }

      // 7. Particles (Smoke / Thruster sparks)
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= p.decay * dt;
        if (p.alpha <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;

    if (y < HANGAR_Y || y > HANGAR_Y + HANGAR_SIZE) return;
    const cell = HANGAR_SIZE / gridSize;
    const col = Math.floor((x - HANGAR_PAD) / cell);
    const row = Math.floor((y - HANGAR_Y) / cell);
    if (col < 0 || col >= gridSize || row < 0 || row >= gridSize) return;

    const flyingIds = new Set(flyingShips.map((f) => f.id));
    const clicked = ships.find((ship) => {
      if (flyingIds.has(ship.id)) return false;
      const isVert = ship.direction === 'up' || ship.direction === 'down';
      const rEnd = isVert ? ship.row + ship.length - 1 : ship.row;
      const cEnd = isVert ? ship.col : ship.col + ship.length - 1;
      return row >= ship.row && row <= rEnd && col >= ship.col && col <= cEnd;
    });

    if (clicked) {
      onShipClick(clicked);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      className="game-canvas"
    />
  );
}

export function buildFlightWaypoints(
  ship: Ship,
  gridSize: number,
  targetDockKey: string,
  dockCount: number,
  isVip: boolean
) {
  const start = getShipCenter(ship, gridSize);
  const startAngle = dirToAngle(ship.direction);
  const dock = getDockPosition(targetDockKey, dockCount);

  if (isVip) {
    return [
      { x: start.x, y: start.y, angle: startAngle },
      { x: dock.x, y: dock.y, angle: dock.angle },
    ];
  }

  let exitX = start.x;
  let exitY = start.y;
  if (ship.direction === 'up') exitY = HANGAR_Y - 14;
  else if (ship.direction === 'down') exitY = HANGAR_Y + HANGAR_SIZE + 14;
  else if (ship.direction === 'left') exitX = HANGAR_PAD - 14;
  else if (ship.direction === 'right') exitX = HANGAR_PAD + HANGAR_SIZE + 14;

  // Route along the side/top perimeter up to the runway, then into the dock!
  const runwayEntryY = RUNWAY_Y + RUNWAY_H * 0.72;
  if (ship.direction === 'up') {
    return [
      { x: start.x, y: start.y, angle: startAngle },
      { x: exitX, y: runwayEntryY, angle: startAngle },
      { x: dock.x, y: dock.y, angle: dock.angle },
    ];
  }

  return [
    { x: start.x, y: start.y, angle: startAngle },
    { x: exitX, y: exitY, angle: startAngle },
    { x: exitX, y: runwayEntryY, angle: 0 },
    { x: dock.x, y: dock.y, angle: dock.angle },
  ];
}

// Keep unused import check clean if needed
export { canShipLaunch };
