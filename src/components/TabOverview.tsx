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

// Smooth cubic ease-out for morphing bottom decorative ear-plate into full-card roster backdrop
function easeMorph(x: number): number {
  return 1 - Math.pow(1 - x, 3.2);
}

// Fritsch-Carlson Monotone Cubic Spline -> smooth rounded peaks & valleys without overshoot
function buildSmoothRoundedPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n < 2) return '';
  if (n === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dxi = Math.max(0.5, pts[i + 1].x - pts[i].x);
    const dyi = pts[i + 1].y - pts[i].y;
    dx.push(dxi);
    dy.push(dyi);
    slopes.push(dyi / dxi);
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 * s1 <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (s0 + s1) / 2;
    }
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
  const isRosterOpen = expandedPlayers && !isCollapsed;

  const radiantNW = state.players.radiant.reduce((sum, p) => sum + p.netWorth, 0);
  const direNW = state.players.dire.reduce((sum, p) => sum + p.netWorth, 0);

  // Auto-rotating Bottom Heroes Bar metric: 'nw' (Net Worth) <-> 'kd' (Kills/Deaths)
  const [heroMetric, setHeroMetric] = useState<'nw' | 'kd'>('nw');
  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroMetric((m) => (m === 'nw' ? 'kd' : 'nw'));
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  // 60fps morph progress (0 = wide bottom decorative ear-plate, 1 = full-card frosted 5v5 roster surface)
  const [morphT, setMorphT] = useState<number>(isRosterOpen ? 1 : 0);
  const morphRef = useRef<number>(isRosterOpen ? 1 : 0);

  useEffect(() => {
    const target = isRosterOpen ? 1 : 0;
    const from = morphRef.current;
    if (Math.abs(target - from) < 0.001) {
      setMorphT(target);
      return;
    }
    const duration = 380;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const raw = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = easeMorph(raw);
      const val = from + (target - from) * eased;
      morphRef.current = val;
      setMorphT(val);
      if (raw < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isRosterOpen]);

  // Measure real 1:1 CSS pixel size of the card
  const cardRef = useRef<HTMLDivElement>(null);
  const chartStageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 375, h: 278 });

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 120 && h > 110) {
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
  const X_PLOT_LEFT = 50;
  const X_PLOT_RIGHT = W - 34;
  const PLOT_W = Math.max(120, X_PLOT_RIGHT - X_PLOT_LEFT);

  // Vertical layout inside 278px normal height (scales smoothly during 280->322 morph)
  const botH = 58;
  const Y_TOP = 75; // +scaleK dashed line
  const Y_KILL_TOP = 66.5; // Top Radiant kills rail (above Y_TOP, below feed)
  const Y_BOT = Math.min(205, H - botH - 24); // -scaleK dashed line
  const Y_KILL_BOT = Y_BOT + 7.5; // Bottom Dire kills rail (below Y_BOT, above time axis)
  const Y_MID = (Y_TOP + Y_BOT) / 2;
  const Y_HALF = Math.max(28, (Y_BOT - Y_TOP) / 2);

  // Left & Right swipe ears geometry (fade/tuck smoothly as roster morphT -> 1)
  const earW = 29;
  const earH = 74;
  const earY = Math.round((Y_TOP + Y_BOT) / 2 - earH / 2);
  const sy = earH / 80;
  const sx = earW / 30;
  const sideEarSlide = morphT * 32;

  const lx = -sideEarSlide;
  const leftEarCurve = `M ${lx.toFixed(1)} ${earY} C ${lx.toFixed(1)} ${(earY + 6.667 * sy).toFixed(2)}, ${(lx + 14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(lx + 21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(lx + 27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${(lx + earW).toFixed(2)} ${(earY + 24.167 * sy).toFixed(2)}, ${(lx + earW).toFixed(2)} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${(lx + earW).toFixed(2)} ${(earY + 56.667 * sy).toFixed(2)}, ${(lx + 27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(lx + 21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(lx + 14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, ${lx.toFixed(1)} ${(earY + 73.333 * sy).toFixed(2)}, ${lx.toFixed(1)} ${earY + earH}`;
  const leftEarFillD = `${leftEarCurve} Z`;

  const rx = W + sideEarSlide;
  const rightEarCurve = `M ${rx.toFixed(1)} ${earY} C ${rx.toFixed(1)} ${(earY + 6.667 * sy).toFixed(2)}, ${(rx - 14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(rx - 21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(rx - 27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${(rx - earW).toFixed(2)} ${(earY + 24.167 * sy).toFixed(2)}, ${(rx - earW).toFixed(2)} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${(rx - earW).toFixed(2)} ${(earY + 56.667 * sy).toFixed(2)}, ${(rx - 27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(rx - 21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(rx - 14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, ${rx.toFixed(1)} ${(earY + 73.333 * sy).toFixed(2)}, ${rx.toFixed(1)} ${earY + earH}`;
  const rightEarFillD = `${rightEarCurve} Z`;

  // Lush C1-smooth BetBoom Ear-Shaped Bottom Decorative Plate (34px rounded S-shoulders + wide flat plateau enclosing all 10 avatars!)
  const u = 1 - morphT;
  const plateTop = u * (H - botH + 0.5) - morphT * 1;
  const flare = u * (botH - 0.5);
  const sY1 = plateTop + flare;
  const xL = -2 * morphT;
  const xR = W + 2 * morphT;
  const c1 = 9 * u;
  const c2 = 12 * u;
  const c3 = 15 * u;
  const c4 = 18.5 * u;
  const c5 = 24.5 * u;
  const shoulder = 34 * u;

  const bottomEarCurve =
    `M ${xL.toFixed(1)} ${H + 1} ` +
    `L ${xL.toFixed(1)} ${sY1.toFixed(2)} ` +
    `C ${(xL + c1).toFixed(2)} ${sY1.toFixed(2)}, ${(xL + c2).toFixed(2)} ${(sY1 - flare * 0.23).toFixed(2)}, ${(xL + c3).toFixed(2)} ${(sY1 - flare * 0.47).toFixed(2)} ` +
    `C ${(xL + c4).toFixed(2)} ${(plateTop + flare * 0.25).toFixed(2)}, ${(xL + c5).toFixed(2)} ${plateTop.toFixed(2)}, ${(xL + shoulder).toFixed(2)} ${plateTop.toFixed(2)} ` +
    `H ${(xR - shoulder).toFixed(2)} ` +
    `C ${(xR - c5).toFixed(2)} ${plateTop.toFixed(2)}, ${(xR - c4).toFixed(2)} ${(plateTop + flare * 0.25).toFixed(2)}, ${(xR - c3).toFixed(2)} ${(sY1 - flare * 0.47).toFixed(2)} ` +
    `C ${(xR - c2).toFixed(2)} ${(sY1 - flare * 0.23).toFixed(2)}, ${(xR - c1).toFixed(2)} ${sY1.toFixed(2)}, ${xR.toFixed(1)} ${sY1.toFixed(2)} ` +
    `L ${xR.toFixed(1)} ${H + 1}`;
  const bottomEarFillD = `${bottomEarCurve} Z`;

  // ==================== ZOOM, SCROLL & MAGNETIC CURSOR STATE ====================
  const [zoom, setZoom] = useState<number>(1);
  const [panEndMin, setPanEndMin] = useState<number | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  // Interactive cursor state: hovered/scrubbed minute & magnetically snapped KillMarker
  const [cursorMin, setCursorMin] = useState<number | null>(null);
  const [snappedKillId, setSnappedKillId] = useState<string | null>(null);

  const liveMin = Math.max(2, state.gameTimeSec / 60);
  const isZoomed = zoom > 1.02;
  const spanMin = isZoomed ? Math.max(3, liveMin / zoom) : liveMin;
  const viewEndMin = !isZoomed
    ? liveMin
    : panEndMin === null
      ? liveMin
      : Math.max(spanMin, Math.min(liveMin, panEndMin));
  const viewStartMin = !isZoomed ? 0 : Math.max(0, viewEndMin - spanMin);
  const isAtLiveEdge = liveMin - viewEndMin < 0.2;

  const viewStateRef = useRef({ zoom, viewStartMin, viewEndMin, liveMin, PLOT_W, X_PLOT_LEFT });
  viewStateRef.current = { zoom, viewStartMin, viewEndMin, liveMin, PLOT_W, X_PLOT_LEFT };

  // Build normalized time-series synced to current live gameTime & live goldDiff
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

  // Adaptive Y-axis for current viewport
  const targetMaxAbs = useMemo(() => {
    let peak = Math.max(
      600,
      Math.abs(goldAtMin(viewStartMin)),
      Math.abs(goldAtMin(viewEndMin)),
    );
    for (const p of series) {
      if (p.minute >= viewStartMin && p.minute <= viewEndMin) {
        const a = Math.abs(p.goldDiff);
        if (a > peak) peak = a;
      }
    }
    return pickAdaptiveScale(peak);
  }, [series, viewStartMin, viewEndMin, goldAtMin]);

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
      .filter((km) => km.minute >= viewStartMin - 0.15 && km.minute <= viewEndMin + 0.15)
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

  // Active cursor readout position
  const activeMin = snappedKill
    ? snappedKill.minute
    : cursorMin !== null && cursorMin >= viewStartMin && cursorMin <= viewEndMin
      ? cursorMin
      : isAtLiveEdge
        ? liveMin
        : (viewStartMin + viewEndMin) / 2;

  const isInspecting = snappedKill !== null || cursorMin !== null || !isAtLiveEdge;
  const activeGold =
    !isInspecting && isAtLiveEdge ? state.goldDiff : Math.round(goldAtMin(activeMin));
  const activeLeadSide: Side = activeGold >= 0 ? 'radiant' : 'dire';
  const liveLeadSide: Side = state.goldDiff >= 0 ? 'radiant' : 'dire';
  const activeX = xOfMin(activeMin);
  const activeY = yOfGold(activeGold);
  const activeYPct = (activeY / H) * 100;
  const pillOnLeft = activeX > W * 0.5;

  // Magnetic cursor calculation from local pointer X/Y
  const updateMagneticCursorFromPoint = (localX: number, localY: number) => {
    const clampedX = Math.max(X_PLOT_LEFT, Math.min(X_PLOT_RIGHT, localX));
    const snapRadius = isZoomed ? 12 : 9.5;
    let best: (typeof visibleKills)[number] | null = null;
    let bestScore = Infinity;

    for (const km of visibleKills) {
      const dx = Math.abs(km.x - clampedX);
      if (dx > snapRadius) continue;
      // Gentle vertical bias so top vs bottom simultaneous trades can both be targeted cleanly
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
      setCursorMin(viewStartMin + ratio * (viewEndMin - viewStartMin));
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
    (t) => t.major && t.m <= liveMin + 0.2 && t.x >= X_PLOT_LEFT - 4 && t.x <= X_PLOT_RIGHT + 6,
  );

  // ==================== ZOOM & PAN INTERACTIONS ====================
  const applyZoomAroundMinute = (nextZoomRaw: number, anchorMin: number, anchorRatio: number) => {
    const nextZoom = Math.max(1, Math.min(6, nextZoomRaw));
    if (nextZoom <= 1.02) {
      setZoom(1);
      setPanEndMin(null);
      return;
    }
    const nextSpan = Math.max(3, viewStateRef.current.liveMin / nextZoom);
    let nextStart = anchorMin - anchorRatio * nextSpan;
    let nextEnd = nextStart + nextSpan;
    if (nextStart < 0) {
      nextStart = 0;
      nextEnd = nextSpan;
    }
    if (nextEnd >= viewStateRef.current.liveMin - 0.12) {
      setZoom(nextZoom);
      setPanEndMin(null);
    } else {
      setZoom(nextZoom);
      setPanEndMin(nextEnd);
    }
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
        const span = vs.viewEndMin - vs.viewStartMin;
        const dMin = (e.deltaX / Math.max(80, vs.PLOT_W)) * span;
        const nextEnd = Math.max(span, Math.min(vs.liveMin, vs.viewEndMin + dMin));
        setPanEndMin(vs.liveMin - nextEnd < 0.15 ? null : nextEnd);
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
    startEndMin: 0,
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

    // Double-tap / double-click toggles 1x <-> 2.6x zoom around tapped minute
    const now = performance.now();
    if (now - lastTapRef.current.time < 280 && Math.abs(e.clientX - lastTapRef.current.x) < 24) {
      lastTapRef.current = { time: 0, x: 0 };
      if (isZoomed) {
        setZoom(1);
        setPanEndMin(null);
        setCursorMin(null);
        setSnappedKillId(null);
      } else {
        const ratio = Math.max(0, Math.min(1, (localX - X_PLOT_LEFT) / PLOT_W));
        const anchorMin = viewStartMin + ratio * (viewEndMin - viewStartMin);
        applyZoomAroundMinute(2.6, anchorMin, ratio);
      }
      return;
    }
    lastTapRef.current = { time: now, x: e.clientX };

    e.currentTarget.setPointerCapture(e.pointerId);

    // If zoomed and dragging inside middle curve area (not directly tapping top/bottom kill rails), pan timeline;
    // If at 1x OR touching near top/bottom kill rails, scrub the magnetic cursor across kills!
    const nearKillRail = Math.abs(localY - Y_KILL_TOP) < 16 || Math.abs(localY - Y_KILL_BOT) < 16;
    const mode: 'scrub' | 'pan' = isZoomed && !nearKillRail ? 'pan' : 'scrub';

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      mode,
      startX: e.clientX,
      startEndMin: viewEndMin,
      moved: false,
    };

    if (mode === 'scrub') {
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
    // Free mouse hover (no button pressed) -> smoothly moves magnetic cursor across chart & snaps to kills!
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
      const nextEnd = Math.max(spanMin, Math.min(liveMin, g.startEndMin - dMin));
      setPanEndMin(liveMin - nextEnd < 0.15 ? null : nextEnd);
      // While panning zoomed timeline, also snap center cursor if a kill passes right under center!
      const centerPx = (X_PLOT_LEFT + X_PLOT_RIGHT) / 2;
      let centerSnap: (typeof visibleKills)[number] | null = null;
      let best = 8;
      for (const km of visibleKills) {
        const dist = Math.abs(km.x - centerPx);
        if (dist < best) {
          best = dist;
          centerSnap = km;
        }
      }
      setSnappedKillId(centerSnap ? centerSnap.id : null);
      setCursorMin(null);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    // If user simply tapped while zoomed without dragging, move magnetic cursor to tapped point/kill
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
    if (e.pointerType === 'mouse' && !gestureRef.current.active) {
      setCursorMin(null);
      setSnappedKillId(null);
    }
  };

  const stepZoom = (factor: number) => {
    const centerRatio = isAtLiveEdge ? 1 : 0.5;
    const anchor = viewStartMin + centerRatio * (viewEndMin - viewStartMin);
    applyZoomAroundMinute(zoom * factor, anchor, centerRatio);
  };

  const cycleOrResetZoom = () => {
    if (isZoomed || cursorMin !== null || snappedKillId !== null) {
      setZoom(1);
      setPanEndMin(null);
      setCursorMin(null);
      setSnappedKillId(null);
    } else {
      applyZoomAroundMinute(2.4, liveMin, 1);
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

  const yLegendItems = [
    { label: `+${fmtAxisVal(targetMaxAbs)}`, y: Y_TOP, tone: 'rad' as const },
    { label: `+${fmtAxisVal(targetMaxAbs / 2)}`, y: Y_TOP + Y_HALF / 2, tone: 'rad-soft' as const },
    { label: '0', y: Y_MID, tone: 'zero' as const },
    { label: `+${fmtAxisVal(targetMaxAbs / 2)}`, y: Y_BOT - Y_HALF / 2, tone: 'dire-soft' as const },
    { label: `+${fmtAxisVal(targetMaxAbs)}`, y: Y_BOT, tone: 'dire' as const },
  ];

  // Reusable chart scene renderer: PASS 1 sharp, PASS 2 blurred inside all 3 frosted ears (including morphing bottom plate!)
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

      {/* Cursor vertical hairline (connects directly to snapped top/bottom kill marker when snapped!) */}
      {!forBlurPass && (
        <line
          x1={activeX}
          y1={snappedKill?.side === 'radiant' ? Y_KILL_TOP : Y_TOP}
          x2={activeX}
          y2={snappedKill?.side === 'dire' ? Y_KILL_BOT : Y_BOT}
          className={`ov-nw-now-line${snappedKill ? ` is-snapped is-${snappedKill.side}` : ''}`}
        />
      )}

      {/* Green (Radiant > 0) & Red (Dire < 0) area fills */}
      <path d={areaD} fill="url(#ov-grad-top)" clipPath="url(#ov-clip-top)" />
      <path d={areaD} fill="url(#ov-grad-bot)" clipPath="url(#ov-clip-bot)" />

      {/* Green (Radiant > 0) & Red (Dire < 0) live Net Worth curve */}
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
      {/* Morphing Glass Card */}
      <div
        ref={cardRef}
        className={`m-card m-card--morph${isRosterOpen ? ' is-expanded' : ''}${
          isCollapsed ? ' is-collapsed' : ''
        }${isDraft && !isRosterOpen && !isCollapsed ? ' is-draft' : ''}`}
        style={{ ['--card-bg' as string]: cssAsset(DOTA_BG) }}
        onClick={isCollapsed ? onExpandFromCollapsed : undefined}
      >
        <div key={state.fxNonce} className={`m-fx ${fxClass}`} aria-hidden="true" />

        {/* UNIFIED BACKGROUND & MORPHING DECORATIVE PLATE LAYER (stays alive across Overview <-> Detailed 5v5!) */}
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
                <clipPath id="ov-all-ears-clip">
                  <path d={leftEarFillD} />
                  <path d={rightEarFillD} />
                  <path d={bottomEarFillD} />
                </clipPath>
                <filter
                  id="ov-ear-blur"
                  filterUnits="userSpaceOnUse"
                  x="0"
                  y="0"
                  width={W}
                  height={H}
                >
                  <feGaussianBlur stdDeviation={4.5 + morphT * 3.5} />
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

              {/* PASS 1: Sharp Green/Red Net Worth curve & scoped dashed grid */}
              <g>{renderChartScene(false)}</g>

              {/* PASS 1B: Unnumbered Top (Radiant Green) & Bottom (Dire Red) Kill Ticks */}
              <g className="ov-kill-rails" style={{ opacity: Math.max(0, 1 - morphT * 1.8) }}>
                {visibleKills.map((km) => {
                  const color = km.side === 'radiant' ? RAD_GREEN : DIRE_RED;
                  const isSnap = snappedKill?.id === km.id;
                  const w = isSnap ? 3.8 : 2.4;
                  const h = isSnap ? 9.6 : km.firstBlood ? 8 : 6.4;
                  return (
                    <g
                      key={km.id}
                      className={`dota-kill-node${isSnap ? ' is-selected' : ''}`}
                      transform={`translate(${km.x.toFixed(1)}, ${km.yRail.toFixed(1)})`}
                    >
                      {isSnap && (
                        <rect
                          x={-w / 2 - 2}
                          y={-h / 2 - 2}
                          width={w + 4}
                          height={h + 4}
                          rx={3.5}
                          fill={color}
                          fillOpacity="0.26"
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
                      />
                    </g>
                  );
                })}
              </g>

              {/* PASS 2: Frosted Glass Ears + MORPHING Wide Bottom Decorative Plate (expands to full card on 5v5 open!) */}
              <g clipPath="url(#ov-all-ears-clip)">
                <rect x="0" y="0" width={W} height={H} fill="#151822" fillOpacity={0.94 + morphT * 0.03} />
                <g filter="url(#ov-ear-blur)">{renderChartScene(true)}</g>
                <rect
                  x="0"
                  y="0"
                  width={W}
                  height={H}
                  fill={`rgba(255, 255, 255, ${(0.085 - morphT * 0.035).toFixed(3)})`}
                />
              </g>

              {/* PASS 3: Exact 1:1 matching 1px specular borders */}
              {morphT < 0.98 && (
                <>
                  <path d={leftEarCurve} className="ov-ear-stroke" style={{ opacity: 1 - morphT }} />
                  <path d={rightEarCurve} className="ov-ear-stroke" style={{ opacity: 1 - morphT }} />
                  <path d={bottomEarCurve} className="ov-ear-stroke" style={{ opacity: 1 - morphT * 0.7 }} />
                </>
              )}
            </svg>

            {/* Chart HUD overlays (fade smoothly as decorative plate rises over them) */}
            <div
              className="dota-nw-hud"
              style={{
                opacity: Math.max(0, 1 - morphT * 2.1),
                pointerEvents: isRosterOpen ? 'none' : undefined,
              }}
            >
              {/* Adaptive Left Y-axis Net Worth scale legend */}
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

              {/* Top-center Live Killfeed */}
              <div className="dota-nw-feed-float">
                <EventFeedChip entry={latestFeed} />
              </div>

              {/* Compact Zoom & Reset control bar */}
              <div
                className={`dota-nw-zoom-bar${isZoomed ? ' is-active' : ''}`}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                {isZoomed && (
                  <button
                    type="button"
                    className="dnz-btn"
                    onClick={() => stepZoom(1 / 1.45)}
                    aria-label="Отдалить график"
                  >
                    −
                  </button>
                )}
                <button
                  type="button"
                  className="dnz-readout"
                  onClick={cycleOrResetZoom}
                  title={isZoomed ? 'Сбросить зум (весь матч)' : 'Приблизить таймлайн'}
                >
                  {isZoomed ? `${zoom.toFixed(1)}× ↺` : '1×'}
                </button>
                <button
                  type="button"
                  className="dnz-btn"
                  onClick={() => stepZoom(1.45)}
                  aria-label="Приблизить график"
                >
                  +
                </button>
              </div>

              {/* Crisp circular active dot on the curve */}
              <span
                className={`dota-nw-live-dot is-${
                  snappedKill ? snappedKill.side : activeLeadSide
                }${isInspecting ? ' is-scrubbed' : ''}`}
                style={{ left: `${(activeX / W) * 100}%`, top: `${activeYPct}%` }}
                aria-hidden="true"
              />

              {/* Side-colored Cursor Chip (Green Radiant / Red Dire for leading side OR kill author, with contrast-aware inner elements!) */}
              <div
                className={`dota-nw-attached-pill is-${
                  snappedKill ? snappedKill.side : activeLeadSide
                }${pillOnLeft ? ' is-left' : ''}${snappedKill ? ' is-kill' : ''}${
                  isPanning || cursorMin !== null ? ' is-panning' : ''
                }`}
                style={{
                  left: `${((pillOnLeft ? activeX - 9 : activeX + 9) / W) * 100}%`,
                  top: `${Math.min(68, Math.max(29, activeYPct))}%`,
                }}
              >
                {snappedKill ? (
                  <>
                    {snappedKill.firstBlood && (
                      <img
                        src={asset('assets/dota/icons/first-blood.svg')}
                        alt="FB"
                        className="dnap-fb"
                      />
                    )}
                    <img src={asset(snappedKill.killerHero)} alt="" className="dnap-hero" />
                    <span className="dnap-killer">{snappedKill.killer}</span>
                    <img
                      src={asset('assets/dota/icons/swords.svg')}
                      alt=""
                      className="dnap-swords-ico"
                    />
                    <span className="dnap-victim">{snappedKill.victim}</span>
                    <img
                      src={asset(snappedKill.victimHero)}
                      alt=""
                      className="dnap-hero is-victim"
                    />
                    <span className="dota-nw-attached-pill__min">
                      {fmtGameTime(Math.round(snappedKill.minute * 60))}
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
              </div>

              {/* Adaptive bottom time legend */}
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
            </div>
          </div>
        )}

        {/* LAYER 1: MACRO HEADER / DRAFT / BOTTOM HEROES STRIP */}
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

              {/* WIDE BOTTOM HEROES BAR (5 Radiant | Center Roster Button Gap | 5 Dire) */}
              <div
                className="dota-heroes-ear"
                style={{ height: `${botH}px` }}
                onClick={onTogglePlayers}
                role="button"
                tabIndex={0}
                title="Открыть детальные составы и предметы 5v5"
              >
                <div className="dota-heroes-ear__inner">
                  {/* Radiant 5 Heroes */}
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

                  {/* Center spacer where the persistent Detailed Roster button sits */}
                  <div className="dhe-center-gap" aria-hidden="true" />

                  {/* Dire 5 Heroes */}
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
              </div>
            </>
          )}

          {/* Left & Right Swipe Ears */}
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
                onClick={() => onOpenStats('chart')}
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

        {/* LAYER 2: EXPANDED LIVE 5v5 HERO ROSTER (sits directly inside the risen frosted decorative plate!) */}
        <div
          className={`m-view-layer m-view-layer--players${isRosterOpen ? ' is-shown' : ' is-hidden'}`}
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

          {/* Bottom slot inside expanded card reserving clean room for persistent Detailed Roster button */}
          <div className="m-players-bottom-slot" aria-hidden="true" />
        </div>

        {/* PERSISTENT DETAILED ROSTER TOGGLE BUTTON (stays alive in the center of the bottom bar across morph!) */}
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
    </div>
  );
};
