import React, { useState } from 'react';
import { TEAMS } from '../data/dotaData';
import type { DotaMatchState } from '../types/dota';
import { asset } from '../utils/asset';

interface MarketsListProps {
  state: DotaMatchState;
}

type FilterKey = 'top' | 'main' | 'map1' | 'map2' | 'map3';

const FILTERS: { id: FilterKey; label: string; icon?: boolean }[] = [
  { id: 'top', label: 'Топ', icon: true },
  { id: 'main', label: 'Основные' },
  { id: 'map1', label: 'Карта 1' },
  { id: 'map2', label: 'Карта 2' },
  { id: 'map3', label: 'Карта 3' },
];

export const MarketsList: React.FC<MarketsListProps> = ({ state }) => {
  const [filter, setFilter] = useState<FilterKey>('top');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Dynamic odds reacting gently to gold lead & kills
  const lead = state.goldDiff / 1000 + (state.kills.radiant - state.kills.dire) * 0.25;
  const rProb = Math.min(0.84, Math.max(0.18, 0.52 + lead * 0.025));
  const rOdd = +(1 / rProb).toFixed(2);
  const dOdd = +(1 / (1 - rProb)).toFixed(2);

  const togglePick = (id: string) => {
    setSelected((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCard = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const mapTotalLine = Math.max(38.5, Math.floor((state.kills.radiant + state.kills.dire) * 1.45) + 0.5);

  return (
    <div className="markets-sheet">
      <div className="markets-tabs-row">
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              className={`markets-tab${active ? ' is-active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.icon && (
                <img
                  src={asset(active ? 'assets/app/fire-dark.svg' : 'assets/app/fire-white.svg')}
                  alt=""
                  className="markets-tab__ico"
                />
              )}
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      <div className="markets-cards">
        {/* Card 1: Map Winner */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('winner')}>
            <div className="market-card__title-wrap">
              <img src={asset('assets/app/fire-white.svg')} alt="" className="market-card__fire" />
              <div className="market-card__titles">
                <span className="market-card__title">Победитель · Карта {state.mapNumber}</span>
                <span className="market-card__sub">Основное время</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.winner ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.winner && (
            <div className="market-card__body market-card__body--rows">
              <button
                type="button"
                className={`odd-row${selected.w1 ? ' is-selected' : ''}`}
                onClick={() => togglePick('w1')}
              >
                <span className="odd-row__name">{TEAMS.radiant.name}</span>
                <span className="odd-row__val is-up">
                  {rOdd.toFixed(2)}
                  <img src={asset('assets/app/odds-up.svg')} alt="" className="odd-trend" />
                </span>
              </button>
              <button
                type="button"
                className={`odd-row${selected.w2 ? ' is-selected' : ''}`}
                onClick={() => togglePick('w2')}
              >
                <span className="odd-row__name">{TEAMS.dire.name}</span>
                <span className="odd-row__val is-down">
                  {dOdd.toFixed(2)}
                  <img src={asset('assets/app/odds-down.svg')} alt="" className="odd-trend" />
                </span>
              </button>
            </div>
          )}
        </section>

        {/* Card 2: Next Roshan */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('roshan')}>
            <div className="market-card__title-wrap">
              <img src={asset('assets/app/fire-white.svg')} alt="" className="market-card__fire" />
              <div className="market-card__titles">
                <span className="market-card__title">Следующий Рошан</span>
                <span className="market-card__sub">Карта {state.mapNumber}</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.roshan ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.roshan && (
            <div className="market-card__body market-card__body--grid2">
              <button
                type="button"
                className={`odd-pill${selected.r1 ? ' is-selected' : ''}`}
                onClick={() => togglePick('r1')}
              >
                <span className="odd-pill__lbl">{TEAMS.radiant.shortName}</span>
                <span className="odd-pill__val is-up">{(rOdd * 1.04).toFixed(2)}</span>
              </button>
              <button
                type="button"
                className={`odd-pill${selected.r2 ? ' is-selected' : ''}`}
                onClick={() => togglePick('r2')}
              >
                <span className="odd-pill__lbl">{TEAMS.dire.shortName}</span>
                <span className="odd-pill__val is-down">{(dOdd * 0.96).toFixed(2)}</span>
              </button>
            </div>
          )}
        </section>

        {/* Card 3: Total Kills */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('kills')}>
            <div className="market-card__title-wrap">
              <div className="market-card__titles">
                <span className="market-card__title">Тотал убийств</span>
                <span className="market-card__sub">Карта {state.mapNumber}</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.kills ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.kills && (
            <div className="market-card__body market-card__body--totals">
              {[0, 3, 6].map((offset) => {
                const line = (mapTotalLine + offset).toFixed(1);
                return (
                  <div key={line} className="total-line-row">
                    <button
                      type="button"
                      className={`odd-pill${selected[`ku-${line}`] ? ' is-selected' : ''}`}
                      onClick={() => togglePick(`ku-${line}`)}
                    >
                      <span className="odd-pill__lbl">Меньше</span>
                      <span className="odd-pill__val">{(1.92 - offset * 0.06).toFixed(2)}</span>
                    </button>
                    <span className="total-line-mid">{line}</span>
                    <button
                      type="button"
                      className={`odd-pill${selected[`ko-${line}`] ? ' is-selected' : ''}`}
                      onClick={() => togglePick(`ko-${line}`)}
                    >
                      <span className="odd-pill__lbl">Больше</span>
                      <span className="odd-pill__val">{(1.82 + offset * 0.08).toFixed(2)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Card 4: Kills Handicap */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('handicap')}>
            <div className="market-card__title-wrap">
              <div className="market-card__titles">
                <span className="market-card__title">Фора по убийствам</span>
                <span className="market-card__sub">Карта {state.mapNumber}</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.handicap ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.handicap && (
            <div className="market-card__body market-card__body--grid2">
              <button
                type="button"
                className={`odd-pill${selected.h1 ? ' is-selected' : ''}`}
                onClick={() => togglePick('h1')}
              >
                <span className="odd-pill__lbl">Ф1 (-12.5)</span>
                <span className="odd-pill__val">1.88</span>
              </button>
              <button
                type="button"
                className={`odd-pill${selected.h2 ? ' is-selected' : ''}`}
                onClick={() => togglePick('h2')}
              >
                <span className="odd-pill__lbl">Ф2 (+12.5)</span>
                <span className="odd-pill__val">1.86</span>
              </button>
            </div>
          )}
        </section>

        {/* Card 5: Map Duration */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('duration')}>
            <div className="market-card__title-wrap">
              <div className="market-card__titles">
                <span className="market-card__title">Продолжительность карты</span>
                <span className="market-card__sub">В минутах</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.duration ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.duration && (
            <div className="market-card__body market-card__body--totals">
              <div className="total-line-row">
                <button
                  type="button"
                  className={`odd-pill${selected.du1 ? ' is-selected' : ''}`}
                  onClick={() => togglePick('du1')}
                >
                  <span className="odd-pill__lbl">Меньше</span>
                  <span className="odd-pill__val">1.95</span>
                </button>
                <span className="total-line-mid">38.5</span>
                <button
                  type="button"
                  className={`odd-pill${selected.do1 ? ' is-selected' : ''}`}
                  onClick={() => togglePick('do1')}
                >
                  <span className="odd-pill__lbl">Больше</span>
                  <span className="odd-pill__val">1.78</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Card 6: Total Towers */}
        <section className="market-card">
          <button type="button" className="market-card__head" onClick={() => toggleCard('towers')}>
            <div className="market-card__title-wrap">
              <div className="market-card__titles">
                <span className="market-card__title">Тотал снесённых башен</span>
                <span className="market-card__sub">Карта {state.mapNumber}</span>
              </div>
            </div>
            <img
              src={asset('assets/app/expand-less.svg')}
              alt=""
              className={`market-card__chev${collapsed.towers ? ' is-collapsed' : ''}`}
            />
          </button>

          {!collapsed.towers && (
            <div className="market-card__body market-card__body--totals">
              <div className="total-line-row">
                <button
                  type="button"
                  className={`odd-pill${selected.tu1 ? ' is-selected' : ''}`}
                  onClick={() => togglePick('tu1')}
                >
                  <span className="odd-pill__lbl">Меньше</span>
                  <span className="odd-pill__val">2.05</span>
                </button>
                <span className="total-line-mid">12.5</span>
                <button
                  type="button"
                  className={`odd-pill${selected.to1 ? ' is-selected' : ''}`}
                  onClick={() => togglePick('to1')}
                >
                  <span className="odd-pill__lbl">Больше</span>
                  <span className="odd-pill__val">1.72</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
