// 2.2.1: the middle of the sky terrace, which was bare boards: a stone walk from the elevators out to
// the telescope, round a tree with a bench about it and lights in its branches; café tables with a
// candle each to the south and by the north rail, two heaters between them, and hedges along the
// north rail like the south's.

import * as THREE from 'three';
import { hdr } from '../materials.ts';
import type { Kit } from './kit.ts';
import { ROOF, ROOF_TREE as TREE } from './plan.ts';

/** The walk's half width. */
export const WALK = 1.25;

/** The café tables: where, which way their chairs stand (the first chair's side), how many. */
export const TABLES: readonly { x: number; z: number; a: number; n: 2 | 3 }[] = [
  { x: -124.9, z: 7.5, a: 0.5, n: 2 },
  { x: -121.4, z: 10.2, a: 1.3, n: 3 },
  { x: -117.4, z: 10.9, a: 1.75, n: 2 },
  { x: -130.9, z: -10.3, a: 1.2, n: 2 },
  { x: -135.6, z: -10.0, a: 1.9, n: 3 },
];
const CHAIR = { out: 0.64, top: 0.45 };
/** Chair `k` of table `t`: where it stands and which way whoever sits there faces. */
export function chairAt(t: (typeof TABLES)[number], k: number): { x: number; z: number; yaw: number; top: number } {
  const a = t.a + (k / t.n) * Math.PI * 2;
  return { x: t.x + Math.sin(a) * CHAIR.out, z: t.z + Math.cos(a) * CHAIR.out, yaw: a + Math.PI, top: CHAIR.top };
}
/** The telescope on the prow: its foot, and where you stand to look through it. */
export const SCOPE = { x: ROOF.deck.x0 + 1.2, z: 0, stand: ROOF.deck.x0 + 2.0, eye: 1.62 } as const;

const BULB = '#ffd9a0';

