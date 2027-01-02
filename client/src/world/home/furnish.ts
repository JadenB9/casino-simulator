// v7: what's in the apartment: the rooms as the step you've reached leaves them (oak floors and cream
// walls; marble, walnut panelling, a fireplace and a wet bar; gold fittings and the terrace with its
// pool, hot tub and fire pit) and the pieces you own, each in its place (plan.ts SLOTS).
//
// Everything drawn is a piece of the home pack (pack.ts), stood in the flat's one stage (stage.ts);
// here is where each piece goes, what of it is solid, which lamps it lights, and what about it moves
// (the television's picture, the fish). A change to what you own touches only the slots it changes.

import * as THREE from 'three';
import { makeReady } from '../../render/ready.ts';
import type { Mats } from '../materials.ts';
import { hdr } from '../materials.ts';
import { Collider } from '../collision.ts';
import type { Kit } from '../city/kit.ts';
import { HOME_ITEMS, pieceIn, type HomeItem, type HomePlace, type HomeSlot } from '../../../../shared/src/estate.ts';
import { GUNS, type GunItem } from '../../../../shared/src/arms.ts';
import { gunModel, disposeGun } from '../arms/models.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { APT, BATH, BEDROOM, FIREPLACE, HALL, SLOTS, TABLET, TERRACE, standAt, type SlotPlace } from './plan.ts';
import { Channel } from './surfaces.ts';
import { homeMaps, lightFlat, stirFlat, type Lamp } from './look.ts';
import { homePack, loadHome } from './pack.ts';
import { Stage, standAlone, type Standing } from './stage.ts';
import { Tank } from './fish.ts';
import { Wear, finishOf } from './wear.ts';
import type { Look } from '../city/street/skin.ts';
import { CLOTH_Y, TABLE_HALF, buildTable } from '../play/billiards/table.ts';
import { FOOT, artMesh, buildMachines, type Cab } from '../play/arcade/index.ts';
import type { Machine } from '../../../../shared/src/play/arcade.ts';

/** v7.2: the pieces that move or are drawn whole (the television's picture, the fish). */
export interface Live {
  group: THREE.Group;
  updates: ((dt: number, calm?: boolean) => void)[];
  disposers: (() => void)[];
  /** 2.2: the television's picture and the tank, for whoever works them (things.ts). */
  channel?: Channel;
  tank?: Tank;
}

/** A piece of the pack to stand somewhere. */
interface Put {
  name: string;
  at: THREE.Matrix4;
}

const UP = new THREE.Vector3(0, 1, 0);
/** Lamps' colours: a shaded bulb's, a flame's. */
const WARM = new THREE.Color(1, 0.72, 0.42);
const FIRE = new THREE.Color(1, 0.42, 0.13);

/** A slot's own frame: pieces are laid out facing +z from its middle, then turned and moved into place. */
class At {
  private readonly c: number;
  private readonly s: number;
  readonly puts: Put[] = [];
  readonly lamps: Lamp[] = [];
  /** 2.2: what's built in code here (the games'), made when there are materials to make it in. */
  readonly worn: ((high: boolean) => Wear)[] = [];
  /** 2.2: the machines standing here (in the world), for whoever draws their faces. */
  readonly cabs: Omit<Cab, 'at'>[] = [];

  constructor(
    private readonly col: Collider,
    readonly p: { x: number; z: number; yaw: number },
    readonly live: Live,
    /** v7.2: everything this far up (a store's platform under a room set). */
    private readonly lift = 0,
  ) {
    this.c = Math.cos(p.yaw);
    this.s = Math.sin(p.yaw);
  }

  /** Local (x, z) to world. */
  w(x: number, z: number): { x: number; z: number } {
    return { x: this.p.x + x * this.c + z * this.s, z: this.p.z - x * this.s + z * this.c };
  }

  /** Stand a piece of the pack at local (x, y, z), turned `yaw` in the slot. */
  put(name: string, x = 0, y = 0, z = 0, yaw = 0): void {
    const m = this.w(x, z);
    this.puts.push({ name, at: new THREE.Matrix4().makeRotationAxis(UP, this.p.yaw + yaw).setPosition(m.x, y + this.lift, m.z) });
  }

  /** The slot's own frame in the world. */
  get frame(): THREE.Matrix4 {
    return new THREE.Matrix4().makeRotationAxis(UP, this.p.yaw).setPosition(this.p.x, this.lift, this.p.z);
  }

  /** One of the arcade's machines, its front to +z. */
  machine(g: Machine): void {
    const cab = { g, x: this.p.x, z: this.p.z, ry: this.p.yaw, y: this.lift };
    const F = FOOT[g];
    this.cabs.push(cab);
    this.worn.push((high) => {
      const w = new Wear();
      buildMachines(w.add, [{ at: '', ...cab }], high);
      w.shadow(this.frame, -F.x, F.x, F.z0, F.z1);
      return w;
    });
    this.solid(-F.x, F.x, F.z0, F.z1, F.h);
  }

