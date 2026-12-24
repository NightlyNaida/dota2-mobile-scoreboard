import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DOTA_BG, ITEM_ICONS, ITEM_LABELS, TEAMS } from '../data/dotaData';
import { fmtGameTime, fmtGold } from '../hooks/useDotaSimulation';
import type {
  DotaMatchState,
  KillMarker,
  MediaSubTab,
  SeriesFormat,
  Side,
  StatsSubTab,
} from '../types/dota';
import { asset, cssAsset } from '../utils/asset';
import { EdgeEarHandle } from './EdgeEarHandle';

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

const NICE_Y_SCALES = [
  1000, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 16000, 20000, 24000, 30000, 40000,
];

function pickAdaptiveScale(peak: number): number {
  const needed = Math.max(800, peak * 1.16);
  for (const s of NICE_Y_SCALES) {
    if (s >= needed) return s;
  }
  return Math.ceil(needed / 10000) * 10000;
}

function fmtAxisVal(val: number): string {
  if (val >= 1000) {
    const k = val / 1000;
    return Number.isInteger(k) ? `${k}K` : `${k.toFixed(1)}K`;
  }
  return `${Math.round(val)}`;
}

// Analytic circular-fillet SVG path for convex polygons (matches Figma vector cornerRadius)
function buildRoundedPolygonPath(
  pts: Array<{ x: number; y: number; r: number }>,
): string {
  const n = pts.length;
  if (n < 3) return '';
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];

    const ax = prev.x - curr.x;
    const ay = prev.y - curr.y;
    const lenA = Math.hypot(ax, ay) || 1;
    const uxA = ax / lenA;
    const uyA = ay / lenA;

    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const lenB = Math.hypot(bx, by) || 1;
    const uxB = bx / lenB;
    const uyB = by / lenB;

    const cosAlpha = Math.max(-0.999, Math.min(0.999, uxA * uxB + uyA * uyB));
    const tanHalf = Math.sqrt((1 - cosAlpha) / (1 + cosAlpha)) || 1;
    const t = Math.min(curr.r / tanHalf, lenA * 0.48, lenB * 0.48);
    const rEff = t * tanHalf;

    const sx = curr.x + uxA * t;
    const sy = curr.y + uyA * t;
    const ex = curr.x + uxB * t;
    const ey = curr.y + uyB * t;

    parts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)}`);
    parts.push(`A ${rEff.toFixed(2)} ${rEff.toFixed(2)} 0 0 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

// Fritsch-Carlson Monotone Cubic Spline -> smooth rounded peaks & valleys without overshoot
function buildSmoothRoundedPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n < 2) return '';
  if (n === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.5, pts[i + 1].x - pts[i].x);
    const dyi = pts[i + 1].y - pts[i].y;
    slopes.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    tangents[i] = s0 * s1 <= 0 ? 0 : (s0 + s1) / 2;
  }

  for (let i = 0; i < n - 1; i++) {
    const s = slopes[i];
    if (Math.abs(s) < 1e-5) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / s;
      const b = tangents[i + 1] / s;
      const h = Math.hypot(a, b);
      if (h > 3) {
        const scale = 3 / h;
        tangents[i] = scale * a * s;
        tangents[i + 1] = scale * b * s;
      }
    }
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const seg = (p1.x - p0.x) / 3;
    const c1x = p0.x + seg;
    const c1y = p0.y + tangents[i] * seg;
    const c2x = p1.x - seg;
    const c2y = p1.y - tangents[i + 1] * seg;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

