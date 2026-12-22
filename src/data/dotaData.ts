import type {
  ChartPoint,
  DotaHero,
  DotaItemId,
  DotaPlayer,
  DotaTeamInfo,
  MapScoreEntry,
  Side,
  TowerState,
} from '../types/dota';

export const DOTA_BG = 'assets/dota/bg-dota.jpg';
export const DOTA_MINIMAP = 'assets/dota/minimap.png';
export const DOTA_STREAM = 'assets/dota/stream-dota.png';

export const TEAMS: Record<Side, DotaTeamInfo> = {
  radiant: {
    side: 'radiant',
    name: 'Team Spirit',
    shortName: 'Spirit',
    rank: 'DPC #1',
    logo: 'assets/dota/logo-spirit.png',
  },
  dire: {
    side: 'dire',
    name: 'OG',
    shortName: 'OG',
    rank: 'DPC #7',
    logo: 'assets/dota/logo-og.png',
  },
};

export const ITEM_LABELS: Record<DotaItemId, string> = {
  quelling: 'Battle Fury',
  gauntlets: 'Manta Style',
  bkb: 'Black King Bar',
  wand: 'Magic Wand',
  flask: 'Blink Dagger',
  veil: 'Shiva / Veil',
  blink: 'Aghanim Scepter',
  hood: 'Pipe of Insight',
  mango: 'Glimmer Cape',
};

export const ITEM_ICONS: Record<DotaItemId, string> = {
  quelling: 'assets/dota/items/quelling.png',
  gauntlets: 'assets/dota/items/gauntlets.png',
  bkb: 'assets/dota/items/bkb.png',
  wand: 'assets/dota/items/wand.png',
  flask: 'assets/dota/items/flask.png',
  veil: 'assets/dota/items/veil.png',
  blink: 'assets/dota/items/blink.png',
  hood: 'assets/dota/items/hood.png',
  mango: 'assets/dota/items/mango.png',
};

export const HEROES: Record<string, DotaHero> = {
  void: {
    id: 'void',
    name: 'Faceless Void',
    shortName: 'Void',
    role: 'Pos 1',
    avatar: 'assets/dota/heroes/void.png',
    winRate: 62.4,
  },
  mk: {
    id: 'mk',
    name: 'Monkey King',
    shortName: 'MK',
    role: 'Pos 2',
    avatar: 'assets/dota/heroes/mk.gif',
    winRate: 58.1,
  },
  enigma: {
    id: 'enigma',
    name: 'Enigma',
    shortName: 'Enigma',
    role: 'Pos 3',
    avatar: 'assets/dota/heroes/enigma.gif',
    winRate: 64.8,
  },
  dp: {
    id: 'dp',
    name: 'Death Prophet',
    shortName: 'DP',
    role: 'Pos 4',
    avatar: 'assets/dota/heroes/dp.gif',
    winRate: 55.3,
  },
  sd: {
    id: 'sd',
    name: 'Shadow Demon',
    shortName: 'SD',
    role: 'Pos 5',
    avatar: 'assets/dota/heroes/sd.gif',
    winRate: 59.7,
  },
  pl: {
    id: 'pl',
    name: 'Phantom Lancer',
    shortName: 'PL',
    role: 'Pos 1',
    avatar: 'assets/dota/heroes/pl.png',
    winRate: 54.2,
  },
  jugg: {
    id: 'jugg',
    name: 'Juggernaut',
    shortName: 'Jugg',
    role: 'Pos 2',
    avatar: 'assets/dota/heroes/jugg.png',
    winRate: 51.9,
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    shortName: 'Mars',
    role: 'Pos 3',
    avatar: 'assets/dota/heroes/mars.png',
    winRate: 56.6,
  },
  grimstroke: {
    id: 'grimstroke',
    name: 'Grimstroke',
    shortName: 'Grim',
    role: 'Pos 4',
    avatar: 'assets/dota/heroes/grimstroke.png',
    winRate: 52.8,
  },
  ban5: {
    id: 'ban5',
    name: 'Oracle',
    shortName: 'Oracle',
    role: 'Pos 5',
    avatar: 'assets/dota/heroes/ban5.png',
    winRate: 57.1,
  },
};

export const INITIAL_BANS = {
  radiant: [
    'assets/dota/heroes/ban1.gif',
    'assets/dota/heroes/ban2.gif',
    'assets/dota/heroes/ban3.gif',
    'assets/dota/heroes/ban4.gif',
    'assets/dota/heroes/grimstroke.png',
  ],
  dire: [
    'assets/dota/heroes/ban2.gif',
    'assets/dota/heroes/ban4.gif',
    'assets/dota/heroes/ban1.gif',
    'assets/dota/heroes/ban3.gif',
    'assets/dota/heroes/enigma.gif',
  ],
};

