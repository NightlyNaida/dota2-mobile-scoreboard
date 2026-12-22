import React from 'react';
import type { DotaFeedEvent } from '../types/dota';
import { asset } from '../utils/asset';

interface EventFeedChipProps {
  entry?: DotaFeedEvent;
}

export const EventFeedChip: React.FC<EventFeedChipProps> = ({ entry }) => {
  if (!entry) return null;

  if (entry.kind === 'kill') {
    return (
      <div
        key={entry.id}
        className={`m-kf-chip${entry.firstBlood ? ' is-firstblood' : ''}`}
      >
        {entry.firstBlood && (
          <img
            className="m-kf-fb"
            src={asset('assets/dota/icons/first-blood.svg')}
            alt="FB"
            title="Первая кровь"
          />
        )}
        {entry.killerHero && (
          <img className="m-kf-hero" src={asset(entry.killerHero)} alt="" />
        )}
        <span className={`m-kf-name m-kf-name--${entry.killerSide} m-chip-lbl`}>
          {entry.killer}
        </span>
        <img className="m-kf-sword" src={asset('assets/dota/icons/swords.svg')} alt="" />
        <span className={`m-kf-name m-kf-name--${entry.victimSide} m-chip-lbl`}>
          {entry.victim}
        </span>
        {entry.victimHero && (
          <img className="m-kf-hero is-victim" src={asset(entry.victimHero)} alt="" />
        )}
      </div>
    );
  }

  return (
    <div
      key={entry.id}
      className={`m-kf-chip m-kf-chip--event${entry.tone ? ` is-${entry.tone}` : ''}`}
    >
      {entry.tone === 'roshan' && (
        <img className="m-kf-ev-ico" src={asset('assets/dota/icons/roshan.svg')} alt="" />
      )}
      {entry.tone === 'blood' && (
        <img className="m-kf-fb" src={asset('assets/dota/icons/first-blood.svg')} alt="FB" />
      )}
      <span className="m-chip-lbl">{entry.text}</span>
    </div>
  );
};