  /** Something drawn on its own at local (x, y, z). */
  place(o: THREE.Object3D, x: number, y: number, z: number, yaw = 0): void {
    const m = this.w(x, z);
    o.position.set(m.x, y + this.lift, m.z);
    o.rotation.y = this.p.yaw + yaw;
    this.live.group.add(o);
  }

  /** Solid to the walker, by its local corners. */
  solid(x0: number, x1: number, z0: number, z1: number, top = 1.2): void {
    const m = this.w((x0 + x1) / 2, (z0 + z1) / 2);
    this.col.box(m.x, m.z, x1 - x0, z1 - z0, this.p.yaw, top + this.lift);
  }

  /** A lamp lighting what's round it from local (x, y, z), `k` strong. */
  lamp(x: number, y: number, z: number, k: number, color: THREE.Color = WARM, fire = false): void {
    const m = this.w(x, z);
    this.lamps.push({ x: m.x, y: y + this.lift, z: m.z, color: color.clone().multiplyScalar(k), ...(fire ? { fire } : {}) });
  }
}

type Builder = (a: At, style: string) => void;

/** The billiard table's wood and its metal. */
const POOL_WOOD: Look = { of: 'plain', tint: '#b98a5e', rough: 0.4 };
const POOL_BRASS: Look = { of: 'plain', tint: '#c9a25a', rough: 0.26, metal: 1 };
/** Where on the west wall the cues hang. */
const CUES_Z = 82.6;

