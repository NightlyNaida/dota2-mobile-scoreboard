import React from 'react';
import { TEAMS } from '../data/dotaData';
import { fmtGameTime, fmtGold } from '../hooks/useDotaSimulation';
import type { DotaMatchState } from '../types/dota';
import { asset } from '../utils/asset';

interface SubviewHeaderProps {
  state: DotaMatchState;
  backSide: 'left' | 'right';
  onBack: () => void;
}

export const SubviewHeader: React.FC<SubviewHeaderProps> = ({ state, backSide, onBack }) => {
  const isPause = state.phase === 'pause';
  const isDraft = state.phase === 'draft';
  const statusLabel = isPause
    ? 'Пауза'
    : isDraft
      ? `Пик 0:${String(state.draftTimerSec).padStart(2, '0')}`
      : fmtGameTime(state.gameTimeSec);

  const leadSide = state.goldDiff >= 0 ? 'radiant' : 'dire';
  const backArrow = (
    <button
      type="button"
      className={`subview-back-tile subview-back-tile--${backSide}`}
      onClick={onBack}
      aria-label="Вернуться к обзору матча"
      title="Назад к обзору"
    >
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
        {backSide === 'left' ? (
          <path
            d="M10.5 3.5L6 8L10.5 12.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M5.5 3.5L10 8L5.5 12.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </button>
  );

  return (
    <div className={`subview-header-row subview-header-row--back-${backSide}`}>
      {backSide === 'left' && backArrow}

      <div className="subview-header" onClick={onBack} role="button" tabIndex={0}>
        <div className="subview-header__team subview-header__team--l">
          <img src={asset(TEAMS.radiant.logo)} alt={TEAMS.radiant.shortName} />
          <span>{TEAMS.radiant.shortName}</span>
          {leadSide === 'radiant' && Math.abs(state.goldDiff) >= 500 && (
            <em className="subview-gold-pill">+{fmtGold(state.goldDiff)}</em>
          )}
        </div>

        <div className="subview-header__center">
          <b className="is-radiant">{state.kills.radiant}</b>
          <div className="subview-header__clock-col">
            <span
              className={`subview-header__status${isPause ? ' is-pause' : ''}${
                isDraft ? ' is-draft' : ''
              }`}
            >
              <span className="m-chip-lbl">{statusLabel}</span>
            </span>
            <span className="subview-header__map-num">{state.mapNumber} карта</span>
          </div>
          <b className="is-dire">{state.kills.dire}</b>
        </div>

        <div className="subview-header__team subview-header__team--r">
          {leadSide === 'dire' && Math.abs(state.goldDiff) >= 500 && (
            <em className="subview-gold-pill">+{fmtGold(state.goldDiff)}</em>
          )}
          <span>{TEAMS.dire.shortName}</span>
          <img src={asset(TEAMS.dire.logo)} alt={TEAMS.dire.shortName} />
        </div>
      </div>

      {backSide === 'right' && backArrow}
    </div>
  );
};
