import React, { useMemo, useRef, useState } from 'react';
import { DOTA_BG, ITEM_ICONS, ITEM_LABELS, TEAMS } from '../data/dotaData';
import { fmtGameTime, fmtGold } from '../hooks/useDotaSimulation';
import type {
  DotaMatchState,
  MediaSubTab,
  SeriesFormat,
  Side,
  StatsSubTab,
} from '../types/dota';
import { asset, cssAsset } from '../utils/asset';
import { EdgeEarHandle } from './EdgeEarHandle';
import { EventFeedChip } from './EventFeedChip';

interface TabOverviewProps {
  state: DotaMatchState;
  seriesFormat: SeriesFormat;
  onToggleSeriesFormat: () => void;
  expandedPlayers: boolean;
  isCollapsed: boolean;
  onExpandFromCollapsed: () => void;
  onTogglePlayers: () => void;
  onOpenMedia: (sub: MediaSubTab) => void;
  onOpenStats: (sub: StatsSubTab) => void;
}

const LANES: { key: 'top' | 'mid' | 'bot'; label: string }[] = [
  { key: 'top', label: 'TOP' },
  { key: 'mid', label: 'MID' },
  { key: 'bot', label: 'BOT' },
];

// Bottom objectives plate silhouette matching BetBoom SocialPullHandle concave S-curve ears
const BOTTOM_EAR_STROKE_D =
  'M 0 50 C 9 50, 12 36, 15 21 C 18 7, 23 1, 33 1 H 311 C 321 1, 326 7, 329 21 C 332 36, 335 50, 344 50';

const GW = 376;
const GH = 238;
const X_CENTER = GW / 2; // 188 — exact horizontal center
const X_GRID_LEFT = 56; // grid starts right after the left Y-axis legend
const X_GRID_RIGHT = GW - 34; // grid stops neatly before the right ear
const Y_TOP = 64; // +scaleK line (below header & feed)
const Y_BOT = 164; // -scaleK line (above time legend & bottom ear)
const Y_MID = (Y_TOP + Y_BOT) / 2; // 114
const Y_HALF = (Y_BOT - Y_TOP) / 2; // 50
const PX_PER_MIN = 11.5; // smooth scrollable density

