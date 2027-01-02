// The sky terrace (plan.ts ROOF): a teak deck on top of the tower behind a glass railing, facing
// west into the sunset. The elevators come up into a stone pavilion at its east end under a flat
// roof; loungers line the railing, two groups of sofas sit round fire tables under strings of
// bulbs, a small bar stands on the north side, palms and planters along the south, and a stone walk
// runs out to the telescope round a tree with a bench about it (roof-garden.ts). Past the
// railing: the city going off into the evening haze (street/blocks.ts, facade.ts), the streets far
// below, the sun a hand's width over the horizon.

import * as THREE from 'three';
import type { Making } from '../../render/slices.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { Mats } from '../materials.ts';
import type { Collider } from '../collision.ts';
import { GLOW } from '../lighting.ts';
import { hdr } from '../materials.ts';
import { Props } from '../props.ts';
import { BAR_STOOL, FURNITURE } from '../furniture-spec.ts';
import { LIFTS } from '../../../../shared/src/lifts.ts';
import { Bank, panelTexture } from './bank.ts';
import { Kit } from './kit.ts';
import { ROOF } from './plan.ts';
import { RoofGuests, RoofScope, TAKEN } from './roof-company.ts';
import { SCOPE, roofGarden } from './roof-garden.ts';
import { Staff } from '../floors/staff.ts';
import { Beacons, cityBelow, rng, skyDome } from './sky.ts';
import { cityFar, tower } from './street/blocks.ts';
import { facades, type Block } from './street/facade.ts';
import { flames } from './street/flames.ts';
import { LampLight } from './street/lamplight.ts';
import { loadSurfaces, setSurfaceEnv, surfaceMaterial, swayTime } from './street/surfaces.ts';
import type { ZoneBuild } from './zone.ts';

/** Toward the sun: low in the west, a little south. */
export const SUN_DIR = new THREE.Vector3(-1, 0.075, 0.28).normalize();

const RAIL_H = 1.08;

/** The evening's haze: mauve, gold toward the sun. */
const AIR = { haze: '#9a6a70', sunHaze: '#f0a068', sun: SUN_DIR, from: 90, half: 330, glow: 1.0, lit: 0.34 };

