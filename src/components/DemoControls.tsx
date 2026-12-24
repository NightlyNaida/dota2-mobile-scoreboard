import React from 'react';
import type {
  DotaMatchState,
  MatchPhase,
  MediaSubTab,
  Side,
  StatsSubTab,
  WidgetMode,
} from '../types/dota';

interface DemoControlsProps {
  state: DotaMatchState;
  mode: WidgetMode;
  mediaSub: MediaSubTab;
  statsSub: StatsSubTab;
  expandedPlayers: boolean;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onJumpOverview: (players: boolean) => void;
  onJumpMedia: (sub: MediaSubTab) => void;
  onJumpStats: (sub: StatsSubTab) => void;
  onSetRunning: (v: boolean) => void;
  onSetSpeed: (s: 1 | 2) => void;
  onSetPhase: (p: MatchPhase) => void;
  onAddKill: (side: Side) => void;
  onScenario: (
    sc:
      | 'roshan'
      | 'roshan-spawn'
      | 'teamfight'
      | 'comeback'
      | 'firstblood'
      | 'tower'
      | 'draft'
      | 'pause',
  ) => void;
  onReset: () => void;
}

export const DemoControls: React.FC<DemoControlsProps> = ({
  state,
  mode,
  mediaSub,
  statsSub,
  expandedPlayers,
  mobileOpen = false,
  onCloseMobile,
  onJumpOverview,
  onJumpMedia,
  onJumpStats,
  onSetRunning,
  onSetSpeed,
  onSetPhase,
  onAddKill,
  onScenario,
  onReset,
}) => {
  return (
    <aside className={`demo-panel${mobileOpen ? ' is-mobile-open' : ''}`}>
      <div className="demo-panel__head">
        <div>
          <span className="demo-panel__badge">BETBOOM · DOTA 2 PROTOTYPE</span>
          <h1>Симулятор матча</h1>
          <p className="demo-panel__sub">
            Свайпай табло влево/вправо или переключай стейты ниже
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            className="demo-panel__close"
            onClick={onCloseMobile}
            aria-label="Закрыть панель"
          >
            ✕
          </button>
        )}
      </div>

      {/* Quick Navigation */}
      <div className="ctrl-group">
        <span className="ctrl-lbl">Экран виджета</span>
        <div className="ctrl-grid-3">
          <button
            type="button"
            className={mode === 'overview' && !expandedPlayers ? 'is-active' : ''}
            onClick={() => onJumpOverview(false)}
          >
            Обзор
          </button>
          <button
            type="button"
            className={mode === 'overview' && expandedPlayers ? 'is-active' : ''}
            onClick={() => onJumpOverview(true)}
          >
            Игроки 5v5
          </button>
          <button
            type="button"
            className={mode === 'stats' && statsSub === 'maps' ? 'is-active' : ''}
            onClick={() => onJumpStats('maps')}
          >
            Карты
          </button>
          <button
            type="button"
            className={mode === 'stats' && statsSub === 'draft' ? 'is-active' : ''}
            onClick={() => onJumpStats('draft')}
          >
            Драфт
          </button>
          <button
            type="button"
            className={mode === 'stats' && statsSub === 'h2h' ? 'is-active' : ''}
            onClick={() => onJumpStats('h2h')}
          >
            H2H
          </button>
          <button
            type="button"
            className={mode === 'media' && mediaSub === 'stream' ? 'is-active' : ''}
            onClick={() => onJumpMedia('stream')}
          >
            Эфир
          </button>
          <button
            type="button"
            className={mode === 'media' && mediaSub === '2d' ? 'is-active' : ''}
            onClick={() => onJumpMedia('2d')}
          >
            2D-карта
          </button>
        </div>
      </div>

      {/* Match Phase */}
      <div className="ctrl-group">
        <span className="ctrl-lbl">Фаза матча</span>
        <div className="ctrl-seg">
          {([
            ['live', 'Live'],
            ['draft', 'Драфт'],
            ['pause', 'Пауза'],
          ] as [MatchPhase, string][]).map(([p, lbl]) => (
            <button
              key={p}
              type="button"
              className={state.phase === p ? 'is-active' : ''}
              onClick={() => onSetPhase(p)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Scenarios */}
      <div className="ctrl-group">
        <span className="ctrl-lbl">Игровые события</span>
        <div className="ctrl-grid-2">
          <button type="button" onClick={() => onScenario('roshan-spawn')}>
            Появление Рошана
          </button>
          <button type="button" onClick={() => onScenario('roshan')}>
            Рошан убит (Aegis)
          </button>
          <button type="button" onClick={() => onScenario('firstblood')}>
            First Blood (в фид)
          </button>
          <button type="button" onClick={() => onScenario('teamfight')}>
            Тимфайт -3
          </button>
          <button type="button" onClick={() => onScenario('comeback')}>
            Камбэк по золоту
          </button>
          <button type="button" onClick={() => onScenario('tower')}>
            Снос казарм
          </button>
          <button type="button" onClick={() => onAddKill('radiant')}>
            +1 Килл Spirit
          </button>
          <button type="button" onClick={() => onAddKill('dire')}>
            +1 Килл OG
          </button>
        </div>
      </div>

      {/* Playback */}
      <div className="ctrl-row">
        <button
          type="button"
          className={state.running ? 'is-active' : ''}
          onClick={() => onSetRunning(!state.running)}
        >
          {state.running ? '⏸ Пауза сима' : '▶ Старт сима'}
        </button>
        <button
          type="button"
          className={state.speed === 2 ? 'is-active' : ''}
          onClick={() => onSetSpeed(state.speed === 1 ? 2 : 1)}
        >
          Скорость {state.speed}×
        </button>
        <button type="button" onClick={onReset}>
          Сброс
        </button>
      </div>
    </aside>
  );
};