export const TabOverview: React.FC<TabOverviewProps> = ({
  state,
  seriesFormat,
  onToggleSeriesFormat,
  expandedPlayers,
  isCollapsed,
  onExpandFromCollapsed,
  onTogglePlayers,
  onOpenMedia,
  onOpenStats,
}) => {
  const isDraft = state.phase === 'draft';
  const isPause = state.phase === 'pause';
  const latestFeed = state.feed[state.feed.length - 1];
  const pipsCount = seriesFormat === 'bo5' ? 3 : 2;

  const radiantNW = state.players.radiant.reduce((sum, p) => sum + p.netWorth, 0);
  const direNW = state.players.dire.reduce((sum, p) => sum + p.netWorth, 0);

  // Horizontal timeline scroll state (null = locked to live NOW at x=50%)
  const [scrubMin, setScrubMin] = useState<number | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startMin: 0,
    moved: false,
  });

  const liveMin = Math.max(1, state.gameTimeSec / 60);
  const centerMin = scrubMin === null ? liveMin : Math.max(0, Math.min(liveMin, scrubMin));
  const isScrubbed = scrubMin !== null && liveMin - centerMin > 0.35;

  // Build normalized time-series synced to current live gameTime & live goldDiff
  const series = useMemo(() => {
    const base = state.chart.map((p) => ({ minute: p.minute, goldDiff: p.goldDiff }));
    if (base.length === 0) {
      return [
        { minute: 0, goldDiff: 0 },
        { minute: liveMin, goldDiff: state.goldDiff },
      ];
    }
    const last = base[base.length - 1];
    if (liveMin > last.minute + 0.15) {
      base.push({ minute: liveMin, goldDiff: state.goldDiff });
    } else {
      base[base.length - 1] = { minute: liveMin, goldDiff: state.goldDiff };
    }
    return base;
  }, [state.chart, state.goldDiff, liveMin]);

  // Interpolate Net Worth difference at the centered playhead (centerMin)
  const centerGold = useMemo(() => {
    if (!isScrubbed) return state.goldDiff;
    if (centerMin <= series[0].minute) return series[0].goldDiff;
    for (let i = 1; i < series.length; i++) {
      const a = series[i - 1];
      const b = series[i];
      if (centerMin <= b.minute) {
        const span = Math.max(0.001, b.minute - a.minute);
        const t = (centerMin - a.minute) / span;
        return Math.round(a.goldDiff + (b.goldDiff - a.goldDiff) * t);
      }
    }
    return state.goldDiff;
  }, [isScrubbed, centerMin, series, state.goldDiff]);

  const activeLeadSide: Side = centerGold >= 0 ? 'radiant' : 'dire';
  const liveLeadSide: Side = state.goldDiff >= 0 ? 'radiant' : 'dire';

  // Compute real per-lane push (T1, T2, Rax destroyed on enemy side) from live structures
  const getLaneSegments = (attacker: Side, lane: 'top' | 'mid' | 'bot') => {
    const defender: Side = attacker === 'radiant' ? 'dire' : 'radiant';
    const laneStructs = state.structures.filter(
      (s) => s.side === defender && s.lane === lane,
    );
    const t1 = laneStructs.find((s) => s.id.includes('-t1-'));
    const t2 = laneStructs.find((s) => s.id.includes('-t2-'));
    const rax = laneStructs.find((s) => s.kind === 'barracks');
    return [
      { id: 't1', pushed: t1 ? !t1.alive : false },
      { id: 't2', pushed: t2 ? !t2.alive : false },
      { id: 'rax', pushed: rax ? !rax.alive : false },
    ];
  };

  // Dynamic clean 5K Y-scale
  const rawPeak = Math.max(
    5000,
    Math.abs(state.goldDiff),
    ...series.map((p) => Math.abs(p.goldDiff)),
  );
  const scaleK = Math.ceil((rawPeak * 1.18) / 5000) * 5;
  const maxAbs = scaleK * 1000;
  const halfScaleLabel = scaleK % 2 === 0 ? `${scaleK / 2}K` : `${(scaleK / 2).toFixed(1)}K`;

  const xOfMin = (m: number) => X_CENTER + (m - centerMin) * PX_PER_MIN;
  const yOfGold = (g: number) => {
    const clamped = Math.max(-maxAbs, Math.min(maxAbs, g));
    return Y_MID - (clamped / maxAbs) * Y_HALF;
  };

  const gCoords = series.map((p) => ({
    x: xOfMin(p.minute),
    y: yOfGold(p.goldDiff),
    val: p.goldDiff,
    minute: p.minute,
  }));

  const buildChartPath = () => {
    if (gCoords.length < 2) return '';
    return gCoords
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
  };

  const lineD = buildChartPath();
  const areaD =
    gCoords.length >= 2
      ? `${lineD} L ${gCoords[gCoords.length - 1].x.toFixed(1)} ${Y_MID} L ${gCoords[0].x.toFixed(1)} ${Y_MID} Z`
      : '';

  const centerY = yOfGold(centerGold);
  const centerYPct = (centerY / GH) * 100;
  const liveX = xOfMin(liveMin);

  // Horizontal grid lines strictly within the graph frame (+scaleK down to -scaleK)
  const hGridSteps = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];

  // Vertical time grid lines (every 2.5 min) strictly inside [X_GRID_LEFT, X_GRID_RIGHT]
  const minVisibleMin = Math.floor((centerMin - X_CENTER / PX_PER_MIN) / 2.5) * 2.5 - 2.5;
  const maxVisibleMin = Math.ceil((centerMin + X_CENTER / PX_PER_MIN) / 2.5) * 2.5 + 2.5;
  const vGridLines: { m: number; x: number; major: boolean }[] = [];
  for (let m = Math.max(0, minVisibleMin); m <= maxVisibleMin; m += 2.5) {
    const x = xOfMin(m);
    if (x >= X_GRID_LEFT && x <= X_GRID_RIGHT) {
      vGridLines.push({ m, x, major: Math.abs(m % 5) < 0.01 });
    }
  }
  const timeTicks = vGridLines.filter((t) => t.major && t.x >= X_GRID_LEFT + 4 && t.x <= X_GRID_RIGHT - 4);

  // Horizontal drag & wheel pan handlers for the Net Worth chart
  const handleChartPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startMin: centerMin,
      moved: false,
    };
    setIsPanning(true);
  };

  const handleChartPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = panRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - p.startX;
    if (Math.abs(dx) > 3) p.moved = true;
    const nextMin = Math.max(0, Math.min(liveMin, p.startMin - dx / PX_PER_MIN));
    if (liveMin - nextMin < 0.25) {
      setScrubMin(null);
    } else {
      setScrubMin(nextMin);
    }
  };

  const handleChartPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = panRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    e.stopPropagation();
    p.active = false;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleChartWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (Math.abs(delta) < 1) return;
    e.preventDefault();
    e.stopPropagation();
    const nextMin = Math.max(0, Math.min(liveMin, centerMin + delta / (PX_PER_MIN * 2.4)));
    if (liveMin - nextMin < 0.25) {
      setScrubMin(null);
    } else {
      setScrubMin(nextMin);
    }
  };

  const fxClass =
    state.fx === 'roshan'
      ? 'm-fx--roshan'
      : state.fx === 'firstblood'
        ? 'm-fx--blood'
        : state.fx === 'teamfight'
          ? 'm-fx--fight'
          : state.fx === 'tower'
            ? 'm-fx--tower'
            : '';

  const roshanText =
    state.roshanStatus === 'alive'
      ? 'Рошан жив'
      : `Рошан ${fmtGameTime(state.roshanRespawnSec)}`;

  const yLegendItems = [
    { label: `+${scaleK}K`, y: Y_TOP, isZero: false },
    { label: `+${halfScaleLabel}`, y: Y_TOP + Y_HALF / 2, isZero: false },
    { label: '0', y: Y_MID, isZero: true },
    { label: `+${halfScaleLabel}`, y: Y_BOT - Y_HALF / 2, isZero: false },
    { label: `+${scaleK}K`, y: Y_BOT, isZero: false },
  ];

  return (
    <div
      className={`stage-slot stage-overview${expandedPlayers && !isCollapsed ? ' is-expanded' : ''}${
        isCollapsed ? ' is-collapsed' : ''
      }`}
    >
      {/* Morphing Glass Card */}
      <div
        className={`m-card m-card--morph${expandedPlayers && !isCollapsed ? ' is-expanded' : ''}${
          isCollapsed ? ' is-collapsed' : ''
        }${isDraft && !expandedPlayers && !isCollapsed ? ' is-draft' : ''}`}
        style={{ ['--card-bg' as string]: cssAsset(DOTA_BG) }}
        onClick={isCollapsed ? onExpandFromCollapsed : undefined}
      >
        <div key={state.fxNonce} className={`m-fx ${fxClass}`} aria-hidden="true" />

        {/* LAYER 1: MACRO OVERVIEW / DRAFT / SCROLL-COLLAPSED */}
        <div
          className={`m-view-layer m-view-layer--macro${
            expandedPlayers && !isCollapsed ? ' is-hidden' : ' is-shown'
          }${isCollapsed ? ' is-collapsed' : ''}`}
          aria-hidden={expandedPlayers && !isCollapsed}
        >
          {isDraft && !isCollapsed ? (
            <div className="dota-draft-card">
              <div className="dota-draft-top">
                <div className="dota-draft-team">
                  <span className="side-bar side-bar--radiant" />
                  <img src={asset(TEAMS.radiant.logo)} alt="" />
                  <b>{TEAMS.radiant.name}</b>
                </div>
                <span className="dota-draft-timer">
                  <i className="m-live-dot" />
                  PICK 0:{String(state.draftTimerSec).padStart(2, '0')}
                </span>
                <div className="dota-draft-team is-right">
                  <b>{TEAMS.dire.name}</b>
                  <img src={asset(TEAMS.dire.logo)} alt="" />
                  <span className="side-bar side-bar--dire" />
                </div>
              </div>

              <div className="dota-draft-rows">
                {(['radiant', 'dire'] as Side[]).map((side) => {
                  const pickedCount = 3;
                  const isPickingSide = state.draftActiveSide === side;
                  return (
                    <div key={side} className={`dota-draft-side dota-draft-side--${side}`}>
                      <div className="dota-draft-picks">
                        {state.players[side].map((p, idx) => {
                          const picked = idx < pickedCount;
                          const picking = isPickingSide && idx === pickedCount;
                          return (
                            <div
                              key={p.id}
                              className={`dota-draft-slot${picked ? ' is-picked' : ''}${
                                picking ? ' is-picking' : ''
                              }`}
                            >
                              {picked ? (
                                <>
                                  <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                                  <span>{p.name}</span>
                                </>
                              ) : (
                                <div className="dota-draft-empty">
                                  <img src={asset('assets/dota/icons/dota-logo.svg')} alt="" />
                                  {picking && (
                                    <em>0:{String(state.draftTimerSec).padStart(2, '0')}</em>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="dota-draft-bans">
                        {state.bans[side].map((banImg, bi) => (
                          <div key={bi} className="dota-draft-ban">
                            <img src={asset(banImg)} alt="" />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* FULL-BLEED SCROLLABLE NET WORTH GRAPH BG + FROSTED SIDE EARS + EAR-SHAPED BOTTOM OBJECTIVES */
            <>
              {/* #1 PRIORITY: FULL-BLEED SCROLLABLE NET WORTH BACKGROUND (fills entire card behind ears!) */}
              <div
                className={`dota-nw-bg-stage${isPanning ? ' is-panning' : ''}`}
                onPointerDown={handleChartPointerDown}
                onPointerMove={handleChartPointerMove}
                onPointerUp={handleChartPointerEnd}
                onPointerCancel={handleChartPointerEnd}
                onWheel={handleChartWheel}
                onDoubleClick={() => setScrubMin(null)}
                title="Потяните влево/вправо, чтобы проскроллить график по времени"
              >
                {/* Full-card SVG dense thin grid + smooth Net Worth curve */}
                <svg
                  viewBox={`0 0 ${GW} ${GH}`}
                  className="dota-nw-bg-svg"
                  preserveAspectRatio="none"
                >
                  <defs>
                    <clipPath id="ov-clip-top">
                      <rect x="0" y="0" width={GW} height={Y_MID} />
                    </clipPath>
                    <clipPath id="ov-clip-bot">
                      <rect x="0" y={Y_MID} width={GW} height={GH - Y_MID} />
                    </clipPath>
                    <linearGradient id="ov-grad-top" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.01" />
                    </linearGradient>
                    <linearGradient id="ov-grad-bot" x1="0" y1="1" x2="0" y2="0">
                      <stop offset="0%" stopColor="#FFBE3B" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#FFBE3B" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Subtle dashed horizontal grid lines — strictly from legend to right edge within graph bounds */}
                  {hGridSteps.map((step) => {
                    const y = Y_MID - step * Y_HALF;
                    const isZero = step === 0;
                    const isMajor = !isZero && Math.abs((step * 2) % 1) < 0.01;
                    return (
                      <line
                        key={`h-${step}`}
                        x1={X_GRID_LEFT}
                        y1={y}
                        x2={X_GRID_RIGHT}
                        y2={y}
                        className={
                          isZero
                            ? 'ov-nw-zero'
                            : isMajor
                              ? 'ov-nw-hgrid ov-nw-hgrid--major'
                              : 'ov-nw-hgrid'
                        }
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}

                  {/* Subtle vertical time grid lines — strictly within graph bounds [Y_TOP..Y_BOT] */}
                  {vGridLines.map((vl) => (
                    <line
                      key={`v-${vl.m}`}
                      x1={vl.x}
                      y1={Y_TOP}
                      x2={vl.x}
                      y2={Y_BOT}
                      className={vl.major ? 'ov-nw-vgrid ov-nw-vgrid--major' : 'ov-nw-vgrid'}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}

                  {/* Subtle NOW marker if scrolled away from live */}
                  {isScrubbed && liveX >= X_GRID_LEFT && liveX <= X_GRID_RIGHT && (
                    <line
                      x1={liveX}
                      y1={Y_TOP}
                      x2={liveX}
                      y2={Y_BOT}
                      className="ov-nw-live-marker"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* Centered playhead vertical hairline strictly inside graph frame */}
                  <line
                    x1={X_CENTER}
                    y1={Y_TOP}
                    x2={X_CENTER}
                    y2={Y_BOT}
                    className="ov-nw-now-line"
                    vectorEffect="non-scaling-stroke"
                  />

                  {/* Area fills */}
                  <path d={areaD} fill="url(#ov-grad-top)" clipPath="url(#ov-clip-top)" />
                  <path d={areaD} fill="url(#ov-grad-bot)" clipPath="url(#ov-clip-bot)" />

                  {/* Live telemetry curve */}
                  <path
                    d={lineD}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    clipPath="url(#ov-clip-top)"
                  />
                  <path
                    d={lineD}
                    fill="none"
                    stroke="#FFBE3B"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    clipPath="url(#ov-clip-bot)"
                  />
                </svg>

                {/* Left dense Y-axis Net Worth gap scale legend */}
                <div className="dota-nw-legend" aria-hidden="true">
                  {yLegendItems.map((item, idx) => (
                    <span
                      key={idx}
                      className={item.isZero ? 'is-zero' : undefined}
                      style={{ top: `${(item.y / GH) * 100}%` }}
                    >
                      {item.label}
                    </span>
                  ))}
                </div>

                {/* Live event killfeed floating neatly under header */}
                <div className="dota-nw-feed-float">
                  <EventFeedChip entry={latestFeed} />
                </div>

                {/* Crisp circular active dot at exact horizontal center x=50% */}
                <span
                  className={`dota-nw-live-dot is-${activeLeadSide}${isScrubbed ? ' is-scrubbed' : ''}`}
                  style={{ top: `${centerYPct}%` }}
                  aria-hidden="true"
                />

                {/* Gold Lead pill STICKING directly to the active center point! */}
                <div
                  className={`dota-nw-attached-pill is-${activeLeadSide}${isPanning ? ' is-panning' : ''}`}
                  style={{ top: `${Math.min(70, Math.max(25, centerYPct))}%` }}
                >
                  <span className="dota-nw-attached-pill__val">
                    +{fmtGold(centerGold)}
                  </span>
                  <span className="dota-nw-attached-pill__team">
                    {TEAMS[activeLeadSide].shortName}
                  </span>
                  {isScrubbed && (
                    <span className="dota-nw-attached-pill__min">
                      {Math.round(centerMin)}&apos;
                    </span>
                  )}
                </div>

                {/* Snap-back LIVE button when scrolled back in time */}
                {isScrubbed && (
                  <button
                    type="button"
                    className="dota-nw-live-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setScrubMin(null);
                    }}
                  >
                    <i className="m-live-dot" />
                    <span>LIVE</span>
                  </button>
                )}

                {/* Scrolling bottom time legend (right above the bottom ear-shaped objectives plate) */}
                <div className="dota-nw-time-axis" aria-hidden="true">
                  {timeTicks.map((t) => {
                    const isFuture = t.m > liveMin + 0.1;
                    const isNearCenter = Math.abs(t.x - X_CENTER) < 16;
                    return (
                      <span
                        key={t.m}
                        className={`dota-nw-time-tick${isFuture ? ' is-future' : ''}${
                          isNearCenter ? ' is-center' : ''
                        }`}
                        style={{ left: `${(t.x / GW) * 100}%` }}
                      >
                        {Math.round(t.m)}&apos;
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* TOP ROW: Team Logos + Actual Net Worth Budgets + Series Pips + Compact Kills/Time */}
              <div className="dota-macro-head">
                <div className="dmh-team dmh-team--l">
                  <div className="dmh-logo">
                    <img src={asset(TEAMS.radiant.logo)} alt={TEAMS.radiant.name} />
                  </div>
                  <div className="dmh-meta">
                    <div className="dmh-name-row">
                      <span className="dmh-name">{TEAMS.radiant.name}</span>
                    </div>
                    <div
                      className={`dmh-pips${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                      title="Тап — переключить BO3 / BO5"
                    >
                      <b className={`dmh-budget${liveLeadSide === 'radiant' ? ' is-leading' : ''}`}>
                        {fmtGold(radiantNW)}
                      </b>
                      <em className="dmh-sep">·</em>
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={i < state.series.radiant ? 'is-won' : ''} />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Tertiary Kills & Time */}
                <div className="dmh-center">
                  <div className="dmh-kills" title="Убийства на текущей карте">
                    <b>{state.kills.radiant}</b>
                    <img src={asset('assets/dota/icons/swords.svg')} alt="" />
                    <b>{state.kills.dire}</b>
                  </div>
                  <div className={`dmh-time${isPause ? ' is-pause' : ''}`}>
                    {isPause ? 'Пауза' : `${fmtGameTime(state.gameTimeSec)}`}
                  </div>
                </div>

                <div className="dmh-team dmh-team--r">
                  <div className="dmh-meta dmh-meta--r">
                    <div className="dmh-name-row dmh-name-row--r">
                      <span className="dmh-name">{TEAMS.dire.name}</span>
                    </div>
                    <div
                      className={`dmh-pips dmh-pips--r${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                    >
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={i < state.series.dire ? 'is-won' : ''} />
                      ))}
                      <em className="dmh-sep">·</em>
                      <b className={`dmh-budget${liveLeadSide === 'dire' ? ' is-leading' : ''}`}>
                        {fmtGold(direNW)}
                      </b>
                    </div>
                  </div>
                  <div className="dmh-logo">
                    <img src={asset(TEAMS.dire.logo)} alt={TEAMS.dire.name} />
                  </div>
                </div>
              </div>

              {/* #2 PRIORITY: BOTTOM EAR-SHAPED FROSTED OBJECTIVES PLATE (matching BetBoom ears!) */}
              <div
                className="dota-lane-objectives"
                onClick={() => onOpenMedia('2d')}
                role="button"
                tabIndex={0}
                title="Открыть 2D-карту башен и объектов"
              >
                {/* Frosted backdrop-blur glass masked to matching concave S-curve ear shape */}
                <span className="dota-bottom-ear__glass" aria-hidden="true" />
                <svg
                  className="dota-bottom-ear__svg"
                  viewBox="0 0 344 50"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    className="dota-bottom-ear__stroke"
                    d={BOTTOM_EAR_STROKE_D}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                <div className="dota-lane-objectives__inner">
                  <div className="dota-lanes-col dota-lanes-col--l">
                    {LANES.map((ln) => {
                      const segs = getLaneSegments('radiant', ln.key);
                      return (
                        <div key={ln.key} className="dota-lane-row">
                          <span className="dota-lane-lbl">{ln.label}</span>
                          <div className="dota-lane-segs">
                            {segs.map((sg) => (
                              <i
                                key={sg.id}
                                className={`dota-lane-seg${sg.pushed ? ' is-pushed' : ''}${
                                  sg.id === 'rax' ? ' is-rax' : ''
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="dota-obj-center">
                    <div className="dota-obj-towers-row">
                      <b>{state.towers.radiant}</b>
                      <img src={asset('assets/dota/icons/tower.svg')} alt="Башни" />
                      <b>{state.towers.dire}</b>
                    </div>
                    <div
                      className={`dota-rosh-pill${state.roshanStatus === 'alive' ? ' is-alive' : ''}`}
                    >
                      <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                      <span className="m-chip-lbl">{roshanText}</span>
                    </div>
                  </div>

                  <div className="dota-lanes-col dota-lanes-col--r">
                    {LANES.map((ln) => {
                      const segs = getLaneSegments('dire', ln.key);
                      return (
                        <div key={ln.key} className="dota-lane-row dota-lane-row--r">
                          <div className="dota-lane-segs dota-lane-segs--r">
                            {segs.map((sg) => (
                              <i
                                key={sg.id}
                                className={`dota-lane-seg${sg.pushed ? ' is-pushed' : ''}${
                                  sg.id === 'rax' ? ' is-rax' : ''
                                }`}
                              />
                            ))}
                          </div>
                          <span className="dota-lane-lbl">{ln.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Left & Right Frosted BetBoom SocialPullHandle Swipe Ears (ON TOP of graph, blurring bg!) */}
          {!isCollapsed && (
            <>
              <EdgeEarHandle
                side="left"
                iconSrc="assets/tabs/statistics.svg"
                label="Статистика и график"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                onClick={() => onOpenStats('chart')}
              />
              <EdgeEarHandle
                side="right"
                iconSrc="assets/tabs/broadcast.svg"
                label="Трансляция и 2D-карта"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                onClick={() => onOpenMedia('stream')}
              />
            </>
          )}
        </div>

        {/* LAYER 2: EXPANDED LIVE 5v5 HERO ROSTER */}
        <div
          className={`m-view-layer m-view-layer--players${
            expandedPlayers && !isCollapsed ? ' is-shown' : ' is-hidden'
          }`}
          aria-hidden={!expandedPlayers || isCollapsed}
        >
          <div className="m-compact-head">
            <div className="m-ch-team m-ch-team--l">
              <img src={asset(TEAMS.radiant.logo)} alt="" />
              <span>{TEAMS.radiant.shortName}</span>
            </div>
            <div className="m-ch-score">
              <b className="is-radiant">{state.kills.radiant}</b>
              <span className="m-ch-timer">
                <img src={asset('assets/status-timer.svg')} alt="" />
                <span className="m-chip-lbl">{fmtGameTime(state.gameTimeSec)}</span>
              </span>
              <b className="is-dire">{state.kills.dire}</b>
            </div>
            <div className="m-ch-team m-ch-team--r">
              <span>{TEAMS.dire.shortName}</span>
              <img src={asset(TEAMS.dire.logo)} alt="" />
            </div>
          </div>

          <div className="m-rosters-grid">
            {(['radiant', 'dire'] as Side[]).map((side) => (
              <div key={side} className="m-roster-col">
                {state.players[side].map((p) => {
                  const isDead = p.respawnSec > 0 || p.hp <= 0;
                  return (
                    <div
                      key={p.id}
                      className={`d-player d-player--${side}${isDead ? ' is-dead' : ''}`}
                    >
                      <div className="d-player__hp">
                        <div
                          className="d-player__hp-fill"
                          style={{ ['--hp' as string]: `${isDead ? 0 : p.hp}%` }}
                        />
                        <div className="d-player__id">
                          <span className="d-player__hero">
                            <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                            {isDead && <em className="d-player__respawn">{p.respawnSec}</em>}
                          </span>
                          <span className="d-player__nick">{p.name}</span>
                          <span className="d-player__lvl">{p.level}</span>
                        </div>
                        <span className="d-player__nw">{fmtGold(p.netWorth)}</span>
                      </div>

                      <div className="d-player__stats">
                        <span className="d-player__kda">
                          {p.kills}/{p.deaths}/{p.assists}
                        </span>
                        <span className="d-player__items">
                          {p.items.slice(0, 4).map((itemId, ii) => (
                            <img
                              key={`${itemId}-${ii}`}
                              src={asset(ITEM_ICONS[itemId])}
                              alt={ITEM_LABELS[itemId]}
                              title={ITEM_LABELS[itemId]}
                            />
                          ))}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Unified Bottom Dock BELOW the card: 5v5 Hero Avatars + 34x34 Toggle Button */}
      <div
        className={`m-bottom-dock${expandedPlayers && !isCollapsed ? ' is-expanded' : ''}${
          isCollapsed ? ' is-collapsed' : ''
        }`}
        aria-hidden={isCollapsed}
      >
        <div
          className={`m-dock-loadouts${expandedPlayers ? ' is-hidden' : ' is-shown'}`}
          aria-hidden={expandedPlayers}
        >
          <button
            type="button"
            className="m-loadout-pill m-loadout-pill--radiant"
            onClick={onTogglePlayers}
            title="Развернуть составы и предметы 5v5"
          >
            {state.players.radiant.map((p) => {
              const dead = p.respawnSec > 0 || p.hp <= 0;
              return (
                <span key={p.id} className={`d-hero-slot${dead ? ' is-dead' : ''}`}>
                  <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                  {dead && <em>{p.respawnSec}</em>}
                </span>
              );
            })}
          </button>

          <div className="m-dock-center-gap" aria-hidden="true" />

          <button
            type="button"
            className="m-loadout-pill m-loadout-pill--dire"
            onClick={onTogglePlayers}
            title="Развернуть составы и предметы 5v5"
          >
            {state.players.dire.map((p) => {
              const dead = p.respawnSec > 0 || p.hp <= 0;
              return (
                <span key={p.id} className={`d-hero-slot${dead ? ' is-dead' : ''}`}>
                  <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                  {dead && <em>{p.respawnSec}</em>}
                </span>
              );
            })}
          </button>
        </div>

        <button
          type="button"
          className={`m-players-switch${expandedPlayers ? ' is-expanded' : ''}`}
          onClick={onTogglePlayers}
          aria-label={expandedPlayers ? 'Свернуть составы 5v5' : 'Показать составы и предметы 5v5'}
          title={expandedPlayers ? 'Свернуть к обзору' : 'Составы и предметы 5v5'}
        >
          <i className="m-switch-ico m-switch-ico--users" aria-hidden="true" />
          <i className="m-switch-ico m-switch-ico--up" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