const BUILD: Record<HomeSlot, Builder> = {
  sofa(a, style) {
    a.put(`sofa-${style}`);
    if (style === 'chesterfield') {
      a.solid(-1.3, 1.3, -0.45, 0.47, 0.82);
      a.solid(-0.6, 0.6, 0.95, 1.55, 0.42);
      return;
    }
    const W = style === 'velvet' ? 3.4 : 2.8;
    // (the velvet one's an L)
    if (style === 'velvet') a.solid(W / 2 - 0.9, W / 2, 0.45, 1.6, 0.52);
    a.solid(-W / 2, W / 2, -0.45, 0.45, 0.85);
    // the low table in front
    a.solid(-0.6, 0.6, 0.95, 1.55, 0.4);
  },
  tv(a, style) {
    const w = style === 'cinema' ? 4.4 : style === '85' ? 1.9 : 1.24;
    const h = style === 'cinema' ? 2.2 : style === '85' ? 1.08 : 0.72;
    const y = style === 'cinema' ? 0.7 : 1.05;
    a.put(`tv-${style}`);
    a.solid(-1.2, 1.2, -0.5, 0.0, 0.45);
    // v7.2: the picture: the casino's own channel, playing
    const channel = (a.live.channel = new Channel());
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), new THREE.MeshBasicMaterial({ map: channel.texture, color: hdr('#ffffff', 0.9), toneMapped: false }));
    screen.name = 'home:tv';
    a.place(screen, 0, y + h / 2, -0.025);
    a.lamp(0, y + h / 2, 0.35, style === 'cinema' ? 0.9 : 0.35, new THREE.Color(0.55, 0.72, 1));
    a.live.updates.push((dt) => channel.update(dt));
    a.live.disposers.push(() => {
      channel.dispose();
      screen.geometry.dispose();
      (screen.material as THREE.Material).dispose();
    });
  },
  bed(a, style) {
    a.put(`bed-${style}`);
    if (style === 'round') {
      a.solid(-1.45, 1.45, -1.15, 1.75, 0.66);
      a.lamp(0, 1.55, -0.8, 0.35);
      return;
    }
    if (style === 'platform') {
      a.solid(-1.2, 1.2, -1.2, 1.2, 0.62);
      for (const s of [-1, 1]) a.lamp(s * 1.4, 0.74, -0.85, 0.3);
      return;
    }
    const W = style === 'canopy' ? 2.0 : 1.6;
    a.solid(-W / 2 - 0.05, W / 2 + 0.05, -1.18, 1.1, 0.76);
    for (const s of [-1, 1]) a.lamp(s * (W / 2 + 0.4), 0.98, -0.78, 0.34);
  },
  rug(a, style) {
    a.put(`rug-${style}`);
  },
  art(a, style) {
    a.put(`art-${style}`);
    if (style === 'master') a.lamp(0, 2.42, 0.3, 0.4);
  },
  plant(a, style) {
    a.put(`plant-${style}`);
    if (style === 'olive') a.solid(-0.5, 0.5, -0.5, 0.5, 1.2);
    else if (style === 'palm') a.solid(-0.35, 0.35, -0.35, 0.35, 1.2);
    else if (style === 'bonsai') a.solid(-0.28, 0.28, -0.28, 0.28, 1.2);
    else a.solid(-0.32, 0.32, -0.32, 0.32, 1);
  },
  chandelier(a, style) {
    a.put(`chandelier-${style}`);
    a.lamp(0, style === 'crystal' ? 2.6 : 2.7, 0, style === 'crystal' ? 2.6 : 1.7);
  },
  dining(a, style) {
    a.put(`dining-${style}`);
    const W = style === 'marble' ? 3.4 : style === 'glass' ? 2.6 : 2.2;
    a.solid(-W / 2, W / 2, -0.55, 0.55, style === 'glass' ? 0.75 : 0.77);
  },
  bath(a, style) {
    bathroom(a, style);
  },
  kitchen(a, style) {
    // v7.4: the Modern Kitchen is the run itself (its units, the steel fridge, the hob: `rooms`)
    if (style === 'modern') return;
    if (style === 'chef') {
      // an island with stools, facing the range
      a.put('kitchen-island');
      a.put('lamp-caps');
      a.solid(-1.7, 1.7, 1.1, 2.3, 0.94);
      a.lamp(0, 1.62, 1.61, 0.8);
      a.lamp(0, 1.68, -1.35, 0.25);
      return;
    }
    a.put('kitchen-espresso');
  },
  bar(a, style) {
    a.put(`bar-${style}`);
    if (style === 'wine') {
      a.solid(-2.2, 2.2, -0.02, 0.44, 2.6);
      a.lamp(0, 2.2, 0.75, 0.45);
    } else a.solid(-0.45, 0.45, 0.05, 0.55, 0.84);
  },
  aquarium(a, style) {
    const w = style === 'shark' ? 6.4 : 3.2;
    const h = style === 'shark' ? APT.height - 0.2 : 1.5;
    const y = style === 'shark' ? 0.05 : 0.7;
    a.put(`aquarium-${style}`);
    // v7.2: the fish (and two sharks) swimming
    const tank = (a.live.tank = new Tank(w, h, style === 'shark'));
    a.place(tank.group, 0, y, 0.175);
    a.live.updates.push((dt, calm) => tank.update(dt, !!calm));
    a.live.disposers.push(() => tank.dispose());
    const blue = new THREE.Color(0.2, 0.62, 1);
    if (style === 'shark') for (const x of [-1.9, 1.9]) a.lamp(x, 1.7, 1.0, 1.5, blue);
    else a.lamp(0, 1.4, 0.95, 1.0, blue);
    a.solid(-w / 2 - 0.08, w / 2 + 0.08, -0.2, 0.55, y + h);
  },
  piano(a, style) {
    a.put(`piano-${style}`);
    a.solid(-0.85, 0.85, -2.0, 0.66, 1.2);
    a.solid(-0.4, 0.4, 1.0, 1.4, 0.52);
  },
  // 2.2: the table billiards is played on (world/play/billiards), its lamp over it
  games(a) {
    a.worn.push((high) => {
      const w = new Wear((l) => (l === POOL_WOOD ? 'walnut' : finishOf(l)));
      buildTable(w.add, a.frame, { cloth: '#1f7a55', wood: POOL_WOOD, legs: POOL_WOOD, trim: POOL_BRASS }, high);
      w.shadow(a.frame, -TABLE_HALF.x + 0.05, TABLE_HALF.x - 0.05, -TABLE_HALF.y + 0.05, TABLE_HALF.y - 0.05, 0.7, 0.3);
      return w;
    });
    a.put('pool-lamp');
    a.solid(-TABLE_HALF.x, TABLE_HALF.x, -TABLE_HALF.y, TABLE_HALF.y, CLOTH_Y + 0.05);
    for (const x of [-0.6, 0.6]) a.lamp(x, 2.1, 0, 1.1);
    // the cues on the wall behind, so long as the table stands where that wall is
    const S = SLOTS.games;
    if (a.p.x === S.x && a.p.z === S.z && a.p.yaw === S.yaw) a.put('cue-rack', APT.x0 + 0.045 - S.x, 0, CUES_Z - S.z, Math.PI / 2);
  },
  arcade(a) {
    a.machine('runner');
    a.lamp(0, 1.5, 0.75, 0.35, new THREE.Color(0.95, 0.35, 0.9));
  },
  pinball(a) {
    a.machine('pinball');
    a.lamp(0, 1.5, 0.3, 0.3, new THREE.Color(1, 0.55, 0.25));
  },
  hoops(a) {
    a.machine('hoops');
    a.lamp(0, 2.3, 0.4, 0.4, new THREE.Color(1, 0.7, 0.4));
  },
  air(a) {
    a.machine('air');
    a.lamp(0, 1.3, 0, 0.3, new THREE.Color(0.35, 0.68, 1));
  },
  // (the card tables are the Hold'em table itself: poker.ts)
  cards() {},
  jukebox(a) {
    a.put('jukebox');
    a.solid(-0.42, 0.42, -0.31, 0.3, 1.5);
    a.lamp(0, 0.9, 0.7, 0.45, new THREE.Color(1, 0.46, 0.16));
  },
  safe(a, style) {
    a.put(`safe-${style}`);
    if (style === 'vault') a.solid(-1.0, 1.0, -0.1, 0.2, 2.2);
    else a.solid(-0.35, 0.35, -0.3, 0.3, 0.8);
  },
  trophy(a) {
    a.put('trophy-case');
    a.solid(-0.7, 0.7, -0.25, 0.25, 2);
    a.lamp(0, 1.8, 0.5, 0.3);
  },
  sculpture(a, style) {
    a.put(`sculpture-${style}`);
    a.solid(-0.5, 0.5, -0.5, 0.5, 2);
  },
  neon(a) {
    a.put('neon-sign');
    for (const x of [-0.6, 0.6]) a.lamp(x, 3.0, 0.4, 0.65, new THREE.Color(1, 0.16, 0.52));
  },
  telescope(a) {
    a.put('telescope-brass');
    a.solid(-0.35, 0.35, -0.35, 0.35, 1.3);
  },
  // v1.1:
  lamp(a, style) {
    a.put(`lamp-${style}`);
    if (style === 'crystal') {
      a.solid(-0.22, 0.22, -0.22, 0.22, 1.75);
      a.lamp(0, 1.6, 0, 1.1);
      return;
    }
    a.solid(-0.2, 0.2, -0.2, 0.2, 1.7);
    a.lamp(1.24, 1.5, 0, 1.1);
  },
  books(a, style) {
    const library = style === 'library';
    const W = library ? 3.6 : 2.4;
    a.put(`books-${style}`);
    a.solid(-W / 2, W / 2, -0.19, library ? 0.36 : 0.19, library ? APT.height - 0.05 : 2.0);
    if (library) a.lamp(0, 3.0, 0.9, 0.5);
  },
  desk(a, style) {
    // the chair's on the +z side, looking over the desk (and out of the window)
    a.put(`desk-${style}`);
    if (style === 'exec') {
      a.solid(-0.3, 0.3, 0.45, 1.05, 1.25);
      a.solid(-1.0, 1.0, -0.4, 0.4, 0.77);
      a.lamp(0, 1.15, 0.05, 0.25, new THREE.Color(0.5, 0.72, 1));
      return;
    }
    a.solid(-0.7, 0.7, -0.35, 0.35, 0.76);
    a.solid(-0.24, 0.24, 0.45, 0.9, 0.95);
    a.lamp(-0.5, 1.02, -0.1, 0.3);
  },
  grill(a, style) {
    a.put(`grill-${style}`);
    if (style === 'outdoor') {
      a.solid(-1.24, 1.24, -0.38, 0.38, 1.2);
      a.lamp(0, 1.1, 0.1, 0.18, FIRE, true);
    } else a.solid(-0.34, 0.34, -0.34, 0.34, 1.0);
  },
};

