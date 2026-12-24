import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_BANS,
  INITIAL_CHART,
  INITIAL_KILL_MARKERS,
  INITIAL_MAPS,
  INITIAL_PLAYERS,
  INITIAL_STRUCTURES,
} from '../data/dotaData';
import type { DotaMatchState, MatchPhase, Side } from '../types/dota';

export function fmtGameTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function fmtGold(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)}K`;
  return `${Math.round(abs)}`;
}

const applyTeamGoldDelta = (
  players: DotaMatchState['players'],
  side: Side,
  totalDelta: number,
): DotaMatchState['players'] => {
  const weights = [0.32, 0.25, 0.2, 0.13, 0.1];
  return {
    radiant:
      side === 'radiant'
        ? players.radiant.map((p, i) => ({
            ...p,
            netWorth: Math.max(2000, Math.round(p.netWorth + totalDelta * weights[i])),
          }))
        : players.radiant,
    dire:
      side === 'dire'
        ? players.dire.map((p, i) => ({
            ...p,
            netWorth: Math.max(2000, Math.round(p.netWorth + totalDelta * weights[i])),
          }))
        : players.dire,
  };
};

const cloneInitial = (): DotaMatchState => ({
  phase: 'live',
  running: true,
  speed: 1,
  gameTimeSec: 29 * 60 + 4,
  mapNumber: 3,
  series: { radiant: 1, dire: 1 },
  kills: { radiant: 23, dire: 12 },
  towers: { radiant: 6, dire: 3 },
  roshans: { radiant: 2, dire: 0 },
  goldDiff: 6800,
  xpDiff: 7900,
  firstBlood: 'radiant',
  roshanStatus: 'respawn',
  roshanRespawnSec: 6,
  roshanSpawnNonce: 0,
  aegisHolder: 'radiant',
  draftTimerSec: 28,
  draftActiveSide: 'radiant',
  draftStep: 6,
  maps: INITIAL_MAPS.map((m) => ({ ...m })),
  players: {
    radiant: INITIAL_PLAYERS.radiant.map((p) => ({ ...p, items: [...p.items], pos: { ...p.pos } })),
    dire: INITIAL_PLAYERS.dire.map((p) => ({ ...p, items: [...p.items], pos: { ...p.pos } })),
  },
  bans: { radiant: [...INITIAL_BANS.radiant], dire: [...INITIAL_BANS.dire] },
  feed: [
    {
      id: 'f-init',
      kind: 'kill',
      killer: 'Yatoro',
      killerSide: 'radiant',
      killerHero: INITIAL_PLAYERS.radiant[0].hero.avatar,
      victim: 'Ceb',
      victimSide: 'dire',
      victimHero: INITIAL_PLAYERS.dire[4].hero.avatar,
      streak: 'x2',
    },
  ],
  chart: INITIAL_CHART.map((pt) => ({ ...pt })),
  killMarkers: INITIAL_KILL_MARKERS.map((km) => ({ ...km })),
  structures: INITIAL_STRUCTURES.map((st) => ({ ...st })),
  fx: '',
  fxNonce: 0,
});

export function useDotaSimulation() {
  const [state, setState] = useState<DotaMatchState>(cloneInitial);

  useEffect(() => {
    if (!state.running) return;
    const ms = state.speed === 2 ? 500 : 1000;
    const id = window.setInterval(() => {
      setState((prev) => {
        if (prev.phase === 'pause') return prev;

        if (prev.phase === 'draft') {
          const nextTimer = prev.draftTimerSec > 1 ? prev.draftTimerSec - 1 : 30;
          const switched = prev.draftTimerSec <= 1;
          return {
            ...prev,
            draftTimerSec: nextTimer,
            draftActiveSide: switched
              ? prev.draftActiveSide === 'radiant'
                ? 'dire'
                : 'radiant'
              : prev.draftActiveSide,
            draftStep: switched ? Math.min(10, prev.draftStep + 1) : prev.draftStep,
          };
        }

        const nextTime = prev.gameTimeSec + 1;
        const nextRoshSec =
          prev.roshanStatus === 'respawn' ? Math.max(0, prev.roshanRespawnSec - 1) : 0;
        const roshAliveNow = prev.roshanStatus === 'respawn' && nextRoshSec === 0;

        // Subtle organic movement, respawn countdowns & passive gold
        const drift = (pos: { x: number; y: number }, side: Side, dead: boolean) => {
          if (dead) return side === 'radiant' ? { x: 14, y: 85 } : { x: 86, y: 15 };
          const dx = (Math.random() - 0.5) * 2.2;
          const dy = (Math.random() - 0.5) * 2.2;
          return {
            x: Math.min(84, Math.max(16, pos.x + dx)),
            y: Math.min(84, Math.max(16, pos.y + dy)),
          };
        };

        // Realistic Dota 2 economy momentum wave: alternating farm spikes, stack clears & skirmish swings
        const waveBias =
          Math.sin(nextTime / 14) * 26 +
          Math.cos(nextTime / 31) * 18 +
          (Math.random() - 0.46) * 28;
        const rExtra = waveBias > 0 ? waveBias : 0;
        const dExtra = waveBias < 0 ? -waveBias : 0;

        const tickTeam = (list: typeof prev.players.radiant, side: Side, bonusPerSec: number) =>
          list.map((p, idx) => {
            if (p.respawnSec > 0) {
              const nr = p.respawnSec - 1;
              return {
                ...p,
                respawnSec: nr,
                hp: nr === 0 ? 100 : 0,
                pos: drift(p.pos, side, nr > 0),
              };
            }
            const nextHp = Math.min(100, Math.max(24, p.hp + (Math.random() > 0.65 ? 2 : -1)));
            const roleFactor = idx === 0 ? 1.55 : idx === 1 ? 1.25 : idx === 2 ? 1.05 : 0.58;
            const farmGain = Math.round((7 + Math.random() * 16) * roleFactor + bonusPerSec * (roleFactor / 5));
            return {
              ...p,
              hp: nextHp,
              netWorth: p.netWorth + farmGain,
              pos: drift(p.pos, side, false),
            };
          });

        const radiant = tickTeam(prev.players.radiant, 'radiant', rExtra);
        const dire = tickTeam(prev.players.dire, 'dire', dExtra);

        // Append fractional-minute chart point every 8s of sim time without losing early history
        const nextMin = Number((nextTime / 60).toFixed(2));
        let nextKills = prev.kills;
        let nextFeed = prev.feed;
        let nextKillMarkers = prev.killMarkers;
        let finalRadiant = radiant;
        let finalDire = dire;

        // Periodic organic skirmish kill every ~11s so timeline visibly densifies & flashes live kill chip
        if (nextTime % 11 === 0) {
          const killSide: Side = waveBias >= -4 ? 'radiant' : 'dire';
          const victimSide: Side = killSide === 'radiant' ? 'dire' : 'radiant';
          const kPool = (killSide === 'radiant' ? finalRadiant : finalDire).filter((p) => p.hp > 0);
          const vPool = (victimSide === 'radiant' ? finalRadiant : finalDire).filter((p) => p.hp > 0);
          if (kPool.length > 0 && vPool.length > 0) {
            const killer = kPool[Math.floor(Math.random() * kPool.length)];
            const victim = vPool[Math.floor(Math.random() * vPool.length)];
            if (killSide === 'radiant') {
              finalRadiant = finalRadiant.map((p) =>
                p.id === killer.id ? { ...p, kills: p.kills + 1, netWorth: p.netWorth + 460 } : p,
              );
              finalDire = finalDire.map((p) =>
                p.id === victim.id ? { ...p, deaths: p.deaths + 1, hp: 0, respawnSec: 36 } : p,
              );
            } else {
              finalDire = finalDire.map((p) =>
                p.id === killer.id ? { ...p, kills: p.kills + 1, netWorth: p.netWorth + 460 } : p,
              );
              finalRadiant = finalRadiant.map((p) =>
                p.id === victim.id ? { ...p, deaths: p.deaths + 1, hp: 0, respawnSec: 36 } : p,
              );
            }
            nextKills = {
              radiant: prev.kills.radiant + (killSide === 'radiant' ? 1 : 0),
              dire: prev.kills.dire + (killSide === 'dire' ? 1 : 0),
            };
            nextKillMarkers = [
              ...prev.killMarkers,
              {
                id: `km-sim-${nextTime}`,
                minute: nextMin,
                side: killSide,
                killer: killer.name,
                killerHero: killer.hero.avatar,
                victim: victim.name,
                victimHero: victim.hero.avatar,
              },
            ];
            nextFeed = [
              ...prev.feed.slice(-4),
              {
                id: `kf-sim-${nextTime}`,
                kind: 'kill',
                killer: killer.name,
                killerSide: killSide,
                killerHero: killer.hero.avatar,
                victim: victim.name,
                victimSide: victimSide,
                victimHero: victim.hero.avatar,
              },
            ];
          }
        }

        const rSumFinal = finalRadiant.reduce((a, p) => a + p.netWorth, 0);
        const dSumFinal = finalDire.reduce((a, p) => a + p.netWorth, 0);
        const finalGoldDiff = rSumFinal - dSumFinal;
        const finalXpDiff = Math.round(finalGoldDiff * 1.12);

        const nextChart =
          nextTime % 8 === 0
            ? [
                ...prev.chart.slice(-120),
                {
                  minute: nextMin,
                  goldDiff: finalGoldDiff,
                  xpDiff: finalXpDiff,
                },
              ]
            : prev.chart;

        return {
          ...prev,
          gameTimeSec: nextTime,
          roshanStatus: roshAliveNow ? 'alive' : prev.roshanStatus,
          roshanRespawnSec: nextRoshSec,
          roshanSpawnNonce: roshAliveNow ? prev.roshanSpawnNonce + 1 : prev.roshanSpawnNonce,
          kills: nextKills,
          goldDiff: finalGoldDiff,
          xpDiff: finalXpDiff,
          players: { radiant: finalRadiant, dire: finalDire },
          feed: nextFeed,
          chart: nextChart,
          killMarkers: nextKillMarkers,
        };
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [state.running, state.speed]);

  const setRunning = useCallback((running: boolean) => {
    setState((s) => ({ ...s, running }));
  }, []);

  const setSpeed = useCallback((speed: 1 | 2) => {
    setState((s) => ({ ...s, speed }));
  }, []);

  const setPhase = useCallback((phase: MatchPhase) => {
    setState((s) => ({ ...s, phase }));
  }, []);

  const addKill = useCallback((side: Side) => {
    setState((prev) => {
      const opp: Side = side === 'radiant' ? 'dire' : 'radiant';
      const killers = prev.players[side].filter((p) => p.hp > 0);
      const victims = prev.players[opp].filter((p) => p.hp > 0);
      const killer = killers[Math.floor(Math.random() * Math.max(1, killers.length))] ?? prev.players[side][0];
      const victim = victims[Math.floor(Math.random() * Math.max(1, victims.length))] ?? prev.players[opp][0];

      const nextPlayers = {
        radiant: prev.players.radiant.map((p) =>
          p.id === killer.id
            ? { ...p, kills: p.kills + 1, netWorth: p.netWorth + 480 }
            : p.id === victim.id
              ? { ...p, deaths: p.deaths + 1, hp: 0, respawnSec: 42 }
              : p,
        ),
        dire: prev.players.dire.map((p) =>
          p.id === killer.id
            ? { ...p, kills: p.kills + 1, netWorth: p.netWorth + 480 }
            : p.id === victim.id
              ? { ...p, deaths: p.deaths + 1, hp: 0, respawnSec: 42 }
              : p,
        ),
      };

      const nextKills = {
        radiant: prev.kills.radiant + (side === 'radiant' ? 1 : 0),
        dire: prev.kills.dire + (side === 'dire' ? 1 : 0),
      };
      const nextGoldDiff =
        nextPlayers.radiant.reduce((a, p) => a + p.netWorth, 0) -
        nextPlayers.dire.reduce((a, p) => a + p.netWorth, 0);
      const curMin = Number((prev.gameTimeSec / 60).toFixed(2));

      return {
        ...prev,
        phase: 'live',
        kills: nextKills,
        goldDiff: nextGoldDiff,
        xpDiff: Math.round(nextGoldDiff * 1.12),
        players: nextPlayers,
        chart: [
          ...prev.chart.slice(-120),
          { minute: curMin, goldDiff: nextGoldDiff, xpDiff: Math.round(nextGoldDiff * 1.12) },
        ],
        killMarkers: [
          ...prev.killMarkers,
          {
            id: `km-live-${Date.now()}`,
            minute: curMin,
            side,
            killer: killer.name,
            killerHero: killer.hero.avatar,
            victim: victim.name,
            victimHero: victim.hero.avatar,
          },
        ],
        maps: prev.maps.map((m) =>
          m.state === 'live' ? { ...m, radiantKills: nextKills.radiant, direKills: nextKills.dire } : m,
        ),
        feed: [
          ...prev.feed.slice(-4),
          {
            id: `k-${Date.now()}`,
            kind: 'kill',
            killer: killer.name,
            killerSide: side,
            killerHero: killer.hero.avatar,
            victim: victim.name,
            victimSide: opp,
            victimHero: victim.hero.avatar,
          },
        ],
        fx: 'teamfight',
        fxNonce: prev.fxNonce + 1,
      };
    });
  }, []);

  const triggerScenario = useCallback(
    (
      scenario:
        | 'roshan'
        | 'roshan-spawn'
        | 'teamfight'
        | 'comeback'
        | 'firstblood'
        | 'tower'
        | 'draft'
        | 'pause',
    ) => {
      if (scenario === 'draft') {
        setState((s) => ({ ...s, phase: 'draft', draftTimerSec: 28 }));
        return;
      }
      if (scenario === 'pause') {
        setState((s) => ({ ...s, phase: s.phase === 'pause' ? 'live' : 'pause' }));
        return;
      }
      setState((prev) => {
        if (scenario === 'roshan-spawn') {
          return {
            ...prev,
            phase: 'live',
            roshanStatus: 'alive',
            roshanRespawnSec: 0,
            roshanSpawnNonce: prev.roshanSpawnNonce + 1,
          };
        }

        if (scenario === 'roshan') {
          const nextPlayers = applyTeamGoldDelta(prev.players, 'radiant', 2400);
          const nextGold =
            nextPlayers.radiant.reduce((a, p) => a + p.netWorth, 0) -
            nextPlayers.dire.reduce((a, p) => a + p.netWorth, 0);
          return {
            ...prev,
            phase: 'live',
            roshans: { ...prev.roshans, radiant: prev.roshans.radiant + 1 },
            roshanStatus: 'respawn',
            roshanRespawnSec: 480,
            aegisHolder: 'radiant',
            goldDiff: nextGold,
            xpDiff: Math.round(nextGold * 1.12),
            players: nextPlayers,
            chart: [
              ...prev.chart.slice(-64),
              {
                minute: Number((prev.gameTimeSec / 60).toFixed(2)),
                goldDiff: nextGold,
                xpDiff: Math.round(nextGold * 1.12),
                event: { side: 'radiant', label: 'Aegis · Team Spirit', kind: 'roshan' },
              },
            ],
            feed: [
              ...prev.feed.slice(-4),
              {
                id: `rosh-${Date.now()}`,
                kind: 'event',
                text: 'Team Spirit забрали Рошана',
                tone: 'roshan',
              },
            ],
            fx: 'roshan',
            fxNonce: prev.fxNonce + 1,
          };
        }

        if (scenario === 'comeback') {
          const targetGold = prev.goldDiff >= 0 ? -5400 : 8200;
          const swing = targetGold - prev.goldDiff;
          const leadSide: Side = targetGold >= 0 ? 'radiant' : 'dire';
          const nextPlayers =
            swing >= 0
              ? applyTeamGoldDelta(prev.players, 'radiant', swing)
              : applyTeamGoldDelta(prev.players, 'dire', -swing);
          const nextGold =
            nextPlayers.radiant.reduce((a, p) => a + p.netWorth, 0) -
            nextPlayers.dire.reduce((a, p) => a + p.netWorth, 0);
          return {
            ...prev,
            phase: 'live',
            goldDiff: nextGold,
            xpDiff: Math.round(nextGold * 1.15),
            players: nextPlayers,
            chart: [
              ...prev.chart.slice(-64),
              {
                minute: Number((prev.gameTimeSec / 60).toFixed(2)),
                goldDiff: nextGold,
                xpDiff: Math.round(nextGold * 1.15),
                event: {
                  side: leadSide,
                  label: leadSide === 'radiant' ? 'Камбэк · Spirit' : 'Камбэк · OG',
                  kind: 'fight',
                },
              },
            ],
            feed: [
              ...prev.feed.slice(-4),
              {
                id: `cb-${Date.now()}`,
                kind: 'event',
                text:
                  leadSide === 'radiant'
                    ? 'Spirit перевернули график +8.2K'
                    : 'OG забрали тимфайт и вышли вперёд',
                tone: leadSide,
              },
            ],
            fx: 'teamfight',
            fxNonce: prev.fxNonce + 1,
          };
        }

        if (scenario === 'tower') {
          const nextStructures = prev.structures.map((st, idx) =>
            st.id === 'd-b-mid' || idx === 12 ? { ...st, alive: false } : st,
          );
          const nextPlayers = applyTeamGoldDelta(prev.players, 'radiant', 1400);
          const nextGold =
            nextPlayers.radiant.reduce((a, p) => a + p.netWorth, 0) -
            nextPlayers.dire.reduce((a, p) => a + p.netWorth, 0);
          return {
            ...prev,
            phase: 'live',
            towers: { ...prev.towers, radiant: Math.min(11, prev.towers.radiant + 1) },
            goldDiff: nextGold,
            players: nextPlayers,
            structures: nextStructures,
            feed: [
              ...prev.feed.slice(-4),
              {
                id: `tw-${Date.now()}`,
                kind: 'event',
                text: 'Снесены казармы мида Dire',
                tone: 'radiant',
              },
            ],
            fx: 'tower',
            fxNonce: prev.fxNonce + 1,
          };
        }

        if (scenario === 'firstblood') {
          const fbMin = Number((prev.gameTimeSec / 60).toFixed(2));
          return {
            ...prev,
            phase: 'live',
            firstBlood: 'radiant',
            kills: { ...prev.kills, radiant: prev.kills.radiant + 1 },
            killMarkers: [
              ...prev.killMarkers,
              {
                id: `km-fb-${Date.now()}`,
                minute: fbMin,
                side: 'radiant',
                killer: prev.players.radiant[0].name,
                killerHero: prev.players.radiant[0].hero.avatar,
                victim: prev.players.dire[0].name,
                victimHero: prev.players.dire[0].hero.avatar,
                firstBlood: true,
              },
            ],
            feed: [
              ...prev.feed.slice(-4),
              {
                id: `fb-${Date.now()}`,
                kind: 'kill',
                firstBlood: true,
                killer: prev.players.radiant[0].name,
                killerSide: 'radiant',
                killerHero: prev.players.radiant[0].hero.avatar,
                victim: prev.players.dire[0].name,
                victimSide: 'dire',
                victimHero: prev.players.dire[0].hero.avatar,
              },
            ],
            fx: 'firstblood',
            fxNonce: prev.fxNonce + 1,
          };
        }

        // teamfight
        const rKills = prev.kills.radiant + 3;
        const dKills = prev.kills.dire + 1;
        const nextPlayers = applyTeamGoldDelta(prev.players, 'radiant', 2900);
        const nextGold =
          nextPlayers.radiant.reduce((a, p) => a + p.netWorth, 0) -
          nextPlayers.dire.reduce((a, p) => a + p.netWorth, 0);
        const tfMin = Number((prev.gameTimeSec / 60).toFixed(2));
        return {
          ...prev,
          phase: 'live',
          kills: { radiant: rKills, dire: dKills },
          goldDiff: nextGold,
          xpDiff: Math.round(nextGold * 1.12),
          players: nextPlayers,
          chart: [
            ...prev.chart.slice(-120),
            {
              minute: tfMin,
              goldDiff: nextGold,
              xpDiff: Math.round(nextGold * 1.12),
              event: { side: 'radiant', label: 'Тимфайт · Spirit', kind: 'fight' },
            },
          ],
          killMarkers: [
            ...prev.killMarkers,
            {
              id: `km-tf1-${Date.now()}`,
              minute: tfMin - 0.06,
              side: 'radiant',
              killer: prev.players.radiant[0].name,
              killerHero: prev.players.radiant[0].hero.avatar,
              victim: prev.players.dire[0].name,
              victimHero: prev.players.dire[0].hero.avatar,
            },
            {
              id: `km-tf2-${Date.now()}`,
              minute: tfMin - 0.03,
              side: 'dire',
              killer: prev.players.dire[1].name,
              killerHero: prev.players.dire[1].hero.avatar,
              victim: prev.players.radiant[3].name,
              victimHero: prev.players.radiant[3].hero.avatar,
            },
            {
              id: `km-tf3-${Date.now()}`,
              minute: tfMin,
              side: 'radiant',
              killer: prev.players.radiant[2].name,
              killerHero: prev.players.radiant[2].hero.avatar,
              victim: prev.players.dire[1].name,
              victimHero: prev.players.dire[1].hero.avatar,
            },
            {
              id: `km-tf4-${Date.now()}`,
              minute: tfMin + 0.02,
              side: 'radiant',
              killer: prev.players.radiant[0].name,
              killerHero: prev.players.radiant[0].hero.avatar,
              victim: prev.players.dire[2].name,
              victimHero: prev.players.dire[2].hero.avatar,
            },
          ],
          maps: prev.maps.map((m) =>
            m.state === 'live' ? { ...m, radiantKills: rKills, direKills: dKills } : m,
          ),
          feed: [
            ...prev.feed.slice(-4),
            {
              id: `tf-${Date.now()}`,
              kind: 'kill',
              killer: 'Yatoro',
              killerSide: 'radiant',
              killerHero: prev.players.radiant[0].hero.avatar,
              victim: 'Yuragi',
              victimSide: 'dire',
              victimHero: prev.players.dire[0].hero.avatar,
              streak: 'TRIPLE',
            },
          ],
          fx: 'teamfight',
          fxNonce: prev.fxNonce + 1,
        };
      });
    },
    [],
  );

  const reset = useCallback(() => {
    setState(cloneInitial());
  }, []);

  return {
    state,
    setRunning,
    setSpeed,
    setPhase,
    addKill,
    triggerScenario,
    reset,
  };
}
