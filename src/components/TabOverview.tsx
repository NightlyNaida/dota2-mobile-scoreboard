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

const LANES: { key: 'top' | 'mid' | 'bot'; label: string }[] = [
  { key: 'top', label: 'TOP' },
  { key: 'mid', label: 'MID' },
  { key: 'bot', label: 'BOT' },
];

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

  const radiantNW = state.players.radiant.reduce((sum, p) => sum + p.netWorth, 0);
  const direNW = state.players.dire.reduce((sum, p) => sum + p.netWorth, 0);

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

  // Full-bleed background Net Worth graph:
  // History spans from full left edge (x=0, running under left ear) to exact horizontal CENTER (x=50% = 188)
  const pts = state.chart;
  const rawPeak = Math.max(5000, Math.abs(state.goldDiff), ...pts.map((p) => Math.abs(p.goldDiff)));
  const scaleK = Math.ceil((rawPeak * 1.2) / 5000) * 5; // clean 5K steps: 10K, 15K, 20K...
  const maxAbs = scaleK * 1000;

  const GW = 376;
  const GH = 114;
  const X_START = 0; // true full-bleed background under the left ear
  const X_NOW = GW / 2; // 188 = exact horizontal center!
  const Y_PAD = 14;
  const Y_MID = GH / 2; // 57

  const gCoords = pts.map((p, i) => {
    const t = i / Math.max(1, pts.length - 1);
    const x = X_START + t * (X_NOW - X_START);
    const clamped = Math.max(-maxAbs, Math.min(maxAbs, p.goldDiff));
    const y = Y_MID - (clamped / maxAbs) * (Y_MID - Y_PAD);
    return { x, y, val: p.goldDiff, minute: p.minute };
  });

  // Always sync final active point to live state.goldDiff at exact center X_NOW
  if (gCoords.length > 0) {
    const clampedLive = Math.max(-maxAbs, Math.min(maxAbs, state.goldDiff));
    gCoords[gCoords.length - 1] = {
      ...gCoords[gCoords.length - 1],
      x: X_NOW,
      y: Y_MID - (clampedLive / maxAbs) * (Y_MID - Y_PAD),
      val: state.goldDiff,
    };
  }

  const buildSmoothPath = () => {
    if (gCoords.length < 2) return '';
    let d = `M ${gCoords[0].x.toFixed(1)} ${gCoords[0].y.toFixed(1)}`;
    for (let i = 1; i < gCoords.length; i++) {
      const prev = gCoords[i - 1];
      const curr = gCoords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  };
  const lineD = buildSmoothPath();
  const areaD =
    gCoords.length >= 2
      ? `${lineD} L ${X_NOW.toFixed(1)} ${Y_MID} L ${gCoords[0].x.toFixed(1)} ${Y_MID} Z`
      : '';
  const activePt = gCoords[gCoords.length - 1] ?? { x: X_NOW, y: Y_MID, val: state.goldDiff };
  const activeYPct = (activePt.y / GH) * 100;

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
            /* FULL-BLEED BACKGROUND NET WORTH GRAPH + TOP TEAMS/BUDGETS + BOTTOM LANE OBJECTIVES */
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
                      <b className={`dmh-budget${leadSide === 'radiant' ? ' is-leading' : ''}`}>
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
                      <b className={`dmh-budget${leadSide === 'dire' ? ' is-leading' : ''}`}>
                        {fmtGold(direNW)}
                      </b>
                    </div>
                  </div>
                  <div className="dmh-logo">
                    <img src={asset(TEAMS.dire.logo)} alt={TEAMS.dire.name} />
                  </div>
                </div>
              </div>

              {/* #1 PRIORITY: FULL-BLEED FRAMELESS NET WORTH GRAPH (background layer, ears float on top!) */}
              <div
                className="dota-nw-bg-stage"
                onClick={() => onOpenStats('chart')}
                role="button"
                tabIndex={0}
                title="Открыть подробный график золота и опыта"
              >
                {/* Left vertical Net Worth gap scale legend */}
                <div className="dota-nw-legend" aria-hidden="true">
                  <span>+{scaleK}K</span>
                  <span className="is-zero">0</span>
                  <span>+{scaleK}K</span>
                </div>

                {/* Full-bleed SVG curve ending at exact center x=50% */}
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

                  {/* Scale guide lines */}
                  <line x1="0" y1={Y_PAD} x2={GW} y2={Y_PAD} className="ov-nw-grid" />
                  <line x1="0" y1={GH - Y_PAD} x2={GW} y2={GH - Y_PAD} className="ov-nw-grid" />
                  <line x1="0" y1={Y_MID} x2={GW} y2={Y_MID} className="ov-nw-zero" />

                  {/* Vertical NOW axis at exact horizontal center */}
                  <line x1={X_NOW} y1={8} x2={X_NOW} y2={GH - 8} className="ov-nw-now-line" />

                  {/* Area fills */}
                  <path d={areaD} fill="url(#ov-grad-top)" clipPath="url(#ov-clip-top)" />
                  <path d={areaD} fill="url(#ov-grad-bot)" clipPath="url(#ov-clip-bot)" />

                  {/* Live curve */}
                  <path
                    d={lineD}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    clipPath="url(#ov-clip-top)"
                  />
                  <path
                    d={lineD}
                    fill="none"
                    stroke="#FFBE3B"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                    clipPath="url(#ov-clip-bot)"
                  />
                </svg>

                {/* Crisp HTML pulsing live dot at exact horizontal center x=50% */}
                <span
                  className={`dota-nw-live-dot is-${leadSide}`}
                  style={{ top: `${activeYPct}%` }}
                  aria-hidden="true"
                />

                {/* Gold Lead pill STICKING directly to the active center point! */}
                <div
                  className={`dota-nw-attached-pill is-${leadSide}`}
                  style={{ top: `${Math.min(82, Math.max(18, activeYPct))}%` }}
                >
                  <span className="dota-nw-attached-pill__val">
                    +{fmtGold(state.goldDiff)}
                  </span>
                  <span className="dota-nw-attached-pill__team">
                    {TEAMS[leadSide].shortName}
                  </span>
                </div>

                {/* Live event killfeed tucked neatly at bottom of graph */}
                <div className="dota-nw-feed-float">
                  <EventFeedChip entry={latestFeed} />
                </div>
              </div>

              {/* #2 PRIORITY: LANE PUSH OBJECTIVES (TOP / MID / BOT T1-T2-Rax + Roshan Status) */}
              <div
                className="dota-lane-objectives"
                onClick={() => onOpenMedia('2d')}
                role="button"
                tabIndex={0}
                title="Открыть 2D-карту башен и объектов"
              >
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
            </>
          )}

          {/* Left & Right BetBoom SocialPullHandle Swipe Ears (floating ON TOP of background graph!) */}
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
