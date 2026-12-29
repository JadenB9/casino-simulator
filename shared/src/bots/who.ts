// The regulars: the bots that sit down at the tables, so a single player has company and a party
// can fill its empty chairs. Each is always the same person (name, looks, how they play), so you
// get to know them, and each is marked as a bot wherever a name is shown.
//
// A bot has no account. Where the table needs a number for one it uses its place on this list,
// below zero (botId), which no account ever has. Its chips are the house's: nothing it wins or
// loses reaches the bank, the leaderboards or anyone's stats.

import { type Look, SKIN_TONES } from '../look.ts';

/**
 * How a bot plays its money. `unit`: its usual bet, in table minimums; `swing`: how often it
 * strays from it; `side`: how often it takes the side bets; `pace`: how long it takes over things
 * (1 is ordinary).
 */
export interface Style {
  id: 'careful' | 'steady' | 'loose' | 'wild';
  unit: readonly [number, number];
  swing: number;
  side: number;
  pace: number;
}

const STYLES = {
  careful: { id: 'careful', unit: [1, 2], swing: 0.1, side: 0.04, pace: 1.25 },
  steady: { id: 'steady', unit: [2, 5], swing: 0.2, side: 0.12, pace: 1 },
  loose: { id: 'loose', unit: [3, 10], swing: 0.4, side: 0.35, pace: 0.85 },
  wild: { id: 'wild', unit: [8, 25], swing: 0.55, side: 0.5, pace: 0.7 },
} as const satisfies Record<string, Style>;

export interface Regular {
  name: string;
  look: Look;
  style: Style;
  /** At the hold'em table: which of its personalities (games/holdem/bots.ts). */
  poker: string;
}

type Row = [name: string, body: 'm' | 'f', outfit: string, skin: number, hair: string, top: string, bottom: string, shoes: string, style: keyof typeof STYLES, poker: string, extra?: Partial<Look>];

const ROWS: Row[] = [
  ['Dolores', 'f', 'dress', 3, '#8d8f94', '#7a1f3d', '#7a1f3d', '#2a1218', 'careful', 'rock', { height: 0.93 }],
  ['Big Sal', 'm', 'suit', 2, '#1c1512', '#23262e', '#23262e', '#0f0f10', 'loose', 'station', { height: 1.06, build: 1.28 }],
  ['Nadia', 'f', 'smart', 1, '#5b2e18', '#1d3b4f', '#16181d', '#101012', 'steady', 'tag'],
  ['Earl', 'm', 'casual', 5, '#c9c6bf', '#44562f', '#3a3228', '#2b1d13', 'careful', 'rock', { height: 0.97 }],
  ['Kiki', 'f', 'punk', 1, '#c2366f', '#17171b', '#26262c', '#0d0d0f', 'wild', 'maniac'],
  ['Tomasz', 'm', 'hoodie', 1, '#8a6a3e', '#3a4a63', '#20232a', '#e6e6e6', 'steady', 'reg'],
  ['Marguerite', 'f', 'dress', 5, '#17110e', '#c49a3a', '#c49a3a', '#3b2a12', 'loose', 'lag'],
  ['Cousin Ray', 'm', 'beach', 3, '#3a2417', '#d9772b', '#2b6a78', '#5a4630', 'wild', 'fish'],
  ['Ingrid', 'f', 'smart', 0, '#d9c08a', '#5a2d34', '#1c1d22', '#111113', 'steady', 'pro', { height: 1.07 }],
  ['Desmond', 'm', 'suit', 6, '#14100e', '#3b2140', '#17171c', '#0c0c0d', 'loose', 'lag', { height: 1.05 }],
  ['Yuki', 'f', 'smart', 1, '#121014', '#d7d3cb', '#2a2c33', '#17171a', 'careful', 'tag', { height: 0.94 }],
  ['Lefty', 'm', 'punk', 2, '#4a2c1a', '#141417', '#1f2026', '#0c0c0e', 'wild', 'maniac'],
  ['Priscilla', 'f', 'dress', 1, '#b5552b', '#1f5a46', '#1f5a46', '#12241d', 'loose', 'station'],
  ['Omar', 'm', 'casual', 4, '#15110f', '#e0ddd4', '#3b4254', '#4b3424', 'steady', 'reg'],
  ['Gwen', 'f', 'punk', 0, '#2f3a8a', '#2a2a30', '#191a1f', '#0e0e10', 'loose', 'fish'],
  ['Mr. Alvarez', 'm', 'suit', 3, '#6b6a67', '#5b4a35', '#4a3c2b', '#2a1c10', 'careful', 'pro', { build: 1.1 }],
  ['Tasha', 'f', 'dress', 6, '#1a1210', '#8a2be0', '#8a2be0', '#22102f', 'wild', 'lag'],
  ['Benny', 'm', 'hoodie', 2, '#6a4a2a', '#8f2f2f', '#2b2d34', '#dcdcdc', 'steady', 'fish', { height: 0.92 }],
  ['Olga', 'f', 'smart', 1, '#7d2f1c', '#26364a', '#202228', '#131315', 'steady', 'tag', { build: 1.14 }],
  ['Reggie', 'm', 'casual', 5, '#0f0d0c', '#2f6fae', '#2a2c33', '#f0eee9', 'loose', 'station'],
  ['Shu-Fen', 'f', 'dress', 2, '#1b1716', '#a3262f', '#a3262f', '#2b0f12', 'careful', 'rock', { height: 0.9 }],
  ['Duke', 'm', 'casual', 2, '#a9875a', '#7a5a34', '#2f4163', '#5b3a1e', 'wild', 'maniac', { height: 1.09, build: 1.12 }],
  ['Imani', 'f', 'smart', 7, '#100d0c', '#e0a93b', '#22242b', '#141416', 'steady', 'pro'],
  ['Felix', 'm', 'suit', 0, '#c7a25a', '#4b5563', '#30353e', '#1a1a1c', 'careful', 'reg'],
];

export const REGULARS: readonly Regular[] = ROWS.map(([name, body, outfit, skin, hair, top, bottom, shoes, style, poker, extra]) => ({
  name,
  look: { v: 1, body, outfit, skin: Math.min(skin, SKIN_TONES.length - 1), hair, top, bottom, shoes, ...extra },
  style: STYLES[style],
  poker,
}));

/** The number a table knows this regular by. */
export function botId(index: number): number {
  return -(index + 1);
}

/** Whether a table's member is a bot rather than an account. */
export function isBot(accountId: number): boolean {
  return accountId < 0;
}

/** Who a table's bot is, or null for a person (or a number from a longer list than this one). */
/**
 * How a bot is called wherever a name shows: nobody should take one for a person. (A player's own
 * name can't have brackets in it, so nobody can pass for a bot either.)
 */
export const botName = (who: Regular): string => `${who.name} (bot)`;

export function regularOf(accountId: number): Regular | null {
  return accountId < 0 ? (REGULARS[-accountId - 1] ?? null) : null;
}
