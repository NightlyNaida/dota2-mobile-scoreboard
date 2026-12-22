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

interface KillCluster {
  id: string;
  x: number;
  y: number;
  minute: number;
  kills: KillMarker[];
  radiantCount: number;
  direCount: number;
  dominantSide: Side;
  hasFB: boolean;
}

// Clean adaptive Y-axis steps where both scale and scale/2 are crisp readable numbers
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

  const radiantNW = state.players.radiant.reduce((sum, p) => sum + p.netWorth, 0);
  const direNW = state.players.dire.reduce((sum, p) => sum + p.netWorth, 0);

  // Bottom Heroes Bar rotating metric: 'nw' (Net Worth) <-> 'kd' (Kills/Deaths)
  const [heroMetric, setHeroMetric] = useState<'nw' | 'kd'>('nw');
  const manualPauseUntilRef = useRef(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (performance.now() < manualPauseUntilRef.current) return;
      setHeroMetric((m) => (m === 'nw' ? 'kd' : 'nw'));
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const toggleHeroMetricManual = (e: React.MouseEvent) => {
    e.stopPropagation();
    manualPauseUntilRef.current = performance.now() + 6500;
    setHeroMetric((m) => (m === 'nw' ? 'kd' : 'nw'));
  };

  // Measure real 1:1 CSS pixel size of the card so SVG ears, strokes & blurred backdrop NEVER diverge
  const macroLayerRef = useRef<HTMLDivElement>(null);
  const chartStageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 375, h: 278 });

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
  const X_PLOT_LEFT = 50; // full graph starts right after the left Y-axis legend
  const X_PLOT_RIGHT = W - 34; // full graph ends cleanly before the right ear
  const PLOT_W = Math.max(120, X_PLOT_RIGHT - X_PLOT_LEFT);
  const Y_TOP = 66; // +scale line (below top header & feed/zoom strip)
  const botH = 58; // bottom frosted Heroes ear-bar height
  const Y_BOT = H - botH - 20; // -scale line (above time legend & bottom Heroes ear)
  const Y_MID = (Y_TOP + Y_BOT) / 2;
  const Y_HALF = Math.max(30, (Y_BOT - Y_TOP) / 2);

  // Exact BetBoom SocialPullHandle geometry in 1:1 CSS pixels for Left Ear, Right Ear, and Bottom Heroes Ear
  const earW = 29;
  const earH = 74;
  const earY = Math.round((Y_TOP + Y_BOT) / 2 - earH / 2);
  const sy = earH / 80;
  const sx = earW / 30;

  const leftEarCurve = `M 0 ${earY} C 0 ${(earY + 6.667 * sy).toFixed(2)}, ${(14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${earW} ${(earY + 24.167 * sy).toFixed(2)}, ${earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, 0 ${(earY + 73.333 * sy).toFixed(2)}, 0 ${earY + earH}`;
  const leftEarFillD = `${leftEarCurve} Z`;

  const rightEarCurve = `M ${W} ${earY} C ${W} ${(earY + 6.667 * sy).toFixed(2)}, ${(W - 14 * sx).toFixed(2)} ${(earY + 14.167 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 16.667 * sy).toFixed(2)} C ${(W - 27 * sx).toFixed(2)} ${(earY + 19.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 24.167 * sy).toFixed(2)}, ${W - earW} ${(earY + 30 * sy).toFixed(2)} V ${(earY + 51.667 * sy).toFixed(2)} C ${W - earW} ${(earY + 56.667 * sy).toFixed(2)}, ${(W - 27 * sx).toFixed(2)} ${(earY + 62.5 * sy).toFixed(2)}, ${(W - 21 * sx).toFixed(2)} ${(earY + 65 * sy).toFixed(2)} C ${(W - 14 * sx).toFixed(2)} ${(earY + 67.5 * sy).toFixed(2)}, ${W} ${(earY + 73.333 * sy).toFixed(2)}, ${W} ${earY + earH}`;
  const rightEarFillD = `${rightEarCurve} Z`;

  const botMargin = 8;
  const bx0 = botMargin;
  const bx1 = W - botMargin;
  const by1 = H;
  const by0 = H - botH + 0.5;
  const bottomEarCurve = `M ${bx0} ${by1} C ${bx0 + 8} ${by1}, ${bx0 + 11} ${by1 - 16}, ${bx0 + 14} ${by1 - 33} C ${bx0 + 17} ${by0 + 7}, ${bx0 + 22} ${by0}, ${bx0 + 30} ${by0} H ${bx1 - 30} C ${bx1 - 22} ${by0}, ${bx1 - 17} ${by0 + 7}, ${bx1 - 14} ${by1 - 33} C ${bx1 - 11} ${by1 - 16}, ${bx1 - 8} ${by1}, ${bx1} ${by1}`;
  const bottomEarFillD = `${bottomEarCurve} Z`;

  // ==================== ZOOM & HORIZONTAL SCROLL STATE ====================
  // zoom = 1 -> ALWAYS shows full match [0 .. liveMin]
  // zoom > 1 -> zoomed window [viewStartMin .. viewEndMin], scrollable across [0 .. liveMin]
  const [zoom, setZoom] = useState<number>(1);
  const [panEndMin, setPanEndMin] = useState<number | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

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

  // Keep refs for non-passive wheel & pinch listeners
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

  // Exact linear interpolation of goldDiff at any minute m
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

  // ==================== ADAPTIVE Y-AXIS FOR CURRENT VIEWPORT ====================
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

  // Active readout point: live tip when viewing live edge, or viewport center when scrolled back
  const activeMin = isAtLiveEdge ? liveMin : (viewStartMin + viewEndMin) / 2;
  const activeGold = isAtLiveEdge ? state.goldDiff : Math.round(goldAtMin(activeMin));
  const activeLeadSide: Side = activeGold >= 0 ? 'radiant' : 'dire';
  const liveLeadSide: Side = state.goldDiff >= 0 ? 'radiant' : 'dire';
  const activeX = xOfMin(activeMin);
  const activeY = yOfGold(activeGold);
  const activeYPct = (activeY / H) * 100;
  const pillOnLeft = activeX > W * 0.52;

  // ==================== CLUSTERED KILL MARKERS ON THE CURVE ====================
  const killClusters = useMemo<KillCluster[]>(() => {
    const visible = state.killMarkers.filter(
      (km) => km.minute >= viewStartMin - 0.15 && km.minute <= viewEndMin + 0.15,
    );
    const clusters: KillCluster[] = [];
    const CLUSTER_DIST_PX = 13;

    for (const km of visible) {
      const kx = xOfMin(km.minute);
      if (kx < earW + 4 || kx > W - earW - 4) continue;
      const ky = yOfGold(goldAtMin(km.minute));
      const last = clusters[clusters.length - 1];
      if (last && Math.abs(kx - last.x) < CLUSTER_DIST_PX) {
        last.kills.push(km);
        last.radiantCount += km.side === 'radiant' ? 1 : 0;
        last.direCount += km.side === 'dire' ? 1 : 0;
        last.hasFB = last.hasFB || Boolean(km.firstBlood);
        const avgMin = last.kills.reduce((s, item) => s + item.minute, 0) / last.kills.length;
        last.minute = avgMin;
        last.x = xOfMin(avgMin);
        last.y = yOfGold(goldAtMin(avgMin));
        last.dominantSide =
          last.radiantCount >= last.direCount ? 'radiant' : 'dire';
      } else {
        clusters.push({
          id: km.id,
          x: kx,
          y: ky,
          minute: km.minute,
          kills: [km],
          radiantCount: km.side === 'radiant' ? 1 : 0,
          direCount: km.side === 'dire' ? 1 : 0,
          dominantSide: km.side,
          hasFB: Boolean(km.firstBlood),
        });
      }
    }
    return clusters;
  }, [state.killMarkers, viewStartMin, viewEndMin, maxAbs, W, Y_MID, Y_HALF, goldAtMin]);

  const selectedCluster = useMemo(
    () => killClusters.find((c) => c.id === selectedClusterId) ?? null,
    [killClusters, selectedClusterId],
  );

  // ==================== ADAPTIVE GRID & TIME AXIS ====================
  const hGridSteps = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];

  // Adaptive time step based on visible span (densifies cleanly, unpacks on zoom!)
  const majorMinStep =
    spanMin <= 7 ? 1 : spanMin <= 14 ? 2 : spanMin <= 36 ? 5 : spanMin <= 70 ? 10 : 15;
  const minorMinStep = majorMinStep / 2;

  const pxPerMin = PLOT_W / Math.max(0.1, viewEndMin - viewStartMin);
  const minGridM = Math.max(0, Math.floor((viewStartMin - X_PLOT_LEFT / pxPerMin) / minorMinStep) * minorMinStep);
  const maxGridM = Math.ceil((viewEndMin + (W - X_PLOT_RIGHT) / pxPerMin) / minorMinStep) * minorMinStep;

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

  // Non-passive wheel zoom & horizontal trackpad scroll
  useEffect(() => {
    const el = chartStageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const vs = viewStateRef.current;
      // Horizontal wheel / trackpad pan when zoomed
      if (vs.zoom > 1.02 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        e.stopPropagation();
        const span = vs.viewEndMin - vs.viewStartMin;
        const dMin = (e.deltaX / Math.max(80, vs.PLOT_W)) * span;
        const nextEnd = Math.max(span, Math.min(vs.liveMin, vs.viewEndMin + dMin));
        setPanEndMin(vs.liveMin - nextEnd < 0.15 ? null : nextEnd);
        return;
      }
      // Vertical wheel / pinch-wheel -> smooth zoom centered at cursor X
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
  }, [isDraft, isCollapsed]);

  // 1-finger drag pan (when zoomed) + 2-finger pinch-to-zoom + double-tap zoom
  const panRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startEndMin: 0,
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
    if (e.touches.length === 2) {
      e.stopPropagation();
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
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Double-tap / double-click detection to toggle 1x <-> 2.6x around tap X
    const now = performance.now();
    if (now - lastTapRef.current.time < 280 && Math.abs(e.clientX - lastTapRef.current.x) < 24) {
      lastTapRef.current = { time: 0, x: 0 };
      e.stopPropagation();
      if (isZoomed) {
        setZoom(1);
        setPanEndMin(null);
      } else {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - X_PLOT_LEFT) / PLOT_W));
        const anchorMin = viewStartMin + ratio * (viewEndMin - viewStartMin);
        applyZoomAroundMinute(2.6, anchorMin, ratio);
      }
      return;
    }
    lastTapRef.current = { time: now, x: e.clientX };

    if (!isZoomed) return; // At 1x, let outer carousel swipe naturally!

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    panRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startEndMin: viewEndMin,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = panRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - p.startX;
    const dMin = (dx / PLOT_W) * spanMin;
    const nextEnd = Math.max(spanMin, Math.min(liveMin, p.startEndMin - dMin));
    setPanEndMin(liveMin - nextEnd < 0.15 ? null : nextEnd);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = panRef.current;
    if (!p.active || p.pointerId !== e.pointerId) return;
    e.stopPropagation();
    p.active = false;
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const stepZoom = (factor: number) => {
    const centerRatio = isAtLiveEdge ? 1 : 0.5;
    const anchor = viewStartMin + centerRatio * (viewEndMin - viewStartMin);
    applyZoomAroundMinute(zoom * factor, anchor, centerRatio);
  };

  const cycleOrResetZoom = () => {
    if (isZoomed) {
      setZoom(1);
      setPanEndMin(null);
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

  // Reusable chart scene renderer: PASS 1 sharp, PASS 2 blurred inside all 3 frosted ears!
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
        <line x1={activeX} y1={Y_TOP} x2={activeX} y2={Y_BOT} className="ov-nw-now-line" />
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
            /* FULL-TIMELINE GREEN/RED NET WORTH GRAPH + KILLS + ZOOM/SCROLL + BOTTOM HEROES EAR */
            <>
              <div
                ref={chartStageRef}
                className={`dota-nw-bg-stage${isZoomed ? ' is-zoomed' : ''}${
                  isPanning ? ' is-panning' : ''
                }`}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchEnd}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onClick={() => {
                  if (selectedClusterId) setSelectedClusterId(null);
                }}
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

                  {/* PASS 1: Sharp Green/Red Net Worth curve & scoped dashed grid */}
                  <g>{renderChartScene(false)}</g>

                  {/* PASS 1B: Interactive Kill Markers plotted directly along the Net Worth curve */}
                  <g className="ov-kill-markers-layer">
                    {killClusters.map((cl) => {
                      const count = cl.kills.length;
                      const color = cl.dominantSide === 'radiant' ? RAD_GREEN : DIRE_RED;
                      const isSel = selectedClusterId === cl.id;
                      return (
                        <g
                          key={cl.id}
                          className={`dota-kill-node${isSel ? ' is-selected' : ''}`}
                          transform={`translate(${cl.x.toFixed(1)}, ${cl.y.toFixed(1)})`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClusterId((cur) => (cur === cl.id ? null : cl.id));
                          }}
                        >
                          {/* Invisible 18px touch target */}
                          <circle r="9" fill="transparent" />
                          {(cl.hasFB || isSel) && (
                            <circle
                              r={count > 1 ? 9.2 : 6.2}
                              fill="none"
                              stroke={cl.hasFB ? '#FF4D5E' : '#FFFFFF'}
                              strokeWidth="1"
                              strokeOpacity={isSel ? '0.9' : '0.65'}
                            />
                          )}
                          {count === 1 ? (
                            <circle
                              r={isSel ? 4.2 : 3.3}
                              fill={color}
                              stroke="#131620"
                              strokeWidth="1.4"
                            />
                          ) : (
                            <>
                              <circle
                                r={isSel ? 7.6 : 6.8}
                                fill="#141822"
                                stroke={color}
                                strokeWidth="1.4"
                              />
                              <text
                                y="0.4"
                                textAnchor="middle"
                                dominantBaseline="central"
                                className="dota-kill-node__cnt"
                                fill="#FFFFFF"
                              >
                                {count}
                              </text>
                            </>
                          )}
                        </g>
                      );
                    })}
                  </g>

                  {/* PASS 2: Frosted Glass Ears (100% occludes sharp curve + renders true Gaussian-blurred curve/grid + white glass sheen!) */}
                  <g clipPath="url(#ov-all-ears-clip)">
                    <rect x="0" y="0" width={W} height={H} fill="#151822" />
                    <g filter="url(#ov-ear-blur)">{renderChartScene(true)}</g>
                    <rect x="0" y="0" width={W} height={H} fill="rgba(255, 255, 255, 0.085)" />
                  </g>

                  {/* PASS 3: Exact 1:1 matching 1px specular borders on all 3 ears */}
                  <path d={leftEarCurve} className="ov-ear-stroke" />
                  <path d={rightEarCurve} className="ov-ear-stroke" />
                  <path d={bottomEarCurve} className="ov-ear-stroke" />
                </svg>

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

                {/* Top-center floating Feed OR Inspected Kill Marker popover */}
                <div className="dota-nw-feed-float">
                  {selectedCluster ? (
                    <button
                      type="button"
                      className="m-kf-chip dota-kill-inspect-chip"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedClusterId(null);
                      }}
                    >
                      <span className="dota-kic-time">
                        {fmtGameTime(Math.round(selectedCluster.minute * 60))}
                      </span>
                      {selectedCluster.hasFB && (
                        <img
                          src={asset('assets/dota/icons/first-blood.svg')}
                          alt="FB"
                          className="m-kf-fb"
                        />
                      )}
                      <img
                        src={asset(selectedCluster.kills[0].killerHero)}
                        alt=""
                        className="m-kf-hero"
                      />
                      <span className={`dota-kic-side is-${selectedCluster.kills[0].side}`}>
                        {selectedCluster.kills[0].killer}
                      </span>
                      <img
                        src={asset('assets/dota/icons/swords.svg')}
                        alt=""
                        className="m-kf-sword"
                      />
                      <span className="m-kf-name m-kf-name--dire">
                        {selectedCluster.kills[0].victim}
                      </span>
                      <img
                        src={asset(selectedCluster.kills[0].victimHero)}
                        alt=""
                        className="m-kf-hero is-victim"
                      />
                      {selectedCluster.kills.length > 1 && (
                        <b className="dota-kic-more">+{selectedCluster.kills.length - 1}</b>
                      )}
                    </button>
                  ) : (
                    <EventFeedChip entry={latestFeed} />
                  )}
                </div>

                {/* Compact Zoom & Reset control bar (top-right of chart stage) */}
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

                {/* Crisp circular active dot */}
                <span
                  className={`dota-nw-live-dot is-${activeLeadSide}${!isAtLiveEdge ? ' is-scrubbed' : ''}`}
                  style={{ left: `${(activeX / W) * 100}%`, top: `${activeYPct}%` }}
                  aria-hidden="true"
                />

                {/* WHITE Net Worth & Minute chip anchored cleanly to active point */}
                <div
                  className={`dota-nw-attached-pill${pillOnLeft ? ' is-left' : ''}${
                    isPanning ? ' is-panning' : ''
                  }`}
                  style={{
                    left: `${((pillOnLeft ? activeX - 9 : activeX + 9) / W) * 100}%`,
                    top: `${Math.min(68, Math.max(26, activeYPct))}%`,
                  }}
                >
                  <span className="dota-nw-attached-pill__val">
                    +{fmtGold(activeGold)}
                  </span>
                  <span className="dota-nw-attached-pill__team">
                    {TEAMS[activeLeadSide].shortName}
                  </span>
                  <span className="dota-nw-attached-pill__min">
                    {Math.round(activeMin)}&apos;
                  </span>
                </div>

                {/* Adaptive bottom time legend right above the bottom Heroes ear */}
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

              {/* BOTTOM FROSTED EAR-SHAPED HEROES BAR (5v5 with staggered Net Worth / K-D rotation!) */}
              <div
                className="dota-heroes-ear"
                style={{ left: `${bx0}px`, width: `${bx1 - bx0}px`, height: `${botH}px` }}
                onClick={onTogglePlayers}
                role="button"
                tabIndex={0}
                title="Тап — развернуть полные предметы и уровни героев 5v5"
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

                  {/* Center Rotating Mode Switcher (NW <-> K/D) */}
                  <button
                    type="button"
                    className="dhe-mode-pill"
                    onClick={toggleHeroMetricManual}
                    title="Переключить Нетворс / КД"
                  >
                    <span className={`dhe-mode-lbl${heroMetric === 'nw' ? ' is-on' : ''}`}>
                      NW
                    </span>
                    <span className={`dhe-mode-lbl${heroMetric === 'kd' ? ' is-on' : ''}`}>
                      K/D
                    </span>
                  </button>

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

        {/* LAYER 2: EXPANDED LIVE 5v5 HERO ROSTER WITH ITEMS */}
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

      {/* Collapse button below card ONLY when full 5v5 items roster is expanded (no duplicate hero bar!) */}
      {expandedPlayers && !isCollapsed && (
        <div className="m-bottom-dock is-expanded">
          <button
            type="button"
            className="m-players-switch is-expanded"
            onClick={onTogglePlayers}
            aria-label="Свернуть составы 5v5"
            title="Свернуть к графику"
          >
            <img src={asset('assets/icon-chevron-up.svg')} alt="" className="m-switch-svg" />
          </button>
        </div>
      )}
    </div>
  );
};
