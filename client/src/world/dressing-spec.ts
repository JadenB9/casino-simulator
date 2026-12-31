// 2.1: what dresses the rooms, as data: the kinds of it, their sizes and the solids they are to the
// floor plan (layout.ts). dressing.ts draws it; rooms.ts places it.

import type { PropKind } from './decor.ts';
import type { FloorPlan, Solid } from './layout.ts';
import type { RoomId } from './rooms.ts';
import { PICS, type PicId } from './wall-art.ts';

/** How a picture is framed: its bar's width and depth, what it's made of, and a bead round the picture. */
export const FRAMES = {
  gilt: { w: 0.062, d: 0.042, mat: 'lacquer-gold', bead: null },
  black: { w: 0.036, d: 0.034, mat: 'lacquer', bead: 'brass' },
  walnut: { w: 0.05, d: 0.036, mat: 'wood', bead: 'brass' },
  /** A tin sign, straight on the wall. */
  tin: { w: 0, d: 0.012, mat: 'steel', bead: null },
} as const;
export type FrameKind = keyof typeof FRAMES;

/** A thing on a wall: its middle on the wall's face, the way it faces, its size and its height there. */
export interface OnWall {
  x: number;
  z: number;
  ry: number;
  y: number;
}

/** Room-local in rooms.ts, world in the plan. */
export type DressingItem =
  /** A picture `h` tall (its frame outside that), with a brass lamp over it. */
  | ({ kind: 'art'; pic: PicId; h: number; frame?: FrameKind; lamp?: boolean } & OnWall)
  | ({ kind: 'mirror'; w: number; h: number } & OnWall)
  /** Wall lamps in a row along one wall. */
  | { kind: 'sconces'; at: [number, number][]; ry: number; y?: number }
  /** A wall clock `r` across its middle; `zone` is where it tells the time (with its name under it). */
  | ({ kind: 'clock'; r: number; zone?: string; name?: string } & OnWall)
  /** The bar's stage (its middle on the floor), the piano and the microphone on it. */
  | { kind: 'stage'; x: number; z: number; w: number; d: number }
  /** The poker room's cup, roped off. */
  | { kind: 'cup'; x: number; z: number }
  /** A car on a low platform behind ropes: `ropes` are the sides that have them. */
  | { kind: 'showcar'; x: number; z: number; ry: number; car: string }
  /** A lamp of three green shades, low over the pool table. */
  | { kind: 'billiard-lamp'; x: number; z: number; ry: number }
  /** Bunting from one point to another, just under the ceiling. */
  | { kind: 'bunting'; from: [number, number]; to: [number, number] }
  /** One of the packs' small things, anywhere: on a wall, on a table. `size` as props.ts has it. */
  | { kind: 'thing'; thing: PropKind; x: number; y: number; z: number; ry: number; size?: number; color?: string; solid?: [number, number, number] };

export type PlacedDressing = DressingItem & { room: RoomId };

/** The stage's height, how far its players stand on it, and the show car's platform. */
export const STAGE = { h: 0.24 };
export const SHOWCAR = { w: 2.7, l: 5.2, h: 0.16 };
/** The rail of lamps over its open side and where they hang along it, and the wall behind, with its name on it (its own frame). */
export const SHOWCAR_RAIL = { x: -1.5, z: [-1.5, 0, 1.5], wall: 1.45 } as const;
/** The cup's ropes: posts at the corners of a square this wide. */
export const CUP = { side: 1.4 };
export const SCONCE_Y = 2.05;

export const picWidth = (pic: PicId, h: number): number => (h * PICS[pic][2]) / PICS[pic][3];

/** The dressing's solids: what stands, and what hangs where a tall thing might stand in front of it. */
export function dressingSolids(plan: FloorPlan, ceilingAt: (plan: FloorPlan, x: number, z: number) => number): Solid[] {
  const out: Solid[] = [];
  const count = new Map<string, number>();
  for (const d of plan.dressing) {
    const n = (count.get(d.kind) ?? 0) + 1;
    count.set(d.kind, n);
    const id = `${d.kind}-${n}`;
    const wall = (p: OnWall, w: number, h: number, deep: number) =>
      out.push({ id, group: id, x: p.x + Math.sin(p.ry) * (deep / 2), z: p.z + Math.cos(p.ry) * (deep / 2), w, d: deep, yaw: p.ry, y0: p.y - h / 2, y1: p.y + h / 2, room: d.room, wall: true });
    switch (d.kind) {
      case 'art': {
        const f = FRAMES[d.frame ?? 'black'];
        wall({ ...d, y: d.y + (d.lamp ? 0.06 : 0) }, picWidth(d.pic, d.h) + 2 * f.w, d.h + 2 * f.w + (d.lamp ? 0.12 : 0), 0.05);
        break;
      }
      case 'mirror':
        wall(d, d.w + 0.12, d.h + 0.12, 0.05);
        break;
      case 'clock':
        wall(d, 2 * d.r + 0.06, 2 * d.r + 0.06, 0.06);
        // (the city clocks are part of the cashier's cage: they hang on its band)
        if (d.zone) out[out.length - 1]!.group = 'cashier';
        break;
      case 'sconces':
        d.at.forEach(([x, z], i) => out.push({ id: `${id}-${i + 1}`, group: `${id}-${i + 1}`, x: x + Math.sin(d.ry) * 0.055, z: z + Math.cos(d.ry) * 0.055, w: 0.14, d: 0.11, yaw: d.ry, y0: (d.y ?? SCONCE_Y) - 0.25, y1: (d.y ?? SCONCE_Y) + 0.25, room: d.room, wall: true }));
        break;
      case 'stage':
        out.push({ id, group: id, x: d.x, z: d.z, w: d.w, d: d.d, yaw: 0, y0: 0, y1: 1.7, room: d.room, floor: true });
        break;
      case 'cup':
        out.push({ id, group: id, x: d.x, z: d.z, w: CUP.side + 0.32, d: CUP.side + 0.32, yaw: 0, y0: 0, y1: 1.54, room: d.room, floor: true });
        break;
      case 'showcar':
        out.push({ id, group: id, x: d.x, z: d.z, w: SHOWCAR.w, d: SHOWCAR.l, yaw: d.ry, y0: 0, y1: 1.5, room: d.room, floor: true });
        break;
      case 'billiard-lamp':
        out.push({ id, group: id, x: d.x, z: d.z, w: 1.7, d: 0.4, yaw: d.ry, y0: 1.86, y1: ceilingAt(plan, d.x, d.z), room: d.room });
        break;
      case 'thing':
        if (d.solid) out.push({ id, group: id, x: d.x + Math.sin(d.ry) * (d.solid[1] / 2), z: d.z + Math.cos(d.ry) * (d.solid[1] / 2), w: d.solid[0], d: d.solid[1], yaw: d.ry, y0: d.y, y1: d.y + d.solid[2], room: d.room, wall: true });
        break;
      case 'bunting':
        break;
    }
  }
  return out;
}