/**
 * v7.4: the en-suite's fittings, in the bath slot's frame (the room's middle):
 *   old     what the flat came with: dingy tiles to shoulder height, a yellowed tub with a
 *           mildewed curtain, a pedestal sink under a spotted mirror and a bare bulb
 *   marble  marble floor to ceiling, a walk-in shower behind glass, a floating walnut vanity
 *   spa     the marble with gold, a round copper tub, a rain shower, a lit ceiling
 */
function bathroom(a: At, style: string): void {
  // the room's inside in the slot's frame
  const X0 = BATH.x0 - a.p.x + 0.005;
  const X1 = BATH.x1 - a.p.x - 0.005;
  const Z1 = BATH.z1 - a.p.z - 0.005;
  a.put(`bath-${style}`);
  // the toilet by the east wall
  a.solid(X1 - 0.66, X1, -0.41, 0.01, 0.8);
  if (style === 'old') {
    a.solid(X0, X0 + 1.64, Z1 - 0.74, Z1, 0.56);
    a.solid(X0, X0 + 0.48, -1.16, -0.64, 0.88);
    a.lamp(X0 + 0.2, 1.9, -0.9, 0.6);
    return;
  }
  // the shower's two sheets of glass
  a.solid(X0 + 0.88, X0 + 0.94, Z1 - 1.12, Z1, 2.1);
  a.solid(X0, X0 + 0.9, Z1 - 1.12, Z1 - 1.08, 2.1);
  const vz0 = style === 'spa' ? -1.8 : -1.4;
  a.solid(X0, X0 + 0.56, vz0 - 0.02, -0.48, 0.95);
  a.lamp(X0 + 0.35, 2.05, (vz0 - 0.5) / 2, 0.8);
  if (style === 'spa') {
    a.solid(-0.3, 1.0, 0.3, 1.6, 0.6);
    a.lamp(0, 3.6, 0, 2.2);
  }
}

/** Where the rooms' own pieces are laid out from (scripts/furniture/home/rooms.mjs says the same). */
const ROOMS = { x: -140, z: 70, yaw: 0 } as const;

