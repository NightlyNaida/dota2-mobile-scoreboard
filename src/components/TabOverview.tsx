import React from 'react';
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
  const leadSide: Side = state.goldDiff >= 0 ? 'radiant' : 'dire';
  const pipsCount = seriesFormat === 'bo5' ? 3 : 2;
  const visibleMaps = state.maps.filter((m) => m.state !== 'upcoming');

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

  const statusText = isPause
    ? 'Пауза'
    : `Карта ${state.mapNumber} · ${fmtGameTime(state.gameTimeSec)}`;

  return (
    <div
      className={`stage-slot stage-overview${expandedPlayers && !isCollapsed ? ' is-expanded' : ''}${
        isCollapsed ? ' is-collapsed' : ''
      }`}
    >
      {/* Morphing Glass Card: Live Macro <-> Draft <-> 5v5 Hero Roster <-> Scroll-Collapsed */}
      <div
        className={`m-card m-card--morph${expandedPlayers && !isCollapsed ? ' is-expanded' : ''}${
          isCollapsed ? ' is-collapsed' : ''
        }${isDraft && !expandedPlayers && !isCollapsed ? ' is-draft' : ''}`}
        style={{ ['--card-bg' as string]: cssAsset(DOTA_BG) }}
        onClick={isCollapsed ? onExpandFromCollapsed : undefined}
      >
        <div key={state.fxNonce} className={`m-fx ${fxClass}`} aria-hidden="true" />

        {/* LAYER 1: MACRO SCOREBOARD (or DRAFT PHASE) */}
        <div
          className={`m-view-layer m-view-layer--macro${
            expandedPlayers && !isCollapsed ? ' is-hidden' : ' is-shown'
          }${isCollapsed ? ' is-collapsed' : ''}`}
          aria-hidden={expandedPlayers && !isCollapsed}
        >
          {isDraft && !isCollapsed ? (
            /* DRAFT PHASE VIEW inside the main glass card */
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
                  const pickedCount = side === 'radiant' ? 3 : 3;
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
            /* LIVE MACRO SCOREBOARD */
            <>
              {/* Row 1: Roshan Status + Live Event Feed + Gold Lead */}
              <div className="m-ov-top">
                <button
                  type="button"
                  className={`dota-top-pill dota-top-pill--roshan${
                    state.roshanStatus === 'alive' ? ' is-alive' : ''
                  }`}
                  onClick={() => onOpenMedia('2d')}
                  title="Статус Рошана"
                >
                  <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                  <span className="m-chip-lbl">{roshanText}</span>
                </button>

                <div className="m-kf-slot" aria-live="polite">
                  <EventFeedChip entry={latestFeed} />
                </div>

                <button
                  type="button"
                  className={`dota-top-pill dota-top-pill--gold is-${leadSide}`}
                  onClick={() => onOpenStats('chart')}
                  title="Преимущество по золоту"
                >
                  <span className="m-chip-lbl">
                    {leadSide === 'radiant' ? '◀ ' : ''}
                    +{fmtGold(state.goldDiff)}
                    {leadSide === 'dire' ? ' ▶' : ''}
                  </span>
                </button>
              </div>

              {/* Row 2: Teams + Series Score + Live Timer */}
              <div className="m-ov-grid">
                <div className="m-team m-team--radiant">
                  <div className="m-team__logo-wrap">
                    {state.firstBlood === 'radiant' && (
                      <img
                        className="dota-fb-badge dota-fb-badge--l"
                        src={asset('assets/dota/icons/first-blood.svg')}
                        alt="First Blood"
                        title="Первая кровь"
                      />
                    )}
                    <div className="m-team__logo">
                      <img src={asset(TEAMS.radiant.logo)} alt={TEAMS.radiant.name} />
                    </div>
                  </div>
                  <span className="m-team__name">{TEAMS.radiant.name}</span>
                  <span className="m-team__rank">{TEAMS.radiant.rank}</span>
                </div>

                <div className="m-score-block">
                  <div className="m-score-row">
                    <div
                      className={`m-series-pips${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                    >
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={i < state.series.radiant ? 'is-won' : ''} />
                      ))}
                    </div>

                    <div className="m-score-boxes" onClick={onToggleSeriesFormat}>
                      <span className="m-score-box is-radiant">{state.series.radiant}</span>
                      <span className="m-score-colon">:</span>
                      <span className="m-score-box is-dire">{state.series.dire}</span>
                    </div>

                    <div
                      className={`m-series-pips${seriesFormat === 'bo5' ? ' is-bo5' : ''}`}
                      onClick={onToggleSeriesFormat}
                    >
                      {Array.from({ length: pipsCount }).map((_, i) => (
                        <i key={i} className={i < state.series.dire ? 'is-won' : ''} />
                      ))}
                    </div>
                  </div>

                  <div className={`m-status-chip${isPause ? ' is-pause' : ''}`}>
                    <img
                      src={asset(isPause ? 'assets/status-timeout.svg' : 'assets/status-timer.svg')}
                      alt=""
                    />
                    <span className="m-chip-lbl">{statusText}</span>
                  </div>
                </div>

                <div className="m-team m-team--dire">
                  <div className="m-team__logo-wrap">
                    <div className="m-team__logo">
                      <img src={asset(TEAMS.dire.logo)} alt={TEAMS.dire.name} />
                    </div>
                    {state.firstBlood === 'dire' && (
                      <img
                        className="dota-fb-badge dota-fb-badge--r"
                        src={asset('assets/dota/icons/first-blood.svg')}
                        alt="First Blood"
                        title="Первая кровь"
                      />
                    )}
                  </div>
                  <span className="m-team__name">{TEAMS.dire.name}</span>
                  <span className="m-team__rank">{TEAMS.dire.rank}</span>
                </div>
              </div>

              {/* Row 3: Map Score Chips + BO3/BO5 caption */}
              <div className="m-ov-maps">
                <div className="m-map-chips">
                  {visibleMaps.map((m) => {
                    const rVal = m.state === 'live' ? state.kills.radiant : m.radiantKills ?? 0;
                    const dVal = m.state === 'live' ? state.kills.dire : m.direKills ?? 0;
                    const rLead = rVal >= dVal;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`m-map-chip${m.state === 'live' ? ' is-live' : ''}`}
                        onClick={() => onOpenStats('chart')}
                      >
                        {m.state === 'live' && <i className="m-live-dot" />}
                        <span className="m-map-chip__name m-chip-lbl">{m.label}</span>
                        <span
                          className={`m-chip-lbl${!rLead && m.state === 'played' ? ' is-muted' : ''}`}
                        >
                          {rVal}
                        </span>
                        <i className="m-map-chip__sep" />
                        <span
                          className={`m-chip-lbl${rLead && m.state === 'played' ? ' is-muted' : ''}`}
                        >
                          {dVal}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="m-bo-caption" onClick={onToggleSeriesFormat}>
                  {seriesFormat.toUpperCase()} · Финал
                </span>
              </div>

              {/* Row 4: Dota 2 Objectives Bar (Roshans · Towers · Kills | Gold | Kills · Towers · Roshans) */}
              <div className="dota-objectives-bar">
                <div className="dota-obj-side dota-obj-side--radiant">
                  <span className="dota-obj-item" title="Рошаны Radiant">
                    <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                    <b>{state.roshans.radiant}</b>
                  </span>
                  <span className="dota-obj-item" title="Снесённые башни Radiant">
                    <img src={asset('assets/dota/icons/tower.svg')} alt="" />
                    <b>{state.towers.radiant}</b>
                  </span>
                  <span className="dota-obj-item is-kills" title="Убийства Radiant">
                    <img src={asset('assets/dota/icons/swords.svg')} alt="" />
                    <b>{state.kills.radiant}</b>
                  </span>
                </div>

                <div className="dota-obj-divider" />

                <div className="dota-obj-side dota-obj-side--dire">
                  <span className="dota-obj-item is-kills" title="Убийства Dire">
                    <b>{state.kills.dire}</b>
                    <img src={asset('assets/dota/icons/swords.svg')} alt="" />
                  </span>
                  <span className="dota-obj-item" title="Снесённые башни Dire">
                    <b>{state.towers.dire}</b>
                    <img src={asset('assets/dota/icons/tower.svg')} alt="" />
                  </span>
                  <span className="dota-obj-item" title="Рошаны Dire">
                    <b>{state.roshans.dire}</b>
                    <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Left & Right BetBoom SocialPullHandle Swipe Ears */}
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
