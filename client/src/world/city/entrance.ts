// The casino's elevator. 2.2.2: a bank of one car like every other floor's (bank.ts), its front set back
// in the lobby's doorway under the Casino Simulator sign, its car just outside the south wall. (It
// was the street's double doors before, sliding apart: a door with handles in an opening wider than
// it, with the brick of the wall showing either side.) The doorway is lined from the wall's face to
// the front, so nothing shows between the two; over it is a lit strip that says what it is, and
// beside it the board of floors (entrance-signs.ts).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Batch } from '../batch.ts';
import type { GlowMerge } from '../lighting.ts';
import type { Mats } from '../materials.ts';
import type { Box, Collider } from '../collision.ts';
import type { LiftBank } from '../../../../shared/src/lifts.ts';
import { Bank } from './bank.ts';
import { BOARD_SIZE, STRIP_SIZE, signPlanes, signTexture } from './entrance-signs.ts';

/** The doorway (from the floor plan): its middle along x, its width and height, the wall's line. */
export interface Doorway {
  x: number;
  z: number;
  width: number;
  height: number;
}

/** The wall's half thickness either side of its line (m). */
const WALL = 0.15;
/** Everyone arrives in the lobby a couple of metres from these doors: they're called from nearer than others. */
const SENSE = 1.8;

/**
 * The plan's box that keeps the street doors shut (collide.ts): the one standing on the floor in
 * the doorway. The wall's piece over the door (the lintel, from the doors' top up to the ceiling)
 * has the same footprint and comes first, so the height is what tells them apart: open the lintel
 * and the doorway stays shut.
 */
export function doorwayBox(col: Collider, door: Doorway): Box | null {
  return (
    col.boxes.find(
      (b) =>
        b.bottom === 0 &&
        b.top >= door.height - 0.05 &&
        Math.abs(b.cx - door.x) < 0.05 &&
        Math.abs(b.cz - door.z) < 0.25 &&
        b.hx > door.width / 2 - 0.2 &&
        b.hx < door.width / 2 + 0.3,
    ) ?? null
  );
}

export class EntranceLift extends Bank {
  /** 2.2.1: the strip over the doors and the floors' board, as one piece. */
  private readonly names: THREE.BufferGeometry;

  constructor(spec: LiftBank, door: Doorway, batch: Batch, glow: GlowMerge, mats: Mats, col: Collider, panels: THREE.Texture) {
    // (its top just over the doorway's, its ends in the wall either side)
    super(spec, batch, glow, mats, col, { height: door.height + 0.04, clad: 'marble-black', trim: 'brass', door: 'lift-door', sense: SENSE }, panels);
    const box = (m: string, a: number, b: number, y0: number, y1: number, c: number, d: number, uv?: number) => batch.box(mats.get(m), (a + b) / 2, (y0 + y1) / 2, (c + d) / 2, b - a, y1 - y0, d - c, uv);
    // the doorway's sides and top, lined in the front's stone from the wall's face to the front, and its floor
    const face = door.z - WALL;
    const front = spec.z / 100;
    const [x0, x1] = [door.x - door.width / 2, door.x + door.width / 2];
    box('marble-black', x0, x0 + 0.02, 0, door.height, face - 0.004, front, 1.2);
    box('marble-black', x1 - 0.02, x1, 0, door.height, face - 0.004, front, 1.2);
    box('marble-black', x0, x1, door.height - 0.02, door.height, face - 0.004, front, 1.2);
    box('marble-black', x0, x1, 0, 0.012, face - 0.004, front, 1.2);
    // 2.2.1: on the lobby's side, what it is: a lit strip over the doors and the floors on a board beside
    // them, brass round each
    const signs = signPlanes();
    const sy = door.height + 0.21;
    const bx = door.x - door.width / 2 - 0.56;
    const by = 1.68;
    const turn = new THREE.Matrix4().makeRotationY(Math.PI);
    signs.strip.applyMatrix4(turn).translate(door.x, sy, face - 0.032);
    signs.board.applyMatrix4(turn).translate(bx, by, face - 0.032);
    this.names = mergeGeometries([signs.strip, signs.board]);
    const rim = (x: number, y: number, w: number, h: number) => box('brass', x - w / 2 - 0.018, x + w / 2 + 0.018, y - h / 2 - 0.018, y + h / 2 + 0.018, face - 0.028, face);
    rim(door.x, sy, STRIP_SIZE.w, STRIP_SIZE.h);
    rim(bx, by, BOARD_SIZE.w, BOARD_SIZE.h);
    // the plan's own box in the doorway kept the street doors shut: the bank's stand in it now
    const shut = doorwayBox(col, door);
    if (shut) shut.walk = shut.cam = false;
    else console.warn('the elevator found no box in the lobby’s doorway: it may never let anyone through');
  }

  /** The signs (drawn here, not in the constructor: the unit tests build the elevator without a page). */
  load(): void {
    const named = new THREE.Mesh(this.names, new THREE.MeshBasicMaterial({ map: signTexture(), color: new THREE.Color().setScalar(1.15) }));
    named.name = 'lift-names';
    this.group.add(named);
  }
}
