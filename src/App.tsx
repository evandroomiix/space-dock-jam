import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  HelpCircle,
  Layers,
  Lightbulb,
  Rocket,
  RotateCcw,
  Shuffle,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { ShipSvg } from './components/ShipSvg';
import { SpaceQueueTrack } from './components/SpaceQueueTrack';
import { SHIP_COLORS } from './game/colors';
import {
  canShipLaunch,
  isStuck,
  processBoarding,
  solveFromState,
} from './game/engine';
import { CAMPAIGN_LEVELS, getLevel } from './game/levels';
import { sfx } from './game/sound';
import type {
  DockShip,
  GameSnapshot,
  GameStatus,
  Ship,
  ShipColor,
} from './game/types';

const STORAGE_KEY_PROGRESS = 'space-dock-jam-progress-v1';

interface SavedProgress {
  currentLevel: number;
  completedLevels: number[];
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedProgress;
      if (typeof parsed.currentLevel === 'number') {
        return {
          currentLevel: parsed.currentLevel,
          completedLevels: Array.isArray(parsed.completedLevels)
            ? parsed.completedLevels
            : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { currentLevel: 1, completedLevels: [] };
}

export function App() {
  const initialProgress = useMemo(() => loadProgress(), []);
  const [levelId, setLevelId] = useState<number>(initialProgress.currentLevel);
  const [completedLevels, setCompletedLevels] = useState<number[]>(
    initialProgress.completedLevels
  );

  const level = useMemo(() => getLevel(levelId), [levelId]);

  const [ships, setShips] = useState<Ship[]>(() => level.ships);
  // Dock 0 = VIP slot, Docks 1..dockCount = regular angled docks
  const [vipDock, setVipDock] = useState<DockShip | null>(null);
  const [docks, setDocks] = useState<(DockShip | null)[]>(() =>
    Array.from({ length: level.dockCount }, () => null)
  );
  const [queue, setQueue] = useState<ShipColor[]>(() => level.queue);
  const [history, setHistory] = useState<GameSnapshot[]>([]);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState<GameStatus>('playing');

  // 3 Free Power-ups per level (no ads!)
  const [vipCharges, setVipCharges] = useState(2);
  const [arrangeCharges, setArrangeCharges] = useState(2);
  const [jumbleCharges, setJumbleCharges] = useState(2);
  const [vipMode, setVipMode] = useState(false);

  const [launchingIds, setLaunchingIds] = useState<string[]>([]);
  const [departingDocks, setDepartingDocks] = useState<
    Record<string, DockShip>
  >({});
  const [blockedShipId, setBlockedShipId] = useState<string | null>(null);
  const [docksShake, setDocksShake] = useState(false);
  const [hintShipId, setHintShipId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const startLevel = useCallback(
    (targetId: number) => {
      clearTimers();
      const nextLvl = getLevel(targetId);
      setLevelId(targetId);
      setShips(nextLvl.ships);
      setVipDock(null);
      setDocks(Array.from({ length: nextLvl.dockCount }, () => null));
      setQueue(nextLvl.queue);
      setHistory([]);
      setMoves(0);
      setStatus('playing');
      setVipCharges(2);
      setArrangeCharges(2);
      setJumbleCharges(2);
      setVipMode(false);
      setLaunchingIds([]);
      setDepartingDocks({});
      setHintShipId(null);
      setBlockedShipId(null);
      setShowLevels(false);
    },
    [clearTimers]
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_PROGRESS,
        JSON.stringify({ currentLevel: levelId, completedLevels })
      );
    } catch {
      // ignore
    }
  }, [levelId, completedLevels]);

  const handleToggleMute = () => {
    const next = !muted;
    sfx.muted = next;
    setMuted(next);
  };