/** The rooms as step `t` leaves them, with the best kitchen owned: what's drawn, and what's solid of it. */
function rooms(col: Collider, live: Live, t: number, kitchen: 'old' | 'modern' | 'chef'): At {
  const a = new At(col, ROOMS, live);
  a.put(`rooms-${Math.min(3, t)}`);
  // the kitchen along the north glass: a run of base units and a worktop (always). v7.4: until a
  // new one is bought it's the old one the flat came with: tired laminate, a stained worktop, a
  // yellowed fridge and a two-ring stove
  const K = { x0: -141.4, x1: -131.6, z0: 58.08, z1: 58.8 };
  const F = { x0: -142.25, x1: -141.45, z0: 58.1, z1: 58.86 };
  a.put(kitchen === 'modern' && t >= 2 ? 'kitchen-walnut' : `kitchen-${kitchen}`, SLOTS.kitchen.x - ROOMS.x, 0, SLOTS.kitchen.z - ROOMS.z);
  col.box((K.x0 + K.x1) / 2, (K.z0 + K.z1) / 2, K.x1 - K.x0, K.z1 - K.z0 + 0.06, 0, 0.9);
  col.box((F.x0 + F.x1) / 2, (F.z0 + F.z1) / 2, F.x1 - F.x0, F.z1 - F.z0, 0, 2);
  // v7.4: the en-suite bathroom's own walls, west and north (the bedroom's partitions are its east and south)
  {
    const B = BATH;
    const w = B.wall;
    const H = APT.height;
    col.box(B.x0 - w / 2, (B.z0 - w + B.z1) / 2, w, B.z1 - B.z0 + w, 0, H);
    for (const [x0, x1] of [[B.x0 - w, B.door.x0], [B.door.x1, B.x1 + 0.05]] as const) col.box((x0 + x1) / 2, B.z0 - w / 2, x1 - x0, w, 0, H);
  }
  // the tablet by the elevator: the home's catalogue
  a.put('tablet', TABLET.x - ROOMS.x, 0, TABLET.z - ROOMS.z, TABLET.yaw);
  // the Grand step: a fireplace in the living room's wall, and a wet bar by the kitchen
  if (t >= 2) {
    const P = FIREPLACE;
    a.put(t >= 3 ? 'fireplace-gold' : 'fireplace', P.x - ROOMS.x, 0, P.z - ROOMS.z, Math.PI);
    a.lamp(P.x - ROOMS.x, 0.5, P.z - 0.55 - ROOMS.z, 1.5, FIRE, true);
    col.box(P.x, P.z - 0.1, 2.6, 0.9, 0, 1.28);
    a.put(t >= 3 ? 'wetbar-gold' : 'wetbar', -131 - ROOMS.x, 0, 65.8 - ROOMS.z);
    a.lamp(-131 - ROOMS.x, 1.75, 65.8 - ROOMS.z, 0.6);
    col.box(-131, 65.8, 1.8, 5.4, 0, 1.07);
  }
  terrace(a, col, t >= 3);
  return a;
}

/**
 * The terrace past the east glass: teak, a glass rail, a string of lamps; v7.4: the balcony is every
 * owner's; the infinity pool, the hot tub, the fire pit and the loungers are the Penthouse's.
 */
function terrace(a: At, col: Collider, full: boolean): void {
  const T = TERRACE;
  a.put('terrace');
  if (full) {
    a.put('terrace-pool');
    const P = { x0: -128.2, x1: -122.6, z0: 63.6, z1: 78.4 };
    const blue = new THREE.Color(0.25, 0.75, 1);
    for (const z of [67, 71, 75]) a.lamp((P.x0 + P.x1) / 2 - ROOMS.x, 0.7, z - ROOMS.z, 1.1, blue);
    col.box((P.x0 + P.x1) / 2 - 0.15, (P.z0 + P.z1) / 2, P.x1 - P.x0 + 0.3, P.z1 - P.z0 + 0.6, 0, 0.34);
    a.lamp(-125.4 - ROOMS.x, 1.0, 80.6 - ROOMS.z, 0.7, blue);
    col.post(-125.4, 80.6, 1.3, 0.62);
    a.lamp(-125.4 - ROOMS.x, 0.75, 61.6 - ROOMS.z, 1.6, FIRE, true);
    col.post(-125.4, 61.6, 0.8, 0.5);
    for (const z of [65.2, 68.2, 71.2, 74.2]) col.box(-129.15, z, 0.9, 0.7, 0, 0.42);
  }
  // the walker stays behind the rail
  col.box(T.x1, (T.z0 + T.z1) / 2, 0.2, T.z1 - T.z0, 0, 1.1);
  col.box((T.x0 + T.x1) / 2, T.z0, T.x1 - T.x0, 0.2, 0, 1.1);
  col.box((T.x0 + T.x1) / 2, T.z1, T.x1 - T.x0, 0.2, 0, 1.1);
}

