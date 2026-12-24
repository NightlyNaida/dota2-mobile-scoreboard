import React from 'react';
import { H2H_SUMMARY, PAST_SERIES_MAPS, RECENT_MATCHES, TEAMS } from '../data/dotaData';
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

export const TabStats: React.FC<TabStatsProps> = ({
  state,
  subTab,
  onChangeSubTab,
  onBack,
}) => {
  const h2hTotal = H2H_SUMMARY.radiantWins + H2H_SUMMARY.direWins || 1;
  const h2hLeftPct = Math.round((H2H_SUMMARY.radiantWins / h2hTotal) * 100);

  return (
    <div className="stage-slot stage-stats stage-frameless">
      <SubviewHeader state={state} backSide="right" onBack={onBack} />

      {/* SUBTAB 1: PAST MAPS BREAKDOWN (replaces redundant Gold/XP charts) */}
      {subTab === 'maps' && (
        <div className="stats-body-fill dota-past-maps">
          {PAST_SERIES_MAPS.map((pm) => {
            const radWon = pm.winner === 'radiant';
            const direWon = pm.winner === 'dire';
            return (
              <div key={pm.id} className="dota-pmap-card">
                <div className="dpm-top">
                  <div className={`dpm-heroes dpm-heroes--l${radWon ? ' is-winner' : ''}`}>
                    {pm.heroes.radiant.map((hSrc, hi) => (
                      <span key={hi} className="dpm-hero-ava">
                        <img src={asset(hSrc)} alt="" />
                      </span>
                    ))}
                  </div>

                  <div className="dpm-score-col">
                    <span className="dpm-meta">
                      {pm.mapNumber} карта · {pm.duration}
                    </span>
                    <div className="dpm-kills">
                      <b className={radWon ? 'is-win' : 'is-loss'}>{pm.kills.radiant}</b>
                      <i>:</i>
                      <b className={direWon ? 'is-win' : 'is-loss'}>{pm.kills.dire}</b>
                    </div>
                  </div>

                  <div className={`dpm-heroes dpm-heroes--r${direWon ? ' is-winner' : ''}`}>
                    {pm.heroes.dire.map((hSrc, hi) => (
                      <span key={hi} className="dpm-hero-ava">
                        <img src={asset(hSrc)} alt="" />
                      </span>
                    ))}
                  </div>
                </div>

                <div className="dpm-foot">
                  <div className={`dpm-macro dpm-macro--l${radWon ? ' is-win' : ''}`}>
                    <span className="dpm-nw">
                      {fmtGold(pm.netWorth.radiant)}
                      {radWon && <em>+{fmtGold(pm.goldLead)}</em>}
                    </span>
                    <span className="dpm-obj">
                      <img src={asset('assets/dota/icons/tower.svg')} alt="" />
                      <b className="dod-cap-txt">{pm.towers.radiant}</b>
                    </span>
                    <span className="dpm-obj">
                      <img src={asset('assets/dota/icons/barracks.svg')} alt="" />
                      <b className="dod-cap-txt">{pm.barracks.radiant}</b>
                    </span>
                    <span className="dpm-obj">
                      <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                      <b className="dod-cap-txt">{pm.roshans.radiant}</b>
                    </span>
                  </div>

                  <span className="dpm-win-chip">
                    <img src={asset(TEAMS[pm.winner].logo)} alt="" />
                    <span className="dod-cap-txt">{TEAMS[pm.winner].shortName}</span>
                  </span>

                  <div className={`dpm-macro dpm-macro--r${direWon ? ' is-win' : ''}`}>
                    <span className="dpm-obj">
                      <b className="dod-cap-txt">{pm.roshans.dire}</b>
                      <img src={asset('assets/dota/icons/roshan.svg')} alt="" />
                    </span>
                    <span className="dpm-obj">
                      <b className="dod-cap-txt">{pm.barracks.dire}</b>
                      <img src={asset('assets/dota/icons/barracks.svg')} alt="" />
                    </span>
                    <span className="dpm-obj">
                      <b className="dod-cap-txt">{pm.towers.dire}</b>
                      <img src={asset('assets/dota/icons/tower.svg')} alt="" />
                    </span>
                    <span className="dpm-nw">
                      {direWon && <em>+{fmtGold(pm.goldLead)}</em>}
                      {fmtGold(pm.netWorth.dire)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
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
            ['maps', 'Карты'],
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
