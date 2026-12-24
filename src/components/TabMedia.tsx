import React, { useEffect, useRef, useState } from 'react';
import { DOTA_MINIMAP, DOTA_STREAM } from '../data/dotaData';
import type { DotaMatchState, MediaSubTab } from '../types/dota';
import { asset } from '../utils/asset';
import { EventFeedChip } from './EventFeedChip';
import { SubviewHeader } from './SubviewHeader';

interface TabMediaProps {
  state: DotaMatchState;
  subTab: MediaSubTab;
  onChangeSubTab: (tab: MediaSubTab) => void;
  onBack: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.4;
const MAP_CSS_W = 224;
const MAP_CSS_H = (224 * 296) / 336; // 197.3333px
const HERO_PIN_HALF = 9; // 18px / 2

/**
 * Static 72x72 PNG pin lookup for 18px minimap dots so zero animated 184x184 GIFs
 * decode inside the composited pan/zoom GPU layer.
 */
const toHeroPinSrc = (avatarPath: string): string =>
  avatarPath
    .replace('assets/dota/heroes/', 'assets/dota/heroes/pins/')
    .replace(/\.gif$/i, '.png');

/**
 * Pre-rasterize minimap.svg once at 3.5x (1176x1036, transparent background) into an
 * in-memory PNG Blob URL so pinch-zoom (1x -> 3.4x) scales a single GPU bitmap quad
 * without ever re-tessellating SVG vector paths mid-gesture.
 */
let cachedMinimapBitmapUrl: string | null = null;
let minimapBitmapPromise: Promise<string> | null = null;

function warmMinimapBitmap(): Promise<string> {
  if (cachedMinimapBitmapUrl) return Promise.resolve(cachedMinimapBitmapUrl);
  if (minimapBitmapPromise) return minimapBitmapPromise;

  const svgUrl = asset(DOTA_MINIMAP);
  if (typeof document === 'undefined') return Promise.resolve(svgUrl);

  minimapBitmapPromise = new Promise<string>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const w = 1176; // 336 * 3.5
        const h = 1036; // 296 * 3.5
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cachedMinimapBitmapUrl = svgUrl;
          resolve(svgUrl);
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              cachedMinimapBitmapUrl = URL.createObjectURL(blob);
              resolve(cachedMinimapBitmapUrl);
            } else {
              cachedMinimapBitmapUrl = svgUrl;
              resolve(svgUrl);
            }
          },
          'image/png',
        );
      } catch {
        cachedMinimapBitmapUrl = svgUrl;
        resolve(svgUrl);
      }
    };
    img.onerror = () => {
      cachedMinimapBitmapUrl = svgUrl;
      resolve(svgUrl);
    };
    img.src = svgUrl;
  });

  return minimapBitmapPromise;
}

// Kick off rasterization immediately on module load
void warmMinimapBitmap();

