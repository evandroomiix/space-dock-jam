import { useEffect, useRef } from 'react';
import { SHIP_COLORS } from '../game/colors';
import { canShipLaunch } from '../game/engine';
import type { Direction, DockShip, GridPoint, Ship, ShipColor } from '../game/types';

export interface FlyingShipAnim {
  id: string;
  ship: Ship;
  targetDockKey: string;
  waypoints: { x: number; y: number; angle: number }[];
  progress: number;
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

const RUNWAY_Y = 136;
const RUNWAY_H = 84;
const HANGAR_Y = 230;
const HANGAR_PAD = 14;
const HANGAR_SIZE = LOGICAL_W - HANGAR_PAD * 2; // 412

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

/**
 * Chunky 3D-extruded toy-like spaceship/shuttle matching the Bus Fever Party
 * visual clarity: soft shadow, 3D side wall, side windows, windshield,
 * headlights, and crisp white roof arrow.
 */
function draw3DShip(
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

  const corner = Math.min(10, w * 0.28);

  // 1. Ground contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  roundRectPath(ctx, -w / 2 + 3, -h / 2 + 6, w, h, corner);
  ctx.fill();

  if (isHinted) {
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 16;
  }

  // 2. 3D Extruded Lower Body (gives chunky 3D depth)
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -w / 2, -h / 2 + 4, w, h, corner);
  ctx.fill();

