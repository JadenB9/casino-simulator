// 2.2: the Pool Deck, twenty-four floors up on the shoulder of the hotel: an infinity pool lit from
// below with the city past its edge, a slide that swings out over the street and back, a springboard
// with judges, a hot tub, rings to float in, loungers, cabanas, fires, and a tiki bar. The pool's
// shape, its depth and the stairs are shared with the floor server (shared/src/play/deck.ts).

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import type { Quality } from '../../../render/engine3d.ts';
import type { Mats } from '../../materials.ts';
import { hdr } from '../../materials.ts';
import { GLOW } from '../../lighting.ts';
import type { Collider } from '../../collision.ts';
import { LIFTS } from '../../../../../shared/src/lifts.ts';
import { BOARD, POOL, TOWER, poolGround } from '../../../../../shared/src/play/deck.ts';
import { Bank, bankSpan, panelTexture } from '../../city/bank.ts';
import { Kit } from '../../city/kit.ts';
import type { ZoneBuild } from '../../city/zone.ts';
import type { Look } from '../../city/street/skin.ts';
import { facades, type Block } from '../../city/street/facade.ts';
import { cityFar, tower } from '../../city/street/blocks.ts';
import { flames } from '../../city/street/flames.ts';
import { Beacons, cityBelow, rng, skyDome } from '../../city/sky.ts';
import { BAR_STOOL, FURNITURE } from '../../furniture-spec.ts';
import { RecordWall, canvas, finishFloor, neon, own, sky, textureOf } from '../common.ts';
import { Staff } from '../staff.ts';
import { TUB, Water } from './water.ts';
import { Slide, beam, buildSlide } from './slide.ts';
import { Springboard } from './board.ts';
import { Swimmers } from './swim.ts';
import { Floats, Guests, buildRings } from './company.ts';

/** The deck, metres; its outer edge, the city's streets this far below. */
export const DECK = { x0: -216.2, x1: -182, z0: 56, z1: 86, canopy: 3.9, down: 82 } as const;
const RAIL = 1.05;
/** The building's roof is under the pool's deepest floor; its stone edge goes this far down (m). */
const DEEP = 3.8;
const MOON = new THREE.Vector3(-0.62, 0.46, -0.5);
const AIR = { haze: '#15131c', sunHaze: '#2a2430', sun: MOON, from: 70, half: 300, glow: 1.5, lit: 0.42 };

const pale: Look = { of: 'stone', tint: '#e9dfcf', rough: 0.55 };
const coping: Look = { of: 'plain', tint: '#ece6da', rough: 0.42 };
const paving: Look = { of: 'pavers', tint: '#fbf1e0' };
const slab: Look = { of: 'stone', tint: '#f6eedf', rough: 0.42 };
const boards: Look = { of: 'deck', tint: '#b98a62' };
const white: Look = { of: 'plain', tint: '#f1ede4', rough: 0.9 };
const bamboo: Look = { of: 'plain', tint: '#c8a25c', rough: 0.55 };
const dark: Look = { of: 'plain', tint: '#1b1a1d', rough: 0.75 };
const soil: Look = { of: 'plain', tint: '#1c140d', rough: 1 };
const teal: Look = { of: 'plain', tint: '#1b8f9c', rough: 0.5 };
const coral: Look = { of: 'plain', tint: '#e0685a', rough: 0.7 };