const RAD_GREEN = '#38D97A';
const DIRE_RED = '#FF4D5E';
const BASE_H = 238; // Main card base height (240px card + 6px gap + 36px separate Objectives plate = 282px)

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
  const pipsCount = seriesFormat === 'bo5' ? 3 : 2;
  const isRosterOpen = expandedPlayers && !isCollapsed;

  const radiantNW = state.players.radiant.reduce((sum, p) => sum + p.netWorth, 0);
  const direNW = state.players.dire.reduce((sum, p) => sum + p.netWorth, 0);

  // Destroyed enemy barracks count per side for separate bottom Objectives plate
  const radiantRaxTaken = state.structures.filter(
    (s) => s.side === 'dire' && s.kind === 'barracks' && !s.alive,
  ).length;
  const direRaxTaken = state.structures.filter(
    (s) => s.side === 'radiant' && s.kind === 'barracks' && !s.alive,
  ).length;

  const roshanText =
    state.roshanStatus === 'alive'
      ? 'Рошан жив'
      : `Рошан ${fmtGameTime(state.roshanRespawnSec)}`;

  // Auto-rotating Bottom Heroes Strip metric: 'nw' (Net Worth) <-> 'kd' (Kills/Deaths)
  const [heroMetric, setHeroMetric] = useState<'nw' | 'kd'>('nw');
  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroMetric((m) => (m === 'nw' ? 'kd' : 'nw'));
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  // Measure ONLY card width (ignoring height transitions so opening 5v5 has 0 re-renders!)
  const cardRef = useRef<HTMLDivElement>(null);
  const chartStageRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState<number>(375);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 120) {
        setStageW((prev) => (prev === w ? prev : w));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = stageW;
  const H = BASE_H;
  const X_PLOT_LEFT = 50;
  const X_PLOT_RIGHT = W - 34;
  const PLOT_W = Math.max(120, X_PLOT_RIGHT - X_PLOT_LEFT);
  const PLOT_CENTER_X = X_PLOT_LEFT + PLOT_W / 2;

  const botStripH = 52;
  const Y_TOP = 55; // +scaleK dashed line (right below compact header!)
  const Y_KILL_TOP = 47; // Top Radiant kills rail
  const Y_BOT = H - botStripH - 24; // 162 — -scaleK dashed line
  const Y_KILL_BOT = Y_BOT + 7; // 169 — Bottom Dire kills rail
  const Y_MID = (Y_TOP + Y_BOT) / 2;
  const Y_HALF = (Y_BOT - Y_TOP) / 2;

  // Static Left & Right frosted swipe ears
  const earW = 29;
  const earH = 72;
  const earY = Math.round((Y_TOP + Y_BOT) / 2 - earH / 2);
  const sy = earH / 80;
  const sx = earW / 30;

  const leftEarCurve = `M 0 ${earY} C 0 ${(earY + 6.667 * sy).toFixed(2)}, ${(14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${earW} ${(earY + 24.167 * sy).toFixed(2)}, ${earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, 0 ${(earY + 73.333 * sy).toFixed(2)}, 0 ${earY + earH}`;
  const leftEarFillD = `${leftEarCurve} Z`;

  const rightEarCurve = `M ${W} ${earY} C ${W} ${(earY + 6.667 * sy).toFixed(2)}, ${(W - 14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(W - 27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 24.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${W - earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(W - 27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(W - 14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, ${W} ${(earY + 73.333 * sy).toFixed(2)}, ${W} ${earY + earH}`;
  const rightEarFillD = `${rightEarCurve} Z`;

  // 3 separate slanted objective plates below main card (Left Towers+Rax | Center Roshan | Right Rax+Towers)
  const DOCK_H = 36;
  const DOCK_SLANT = 5.5;
  const DOCK_FLEX_GAP = 1; // 5.5px slant + 1px flex gap = uniform 6.5px diagonal seam!
  const trioW = W + 2; // matches outer border-box width of .m-card--morph
  const roshPlateW = Math.min(126, Math.max(110, Math.round(trioW * 0.34)));
  const sidePlateW = Math.max(80, (trioW - roshPlateW - DOCK_FLEX_GAP * 2) / 2);

  const leftObjPath = useMemo(
    () =>
      buildRoundedPolygonPath([
        { x: 0.5, y: 0.5, r: 12 },
        { x: sidePlateW - DOCK_SLANT - 0.5, y: 0.5, r: 8 },
        { x: sidePlateW - 0.5, y: DOCK_H - 0.5, r: 8 },
        { x: 0.5, y: DOCK_H - 0.5, r: 12 },
      ]),
    [sidePlateW],
  );

  const roshObjPath = useMemo(
    () =>
      buildRoundedPolygonPath([
        { x: 0.5, y: 0.5, r: 8 },
        { x: roshPlateW - 0.5, y: 0.5, r: 8 },
        { x: roshPlateW - DOCK_SLANT - 0.5, y: DOCK_H - 0.5, r: 8 },
        { x: DOCK_SLANT + 0.5, y: DOCK_H - 0.5, r: 8 },
      ]),
    [roshPlateW],
  );

  const rightObjPath = useMemo(
    () =>
      buildRoundedPolygonPath([
        { x: DOCK_SLANT + 0.5, y: 0.5, r: 8 },
        { x: sidePlateW - 0.5, y: 0.5, r: 12 },
        { x: sidePlateW - 0.5, y: DOCK_H - 0.5, r: 12 },
        { x: 0.5, y: DOCK_H - 0.5, r: 8 },
      ]),
    [sidePlateW],
  );

  // ==================== ZOOM, FREE EDGE-OVERSCROLL PAN & MAGNETIC CURSOR ====================
  // panCenterMin = minute located at PLOT_CENTER_X when zoomed!
  // Allowed range: [-spanMin * 0.2 .. liveMin + spanMin * 0.2] so 0:00 can be dragged WELL PAST CENTER to the right,
  // and liveMin can be dragged WELL PAST CENTER to the left!
  const [zoom, setZoom] = useState<number>(1);
  const [panCenterMin, setPanCenterMin] = useState<number | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [cursorMin, setCursorMin] = useState<number | null>(null);
  const [snappedKillId, setSnappedKillId] = useState<string | null>(null);
  const [isCursorPinned, setIsCursorPinned] = useState<boolean>(false);

  const resetChartView = () => {
    setZoom(1);
    setPanCenterMin(null);
    setCursorMin(null);
    setSnappedKillId(null);
    setIsCursorPinned(false);
  };

  const liveMin = Math.max(2, state.gameTimeSec / 60);
  const isZoomed = zoom > 1.02;
  const spanMin = isZoomed ? Math.max(2.5, liveMin / zoom) : liveMin;

  const minPanCenter = -spanMin * 0.22; // lets 0:00 slide right to ~72% of viewport (well right of center!)
  const maxPanCenter = liveMin + spanMin * 0.22; // lets liveMin slide left to ~28% of viewport (well left of center!)

  const effectiveCenterMin = !isZoomed
    ? liveMin / 2
    : panCenterMin === null
      ? liveMin - spanMin / 2
      : Math.max(minPanCenter, Math.min(maxPanCenter, panCenterMin));

  const viewStartMin = !isZoomed ? 0 : effectiveCenterMin - spanMin / 2;
  const viewEndMin = !isZoomed ? liveMin : effectiveCenterMin + spanMin / 2;
  const isFollowingLive = !isZoomed || panCenterMin === null;

  const viewStateRef = useRef({
    zoom,
    spanMin,
    viewStartMin,
    viewEndMin,
    effectiveCenterMin,
    minPanCenter,
    maxPanCenter,
    liveMin,
    PLOT_W,
    X_PLOT_LEFT,
  });
  viewStateRef.current = {
    zoom,
    spanMin,
    viewStartMin,
    viewEndMin,
    effectiveCenterMin,
    minPanCenter,
    maxPanCenter,
    liveMin,
    PLOT_W,
    X_PLOT_LEFT,
  };

  const series = useMemo(() => {
    const base = state.chart.map((p) => ({ minute: p.minute, goldDiff: p.goldDiff }));
    if (base.length === 0) {
      return [
        { minute: 0, goldDiff: 0 },
        { minute: liveMin, goldDiff: state.goldDiff },
      ];
    }
    if (base[0].minute > 0) {
      base.unshift({ minute: 0, goldDiff: 0 });
    }
    const last = base[base.length - 1];
    if (liveMin > last.minute + 0.12) {
      base.push({ minute: liveMin, goldDiff: state.goldDiff });
    } else {
      base[base.length - 1] = { minute: liveMin, goldDiff: state.goldDiff };
    }
    return base;
  }, [state.chart, state.goldDiff, liveMin]);

  const goldAtMin = useMemo(() => {
    return (m: number): number => {
      if (m <= series[0].minute) return series[0].goldDiff;
      const last = series[series.length - 1];
      if (m >= last.minute) return last.goldDiff;
      for (let i = 1; i < series.length; i++) {
        const a = series[i - 1];
        const b = series[i];
        if (m <= b.minute) {
          const span = Math.max(0.0001, b.minute - a.minute);
          const t = (m - a.minute) / span;
          return a.goldDiff + (b.goldDiff - a.goldDiff) * t;
        }
      }
      return last.goldDiff;
    };
  }, [series]);

  // Adaptive Y-axis for current visible data range (clamped to actual match data [0..liveMin])
  const targetMaxAbs = useMemo(() => {
    const dataStart = Math.max(0, Math.min(liveMin, viewStartMin));
    const dataEnd = Math.max(dataStart, Math.min(liveMin, viewEndMin));
    let peak = Math.max(
      600,
      Math.abs(goldAtMin(dataStart)),
      Math.abs(goldAtMin(dataEnd)),
    );
    for (const p of series) {
      if (p.minute >= dataStart && p.minute <= dataEnd) {
        const a = Math.abs(p.goldDiff);
        if (a > peak) peak = a;
      }
    }
    return pickAdaptiveScale(peak);
  }, [series, viewStartMin, viewEndMin, liveMin, goldAtMin]);

  const [animMaxAbs, setAnimMaxAbs] = useState<number>(targetMaxAbs);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      setAnimMaxAbs((cur) => {
        const diff = targetMaxAbs - cur;
        if (Math.abs(diff) < 18) return targetMaxAbs;
        raf = window.requestAnimationFrame(step);
        return cur + diff * 0.26;
      });
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [targetMaxAbs]);

  const maxAbs = animMaxAbs;

  const xOfMin = (m: number) =>
    X_PLOT_LEFT + ((m - viewStartMin) / Math.max(0.1, viewEndMin - viewStartMin)) * PLOT_W;

  const yOfGold = (g: number) => {
    const clamped = Math.max(-maxAbs * 1.06, Math.min(maxAbs * 1.06, g));
    return Y_MID - (clamped / maxAbs) * Y_HALF;
  };

  const gCoords = series.map((p) => ({
    x: xOfMin(p.minute),
    y: yOfGold(p.goldDiff),
    val: p.goldDiff,
    minute: p.minute,
  }));

  const lineD = buildSmoothRoundedPath(gCoords);
  const areaD =
    gCoords.length >= 2
      ? `${lineD} L ${gCoords[gCoords.length - 1].x.toFixed(1)} ${Y_MID} L ${gCoords[0].x.toFixed(1)} ${Y_MID} Z`
      : '';

  // Visible unnumbered Top (Radiant) & Bottom (Dire) kill ticks
  const visibleKills = useMemo(() => {
    return state.killMarkers
      .filter((km) => km.minute >= viewStartMin - 0.5 && km.minute <= viewEndMin + 0.5)
      .map((km) => ({
        ...km,
        x: xOfMin(km.minute),
        yRail: km.side === 'radiant' ? Y_KILL_TOP : Y_KILL_BOT,
      }))
      .filter((km) => km.x >= earW + 3 && km.x <= W - earW - 3);
  }, [state.killMarkers, viewStartMin, viewEndMin, W, Y_KILL_TOP, Y_KILL_BOT]);

  const snappedKill: (KillMarker & { x: number; yRail: number }) | null = useMemo(
    () => (snappedKillId ? visibleKills.find((k) => k.id === snappedKillId) ?? null : null),
    [snappedKillId, visibleKills],
  );

  // Transient live-kill spotlight on chart (~2.9s when a new kill arrives, then rolls back to Net Worth)
  const [liveKillAlertId, setLiveKillAlertId] = useState<string | null>(null);
  const lastSeenKillIdRef = useRef<string | null>(
    state.killMarkers[state.killMarkers.length - 1]?.id ?? null,
  );
  const liveKillTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const latest = state.killMarkers[state.killMarkers.length - 1];
    if (!latest) return;
    if (latest.id === lastSeenKillIdRef.current) return;
    lastSeenKillIdRef.current = latest.id;

    // Only spotlight newly spawned live kills (ignore reset back to static initial km-35)
    const isNewLiveKill =
      latest.id.startsWith('km-sim-') ||
      latest.id.startsWith('km-live-') ||
      latest.id.startsWith('km-tf') ||
      latest.id.startsWith('km-fb-');
    if (!isNewLiveKill) {
      setLiveKillAlertId(null);
      return;
    }

    setLiveKillAlertId(latest.id);
    if (liveKillTimerRef.current !== null) {
      window.clearTimeout(liveKillTimerRef.current);
    }
    liveKillTimerRef.current = window.setTimeout(() => {
      setLiveKillAlertId((cur) => (cur === latest.id ? null : cur));
      liveKillTimerRef.current = null;
    }, 2900);
  }, [state.killMarkers]);

  useEffect(() => {
    return () => {
      if (liveKillTimerRef.current !== null) window.clearTimeout(liveKillTimerRef.current);
    };
  }, []);

  // Active cursor minute (clamped cleanly to [0 .. liveMin] so curve dot always rides on real match data!)
  const rawActiveMin = snappedKill
    ? snappedKill.minute
    : cursorMin !== null
      ? cursorMin
      : isFollowingLive
        ? liveMin
        : effectiveCenterMin;
  const activeMin = Math.max(0, Math.min(liveMin, rawActiveMin));

  const isInspecting = snappedKill !== null || cursorMin !== null || !isFollowingLive;

  const liveAlertKill: (KillMarker & { x: number; yRail: number }) | null = useMemo(
    () =>
      !isInspecting && isFollowingLive && liveKillAlertId
        ? visibleKills.find((k) => k.id === liveKillAlertId) ?? null
        : null,
    [isInspecting, isFollowingLive, liveKillAlertId, visibleKills],
  );
  const activeKill = snappedKill ?? liveAlertKill;

  const activeGold =
    !isInspecting && isFollowingLive ? state.goldDiff : Math.round(goldAtMin(activeMin));
  const activeLeadSide: Side = activeGold >= 0 ? 'radiant' : 'dire';
  const activeX = activeKill ? activeKill.x : xOfMin(activeMin);
  const activeY = yOfGold(activeGold);
  const activeYPct = (activeY / H) * 100;
  const pillOnLeft = activeX > W * 0.5;

  const updateMagneticCursorFromPoint = (localX: number, localY: number) => {
    const minCurveX = Math.max(earW + 4, xOfMin(0));
    const maxCurveX = Math.min(W - earW - 4, xOfMin(liveMin));
    const clampedX = Math.max(minCurveX, Math.min(maxCurveX, localX));
    const snapRadius = isZoomed ? 13 : 9.5;
    let best: (typeof visibleKills)[number] | null = null;
    let bestScore = Infinity;

    for (const km of visibleKills) {
      const dx = Math.abs(km.x - clampedX);
      if (dx > snapRadius) continue;
      const sideBias =
        (localY < Y_MID && km.side === 'radiant') || (localY >= Y_MID && km.side === 'dire')
          ? 0.82
          : 1.05;
      const score = dx * sideBias;
      if (score < bestScore) {
        bestScore = score;
        best = km;
      }
    }

    if (best) {
      setSnappedKillId(best.id);
      setCursorMin(best.minute);
    } else {
      setSnappedKillId(null);
      const ratio = (clampedX - X_PLOT_LEFT) / PLOT_W;
      const m = Math.max(0, Math.min(liveMin, viewStartMin + ratio * (viewEndMin - viewStartMin)));
      setCursorMin(m);
    }
  };

  // ==================== ADAPTIVE GRID & TIME AXIS ====================
  const hGridSteps = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
  const majorMinStep =
    spanMin <= 7 ? 1 : spanMin <= 14 ? 2 : spanMin <= 36 ? 5 : spanMin <= 70 ? 10 : 15;
  const minorMinStep = majorMinStep / 2;

  const pxPerMin = PLOT_W / Math.max(0.1, viewEndMin - viewStartMin);
  const minGridM = Math.max(
    0,
    Math.floor((viewStartMin - X_PLOT_LEFT / pxPerMin) / minorMinStep) * minorMinStep,
  );
  const maxGridM =
    Math.ceil((viewEndMin + (W - X_PLOT_RIGHT) / pxPerMin) / minorMinStep) * minorMinStep;

  const vGridLines: { m: number; x: number; major: boolean }[] = [];
  for (let m = minGridM; m <= maxGridM + 0.001; m += minorMinStep) {
    const roundedM = Math.round(m * 100) / 100;
    const x = xOfMin(roundedM);
    if (x >= 0 && x <= W) {
      const isMajor = Math.abs(roundedM % majorMinStep) < 0.02;
      vGridLines.push({ m: roundedM, x, major: isMajor });
    }
  }
  const timeTicks = vGridLines.filter(
    (t) => t.major && t.m >= 0 && t.m <= liveMin + 0.2 && t.x >= earW + 8 && t.x <= W - earW - 8,
  );

  // ==================== ZOOM & UNRESTRICTED EDGE-OVERSCROLL PAN ====================
  const applyZoomAroundMinute = (nextZoomRaw: number, anchorMin: number, anchorRatio: number) => {
    const nextZoom = Math.max(1, Math.min(6, nextZoomRaw));
    if (nextZoom <= 1.02) {
      setZoom(1);
      setPanCenterMin(null);
      return;
    }
    const vs = viewStateRef.current;
    const nextSpan = Math.max(2.5, vs.liveMin / nextZoom);
    const nextStart = anchorMin - anchorRatio * nextSpan;
    const nextCenter = nextStart + nextSpan / 2;
    const lo = -nextSpan * 0.22;
    const hi = vs.liveMin + nextSpan * 0.22;
    setZoom(nextZoom);
    setPanCenterMin(Math.max(lo, Math.min(hi, nextCenter)));
  };

  useEffect(() => {
    const el = chartStageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (isRosterOpen) return;
      const vs = viewStateRef.current;
      if (vs.zoom > 1.02 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        e.stopPropagation();
        const dMin = (e.deltaX / Math.max(80, vs.PLOT_W)) * vs.spanMin;
        const nextCenter = Math.max(
          vs.minPanCenter,
          Math.min(vs.maxPanCenter, vs.effectiveCenterMin + dMin),
        );
        setPanCenterMin(nextCenter);
        return;
      }
      if (Math.abs(e.deltaY) > 1) {
        e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const ratio = Math.max(0, Math.min(1, (localX - vs.X_PLOT_LEFT) / Math.max(80, vs.PLOT_W)));
        const anchorMin = vs.viewStartMin + ratio * (vs.viewEndMin - vs.viewStartMin);
        const factor = Math.exp(-e.deltaY * 0.0028);
        applyZoomAroundMinute(vs.zoom * factor, anchorMin, ratio);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isDraft, isCollapsed, isRosterOpen]);

  const gestureRef = useRef({
    active: false,
    pointerId: -1,
    mode: 'scrub' as 'scrub' | 'pan',
    startX: 0,
    startCenterMin: 0,
    moved: false,
  });
  const pinchRef = useRef({
    active: false,
    startDist: 1,
    startZoom: 1,
    anchorMin: 0,
    anchorRatio: 0.5,
  });
  const lastTapRef = useRef<{ time: number; x: number }>({ time: 0, x: 0 });

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isRosterOpen) return;
    if (e.touches.length === 2) {
      e.stopPropagation();
      gestureRef.current.active = false;
      const rect = e.currentTarget.getBoundingClientRect();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const ratio = Math.max(0, Math.min(1, (midX - X_PLOT_LEFT) / PLOT_W));
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: zoom,
        anchorMin: viewStartMin + ratio * (viewEndMin - viewStartMin),
        anchorRatio: ratio,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current.active) {
      e.stopPropagation();
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.max(12, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      const scale = dist / pinchRef.current.startDist;
      applyZoomAroundMinute(
        pinchRef.current.startZoom * scale,
        pinchRef.current.anchorMin,
        pinchRef.current.anchorRatio,
      );
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current.active = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isRosterOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    const now = performance.now();
    if (now - lastTapRef.current.time < 280 && Math.abs(e.clientX - lastTapRef.current.x) < 24) {
      lastTapRef.current = { time: 0, x: 0 };
      if (isZoomed) {
        resetChartView();
      } else {
        const ratio = Math.max(0, Math.min(1, (localX - X_PLOT_LEFT) / PLOT_W));
        const anchorMin = viewStartMin + ratio * (viewEndMin - viewStartMin);
        applyZoomAroundMinute(2.6, anchorMin, ratio);
      }
      return;
    }
    lastTapRef.current = { time: now, x: e.clientX };

    e.currentTarget.setPointerCapture(e.pointerId);

    const nearKillRail = Math.abs(localY - Y_KILL_TOP) < 15 || Math.abs(localY - Y_KILL_BOT) < 15;
    const mode: 'scrub' | 'pan' = isZoomed && !nearKillRail ? 'pan' : 'scrub';

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startCenterMin: effectiveCenterMin,
      moved: false,
    };

    if (mode === 'scrub') {
      if (e.pointerType !== 'mouse') setIsCursorPinned(true);
      updateMagneticCursorFromPoint(localX, localY);
    } else {
      setIsPanning(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isRosterOpen || pinchRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    const g = gestureRef.current;
    if (!g.active) {
      if (e.pointerType === 'mouse' && localY >= Y_KILL_TOP - 14 && localY <= Y_KILL_BOT + 16) {
        updateMagneticCursorFromPoint(localX, localY);
      }
      return;
    }

    if (g.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - g.startX;
    if (Math.abs(dx) > 3) g.moved = true;

    if (g.mode === 'scrub') {
      updateMagneticCursorFromPoint(localX, localY);
    } else {
      const dMin = (dx / PLOT_W) * spanMin;
      const nextCenter = Math.max(
        minPanCenter,
        Math.min(maxPanCenter, g.startCenterMin - dMin),
      );
      setPanCenterMin(nextCenter);

      // Magnetically snap center playhead to any kill passing near PLOT_CENTER_X while dragging!
      const nextStart = nextCenter - spanMin / 2;
      let centerSnapId: string | null = null;
      let bestDist = 11;
      for (const km of state.killMarkers) {
        const kx = X_PLOT_LEFT + ((km.minute - nextStart) / Math.max(0.1, spanMin)) * PLOT_W;
        const dist = Math.abs(kx - PLOT_CENTER_X);
        if (dist < bestDist) {
          bestDist = dist;
          centerSnapId = km.id;
        }
      }
      setSnappedKillId(centerSnapId);
      setCursorMin(null);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    if (g.mode === 'pan' && !g.moved) {
      const rect = e.currentTarget.getBoundingClientRect();
      updateMagneticCursorFromPoint(e.clientX - rect.left, e.clientY - rect.top);
    }

    g.active = false;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !gestureRef.current.active && !isCursorPinned) {
      setCursorMin(null);
      setSnappedKillId(null);
    }
  };

  const isChartModified = isZoomed || panCenterMin !== null || isCursorPinned;
  const resetBtnAtTop = activeX > W * 0.54 && activeY > Y_MID + 6;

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

  const yLegendItems = [
    { label: `+${fmtAxisVal(targetMaxAbs)}`, y: Y_TOP, tone: 'rad' as const },
    { label: `+${fmtAxisVal(targetMaxAbs / 2)}`, y: Y_TOP + Y_HALF / 2, tone: 'rad-soft' as const },
    { label: '0', y: Y_MID, tone: 'zero' as const },
    { label: `+${fmtAxisVal(targetMaxAbs / 2)}`, y: Y_BOT - Y_HALF / 2, tone: 'dire-soft' as const },
    { label: `+${fmtAxisVal(targetMaxAbs)}`, y: Y_BOT, tone: 'dire' as const },
  ];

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

      {!forBlurPass && (
        <line
          x1={activeX}
          y1={activeKill?.side === 'radiant' ? Y_KILL_TOP : Y_TOP}
          x2={activeX}
          y2={activeKill?.side === 'dire' ? Y_KILL_BOT : Y_BOT}
          className={`ov-nw-now-line${activeKill ? ` is-snapped is-${activeKill.side}` : ''}`}
        />
      )}

      <path d={areaD} fill="url(#ov-grad-top)" clipPath="url(#ov-clip-top)" />
      <path d={areaD} fill="url(#ov-grad-bot)" clipPath="url(#ov-clip-bot)" />

      <path
        d={lineD}
        fill="none"
        stroke={RAD_GREEN}
        strokeWidth={forBlurPass ? 4.4 : 1.95}
        strokeLinejoin="round"
        strokeLinecap="round"
        clipPath="url(#ov-clip-top)"
      />
      <path
        d={lineD}
        fill="none"
        stroke={DIRE_RED}
        strokeWidth={forBlurPass ? 4.4 : 1.95}
        strokeLinejoin="round"
        strokeLinecap="round"
        clipPath="url(#ov-clip-bot)"
      />
    </>
  );

  return (
    <div
      className={`stage-slot stage-overview${isRosterOpen ? ' is-expanded' : ''}${
        isCollapsed ? ' is-collapsed' : ''
      }`}
    >
      {/* MAIN SCOREBOARD CARD (Net Worth Graph + Frameless 5v5 Heroes) */}
      <div
        ref={cardRef}
        className={`m-card m-card--morph${isRosterOpen ? ' is-expanded' : ''}${
          isCollapsed ? ' is-collapsed' : ''
        }${isDraft && !isRosterOpen && !isCollapsed ? ' is-draft' : ''}`}
        style={{ ['--card-bg' as string]: cssAsset(DOTA_BG) }}
        onClick={isCollapsed ? onExpandFromCollapsed : undefined}
      >
        <div key={state.fxNonce} className={`m-fx ${fxClass}`} aria-hidden="true" />

        {/* CHART STAGE */}
        {!isDraft && !isCollapsed && (
          <div
            ref={chartStageRef}
            className={`dota-nw-bg-stage${isZoomed ? ' is-zoomed' : ''}${
              isPanning ? ' is-panning' : ''
            }${isRosterOpen ? ' is-roster-open' : ''}`}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onPointerLeave={handlePointerLeave}
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="dota-nw-bg-svg">
              <defs>
                <clipPath id="ov-clip-top">
                  <rect x="0" y="0" width={W} height={Y_MID} />
                </clipPath>
                <clipPath id="ov-clip-bot">
                  <rect x="0" y={Y_MID} width={W} height={H - Y_MID} />
                </clipPath>
                <clipPath id="ov-side-ears-clip">
                  <path d={leftEarFillD} />
                  <path d={rightEarFillD} />
                </clipPath>
                <filter
                  id="ov-ear-blur"
                  filterUnits="userSpaceOnUse"
                  x="0"
                  y={earY - 8}
                  width={W}
                  height={earH + 16}
                >
                  <feGaussianBlur stdDeviation="4.5" />
                </filter>
                <linearGradient id="ov-grad-top" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={RAD_GREEN} stopOpacity="0.32" />
                  <stop offset="100%" stopColor={RAD_GREEN} stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="ov-grad-bot" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor={DIRE_RED} stopOpacity="0.32" />
                  <stop offset="100%" stopColor={DIRE_RED} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              <g>{renderChartScene(false)}</g>

              <g className="ov-kill-rails">
                {visibleKills.map((km) => {
                  const color = km.side === 'radiant' ? RAD_GREEN : DIRE_RED;
                  const isSnap = activeKill?.id === km.id;
                  const isLiveSpawn = liveAlertKill?.id === km.id;
                  const w = isSnap ? 3.8 : 2.4;
                  const h = isSnap ? 9.4 : km.firstBlood ? 7.8 : 6.2;
                  return (
                    <g
                      key={km.id}
                      className={`dota-kill-node${isSnap ? ' is-selected' : ''}${
                        isLiveSpawn ? ' is-live-spawn' : ''
                      }`}
                      transform={`translate(${km.x.toFixed(1)}, ${km.yRail.toFixed(1)})`}
                    >
                      {isLiveSpawn && (
                        <circle
                          cx={0}
                          cy={0}
                          r={3.5}
                          fill="none"
                          stroke={color}
                          strokeWidth="1.5"
                          className="ov-kill-ping"
                        />
                      )}
                      {isSnap && (
                        <rect
                          x={-w / 2 - 2}
                          y={-h / 2 - 2}
                          width={w + 4}
                          height={h + 4}
                          rx={3.5}
                          fill={color}
                          fillOpacity="0.28"
                        />
                      )}
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={w / 2}
                        fill={color}
                        fillOpacity={isSnap ? '1' : '0.86'}
                        className={isLiveSpawn ? 'ov-kill-bar-pop' : undefined}
                      />
                    </g>
                  );
                })}
              </g>

              <g clipPath="url(#ov-side-ears-clip)">
                <rect x="0" y={earY} width={W} height={earH} fill="#151822" />
                <g filter="url(#ov-ear-blur)">{renderChartScene(true)}</g>
                <rect x="0" y={earY} width={W} height={earH} fill="rgba(255, 255, 255, 0.085)" />
              </g>

              <path d={leftEarCurve} className="ov-ear-stroke" />
              <path d={rightEarCurve} className="ov-ear-stroke" />
            </svg>

            <div className="dota-nw-hud">
              <div className="dota-nw-legend" aria-hidden="true">
                {yLegendItems.map((item, idx) => (
                  <span
                    key={idx}
                    className={`tone-${item.tone}`}
                    style={{ top: `${(item.y / H) * 100}%` }}
                  >
                    {item.label}
                  </span>
                ))}
              </div>

              <span
                className={`dota-nw-live-dot is-${
                  activeKill ? activeKill.side : activeLeadSide
                }${isInspecting ? ' is-scrubbed' : ''}`}
                style={{ left: `${(activeX / W) * 100}%`, top: `${activeYPct}%` }}
                aria-hidden="true"
              />

              <div
                className={`dota-nw-attached-pill is-${
                  activeKill ? activeKill.side : activeLeadSide
                }${pillOnLeft ? ' is-left' : ''}${activeKill ? ' is-kill' : ''}${
                  liveAlertKill ? ' is-live-alert' : ''
                }${isPanning || cursorMin !== null ? ' is-panning' : ''}`}
                style={{
                  left: `${((pillOnLeft ? activeX - 9 : activeX + 9) / W) * 100}%`,
                  top: `${Math.min(68, Math.max(25, activeYPct))}%`,
                }}
              >
                <span
                  key={activeKill ? activeKill.id : 'nw-steady'}
                  className="dnap-content-swap"
                >
                  {activeKill ? (
                    <>
                      {activeKill.firstBlood && (
                        <img
                          src={asset('assets/dota/icons/first-blood.svg')}
                          alt="FB"
                          className="dnap-fb"
                        />
                      )}
                      <img src={asset(activeKill.killerHero)} alt="" className="dnap-hero" />
                      <span className="dnap-killer">{activeKill.killer}</span>
                      <img
                        src={asset('assets/dota/icons/swords.svg')}
                        alt=""
                        className="dnap-swords-ico"
                      />
                      <span className="dnap-victim">{activeKill.victim}</span>
                      <img
                        src={asset(activeKill.victimHero)}
                        alt=""
                        className="dnap-hero is-victim"
                      />
                      <span className="dota-nw-attached-pill__min">
                        {fmtGameTime(Math.round(activeKill.minute * 60))}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="dota-nw-attached-pill__val">
                        +{fmtGold(activeGold)}
                      </span>
                      <span className="dota-nw-attached-pill__team">
                        {TEAMS[activeLeadSide].shortName}
                      </span>
                      <span className="dota-nw-attached-pill__min">
                        {Math.round(activeMin)}&apos;
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="dota-nw-time-axis" aria-hidden="true">
                {timeTicks.map((t) => {
                  const isNearActive = Math.abs(t.x - activeX) < 15;
                  return (
                    <span
                      key={t.m}
                      className={`dota-nw-time-tick${isNearActive ? ' is-center' : ''}`}
                      style={{ left: `${(t.x / W) * 100}%` }}
                    >
                      {Math.round(t.m)}&apos;
                    </span>
                  );
                })}
              </div>

              {/* Reset Chart to Default View button (appears when zoomed, panned, or touch-scrubbed) */}
              <button
                type="button"
                className={`dota-nw-reset-btn${isChartModified ? ' is-visible' : ''}${
                  resetBtnAtTop ? ' is-top' : ''
                }`}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  resetChartView();
                }}
                aria-label="Вернуть график к стандартному виду"
                title="Вернуть график к стандартному виду"
              >
                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M3.2 8a4.8 4.8 0 1 0 1.35-3.35L3 6.2"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M3 3.1v3.1h3.1"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* LAYER 1: MACRO HEADER + FRAMELESS BOTTOM HEROES STRIP */}
        <div
          className={`m-view-layer m-view-layer--macro${
            isRosterOpen ? ' is-hidden' : ' is-shown'
          }${isCollapsed ? ' is-collapsed' : ''}`}
          aria-hidden={isRosterOpen}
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
            <>
              {/* TOP ROW: Teams + Understated Always-Gray Net Worth + CS2-style Vertical Series Pips beside Kills & Timer */}
              <div className="dota-macro-head">
                <div className="dmh-team dmh-team--l">
                  <div className="dmh-logo">
                    <img src={asset(TEAMS.radiant.logo)} alt={TEAMS.radiant.name} />
                  </div>
                  <div className="dmh-meta">
                    <div className="dmh-name-row">
                      <span className="dmh-name">{TEAMS.radiant.name}</span>
                    </div>
                    <span className="dmh-budget">{fmtGold(radiantNW)}</span>
                  </div>
                </div>

                {/* Vertical series ticks flanking Kill Score + Timer (exact CS2 pattern!) */}
                <div className="dmh-center">
                  <div className="dmh-score-timer" title="Счёт серии, убийства и время карты">
                    <div
                      className={`dmh-series-pips${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                      title="Тап — переключить BO3 / BO5"
                    >
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={state.series.radiant >= i + 1 ? 'is-won' : ''} />
                      ))}
                    </div>

                    <b>{state.kills.radiant}</b>

                    <div className="dmh-clock-col">
                      <span className={`dmh-time${isPause ? ' is-pause' : ''}`}>
                        {isPause ? 'Пауза' : fmtGameTime(state.gameTimeSec)}
                      </span>
                      {!isCollapsed && (
                        <span className="dmh-map-num">{state.mapNumber} карта</span>
                      )}
                    </div>

                    <b>{state.kills.dire}</b>

                    <div
                      className={`dmh-series-pips${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                      title="Тап — переключить BO3 / BO5"
                    >
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={state.series.dire >= i + 1 ? 'is-won' : ''} />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="dmh-team dmh-team--r">
                  <div className="dmh-meta dmh-meta--r">
                    <div className="dmh-name-row dmh-name-row--r">
                      <span className="dmh-name">{TEAMS.dire.name}</span>
                    </div>
                    <span className="dmh-budget">{fmtGold(direNW)}</span>
                  </div>
                  <div className="dmh-logo">
                    <img src={asset(TEAMS.dire.logo)} alt={TEAMS.dire.name} />
                  </div>
                </div>
              </div>

              {/* FRAMELESS BOTTOM 5v5 HEROES STRIP (rotating NW <-> K/D) */}
              {!isCollapsed && (
                <div className="dota-heroes-frameless" onClick={onTogglePlayers}>
                  <div className="dhe-side dhe-side--radiant">
                    {state.players.radiant.map((p, idx) => {
                      const dead = p.respawnSec > 0 || p.hp <= 0;
                      return (
                        <div
                          key={p.id}
                          className={`dhe-hero${dead ? ' is-dead' : ''}`}
                          style={{ ['--stagger' as string]: `${idx * 26}ms` }}
                        >
                          <div className="dhe-avatar">
                            <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                            {dead && <em className="dhe-respawn">{p.respawnSec}</em>}
                          </div>
                          <div className={`dhe-metric is-${heroMetric}`}>
                            <span className="dhe-val dhe-val--nw">{fmtGold(p.netWorth)}</span>
                            <span className="dhe-val dhe-val--kd">
                              {p.kills}
                              <i>/</i>
                              {p.deaths}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="dhe-center-gap" aria-hidden="true" />

                  <div className="dhe-side dhe-side--dire">
                    {state.players.dire.map((p, idx) => {
                      const dead = p.respawnSec > 0 || p.hp <= 0;
                      return (
                        <div
                          key={p.id}
                          className={`dhe-hero${dead ? ' is-dead' : ''}`}
                          style={{ ['--stagger' as string]: `${(idx + 5) * 26}ms` }}
                        >
                          <div className="dhe-avatar">
                            <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                            {dead && <em className="dhe-respawn">{p.respawnSec}</em>}
                          </div>
                          <div className={`dhe-metric is-${heroMetric}`}>
                            <span className="dhe-val dhe-val--nw">{fmtGold(p.netWorth)}</span>
                            <span className="dhe-val dhe-val--kd">
                              {p.kills}
                              <i>/</i>
                              {p.deaths}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {!isCollapsed && (
            <>
              <EdgeEarHandle
                side="left"
                iconSrc="assets/tabs/statistics.svg"
                label="Статистика и график"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                hideChrome={!isDraft}
                style={
                  !isDraft
                    ? { top: `${earY}px`, width: `${earW}px`, height: `${earH}px`, left: 0 }
                    : undefined
                }
                onClick={() => onOpenStats('maps')}
              />
              <EdgeEarHandle
                side="right"
                iconSrc="assets/tabs/broadcast.svg"
                label="Трансляция и 2D-карта"
                fxClass={fxClass}
                fxNonce={state.fxNonce}
                hideChrome={!isDraft}
                style={
                  !isDraft
                    ? { top: `${earY}px`, width: `${earW}px`, height: `${earH}px`, right: 0 }
                    : undefined
                }
                onClick={() => onOpenMedia('stream')}
              />
            </>
          )}
        </div>

        {/* LAYER 2: DETAILED 5v5 HERO ROSTER WITH ITEMS */}
        <div
          className={`m-view-layer m-view-layer--players${
            isRosterOpen ? ' is-shown' : ' is-hidden'
          }`}
          aria-hidden={!isRosterOpen}
        >
          <div className="m-compact-head">
            <div className="m-ch-team m-ch-team--l">
              <img src={asset(TEAMS.radiant.logo)} alt="" />
              <span>{TEAMS.radiant.shortName}</span>
            </div>
            <div className="m-ch-score">
              <b className="is-radiant">{state.kills.radiant}</b>
              <span className="m-ch-timer">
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

          <div className="m-players-bottom-slot" aria-hidden="true" />
        </div>

        {/* PERSISTENT CENTER DETAILED ROSTER TOGGLE BUTTON */}
        {!isCollapsed && (!isDraft || isRosterOpen) && (
          <button
            type="button"
            className={`m-players-switch m-players-switch--in-card${
              isRosterOpen ? ' is-expanded' : ''
            }`}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlayers();
            }}
            aria-label={isRosterOpen ? 'Свернуть составы 5v5' : 'Детальный просмотр составов 5v5'}
            title={isRosterOpen ? 'Свернуть к графику' : 'Детальный просмотр составов 5v5'}
          >
            <img
              src={asset('assets/icon-users-fill.svg')}
              alt=""
              className="m-switch-svg m-switch-svg--users"
            />
            <img
              src={asset('assets/icon-chevron-up.svg')}
              alt=""
              className="m-switch-svg m-switch-svg--up"
            />
          </button>
        )}
      </div>

      {/* 3 SEPARATE SLANTED OBJECTIVES PLATES (Left Towers+Rax | Center Roshan | Right Rax+Towers) */}
      <div
        className={`dota-objectives-trio${isCollapsed ? ' is-collapsed' : ''}`}
        aria-hidden={isCollapsed}
      >
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <linearGradient id="dod-plate-stroke" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255, 255, 255, 0.13)" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0.05)" />
            </linearGradient>
            <linearGradient id="dod-rosh-alive-stroke" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255, 255, 255, 0.22)" />
              <stop offset="100%" stopColor="rgba(255, 255, 255, 0.08)" />
            </linearGradient>
          </defs>
        </svg>

        {/* Left Team Plate: Towers + Barracks */}
        <button
          type="button"
          className="dod-plate dod-plate--side dod-plate--l"
          onClick={() => onOpenMedia('2d')}
          title="Открыть 2D-карту башен, казарм и Рошана"
        >
          <svg
            className="dod-plate__svg"
            viewBox={`0 0 ${sidePlateW} ${DOCK_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="dod-plate__shape"
              d={leftObjPath}
              stroke="url(#dod-plate-stroke)"
              strokeWidth="1"
            />
          </svg>
          <span className="dod-plate__inner">
            <span className="dod-stat" title="Снесённые башни врага">
              <img src={asset('assets/dota/icons/tower.svg')} alt="Башни" />
              <b className="dod-cap-txt">{state.towers.radiant}</b>
            </span>
            <span className="dod-stat" title="Снесённые казармы врага">
              <img src={asset('assets/dota/icons/barracks.svg')} alt="Казармы" />
              <b className="dod-cap-txt">{radiantRaxTaken}</b>
            </span>
          </span>
        </button>

        {/* Center Keystone Plate: Roshan */}
        <button
          type="button"
          className={`dod-plate dod-plate--roshan${
            state.roshanStatus === 'alive' ? ' is-alive' : ''
          }`}
          style={{ width: `${roshPlateW}px` }}
          onClick={() => onOpenMedia('2d')}
          title="Открыть 2D-карту (Рошан)"
        >
          <svg
            className="dod-plate__svg"
            viewBox={`0 0 ${roshPlateW} ${DOCK_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <clipPath id="dod-rosh-plate-clip">
                <path d={roshObjPath} />
              </clipPath>
            </defs>
            <path
              className="dod-plate__shape"
              d={roshObjPath}
              stroke={
                state.roshanStatus === 'alive'
                  ? 'url(#dod-rosh-alive-stroke)'
                  : 'url(#dod-plate-stroke)'
              }
              strokeWidth="1"
            />
            {state.roshanStatus === 'alive' && state.roshanSpawnNonce > 0 && (
              <g
                key={`rosh-fx-${state.roshanSpawnNonce}`}
                clipPath="url(#dod-rosh-plate-clip)"
              >
                <path d={roshObjPath} className="dod-rosh-flash" />
                <circle
                  cx={roshPlateW / 2}
                  cy={DOCK_H / 2}
                  r="6"
                  className="dod-rosh-wave"
                />
                <path
                  d={roshObjPath}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.55)"
                  strokeWidth="1.25"
                  className="dod-rosh-rim-flash"
                />
              </g>
            )}
          </svg>
          <span className="dod-plate__inner dod-plate__inner--rosh">
            <img
              key={`rosh-ico-${state.roshanStatus}-${
                state.roshanStatus === 'alive' ? state.roshanSpawnNonce : 0
              }`}
              src={asset('assets/dota/icons/roshan.svg')}
              alt=""
              className={`dod-rosh-ico${
                state.roshanStatus === 'alive' && state.roshanSpawnNonce > 0
                  ? ' is-spawning'
                  : ''
              }`}
            />
            <span
              key={`rosh-lbl-${state.roshanStatus}-${
                state.roshanStatus === 'alive' ? state.roshanSpawnNonce : 0
              }`}
              className={`dod-rosh-lbl-wrap${
                state.roshanStatus === 'alive' && state.roshanSpawnNonce > 0
                  ? ' is-spawning'
                  : state.roshanStatus === 'respawn' && state.roshanSpawnNonce > 0
                    ? ' is-respawning'
                    : ''
              }`}
            >
              {state.roshanStatus === 'alive' && state.roshanSpawnNonce > 0 ? (
                <em className="dod-rosh-chars" aria-label={roshanText}>
                  {Array.from(roshanText).map((ch, idx) => (
                    <span
                      key={idx}
                      className="dod-rosh-ch dod-cap-txt"
                      style={{ '--ch-i': idx } as React.CSSProperties}
                      aria-hidden="true"
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </span>
                  ))}
                </em>
              ) : (
                <em className="dod-cap-txt">{roshanText}</em>
              )}
            </span>
          </span>
        </button>

        {/* Right Team Plate: Barracks + Towers */}
        <button
          type="button"
          className="dod-plate dod-plate--side dod-plate--r"
          onClick={() => onOpenMedia('2d')}
          title="Открыть 2D-карту башен, казарм и Рошана"
        >
          <svg
            className="dod-plate__svg"
            viewBox={`0 0 ${sidePlateW} ${DOCK_H}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="dod-plate__shape"
              d={rightObjPath}
              stroke="url(#dod-plate-stroke)"
              strokeWidth="1"
            />
          </svg>
          <span className="dod-plate__inner">
            <span className="dod-stat" title="Снесённые казармы врага">
              <b className="dod-cap-txt">{direRaxTaken}</b>
              <img src={asset('assets/dota/icons/barracks.svg')} alt="Казармы" />
            </span>
            <span className="dod-stat" title="Снесённые башни врага">
              <b className="dod-cap-txt">{state.towers.dire}</b>
              <img src={asset('assets/dota/icons/tower.svg')} alt="Башни" />
            </span>
          </span>
        </button>
      </div>
    </div>
  );
};
