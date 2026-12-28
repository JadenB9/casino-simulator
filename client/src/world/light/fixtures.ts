// The casino's light fittings as real lamps, for the light bake (bake.ts): the downlights in every
// ceiling, a spot over each table, bank and lounge group, the chandeliers and the standing lamps.
// In the game they're a glowing disc or a lampshade; what they give the room is baked.

import type { Decor } from '../decor.ts';
import type { FloorPlan } from '../layout.ts';
import type { Chandelier, Downlight } from '../room.ts';
import { ceilingHeight } from './atlas.ts';

export interface Fixture {
  at: [number, number, number];
  aim: [number, number, number];
  /** Half the beam's angle (radians; past PI it shines every way), and how much of it is soft edge (0-1). */
  angle: number;
  soft: number;
  candela: number;
  color: string;
  /** The lamp's own radius: how soft its shadows are. */
  size: number;
}

/** Each room's lamp colour, how bright its downlights are and how bright its spots, against the pit's. */
const ROOMS: Record<string, { color: string; down: number; spot: number }> = {
  lobby: { color: '#ffdcae', down: 1, spot: 1.1 },
  pit: { color: '#ffcf98', down: 0.8, spot: 1.15 },
  slots: { color: '#ffc79a', down: 0.5, spot: 0.35 },
  bar: { color: '#ffbe7c', down: 0.65, spot: 0.9 },
  lounge: { color: '#ffb872', down: 0.6, spot: 0.75 },
  poker: { color: '#ffd3a0', down: 0.7, spot: 0.8 },
  salon: { color: '#ffdcb0', down: 0.8, spot: 1 },
  online: { color: '#b9c4ff', down: 0.6, spot: 0.35 },
  yard: { color: '#ffb873', down: 0.8, spot: 0.8 },
  bank: { color: '#ffdfb4', down: 1, spot: 1 },
  boutique: { color: '#fff0dc', down: 1.2, spot: 1.3 },
  parlour: { color: '#ffe6ee', down: 0.7, spot: 0.45 },
  cardroom: { color: '#ffcf94', down: 0.8, spot: 1.05 },
  bingo: { color: '#eef2ff', down: 0.35, spot: 0.4 },
};

/** The light a downlight and a spot put on what's under them (as the shaders count it), at 1. */
const DOWN_LIGHT = 3.4;
const SPOT_LIGHT = 9;

export function fixtures(plan: FloorPlan, chandeliers: Chandelier[], downlights: Downlight[], decor: Pick<Decor, 'pools' | 'props'>): Fixture[] {
  const out: Fixture[] = [];
  const room = new Map(plan.rooms.map((r) => [r.id as string, r]));
  const over = (id: string, x: number, z: number) => ceilingHeight(plan, room.get(id)!, x, z);
  for (const d of downlights) {
    const R = ROOMS[d.room]!;
    const y = over(d.room, d.x, d.z) - 0.03;
    out.push({ at: [d.x, y, d.z], aim: [d.x, 0, d.z], angle: 0.72, soft: 0.8, candela: DOWN_LIGHT * R.down * y * y, color: R.color, size: 0.05 });
  }
  for (const p of decor.pools) {
    // the poker tables' own lamps hang under where a spot would be, and shine by themselves
    if (plan.tableLamps.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < 0.6)) continue;
    const R = ROOMS[p.room]!;
    const y = over(p.room, p.x, p.z) - 0.03;
    const drop = y - 0.8;
    out.push({ at: [p.x, y, p.z], aim: [p.x, 0.8, p.z], angle: Math.min(1.1, Math.atan((p.r * 1.05) / drop)), soft: 0.75, candela: SPOT_LIGHT * R.spot * drop * drop, color: R.color, size: 0.07 });
  }
  for (const c of chandeliers) {
    const R = ROOMS[c.room]!;
    out.push({ at: [c.x, c.y - c.size * 0.62, c.z], aim: [c.x, 0, c.z], angle: 4, soft: 0, candela: 34 * c.size, color: '#ffd9a4', size: 0.22 * c.size });
    void R;
  }
  for (const p of decor.props) {
    if (p.kind === 'lamp-floor') out.push({ at: [p.x, p.size * 0.88, p.z], aim: [p.x, 0, p.z], angle: 4, soft: 0, candela: 7, color: '#ffbf7a', size: 0.12 });
  }
  return out;
}