export function* buildPool(mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  const high = quality === 'high';
  const D = DECK;
  const P = POOL;
  const kit = new Kit('pool', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:pool';
  const time = { value: 0 };
  const trash: { dispose(): void }[] = [];
  const Z = LIFTS.pool.z / 100;

  // --- the deck round the pool, its coping, the edge of the building ------------------------------------
  const c = 0.34;
  skin.box(paving, D.x0, D.x1, -0.2, 0, D.z0, P.z0 - c);
  skin.box(paving, D.x0, D.x1, -0.2, 0, P.z1 + c, D.z1);
  skin.box(paving, P.x1 + c, D.x1, -0.2, 0, P.z0 - c, P.z1 + c);
  skin.box(coping, P.x0 - 0.9, P.x1 + c, -0.06, 0.012, P.z0 - c, P.z0);
  skin.box(coping, P.x0 - 0.9, P.x1 + c, -0.06, 0.012, P.z1, P.z1 + c);
  skin.box(coping, P.x1, P.x1 + c, -0.06, 0.012, P.z0, P.z1);
  // the infinity edge: the water lies level with a dark lip and slips over it into a channel
  skin.box({ of: 'plain', tint: '#0d2a34', rough: 0.2 }, P.x0 - 0.16, P.x0, -0.6, P.water - 0.012, P.z0, P.z1);
  skin.box({ of: 'plain', tint: '#0a1c24', rough: 0.3 }, P.x0 - 0.6, P.x0 - 0.16, -0.62, -0.5, P.z0, P.z1);
  skin.box(pale, D.x0, P.x0 - 0.6, -0.62, -0.02, P.z0 - c, P.z1 + c);
  // a line of light under the coping, all round
  kit.light(hdr('#7af2ff', 1.5), (P.x0 + P.x1) / 2, -0.075, P.z0 + 0.012, P.x1 - P.x0 - 0.1, 0.014, 0.012);
  kit.light(hdr('#7af2ff', 1.5), (P.x0 + P.x1) / 2, -0.075, P.z1 - 0.012, P.x1 - P.x0 - 0.1, 0.014, 0.012);
  for (const [x0, x1, z0, z1] of [[D.x0 - 0.5, D.x1, D.z0 - 0.5, D.z0], [D.x0 - 0.5, D.x1, D.z1, D.z1 + 0.5], [D.x0 - 0.5, D.x0, D.z0, D.z1]] as const) skin.box(pale, x0, x1, -DEEP - 0.02, 0.06, z0, z1);

  yield;
  // --- the glass rail ---------------------------------------------------------------------------------------
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(len / 1.9));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const z = z0 + ((z1 - z0) * i) / n;
      kit.box('brushed', x - 0.02, x + 0.02, 0, RAIL - 0.02, z - 0.02, z + 0.02);
    }
    if (alongX) {
      kit.box('glass', x0, x1, 0.06, RAIL - 0.06, z0 - 0.008, z0 + 0.008);
      kit.box('brushed', x0 - 0.03, x1 + 0.03, RAIL - 0.02, RAIL + 0.02, z0 - 0.035, z0 + 0.035);
      kit.solid(x0, x1, z0 - 0.1, z0 + 0.1, RAIL, { cam: false });
    } else {
      kit.box('glass', x0 - 0.008, x0 + 0.008, 0.06, RAIL - 0.06, z0, z1);
      kit.box('brushed', x0 - 0.035, x0 + 0.035, RAIL - 0.02, RAIL + 0.02, z0 - 0.03, z1 + 0.03);
      kit.solid(x0 - 0.1, x0 + 0.1, z0, z1, RAIL, { cam: false });
    }
  };
  rail(D.x0 + 0.2, D.z0 + 0.2, D.x0 + 0.2, D.z1 - 0.2);
  rail(D.x0 + 0.2, D.z0 + 0.2, D.x1 - 0.1, D.z0 + 0.2);
  rail(D.x0 + 0.2, D.z1 - 0.2, D.x1 - 0.1, D.z1 - 0.2);
  // (nobody swims over the edge, or walks the ledge behind it)
  kit.solid(D.x0, P.x0 - 0.02, P.z0 - c, P.z1 + c, 0.3, { cam: false });
  for (const [x0, x1, z0, z1] of [[D.x0 - 1, D.x0, D.z0 - 1, D.z1 + 1], [D.x0 - 1, D.x1 + 1, D.z0 - 1, D.z0], [D.x0 - 1, D.x1 + 1, D.z1, D.z1 + 1]] as const) kit.solid(x0, x1, z0, z1, 1.05, { cam: false });

  yield;
  // --- the way in: the elevators in the hotel's wall, a canopy over the arrivals ---------------------------
  const top = D.canopy;
  const span = bankSpan(LIFTS.pool.cars);
  const wall = { h: 4.6 };
  for (const [z0, z1] of [[D.z0, Z - span / 2], [Z + span / 2, D.z1]] as const) {
    skin.box(pale, D.x1, D.x1 + 0.4, 0, wall.h, z0, z1);
    kit.solid(D.x1, D.x1 + 0.4, z0, z1, wall.h);
    skin.box(dark, D.x1 - 0.03, D.x1, 0, 0.14, z0, z1);
    skin.box(coping, D.x1 - 0.06, D.x1, 2.9, 2.98, z0, z1);
    for (let z = z0 + 1.2; z < z1 - 0.8; z += 2.6) {
      // teak fins with a light up each
      for (const d of [-0.18, 0, 0.18]) kit.box('teak', D.x1 - 0.07, D.x1, 0.14, 2.9, z + d - 0.05, z + d + 0.05);
      kit.light(hdr('#ffc98a', 2), D.x1 - 0.12, 0.05, z, 0.05, 0.03, 0.34);
      kit.lamp({ x: D.x1 - 0.5, y: 2.6, z, color: '#ffc48a', k: 1.5, reach: 4.4, shine: 0 });
    }
  }
  skin.box(pale, D.x1, D.x1 + 0.4, top, wall.h, Z - span / 2, Z + span / 2);
  // (the roof over the cars, out to the tower behind them, and its two ends)
  skin.box(pale, D.x1 + 0.4, D.x1 + 2.5, wall.h - 0.14, wall.h, D.z0, D.z1);
  for (const z of [D.z0, D.z1 - 0.3]) skin.box(pale, D.x1 + 0.4, D.x1 + 2.5, 0, wall.h - 0.14, z, z + 0.3);
  const bank = new Bank(LIFTS.pool, kit.batch, kit.glow, mats, col, { height: top, clad: 'granite', trim: 'chrome', door: 'lift-door' }, panelTexture('pool'));
  group.add(bank.group);
  const K = { x0: D.x1 - 4.4, z0: Z - 5.2, z1: Z + 5.2 };
  skin.box(coping, K.x0, D.x1, top, top + 0.22, K.z0, K.z1);
  for (let x = K.x0 + 0.1; x < D.x1 - 0.05; x += 0.2) kit.box('teak', x, x + 0.13, top - 0.03, top, K.z0 + 0.08, K.z1 - 0.08);
  for (const z of [K.z0 + 0.3, K.z1 - 0.3]) {
    kit.cylinder('brushed', K.x0 + 0.3, z, 0.07, 0, top - 0.03, 16);
    kit.cylinder('brushed', K.x0 + 0.3, z, 0.14, 0, 0.03, 16);
    kit.post(K.x0 + 0.3, z, 0.12, top);
    kit.shadeRound(K.x0 + 0.3, z, 0.12, 1);
  }
  kit.light(hdr('#7af2ff', 1.9), K.x0 - 0.012, top + 0.11, Z, 0.02, 0.03, K.z1 - K.z0);
  for (const x of [K.x0 + 1.1, K.x0 + 3.1])
    for (const z of [Z - 3.5, Z - 1.2, Z + 1.2, Z + 3.5]) {
      kit.glow.add(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 14), GLOW.bulb, { x, y: top - 0.038, z });
      kit.lamp({ x, y: top - 0.1, z, color: '#ffd6a4', k: 5.2, reach: 5.5, shine: 0.3 });
    }

  yield;
  // --- the water -----------------------------------------------------------------------------------------------
  const water = new Water(high);
  group.add(water.group);
  trash.push(water);
  // what the lit water throws up onto the deck and whoever stands by it
  for (const [x, z] of [[P.x1 - 1, 65], [P.x1 - 1, 71], [P.x1 - 1, 77], [-205, P.z0 + 1], [-211.5, P.z0 + 1.5], [-205, P.z1 - 1], [-211.5, P.z1 - 1]] as const) kit.lamp({ x, y: 1.3, z, color: '#4fdcec', k: 1.5, reach: 5, shine: 0 });
  // ladders out of the deep end
  for (const z of [64.2, 76.8]) {
    for (const d of [-0.24, 0.24]) {
      const hoop = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[P.x1 - 0.08, -0.9], [P.x1 - 0.1, 0.35], [P.x1 + 0.12, 0.72], [P.x1 + 0.4, 0.5], [P.x1 + 0.44, 0]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 18, 0.022, 8);
      kit.piece(hoop, 'chrome', { z: z + d });
    }
  }

  yield;
  // --- the hot tub ---------------------------------------------------------------------------------------------
  {
    const T = TUB;
    const n = high ? 72 : 36;
    kit.skin!.add(new THREE.CylinderGeometry(T.wall, T.wall, T.rim - 0.04, n, 1, true).translate(T.x, (T.rim - 0.04) / 2, T.z), { of: 'stone', tint: '#cfc3ae' });
    kit.skin!.add(new THREE.RingGeometry(T.r, T.wall + 0.06, n).rotateX(-Math.PI / 2).translate(T.x, T.rim, T.z), coping);
    kit.skin!.add(new THREE.CylinderGeometry(T.wall + 0.06, T.wall + 0.06, 0.045, n, 1, true).translate(T.x, T.rim - 0.022, T.z), coping);
    kit.skin!.add(new THREE.CylinderGeometry(T.r, T.r, 0.05, n, 1, true).scale(-1, 1, 1).translate(T.x, T.rim - 0.025, T.z), coping);
    kit.skin!.add(new THREE.RingGeometry(T.wall, T.wall + 0.06, n).rotateX(Math.PI / 2).translate(T.x, T.rim - 0.045, T.z), coping);
    // two steps up to it, on the pool's side
    kit.sector('teak', T.x, T.z, T.wall, T.wall + 0.72, Math.PI * 0.3, Math.PI * 0.7, 0, 0.2);
    kit.sector('teak', T.x, T.z, T.wall, T.wall + 0.38, Math.PI * 0.3, Math.PI * 0.7, 0.2, 0.42);
    kit.glow.add(new THREE.TorusGeometry(T.wall + 0.012, 0.012, 6, n).rotateX(Math.PI / 2), hdr('#7af2ff', 1.8), { x: T.x, y: 0.05, z: T.z });
    kit.post(T.x, T.z, T.wall + 0.03, T.rim);
    kit.shadeRound(T.x, T.z, T.wall, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      kit.seat({ id: `pool.tub.${i + 1}`, x: T.x + Math.cos(a) * 1.13, z: T.z + Math.sin(a) * 1.13, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), top: T.bench, kind: 'bench', repose: 'soak', say: 'Get in the hot tub' });
    }
    // a little table of drinks and a stack of towels beside it
    kit.pieces.put('side-table', { x: T.x + 2.25, z: T.z - 0.4 });
    kit.prop('glass-cocktail', T.x + 2.2, T.z - 0.36, 0.16, 1, 0.48);
    kit.prop('glass-cocktail', T.x + 2.34, T.z - 0.5, 0.16, 2.2, 0.48);
    kit.post(T.x + 2.25, T.z - 0.4, 0.28, 0.5);
    kit.shadeRound(T.x + 2.25, T.z - 0.4, 0.26, 0.48, true);
  }

  yield;
  // --- the slide's tower and the springboard's stand -----------------------------------------------------------
  const rails = (pts: readonly (readonly [number, number, number])[]) => {
    for (const h of [0.52, 1.02]) {
      const line = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i + 1 < pts.length; i++) line.add(new THREE.LineCurve3(new THREE.Vector3(pts[i]![0], pts[i]![1] + h, pts[i]![2]), new THREE.Vector3(pts[i + 1]![0], pts[i + 1]![1] + h, pts[i + 1]![2])));
      for (const l of line.curves as THREE.LineCurve3[]) beam(kit, l.v1, l.v2, h > 1 ? 0.024 : 0.014);
    }
    for (const [x, y, z] of pts) kit.cylinder('brushed', x, z, 0.022, y, y + 1.04, 8);
  };
  const stairs = (x0: number, x1: number, z0: number, z1: number, h: number, upTo: 'x0' | 'x1') => {
    const n = Math.round(h / 0.185);
    const run = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const y = ((i + 1) / n) * h;
      const a = upTo === 'x1' ? x0 + i * run : x1 - (i + 1) * run;
      kit.box('teak', a - 0.01, a + run + 0.03, y - 0.045, y, z0 + 0.04, z1 - 0.04);
      kit.light(hdr('#7af2ff', 1.4), a + run / 2, y - 0.055, (z0 + z1) / 2, 0.016, 0.01, z1 - z0 - 0.3);
    }
    for (const z of [z0 + 0.02, z1 - 0.02]) {
      const [xa, xb] = upTo === 'x1' ? [x0, x1] : [x1, x0];
      // the string under the treads
      const g = new THREE.BoxGeometry(Math.hypot(x1 - x0, h), 0.2, 0.05);
      g.rotateZ(Math.atan2(h, xb - xa));
      kit.piece(g, 'brushed', { x: (x0 + x1) / 2, y: h / 2 - 0.06, z });
      rails([[xa, 0.06, z], [(xa + xb) / 2, h / 2 + 0.03, z], [xb, h, z]]);
      kit.solid(x0, x1, z - 0.05, z + 0.05, h, { cam: false });
    }
    kit.shade(x0, x1, z0, z1, 0.6);
  };
  {
    const T = TOWER;
    for (const x of [T.x0 + 0.1, T.x1 - 0.1]) for (const z of [T.z0 + 0.1, T.z1 - 0.1]) {
      kit.cylinder('brushed', x, z, 0.06, 0, T.top + 2.5, 14);
      kit.cylinder('brushed', x, z, 0.13, 0, 0.03, 14);
      kit.shadeRound(x, z, 0.12, 1);
    }
    for (const [a, b] of [[[T.x0 + 0.1, 0.5, T.z0 + 0.1], [T.x1 - 0.1, 3.9, T.z0 + 0.1]], [[T.x0 + 0.1, 0.5, T.z1 - 0.1], [T.x1 - 0.1, 3.9, T.z1 - 0.1]], [[T.x1 - 0.1, 0.5, T.z1 - 0.1], [T.x0 + 0.1, 3.9, T.z1 - 0.1]]] as const) beam(kit, new THREE.Vector3(...a), new THREE.Vector3(...b), 0.025);
    kit.box('teak', T.x0, T.x1, T.top - 0.1, T.top, T.z0, T.z1);
    kit.box('brushed', T.x0 - 0.02, T.x1 + 0.02, T.top - 0.24, T.top - 0.1, T.z0 - 0.02, T.z1 + 0.02);
    const S = T.stairs;
    stairs(S.x0, S.x1, S.z0, S.z1, T.top, 'x0');
    rails([[T.x0 + 0.04, T.top, T.z0 + 0.04], [T.x1 - 0.04, T.top, T.z0 + 0.04]]);
    rails([[T.x0 + 0.04, T.top, 58.24], [T.x0 + 0.04, T.top, T.z1 - 0.04], [T.x1 - 0.04, T.top, T.z1 - 0.04], [T.x1 - 0.04, T.top, S.z1]]);
    kit.solid(T.x0 - 0.1, T.x0 + 0.04, T.z0, T.z1, T.top, { cam: false });
    kit.solid(T.x0, T.x1, T.z0 - 0.06, T.z0 + 0.04, T.top, { cam: false });
    kit.solid(T.x0, T.x1, T.z1 - 0.04, T.z1 + 0.06, T.top, { cam: false });
    kit.solid(T.x1 - 0.04, T.x1 + 0.06, S.z1, T.z1, T.top, { cam: false });
    // a little thatched roof over the start
    thatch(group, trash, { x0: T.x0 - 0.45, x1: T.x1 + 0.45, z0: T.z0 - 0.45, z1: T.z1 + 0.45, y: T.top + 2.35, rise: 1.15 }, high);
    kit.lamp({ x: (T.x0 + T.x1) / 2, y: T.top + 2.2, z: (T.z0 + T.z1) / 2, color: '#ffc98a', k: 4.5, reach: 5, shine: 0 });
    kit.glow.add(new THREE.SphereGeometry(0.1, 14, 10), hdr('#ffd9a0', 2.2), { x: (T.x0 + T.x1) / 2, y: T.top + 2.2, z: (T.z0 + T.z1) / 2 });
    trash.push(...buildSlide(kit, group, quality, time));
  }
  const plank = new THREE.Group();
  {
    const B = BOARD.stand;
    for (const x of [B.x0 + 0.08, B.x1 - 0.08]) for (const z of [B.z0 + 0.08, B.z1 - 0.08]) {
      kit.cylinder('brushed', x, z, 0.05, 0, BOARD.top - 0.1, 12);
      kit.cylinder('brushed', x, z, 0.12, 0, 0.03, 12);
      kit.shadeRound(x, z, 0.1, 1);
    }
    for (const z of [B.z0 + 0.08, B.z1 - 0.08]) beam(kit, new THREE.Vector3(B.x0 + 0.08, 0.3, z), new THREE.Vector3(B.x1 - 0.08, 2.5, z), 0.022);
    kit.box('teak', B.x0, B.x1, BOARD.top - 0.08, BOARD.top - 0.002, B.z0, B.z1);
    kit.box('brushed', B.x0 - 0.02, B.x1 + 0.02, BOARD.top - 0.2, BOARD.top - 0.08, B.z0 - 0.02, B.z1 + 0.02);
    const S = BOARD.stairs;
    stairs(S.x0, S.x1, S.z0, S.z1, BOARD.top, 'x1');
    const t = BOARD.top;
    rails([[B.x0 + 0.04, t, S.z0], [B.x0 + 0.04, t, B.z0 + 0.04], [B.x1 - 0.04, t, B.z0 + 0.04], [B.x1 - 0.04, t, B.z1 - 0.04], [BOARD.x + 0.5, t, B.z1], [BOARD.x + 0.5, t, BOARD.rails]]);
    rails([[B.x0 + 0.04, t, S.z1], [B.x0 + 0.04, t, B.z1 - 0.04], [BOARD.x - 0.5, t, B.z1], [BOARD.x - 0.5, t, BOARD.rails]]);
    for (const [x0, x1, z0, z1] of [
      [B.x0, B.x1, B.z0 - 0.06, B.z0 + 0.04], [B.x1 - 0.04, B.x1 + 0.06, B.z0, B.z1], [B.x0 - 0.06, B.x0 + 0.04, B.z0, S.z0], [B.x0 - 0.06, B.x0 + 0.04, S.z1, B.z1],
      [B.x0, BOARD.x - 0.46, B.z1 - 0.04, B.z1 + 0.06], [BOARD.x + 0.46, B.x1, B.z1 - 0.04, B.z1 + 0.06], [BOARD.x - 0.56, BOARD.x - 0.46, B.z1, BOARD.rails], [BOARD.x + 0.46, BOARD.x + 0.56, B.z1, BOARD.rails],
    ] as const) kit.solid(x0, x1, z0, z1, t, { cam: false });
    // the board: fixed at the back, free at the end, a grip strip along it
    plank.position.set(BOARD.x, BOARD.top - 0.03, B.z0 + 0.5);
    const long = BOARD.tip - B.z0 - 0.5;
    const g = new THREE.BoxGeometry(BOARD.w, 0.05, long).translate(0, 0.005, long / 2);
    const m = own(high ? new THREE.MeshStandardMaterial({ color: '#2fb6c4', roughness: 0.5 }) : new THREE.MeshLambertMaterial({ color: '#2fb6c4' }), 'plank');
    const grip = new THREE.BoxGeometry(BOARD.w - 0.08, 0.004, long - 0.06).translate(0, 0.0325, long / 2);
    const gm = own(new THREE.MeshLambertMaterial({ color: '#dff3f2' }), 'grip');
    plank.add(new THREE.Mesh(g, m), new THREE.Mesh(grip, gm));
    group.add(plank);
    trash.push(g, m, grip, gm);
    kit.cylinder('brushed', BOARD.x, B.z1 - 0.1, 0.05, BOARD.top - 0.14, BOARD.top - 0.05, 12);
  }
  // the judges' screen, on two legs by the deep end
  const J = { x: -212.4, y: 2.0, z: 59.35, w: 2.7, ry: 0.5 };
  {
    const [s, k] = [Math.sin(J.ry), Math.cos(J.ry)];
    kit.turned('steel', J.x - s * 0.06, J.y, J.z - k * 0.06, J.w + 0.12, J.w / 2 + 0.12, 0.09, J.ry);
    for (const d of [-1, 1]) {
      const [x, z] = [J.x + k * d * 0.95 - s * 0.07, J.z - s * d * 0.95 - k * 0.07];
      kit.cylinder('brushed', x, z, 0.04, 0, J.y, 10);
      kit.cylinder('brushed', x, z, 0.15, 0, 0.03, 14);
      kit.post(x, z, 0.1, J.y);
      kit.shadeRound(x, z, 0.13, 0.9);
    }
  }

  yield;
  // --- loungers along the south side, a thatched shade between each pair ------------------------------------------
  const lounge = { z: 82.3 };
  let li = 0;
  for (const mx of [-212.3, -207, -201.7]) {
    for (const s of [-1, 1] as const) {
      const x = mx + s * 1.05;
      kit.pieces.put('lounger', { x, z: lounge.z, ry: -Math.PI / 2 });
      kit.solid(x - 0.4, x + 0.4, lounge.z - 1, lounge.z + 1.05, 0.9);
      kit.shade(x - 0.38, x + 0.38, lounge.z - 1, lounge.z + 1.05, 0.6, true);
      li++;
      // a rolled towel at the foot of some
      if (li % 2 === 0) skin.add(new THREE.CylinderGeometry(0.075, 0.075, 0.44, 12).rotateZ(Math.PI / 2), li % 4 ? coral : teal, new THREE.Matrix4().makeTranslation(x, 0.5, lounge.z - 0.78));
      if (li !== GUEST_LOUNGER) kit.seat({ id: `pool.lounger.${li}`, x, z: lounge.z + 0.12, yaw: Math.PI, top: 0.34, kind: 'bench', repose: 'lounge', say: 'Lie down' });
    }
    kit.cylinder('teak', mx, lounge.z + 0.25, 0.045, 0, 2.3, 12);
    kit.cylinder('teak', mx, lounge.z + 0.25, 0.2, 0, 0.06, 16);
    kit.post(mx, lounge.z + 0.25, 0.16, 2.3);
    thatch(group, trash, { x0: mx - 1.35, x1: mx + 1.35, z0: lounge.z - 1.1, z1: lounge.z + 1.6, y: 2.12, rise: 0.75, round: true }, high);
    kit.glow.add(new THREE.SphereGeometry(0.075, 12, 9), hdr('#ffce8c', 2.2), { x: mx, y: 1.98, z: lounge.z + 0.05 });
    kit.lamp({ x: mx, y: 1.95, z: lounge.z, color: '#ffc27c', k: 2.4, reach: 4, shine: 0.3 });
    kit.pieces.put('side-table', { x: mx, z: lounge.z - 0.55 });
    kit.prop('glass-cocktail', mx - 0.08, lounge.z - 0.5, 0.16, mx, 0.48);
    kit.post(mx, lounge.z - 0.55, 0.28, 0.5);
    kit.shadeRound(mx, lounge.z - 0.55, 0.26, 0.48, true);
  }

  yield;
  // --- planting: palms in pots, hedges along the south rail -------------------------------------------------------------
  const pot = (x: number, z: number, h: number, k = 1.2) => {
    kit.pieces.put('pot', { x, z, s: [k, k * 0.62, k], tint: '#d8cfc0' });
    skin.box(soil, x - 0.3 * k, x + 0.3 * k, 0.5 * k, 0.53 * k, z - 0.3 * k, z + 0.3 * k);
    kit.prop('palm', x, z, h, x * 1.3 + z, 0.58 * k);
    kit.post(x, z, 0.5 * k, 1.4);
    kit.shadeRound(x, z, 0.46 * k, 0.8);
  };
  for (const [x, z, h] of [[-197.4, 63, 3.9], [-198, 78.6, 3.8], [-187.3, 64.6, 3.6], [-187.3, 77.6, 3.6], [-197.3, 84.6, 4.4], [-215, 84.6, 3.8], [-183.3, 84.4, 3.6], [-196.9, 59.4, 3.4]] as const) pot(x, z, h);
  for (let x = -213; x < -199; x += 4.7) {
    const z = D.z1 - 0.85;
    skin.box(pale, x - 1.5, x + 1.5, 0, 0.5, z - 0.35, z + 0.35);
    skin.box(soil, x - 1.42, x + 1.42, 0.5, 0.505, z - 0.27, z + 0.27);
    for (const dx of [-1, -0.34, 0.34, 1]) kit.pieces.put('hedge', { x: x + dx, y: 0.46, z, ry: Math.round(dx * 3 + x) % 2 ? Math.PI : 0, s: [0.8, 0.7 + 0.1 * Math.sin(dx * 5 + x), 0.78] });
    kit.solid(x - 1.5, x + 1.5, z - 0.35, z + 0.35, 0.95);
    kit.shade(x - 1.5, x + 1.5, z - 0.35, z + 0.35, 0.9);
    kit.light(hdr('#ffc98a', 1.6), x, 0.03, z - 0.37, 2.6, 0.02, 0.02);
    kit.lamp({ x, y: 0.7, z: z - 0.9, color: '#ffc080', k: 0.9, reach: 3, shine: 0 });
  }

  yield;
  // --- the way from the elevators to the steps: a path of pale slabs, lit along both sides, hedges by it ---------
  {
    const [x0, x1, z0, z1] = [P.x1 + c + 0.02, K.x0, Z - 1.6, Z + 1.6];
    skin.box(slab, x0, x1, 0, 0.006, z0, z1);
    for (const z of [z0, z1]) {
      kit.light(hdr('#7af2ff', 1.5), (x0 + x1) / 2, 0.008, z, x1 - x0, 0.01, 0.03);
      for (let x = x0 + 1.5; x < x1; x += 3.1) kit.lamp({ x, y: 1.1, z, color: '#bfeaf2', k: 0.9, reach: 3.6, shine: 0 });
    }
    for (const [a, b] of [[-197, -194.6], [-191.4, -188]] as const) {
      const z = z0 - 0.75;
      skin.box(pale, a, b, 0, 0.42, z - 0.32, z + 0.32);
      skin.box(soil, a + 0.07, b - 0.07, 0.42, 0.425, z - 0.25, z + 0.25);
      for (let x = a + 0.4; x < b - 0.2; x += 0.66) kit.pieces.put('hedge', { x, y: 0.38, z, ry: Math.round(x * 3) % 2 ? Math.PI : 0, s: [0.8, 0.62 + 0.1 * Math.sin(x * 4), 0.74] });
      kit.solid(a, b, z - 0.32, z + 0.32, 0.85);
      kit.shade(a, b, z - 0.32, z + 0.32, 0.8);
      kit.light(hdr('#ffc98a', 1.6), (a + b) / 2, 0.03, z + 0.335, b - a - 0.3, 0.02, 0.02);
    }
  }

  yield;
  // --- two cabanas in the corner by the hotel ------------------------------------------------------------------------------
  const sofa = FURNITURE.sofa;
  [-189.4, -185.1].forEach((cx, i) => {
    const b = { x0: cx - 1.75, x1: cx + 1.75, z0: 56.7, z1: 59.7 };
    skin.box(boards, b.x0 - 0.15, b.x1 + 0.15, 0, 0.03, b.z0 - 0.1, b.z1 + 0.15);
    for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) {
      kit.box('teak', x - 0.06, x + 0.06, 0, 2.5, z - 0.06, z + 0.06);
      kit.post(x, z, 0.1, 2.5);
      // the curtains, gathered at the posts
      for (let k = 0; k < 5; k++) skin.add(new THREE.CylinderGeometry(0.05, 0.065, 2.3, 8), white, new THREE.Matrix4().makeTranslation(x + (x < cx ? 1 : -1) * (0.1 + k * 0.055), 1.27, z + (z < 58 ? 0.02 : -0.02) + (k % 2) * 0.05));
    }
    for (let k = 0; k < 34; k++) skin.add(new THREE.CylinderGeometry(0.055, 0.06, 2.3, 7, 1, true), white, new THREE.Matrix4().makeTranslation(b.x0 + 0.16 + k * 0.0965, 1.27, b.z0 + 0.02 + (k % 2) * 0.05));
    skin.box(white, b.x0 - 0.1, b.x1 + 0.1, 2.5, 2.56, b.z0 - 0.1, b.z1 + 0.1);
    kit.box('teak', b.x0 - 0.08, b.x1 + 0.08, 2.4, 2.5, b.z1 - 0.04, b.z1 + 0.04);
    kit.solid(b.x0, b.x1, b.z0 - 0.05, b.z0 + 0.1, 2.5);
    kit.pieces.put('terrace-sofa', { x: cx, z: 57.55, ry: 0 });
    kit.solid(cx - sofa.w / 2, cx + sofa.w / 2, 57.55 - sofa.d / 2, 57.55 + sofa.d / 2, sofa.h);
    kit.shade(cx - sofa.w / 2, cx + sofa.w / 2, 57.55 - sofa.d / 2, 57.55 + sofa.d / 2, sofa.h, true);
    sofa.seats!.forEach((s, k) => kit.seat({ id: `pool.cabana.${i + 1}.${k + 1}`, x: cx + s.x, z: 57.55 + s.z, yaw: 0, top: sofa.top!, kind: 'sofa' }));
    kit.pieces.put('side-table', { x: cx, z: 58.95 });
    kit.prop('bottle-white', cx + 0.06, 58.95, 0.3, i, 0.48);
    kit.prop('glass-wine', cx - 0.12, 59.02, 0.2, i, 0.48);
    kit.post(cx, 58.95, 0.28, 0.5);
    kit.shadeRound(cx, 58.95, 0.26, 0.48, true);
    kit.glow.add(new THREE.SphereGeometry(0.11, 14, 10), hdr(i ? '#ffc0d8' : '#ffd9a0', 2), { x: cx, y: 2.2, z: 58.3 });
    kit.cylinder('steel', cx, 58.3, 0.008, 2.3, 2.5, 6);
    kit.lamp({ x: cx, y: 2.15, z: 58.3, color: i ? '#ffb4cc' : '#ffcf94', k: 3.4, reach: 4, shine: 0.3 });
  });

  yield;
  // --- the fire and its sofas, under strings of bulbs ------------------------------------------------------------------------
  const fires: { x0: number; x1: number; y: number; z: number }[] = [];
  {
    const [gx, gz] = [-192.6, 75.5];
    skin.box(boards, gx - 2.6, gx + 2.6, 0, 0.02, gz - 2.15, gz + 2.15);
    for (const side of [-1, 1] as const) {
      const cz = gz + side * 1.35;
      const yaw = side < 0 ? 0 : Math.PI;
      kit.pieces.put('terrace-sofa', { x: gx, y: 0.02, z: cz, ry: yaw });
      kit.solid(gx - sofa.w / 2, gx + sofa.w / 2, cz - sofa.d / 2, cz + sofa.d / 2, sofa.h);
      kit.shade(gx - sofa.w / 2, gx + sofa.w / 2, cz - sofa.d / 2, cz + sofa.d / 2, sofa.h, true);
      sofa.seats!.forEach((s, k) => kit.seat({ id: `pool.sofa.${side < 0 ? 'a' : 'b'}.${k + 1}`, x: gx + (side < 0 ? s.x : -s.x), z: cz + (side < 0 ? s.z : -s.z), yaw, top: sofa.top!, kind: 'sofa' }));
    }
    kit.pieces.put('fire-table', { x: gx, y: 0.02, z: gz });
    fires.push({ x0: gx - 0.62, x1: gx + 0.62, y: 0.43, z: gz });
    for (const dx of [-0.36, 0.36]) kit.lamp({ x: gx + dx, y: 0.8, z: gz, color: '#ff8a3a', k: 2.6, reach: 5, shine: 0.5 });
    kit.solid(gx - 0.97, gx + 0.97, gz - 0.38, gz + 0.38, 0.62);
    kit.shade(gx - 0.95, gx + 0.95, gz - 0.36, gz + 0.36, 0.4);
  }
  // fire bowls at the pool's corners
  for (const [x, z] of [[-198.5, 60.2], [-198.5, 80.8], [-213.9, 80.9]] as const) {
    kit.cylinder('granite', x, z, 0.3, 0, 0.46, 20, 0.24);
    kit.cylinder('granite', x, z, 0.24, 0.46, 0.66, 24, 0.46);
    kit.skin!.add(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2).translate(x, 0.664, z), soil);
    fires.push({ x0: x - 0.2, x1: x + 0.2, y: 0.6, z: z - 0.05 }, { x0: x - 0.13, x1: x + 0.13, y: 0.6, z: z + 0.1 });
    kit.lamp({ x, y: 1.0, z, color: '#ff9140', k: 2.4, reach: 4.6, shine: 0.7 });
    kit.post(x, z, 0.42, 0.9);
    kit.shadeRound(x, z, 0.34, 0.7);
  }
  const posts = [[-198.9, 72.8], [-186.6, 73], [-198.9, 79.2], [-186.6, 79.2], [-215.7, 74], [-215.7, 79.3]] as const;
  for (const [x, z] of posts) {
    kit.cylinder('brushed', x, z, 0.035, 0, 3.9, 10);
    kit.cylinder('brushed', x, z, 0.11, 0, 0.03, 12);
    if (x > -214) kit.post(x, z, 0.1, 3.4);
    kit.shadeRound(x, z, 0.1, 0.8);
  }
  const bulb = hdr('#ffd9a0', 2.7);
  const string = (a: readonly [number, number], b: readonly [number, number], sag: number) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(long / 0.62);
    const at = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 3.85 - Math.sin(t * Math.PI) * sag, a[1] + (b[1] - a[1]) * t);
    skin.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at(i / 12))), 36, 0.007, 4), dark);
    for (let i = 1; i < n; i++) {
      const p = at(i / n);
      skin.add(new THREE.CylinderGeometry(0.013, 0.017, 0.055, 7), dark, new THREE.Matrix4().makeTranslation(p.x, p.y - 0.03, p.z));
      kit.glow.add(new THREE.SphereGeometry(0.033, 9, 7).scale(1, 1.25, 1), bulb, { x: p.x, y: p.y - 0.09, z: p.z });
      if (i % 5 === 2) kit.lamp({ x: p.x, y: p.y, z: p.z, color: '#ffc27c', k: 3.6, reach: 7, shine: 0.6 });
    }
  };
  string(posts[0], posts[1], 0.7);
  string(posts[2], posts[3], 0.7);
  string(posts[0], posts[3], 0.8);
  string(posts[1], posts[2], 0.8);
  string(posts[0], posts[4], 1.0);
  string(posts[2], posts[5], 1.0);

  yield;
  // --- the tiki bar -----------------------------------------------------------------------------------------------------------
  const bar = { x0: -195.6, x1: -188.4, z0: 81.3, z1: 81.95 };
  {
    const mid = (bar.x0 + bar.x1) / 2;
    skin.box(boards, bar.x0 - 0.9, bar.x1 + 0.9, 0, 0.03, 80.1, 85.5);
    // a front of split bamboo, a slab of wood on it
    const n = Math.round((bar.x1 - bar.x0) / 0.1);
    for (let i = 0; i < n; i++) skin.add(new THREE.CylinderGeometry(0.05, 0.05, 0.98, high ? 9 : 6, 1, true), { ...bamboo, tint: i % 3 === 1 ? '#b98f4a' : '#c8a25c' }, new THREE.Matrix4().makeTranslation(bar.x0 + 0.05 + i * 0.1, 0.52, bar.z0 + 0.03));
    for (const y of [0.3, 0.78]) skin.add(new THREE.CylinderGeometry(0.03, 0.03, bar.x1 - bar.x0, 8).rotateZ(Math.PI / 2), { ...bamboo, tint: '#7c5a2c' }, new THREE.Matrix4().makeTranslation(mid, y, bar.z0 - 0.03));
    kit.box('wood', bar.x0, bar.x1, 0.03, 1.03, bar.z0 + 0.06, bar.z1);
    kit.box('teak', bar.x0 - 0.1, bar.x1 + 0.1, 1.03, 1.1, bar.z0 - 0.2, bar.z1 + 0.05);
    kit.light(GLOW.shelf, mid, 1.015, bar.z0 - 0.06, bar.x1 - bar.x0 - 0.3, 0.014, 0.014);
    kit.solid(bar.x0, bar.x1, bar.z0 - 0.15, bar.z1, 1.1);
    kit.shade(bar.x0, bar.x1, bar.z0, bar.z1, 1.1);
    const bb = { z0: 84.5, z1: 85.0 };
    kit.box('wood', bar.x0, bar.x1, 0, 0.95, bb.z0, bb.z1);
    kit.box('wood', bar.x0, bar.x1, 0.95, 2.3, bb.z1 - 0.08, bb.z1);
    for (const y of [1.36, 1.8]) {
      kit.box('teak', bar.x0 + 0.1, bar.x1 - 0.1, y - 0.03, y, bb.z0 + 0.04, bb.z1 - 0.08);
      kit.light(GLOW.shelf, mid, y - 0.036, bb.z0 + 0.05, bar.x1 - bar.x0 - 0.4, 0.01, 0.014);
    }
    kit.solid(bar.x0, bar.x1, bb.z0, bb.z1, 2.3);
    const rnd = rng(0x71c1);
    const all = ['bottle-tall', 'bottle-rum', 'bottle-gin', 'bottle-liqueur', 'bottle-whisky'] as const;
    for (const y of [0.95, 1.36, 1.8]) for (let x = bar.x0 + 0.4; x < bar.x1 - 0.3; x += 0.36 + rnd() * 0.24) kit.prop(all[Math.floor(rnd() * all.length)]!, x, bb.z0 + 0.24, 0.3, rnd() * 6, y);
    for (let x = bar.x0 + 0.6; x < bar.x1; x += 1.9) kit.prop('glass-cocktail', x, bar.z0 + 0.3, 0.16, 0, 1.1);
    for (const x of [bar.x0 - 0.5, bar.x1 + 0.5]) for (const z of [80.45, 85.15]) {
      skin.add(new THREE.CylinderGeometry(0.075, 0.085, 2.75, 12), bamboo, new THREE.Matrix4().makeTranslation(x, 1.4, z));
      for (const y of [0.5, 1.15, 1.8, 2.4]) skin.add(new THREE.CylinderGeometry(0.088, 0.088, 0.035, 12), { ...bamboo, tint: '#7c5a2c' }, new THREE.Matrix4().makeTranslation(x, y, z));
      kit.post(x, z, 0.12, 2.7);
      kit.shadeRound(x, z, 0.1, 0.9);
    }
    thatch(group, trash, { x0: bar.x0 - 1.1, x1: bar.x1 + 1.1, z0: 79.75, z1: 85.75, y: 2.62, rise: 1.9 }, high);
    for (let x = bar.x0 + 0.5; x <= bar.x1 - 0.4; x += 1.55) {
      kit.glow.add(new THREE.SphereGeometry(0.09, 14, 10), hdr(Math.round(x) % 2 ? '#ff9f7a' : '#ffd083', 2.1), { x, y: 2.32, z: bar.z0 + 0.1 });
      kit.cylinder('steel', x, bar.z0 + 0.1, 0.006, 2.4, 2.75, 5);
      kit.lamp({ x, y: 2.28, z: bar.z0 + 0.1, color: '#ffc07a', k: 3.6, reach: 4.6, shine: 0.3 });
      kit.lamp({ x, y: 2.28, z: 83.6, color: '#ffc07a', k: 2, reach: 3.4, shine: 0 });
    }
    let i = 0;
    for (let x = bar.x0 + 0.7; x < bar.x1 - 0.4; x += 1.45) {
      const z = bar.z0 - 0.62;
      i++;
      kit.prop('stool', x, z, BAR_STOOL.h, 0, 0.03);
      kit.post(x, z, BAR_STOOL.r, BAR_STOOL.h);
      kit.shadeRound(x, z, BAR_STOOL.r - 0.01, BAR_STOOL.h);
      if (i !== GUEST_STOOL) kit.seat({ id: `pool.stool.${i}`, x, z, yaw: 0, top: BAR_STOOL.h + 0.03, kind: 'stool' });
    }
  }

  yield;
  // --- towels, and the names in neon --------------------------------------------------------------------------------------------
  {
    const [x0, x1, z0, z1] = [-183, -182.1, 79.6, 82.6];
    kit.box('teak', x0, x1, 0, 0.9, z0, z1);
    skin.box(coping, x0 - 0.05, x1, 0.9, 0.94, z0 - 0.05, z1 + 0.05);
    for (let i = 0; i < 9; i++) for (let k = 0; k < (i % 3 === 2 ? 1 : 3); k++) skin.add(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12).rotateZ(Math.PI / 2), [white, teal, coral][Math.floor(i / 3)]!, new THREE.Matrix4().makeTranslation(-182.6, 1.02 + k * 0.145, z0 + 0.3 + i * 0.3));
    kit.solid(x0, x1, z0, z1, 1.3);
    kit.shade(x0, x1, z0, z1, 0.9);
  }
  const signs = neon(
    [
      { text: 'POOL DECK', color: '#35e4f0', x: K.x0 - 0.04, y: top + 0.72, z: Z, h: 0.78, ry: -Math.PI / 2 },
      { text: 'Tiki Bar', color: '#ff7a5a', x: (bar.x0 + bar.x1) / 2, y: 3.02, z: 79.72, h: 0.5, ry: Math.PI },
    ],
    2,
  );
  group.add(signs);
  for (const z of [Z - 2.1, Z + 2.1]) kit.cylinder('steel', K.x0 + 0.02, z, 0.015, top + 0.2, top + 1.05, 6);
  const wallOf = new RecordWall('dive', 'TOP DIVES', '#35e4f0', { x: D.x1 - 0.1, y: 1.72, z: 62.6, ry: -Math.PI / 2, w: 2.1 });
  group.add(wallOf.mesh);
  kit.box('brushed', D.x1 - 0.098, D.x1 - 0.06, 1.0, 2.44, 61.5, 63.7);

  yield;
  // --- the city at night --------------------------------------------------------------------------------------------------------------
  const rnd = rng(0x9001);
  const below: Block = { x: (D.x0 - 0.4 + D.x1) / 2, z: 71, w: D.x1 - D.x0 + 0.4, d: D.z1 - D.z0 + 0.8, y0: -D.down, y1: -DEEP, style: 'stone', tint: new THREE.Color('#d6c8ae'), seed: 0.31, lit: 0.5 };
  // (the tower stands back behind the elevators' cars: 2.2.2, its wall ran through them)
  const hotel: Block = { x: D.x1 + 13.4, z: 71, w: 22, d: 54, y0: -D.down, y1: 52, style: 'stone', tint: new THREE.Color('#dccdb0'), seed: 0.417, lit: 0.55 };
  const near = [...tower(-196, 18, 26, 22, -D.down, D.down - 22, 'glass', rnd), ...tower(-200, 128, 28, 24, -D.down, D.down + 18, 'pale', rnd)];
  const far = cityFar({
    cx: -199,
    cz: 71,
    r0: 52,
    r1: high ? 540 : 400,
    y0: -D.down,
    seed: 0x9001,
    peak: D.down + 78,
    low: 40,
    keep: (x, z, w, d) => x + w / 2 > -262 && x - w / 2 < -150 && z + d / 2 > 2 && z - d / 2 < 145,
    most: (x, z) => {
      const r = Math.hypot(x + 199, z - 71);
      // low in front of the pool, so the view over its edge is open
      return x < -215 ? D.down + (r < 150 ? -34 : r < 300 ? -8 : 78) : D.down + 70;
    },
  });
  const city = facades([below, hotel, ...near, ...far], quality, AIR);
  group.add(city.mesh);
  const beacons = new Beacons([...near, ...far].filter((b) => b.y1 > 10 && b.w > 6 && !b.open).map((b) => new THREE.Vector3(b.x, b.y1 + 1.2, b.z)), 31);
  group.add(beacons.points);
  group.add(cityBelow(600, -D.down, 0xc19, AIR));
  group.add(skyDome('night', MOON));
  const burning = { value: 0 };
  group.add(flames(fires, burning));

  const rings = buildRings(high);
  for (const r of rings) {
    group.add(r.mesh);
    kit.seat(r.seat);
  }

  return finishFloor({
    id: 'pool',
    kit,
    group,
    bank,
    quality,
    site: { x0: D.x0 - 1, x1: D.x1 + 2.4, z0: D.z0 - 1, z1: D.z1 + 1 },
    regions: [{ id: 'deck', x0: D.x0 - 1, x1: D.x1, z0: D.z0 - 1, z1: D.z1 + 1, even: { color: '#4b64a8', k: 0.5, y: 9 } }],
    sky: { inside: sky('#6c86d6', '#3a9aa8', 1.05, '#cfdcff', 0.5, [-0.62, 0.66, -0.4]), outside: sky('#6c86d6', '#3a9aa8', 1.05, '#cfdcff', 0.5, [-0.62, 0.66, -0.4]) },
    light: () => 'outside',
    groundAt: poolGround,
    plan: {
      title: 'Pool Deck',
      view: { x0: -222, x1: -178, z0: 54, z1: 88 },
      size: 1.2,
      mark: 0.9,
      parts: [
        { id: 'deck', name: 'Sun Deck', about: 'Loungers, fires, and the elevators', area: { x0: D.x0, x1: D.x1, z0: D.z0, z1: D.z1 }, tint: '#4a4438' },
        { id: 'pool', name: 'Pool', about: 'Walk in and swim; there’s a beach ball', area: { x0: P.x0, x1: P.x1, z0: P.z0, z1: P.z1 }, tint: '#1a7f92' },
        { id: 'slide', name: 'Slide', about: 'Up the stairs, out over the street, into the pool', area: { x0: TOWER.x0, x1: TOWER.stairs.x1, z0: TOWER.z0, z1: TOWER.z1 }, tint: '#a83a78' },
        { id: 'board', name: 'Springboard', about: 'Dive for three judges', area: { x0: BOARD.stairs.x0, x1: BOARD.stand.x1, z0: BOARD.stand.z0, z1: BOARD.tip }, tint: '#2a8fa0' },
        { id: 'tub', name: 'Hot Tub', about: 'Six seats and a lot of bubbles', area: { x0: TUB.x - 1.8, x1: TUB.x + 1.8, z0: TUB.z - 1.8, z1: TUB.z + 1.8 }, tint: '#2a7a9a' },
        { id: 'cabanas', name: 'Cabanas', about: 'Curtains, sofas, a bottle of wine', area: { x0: -191.2, x1: -183.3, z0: 56.6, z1: 59.8 }, tint: '#6a5a44' },
        { id: 'tiki', name: 'Tiki Bar', about: 'Cocktails and snacks under the thatch', area: { x0: bar.x0 - 0.9, x1: bar.x1 + 0.9, z0: 80, z1: 85.5 }, tint: '#8a5a2a' },
      ],
    },
    ceilingAt(x, z) {
      if (x > K.x0 && z > K.z0 && z < K.z1) return top;
      if (x > bar.x0 - 1 && x < bar.x1 + 1 && z > 80) return 2.6;
      if (x > -191.2 && z < 59.8) return 2.4;
      return null;
    },
    games: (host) => {
      const slide = new Slide(host, water);
      const board = new Springboard(host, group, water, wallOf, plank, J, quality);
      return [
        slide,
        board,
        new Swimmers(host, group, water, quality, (id) => slide.has(id) || board.has(id)),
        new Floats(rings, water),
        new Guests(host, group, water, quality, { lounger: [-213.35, lounge.z + 0.12], tub: [TUB.x + 1.13 * Math.cos(-1.3), TUB.z + 1.13 * Math.sin(-1.3)], stool: [bar.x0 + 0.7 + 1.45 * (GUEST_STOOL - 1), bar.z0 - 0.62] }),
        new Staff(host, group, col, [{ role: 'bartender', as: 'Tiki bar', x: -192, z: 82.9, yaw: Math.PI, serve: { label: 'Order a drink', x: -192, z: 80.5, r: 1.7 } }], 'pool-staff', 93),
      ];
    },
    tick(dt, calm) {
      time.value += calm ? dt * 0.4 : dt;
      burning.value += dt;
      water.update(dt);
      beacons.update(dt);
    },
    quality2: (q) => city.setQuality(q),
    own: [city, ...trash],
  });
}

