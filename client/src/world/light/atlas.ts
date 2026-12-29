// Where the casino's baked light lives, worked out from the floor plan alone, so the baker
// (bake.ts), the loader (load.ts) and the shaders (render/gi.ts) agree without storing any of it:
//
//   - the volume: light from every direction at points half a metre apart through every room
//     (second-order spherical harmonics), for everything that isn't a wall, floor or ceiling and
//     for everything that moves;
//   - the surface map: the light landing on each room's floor, ceiling and four walls, a texel
//     every eight centimetres, laid out as the whole building's floor and ceiling seen from above
//     with each room's walls unrolled in a strip below. A wall's place in it follows from where
//     the wall is, so no mesh needs a second set of UVs.
//
// Every room's edges are on whole metres, so the volume's points (at .25 and .75 of each metre)
// never sit in a wall, and a table of one entry per square metre says which room a point is in.
// Light is only ever read from the room a surface belongs to: none leaks through a wall.

import { PIT_CEILING, type FloorPlan, type PlannedRoom } from '../layout.ts';

/** Surface-map texels per metre. */
export const TEXELS = 12;
/**
 * How far out from a room's edge its walls' light is traced, metres: clear of the panelling and its
 * rail. Whatever hangs further out than this covers the points behind it, so it takes the volume's
 * light instead (render/gi.ts); reading the wall's, a picture in a deep frame would be black.
 */
export const WALL_SKIN = 0.09;
/** Volume points per metre. */
export const PER_M = 2;
/** The volume's height: its layers, half a metre apart from 0.25 m up. */
export const LAYERS = 14;
/** Empty texels round every wall strip. */
const PAD = 2;

export interface RoomLight {
  id: string;
  index: number;
  /** Its walls' faces. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Its highest ceiling and its lowest (a tray's band, the pit's surround). */
  top: number;
  low: number;
  /** Where its wall strip starts in the surface map (texels): the north, south, west and east walls, side by side. */
  u: number;
  v: number;
  /** Where its reflections are captured from. */
  eye: [number, number, number];
}

export interface LightAtlas {
  /** The building, in whole metres: the table's and the volume's extent. */
  x0: number;
  z0: number;
  w: number;
  d: number;
  /** The volume's points: across, up, along. */
  nx: number;
  ny: number;
  nz: number;
  /** The surface map's size in texels: the floor at (0, 0), the ceiling at (w * TEXELS, 0), the walls below. */
  width: number;
  height: number;
  rooms: RoomLight[];
  /** The room index of each square metre (x + z * w), -1 for none. */
  cells: Int16Array;
}

/** The ceiling's height over a point of a room, as room.ts builds it. */
export function ceilingHeight(plan: FloorPlan, r: PlannedRoom, x: number, z: number): number {
  const s = r.style;
  if (s.kind === 'coffer') {
    const P = plan.pit;
    return x > P.x0 && x < P.x1 && z > P.z0 && z < P.z1 ? PIT_CEILING : s.ceiling;
  }
  if (s.kind === 'tray') {
    const I = r.inner;
    const band = Math.min(1.3, (I.x1 - I.x0) / 5, (I.z1 - I.z0) / 5);
    return x > I.x0 + band && x < I.x1 - band && z > I.z0 + band && z < I.z1 - band ? s.ceiling : s.ceiling - 0.42;
  }
  return s.ceiling;
}

export function lightAtlas(plan: FloorPlan): LightAtlas {
  const x0 = Math.min(...plan.rooms.map((r) => r.bounds.x0));
  const z0 = Math.min(...plan.rooms.map((r) => r.bounds.z0));
  const w = Math.max(...plan.rooms.map((r) => r.bounds.x1)) - x0;
  const d = Math.max(...plan.rooms.map((r) => r.bounds.z1)) - z0;
  const width = w * TEXELS * 2;
  const cells = new Int16Array(w * d).fill(-1);
  const rooms: RoomLight[] = [];
  let u = PAD;
  let v = d * TEXELS + PAD;
  let shelf = 0;
  plan.rooms.forEach((r, index) => {
    const B = r.bounds;
    for (let z = B.z0; z < B.z1; z++) for (let x = B.x0; x < B.x1; x++) cells[x - x0 + (z - z0) * w] = index;
    const I = r.inner;
    const top = r.style.kind === 'coffer' ? PIT_CEILING : r.style.ceiling;
    const low = r.style.kind === 'tray' ? r.style.ceiling - 0.42 : r.style.ceiling;
    const long = Math.ceil(2 * (I.x1 - I.x0 + I.z1 - I.z0) * TEXELS) + 4 * PAD;
    const tall = Math.ceil(low * TEXELS) + PAD;
    if (u + long > width) {
      u = PAD;
      v += shelf;
      shelf = 0;
    }
    rooms.push({ id: r.id, index, x0: I.x0, x1: I.x1, z0: I.z0, z1: I.z1, top, low, u, v, eye: [r.cx, Math.min(2.3, low - 0.6), r.cz] });
    u += long;
    shelf = Math.max(shelf, tall);
  });
  return { x0, z0, w, d, nx: w * PER_M, ny: LAYERS, nz: d * PER_M, width, height: v + shelf, rooms, cells };
}

/** Which wall of the strip: its start along the strip (texels past the room's `u`). */
export function wallStart(r: RoomLight, wall: 0 | 1 | 2 | 3): number {
  const w = (r.x1 - r.x0) * TEXELS;
  const d = (r.z1 - r.z0) * TEXELS;
  return wall === 0 ? 0 : wall === 1 ? w + PAD : wall === 2 ? 2 * (w + PAD) : 2 * (w + PAD) + d + PAD;
}

export { PAD as WALL_PAD };

/**
 * The shaders' table: three texels per square metre, stacked: the room's faces (x0, x1, z0, z1),
 * then (low ceiling, top ceiling, u, v), then the reflections' eye and layer. A square metre in no
 * room has x1 <= x0.
 */
export function roomTable(a: LightAtlas): Float32Array {
  const out = new Float32Array(a.w * a.d * 3 * 4);
  const rows = a.w * a.d * 4;
  a.cells.forEach((id, i) => {
    const r = a.rooms[id];
    if (!r) return;
    out.set([r.x0, r.x1, r.z0, r.z1], i * 4);
    out.set([r.low, r.top, r.u, r.v], rows + i * 4);
    out.set([...r.eye, r.index], rows * 2 + i * 4);
  });
  return out;
}

/** The surface map's light, packed in 8 bits on a log scale: steps of about two percent, whatever the brightness. */
export const PACK_GAIN = 8;
export const PACK_STOPS = Math.log2(1 + 32 * PACK_GAIN);
export const packLight = (e: number): number => Math.log2(1 + Math.max(0, e) * PACK_GAIN) / PACK_STOPS;
export const unpackLight = (p: number): number => (2 ** (p * PACK_STOPS) - 1) / PACK_GAIN;