export interface Furnished {
  group: THREE.Group;
  /** What stands in each slot now (null: empty). */
  pieces: Map<HomeSlot, HomeItem | null>;
  /** 2.2: and where, as it's drawn (a piece that would stand in another is back in its own place). */
  stands: Map<HomeSlot, { style: string; at: SlotPlace }>;
  /** 2.2: the arcade's machines standing now, by slot. */
  cabs(): [HomeSlot, Omit<Cab, 'at'>][];
  readonly channel: Channel | null;
  readonly tank: Tank | null;
  readonly tier: number;
  /** v7.2: every frame while you're home: the television's picture, the fish. */
  update(dt: number, calm?: boolean): void;
  dispose(): void;
}

/** One slot's piece (or the rooms themselves) as it stands: what to take away when it changes. */
interface Part {
  key: string;
  at: At;
  own: Collider;
  live: Live;
  standing: Standing | null;
  /** What of it is built in code. */
  worn: THREE.Mesh[];
}

/** An owner's flat: the rooms and the pieces, kept in step with what they own. */
export class Flat implements Furnished {
  readonly group = new THREE.Group();
  readonly pieces = new Map<HomeSlot, HomeItem | null>();
  stands = new Map<HomeSlot, { style: string; at: SlotPlace }>();
  /** Set when the rooms themselves changed: what they're mirrored in is out of date (zone.ts). */
  changed = false;
  private readonly parts = new Map<string, Part>();
  private stage: Stage | null = null;
  private rack: THREE.Mesh[] = [];
  tier = 1;

  constructor(
    private readonly mats: Mats,
    private readonly col: Collider,
  ) {
    this.group.name = 'home:furnished';
  }

  /** The pieces' shapes have come (or another quality's have): stand everything in them. */
  dress(stage: Stage): void {
    this.stage?.dispose();
    this.stage = stage;
    this.group.add(stage.group);
    for (const p of this.parts.values()) {
      p.standing = this.stand(p.at);
      this.wear(p);
    }
    this.changed = true;
  }

  /** The parts of it built in code, in the materials of the quality the pieces came in. */
  private wear(p: Part): void {
    for (const m of p.worn) this.unhang(m);
    p.worn = [];
    if (!this.stage) return;
    for (const make of p.at.worn) p.worn.push(...make(this.mats.quality === 'high').build(this.mats));
    for (const m of p.worn) this.group.add(m);
  }

  get channel(): Channel | null {
    return this.parts.get('tv')?.live.channel ?? null;
  }
  get tank(): Tank | null {
    return this.parts.get('aquarium')?.live.tank ?? null;
  }

  cabs(): [HomeSlot, Omit<Cab, 'at'>][] {
    return [...this.parts].flatMap(([slot, p]) => p.at.cabs.map((c) => [slot as HomeSlot, c] as [HomeSlot, Omit<Cab, 'at'>]));
  }

  private stand(at: At): Standing | null {
    const s = this.stage;
    return s && at.puts.flatMap((p) => s.put(p.name, p.at));
  }

  /**
   * Step `tier` and the pieces `owned` (picked per slot where the owner chose one, and standing
   * where they moved it, so long as it stands in nothing there). The card table is the Hold'em table
   * itself (home/poker.ts), not built here.
   */
  set(tier: number, owned: ReadonlySet<string>, picks: Partial<Record<HomeSlot, string>>, places: Partial<Record<HomeSlot, HomePlace>> = {}): void {
    const t = Math.max(1, tier);
    this.tier = t;
    // the units are the best kitchen owned, whatever stands in the slot: an espresso machine picked
    // there sits on the new worktop, it doesn't bring the old one back
    const chef = pieceIn('kitchen', owned, t, picks.kitchen ?? null)?.style === 'chef';
    const kitchen = !(owned.has('kitchen-modern') || owned.has('kitchen-chef')) ? 'old' : chef ? 'chef' : 'modern';
    if (this.part('rooms', `${t}|${kitchen}`, (own, live) => rooms(own, live, t, kitchen))) this.changed = true;
    const styles = new Map<HomeSlot, string>();
    for (const slot of Object.keys(SLOTS) as HomeSlot[]) {
      const item = pieceIn(slot, owned, t, picks[slot] ?? null);
      this.pieces.set(slot, item);
      if (item) styles.set(slot, item.style);
    }
    this.stands = standAt(styles, places, t);
    for (const slot of Object.keys(SLOTS) as HomeSlot[]) {
      const item = this.pieces.get(slot);
      // v7.4: no new bathroom yet: the old one
      const style = slot === 'bath' ? (item?.style ?? 'old') : item && !isPokerTable(item) ? item.style : null;
      if (style === null) {
        this.part(slot, '', null);
        continue;
      }
      const p = slot === 'bath' ? SLOTS.bath : this.stands.get(slot)!.at;
      const made = this.part(slot, `${style}|${p.x}|${p.z}|${p.yaw}`, (own, live) => {
        const a = new At(own, p, live);
        BUILD[slot](a, style);
        return a;
      });
      if (made && slot === 'bath') this.changed = true;
    }
    // v7.1: the gun wall on the games corner's wall: the owner's guns on a lit walnut board
    const guns = GUNS.filter((g) => owned.has(g.id));
    const hung = this.part('guns', guns.length ? guns.map((g) => g.id).join() : '', !guns.length ? null : (own, live) => {
      const a = new At(own, { x: GUN_WALL.x, z: GUN_WALL.z, yaw: Math.PI }, live);
      a.put(boardFor(guns.length).name);
      a.lamp(0, 2.55, 0.5, 0.45);
      return a;
    });
    if (hung) {
      for (const m of this.rack) this.unhang(m);
      this.rack = guns.length ? gunRack(guns) : [];
      for (const m of this.rack) this.group.add(m);
    }
    lightFlat(t, [...this.parts.values()].flatMap((p) => p.at.lamps));
  }