/** The places the house's own guests have, so nobody is offered them. */
const GUEST_LOUNGER = 1;
const GUEST_STOOL = 4;

/** A thatched roof: a hipped one over a rectangle, or a round parasol; its straw in layers, ragged at the edge. */
function thatch(group: THREE.Group, trash: { dispose(): void }[], r: { x0: number; x1: number; z0: number; z1: number; y: number; rise: number; round?: boolean }, high: boolean): void {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  const [w, d] = [(r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2];
  const layers = r.rise > 1.5 ? 5 : 3;
  const n = r.round ? (high ? 20 : 12) : 4;
  // the outline at k (1 the eaves, 0 the top), corner i
  const ridge = r.round ? 0 : Math.max(0, w - d);
  const at = (k: number, i: number, y: number): [number, number, number] => {
    if (r.round) {
      const a = (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * w * k, y, cz + Math.sin(a) * d * k];
    }
    const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]!;
    return [cx + sx! * (ridge + (w - ridge) * k), y, cz + sz! * d * k];
  };
  for (let l = 0; l < layers; l++) {
    const [ka, kb] = [1 - l / layers, Math.max(0.02, 1 - (l + 1) / layers - 0.05)];
    const ya = r.y + (r.rise * l) / layers + (l ? 0.03 : -0.06);
    const yb = r.y + (r.rise * (l + 1)) / layers + 0.05;
    for (let i = 0; i < n; i++) {
      const [a, b, c, e] = [at(ka, i, ya), at(ka, i + 1, ya), at(kb, i + 1, yb), at(kb, i, yb)];
      const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const v = new THREE.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2]);
      const nn = v.clone().cross(u).normalize();
      const long = u.length();
      for (const [p, s, t] of [[a, 0, 0], [e, 0.08, 1], [b, 1, 0], [b, 1, 0], [e, 0.08, 1], [c, 0.92, 1]] as const) {
        pos.push(...p);
        nor.push(nn.x, nn.y, nn.z);
        uv.push(s * long * 0.55 + i * 0.37 + l * 0.21, t * 0.98 + 0.01);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(g, straw());
  mesh.name = 'pool:thatch';
  group.add(mesh);
  trash.push(g);
}

let strawMat: THREE.MeshLambertMaterial | null = null;
/** Dry palm: strands of a few browns, their ends ragged along the lower edge. */
function straw(): THREE.MeshLambertMaterial {
  if (strawMat) return strawMat;
  const [c, g] = canvas(512, 256);
  const rnd = rng(0x57a3);
  g.fillStyle = '#7d5c30';
  g.fillRect(0, 0, 512, 214);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 512;
    const y = rnd() * 205 - 30;
    const h = 30 + rnd() * 70;
    const k = 0.55 + rnd() * 0.75;
    g.strokeStyle = `rgba(${Math.round(190 * k)},${Math.round(146 * k)},${Math.round(82 * k)},0.85)`;
    g.lineWidth = 0.8 + rnd() * 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 12, Math.min(252, y + h));
    g.stroke();
  }
  const t = textureOf(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  strawMat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, alphaTest: 0.5, emissive: '#1c1208' });
  strawMat.name = 'thatch';
  return strawMat;
}