  const runBoardingCycle = useCallback(
    (
      nextShips: Ship[],
      nextVip: DockShip | null,
      nextDocks: (DockShip | null)[],
      currQueue: ShipColor[]
    ) => {
      // Combine VIP + regular docks so VIP can board too!
      const combined = [nextVip, ...nextDocks];
      const boarding = processBoarding(combined, currQueue);

      if (boarding.boardedCount > 0) {
        sfx.playBoard();
      }

      combined.forEach((ld, idx) => {
        if (ld && boarding.docks[idx] === null) {
          sfx.playDepart();
          const key = idx === 0 ? 'vip' : `dock-${idx - 1}`;
          const fullCopy: DockShip = { ...ld, boarded: ld.capacity };
          setDepartingDocks((prev) => ({ ...prev, [key]: fullCopy }));
          const tDep = window.setTimeout(() => {
            setDepartingDocks((prev) => {
              const copy = { ...prev };
              delete copy[key];
              return copy;
            });
          }, 420);
          timersRef.current.push(tDep);
        }
      });

      const updatedVip = boarding.docks[0];
      const updatedRegular = boarding.docks.slice(1);
      setVipDock(updatedVip);
      setDocks(updatedRegular);
      setQueue(boarding.queue);

      if (boarding.queue.length === 0 && nextShips.length === 0) {
        const tWin = window.setTimeout(() => {
          setStatus('won');
          sfx.playWin();
          setCompletedLevels((prev) =>
            prev.includes(level.id) ? prev : [...prev, level.id]
          );
        }, 350);
        timersRef.current.push(tWin);
      } else if (
        updatedVip === null &&
        isStuck(
          nextShips,
          updatedRegular,
          boarding.queue,
          level.gridSize,
          level.asteroids
        )
      ) {
        const tLose = window.setTimeout(() => {
          setStatus('lost');
          sfx.playLose();
        }, 350);
        timersRef.current.push(tLose);
      }
    },
    [level.asteroids, level.gridSize, level.id]
  );

  const handleShipClick = (ship: Ship) => {
    if (status !== 'playing' || launchingIds.includes(ship.id)) return;

    // VIP Mode: pull ANY ship directly to VIP dock!
    if (vipMode) {
      if (vipDock !== null || departingDocks['vip']) {
        showToast('A vaga VIP já está ocupada!');
        setVipMode(false);
        return;
      }
      setVipMode(false);
      setVipCharges((c) => Math.max(0, c - 1));
      sfx.playLaunch();
      setLaunchingIds((prev) => [...prev, ship.id]);

      const tVip = window.setTimeout(() => {
        setLaunchingIds((prev) => prev.filter((id) => id !== ship.id));
        const nextShips = ships.filter((s) => s.id !== ship.id);
        setShips(nextShips);
        const newVip: DockShip = {
          id: ship.id,
          color: ship.color,
          capacity: ship.capacity,
          boarded: 0,
        };
        setMoves((m) => m + 1);
        runBoardingCycle(nextShips, newVip, docks, queue);
      }, 260);
      timersRef.current.push(tVip);
      return;
    }

    const freeDockIdx = docks.findIndex(
      (d, idx) => d === null && !departingDocks[`dock-${idx}`]
    );
    const activeShips = ships.filter((s) => !launchingIds.includes(s.id));
    const launchable = canShipLaunch(
      ship,
      activeShips,
      level.gridSize,
      level.asteroids
    );

    if (!launchable) {
      sfx.playBlocked();
      setBlockedShipId(ship.id);
      setTimeout(() => setBlockedShipId(null), 350);
      showToast('Pista obstruída! Use o VIP ou libere a frente.');
      return;
    }

    if (freeDockIdx === -1) {
      sfx.playBlocked();
      setDocksShake(true);
      setTimeout(() => setDocksShake(false), 380);
      showToast('Docas cheias! Tente Organizar ou use o VIP.');
      return;
    }

    setHistory((prev) => [
      ...prev,
      {
        ships,
        docks: docks.map((d) => (d ? { ...d } : null)),
        queue: [...queue],
        moves,
      },
    ]);
    setHintShipId(null);
    sfx.playLaunch();
    setLaunchingIds((prev) => [...prev, ship.id]);

    const tLaunch = window.setTimeout(() => {
      setLaunchingIds((prev) => prev.filter((id) => id !== ship.id));
      const nextShips = ships.filter((s) => s.id !== ship.id);
      setShips(nextShips);

      const nextDocks = docks.map((d) => (d ? { ...d } : null));
      nextDocks[freeDockIdx] = {
        id: ship.id,
        color: ship.color,
        capacity: ship.capacity,
        boarded: 0,
      };
      setMoves((m) => m + 1);
      runBoardingCycle(nextShips, vipDock, nextDocks, queue);
    }, 260);

    timersRef.current.push(tLaunch);
  };

