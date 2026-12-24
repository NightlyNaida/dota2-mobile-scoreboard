import { useEffect, useRef, useState } from 'react';
import { DemoControls } from './components/DemoControls';
import { MarketsList } from './components/MarketsList';
import { TabMedia } from './components/TabMedia';
import { TabOverview } from './components/TabOverview';
import { TabStats } from './components/TabStats';
import { DOTA_BG } from './data/dotaData';
import { useDotaSimulation } from './hooks/useDotaSimulation';
import type { MediaSubTab, SeriesFormat, StatsSubTab, WidgetMode } from './types/dota';
import { asset, cssAsset } from './utils/asset';

const MODE_TO_INDEX: Record<WidgetMode, number> = {
  stats: 0,
  overview: 1,
  media: 2,
};
const INDEX_TO_MODE: WidgetMode[] = ['stats', 'overview', 'media'];

export default function App() {
  const { state, setRunning, setSpeed, setPhase, addKill, triggerScenario, reset } =
    useDotaSimulation();

  const [mode, setMode] = useState<WidgetMode>('overview');
  const [mediaSub, setMediaSub] = useState<MediaSubTab>('stream');
  const [statsSub, setStatsSub] = useState<StatsSubTab>('maps');
  const [seriesFormat, setSeriesFormat] = useState<SeriesFormat>('bo3');
  const [expandedPlayers, setExpandedPlayers] = useState(false);
  const [isOverviewCollapsed, setIsOverviewCollapsed] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);

  const [dragPx, setDragPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const bodyScrollRef = useRef<HTMLElement>(null);
  const collapseLockUntilRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);
  const collapsedRef = useRef(false);
  const modeRef = useRef<WidgetMode>(mode);
  const gestureRef = useRef({
    active: false,
    axis: 'none' as 'none' | 'x' | 'y',
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDx: 0,
  });

  const slideIndex = MODE_TO_INDEX[mode];
  const isCollapsed = mode === 'overview' && isOverviewCollapsed;
  const isPlayersExpanded = mode === 'overview' && expandedPlayers && !isCollapsed;

  collapsedRef.current = isOverviewCollapsed;
  modeRef.current = mode;

  useEffect(() => {
    if (mode !== 'overview' && isOverviewCollapsed) {
      setIsOverviewCollapsed(false);
    }
  }, [mode, isOverviewCollapsed]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const scheduleCollapseSettleCheck = () => {
    if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      const el = bodyScrollRef.current;
      if (!el || modeRef.current !== 'overview') return;
      const st = el.scrollTop;
      if (collapsedRef.current && st <= 10) {
        collapseLockUntilRef.current = performance.now() + 420;
        setIsOverviewCollapsed(false);
      } else if (!collapsedRef.current && st > 36) {
        collapseLockUntilRef.current = performance.now() + 420;
        setExpandedPlayers(false);
        setIsOverviewCollapsed(true);
      }
    }, 430);
  };

  const handleBodyScroll = (e: React.UIEvent<HTMLElement>) => {
    if (mode !== 'overview') return;
    const now = performance.now();
    if (now < collapseLockUntilRef.current) return;

    const st = e.currentTarget.scrollTop;
    if (!isOverviewCollapsed && st > 28) {
      collapseLockUntilRef.current = now + 420;
      setExpandedPlayers(false);
      setIsOverviewCollapsed(true);
      scheduleCollapseSettleCheck();
    } else if (isOverviewCollapsed && st <= 10) {
      collapseLockUntilRef.current = now + 420;
      setIsOverviewCollapsed(false);
      scheduleCollapseSettleCheck();
    }
  };

  const expandFromCollapsed = () => {
    collapseLockUntilRef.current = performance.now() + 420;
    setIsOverviewCollapsed(false);
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openOverview = (players = false) => {
    setMode('overview');
    setIsOverviewCollapsed(false);
    setExpandedPlayers(players);
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMedia = (sub: MediaSubTab) => {
    setIsOverviewCollapsed(false);
    setExpandedPlayers(false);
    setMediaSub(sub);
    setMode('media');
  };

  const openStats = (sub: StatsSubTab) => {
    setIsOverviewCollapsed(false);
    setExpandedPlayers(false);
    setStatsSub(sub);
    setMode('stats');
  };

  const beginGesture = (x: number, y: number, target: EventTarget | null) => {
    if (
      target instanceof Element &&
      target.closest('.radar-vector-box, .dota-nw-bg-stage, .dota-nw-zoom-bar, .dota-kill-node')
    ) {
      return;
    }
    gestureRef.current = {
      active: true,
      axis: 'none',
      startX: x,
      startY: y,
      startTime: performance.now(),
      lastDx: 0,
    };
  };

  const moveGesture = (x: number, y: number) => {
    const g = gestureRef.current;
    if (!g.active) return;
    const dx = x - g.startX;
    const dy = y - g.startY;
    if (g.axis === 'none') {
      if (Math.hypot(dx, dy) < 8) return;
      g.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
    }
    if (g.axis !== 'x') return;
    g.lastDx = dx;
    const atEdge = (slideIndex === 0 && dx > 0) || (slideIndex === 2 && dx < 0);
    setIsDragging(true);
    setDragPx(atEdge ? dx * 0.25 : dx);
  };

  const endGesture = () => {
    const g = gestureRef.current;
    if (!g.active) return;
    const dx = g.lastDx;
    const dt = Math.max(1, performance.now() - g.startTime);
    const axis = g.axis;
    g.active = false;
    setIsDragging(false);
    setDragPx(0);

    if (axis !== 'x') return;
    const velocity = Math.abs(dx) / dt;
    if (Math.abs(dx) > 54 || (Math.abs(dx) > 26 && velocity > 0.32)) {
      if (dx < 0 && slideIndex < 2) {
        setMode(INDEX_TO_MODE[slideIndex + 1]);
        setExpandedPlayers(false);
      } else if (dx > 0 && slideIndex > 0) {
        setMode(INDEX_TO_MODE[slideIndex - 1]);
        setExpandedPlayers(false);
      }
    }
  };

  return (
    <div className="workspace-stage">
      <div className="phone-device">
        <div className="phone-screen">
          <header
            className={`app-header${isPlayersExpanded ? ' is-players-expanded' : ''}${
              isCollapsed ? ' is-collapsed' : ''
            }`}
            style={{ ['--header-bg' as string]: cssAsset(DOTA_BG) }}
          >
            <div className="app-navbar">
              <button
                type="button"
                className="nav-icon-btn"
                aria-label="Назад"
                onClick={() => openOverview(false)}
              >
                <img src={asset('assets/app/nav-back.svg')} alt="" />
              </button>

              <button
                type="button"
                className="nav-league"
                onClick={() => openOverview(false)}
              >
                <img
                  src={asset('assets/dota/icons/dota-logo.svg')}
                  alt="Dota 2"
                  className="nav-dota-ico"
                />
                <span>Dota 2. DreamLeague S25 · Playoffs</span>
                <img src={asset('assets/app/chevron-right.svg')} alt="" className="nav-chev-ico" />
              </button>

              <div className="nav-right-icons">
                <button type="button" className="nav-icon-btn" aria-label="Уведомления">
                  <img src={asset('assets/app/notifications.svg')} alt="" />
                </button>
                <button
                  type="button"
                  className={`nav-icon-btn${isFavorite ? ' is-fav' : ''}`}
                  aria-label="В избранное"
                  aria-pressed={isFavorite}
                  onClick={() => setIsFavorite((f) => !f)}
                >
                  <img src={asset('assets/app/favorite.svg')} alt="" />
                </button>
              </div>
            </div>

            <div
              className={`widget-stage${isDragging ? ' is-dragging' : ''}${
                isPlayersExpanded ? ' is-players-expanded' : ''
              }${isCollapsed ? ' is-collapsed' : ''}`}
              onTouchStart={(e) => {
                if (e.touches.length > 1) {
                  gestureRef.current.active = false;
                  setIsDragging(false);
                  setDragPx(0);
                  return;
                }
                const t = e.touches[0];
                beginGesture(t.clientX, t.clientY, e.target);
              }}
              onTouchMove={(e) => {
                if (e.touches.length > 1) {
                  gestureRef.current.active = false;
                  setIsDragging(false);
                  setDragPx(0);
                  return;
                }
                const t = e.touches[0];
                moveGesture(t.clientX, t.clientY);
              }}
              onTouchEnd={endGesture}
              onTouchCancel={endGesture}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                beginGesture(e.clientX, e.clientY, e.target);
              }}
              onMouseMove={(e) => moveGesture(e.clientX, e.clientY)}
              onMouseUp={endGesture}
              onMouseLeave={endGesture}
            >
              <div
                className={`carousel-track${isDragging ? ' is-dragging' : ''}`}
                style={{
                  transform: `translate3d(calc(${-slideIndex * (100 / 3)}% + ${dragPx}px), 0, 0)`,
                }}
              >
                <div
                  className={`carousel-slide${
                    !isDragging && mode !== 'stats' ? ' is-offscreen' : ''
                  }`}
                >
                  <TabStats
                    state={state}
                    subTab={statsSub}
                    onChangeSubTab={setStatsSub}
                    onBack={() => openOverview(false)}
                  />
                </div>

                <div
                  className={`carousel-slide${
                    !isDragging && mode !== 'overview' ? ' is-offscreen' : ''
                  }`}
                >
                  <TabOverview
                    state={state}
                    seriesFormat={seriesFormat}
                    onToggleSeriesFormat={() =>
                      setSeriesFormat((f) => (f === 'bo3' ? 'bo5' : 'bo3'))
                    }
                    expandedPlayers={expandedPlayers}
                    isCollapsed={isCollapsed}
                    onExpandFromCollapsed={expandFromCollapsed}
                    onTogglePlayers={() => setExpandedPlayers((v) => !v)}
                    onOpenMedia={openMedia}
                    onOpenStats={openStats}
                  />
                </div>

                <div
                  className={`carousel-slide${
                    !isDragging && mode !== 'media' ? ' is-offscreen' : ''
                  }`}
                >
                  <TabMedia
                    state={state}
                    subTab={mediaSub}
                    onChangeSubTab={setMediaSub}
                    onBack={() => openOverview(false)}
                  />
                </div>
              </div>
            </div>
          </header>

          <main
            ref={bodyScrollRef}
            className="app-body-scroll"
            onScroll={handleBodyScroll}
          >
            <MarketsList state={state} />
          </main>
        </div>
      </div>

      <button
        type="button"
        className="mobile-sim-fab"
        onClick={() => setMobileControlsOpen((v) => !v)}
        aria-label="Настройки симуляции"
        title="Симуляция матча"
      >
        ⚙
      </button>

      {mobileControlsOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={() => setMobileControlsOpen(false)}
          aria-hidden="true"
        />
      )}

      <DemoControls
        state={state}
        mode={mode}
        mediaSub={mediaSub}
        statsSub={statsSub}
        expandedPlayers={expandedPlayers}
        mobileOpen={mobileControlsOpen}
        onCloseMobile={() => setMobileControlsOpen(false)}
        onJumpOverview={openOverview}
        onJumpMedia={openMedia}
        onJumpStats={openStats}
        onSetRunning={setRunning}
        onSetSpeed={setSpeed}
        onSetPhase={setPhase}
        onAddKill={addKill}
        onScenario={triggerScenario}
        onReset={reset}
      />
    </div>
  );
}