  ctx.fillStyle = theme.solid;
  ctx.globalAlpha = 0.78;
  roundRectPath(ctx, -w / 2, -h / 2 + 4, w, h, corner);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 3. Main Upper Body
  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, theme.border);
  grad.addColorStop(0.5, theme.solid);
  grad.addColorStop(1, theme.solid);

  ctx.fillStyle = grad;
  roundRectPath(ctx, -w / 2, -h / 2, w, h - 2, corner);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isHinted ? '#fef08a' : '#ffffff';
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 4. Side Windows (left & right)
  ctx.fillStyle = '#1e293b';
  const winCount = h > 56 ? 3 : 2;
  const winH = (h * 0.45) / winCount - 2;
  for (let i = 0; i < winCount; i++) {
    const wy = -h * 0.14 + i * (winH + 2.5);
    ctx.fillRect(-w / 2 + 1.5, wy, 2.5, winH);
    ctx.fillRect(w / 2 - 4, wy, 2.5, winH);
  }

  // 5. Front Windshield + Headlights
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -w * 0.34, -h / 2 + 4, w * 0.68, Math.max(8, h * 0.16), 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Headlights
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(-w * 0.28, -h / 2 + 2.5, 2.2, 0, Math.PI * 2);
  ctx.arc(w * 0.28, -h / 2 + 2.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 6. Raised Roof Panel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  roundRectPath(ctx, -w * 0.36, -h * 0.22, w * 0.72, h * 0.58, 6);
  ctx.fill();

  if (showArrow) {
    // Crisp White Arrow on Roof
    const aw = Math.min(9.5, w * 0.3);
    const ah = Math.min(13, h * 0.22);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -ah + 1);
    ctx.lineTo(aw, -1);
    ctx.lineTo(aw * 0.42, -1);
    ctx.lineTo(aw * 0.42, ah);
    ctx.lineTo(-aw * 0.42, ah);
    ctx.lineTo(-aw * 0.42, -1);
    ctx.lineTo(-aw, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Docked seat indicators
    const rows = capacity / 2;
    const seatW = Math.max(4.5, w * 0.22);
    const seatH = Math.max(5, (h * 0.5) / rows - 2.5);
    for (let i = 0; i < capacity; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = col === 0 ? -seatW - 1.5 : 1.5;
      const sy = -h * 0.15 + row * (seatH + 2.5);
      ctx.fillStyle = i < boarded ? '#ffffff' : 'rgba(15, 23, 42, 0.48)';
      roundRectPath(ctx, sx, sy, seatW, seatH, 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function getDockPosition(dockKey: string, dockCount: number) {
  const totalSlots = dockCount + 1;
  const slotW = 52;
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

    const spawnSmoke = (x: number, y: number, color = 'rgba(255,255,255,0.85)') => {
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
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

      // 1. Bright Clean Spaceport Top + Hangar Floor (high contrast like screenshots!)
      ctx.fillStyle = '#e2e8f0';
      roundRectPath(ctx, 0, 0, LOGICAL_W, LOGICAL_H, 20);
      ctx.fill();

      // Top Plaza Background
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, 0, LOGICAL_W, RUNWAY_Y);

      // 2. Wide Curved U-Shaped Walkway (4 abreast, matching colors per row!)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(56, -10);
      ctx.lineTo(56, 56);
      ctx.bezierCurveTo(56, 118, 128, 120, LOGICAL_W / 2, 120);
      ctx.bezierCurveTo(LOGICAL_W - 128, 120, LOGICAL_W - 56, 118, LOGICAL_W - 56, 56);
      ctx.lineTo(LOGICAL_W - 56, -10);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 64;
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 56;
      ctx.stroke();
      ctx.restore();

      // Draw dense 4-abreast crowd of 3D-shaded cute passengers along U-track
      const visibleQ = s.queue.slice(0, 64);
      for (let rev = visibleQ.length - 1; rev >= 0; rev--) {
        const idx = rev;
        const color = visibleQ[idx];
        const theme = SHIP_COLORS[color];

        const rowSlot = Math.floor(idx / 4);
        const laneOffset = ((idx % 4) - 1.5) * 11; // 4 per row!

        let ax = LOGICAL_W / 2 + laneOffset;
        let ay = 114;

        if (rowSlot === 0) {
          ay = 114 + Math.sin(now * 0.008 + idx * 0.3) * 1.2;
        } else if (rowSlot <= 8) {
          const t = rowSlot / 8;
          const angle = Math.PI * 0.5 + t * Math.PI * 0.78;
          const rX = 164 + laneOffset;
          const rY = 56 + laneOffset * 0.55;
          ax = LOGICAL_W / 2 + Math.cos(angle) * rX;
          ay = 58 + Math.sin(angle) * rY - (t > 0.72 ? (t - 0.72) * 145 : 0);
        } else {
          const t = (rowSlot - 8) / 8;
          const angle = Math.PI * 0.5 - t * Math.PI * 0.78;
          const rX = 164 + laneOffset;
          const rY = 56 + laneOffset * 0.55;
          ax = LOGICAL_W / 2 + Math.cos(angle) * rX;
          ay = 58 + Math.sin(angle) * rY - (t > 0.72 ? (t - 0.72) * 145 : 0);
        }

        ctx.save();
        ctx.translate(ax, ay);

        // Soft drop shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.beginPath();
        ctx.arc(1, 3, 6.2, 0, Math.PI * 2);
        ctx.fill();

        // Rounded shoulders/body
        ctx.fillStyle = theme.solid;
        ctx.beginPath();
        ctx.ellipse(0, 2.5, 6.2, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3D Glossy Head
        const headGrad = ctx.createRadialGradient(-1.8, -2.5, 1, 0, 0, 6);
        headGrad.addColorStop(0, '#ffffff');
        headGrad.addColorStop(0.35, theme.border);
        headGrad.addColorStop(1, theme.solid);
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.arc(0, -1.2, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Queue count pill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      roundRectPath(ctx, LOGICAL_W / 2 - 42, 6, 84, 20, 10);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 10.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${s.queue.length} na fila`, LOGICAL_W / 2, 16);

      // 3. Dark Asphalt / Orbital Runway Strip (Middle)
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, RUNWAY_Y, LOGICAL_W, RUNWAY_H);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, RUNWAY_Y);
      ctx.lineTo(LOGICAL_W, RUNWAY_Y);
      ctx.moveTo(0, RUNWAY_Y + RUNWAY_H);
      ctx.lineTo(LOGICAL_W, RUNWAY_Y + RUNWAY_H);
      ctx.stroke();

      // Angled Docks
      const totalDocks = s.docks.length;
      for (let i = 0; i <= totalDocks; i++) {
        const key = i === 0 ? 'vip' : `dock-${i - 1}`;
        const pos = getDockPosition(key, totalDocks);
        const dockShip = i === 0 ? s.vipDock : s.docks[i - 1];

        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(pos.angle);

        ctx.fillStyle = i === 0 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(15, 23, 42, 0.25)';
        ctx.strokeStyle = i === 0 ? '#fbbf24' : 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        if (i > 0 && !dockShip) ctx.setLineDash([5, 4]);
        roundRectPath(ctx, -22, -32, 44, 64, 8);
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
          draw3DShip(
            ctx,
            pos.x,
            pos.y,
            26,
            dockShip.capacity === 6 ? 50 : 42,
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

      // 4. Clean Light Hangar Floor (Bottom)
      const cell = HANGAR_SIZE / s.gridSize;
      ctx.fillStyle = '#dbe4f0';
      roundRectPath(ctx, HANGAR_PAD - 4, HANGAR_Y - 4, HANGAR_SIZE + 8, HANGAR_SIZE + 8, 14);
      ctx.fill();
      if (s.vipMode) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Subtle tile seams
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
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

      // Asteroids / Energy Barriers
      for (const ast of s.asteroids) {
        const ax = HANGAR_PAD + (ast.col + 0.5) * cell;
        const ay = HANGAR_Y + (ast.row + 0.5) * cell;
        const r = cell * 0.36;
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        roundRectPath(ctx, ax - r, ay - r, r * 2, r * 2, 7);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax - r * 0.45, ay - r * 0.45);
        ctx.lineTo(ax + r * 0.45, ay + r * 0.45);
        ctx.moveTo(ax + r * 0.45, ay - r * 0.45);
        ctx.lineTo(ax - r * 0.45, ay + r * 0.45);
        ctx.stroke();
      }

      // Compact Chunky 3D Ships in Hangar
      const flyingIds = new Set(s.flyingShips.map((f) => f.id));
      const shipThickness = Math.min(34, cell * 0.72);

      for (const ship of s.ships) {
        if (flyingIds.has(ship.id)) continue;
        const center = getShipCenter(ship, s.gridSize);
        const shipLen = Math.min(ship.length * cell - 6, shipThickness * (ship.length === 3 ? 2.4 : 1.75));
        let ox = 0;
        if (s.blockedShipId === ship.id) {
          ox = Math.sin(now * 0.08) * 4;
        }
        draw3DShip(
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

      // 5. Flying Ships (Real Waypoint Flight + White Smoke Trail!)
      for (let i = s.flyingShips.length - 1; i >= 0; i--) {
        const fly = s.flyingShips[i];
        fly.progress = Math.min(1, fly.progress + 0.04 * dt);

        const pts = fly.waypoints;
        const totalSegs = pts.length - 1;
        const segFloat = fly.progress * totalSegs;
        const segIdx = Math.min(totalSegs - 1, Math.floor(segFloat));
        const localT = segFloat - segIdx;
        const p0 = pts[segIdx];
        const p1 = pts[segIdx + 1];

        const fx = p0.x + (p1.x - p0.x) * localT;
        const fy = p0.y + (p1.y - p0.y) * localT;
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const fAngle =
          segIdx === totalSegs - 1 && localT > 0.7
            ? p1.angle
            : Math.atan2(dy, dx) + Math.PI / 2;

        const scale = 1 - fly.progress * 0.2;
        spawnSmoke(fx, fy, 'rgba(255,255,255,0.85)');

        draw3DShip(
          ctx,
          fx,
          fy,
          shipThickness * scale,
          Math.min(fly.ship.length * cell - 6, 72) * (1 - fly.progress * 0.25),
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

      // 6. Departing Ships
      for (let i = s.departingShips.length - 1; i >= 0; i--) {
        const dep = s.departingShips[i];
        dep.vy -= 0.45 * dt;
        dep.y += dep.vy * dt;
        dep.alpha -= 0.03 * dt;

        spawnSmoke(dep.x, dep.y + 18, '#fde047');

        ctx.save();
        ctx.globalAlpha = Math.max(0, dep.alpha);
        draw3DShip(
          ctx,
          dep.x,
          dep.y,
          26,
          dep.ship.capacity === 6 ? 50 : 42,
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

      // 7. Particles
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

export { canShipLaunch };
