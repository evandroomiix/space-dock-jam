import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  HelpCircle,
  Layers,
  Lightbulb,
  Rocket,
  RotateCcw,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
  Direction,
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

function DirectionIcon({ dir }: { dir: Direction }) {
  switch (dir) {
    case 'up':
      return <ArrowUp size={16} strokeWidth={2.8} />;
    case 'down':
      return <ArrowDown size={16} strokeWidth={2.8} />;
    case 'left':
      return <ArrowLeft size={16} strokeWidth={2.8} />;
    case 'right':
      return <ArrowRight size={16} strokeWidth={2.8} />;
  }
}

export function App() {
  const initialProgress = useMemo(() => loadProgress(), []);
  const [levelId, setLevelId] = useState<number>(initialProgress.currentLevel);
  const [completedLevels, setCompletedLevels] = useState<number[]>(
    initialProgress.completedLevels
  );

  const level = useMemo(() => getLevel(levelId), [levelId]);

  const [ships, setShips] = useState<Ship[]>(() => level.ships);
  const [docks, setDocks] = useState<(DockShip | null)[]>(() =>
    Array.from({ length: level.dockCount }, () => null)
  );
  const [queue, setQueue] = useState<ShipColor[]>(() => level.queue);
  const [history, setHistory] = useState<GameSnapshot[]>([]);
  const [moves, setMoves] = useState(0);
  const [status, setStatus] = useState<GameStatus>('playing');

  const [blockedShipId, setBlockedShipId] = useState<string | null>(null);
  const [docksShake, setDocksShake] = useState(false);
  const [hintShipId, setHintShipId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const startLevel = useCallback((targetId: number) => {
    const nextLvl = getLevel(targetId);
    setLevelId(targetId);
    setShips(nextLvl.ships);
    setDocks(Array.from({ length: nextLvl.dockCount }, () => null));
    setQueue(nextLvl.queue);
    setHistory([]);
    setMoves(0);
    setStatus('playing');
    setHintShipId(null);
    setBlockedShipId(null);
    setShowLevels(false);
  }, []);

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

  const handleShipClick = (ship: Ship) => {
    if (status !== 'playing') return;

    const freeDockIdx = docks.findIndex((d) => d === null);
    const launchable = canShipLaunch(
      ship,
      ships,
      level.gridSize,
      level.asteroids
    );

    if (!launchable) {
      sfx.playBlocked();
      setBlockedShipId(ship.id);
      setTimeout(() => setBlockedShipId(null), 380);
      showToast('Pista obstruída! Libere o caminho à frente primeiro.');
      return;
    }

    if (freeDockIdx === -1) {
      sfx.playBlocked();
      setDocksShake(true);
      setTimeout(() => setDocksShake(false), 380);
      showToast('Todas as docas estão ocupadas!');
      return;
    }

    // Save undo snapshot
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

    const nextShips = ships.filter((s) => s.id !== ship.id);
    const nextDocks = docks.map((d) => (d ? { ...d } : null));
    nextDocks[freeDockIdx] = {
      id: ship.id,
      color: ship.color,
      capacity: ship.capacity,
      boarded: 0,
    };

    const boarding = processBoarding(nextDocks, queue);
    if (boarding.boardedCount > 0) {
      setTimeout(() => sfx.playBoard(), 110);
    }
    if (boarding.departedColors.length > 0) {
      setTimeout(() => sfx.playDepart(), 200);
    }

    setShips(nextShips);
    setDocks(boarding.docks);
    setQueue(boarding.queue);
    setMoves((m) => m + 1);

    if (boarding.queue.length === 0 && nextShips.length === 0) {
      setStatus('won');
      setTimeout(() => sfx.playWin(), 240);
      setCompletedLevels((prev) =>
        prev.includes(level.id) ? prev : [...prev, level.id]
      );
      return;
    }

    if (
      isStuck(
        nextShips,
        boarding.docks,
        boarding.queue,
        level.gridSize,
        level.asteroids
      )
    ) {
      setStatus('lost');
      setTimeout(() => sfx.playLose(), 220);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setShips(last.ships);
    setDocks(last.docks);
    setQueue(last.queue);
    setMoves(last.moves);
    setHistory((prev) => prev.slice(0, -1));
    setStatus('playing');
    setHintShipId(null);
  };

  const handleHint = () => {
    if (status !== 'playing') return;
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
      // Fallback: pick any launchable ship whose color is earliest in queue
      const launchable = ships.filter((s) =>
        canShipLaunch(s, ships, level.gridSize, level.asteroids)
      );
      if (launchable.length > 0) {
        launchable.sort((a, b) => {
          const ia = queue.indexOf(a.color);
          const ib = queue.indexOf(b.color);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });
        setHintShipId(launchable[0].id);
        showToast('Sem solução garantida daqui — tente desfazer ou reiniciar!');
      }
    }
  };

  const cellPct = 100 / level.gridSize;
  const visibleQueue = queue.slice(0, 10);
  const extraQueueCount = Math.max(0, queue.length - visibleQueue.length);

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="top-bar">
        <div className="brand">
          <div className="brand-icon">
            <Rocket size={20} />
          </div>
          <div>
            <div className="brand-title">Space Dock Jam</div>
            <div className="brand-sub">100% Justo • Zero Anúncios</div>
          </div>
        </div>
        <div className="top-actions">
          <button
            className="icon-btn"
            onClick={() => setShowLevels(true)}
            title="Selecionar Fase"
          >
            <Layers size={16} />
            <span>Fase {level.id}</span>
          </button>
          <button
            className="icon-btn"
            onClick={handleToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button
            className="icon-btn"
            onClick={() => setShowHelp(true)}
            title="Como jogar"
          >
            <HelpCircle size={16} />
          </button>
        </div>
      </header>

      {/* Level Info */}
      <div className="level-header">
        <div>
          <div className="level-name">{level.name}</div>
          <div className="level-subtitle">{level.subtitle}</div>
        </div>
        <div className="stats-pill">
          Jogadas: {moves} • Naves: {ships.length}
        </div>
      </div>

      {/* Astronaut Boarding Queue */}
      <section className="queue-panel">
        <div className="panel-label">
          <span>Fila de Embarque</span>
          <span>{queue.length} astronautas</span>
        </div>
        <div className="queue-track">
          {queue.length === 0 ? (
            <span style={{ fontSize: '0.8rem', color: '#6ee7b7' }}>
              Todos os astronautas embarcaram!
            </span>
          ) : (
            <>
              {visibleQueue.map((color, idx) => {
                const theme = SHIP_COLORS[color];
                return (
                  <div
                    key={`${idx}-${color}`}
                    className={`astronaut ${idx === 0 ? 'first' : ''}`}
                    style={{ background: theme.bg }}
                    title={`Astronauta ${theme.name}`}
                  >
                    <div className="astronaut-visor" />
                  </div>
                );
              })}
              {extraQueueCount > 0 && (
                <span className="queue-more">+{extraQueueCount}</span>
              )}
            </>
          )}
        </div>
      </section>

      {/* Docking Bays */}
      <section
        className="docks-row"
        style={{
          gridTemplateColumns: `repeat(${level.dockCount}, minmax(0, 1fr))`,
        }}
      >
        {docks.map((dock, idx) => {
          if (!dock) {
            return (
              <div
                key={idx}
                className={`dock-slot ${docksShake ? 'shake' : ''}`}
              >
                <span className="dock-empty-text">Doca {idx + 1}</span>
              </div>
            );
          }

          const theme = SHIP_COLORS[dock.color];
          return (
            <div
              key={idx}
              className={`dock-slot occupied ${docksShake ? 'shake' : ''}`}
              style={{ borderColor: theme.border }}
            >
              <div
                className="dock-ship-badge"
                style={{
                  background: theme.bg,
                  borderColor: theme.border,
                  color: '#fff',
                }}
              >
                <Rocket size={13} />
                <span>
                  {dock.boarded}/{dock.capacity}
                </span>
              </div>
              <div className="seat-pips">
                {Array.from({ length: dock.capacity }).map((_, pIdx) => (
                  <span
                    key={pIdx}
                    className={`seat-pip ${pIdx < dock.boarded ? 'filled' : ''}`}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Hangar Grid */}
      <main className="hangar-wrapper">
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

          {/* Asteroids */}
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
              <div className="asteroid-rock" title="Asteroide (bloqueia pista)">
                🪨
              </div>
            </div>
          ))}

          {/* Ships */}
          {ships.map((ship) => {
            const isVertical =
              ship.direction === 'up' || ship.direction === 'down';
            const theme = SHIP_COLORS[ship.color];
            const launchable = canShipLaunch(
              ship,
              ships,
              level.gridSize,
              level.asteroids
            );

            return (
              <button
                key={ship.id}
                onClick={() => handleShipClick(ship)}
                className={`ship-btn ${blockedShipId === ship.id ? 'blocked' : ''} ${
                  hintShipId === ship.id ? 'hinted' : ''
                }`}
                style={{
                  top: `${ship.row * cellPct}%`,
                  left: `${ship.col * cellPct}%`,
                  width: `${(isVertical ? 1 : ship.length) * cellPct}%`,
                  height: `${(isVertical ? ship.length : 1) * cellPct}%`,
                }}
                aria-label={`Nave ${theme.name} com ${ship.capacity} lugares apontando para ${ship.direction}`}
              >
                <div
                  className={`ship-body ${isVertical ? 'vertical' : ''} ${
                    launchable ? 'launchable' : ''
                  }`}
                  style={{
                    background: theme.bg,
                    borderColor: theme.border,
                    boxShadow: launchable
                      ? `0 0 14px ${theme.glow}`
                      : '0 4px 10px rgba(0,0,0,0.45)',
                  }}
                >
                  {(ship.direction === 'up' || ship.direction === 'left') && (
                    <span className="ship-arrow">
                      <DirectionIcon dir={ship.direction} />
                    </span>
                  )}

                  <span className="ship-cap">{ship.capacity}</span>

                  {(ship.direction === 'down' || ship.direction === 'right') && (
                    <span className="ship-arrow">
                      <DirectionIcon dir={ship.direction} />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* Action Bar */}
      <footer className="controls-bar">
        <button
          className="action-btn"
          onClick={handleUndo}
          disabled={history.length === 0}
        >
          <Undo2 size={17} />
          <span>Desfazer</span>
        </button>
        <button
          className="action-btn hint"
          onClick={handleHint}
          disabled={status !== 'playing'}
        >
          <Lightbulb size={17} />
          <span>Dica</span>
        </button>
        <button className="action-btn" onClick={() => startLevel(level.id)}>
          <RotateCcw size={17} />
          <span>Reiniciar</span>
        </button>
      </footer>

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
                <div className="modal-title">Missão Cumprida!</div>
                <div className="modal-desc">
                  Você concluiu <strong>{level.name}</strong> em{' '}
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
                  Todas as docas ficaram ocupadas sem combinar com o próximo
                  astronauta da fila.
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
            <div className="modal-title">Selecionar Missão</div>
            <div className="modal-desc">
              Todas as fases são verificadas matematicamente para ter solução.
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
                <strong>1. Lance as naves:</strong> Toque em uma nave para
                enviá-la para uma doca livre. Ela só pode sair se não houver
                outra nave ou asteroide na direção da seta.
              </p>
              <p style={{ marginBottom: 8 }}>
                <strong>2. Embarque automático:</strong> Astronautas da fila
                entram automaticamente nas docas da mesma cor.
              </p>
              <p>
                <strong>3. Decolagem:</strong> Quando uma nave completa todos os
                assentos (4 ou 6), ela decola e libera a doca!
              </p>
            </div>
            <button
              className="primary-btn"
              onClick={() => setShowHelp(false)}
            >
              Entendi, bora jogar!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
