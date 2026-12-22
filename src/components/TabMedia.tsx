import React, { useRef, useState } from 'react';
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
const MAX_ZOOM = 2.6;

export const TabMedia: React.FC<TabMediaProps> = ({
  state,
  subTab,
  onChangeSubTab,
  onBack,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [moving, setMoving] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });

  const clampPan = (x: number, y: number, z: number) => {
    const maxOffset = Math.max(0, (z - 1) * 110);
    return {
      x: Math.min(maxOffset, Math.max(-maxOffset, x)),
      y: Math.min(maxOffset, Math.max(-maxOffset, y)),
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + (e.deltaY < 0 ? 0.2 : -0.2)));
    setZoom(next);
    setPan((p) => clampPan(p.x, p.y, next));
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    e.stopPropagation();
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: pan.x,
      baseY: pan.y,
    };
    setMoving(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan(clampPan(dragRef.current.baseX + dx, dragRef.current.baseY + dy, zoom));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setMoving(false);
  };

  const handleDoubleClick = () => {
    const next = zoom > 1.2 ? 1 : 1.85;
    setZoom(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  };

  const latestFeed = state.feed[state.feed.length - 1];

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

      {/* MODE 2: INTERACTIVE 2D DOTA 2 MINIMAP (BetBoom real minimap + structures + moving heroes) */}
      {subTab === '2d' && (
        <>
          <div className="radar-layout-spacer" aria-hidden="true" />
          <div className="radar-stage-body">
            <div
              ref={boxRef}
              className={`radar-vector-box${moving ? ' is-moving' : ''}`}
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={handleDoubleClick}
              title="Двойной тап / колёсико — зум карты"
            >
              <div
                className={`radar-pan-canvas${moving ? ' is-moving' : ''}`}
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                }}
              >
                <div className="dota-map-square">
                  <img
                    src={asset(DOTA_MINIMAP)}
                    alt="Dota 2 Minimap"
                    className="dota-map-img"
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

                  {/* Roshan Pit indicator */}
                  <span
                    className={`dota-rosh-pin${state.roshanStatus === 'alive' ? ' is-alive' : ''}`}
                    style={{ left: '25%', top: '24%' }}
                    title={state.roshanStatus === 'alive' ? 'Рошан жив' : 'Рошан респавнится'}
                  >
                    <img src={asset('assets/dota/icons/roshan.svg')} alt="Roshan" />
                  </span>

                  {/* 10 Live Moving Hero Portraits */}
                  {[...state.players.radiant, ...state.players.dire].map((p) => {
                    const dead = p.respawnSec > 0 || p.hp <= 0;
                    return (
                      <span
                        key={p.id}
                        className={`dota-hero-pin dota-hero-pin--${p.side}${dead ? ' is-dead' : ''}`}
                        style={{ left: `${p.pos.x}%`, top: `${p.pos.y}%` }}
                        title={`${p.name} (${p.hero.name})`}
                      >
                        <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Inherited live event/killfeed pill */}
              <div className="radar-kf-overlay">
                <EventFeedChip entry={latestFeed} />
              </div>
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