export const INITIAL_PLAYERS: { radiant: DotaPlayer[]; dire: DotaPlayer[] } = {
  radiant: [
    {
      id: 'r1',
      name: 'Yatoro',
      side: 'radiant',
      hero: HEROES.void,
      level: 22,
      hp: 94,
      respawnSec: 0,
      kills: 9,
      deaths: 2,
      assists: 8,
      netWorth: 18400,
      items: ['quelling', 'gauntlets', 'bkb', 'wand'],
      pos: { x: 46, y: 44 },
    },
    {
      id: 'r2',
      name: 'Larl',
      side: 'radiant',
      hero: HEROES.mk,
      level: 20,
      hp: 82,
      respawnSec: 0,
      kills: 6,
      deaths: 3,
      assists: 10,
      netWorth: 14900,
      items: ['quelling', 'bkb', 'flask', 'wand'],
      pos: { x: 52, y: 50 },
    },
    {
      id: 'r3',
      name: 'Collapse',
      side: 'radiant',
      hero: HEROES.enigma,
      level: 19,
      hp: 100,
      respawnSec: 0,
      kills: 4,
      deaths: 2,
      assists: 14,
      netWorth: 12600,
      items: ['blink', 'bkb', 'veil', 'wand'],
      pos: { x: 38, y: 34 },
    },
    {
      id: 'r4',
      name: 'Mira',
      side: 'radiant',
      hero: HEROES.dp,
      level: 16,
      hp: 0,
      respawnSec: 34,
      kills: 2,
      deaths: 4,
      assists: 13,
      netWorth: 8400,
      items: ['veil', 'hood', 'wand'],
      pos: { x: 14, y: 84 },
    },
    {
      id: 'r5',
      name: 'Miposhka',
      side: 'radiant',
      hero: HEROES.sd,
      level: 15,
      hp: 68,
      respawnSec: 0,
      kills: 2,
      deaths: 1,
      assists: 16,
      netWorth: 6800,
      items: ['hood', 'mango', 'wand'],
      pos: { x: 42, y: 55 },
    },
  ],
  dire: [
    {
      id: 'd1',
      name: 'Yuragi',
      side: 'dire',
      hero: HEROES.pl,
      level: 21,
      hp: 88,
      respawnSec: 0,
      kills: 5,
      deaths: 4,
      assists: 4,
      netWorth: 16100,
      items: ['gauntlets', 'quelling', 'bkb', 'wand'],
      pos: { x: 64, y: 36 },
    },
    {
      id: 'd2',
      name: 'bzm',
      side: 'dire',
      hero: HEROES.jugg,
      level: 19,
      hp: 62,
      respawnSec: 0,
      kills: 4,
      deaths: 5,
      assists: 6,
      netWorth: 13200,
      items: ['quelling', 'bkb', 'flask'],
      pos: { x: 56, y: 46 },
    },
    {
      id: 'd3',
      name: 'Wisper',
      side: 'dire',
      hero: HEROES.mars,
      level: 18,
      hp: 76,
      respawnSec: 0,
      kills: 2,
      deaths: 5,
      assists: 8,
      netWorth: 11100,
      items: ['blink', 'bkb', 'veil'],
      pos: { x: 68, y: 58 },
    },
    {
      id: 'd4',
      name: 'Ari',
      side: 'dire',
      hero: HEROES.grimstroke,
      level: 15,
      hp: 44,
      respawnSec: 0,
      kills: 1,
      deaths: 5,
      assists: 9,
      netWorth: 7600,
      items: ['veil', 'mango', 'wand'],
      pos: { x: 74, y: 42 },
    },
    {
      id: 'd5',
      name: 'Ceb',
      side: 'dire',
      hero: HEROES.ban5,
      level: 14,
      hp: 0,
      respawnSec: 48,
      kills: 0,
      deaths: 4,
      assists: 10,
      netWorth: 6300,
      items: ['hood', 'mango'],
      pos: { x: 86, y: 16 },
    },
  ],
};

export const INITIAL_MAPS: MapScoreEntry[] = [
  { id: 'm1', label: 'Карта 1', radiantKills: 34, direKills: 19, winner: 'radiant', state: 'played' },
  { id: 'm2', label: 'Карта 2', radiantKills: 16, direKills: 29, winner: 'dire', state: 'played' },
  { id: 'm3', label: 'Карта 3', radiantKills: 23, direKills: 12, state: 'live' },
  { id: 'm4', label: 'Карта 4', state: 'upcoming' },
  { id: 'm5', label: 'Карта 5', state: 'upcoming' },
];

