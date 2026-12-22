import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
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

const PX_PER_MIN = 11.5;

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

  // Measure real 1:1 CSS pixel size of the card so SVG ears, strokes & blurred backdrop NEVER diverge
  const macroLayerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 375, h: 236 });

  useLayoutEffect(() => {
    const el = macroLayerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 120 && h > 120) {
        setStageSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = stageSize.w;
  const H = stageSize.h;
  const X_CENTER = W / 2;
  const Y_TOP = 64; // +scaleK line (strictly below top header & feed)
  const Y_BOT = H - 72; // -scaleK line (strictly above time legend & bottom ear)
  const Y_MID = (Y_TOP + Y_BOT) / 2;
  const Y_HALF = (Y_BOT - Y_TOP) / 2;

  // Exact BetBoom SocialPullHandle geometry in 1:1 CSS pixels for Left Ear, Right Ear, and Bottom Ear
  const earW = 29;
  const earH = 74;
  const earY = Math.round(H * 0.47 - earH / 2);
  const sy = earH / 80;
  const sx = earW / 30;

  const leftEarCurve = `M 0 ${earY} C 0 ${(earY + 6.667 * sy).toFixed(2)}, ${(14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${earW} ${(earY + 24.167 * sy).toFixed(2)}, ${earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, 0 ${(earY + 73.333 * sy).toFixed(2)}, 0 ${earY + earH}`;
  const leftEarFillD = `${leftEarCurve} Z`;

  const rightEarCurve = `M ${W} ${earY} C ${W} ${(earY + 6.667 * sy).toFixed(2)}, ${(W - 14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(W - 27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 24.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${W - earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(W - 27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(W - 14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, ${W} ${(earY + 73.333 * sy).toFixed(2)}, ${W} ${earY + earH}`;
  const rightEarFillD = `${rightEarCurve} Z`;

  const botMargin = 14;
  const bx0 = botMargin;
  const bx1 = W - botMargin;
  const botH = 50;
  const by1 = H;
  const by0 = H - botH + 0.5;
  const bottomEarCurve = `M ${bx0} ${by1} C ${bx0 + 9} ${by1}, ${bx0 + 12} ${by1 - 14}, ${bx0 + 15} ${by1 - 29} C ${bx0 + 18} ${by0 + 6}, ${bx0 + 23} ${by0}, ${bx0 + 33} ${by0} H ${bx1 - 33} C ${bx1 - 23} ${by0}, ${bx1 - 18} ${by0 + 6}, ${bx1 - 15} ${by1 - 29} C ${bx1 - 12} ${by1 - 14}, ${bx1 - 9} ${by1}, ${bx1} ${by1}`;
  const bottomEarFillD = `${bottomEarCurve} Z`;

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

  const lineD =
    gCoords.length >= 2
      ? gCoords
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
          .join(' ')
      : '';

  const areaD =
    gCoords.length >= 2
      ? `${lineD} L ${gCoords[gCoords.length - 1].x.toFixed(1)} ${Y_MID} L ${gCoords[0].x.toFixed(1)} ${Y_MID} Z`
      : '';

  const centerY = yOfGold(centerGold);
  const centerYPct = (centerY / H) * 100;
  const liveX = xOfMin(liveMin);

  // Horizontal grid lines strictly within [Y_TOP..Y_BOT], extending full width under BOTH left & right ears!
  const hGridSteps = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];

  // Vertical time grid lines (every 2.5 min) across full width so they also tuck under left & right ears
  const minVisibleMin = Math.floor((centerMin - X_CENTER / PX_PER_MIN) / 2.5) * 2.5 - 2.5;
  const maxVisibleMin = Math.ceil((centerMin + X_CENTER / PX_PER_MIN) / 2.5) * 2.5 + 2.5;
  const vGridLines: { m: number; x: number; major: boolean }[] = [];
  for (let m = Math.max(0, minVisibleMin); m <= maxVisibleMin; m += 2.5) {
    const x = xOfMin(m);
    if (x >= 0 && x <= W) {
      vGridLines.push({ m, x, major: Math.abs(m % 5) < 0.01 });
    }
  }
  const timeTicks = vGridLines.filter((t) => t.major && t.x >= 34 && t.x <= W - 34);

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

  // Reusable chart scene renderer: rendered ONCE sharp, and ONCE inside #ov-all-ears-clip with real SVG Gaussian blur!
  const renderChartScene = (forBlurPass: boolean) => (
    <>
      {hGridSteps.map((step) => {
        const y = Y_MID - step * Y_HALF;
        const isZero = step === 0;
        const isMajor = !isZero && Math.abs((step * 2) % 1) < 0.01;
        return (
          <line
            key={`h-${step}`}
            x1={0}
            y1={y}
            x2={W}
            y2={y}
            className={
              isZero
                ? 'ov-nw-zero'
                : isMajor
                  ? 'ov-nw-hgrid ov-nw-hgrid--major'
                  : 'ov-nw-hgrid'
            }
          />
        );
      })}

      {vGridLines.map((vl) => (
        <line
          key={`v-${vl.m}`}
          x1={vl.x}
          y1={Y_TOP}
          x2={vl.x}
          y2={Y_BOT}
          className={vl.major ? 'ov-nw-vgrid ov-nw-vgrid--major' : 'ov-nw-vgrid'}
        />
      ))}

      {!forBlurPass && isScrubbed && liveX >= 0 && liveX <= W && (
        <line x1={liveX} y1={Y_TOP} x2={liveX} y2={Y_BOT} className="ov-nw-live-marker" />
      )}

      {!forBlurPass && (
        <line x1={X_CENTER} y1={Y_TOP} x2={X_CENTER} y2={Y_BOT} className="ov-nw-now-line" />
      )}

      <path d={areaD} fill="url(#ov-grad-top)" clipPath="url(#ov-clip-top)" />
      <path d={areaD} fill="url(#ov-grad-bot)" clipPath="url(#ov-clip-bot)" />

      <path
        d={lineD}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={forBlurPass ? 4.4 : 1.9}
        strokeLinejoin="round"
        strokeLinecap="round"
        clipPath="url(#ov-clip-top)"
      />
      <path
        d={lineD}
        fill="none"
        stroke="#FFBE3B"
        strokeWidth={forBlurPass ? 4.4 : 1.9}
        strokeLinejoin="round"
        strokeLinecap="round"
        clipPath="url(#ov-clip-bot)"
      />
    </>
  );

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
          ref={macroLayerRef}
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
            /* FULL-BLEED SCROLLABLE NET WORTH GRAPH BG + SVG-BLURRED EARS + UNIFIED BOTTOM OBJECTIVES EAR */
            <>
              {/* #1 PRIORITY: 1:1 PIXEL SVG STAGE (sharp chart + true feGaussianBlur inside all 3 ears!) */}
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
                <svg viewBox={`0 0 ${W} ${H}`} className="dota-nw-bg-svg">
                  <defs>
                    <clipPath id="ov-clip-top">
                      <rect x="0" y="0" width={W} height={Y_MID} />
                    </clipPath>
                    <clipPath id="ov-clip-bot">
                      <rect x="0" y={Y_MID} width={W} height={H - Y_MID} />
                    </clipPath>
                    {/* Exact 1:1 pixel clip of Left Ear + Right Ear + Bottom Objectives Ear */}
                    <clipPath id="ov-all-ears-clip">
                      <path d={leftEarFillD} />
                      <path d={rightEarFillD} />
                      <path d={bottomEarFillD} />
                    </clipPath>
                    {/* True GPU/SVG Gaussian Blur filter for frosted glass ears */}
                    <filter
                      id="ov-ear-blur"
                      filterUnits="userSpaceOnUse"
                      x="0"
                      y="0"
                      width={W}
                      height={H}
                    >
                      <feGaussianBlur stdDeviation="4.5" />
                    </filter>
                    <linearGradient id="ov-grad-top" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.01" />
                    </linearGradient>
                    <linearGradient id="ov-grad-bot" x1="0" y1="1" x2="0" y2="0">
                      <stop offset="0%" stopColor="#FFBE3B" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#FFBE3B" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* PASS 1: Sharp live chart & scoped dashed grid */}
                  <g>{renderChartScene(false)}</g>

                  {/* PASS 2: Frosted Glass Ears (100% occludes sharp line + renders true Gaussian-blurred curve/grid + white glass sheen!) */}
                  <g clipPath="url(#ov-all-ears-clip)">
                    <rect x="0" y="0" width={W} height={H} fill="#151822" />
                    <g filter="url(#ov-ear-blur)">
                      {renderChartScene(true)}
                    </g>
                    <rect x="0" y="0" width={W} height={H} fill="rgba(255, 255, 255, 0.085)" />
                  </g>

                  {/* PASS 3: Exact 1:1 matching 1px specular borders on all 3 ears (ZERO divergence possible!) */}
                  <path d={leftEarCurve} className="ov-ear-stroke" />
                  <path d={rightEarCurve} className="ov-ear-stroke" />
                  <path d={bottomEarCurve} className="ov-ear-stroke" />
                </svg>

                {/* Left Y-axis Net Worth gap scale legend — moved right up next to left ear! */}
                <div className="dota-nw-legend" aria-hidden="true">
                  {yLegendItems.map((item, idx) => (
                    <span
                      key={idx}
                      className={item.isZero ? 'is-zero' : undefined}
                      style={{ top: `${(item.y / H) * 100}%` }}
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

                {/* WHITE Net Worth & Minute chip STICKING directly to the centered active point! */}
                <div
                  className={`dota-nw-attached-pill${isPanning ? ' is-panning' : ''}`}
                  style={{ top: `${Math.min(70, Math.max(25, centerYPct))}%` }}
                >
                  <span className="dota-nw-attached-pill__val">
                    +{fmtGold(centerGold)}
                  </span>
                  <span className="dota-nw-attached-pill__team">
                    {TEAMS[activeLeadSide].shortName}
                  </span>
                  <span className="dota-nw-attached-pill__min">
                    {Math.round(centerMin)}&apos;
                  </span>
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
                        style={{ left: `${(t.x / W) * 100}%` }}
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

              {/* #2 PRIORITY: BOTTOM OBJECTIVES CONTENT OVERLAY (aligned 1:1 to SVG bottom ear!) */}
              <div
                className="dota-lane-objectives"
                style={{ left: `${bx0}px`, width: `${bx1 - bx0}px`, height: `${botH}px` }}
                onClick={() => onOpenMedia('2d')}
                role="button"
                tabIndex={0}
                title="Открыть 2D-карту башен и объектов"
              >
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

          {/* Left & Right Swipe Ears (aligned 1:1 with SVG frosted-blur ears in live mode, self-rendered in draft) */}
          {!isCollapsed && (
            <>
              <EdgeEarHandle
                side="left"
                iconSrc="assets/tabs/statistics.svg"
                label="Статистика и график"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                hideChrome={!isDraft}
                style={!isDraft ? { top: `${earY}px`, width: `${earW}px`, height: `${earH}px`, left: 0 } : undefined}
                onClick={() => onOpenStats('chart')}
              />
              <EdgeEarHandle
                side="right"
                iconSrc="assets/tabs/broadcast.svg"
                label="Трансляция и 2D-карта"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                hideChrome={!isDraft}
                style={!isDraft ? { top: `${earY}px`, width: `${earW}px`, height: `${earH}px`, right: 0 } : undefined}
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
