// The casino's light fittings as real lamps, for the light bake (bake.ts): the downlights in every
// ceiling, a spot over each table, bank and lounge group, the chandeliers and the standing lamps.
// In the game they're a glowing disc or a lampshade; what they give the room is baked.

import type { Decor } from '../decor.ts';
import type { FloorPlan } from '../layout.ts';
import type { Chandelier, Downlight } from '../room.ts';
import { SHOWCAR_RAIL } from '../dressing-spec.ts';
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

/**
 * Each room's lamp colour as a camera balanced for the casino sees it (a warm lamp is a few percent
 * off white, never orange: the materials bring the colour), how bright its downlights, its spots
 * and its wall washers are, against the pit's.
 */
const ROOMS: Record<string, { color: string; down: number; spot: number; wash: number; sconce?: number }> = {
  lobby: { color: '#ffecd4', down: 0.62, spot: 0.8, wash: 0.62 },
  pit: { color: '#ffe8ca', down: 0.5, spot: 0.98, wash: 0.66 },
  slots: { color: '#ffe3cc', down: 0.5, spot: 0.44, wash: 0.55 },
  bar: { color: '#ffdcb4', down: 0.55, spot: 0.98, wash: 0.75 },
  lounge: { color: '#ffdcb4', down: 1, spot: 1.2, wash: 1.1 },
  poker: { color: '#ffeed8', down: 0.95, spot: 1.45, wash: 1.8 },
  salon: { color: '#fff0de', down: 0.8, spot: 0.85, wash: 0.8 },
  online: { color: '#dbe2ff', down: 1, spot: 3.4, wash: 1 },
  yard: { color: '#ffdcb6', down: 1.2, spot: 2.4, wash: 0.8 },
  bank: { color: '#ffeedb', down: 0.42, spot: 0.55, wash: 0.42 },
  boutique: { color: '#fff5e8', down: 0.55, spot: 0.68, wash: 0.62 },
  parlour: { color: '#fff0f0', down: 0.33, spot: 0.3, wash: 0.36 },
  cardroom: { color: '#ffe9cc', down: 1, spot: 1.2, wash: 1.1 },
  bingo: { color: '#f8f9ff', down: 0.24, spot: 0.27, wash: 0.32 },
};

/** The light a downlight and a spot put on what's under them (as the shaders count it), at 1. */
const DOWN_LIGHT = 3.4;
const WASH_LIGHT = 3;
const SPOT_LIGHT = 9;