  private unhang(m: THREE.Mesh): void {
    m.geometry.dispose();
    m.removeFromParent();
  }

  /** Make part `name` again if its `key` is a new one ('' for nothing there); whether it was. */
  private part(name: string, key: string, make: ((own: Collider, live: Live) => At) | null): boolean {
    const was = this.parts.get(name);
    if ((was?.key ?? '') === key) return false;
    if (was) {
      this.drop(was);
      this.parts.delete(name);
    }
    if (!make) return true;
    const own = new Collider();
    const live: Live = { group: new THREE.Group(), updates: [], disposers: [] };
    const at = make(own, live);
    this.group.add(live.group);
    this.col.boxes.push(...own.boxes);
    this.col.posts.push(...own.posts);
    const part: Part = { key, at, own, live, standing: this.stand(at), worn: [] };
    this.parts.set(name, part);
    this.wear(part);
    return true;
  }

  private drop(p: Part): void {
    if (p.standing) this.stage?.take(p.standing);
    for (const m of p.worn) this.unhang(m);
    for (const d of p.live.disposers) d();
    for (const shape of [...p.own.boxes, ...p.own.posts]) this.col.remove(shape);
    p.live.group.removeFromParent();
  }

  update(dt: number, calm = false): void {
    stirFlat(dt, calm);
    for (const p of this.parts.values()) for (const u of p.live.updates) u(dt, calm);
  }

  dispose(): void {
    for (const p of this.parts.values()) this.drop(p);
    this.parts.clear();
    for (const m of this.rack) this.unhang(m);
    this.stage?.dispose();
    this.group.removeFromParent();
  }
}

/** The middle of the gun wall, in the games corner. */
const GUN_WALL = { x: -151.05, z: APT.z1 - 0.02 };
/**
 * 2.2.2: a board the size of the collection: for so many guns, its half width, how many hang in a
 * row, and the height of each row (scripts/furniture/home/rooms.mjs makes them).
 */
const GUN_BOARDS = [
  { upTo: 1, name: 'gun-board-1', half: 0.62, perRow: 1, rows: [1.98] },
  { upTo: 2, name: 'gun-board-2', half: 0.68, perRow: 1, rows: [2.24, 1.74] },
  { upTo: 3, name: 'gun-board-3', half: 0.7, perRow: 1, rows: [2.35, 1.8, 1.25] },
  { upTo: 6, name: 'gun-board-6', half: 1.32, perRow: 2, rows: [2.35, 1.8, 1.25] },
  { upTo: 9, name: 'gun-board-9', half: 1.95, perRow: 3, rows: [2.35, 1.8, 1.25] },
  { upTo: Infinity, name: 'gun-board', half: 2.65, perRow: 4, rows: [2.35, 1.8, 1.25] },
] as const;
const boardFor = (n: number) => GUN_BOARDS.find((b) => n <= b.upTo)!;

/**
 * The guns hung on the wall in rows, barrels pointing left, merged per material (a draw call a
 * finish, however many guns).
 */
function gunRack(guns: readonly GunItem[]): THREE.Mesh[] {
  const { half, perRow, rows } = boardFor(guns.length);
  return mergedGuns(guns, 'home:guns', (model, i) => {
    const col = i % perRow;
    const x = GUN_WALL.x + half - 0.1 - (col + 0.5) * ((half * 2 - 0.2) / perRow);
    // lying flat against the board, the barrel to the left (-x), the grip down
    model.rotation.set(0, -Math.PI / 2, 0);
    model.position.set(x + (model.userData.length as number) / 2, rows[Math.min(rows.length - 1, Math.floor(i / perRow))]!, GUN_WALL.z - 0.12);
  });
}

/**
 * Guns as the models the game draws in your hand, each put in place by `place` (the i-th gun),
 * merged into one mesh per material (the materials are the models' own, shared: not disposed with
 * the meshes). For a wall of them: the apartment's rack, the gun store's board.
 */