export const TabMedia: React.FC<TabMediaProps> = ({
  state,
  subTab,
  onChangeSubTab,
  onBack,
}) => {
  const radarBoxRef = useRef<HTMLDivElement>(null);
  const panCanvasRef = useRef<HTMLDivElement>(null);

  const [mapSrc, setMapSrc] = useState<string>(() => cachedMinimapBitmapUrl ?? asset(DOTA_MINIMAP));
  const [showReset, setShowReset] = useState(false);

  // Live transform state kept in refs for 0-rerender 120fps DOM updates
  const viewRef = useRef({ x: 0, y: 0, z: 1 });
  const boxSizeRef = useRef({ w: 340, h: 200 });
  const isMovingRef = useRef(false);
  const showResetRef = useRef(false);
  const frozenCoordsRef = useRef<Record<string, { x: number; y: number }>>({});

  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startDist: number;
    startZoom: number;
    lastTapAt: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    startDist: 0,
    startZoom: 1,
    lastTapAt: 0,
  });

  useEffect(() => {
    let alive = true;
    if (!cachedMinimapBitmapUrl) {
      warmMinimapBitmap().then((url) => {
        if (alive) setMapSrc(url);
      });
    }
    return () => {
      alive = false;
    };
  }, []);

  const cacheBoxSize = () => {
    const box = radarBoxRef.current;
    if (box) {
      boxSizeRef.current.w = box.clientWidth || 340;
      boxSizeRef.current.h = box.clientHeight || 200;
    }
  };

  const clampPan = (x: number, y: number, z: number) => {
    const { w, h } = boxSizeRef.current;
    const factor = Math.max(0.55, z - 0.45);
    const maxX = (w * factor) / 2;
    const maxY = (h * factor) / 2;
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const setMovingDom = (moving: boolean) => {
    isMovingRef.current = moving;
    radarBoxRef.current?.classList.toggle('is-moving', moving);
    panCanvasRef.current?.classList.toggle('is-moving', moving);
  };

  const commitViewDom = (x: number, y: number, z: number) => {
    viewRef.current.x = x;
    viewRef.current.y = y;
    viewRef.current.z = z;
    if (panCanvasRef.current) {
      panCanvasRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${z.toFixed(4)})`;
    }
    const nextReset = z > 1.04 || Math.abs(x) > 8 || Math.abs(y) > 8;
    if (nextReset !== showResetRef.current) {
      showResetRef.current = nextReset;
      setShowReset(nextReset);
    }
  };

  const resetRadarView = () => {
    gestureRef.current.mode = 'none';
    setMovingDom(false);
    commitViewDom(0, 0, 1);
  };

  // Native non-passive wheel zoom listener so preventDefault works cleanly without console warnings
  useEffect(() => {
    if (subTab !== '2d') return;
    const el = radarBoxRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      cacheBoxSize();
      const cur = viewRef.current;
      const factor = e.deltaY < 0 ? 1.16 : 0.86;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, +(cur.z * factor).toFixed(3)));
      setMovingDom(false);
      if (nextZoom <= 1.01) {
        commitViewDom(0, 0, 1);
      } else {
        const clamped = clampPan(cur.x, cur.y, nextZoom);
        commitViewDom(clamped.x, clamped.y, nextZoom);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [subTab]);

  const handleRadarTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    cacheBoxSize();
    const g = gestureRef.current;
    const cur = viewRef.current;

    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      g.mode = 'pinch';
      g.startDist = Math.hypot(dx, dy) || 1;
      g.startZoom = cur.z;
      g.startX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      g.startY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      g.startPanX = cur.x;
      g.startPanY = cur.y;
      setMovingDom(true);
    } else if (e.touches.length === 1) {
      const now = performance.now();
      if (now - g.lastTapAt < 280) {
        g.lastTapAt = 0;
        g.mode = 'none';
        setMovingDom(false);
        if (cur.z > 1.15) {
          commitViewDom(0, 0, 1);
        } else {
          commitViewDom(cur.x, cur.y, 2);
        }
        return;
      }
      g.lastTapAt = now;
      g.mode = 'pan';
      g.startX = e.touches[0].clientX;
      g.startY = e.touches[0].clientY;
      g.startPanX = cur.x;
      g.startPanY = cur.y;
      setMovingDom(true);
    }
  };

  const handleRadarTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const g = gestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, g.startZoom * (dist / g.startDist)));
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const clamped = clampPan(
        g.startPanX + (midX - g.startX),
        g.startPanY + (midY - g.startY),
        nextZoom,
      );
      commitViewDom(clamped.x, clamped.y, nextZoom);
    } else if (g.mode === 'pan' && e.touches.length === 1) {
      const nx = g.startPanX + (e.touches[0].clientX - g.startX);
      const ny = g.startPanY + (e.touches[0].clientY - g.startY);
      const clamped = clampPan(nx, ny, viewRef.current.z);
      commitViewDom(clamped.x, clamped.y, viewRef.current.z);
    }
  };

  const handleRadarTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const g = gestureRef.current;
    if (e.touches.length === 1) {
      g.mode = 'pan';
      g.startX = e.touches[0].clientX;
      g.startY = e.touches[0].clientY;
      g.startPanX = viewRef.current.x;
      g.startPanY = viewRef.current.y;
    } else {
      g.mode = 'none';
      setMovingDom(false);
    }
  };

  const handleRadarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    cacheBoxSize();
    const g = gestureRef.current;
    g.mode = 'pan';
    g.startX = e.clientX;
    g.startY = e.clientY;
    g.startPanX = viewRef.current.x;
    g.startPanY = viewRef.current.y;
    setMovingDom(true);
  };

  const handleRadarMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode !== 'pan') return;
    e.stopPropagation();
    const nx = g.startPanX + (e.clientX - g.startX);
    const ny = g.startPanY + (e.clientY - g.startY);
    const clamped = clampPan(nx, ny, viewRef.current.z);
    commitViewDom(clamped.x, clamped.y, viewRef.current.z);
  };

  const handleRadarMouseEnd = () => {
    if (gestureRef.current.mode !== 'none') {
      gestureRef.current.mode = 'none';
      setMovingDom(false);
    }
  };

  const handleRadarDoubleClick = () => {
    setMovingDom(false);
    if (viewRef.current.z > 1.15) {
      resetRadarView();
    } else {
      commitViewDom(viewRef.current.x, viewRef.current.y, 2);
    }
  };

  const latestFeed = state.feed[state.feed.length - 1];
  const liveView = viewRef.current;
  const allPlayers = [...state.players.radiant, ...state.players.dire];

  // Freeze pin coordinates while finger is actively dragging so the GPU layer never invalidates mid-gesture
  if (!isMovingRef.current) {
    for (const p of allPlayers) {
      frozenCoordsRef.current[p.id] = { x: p.pos.x, y: p.pos.y };
    }
  }

  return (
    <div className="stage-slot stage-media stage-frameless">
      <SubviewHeader state={state} backSide="left" onBack={onBack} />

      {/* MODE 1: CLEAN LIVE STREAM (first tab, zero overlay controls) */}
      {subTab === 'stream' && (
        <div className="stream-stage-body">
          <img
            src={asset(DOTA_STREAM)}
            alt="Dota 2 Live Stream"
            className="stream-video"
            draggable={false}
          />
        </div>
      )}

      {/* MODE 2: FRAMELESS BACKGROUND-FREE 2D DOTA 2 MAP (120fps GPU zoom & free pan) */}
      {subTab === '2d' && (
        <>
          <div className="radar-layout-spacer" aria-hidden="true" />
          <div className="radar-stage-body">
            <div
              ref={radarBoxRef}
              className={`radar-vector-box${isMovingRef.current ? ' is-moving' : ''}`}
              onTouchStart={handleRadarTouchStart}
              onTouchMove={handleRadarTouchMove}
              onTouchEnd={handleRadarTouchEnd}
              onTouchCancel={handleRadarTouchEnd}
              onMouseDown={handleRadarMouseDown}
              onMouseMove={handleRadarMouseMove}
              onMouseUp={handleRadarMouseEnd}
              onMouseLeave={handleRadarMouseEnd}
              onDoubleClick={handleRadarDoubleClick}
              title="Щипок / двойной тап / перетаскивание — зум и перемещение карты"
            >
              <div
                ref={panCanvasRef}
                className={`radar-pan-canvas${isMovingRef.current ? ' is-moving' : ''}`}
                style={{
                  transform: `translate3d(${liveView.x.toFixed(2)}px, ${liveView.y.toFixed(2)}px, 0) scale(${liveView.z.toFixed(4)})`,
                }}
              >
                <div className="dota-map-frameless">
                  <img
                    src={mapSrc}
                    alt="Dota 2 Minimap"
                    className="dota-map-img"
                    decoding="async"
                    draggable={false}
                  />

                  {/* Radiant & Dire Towers / Barracks / Ancients */}
                  {state.structures.map((st) => (
                    <span
                      key={st.id}
                      className={`dota-struct dota-struct--${st.side} dota-struct--${st.kind}${
                        st.alive ? '' : ' is-down'
                      }`}
                      style={{ left: `${st.x}%`, top: `${st.y}%` }}
                    />
                  ))}

                  {/* Roshan Pit indicator (centered inside river pit) */}
                  <span
                    className={`dota-rosh-pin${state.roshanStatus === 'alive' ? ' is-alive' : ''}`}
                    style={{ left: '33.3%', top: '36.5%' }}
                    title={state.roshanStatus === 'alive' ? 'Рошан жив' : 'Рошан респавнится'}
                  >
                    <img src={asset('assets/dota/icons/roshan.svg')} alt="Roshan" />
                  </span>

                  {/* 10 Live Moving Hero Portraits (static PNG pins + pure GPU translate3d) */}
                  {allPlayers.map((p) => {
                    const dead = p.respawnSec > 0 || p.hp <= 0;
                    const coords = frozenCoordsRef.current[p.id] ?? p.pos;
                    const tx = (coords.x / 100) * MAP_CSS_W - HERO_PIN_HALF;
                    const ty = (coords.y / 100) * MAP_CSS_H - HERO_PIN_HALF;
                    const pinSrc = asset(toHeroPinSrc(p.hero.avatar));
                    return (
                      <span
                        key={p.id}
                        className={`dota-hero-pin dota-hero-pin--${p.side}${dead ? ' is-dead' : ''}`}
                        style={{
                          transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`,
                        }}
                        title={`${p.name} (${p.hero.name})`}
                      >
                        <img
                          src={pinSrc}
                          alt={p.hero.shortName}
                          decoding="async"
                          draggable={false}
                          onError={(e) => {
                            const fallback = asset(p.hero.avatar);
                            if (e.currentTarget.src !== fallback) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                        />
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            {showReset && (
              <button
                type="button"
                className="radar-reset-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  resetRadarView();
                }}
                aria-label="Сбросить масштаб карты"
              >
                <span className="m-chip-lbl">Сброс</span>
              </button>
            )}

            {/* Inherited live event/killfeed pill */}
            <div className="radar-kf-overlay">
              <EventFeedChip entry={latestFeed} />
            </div>
          </div>
        </>
      )}

      {/* Bottom Switcher Bar (Эфир / 2D-карта) */}
      <div className="stats-bottom-bar">
        <div className="stats-seg" role="tablist">
          {([
            ['stream', 'Эфир'],
            ['2d', '2D-карта'],
          ] as [MediaSubTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={subTab === key}
              className={`stats-seg__btn${subTab === key ? ' is-active' : ''}`}
              onClick={() => onChangeSubTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
