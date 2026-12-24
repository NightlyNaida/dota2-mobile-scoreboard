export type Side = 'radiant' | 'dire';

export type WidgetMode = 'stats' | 'overview' | 'media';
export type StatsSubTab = 'maps' | 'draft' | 'h2h';
export type MediaSubTab = 'stream' | '2d';
export type SeriesFormat = 'bo3' | 'bo5';
export type MatchPhase = 'live' | 'draft' | 'pause';

export type DotaFxType = '' | 'roshan' | 'teamfight' | 'firstblood' | 'tower';

export type DotaItemId =
  | 'quelling'
  | 'gauntlets'
  | 'bkb'
  | 'wand'
  | 'flask'
  | 'veil'
  | 'blink'
  | 'hood'
  | 'mango';

export interface DotaHero {
  id: string;
  name: string;
  shortName: string;
  role: 'Pos 1' | 'Pos 2' | 'Pos 3' | 'Pos 4' | 'Pos 5';
  avatar: string;
  winRate: number;
}

export interface DotaPlayer {
  id: string;
  name: string;
  side: Side;
  hero: DotaHero;
  level: number;
  hp: number; // 0..100%
  respawnSec: number; // >0 if dead
  kills: number;
  deaths: number;
  assists: number;
  netWorth: number; // gold e.g. 16400
  items: DotaItemId[];
  pos: { x: number; y: number }; // 0..100 on minimap
}

export interface DotaFeedEvent {
  id: string;
  kind: 'kill' | 'event';
  killer?: string;
  killerSide?: Side;
  killerHero?: string;
  victim?: string;
  victimSide?: Side;
  victimHero?: string;
  firstBlood?: boolean;
  streak?: string;
  text?: string;
  tone?: 'roshan' | 'radiant' | 'dire' | 'gold' | 'blood';
}

export interface MapScoreEntry {
  id: string;
  label: string;
  radiantKills?: number;
  direKills?: number;
  winner?: Side;
  state: 'played' | 'live' | 'upcoming';
}

export interface PastMapStatEntry {
  id: string;
  mapNumber: number;
  duration: string;
  winner: Side;
  kills: { radiant: number; dire: number };
  netWorth: { radiant: number; dire: number };
  goldLead: number;
  towers: { radiant: number; dire: number };
  barracks: { radiant: number; dire: number };
  roshans: { radiant: number; dire: number };
  firstBlood: Side;
  heroes: { radiant: string[]; dire: string[] };
}

export interface ChartPoint {
  minute: number;
  goldDiff: number; // positive = Radiant lead, negative = Dire lead
  xpDiff: number;
  event?: { side: Side; label: string; kind: 'roshan' | 'fight' | 'fb' };
}

export interface KillMarker {
  id: string;
  minute: number;
  side: Side; // killer side: 'radiant' (green) | 'dire' (red)
  killer: string;
  killerHero: string;
  victim: string;
  victimHero: string;
  firstBlood?: boolean;
}

export interface TowerState {
  id: string;
  side: Side;
  lane: 'top' | 'mid' | 'bot' | 'base';
  x: number;
  y: number;
  alive: boolean;
  kind: 'tower' | 'barracks' | 'ancient';
}

export interface DotaTeamInfo {
  side: Side;
  name: string;
  shortName: string;
  rank: string;
  logo: string;
}

export interface DotaMatchState {
  phase: MatchPhase;
  running: boolean;
  speed: 1 | 2;
  gameTimeSec: number;
  mapNumber: number;
  series: { radiant: number; dire: number };
  kills: { radiant: number; dire: number };
  towers: { radiant: number; dire: number }; // destroyed enemy towers
  roshans: { radiant: number; dire: number };
  goldDiff: number; // positive = Radiant lead, negative = Dire lead
  xpDiff: number;
  firstBlood: Side | null;
  roshanStatus: 'alive' | 'respawn';
  roshanRespawnSec: number;
  roshanSpawnNonce: number;
  aegisHolder: Side | null;
  draftTimerSec: number;
  draftActiveSide: Side;
  draftStep: number;
  maps: MapScoreEntry[];
  players: { radiant: DotaPlayer[]; dire: DotaPlayer[] };
  bans: { radiant: string[]; dire: string[] };
  feed: DotaFeedEvent[];
  chart: ChartPoint[];
  killMarkers: KillMarker[];
  structures: TowerState[];
  fx: DotaFxType;
  fxNonce: number;
}