export function mergedGuns(guns: readonly GunItem[], name: string, place: (model: THREE.Group, i: number) => void, light = false): THREE.Mesh[] {
  const steps = gunsInTurn(guns, name, place, light);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** 1.8: the same, a gun at each step (each is a few milliseconds' modelling), the meshes at the end. */
export function* gunsInTurn(guns: readonly GunItem[], name: string, place: (model: THREE.Group, i: number) => void, light = false): Generator<void, THREE.Mesh[]> {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const [i, g] of guns.entries()) {
    const model = gunModel(g, light);
    place(model, i);
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
      const list = byMat.get(m.material as THREE.Material) ?? [];
      list.push(geo.index ? geo.toNonIndexed() : geo);
      byMat.set(m.material as THREE.Material, list);
    });
    disposeGun(model);
    yield;
  }
  const out: THREE.Mesh[] = [];
  for (const [mat, list] of byMat) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    out.push(mesh);
  }
  return out;
}

/**
 * v7.2: one piece built somewhere other than an apartment (a store's showroom, a piece being
 * carried): `slot`'s piece in `style` at `place`, `lift` metres up (on a platform), solid in `col`;
 * it goes into `live`. In the store it's fetched only once somebody is near enough to see it.
 */
export function showPiece(kit: Kit, col: Collider, slot: HomeSlot, style: string, place: { x: number; z: number; yaw: number }, live: Live, lift = 0): void {
  const a = new At(col, place, live, lift);
  BUILD[slot](a, style);
  let gone = false;
  let meshes: THREE.Mesh[] = [];
  live.disposers.push(() => {
    gone = true;
    for (const m of meshes) m.geometry.dispose();
  });
  const stand = () => {
    const pack = homePack(kit.mats.quality);
    if (gone || !pack) return;
    const high = kit.mats.quality === 'high';
    meshes = [...standAlone(pack, kit.mats, a.puts), ...a.worn.flatMap((make) => make(high).build(kit.mats))];
    if (a.cabs.length) {
      const art = artMesh(a.cabs, high);
      meshes.push(art.mesh);
      live.disposers.push(art.dispose);
    }
    // (in the scene once they can be drawn without a wait)
    const all = new THREE.Group();
    all.add(...meshes);
    void makeReady(all).then(() => {
      if (!gone) for (const m of meshes) live.group.add(m);
    });
  };
  if (homePack(kit.mats.quality)) return stand();
  // a stand-in with nothing to it, there for three to call each frame the street is drawn, so the pieces
  // are asked for as you come near and not when you first look round at them
  const near = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  near.name = 'home:near';
  near.frustumCulled = false;
  near.position.set(place.x, 1 + lift, place.z);
  const eye = new THREE.Vector3();
  let asked = false;
  near.onBeforeRender = (_r, _s, camera) => {
    if (asked || camera.getWorldPosition(eye).distanceTo(near.position) > SEEN_FROM) return;
    asked = true;
    loadHome(kit.mats.quality)
      .then(async (pack) => {
        await homeMaps(8, kit.mats, new Set(a.puts.flatMap((p) => pack.pieces.get(p.name)?.flatMap((q) => pack.meshes[q.mesh]!.map((m) => m.mat)) ?? [])));
        near.removeFromParent();
        near.geometry.dispose();
        near.material.dispose();
        stand();
      })
      .catch((err) => console.warn('the showroom stays empty', err));
  };
  live.group.add(near);
}
/** How near the store its pieces are fetched (m). */
const SEEN_FROM = 40;

/** v1.1: the card tables are real Hold'em tables (home/poker.ts seats you at them). */
export function isPokerTable(item: HomeItem | null | undefined): boolean {
  return item?.slot === 'cards';
}

/** Every piece of the pack a flat of these could ever stand (the test that nothing's missing). */
export function piecesOf(slot: HomeSlot, style: string): string[] {
  const live: Live = { group: new THREE.Group(), updates: [], disposers: [] };
  const a = new At(new Collider(), SLOTS[slot], live);
  BUILD[slot](a, style);
  for (const d of live.disposers) d();
  return a.puts.map((p) => p.name);
}
/** And of the rooms themselves. */
export function roomPieces(t: number, kitchen: 'old' | 'modern' | 'chef'): string[] {
  return rooms(new Collider(), { group: new THREE.Group(), updates: [], disposers: [] }, t, kitchen).puts.map((p) => p.name);
}

/** Every slot, in the order the catalogue shows them. */
export const SLOT_ORDER: readonly HomeSlot[] = ['cards', 'games', 'air', 'arcade', 'pinball', 'hoops', 'sofa', 'tv', 'rug', 'lamp', 'art', 'plant', 'chandelier', 'dining', 'kitchen', 'bath', 'bar', 'bed', 'desk', 'books', 'safe', 'jukebox', 'piano', 'aquarium', 'trophy', 'sculpture', 'neon', 'telescope', 'grill'];

/** The pieces for a slot, cheapest first. */
export function slotItems(slot: HomeSlot): HomeItem[] {
  return HOME_ITEMS.filter((h) => h.slot === slot).sort((a, b) => a.price - b.price);
}

export { HALL, BEDROOM };
export type { SlotPlace };