export const INITIAL_CHART: ChartPoint[] = [
  { minute: 0, goldDiff: 0, xpDiff: 0 },
  { minute: 3, goldDiff: -800, xpDiff: -500 },
  { minute: 6, goldDiff: -1900, xpDiff: -1400, event: { side: 'dire', label: 'First Blood · OG', kind: 'fb' } },
  { minute: 9, goldDiff: -1100, xpDiff: -600 },
  { minute: 12, goldDiff: 1400, xpDiff: 1800 },
  { minute: 15, goldDiff: 3200, xpDiff: 3600 },
  { minute: 18, goldDiff: 4900, xpDiff: 4100, event: { side: 'radiant', label: 'Рошан · Team Spirit', kind: 'roshan' } },
  { minute: 21, goldDiff: 2100, xpDiff: 1200 },
  { minute: 23, goldDiff: -900, xpDiff: -1600, event: { side: 'dire', label: 'Тимфайт -3 · OG', kind: 'fight' } },
  { minute: 26, goldDiff: 3800, xpDiff: 4400 },
  { minute: 29, goldDiff: 6800, xpDiff: 7900, event: { side: 'radiant', label: 'Рошан + T2 · Spirit', kind: 'roshan' } },
];

export const INITIAL_STRUCTURES: TowerState[] = [
  // Radiant Ancient & Barracks
  { id: 'r-anc', side: 'radiant', lane: 'base', x: 14, y: 86, alive: true, kind: 'ancient' },
  { id: 'r-b-top', side: 'radiant', lane: 'top', x: 11, y: 74, alive: true, kind: 'barracks' },
  { id: 'r-b-mid', side: 'radiant', lane: 'mid', x: 21, y: 79, alive: true, kind: 'barracks' },
  { id: 'r-b-bot', side: 'radiant', lane: 'bot', x: 26, y: 89, alive: true, kind: 'barracks' },
  // Radiant Towers
  { id: 'r-t1-top', side: 'radiant', lane: 'top', x: 12, y: 38, alive: false, kind: 'tower' },
  { id: 'r-t2-top', side: 'radiant', lane: 'top', x: 12, y: 56, alive: true, kind: 'tower' },
  { id: 'r-t1-mid', side: 'radiant', lane: 'mid', x: 40, y: 58, alive: false, kind: 'tower' },
  { id: 'r-t2-mid', side: 'radiant', lane: 'mid', x: 29, y: 69, alive: true, kind: 'tower' },
  { id: 'r-t1-bot', side: 'radiant', lane: 'bot', x: 76, y: 87, alive: false, kind: 'tower' },
  { id: 'r-t2-bot', side: 'radiant', lane: 'bot', x: 48, y: 88, alive: true, kind: 'tower' },
  // Dire Ancient & Barracks
  { id: 'd-anc', side: 'dire', lane: 'base', x: 86, y: 14, alive: true, kind: 'ancient' },
  { id: 'd-b-top', side: 'dire', lane: 'top', x: 73, y: 12, alive: true, kind: 'barracks' },
  { id: 'd-b-mid', side: 'dire', lane: 'mid', x: 79, y: 21, alive: true, kind: 'barracks' },
  { id: 'd-b-bot', side: 'dire', lane: 'bot', x: 88, y: 27, alive: true, kind: 'barracks' },
  // Dire Towers
  { id: 'd-t1-top', side: 'dire', lane: 'top', x: 24, y: 13, alive: false, kind: 'tower' },
  { id: 'd-t2-top', side: 'dire', lane: 'top', x: 50, y: 13, alive: false, kind: 'tower' },
  { id: 'd-t1-mid', side: 'dire', lane: 'mid', x: 57, y: 43, alive: false, kind: 'tower' },
  { id: 'd-t2-mid', side: 'dire', lane: 'mid', x: 69, y: 31, alive: false, kind: 'tower' },
  { id: 'd-t1-bot', side: 'dire', lane: 'bot', x: 88, y: 62, alive: false, kind: 'tower' },
  { id: 'd-t2-bot', side: 'dire', lane: 'bot', x: 88, y: 45, alive: false, kind: 'tower' },
];

export const H2H_SUMMARY = {
  radiantWins: 4,
  direWins: 2,
};

export interface RecentMatchEntry {
  opponent: string;
  score: string;
  win: boolean;
}

export const RECENT_MATCHES: Record<Side, RecentMatchEntry[]> = {
  radiant: [
    { opponent: 'Falcons', score: '2:1', win: true },
    { opponent: 'Liquid', score: '2:0', win: true },
    { opponent: 'GG', score: '1:2', win: false },
    { opponent: 'BB Team', score: '2:1', win: true },
    { opponent: 'Tundra', score: '2:0', win: true },
  ],
  dire: [
    { opponent: 'Entity', score: '2:1', win: true },
    { opponent: 'Falcons', score: '0:2', win: false },
    { opponent: 'Tundra', score: '1:2', win: false },
    { opponent: 'VP', score: '2:0', win: true },
    { opponent: 'Aurora', score: '2:1', win: true },
  ],
};