/** `taken`: the seats the house's own guests have (roof-company.ts), so nobody is offered them. */
export function roofGarden(kit: Kit, high: boolean, taken: ReadonlySet<string>): void {
  const D = ROOF.deck;
  const C = ROOF.canopy;
  const skin = kit.skin!;
  const full = Math.PI * 2;
  /** Part of a ring round the tree, smooth enough to sit beside. */
  const ring = (mat: string, r0: number, r1: number, a0: number, a1: number, y0: number, y1: number) => kit.sector(mat, TREE.x, TREE.z, r0, r1, a0, a1, y0, y1, 2.4, high ? 0.2 : 0.36);

  // --- the walk ------------------------------------------------------------------------------------------
  // (a little over the boards; the ring round the tree lies between its two halves)
  const gap = Math.sqrt(TREE.ring ** 2 - WALK ** 2);
  const runs = [
    [D.x0 + 0.5, TREE.x - gap],
    [TREE.x + gap, C.x0],
  ] as const;
  for (const [x0, x1] of runs) {
    kit.box('pavers', x0, x1, -0.1, 0.006, -WALK, WALK);
    for (const s of [-1, 1] as const) {
      kit.box('stone-warm', x0, x1, -0.1, 0.011, Math.min(s * WALK, s * (WALK + 0.12)), Math.max(s * WALK, s * (WALK + 0.12)));
      // small lights let into the edge, each a low warm pool on the stone
      for (let x = x0 + 1.1; x < x1 - 0.4; x += 2.3) {
        kit.light(hdr('#ffcf94', 1.9), x, 0.013, s * (WALK + 0.06), 0.1, 0.005, 0.05);
        kit.lamp({ x, y: 0.3, z: s * (WALK - 0.1), color: '#ffbe7a', k: 0.9, reach: 2.6, shine: 0 });
      }
    }
  }
  ring('pavers', TREE.bed - 0.1, TREE.ring, 0, full, -0.1, 0.006);
  // (the ring's border stops where the walk comes in)
  const open = Math.asin((WALK + 0.12) / TREE.ring);
  ring('stone-warm', TREE.ring, TREE.ring + 0.12, open, Math.PI - open, 0, 0.011);
  ring('stone-warm', TREE.ring, TREE.ring + 0.12, Math.PI + open, full - open, 0, 0.011);

  // --- the tree, its bed and the bench round it --------------------------------------------------------------
  kit.cylinder('stone-warm', TREE.x, TREE.z, TREE.bed, 0, 0.56, high ? 48 : 28);
  ring('stone-warm', TREE.bed - 0.16, TREE.bed + 0.05, 0, full, 0.56, 0.63);
  kit.cylinder('soil', TREE.x, TREE.z, TREE.bed - 0.15, 0.5, 0.585, 32);
  const slats = 3;
  const inner = TREE.bed + 0.06;
  const wide = (TREE.bench - inner) / slats;
  for (let i = 0; i < slats; i++) ring('teak', inner + i * wide, inner + (i + 1) * wide - 0.016, 0, full, TREE.top - 0.045, TREE.top);
  const legs = 8;
  for (let i = 0; i < legs; i++) {
    const a = ((i + 0.5) / legs) * full;
    const r = (inner + TREE.bench) / 2;
    kit.turned('teak', TREE.x + Math.sin(a) * r, (TREE.top - 0.045) / 2, TREE.z + Math.cos(a) * r, 0.06, TREE.top - 0.045, wide * slats - 0.22, a);
    kit.seat({ id: `roof.tree.${i + 1}`, x: TREE.x + Math.sin((i / legs) * full) * 1.52, z: TREE.z + Math.cos((i / legs) * full) * 1.52, yaw: (i / legs) * full, top: TREE.top, kind: 'bench' });
  }
  // a strip of light under the bench, washing the stones
  ring('brass', TREE.bed, TREE.bed + 0.015, 0, full, 0.34, 0.37);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * full;
    kit.lamp({ x: TREE.x + Math.sin(a) * 2.0, y: 0.22, z: TREE.z + Math.cos(a) * 2.0, color: '#ffbe7a', k: 1.3, reach: 2.8, shine: 0 });
  }
  kit.pieces.put('tree-b', { x: TREE.x, y: 0.54, z: TREE.z, ry: 0.7, s: 0.82 });
  // low green at its foot, and two small floodlights up into the leaves
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * full + 0.3;
    kit.prop(i % 2 ? 'plant-b' : 'plant-a', TREE.x + Math.sin(a) * 0.68, TREE.z + Math.cos(a) * 0.68, 0.62 + 0.1 * Math.sin(i * 2.3), a * 2, 0.57);
  }
  kit.lamp({ x: TREE.x, y: 2.1, z: TREE.z, color: '#ffcb8e', k: 7, reach: 6, shine: 0.2 });
  kit.post(TREE.x, TREE.z, TREE.bench, TREE.top);
  kit.post(TREE.x, TREE.z, 0.3, 4);
  kit.shadeRound(TREE.x, TREE.z, TREE.bench, 0.6);
  // bulbs on a wire round the trunk, up into the crown
  const wind = (t: number) => {
    const a = t * full * 4.5;
    const r = 0.19 - 0.05 * t;
    return new THREE.Vector3(TREE.x + Math.sin(a) * r, 0.75 + t * 1.75, TREE.z + Math.cos(a) * r);
  };
  skin.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 44 }, (_, i) => wind(i / 43))), high ? 120 : 60, 0.005, 3), { of: 'plain', tint: '#15130f', rough: 0.7 });
  const n = high ? 40 : 22;
  for (let i = 0; i < n; i++) {
    const p = wind((i + 0.5) / n);
    const a = Math.atan2(p.x - TREE.x, p.z - TREE.z);
    kit.glow.add(new THREE.SphereGeometry(0.016, 7, 5), hdr(BULB, 2.6), { x: p.x + Math.sin(a) * 0.018, y: p.y, z: p.z + Math.cos(a) * 0.018 });
  }

  // --- the café tables -----------------------------------------------------------------------------------------
  TABLES.forEach((t, i) => {
    kit.pieces.put('cafe-table', { x: t.x, z: t.z, ry: t.a });
    kit.post(t.x, t.z, 0.3, 0.75);
    kit.shadeRound(t.x, t.z, 0.34, 0.72, true);
    for (let k = 0; k < t.n; k++) {
      const c = chairAt(t, k);
      kit.pieces.put('cafe-chair', { x: c.x, z: c.z, ry: c.yaw });
      kit.shadeTurned(c.x, c.z, 0.5, 0.5, c.yaw, 0.45, true);
      kit.post(c.x, c.z, 0.24, 0.85);
      const id = `roof.cafe.${i + 1}.${k + 1}`;
      if (!taken.has(id)) kit.seat({ id, x: c.x, z: c.z, yaw: c.yaw, top: c.top, kind: 'chair' });
      const g = t.a + (k / t.n) * full + 0.35;
      kit.prop(i % 2 ? 'glass-cocktail' : 'glass-wine', t.x + Math.sin(g) * 0.2, t.z + Math.cos(g) * 0.2, i % 2 ? 0.16 : 0.2, g, 0.727);
    }
    // a candle in a glass
    kit.cylinder('enamel', t.x, t.z, 0.026, 0.733, 0.79, 12);
    kit.cylinder('glass', t.x, t.z, 0.045, 0.728, 0.85, 14);
    kit.glow.add(new THREE.SphereGeometry(0.011, 8, 6).scale(1, 2.1, 1), hdr('#ffb45a', 4), { x: t.x, y: 0.815, z: t.z });
    kit.lamp({ x: t.x, y: 1.0, z: t.z, color: '#ffae5e', k: 1.7, reach: 3, shine: 0.5 });
  });

  // --- two heaters: a weighted foot, a pole, the burner glowing under its hood -----------------------------------
  for (const [x, z] of [
    [-122.9, 7.9],
    [-133.2, -11.0],
  ] as const) {
    kit.cylinder('brushed', x, z, 0.23, 0, 0.44, high ? 28 : 16, 0.2);
    kit.cylinder('steel', x, z, 0.245, 0, 0.03, high ? 28 : 16);
    kit.cylinder('brushed', x, z, 0.03, 0.44, 1.98, 12);
    kit.cylinder('steel', x, z, 0.085, 1.96, 2.01, 18);
    kit.glow.add(new THREE.CylinderGeometry(0.07, 0.07, 0.19, 18, 1, true), hdr('#ff7a30', 2.4), { x, y: 2.105, z });
    kit.cylinder('brushed', x, z, 0.44, 2.21, 2.33, high ? 36 : 20, 0.05);
    kit.lamp({ x, y: 2.0, z, color: '#ff8a46', k: 4.2, reach: 4.6, shine: 0.2 });
    kit.post(x, z, 0.25, 2.3);
    kit.shadeRound(x, z, 0.24, 0.6);
  }

  // --- hedges along the north rail, as along the south -------------------------------------------------------------
  for (const x of [D.x0 + 6, D.x0 + 13.5]) {
    const z = D.z0 + 1.0;
    kit.box('stone-warm', x - 1.6, x + 1.6, 0, 0.55, z - 0.4, z + 0.4);
    kit.box('soil', x - 1.5, x + 1.5, 0.55, 0.56, z - 0.3, z + 0.3);
    kit.box('stone-warm', x - 1.64, x + 1.64, 0.55, 0.6, z + 0.3, z + 0.44);
    kit.box('stone-warm', x - 1.64, x + 1.64, 0.55, 0.6, z - 0.44, z - 0.3);
    for (const dx of [-1.05, -0.35, 0.35, 1.05]) kit.pieces.put('hedge', { x: x + dx, y: 0.5, z, ry: Math.round(dx * 3 + x) % 2 ? Math.PI : 0, s: [0.84, 0.78 + 0.1 * Math.sin(dx * 5 + x), 0.88] });
    kit.solid(x - 1.6, x + 1.6, z - 0.4, z + 0.4, 0.95);
    kit.shade(x - 1.6, x + 1.6, z - 0.4, z + 0.4, 0.9);
    kit.prop('plant-b', x - 1.0, z, 1.3, x, 0.56);
    kit.prop('plant-a', x + 1.0, z, 1.2, -x, 0.56);
  }
}
