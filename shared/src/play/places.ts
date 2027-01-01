// 2.2: where the things to play stand on the new floors, in world metres (x, z), for the server's
// checks (you play where you stand) and the client that builds them there. What each game does is in
// its own file beside this one.

import type { ZoneId } from '../zones.ts';
import { LANE } from './bowling.ts';

/** Lucky Lanes: eight lanes running toward -x in four pairs, a ball return between the lanes of a pair. */
export const LANES = {
  count: 8,
  /** The foul line, and the middle of the eight. */
  foul: -134.6,
  z: -74,
  /** A lane with its gutters, the return between two, a pair to the next. */
  wide: LANE.width + 2 * LANE.gutter,
  ret: 0.76,
  pitch: 3.9,
} as const;

/** The middle of lane i (0-7), counted from the south (the bowler's left). */
export function laneZ(i: number): number {
  const pair = Math.floor(i / 2);
  const side = i % 2 === 0 ? 1 : -1;
  return LANES.z - (pair - (LANES.count / 2 - 1) / 2) * LANES.pitch + side * (LANES.ret / 2 + LANES.wide / 2);
}

/** A point of a lane's own frame (bowling.ts: x to the bowler's right, y down the lane) in the world. */
export function laneToWorld(i: number, x: number, y: number): { x: number; z: number } {
  return { x: LANES.foul - y, z: laneZ(i) - x };
}

/** The billiard tables: their middles; `long` is the axis they're long along. */
export interface TableAt {
  id: string;
  x: number;
  z: number;
  long: 'x' | 'z';
}
export const TABLES: readonly TableAt[] = [
  { id: 'table:1', x: -131, z: -86.3, long: 'x' },
  { id: 'table:2', x: -125, z: -86.3, long: 'x' },
];

/** A place to play at: which floor it's on, where (m) and how near you must be (m). */
export interface PlayPlace {
  zone: ZoneId;
  x: number;
  z: number;
  reach: number;
}

/** Where a station is, by its id, or null for no such thing. Ones in an apartment have no fixed place (`apt:`). */
export function placeOfPlay(at: string): PlayPlace | null {
  const lane = /^lane:([1-8])$/.exec(at);
  if (lane) return { zone: 'lanes', x: LANES.foul + 3.5, z: laneZ(Number(lane[1]) - 1), reach: 7 };
  const table = TABLES.find((t) => t.id === at);
  if (table) return { zone: 'lanes', x: table.x, z: table.z, reach: 5 };
  // (a round of golf goes all over its floor: `golf:` and whose it is)
  if (/^golf:\d{1,12}$/.test(at)) return { zone: 'golf', x: -202, z: 0, reach: 32 };
  return null;
}