export function* buildRoof(mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  const kit = new Kit('roof', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:roof';
  const high = quality === 'high';
  const D = ROOF.deck;
  const P = ROOF.pavilion;
  const C = ROOF.canopy;
  const cy = ROOF.canopyY;

  // --- the deck, its stone edge, the tower under it ---------------------------------------------------
  kit.box('deck', D.x0, D.x1, -0.2, 0, D.z0, D.z1, 2.8);
  // (stopping just short of the deck's edge, so their ends never share a plane)
  kit.box('pavers', C.x0, P.x0 - 0.005, -0.2, 0.004, C.z0, C.z1, 3.2);
  const edge = 0.5;
  kit.box('stone-warm', D.x0 - edge, D.x1 + edge, -0.7, 0.06, D.z0 - edge, D.z0, 1.6);
  kit.box('stone-warm', D.x0 - edge, D.x1 + edge, -0.7, 0.06, D.z1, D.z1 + edge, 1.6);
  kit.box('stone-warm', D.x0 - edge, D.x0, -0.7, 0.06, D.z0, D.z1, 1.6);
  kit.box('stone-warm', D.x1, D.x1 + edge, -0.7, 0.06, D.z0, P.z0, 1.6);
  kit.box('stone-warm', D.x1, D.x1 + edge, -0.7, 0.06, P.z1, D.z1, 1.6);
  // (the tower's own east face takes in the pavilion over its edge)
  const below: Block = { x: (D.x0 - 0.4 + P.x1 + 0.2) / 2, z: 0, w: P.x1 + 0.2 - (D.x0 - 0.4), d: D.z1 - D.z0 + 0.8, y0: -ROOF.depth, y1: -0.72, style: 'stone', tint: new THREE.Color('#dccdb0'), seed: 0.417, lit: 0.5 };

  yield;
  // --- the glass railing round the deck -----------------------------------------------------------------
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(len / 1.7));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      kit.box('brushed', x - 0.022, x + 0.022, 0.012, RAIL_H - 0.02, z - 0.022, z + 0.022);
      kit.box('brushed', x - 0.07, x + 0.07, 0, 0.012, z - 0.07, z + 0.07);
      for (const y of [0.24, 0.84]) kit.box('brushed', alongX ? x - 0.055 : x - 0.026, alongX ? x + 0.055 : x + 0.026, y, y + 0.05, alongX ? z - 0.026 : z - 0.055, alongX ? z + 0.026 : z + 0.055);
    }
    if (alongX) {
      kit.box('glass', x0, x1, 0.1, RAIL_H - 0.08, z0 - 0.01, z0 + 0.01);
      kit.box('teak', x0 - 0.04, x1 + 0.04, RAIL_H - 0.02, RAIL_H + 0.03, z0 - 0.05, z0 + 0.05);
      kit.solid(x0, x1, z0 - 0.1, z0 + 0.1, RAIL_H);
    } else {
      kit.box('glass', x0 - 0.01, x0 + 0.01, 0.1, RAIL_H - 0.08, z0, z1);
      kit.box('teak', x0 - 0.05, x0 + 0.05, RAIL_H - 0.02, RAIL_H + 0.03, z0 - 0.04, z1 + 0.04);
      kit.solid(x0 - 0.1, x0 + 0.1, z0, z1, RAIL_H);
    }
  };
  const inset = 0.2;
  rail(D.x0 + inset, D.z0 + inset, D.x0 + inset, D.z1 - inset);
  rail(D.x0 + inset, D.z0 + inset, D.x1 - inset, D.z0 + inset);
  rail(D.x0 + inset, D.z1 - inset, D.x1 - inset, D.z1 - inset);
  rail(D.x1 - inset, D.z0 + inset, D.x1 - inset, P.z0);
  rail(D.x1 - inset, P.z1, D.x1 - inset, D.z1 - inset);

  yield;
  // --- the pavilion: stone walls either side of the elevators, its roof over the arrivals ----------------
  const bankSpan = LIFTS.roof.cars * 1.9 + 0.8;
  kit.box('granite', P.x0, P.x1, 0, cy, P.z0, -bankSpan / 2, 1.2);
  kit.box('granite', P.x0, P.x1, 0, cy, bankSpan / 2, P.z1, 1.2);
  // slim piers and a lit slot between them, so the stone isn't one flat slab
  for (const s of [-1, 1] as const) {
    const [a, b] = [bankSpan / 2, P.z1];
    for (let k = 0; k <= 4; k++) {
      const z = s * (a + 0.25 + ((b - a - 0.5) * k) / 4);
      kit.box('stone-warm', P.x0 - 0.07, P.x0, 0.12, cy - 0.12, z - 0.16, z + 0.16);
    }
    kit.box('stone-warm', P.x0 - 0.09, P.x0, 0, 0.12, s < 0 ? -b : a, s < 0 ? -a : b);
    kit.box('stone-warm', P.x0 - 0.09, P.x0, cy - 0.12, cy, s < 0 ? -b : a, s < 0 ? -a : b);
    for (const k of [0.5, 1.5, 2.5, 3.5]) {
      const z = s * (a + 0.25 + ((b - a - 0.5) * k) / 4);
      kit.light(hdr('#ffc98a', 2.0), P.x0 - 0.02, 0.16, z, 0.03, 0.02, 0.5);
      kit.lamp({ x: P.x0 - 0.5, y: 0.6, z, color: '#ffc080', k: 1.6, reach: 4, shine: 0 });
    }
  }
  kit.solid(P.x0, P.x1, P.z0, -bankSpan / 2, cy);
  kit.solid(P.x0, P.x1, bankSpan / 2, P.z1, cy);
  const bank = new Bank(LIFTS.roof, kit.batch, kit.glow, mats, col, { height: cy, clad: 'granite', trim: 'brass', door: 'lift-door' }, panelTexture('roof'));
  group.add(bank.group);
  kit.box('granite', C.x0, P.x1, cy, cy + 0.34, C.z0, C.z1, 1.2);
  kit.box('ceiling-light', C.x0 + 0.2, P.x0, cy - 0.01, cy, C.z0 + 0.2, C.z1 - 0.2);
  kit.box('brass', C.x0 - 0.03, C.x0, cy + 0.06, cy + 0.14, C.z0, C.z1);
  kit.light(GLOW.soft, C.x0 + 0.25, cy - 0.03, 0, 0.03, 0.03, C.z1 - C.z0 - 0.6);
  for (const z of [C.z0 + 0.5, C.z1 - 0.5]) {
    kit.cylinder('brass', C.x0 + 0.5, z, 0.09, 0, cy, 14);
    kit.post(C.x0 + 0.5, z, 0.12, cy);
    kit.shadeRound(C.x0 + 0.5, z, 0.09, 1.2);
  }
  for (let x = C.x0 + 1.4; x < P.x0 - 0.6; x += 2.4) {
    for (const z of [-3.6, 0, 3.6]) {
      kit.glow.add(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16), GLOW.bulb, { x, y: cy - 0.016, z });
      kit.lamp({ x, y: cy - 0.1, z, color: '#ffcf94', k: 9, reach: 6, shine: 0.4 });
    }
  }
  // big pots with palms either side of the arrivals
  for (const z of [C.z0 - 0.9, C.z1 + 0.9]) {
    kit.pieces.put('pot', { x: P.x0 - 1.6, z, s: [1.35, 0.84, 1.35], tint: '#d8cfc0' });
    skin.box({ of: 'plain', tint: '#1c140d', rough: 1 }, P.x0 - 2.0, P.x0 - 1.2, 0.7, 0.74, z - 0.4, z + 0.4);
    kit.shadeRound(P.x0 - 1.6, z, 0.62, 0.8);
    kit.prop('palm', P.x0 - 1.6, z, 4.2, z * 0.5, 0.8);
    kit.post(P.x0 - 1.6, z, 0.7, 1.5);
  }

  yield;
  // --- loungers along the west railing, facing the sun -----------------------------------------------
  const loungers = [-10.2, -7.0, -3.8, 3.8, 7.0, 10.2];
  loungers.forEach((z, i) => {
    const x = D.x0 + 2.6;
    kit.pieces.put('lounger', { x, z });
    // a rolled towel at its foot on some, a hat on another
    if (i % 3 === 0) kit.batch.add(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 14).rotateX(Math.PI / 2), kit.mat('enamel'), { x: x - 0.78, y: 0.5, z });
    kit.solid(x - 1.0, x + 1.05, z - 0.4, z + 0.4, 0.9);
    kit.shade(x - 1.0, x + 1.05, z - 0.38, z + 0.38, 0.6, true);
    // (laid back with the feet to the sun, as on the pool deck)
    kit.seat({ id: `roof.lounger.${i + 1}`, x: x + 0.12, z, yaw: -Math.PI / 2, top: 0.34, kind: 'bench', repose: 'lounge', say: 'Lie down' });
    // a side table between pairs
    if (i % 2 === 0 && loungers[i + 1] !== undefined) {
      const tz = (z + loungers[i + 1]!) / 2;
      kit.pieces.put('side-table', { x: x + 0.2, z: tz });
      kit.prop('glass-cocktail', x + 0.12, tz + 0.05, 0.16, i, 0.48);
      kit.post(x + 0.2, tz, 0.28, 0.5);
      kit.shadeRound(x + 0.2, tz, 0.26, 0.48, true);
    }
  });
  // a coin telescope on the prow, looking west
  kit.pieces.put('telescope', { x: SCOPE.x, z: SCOPE.z });
  kit.post(SCOPE.x, SCOPE.z, 0.24, 1.4);
  kit.shadeRound(SCOPE.x, SCOPE.z, 0.22, 1.2);

  roofGarden(kit, high, TAKEN);

  yield;
  // --- two sofa groups round fire tables, under strings of bulbs ---------------------------------------
  const sofa = FURNITURE.sofa;
  const fires: { x0: number; x1: number; y: number; z: number }[] = [];
  [-5.4, 5.4].forEach((gz, gi) => {
    const gx = -134.5;
    for (const side of [-1, 1] as const) {
      const cz = gz + side * 1.35;
      const yaw = side < 0 ? 0 : Math.PI;
      kit.pieces.put('terrace-sofa', { x: gx, z: cz, ry: yaw });
      kit.solid(gx - sofa.w / 2, gx + sofa.w / 2, cz - sofa.d / 2, cz + sofa.d / 2, sofa.h);
      kit.shade(gx - sofa.w / 2, gx + sofa.w / 2, cz - sofa.d / 2, cz + sofa.d / 2, sofa.h, true);
      sofa.seats!.forEach((s, k) => {
        const lx = side < 0 ? s.x : -s.x;
        const id = `roof.sofa.${gi + 1}${side < 0 ? 'a' : 'b'}.${k + 1}`;
        if (!TAKEN.has(id)) kit.seat({ id, x: gx + lx, z: cz + (side < 0 ? s.z : -s.z), yaw, top: sofa.top!, kind: 'sofa' });
      });
    }
    // the fire table: a stone table with glass guards round the burner, flames standing in it
    kit.pieces.put('fire-table', { x: gx, z: gz });
    fires.push({ x0: gx - 0.62, x1: gx + 0.62, y: 0.41, z: gz });
    kit.box('glass', gx - 0.72, gx + 0.72, 0.42, 0.62, gz - 0.13, gz - 0.12);
    kit.box('glass', gx - 0.72, gx + 0.72, 0.42, 0.62, gz + 0.12, gz + 0.13);
    for (const dx of [-0.36, 0.36]) kit.lamp({ x: gx + dx, y: 0.75, z: gz, color: '#ff8a3a', k: 2.6, reach: 5, shine: 0.5 });
    // an outdoor rug under the group
    skin.box({ of: 'plain', tint: '#7a6a58', rough: 0.95 }, gx - 1.75, gx + 1.75, 0, 0.002, gz - 2.15, gz + 2.15, 'y');
    skin.box({ of: 'plain', tint: '#d6c8ae', rough: 0.95 }, gx - 1.62, gx + 1.62, 0, 0.0055, gz - 2.02, gz + 2.02, 'y');
    for (const k of [-3, -2, -1, 0, 1, 2, 3]) skin.box({ of: 'plain', tint: k % 2 ? '#8a4a34' : '#4a5a5c', rough: 0.95 }, gx - 1.61, gx + 1.61, 0, 0.0085, gz + k * 0.56 - 0.05, gz + k * 0.56 + 0.05, 'y');
    kit.solid(gx - 0.97, gx + 0.97, gz - 0.38, gz + 0.38, 0.62);
    kit.shade(gx - 0.95, gx + 0.95, gz - 0.36, gz + 0.36, 0.4);
    kit.prop('lamp-floor', gx - sofa.w / 2 - 0.45, gz + (gi === 0 ? -1.35 : 1.35), 1.6);
    kit.lamp({ x: gx - sofa.w / 2 - 0.45, y: 1.35, z: gz + (gi === 0 ? -1.35 : 1.35), color: '#ffc488', k: 3, reach: 5, shine: 0.4 });
    kit.post(gx - sofa.w / 2 - 0.45, gz + (gi === 0 ? -1.35 : 1.35), 0.25, 1.6);
    kit.shadeRound(gx - sofa.w / 2 - 0.45, gz + (gi === 0 ? -1.35 : 1.35), 0.16, 0.9);
  });
  // the strings of bulbs: four posts, bulbs hung in sagging lines between them
  const posts = [
    [-140.8, -8.9],
    [-128.6, -8.9],
    [-140.8, 8.9],
    [-128.6, 8.9],
  ] as const;
  for (const [x, z] of posts) {
    kit.box('teak', x - 0.055, x + 0.055, 0.03, 3.4, z - 0.055, z + 0.055);
    kit.box('steel', x - 0.075, x + 0.075, 0, 0.34, z - 0.075, z + 0.075);
    kit.box('steel', x - 0.15, x + 0.15, 0, 0.02, z - 0.15, z + 0.15);
    kit.box('steel', x - 0.07, x + 0.07, 3.4, 3.44, z - 0.07, z + 0.07);
    kit.post(x, z, 0.12, 3.4);
    kit.shadeRound(x, z, 0.16, 0.8);
  }
  const bulb = hdr('#ffd9a0', 2.8);
  const black = { of: 'plain', tint: '#15130f', rough: 0.7 } as const;
  const string = (a: readonly [number, number], b: readonly [number, number]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(long / 0.55);
    const at = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 3.3 - Math.sin(t * Math.PI) * 0.7, a[1] + (b[1] - a[1]) * t);
    // the wire, and each bulb hanging off it in its cap
    skin.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at(i / 12))), 36, 0.007, 4), black);
    for (let i = 1; i < n; i++) {
      const p = at(i / n);
      skin.add(new THREE.CylinderGeometry(0.013, 0.017, 0.055, 7), black, new THREE.Matrix4().makeTranslation(p.x, p.y - 0.03, p.z));
      kit.glow.add(new THREE.SphereGeometry(0.031, 9, 7).scale(1, 1.25, 1), bulb, { x: p.x, y: p.y - 0.09, z: p.z });
      if (i % 4 === 2) kit.lamp({ x: p.x, y: p.y, z: p.z, color: '#ffc27c', k: 3.4, reach: 6.5, shine: 0.6 });
    }
  };
  string(posts[0], posts[1]);
  string(posts[2], posts[3]);
  string(posts[0], posts[3]);
  string(posts[1], posts[2]);
  // (and on from the near posts to the roof over the arrivals, over the café tables and the bar)
  string(posts[1], [C.x0 + 0.5, C.z0 + 0.5]);
  string(posts[3], [C.x0 + 0.5, C.z1 - 0.5]);

  yield;
  // --- the bar, on the north side ------------------------------------------------------------------------
  const bar = { x0: -127.4, x1: -119.4, z0: D.z0 + 2.7, z1: D.z0 + 3.5 };
  kit.box('wood', bar.x0, bar.x1, 0, 1.04, bar.z0, bar.z1, 1.2);
  kit.box('marble-black', bar.x0 - 0.06, bar.x1 + 0.06, 1.04, 1.1, bar.z0 - 0.04, bar.z1 + 0.12, 1.2);
  // battens down its front over a dark plinth, a rail on brackets for your feet
  for (let x = bar.x0 + 0.03; x < bar.x1 - 0.05; x += 0.092) kit.box('teak', x, x + 0.05, 0.1, 0.98, bar.z1, bar.z1 + 0.024);
  for (const x of [bar.x0 - 0.024, bar.x1]) for (let z = bar.z0 + 0.03; z < bar.z1 - 0.04; z += 0.092) kit.box('teak', x, x + 0.024, 0.1, 0.98, z, z + 0.05);
  kit.batch.add(new THREE.CylinderGeometry(0.022, 0.022, bar.x1 - bar.x0, 10).rotateZ(Math.PI / 2), kit.mat('brass'), { x: (bar.x0 + bar.x1) / 2, y: 0.22, z: bar.z1 + 0.2 });
  for (let x = bar.x0 + 0.4; x < bar.x1; x += 1.8) kit.box('brass', x - 0.01, x + 0.01, 0.214, 0.226, bar.z1 + 0.03, bar.z1 + 0.2);
  kit.light(GLOW.shelf, (bar.x0 + bar.x1) / 2, 1.02, bar.z1 + 0.005, bar.x1 - bar.x0 - 0.2, 0.02, 0.01);
  kit.solid(bar.x0, bar.x1, bar.z0, bar.z1 + 0.12, 1.1);
  kit.shade(bar.x0, bar.x1, bar.z0, bar.z1, 1.1);
  // the back bar: a cabinet with lit shelves and bottles, a canopy over the whole
  const bb = { z0: D.z0 + 0.55, z1: D.z0 + 1.05 };
  kit.box('wood', bar.x0, bar.x1, 0, 0.95, bb.z0, bb.z1, 1.2);
  kit.box('wood', bar.x0, bar.x1, 0.95, 2.4, bb.z0, bb.z0 + 0.1, 1.2);
  for (const y of [1.35, 1.8]) {
    kit.box('marble-black', bar.x0 + 0.1, bar.x1 - 0.1, y - 0.03, y, bb.z0 + 0.1, bb.z1, 1.2);
    kit.light(GLOW.shelf, (bar.x0 + bar.x1) / 2, y - 0.035, bb.z1 - 0.02, bar.x1 - bar.x0 - 0.4, 0.01, 0.02);
  }
  kit.solid(bar.x0, bar.x1, bb.z0, bb.z1, 2.4);
  kit.shade(bar.x0, bar.x1, bb.z0, bb.z1, 1.6);
  const bottles = ['bottle-tall', 'bottle-red', 'bottle-white'] as const;
  const brnd = rng(0xba7);
  for (const y of [0.95, 1.35, 1.8]) {
    for (let x = bar.x0 + 0.4; x < bar.x1 - 0.3; x += 0.34 + brnd() * 0.2) {
      const k = bottles[Math.floor(brnd() * 3)]!;
      kit.prop(k, x, bb.z0 + 0.3, k === 'bottle-tall' ? 0.34 : 0.3, brnd() * 6, y);
    }
  }
  for (let x = bar.x0 + 0.5; x < bar.x1; x += 1.9) kit.prop('glass-cocktail', x, bar.z0 + 0.35, 0.16, 0, 1.1);
  kit.box('teak', bar.x0 - 0.3, bar.x1 + 0.3, 2.7, 2.8, bb.z0 - 0.2, bar.z1 + 0.6, 1.2);
  // rafters over it, their ends past the edge, a fascia, and vines of small bulbs along the front
  for (let x = bar.x0 - 0.2; x <= bar.x1 + 0.21; x += 0.7) kit.box('teak', x - 0.03, x + 0.03, 2.8, 2.92, bb.z0 - 0.3, bar.z1 + 0.78);
  kit.box('teak', bar.x0 - 0.3, bar.x1 + 0.3, 2.62, 2.8, bar.z1 + 0.6, bar.z1 + 0.64);
  for (let x = bar.x0 - 0.2; x < bar.x1 + 0.3; x += 0.3) kit.glow.add(new THREE.SphereGeometry(0.02, 7, 5), hdr('#ffd9a0', 2.2), { x, y: 2.58 - 0.05 * Math.abs(Math.sin(x * 2.6)), z: bar.z1 + 0.66 });
  for (const x of [bar.x0 - 0.2, bar.x1 + 0.2]) {
    kit.box('teak', x - 0.06, x + 0.06, 0, 2.7, bb.z0 - 0.1, bb.z0 + 0.02);
    kit.box('teak', x - 0.06, x + 0.06, 0, 2.7, bar.z1 + 0.48, bar.z1 + 0.6);
    kit.post(x, bar.z1 + 0.54, 0.08, 2.7);
    kit.shade(x - 0.06, x + 0.06, bar.z1 + 0.48, bar.z1 + 0.6, 1);
  }
  for (let x = bar.x0 + 0.9; x < bar.x1 - 0.4; x += 1.62) {
    kit.glow.add(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 14), GLOW.bulb, { x, y: 2.694, z: bar.z0 + 0.7 });
    kit.lamp({ x, y: 2.65, z: bar.z0 + 0.7, color: '#ffca8c', k: 6, reach: 5, shine: 0.4 });
  }
  const stoolZ = bar.z1 + 0.62;
  let si = 0;
  for (let x = bar.x0 + 0.8; x < bar.x1 - 0.5; x += 1.55) {
    kit.prop('stool', x, stoolZ, BAR_STOOL.h, 0);
    kit.post(x, stoolZ, BAR_STOOL.r, BAR_STOOL.h);
    kit.shadeRound(x, stoolZ, BAR_STOOL.r - 0.01, BAR_STOOL.h);
    kit.seat({ id: `roof.stool.${++si}`, x, z: stoolZ, yaw: Math.PI, top: BAR_STOOL.h, kind: 'stool' });
  }

  yield;
  // --- planters along the south railing, and at the deck's corners --------------------------------------
  for (let x = D.x0 + 6; x < D.x1 - 8; x += 7.5) {
    const z = D.z1 - 1.0;
    kit.box('stone-warm', x - 1.6, x + 1.6, 0, 0.55, z - 0.4, z + 0.4, 1.6);
    kit.box('soil', x - 1.5, x + 1.5, 0.55, 0.56, z - 0.3, z + 0.3);
    kit.box('stone-warm', x - 1.64, x + 1.64, 0.55, 0.6, z + 0.3, z + 0.44);
    kit.box('stone-warm', x - 1.64, x + 1.64, 0.55, 0.6, z - 0.44, z - 0.3);
    for (const dx of [-1.05, -0.35, 0.35, 1.05]) kit.pieces.put('hedge', { x: x + dx, y: 0.5, z, ry: Math.round(dx * 3 + x) % 2 ? Math.PI : 0, s: [0.84, 0.78 + 0.1 * Math.sin(dx * 5 + x), 0.88] });
    kit.solid(x - 1.6, x + 1.6, z - 0.4, z + 0.4, 0.95);
    kit.shade(x - 1.6, x + 1.6, z - 0.4, z + 0.4, 0.9);
    kit.prop('plant-b', x - 1.0, z, 1.3, x, 0.56);
    kit.prop('plant-a', x + 1.0, z, 1.2, -x, 0.56);
  }
  for (const [x, z] of [
    [D.x0 + 1.2, D.z0 + 1.2],
    [D.x0 + 1.2, D.z1 - 1.2],
  ] as const) {
    kit.pieces.put('pot', { x, z, s: [1.2, 0.74, 1.2], tint: '#d8cfc0' });
    skin.box({ of: 'plain', tint: '#1c140d', rough: 1 }, x - 0.36, x + 0.36, 0.6, 0.64, z - 0.36, z + 0.36);
    kit.shadeRound(x, z, 0.55, 0.8);
    kit.prop('palm', x, z, 3.4, x + z, 0.7);
    kit.post(x, z, 0.6, 1.4);
  }

  yield;
  // --- the city: neighbouring towers, the skyline, the streets below, the sky ------------------------------
  const rnd = rng(0x5e7);
  const cx = -135;
  // the tall neighbours to the east, behind the pavilion (the casino's floor is out that way: they
  // stand between)
  const near = [
    ...tower(-88, -33, 18, 34, -ROOF.depth, ROOF.depth + 32, 'pale', rnd),
    ...tower(-86, 0, 16, 28, -ROOF.depth, ROOF.depth + 14, 'glass', rnd),
    ...tower(-89, 32, 20, 32, -ROOF.depth, ROOF.depth + 44, 'brick', rnd),
  ];
  const clear = { x0: D.x0 - 14, x1: -74, z0: -56, z1: 56 };
  const sunAngle = Math.atan2(SUN_DIR.x, SUN_DIR.z);
  const far = cityFar({
    cx,
    cz: 0,
    r0: 34,
    r1: high ? 560 : 420,
    y0: -ROOF.depth,
    seed: 0x5e7,
    peak: ROOF.depth + 95,
    low: 46,
    keep: (x, z, w, d) => x + w / 2 > clear.x0 && x - w / 2 < clear.x1 && z + d / 2 > (x < D.x0 ? -30 : clear.z0) && z - d / 2 < (x < D.x0 ? 30 : clear.z1),
    // the sun's side stays low, the more so the nearer, so the view over the railing is open
    most: (x, z) => {
      const r = Math.hypot(x - cx, z);
      const toSun = Math.cos(Math.atan2(x - cx, z) - sunAngle);
      return ROOF.depth + (toSun > 0.45 ? -46 + 72 * Math.min(1, r / 420) : r < 130 ? 6 : 95);
    },
  });
  const city = facades([below, ...near, ...far], quality, AIR);
  group.add(city.mesh);
  const beacons = new Beacons(
    [...near, ...far].filter((b) => b.y1 > 16 && b.w > 6 && !b.open).map((b) => new THREE.Vector3(b.x, b.y1 + 1.2, b.z)),
    29,
  );
  group.add(beacons.points);
  group.add(cityBelow(620, -ROOF.depth, 0xc17, AIR));
  group.add(skyDome('sunset', SUN_DIR));

  // the edge of the zone: nobody walks off the deck
  kit.solid(D.x0 - 1, D.x0 - 0.1, D.z0 - 1, D.z1 + 1, 3);
  kit.solid(D.x0 - 1, D.x1 + 1, D.z0 - 1, D.z0 - 0.1, 3);
  kit.solid(D.x0 - 1, D.x1 + 1, D.z1 + 0.1, D.z1 + 1, 3);
  kit.solid(P.x1, P.x1 + 1, D.z0, D.z1, 3);

  const meshes = kit.batch.build(group, 'roof');
  const glowMeshes = kit.glow.build(group);
  const walls = skin.build(group, 'roof', quality)!;
  group.add(kit.pieces.group);
  const burning = { value: 0 };
  group.add(flames(fires, burning));
  const evening = new LampLight({ x0: D.x0 - 1, x1: P.x1 + 1, z0: D.z0 - 1, z1: D.z1 + 1 }, [], high ? 0.25 : 0.5);
  for (const l of kit.lights) evening.add(l);
  evening.build();
  /** The pictures and the pieces, fetched the first time anyone comes up here. */
  let renderer: THREE.WebGLRenderer | null = null;
  const dress = async (q: Quality) => {
    if (!renderer) return;
    await Promise.all([loadSurfaces(q, renderer), kit.pieces.build(q, 'roof')]);
    walls.material = surfaceMaterial(q);
    city.setQuality(q);
  };
  let mirrored: THREE.WebGLRenderTarget | null = null;
  // v8: everything standing on the deck sits in its own soft shadow
  const shadows = kit.shadows();
  if (shadows) group.add(shadows);
  const props = new Props(quality);
  group.add(props.group);
  const ready = props.build(kit.props, kit.chandeliers).catch((err) => console.warn('roof props failed', err));

  return {
    id: 'roof',
    group,
    bank,
    seats: kit.seats,
    ready,
    games: (host) => [
      new RoofGuests(host, group, quality),
      new RoofScope(host),
      // the bar's keeper, who pours what's on the menu as the ones downstairs do
      new Staff(host, group, col, [{ role: 'bartender', as: 'Sky bar', x: (bar.x0 + bar.x1) / 2, z: (bb.z1 + bar.z0) / 2, yaw: 0, serve: { label: 'Order a drink', x: (bar.x0 + bar.x1) / 2, z: bar.z1 + 0.95, r: 1.7 } }], 'roof-staff', 47),
    ],
    load(r) {
      renderer = r;
      return dress(quality);
    },
    enter() {
      evening.use();
      if (mirrored) setSurfaceEnv(mirrored.texture, 0.8);
    },
    mirror(take) {
      if (mirrored || !high) return;
      mirrored = take(new THREE.Vector3(-138, 2.4, 0), 650);
      setSurfaceEnv(mirrored.texture, 0.8);
      city.setEnv(mirrored.texture, 1);
    },
    light() {
      return 'outside';
    },
    ceilingAt(x, z) {
      if (x >= C.x0 && x <= P.x1 && z >= C.z0 && z <= C.z1) return cy;
      if (x >= -127.8 && x <= -119 && z >= D.z0 && z <= D.z0 + 4.1) return 2.7;
      return null;
    },
    update(dt, _people, _calm, _me, _cars, eye) {
      swayTime.value += dt;
      burning.value += dt;
      if (eye) {
        evening.update(eye);
        kit.pieces.update(eye);
      }
      beacons.update(dt);
    },
    setQuality(q) {
      void props.setQuality(q);
      void dress(q).catch((err) => console.warn('roof assets failed', err));
    },
    dispose() {
      bank.dispose();
      evening.dispose();
      city.dispose();
      kit.pieces.clear();
      walls.dispose();
      mirrored?.dispose();
      for (const m of [...meshes.meshes, ...glowMeshes.meshes]) m.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.Material & { map?: THREE.Texture | null; emissiveMap?: THREE.Texture | null };
        if (mat.name?.startsWith('sky-') || mat.name === 'city-below' || mat.name === 'contact-shadow') {
          mat.map?.dispose();
          mat.emissiveMap?.dispose();
          mat.dispose();
          mesh.geometry.dispose();
        }
      });
      group.removeFromParent();
    },
  };
}