export function fixtures(plan: FloorPlan, chandeliers: Chandelier[], downlights: Downlight[], decor: Pick<Decor, 'pools' | 'props'>): Fixture[] {
  const out: Fixture[] = [];
  const room = new Map(plan.rooms.map((r) => [r.id as string, r]));
  const over = (id: string, x: number, z: number) => ceilingHeight(plan, room.get(id)!, x, z);
  for (const d of downlights) {
    const R = ROOMS[d.room]!;
    const y = over(d.room, d.x, d.z) - 0.03;
    if (d.wash) {
      out.push({ at: [d.x, y, d.z], aim: [d.x, 0, d.z], angle: 0.62, soft: 0.85, candela: WASH_LIGHT * R.wash * y * y, color: R.color, size: 0.035 });
      continue;
    }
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
  // the poker tables' lamps: a wide soft pool on the felt and the chairs round it, from under the shade
  for (const l of plan.tableLamps) {
    const R = ROOMS[l.room] ?? ROOMS.poker!;
    // (just under the lamp's diffuser: decor.ts hangs it with its foot at 2.1 m)
    const y = 2.09;
    for (const k of [-0.6, 0, 0.6]) {
      const x = l.x + Math.cos(l.yaw) * k;
      const z = l.z - Math.sin(l.yaw) * k;
      out.push({ at: [x, y, z], aim: [x, 0, z], angle: 1.12, soft: 0.9, candela: 4.4 * (y - 0.8) ** 2, color: R.color, size: 0.1 });
    }
  }
  // the yard's strings of bulbs, a lamp for every metre and a half of cord
  for (const f of plan.festoons) {
    const len = Math.hypot(f.x1 - f.x0, f.z1 - f.z0);
    const n = Math.max(1, Math.round(len / 1.5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = f.x0 + (f.x1 - f.x0) * t;
      const z = f.z0 + (f.z1 - f.z0) * t;
      out.push({ at: [x, f.y - 0.35, z], aim: [x, 0, z], angle: 4, soft: 0, candela: 9, color: '#ffd8a4', size: 0.05 });
    }
  }
  // the video wall's own light on the floor and the desks in front of it, and the hung screen's
  for (const w of plan.screenWalls) {
    const n = Math.max(2, Math.round(w.w / 1.6));
    const [nx, nz] = [Math.sin(w.ry), Math.cos(w.ry)];
    for (let i = 0; i < n; i++) {
      const along = ((i + 0.5) / n - 0.5) * w.w;
      const [x, z] = [w.x + nx * 0.32 + nz * along, w.z + nz * 0.32 - nx * along];
      out.push({ at: [x, w.y, z], aim: [x + nx, w.y - 0.5, z + nz], angle: 1.4, soft: 0.6, candela: 2.6, color: '#cfe4ff', size: 0.25 });
    }
  }
  for (const h of plan.hungScreens) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const d = h.w / 2 + 0.3;
    out.push({ at: [h.x + dx * d, h.y, h.z + dz * d], aim: [h.x + dx * (d + 1), h.y - 0.9, h.z + dz * (d + 1)], angle: 1.3, soft: 0.6, candela: 1.8, color: '#d8ecff', size: 0.2 });
  }
  // 2.1: the lamp over the pool table, its three shades
  for (const d of plan.dressing) if (d.kind === 'billiard-lamp') {
    for (const k of [-0.6, 0, 0.6]) {
      const [x, z] = [d.x + Math.cos(d.ry) * k, d.z - Math.sin(d.ry) * k];
      out.push({ at: [x, 1.9, z], aim: [x, 0, z], angle: 1.1, soft: 0.7, candela: 4.2, color: '#fff0d2', size: 0.08 });
    }
  }
  // and the rail of lamps on the car in the pit
  for (const d of plan.dressing) if (d.kind === 'showcar') {
    const [c, s] = [Math.cos(d.ry), Math.sin(d.ry)];
    const top = over(d.room, d.x, d.z);
    for (const lz of SHOWCAR_RAIL.z) {
      const [ax, az, bz] = [SHOWCAR_RAIL.x + 0.07, lz, lz * 0.8];
      out.push({ at: [d.x + ax * c + az * s, top - 0.36, d.z - ax * s + az * c], aim: [d.x + 0.3 * c + bz * s, 0.8, d.z - 0.3 * s + bz * c], angle: 0.5, soft: 0.7, candela: 95, color: '#fff4e2', size: 0.05 });
    }
  }
  for (const c of chandeliers) {
    const R = ROOMS[c.room]!;
    out.push({ at: [c.x, c.y - c.size * 0.62, c.z], aim: [c.x, 0, c.z], angle: 4, soft: 0, candela: 20 * c.size, color: '#ffecd2', size: 0.22 * c.size });
    void R;
  }
  for (const p of decor.props) {
    // 2.1: a wall lamp's glow up and down its wall, a picture lamp's on its picture
    if (p.kind === 'sconce') out.push({ at: [p.x + Math.sin(p.ry) * 0.2, p.y, p.z + Math.cos(p.ry) * 0.2], aim: [p.x, 0, p.z], angle: 4, soft: 0, candela: 2.1 * (ROOMS[p.room]?.sconce ?? 1), color: '#ffdca8', size: 0.06 });
    if (p.kind === 'picture-light') {
      const [nx, nz] = [Math.sin(p.ry), Math.cos(p.ry)];
      out.push({ at: [p.x + nx * 0.34, p.y + 0.1, p.z + nz * 0.34], aim: [p.x, p.y - 0.8, p.z], angle: 0.95, soft: 0.8, candela: 3.4 * (ROOMS[p.room]?.sconce ?? 1), color: '#ffe6bf', size: 0.08 });
    }
    if (p.kind === 'lamp-floor') out.push({ at: [p.x, p.size * 0.88, p.z], aim: [p.x, 0, p.z], angle: 4, soft: 0, candela: 9, color: '#ffe0b8', size: 0.12 });
  }
  return out;
}