  // Power-up 2: Arrange — pulls matching astronauts to the front for docked ships
  const handleArrange = () => {
    if (arrangeCharges <= 0 || status !== 'playing') return;
    const activeDockedColors = [vipDock, ...docks]
      .filter((d): d is DockShip => d !== null)
      .map((d) => d.color);

    if (activeDockedColors.length === 0) {
      showToast('Estacione pelo menos 1 nave para Organizar!');
      return;
    }

    const matching: ShipColor[] = [];
    const rest: ShipColor[] = [];
    for (const c of queue) {
      if (activeDockedColors.includes(c)) matching.push(c);
      else rest.push(c);
    }

    if (matching.length === 0) {
      showToast('Nenhum astronauta da fila combina com as docas.');
      return;
    }

    setArrangeCharges((c) => c - 1);
    const reordered = [...matching, ...rest];
    showToast('Fila organizada para embarque!');
    runBoardingCycle(ships, vipDock, docks, reordered);
  };

  // Power-up 3: Jumble — shuffles colors of remaining ships in the hangar
  const handleJumble = () => {
    if (jumbleCharges <= 0 || ships.length < 2 || status !== 'playing') return;
    setJumbleCharges((c) => c - 1);
    const colors = ships.map((s) => s.color);
    for (let i = colors.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
    setShips(ships.map((s, idx) => ({ ...s, color: colors[idx] })));
    sfx.playBoard();
    showToast('Cores das naves embaralhadas!');
  };

  const handleUndo = () => {
    if (history.length === 0 || launchingIds.length > 0) return;
    clearTimers();
    const last = history[history.length - 1];
    setShips(last.ships);
    setDocks(last.docks);
    setQueue(last.queue);
    setMoves(last.moves);
    setHistory((prev) => prev.slice(0, -1));
    setDepartingDocks({});
    setStatus('playing');
    setHintShipId(null);
  };

  const handleHint = () => {
    if (status !== 'playing' || launchingIds.length > 0) return;
    const result = solveFromState(
      ships,
      docks,
      queue,
      level.gridSize,
      level.asteroids,
      6000
    );
    if (result.solvable && result.hintShipId) {
      setHintShipId(result.hintShipId);
      showToast('Dica: lance a nave destacada em dourado!');
    } else {
      const launchable = ships.filter((s) =>
        canShipLaunch(s, ships, level.gridSize, level.asteroids)
      );
      if (launchable.length > 0) {
        setHintShipId(launchable[0].id);
        showToast('Use VIP ou Organizar para destravar!');
      }
    }
  };

  const cellPct = 100 / level.gridSize;

  return (
    <div className="app-shell">
      {/* Top HUD */}
      <header className="hud-bar">
        <button
          className="hud-circle-btn"
          onClick={() => startLevel(level.id)}
          title="Reiniciar Fase"
        >
          <RotateCcw size={18} strokeWidth={2.5} />
        </button>

        <button
          className="hud-level-pill"
          onClick={() => setShowLevels(true)}
          title="Selecionar Fase"
        >
          <Layers size={16} color="#38bdf8" />
          <span>Fase {level.id}</span>
        </button>

        <div className="hud-right">
          <button
            className="hud-circle-btn"
            onClick={handleToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            className="hud-circle-btn"
            onClick={() => setShowHelp(true)}
            title="Como Jogar"
          >
            <HelpCircle size={18} />
          </button>
        </div>
      </header>

      {/* Curved U-Shaped Astronaut Queue */}
      <SpaceQueueTrack queue={queue} />

      {/* Runway with Angled Docks + VIP Slot */}
      <section className="runway-strip">
        {/* VIP Dock */}
        {(() => {
          const departing = departingDocks['vip'];
          const active = departing ?? vipDock;
          return (
            <div
              className={`angled-dock vip ${active ? 'occupied' : ''} ${
                departing ? 'departing' : ''
              }`}
            >
              {active ? (
                <>
                  <div className="dock-ship-visual">
                    <ShipSvg
                      color={active.color}
                      length={active.capacity === 6 ? 3 : 2}
                      direction="up"
                      capacity={active.capacity}
                      boarded={active.boarded}
                      isLaunching={Boolean(departing)}
                      showArrow={false}
                    />
                  </div>
                  <div className="dock-counter">
                    {active.boarded}/{active.capacity}
                  </div>
                </>
              ) : (
                <span className="vip-label">VIP</span>
              )}
            </div>
          );
        })()}

        {/* Regular Angled Docks */}
        {docks.map((dock, idx) => {
          const departing = departingDocks[`dock-${idx}`];
          const active = departing ?? dock;
          return (
            <div
              key={idx}
              className={`angled-dock ${active ? 'occupied' : ''} ${
                departing ? 'departing' : ''
              } ${docksShake ? 'shake' : ''}`}
              style={
                active
                  ? { borderColor: SHIP_COLORS[active.color].border }
                  : undefined
              }
            >
              {active && (
                <>
                  <div className="dock-ship-visual">
                    <ShipSvg
                      color={active.color}
                      length={active.capacity === 6 ? 3 : 2}
                      direction="up"
                      capacity={active.capacity}
                      boarded={active.boarded}
                      isLaunching={Boolean(departing)}
                      showArrow={false}
                    />
                  </div>
                  <div className="dock-counter">
                    {active.boarded}/{active.capacity}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </section>

      {/* Hangar Grid */}
      <main className={`hangar-wrapper ${vipMode ? 'vip-active' : ''}`}>
        {vipMode && (
          <div className="vip-banner">
            👑 MODO VIP ATIVO: Toque em QUALQUER nave para puxar!
          </div>
        )}
        <div className="hangar-grid">
          <div
            className="grid-bg"
            style={{
              gridTemplateColumns: `repeat(${level.gridSize}, 1fr)`,
              gridTemplateRows: `repeat(${level.gridSize}, 1fr)`,
            }}
          >
            {Array.from({ length: level.gridSize * level.gridSize }).map(
              (_, i) => (
                <div key={i} className="grid-cell" />
              )
            )}
          </div>

          {level.asteroids.map((ast, i) => (
            <div
              key={`ast-${i}`}
              className="asteroid"
              style={{
                top: `${ast.row * cellPct}%`,
                left: `${ast.col * cellPct}%`,
                width: `${cellPct}%`,
                height: `${cellPct}%`,
              }}
            >
              <div className="asteroid-rock">🪨</div>
            </div>
          ))}

          {ships.map((ship) => {
            const isVertical =
              ship.direction === 'up' || ship.direction === 'down';
            const isLaunching = launchingIds.includes(ship.id);

            return (
              <button
                key={ship.id}
                onClick={() => handleShipClick(ship)}
                className={`ship-btn ${
                  isLaunching ? `launching launching-${ship.direction}` : ''
                } ${blockedShipId === ship.id ? 'blocked' : ''} ${
                  hintShipId === ship.id ? 'hinted' : ''
                }`}
                style={{
                  top: `${ship.row * cellPct}%`,
                  left: `${ship.col * cellPct}%`,
                  width: `${(isVertical ? 1 : ship.length) * cellPct}%`,
                  height: `${(isVertical ? ship.length : 1) * cellPct}%`,
                }}
              >
                <ShipSvg
                  color={ship.color}
                  length={ship.length}
                  direction={ship.direction}
                  capacity={ship.capacity}
                  isLaunching={isLaunching}
                  showArrow={true}
                />
              </button>
            );
          })}
        </div>
      </main>

      {/* 3 Tactile Power-Up Buttons (VIP, Organizar, Embaralhar) */}
      <footer className="powerups-bar">
        <button
          className={`powerup-btn ${vipMode ? 'active' : ''}`}
          onClick={() => setVipMode((v) => !v)}
          disabled={vipCharges <= 0 || vipDock !== null || status !== 'playing'}
        >
          <span className="powerup-badge">{vipCharges}</span>
          <Crown size={22} />
          <span className="powerup-label">VIP</span>
        </button>

        <button
          className="powerup-btn"
          onClick={handleArrange}
          disabled={arrangeCharges <= 0 || status !== 'playing'}
        >
          <span className="powerup-badge">{arrangeCharges}</span>
          <Wand2 size={22} />
          <span className="powerup-label">Organizar</span>
        </button>

        <button
          className="powerup-btn"
          onClick={handleJumble}
          disabled={jumbleCharges <= 0 || ships.length < 2 || status !== 'playing'}
        >
          <span className="powerup-badge">{jumbleCharges}</span>
          <Shuffle size={22} />
          <span className="powerup-label">Embaralhar</span>
        </button>
      </footer>

      {/* Quick Undo & Hint */}
      <div className="sub-controls">
        <button
          className="mini-link-btn"
          onClick={handleUndo}
          disabled={history.length === 0 || launchingIds.length > 0}
        >
          <Undo2 size={14} /> Desfazer
        </button>
        <button
          className="mini-link-btn"
          onClick={handleHint}
          disabled={status !== 'playing' || launchingIds.length > 0}
        >
          <Lightbulb size={14} /> Dica grátis
        </button>
      </div>

      {toast && <div className="toast">{toast}</div>}

      {/* Win / Lose Modal */}
      {status !== 'playing' && (
        <div className="overlay">
          <div className="modal-card">
            {status === 'won' ? (
              <>
                <Sparkles
                  size={44}
                  color="#38bdf8"
                  style={{ margin: '0 auto' }}
                />
                <div className="modal-title">Fase {level.id} Concluída!</div>
                <div className="modal-desc">
                  Você completou <strong>{level.name}</strong> em{' '}
                  <strong>{moves}</strong> jogadas, sem nenhuma propaganda!
                </div>
                <button
                  className="primary-btn"
                  onClick={() => startLevel(level.id + 1)}
                >
                  <Rocket size={18} />
                  <span>Próxima Fase ({level.id + 1})</span>
                </button>
                <button
                  className="secondary-btn"
                  onClick={() => startLevel(level.id)}
                >
                  Jogar Novamente
                </button>
              </>
            ) : (
              <>
                <div style={{ fontSize: '2.4rem' }}>🛸</div>
                <div className="modal-title">Docas Congestionadas!</div>
                <div className="modal-desc">
                  Todas as docas ficaram ocupadas sem combinar com a fila.
                </div>
                {history.length > 0 && (
                  <button className="primary-btn" onClick={handleUndo}>
                    <Undo2 size={18} />
                    <span>Desfazer Última Jogada</span>
                  </button>
                )}
                <button
                  className="secondary-btn"
                  onClick={() => startLevel(level.id)}
                >
                  Reiniciar Fase
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Level Selector Modal */}
      {showLevels && (
        <div className="overlay" onClick={() => setShowLevels(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Selecionar Fase</div>
            <div className="modal-desc">
              Todas as fases são verificadas para serem 100% possíveis.
            </div>
            <div className="levels-grid">
              {Array.from({
                length: Math.max(CAMPAIGN_LEVELS.length, levelId + 2),
              }).map((_, idx) => {
                const id = idx + 1;
                const isDone = completedLevels.includes(id);
                const isCurr = id === levelId;
                return (
                  <button
                    key={id}
                    className={`level-tile ${isCurr ? 'current' : ''} ${
                      isDone ? 'completed' : ''
                    }`}
                    onClick={() => startLevel(id)}
                  >
                    <span>{id}</span>
                    {isDone && <CheckCircle2 size={13} color="#34d399" />}
                  </button>
                );
              })}
            </div>
            <button
              className="secondary-btn"
              onClick={() => setShowLevels(false)}
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelp && (
        <div className="overlay" onClick={() => setShowHelp(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Como Jogar</div>
            <div className="modal-desc" style={{ textAlign: 'left' }}>
              <p style={{ marginBottom: 8 }}>
                <strong>1. Toque na nave:</strong> Se a pista na direção da seta
                estiver livre, ela sai soltando turbo até a doca.
              </p>
              <p style={{ marginBottom: 8 }}>
                <strong>2. Embarque:</strong> Os astronautas da passarela curva
                entram automaticamente nas naves da mesma cor.
              </p>
              <p>
                <strong>3. Poderes Grátis:</strong> Use <em>VIP</em> (puxa
                qualquer nave), <em>Organizar</em> (alinha a fila) e{' '}
                <em>Embaralhar</em> (troca as cores) sem anúncios!
              </p>
            </div>
            <button
              className="primary-btn"
              onClick={() => setShowHelp(false)}
            >
              Bora jogar!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
