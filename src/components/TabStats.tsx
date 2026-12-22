import React, { useState } from 'react';
import { H2H_SUMMARY, RECENT_MATCHES, TEAMS } from '../data/dotaData';
import { fmtGold } from '../hooks/useDotaSimulation';
import type { DotaMatchState, Side, StatsSubTab } from '../types/dota';
import { asset } from '../utils/asset';
import { SubviewHeader } from './SubviewHeader';

interface TabStatsProps {
  state: DotaMatchState;
  subTab: StatsSubTab;
  onChangeSubTab: (tab: StatsSubTab) => void;
  onBack: () => void;
}

type MetricKey = 'gold' | 'xp';

export const TabStats: React.FC<TabStatsProps> = ({
  state,
  subTab,
  onChangeSubTab,
  onBack,
}) => {
  const [metric, setMetric] = useState<MetricKey>('gold');
  const [activePointIdx, setActivePointIdx] = useState<number | null>(null);

  const pts = state.chart;
  const values = pts.map((p) => (metric === 'gold' ? p.goldDiff : p.xpDiff));
  const maxAbs = Math.max(4000, ...values.map((v) => Math.abs(v))) * 1.15;

  const W = 336;
  const H = 122;
  const PAD_X = 8;
  const PAD_Y = 12;
  const MID_Y = H / 2;

  const coords = pts.map((p, i) => {
    const x = PAD_X + (i / Math.max(1, pts.length - 1)) * (W - PAD_X * 2);
    const val = metric === 'gold' ? p.goldDiff : p.xpDiff;
    const y = MID_Y - (val / maxAbs) * (MID_Y - PAD_Y);
    return { x, y, val, minute: p.minute, event: p.event };
  });

  // Smooth cubic bezier line path
  const buildSmoothPath = () => {
    if (coords.length < 2) return '';
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  };

  const lineD = buildSmoothPath();
  const areaD =
    coords.length >= 2
      ? `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${MID_Y} L ${coords[0].x.toFixed(1)} ${MID_Y} Z`
      : '';

  const latestVal = metric === 'gold' ? state.goldDiff : state.xpDiff;
  const inspected = activePointIdx !== null ? coords[activePointIdx] : null;
  const displayVal = inspected ? inspected.val : latestVal;
  const displayLead: Side = displayVal >= 0 ? 'radiant' : 'dire';

  const h2hTotal = H2H_SUMMARY.radiantWins + H2H_SUMMARY.direWins || 1;
  const h2hLeftPct = Math.round((H2H_SUMMARY.radiantWins / h2hTotal) * 100);

  return (
    <div className="stage-slot stage-stats stage-frameless">
      <SubviewHeader state={state} backSide="right" onBack={onBack} />

      {/* SUBTAB 1: GOLD / XP ADVANTAGE CHART */}
      {subTab === 'chart' && (
        <div className="stats-body-fill dota-chart-wrap">
          <div className="dota-chart-top">
            <div className="dota-metric-chips">
              <button
                type="button"
                className={`dota-metric-chip${metric === 'gold' ? ' is-active' : ''}`}
                onClick={() => setMetric('gold')}
              >
                <span className="m-chip-lbl">Золото</span>
              </button>
              <button
                type="button"
                className={`dota-metric-chip${metric === 'xp' ? ' is-active' : ''}`}
                onClick={() => setMetric('xp')}
              >
                <span className="m-chip-lbl">Опыт</span>
              </button>
            </div>

            <div className={`dota-chart-readout is-${displayLead}`}>
              <span>{inspected ? `${inspected.minute} мин · ` : ''}</span>
              <b>
                {TEAMS[displayLead].shortName} +{fmtGold(displayVal)}
              </b>
            </div>
          </div>

          <div className="dota-chart-card">
            <svg viewBox={`0 0 ${W} ${H}`} className="dota-chart-svg">
              <defs>
                <clipPath id="clip-radiant-above">
                  <rect x="0" y="0" width={W} height={MID_Y} />
                </clipPath>
                <clipPath id="clip-dire-below">
                  <rect x="0" y={MID_Y} width={W} height={H - MID_Y} />
                </clipPath>
                <linearGradient id="grad-rad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38D97A" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#38D97A" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="grad-dire" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="#FF4D5E" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#FF4D5E" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Subtle horizontal grid */}
              <line x1={PAD_X} y1={PAD_Y + 8} x2={W - PAD_X} y2={PAD_Y + 8} className="chart-grid" />
              <line x1={PAD_X} y1={H - PAD_Y - 8} x2={W - PAD_X} y2={H - PAD_Y - 8} className="chart-grid" />
              <line x1={PAD_X} y1={MID_Y} x2={W - PAD_X} y2={MID_Y} className="chart-zero" />

              {/* Dual-color area fills */}
              <path d={areaD} fill="url(#grad-rad)" clipPath="url(#clip-radiant-above)" />
              <path d={areaD} fill="url(#grad-dire)" clipPath="url(#clip-dire-below)" />

              {/* Dual-color strokes (Radiant Green / Dire Red) */}
              <path d={lineD} fill="none" stroke="#38D97A" strokeWidth="2.1" clipPath="url(#clip-radiant-above)" />
              <path d={lineD} fill="none" stroke="#FF4D5E" strokeWidth="2.1" clipPath="url(#clip-dire-below)" />

              {/* Event points */}
              {coords.map((pt, idx) =>
                pt.event ? (
                  <g
                    key={idx}
                    className="chart-event-pt"
                    onClick={() => setActivePointIdx((cur) => (cur === idx ? null : idx))}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={activePointIdx === idx ? 5.5 : 4}
                      fill={pt.event.side === 'radiant' ? '#38D97A' : '#FF4D5E'}
                      stroke="#141822"
                      strokeWidth="1.5"
                    />
                  </g>
                ) : null,
              )}

              {/* End dot */}
              {coords.length > 0 && (
                <circle
                  cx={coords[coords.length - 1].x}
                  cy={coords[coords.length - 1].y}
                  r="3.8"
                  fill={latestVal >= 0 ? '#38D97A' : '#FF4D5E'}
                  stroke="#141822"
                  strokeWidth="1.4"
                />
              )}
            </svg>

            <div className="dota-chart-axis">
              <span>0:00</span>
              <span>
                {inspected?.event
                  ? inspected.event.label
                  : `Пик: +${fmtGold(Math.max(...values.map((v) => Math.abs(v))))}`}
              </span>
              <span>{pts[pts.length - 1]?.minute ?? 29}:00</span>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: DRAFT PICKS & BANS */}
      {subTab === 'draft' && (
        <div className="stats-body-fill dota-draft-stats">
          {(['radiant', 'dire'] as Side[]).map((side) => (
            <div key={side} className={`dota-draft-stat-card dota-draft-stat-card--${side}`}>
              <div className="dota-ds-head">
                <div className="dota-ds-team">
                  <span className={`side-bar side-bar--${side}`} />
                  <img src={asset(TEAMS[side].logo)} alt="" />
                  <b>{TEAMS[side].name}</b>
                </div>
                <div className="dota-ds-bans">
                  {state.bans[side].slice(0, 5).map((b, bi) => (
                    <img key={bi} src={asset(b)} alt="" className="dota-ds-ban" />
                  ))}
                </div>
              </div>

              <div className="dota-ds-heroes">
                {state.players[side].map((p) => (
                  <div key={p.id} className="dota-ds-hero">
                    <div className="dota-ds-hero__img">
                      <img src={asset(p.hero.avatar)} alt={p.hero.shortName} />
                      <span className="dota-ds-hero__wr">{p.hero.winRate}%</span>
                    </div>
                    <span className="dota-ds-hero__nick">{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SUBTAB 3: H2H */}
      {subTab === 'h2h' && (
        <div className="stats-body-fill h2h-panel">
          <div className="h2h-ratio-card">
            <div className="h2h-ratio-side h2h-ratio-side--l">
              <b className="is-radiant">{H2H_SUMMARY.radiantWins}</b>
              <span>победы</span>
            </div>
            <div className="h2h-ratio-bar">
              <i className="is-radiant" style={{ width: `${h2hLeftPct}%` }} />
              <i className="is-dire" style={{ width: `${100 - h2hLeftPct}%` }} />
            </div>
            <div className="h2h-ratio-side h2h-ratio-side--r">
              <b className="is-dire">{H2H_SUMMARY.direWins}</b>
              <span>победы</span>
            </div>
          </div>

          <div className="h2h-recent-grid">
            {(['radiant', 'dire'] as Side[]).map((side) => (
              <div key={side} className="h2h-recent-col">
                {RECENT_MATCHES[side].map((m, idx) => (
                  <div key={idx} className="h2h-recent-row">
                    <span className="h2h-recent-opp">{m.opponent}</span>
                    <span className={`h2h-recent-score${m.win ? ' is-win' : ' is-loss'}`}>
                      {m.score}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom 3-tab Segment Control */}
      <div className="stats-bottom-bar">
        <div className="stats-seg" role="tablist">
          {([
            ['chart', 'График'],
            ['draft', 'Драфт'],
            ['h2h', 'H2H'],
          ] as [StatsSubTab, string][]).map(([key, label]) => (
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
