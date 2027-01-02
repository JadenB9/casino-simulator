// 2.2: Lucky Links, the twelfth floor: nine holes of mini golf in a desert garden at dusk, round a
// lagoon with a volcano in it. Emerald turf and cream curbs, terrazzo paths, the last light painted
// on the walls, bulbs strung over all of it. The holes themselves are the ones the ball rolls on
// (shared/src/play/golf.ts): turf.ts lays them, obstacles.ts stands things on them, golf.ts plays.

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Quality } from '../../../render/engine3d.ts';
import type { Mats } from '../../materials.ts';
import { hdr } from '../../materials.ts';
import type { Collider } from '../../collision.ts';
import { LIFTS } from '../../../../../shared/src/lifts.ts';
import { HOLES, holeToWorld, turfAt, worldToHole } from '../../../../../shared/src/play/golf.ts';
import { Bank, bankSpan, panelTexture } from '../../city/bank.ts';
import { Kit } from '../../city/kit.ts';
import type { ZoneBuild } from '../../city/zone.ts';
import type { Look } from '../../city/street/skin.ts';
import { rng } from '../../city/sky.ts';
import { BAR_STOOL, FURNITURE } from '../../furniture-spec.ts';
import { BAR_MENU } from '../../../../../shared/src/items.ts';
import { DOLLAR } from '../../../../../shared/src/money.ts';
import { RecordWall, canvas, finishFloor, neon, own, signFonts, sky, textureOf, type NeonWord } from '../common.ts';
import { Staff } from '../staff.ts';
import { ACCENT, TERRAZZO_M, ceilingTexture, lavaTexture, duskTexture, terrazzoTexture } from './art.ts';
import { Golf } from './golf.ts';
import { Obstacles, die } from './obstacles.ts';
import { PEAK, WATER, Water, agave, bloom, bulbs, cactus, lantern, peak, peakAt, plant, pole, rock, sandstone, tuft } from './scenery.ts';
import { Frame, TURF, chips, coral, cream, dark, deep, layTurf, steel, teal, timber, white, type V3 } from './turf.ts';

/** The room, metres: its walls curve into the sky from `wall` up, and meet in round corners. */
export const LINKS = { x0: -219.4, x1: -183, z0: -15.6, z1: 15.6, wall: 3.6, cove: 1.6, corner: 2.4 } as const;
const TOP = LINKS.wall + LINKS.cove;

/** The lagoon's shore, as x and z. */
const SHORE: readonly (readonly [number, number])[] = [
  [-191.7, -8.1], [-195.5, -9.1], [-200.5, -8.8], [-204.9, -8.9], [-206, -7.3], [-205.9, -4.9], [-205.9, -1.2], [-205.6, 2], [-203.6, 4.4], [-199.6, 5.5], [-195.2, 5.3], [-192.1, 3.7], [-191.5, 1], [-192.3, -1.8], [-191.5, -4.6],
];
/** The boardwalk over it, west to east. */
const WALK = { x0: -206.4, x1: -191.1, z0: -7.2, z1: -5.6, y: 0.04 } as const;
/** The river at the sixth hole: what the floor leaves open for it. */
const POND: readonly (readonly [number, number])[] = [
  [-212.4, 11.8], [-209.9, 11.8], [-209.9, 14.35], [-209.2, 14.6], [-209.1, 15.58], [-213.3, 15.58], [-213.2, 14.6], [-212.4, 14.35],
];
const CLUB = { x0: -190.4, x1: -183, z0: 7.5, z1: 9.9, top: 3.2 } as const;

export function* buildGolf(mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  const high = quality === 'high';
  const R = LINKS;
  const kit = new Kit('golf', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:golf';
  const trash: { dispose(): void }[] = [];
  const rnd = rng(0x9071f);

  // --- the walls and the sky they turn into --------------------------------------------------------------
  const span = bankSpan(LIFTS.golf.cars);
  {
    // once round the room from the elevators' south side: where the wall stands and which way is in
    const line: { x: number; z: number; nx: number; nz: number; low: number }[] = [];
    const put = (x: number, z: number, nx: number, nz: number, low = 0) => line.push({ x, z, nx, nz, low });
    const c = R.corner;
    const arcs = high ? 10 : 6;
    const turn = (cx: number, cz: number, from: number) => {
      for (let i = 0; i <= arcs; i++) {
        const a = from + (i / arcs) * (Math.PI / 2);
        put(cx + Math.cos(a) * c, cz + Math.sin(a) * c, -Math.cos(a), -Math.sin(a));
      }
    };
    put(R.x1, span / 2, -1, 0);
    turn(R.x1 - c, R.z1 - c, 0);
    turn(R.x0 + c, R.z1 - c, Math.PI / 2);
    turn(R.x0 + c, R.z0 + c, Math.PI);
    turn(R.x1 - c, R.z0 + c, Math.PI * 1.5);
    put(R.x1, -span / 2, -1, 0, R.wall);
    put(R.x1, span / 2, -1, 0, R.wall);
    const steps = high ? 9 : 6;
    const up = R.wall + (Math.PI / 2) * R.cove;
    const rows: [number, number, number, number, number][] = [[0, 0, 0, 1, 0], [0, R.wall, R.wall / up, 1, 0]];
    for (let i = 1; i <= steps; i++) {
      const a = ((i / steps) * Math.PI) / 2;
      rows.push([R.cove * (1 - Math.cos(a)), R.wall + R.cove * Math.sin(a), (R.wall + a * R.cove) / up, Math.cos(a), -Math.sin(a)]);
    }
    const pos: number[] = [];
    const uv: number[] = [];
    const along = [0];
    for (let i = 1; i < line.length; i++) along.push(along[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z));
    const whole = along.at(-1)!;
    for (let i = 0; i < line.length - 1; i++) {
      const [p, q] = [line[i]!, line[i + 1]!];
      const low = Math.max(p.low, q.low === R.wall && p.low === R.wall ? R.wall : 0);
      for (let j = 0; j < rows.length - 1; j++) {
        if (low && j === 0) continue;
        const [a, b] = [rows[j]!, rows[j + 1]!];
        const v = [[p, a, i], [q, a, i + 1], [q, b, i + 1], [p, b, i]] as const;
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const [o, r, n] = v[k]!;
          pos.push(o.x + o.nx * r[0], r[1], o.z + o.nz * r[0]);
          uv.push((along[n]! / whole) * 2, r[2]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const dusk = duskTexture(high ? 4096 : 2048, high ? 512 : 256);
    const m = new THREE.Mesh(g, own(new THREE.MeshBasicMaterial({ map: dusk, side: THREE.DoubleSide }), 'dusk'));
    (m.material as THREE.MeshBasicMaterial).color.setScalar(0.86);
    m.name = 'golf:dusk';
    group.add(m);
    // the flat of the sky inside the cove
    const [w, d, r] = [R.x1 - R.x0 - 2 * R.cove, R.z1 - R.z0 - 2 * R.cove, c - R.cove];
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -d / 2);
    s.lineTo(w / 2 - r, -d / 2);
    s.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false);
    s.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2, false);
    s.absarc(-w / 2 + r, d / 2 - r, r, Math.PI / 2, Math.PI, false);
    s.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    const flat = new THREE.ShapeGeometry(s, arcs);
    const fp = flat.getAttribute('position');
    const fu = flat.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / w + 0.5, fp.getY(i) / d + 0.5);
    const over = yield* ceilingTexture(high ? 1024 : 512);
    const ceiling = new THREE.Mesh(flat.rotateX(Math.PI / 2).translate((R.x0 + R.x1) / 2, TOP, (R.z0 + R.z1) / 2), own(new THREE.MeshBasicMaterial({ map: over }), 'evening'));
    (ceiling.material as THREE.MeshBasicMaterial).color.setScalar(0.86);
    ceiling.name = 'golf:sky';
    group.add(ceiling);
    trash.push(dusk, over);
    const t = 0.3;
    kit.solid(R.x0 - t, R.x1 + t, R.z0 - t, R.z0, TOP);
    kit.solid(R.x0 - t, R.x1 + t, R.z1, R.z1 + t, TOP);
    kit.solid(R.x0 - t, R.x0, R.z0, R.z1, TOP);
    kit.solid(R.x1, R.x1 + t, R.z0, -span / 2, TOP);
    kit.solid(R.x1, R.x1 + t, span / 2, R.z1, TOP);
  }
  const bank = new Bank(LIFTS.golf, kit.batch, kit.glow, mats, col, { height: R.wall, clad: 'marble-light', trim: 'chrome', door: 'lift-door' }, panelTexture('golf'));
  group.add(bank.group);

  yield;
  // --- the paths, the turf, the water --------------------------------------------------------------------------
  const lagoon = shore(high ? 6 : 3);
  {
    const s = new THREE.Shape();
    s.moveTo(R.x0, -R.z0);
    for (const [x, z] of [[R.x0, R.z1], [R.x1 + 0.25, R.z1], [R.x1 + 0.25, R.z0], [R.x0, R.z0]] as const) s.lineTo(x, -z);
    const hole = (pts: readonly (readonly [number, number])[]) => s.holes.push(new THREE.Path(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
    hole(lagoon);
    hole(POND);
    HOLES.forEach((h, i) => {
      if (turfAt(h, h.cup[0], h.cup[1] + 0.07) > 0.05) return;
      const c = holeToWorld(i, ...h.cup);
      hole(Array.from({ length: 14 }, (_, k) => [c.x + Math.cos((k / 14) * Math.PI * 2) * 0.072, c.z + Math.sin((k / 14) * Math.PI * 2) * 0.072] as const));
    });
    const g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / TERRAZZO_M, p.getZ(i) / TERRAZZO_M);
    const t = terrazzoTexture(high ? 1024 : 512);
    trash.push(t);
    const floor = new THREE.Mesh(g, own(high ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.36 }) : new THREE.MeshLambertMaterial({ map: t }), 'terrazzo'));
    floor.name = 'golf:terrazzo';
    floor.matrixAutoUpdate = false;
    group.add(floor);
  }
  const turf = layTurf(kit, quality);
  yield;
  const course = new Obstacles(kit, quality, yield* lavaTexture(high ? 1024 : 512));
  yield;
  group.add(course.group);

  // the lagoon's rim, and the rocks round it
  lagoon.forEach((p, i) => {
    const q = lagoon[(i + 1) % lagoon.length]!;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    const at = (o: readonly [number, number], d: number, y: number): V3 => [o[0] - nx * d, y, o[1] - nz * d];
    // (the shore runs clockwise seen from above: the land is on the left of it)
    skin.quad(sandstone, at(p, 0, WATER - 0.06), at(q, 0, WATER - 0.06), at(q, 0, 0.07), at(p, 0, 0.07));
    skin.quad(sandstone, at(q, 0, 0.07), at(q, -0.24, 0.07), at(p, -0.24, 0.07), at(p, 0, 0.07));
    skin.quad(sandstone, at(q, -0.24, 0), at(p, -0.24, 0), at(p, -0.24, 0.07), at(q, -0.24, 0.07));
    // (walkers stay out of it, but for the boardwalk's two ends: cut off square beside them)
    const cuts = [0, ...[WALK.z0, WALK.z1].map((z) => (z - p[1]) / (q[1] - p[1])).filter((t) => t > 0 && t < 1).sort((a, b) => a - b), 1];
    for (let k = 0; k < cuts.length - 1; k++) {
      const t = (cuts[k]! + cuts[k + 1]!) / 2;
      const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      if (z > WALK.z0 && z < WALK.z1) continue;
      col.box(x + nx * 0.1, z + nz * 0.1, len * (cuts[k + 1]! - cuts[k]!) + (cuts.length > 2 ? 0 : 0.1), 0.4, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), 0.5, { cam: false });
    }
  });
  for (let i = 0; i < 46; i++) {
    const [x, z] = lagoon[Math.floor((i / 46) * lagoon.length)]!;
    if (z > WALK.z0 - 0.5 && z < WALK.z1 + 0.5) continue;
    const r = 0.13 + rnd() ** 2 * 0.34;
    const k = (i % 3 ? 0.06 : -0.14) + rnd() * 0.08;
    const [dx, dz] = [PEAK.x + 3 - x, -1.5 - z];
    const d = Math.hypot(dx, dz);
    rock(skin, x + (dx / d) * k, -0.05, z + (dz / d) * k, r, i + 3, high);
    if (i % 4 === 1) tuft(skin, x - (dx / d) * 0.12, 0.05, z - (dz / d) * 0.12, 0.42 + rnd() * 0.3, i, high, '#5fa588');
  }
  // the volcano standing in it, two falls down its front; the lava is the ninth hole's own
  const lava = (course.group.getObjectByName('golf:volcano') as THREE.Mesh).material as THREE.MeshLambertMaterial;
  group.add(peak(quality, lava));
  const falls = [0.62, -0.5].map((a, k) => {
    const pts: V3[] = [];
    let high0 = 9;
    for (let r = 1.25 + k * 0.35; r < 4.4; r += 0.16) {
      const [x, z] = [PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r];
      // (it only ever falls: over a ledge, clear of the rock)
      high0 = Math.min(high0, Math.max(peakAt(x, z), peakAt(x, z + 0.25), peakAt(x, z - 0.25)) + 0.05);
      if (high0 < WATER) break;
      pts.push([x, high0, z]);
    }
    const last = pts.at(-1)!;
    pts.push([last[0] + Math.cos(a) * 0.1, WATER - 0.02, last[2] + Math.sin(a) * 0.1]);
    return { at: pts, w: 0.72 - k * 0.1 };
  });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const q = 3.75 + rnd() * 0.5;
    const [x, z] = [PEAK.x + Math.cos(a) * q, PEAK.z + Math.sin(a) * q * 0.98];
    rock(skin, x, WATER - 0.12, z, 0.26 + rnd() * 0.34, i + 90, high, { of: 'stone', tint: '#8c6a68', rough: 0.55 });
    if (i % 2) agave(skin, x + 0.1, 0.12, z + 0.05, 0.3 + rnd() * 0.16, i, high);
  }
  for (const [dx, dz, k] of [[2, 1.7, 3], [1.6, -2.6, 3], [3, -0.3, 2.4]] as const) kit.lamp({ x: PEAK.x + dx, y: 4.2, z: PEAK.z + dz, color: '#ff9a68', k, reach: 4.5, in: 'hall' });

  // the river's banks, and the fall down the wall behind it
  {
    const f = new Frame(5, kit);
    for (const [a, b] of [[12, 13.18], [13.82, 14.2]] as const) {
      for (const [x, s] of [[-212.4, 1], [-209.9, -1]] as const) {
        const v: V3[] = [[x, WATER - 0.05, b], [x, WATER - 0.05, a], [x, TURF, a], [x, TURF, b]];
        skin.quad(sandstone, ...((s > 0 ? v : [v[1]!, v[0]!, v[3]!, v[2]!]) as [V3, V3, V3, V3]));
      }
    }
    void f;
    POND.forEach((p, i) => {
      const q = POND[(i + 1) % POND.length]!;
      const v: V3[] = [[q[0], WATER - 0.05, q[1]], [p[0], WATER - 0.05, p[1]], [p[0], 0.001, p[1]], [q[0], 0.001, q[1]]];
      skin.quad(sandstone, ...([v[1]!, v[0]!, v[3]!, v[2]!] as [V3, V3, V3, V3]));
    });
    skin.box(sandstone, -212.55, -209.75, 0, 0.09, 11.6, 11.8);
    // (walkers go over the bridge, or round)
    const b = f.hole.pads![0]!;
    f.solid(-1.35, b.x0 - 0.06, 3, 5.5, 0.5, { cam: false });
    f.solid(b.x1 + 0.06, 2.5, 3, 5.5, 0.5, { cam: false });
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const x = -213.3 + t * 4.2;
      const tall = 1 - Math.abs(t - 0.5) * 1.5;
      // (set back and smaller where the water comes down, so nothing pokes through it)
      const mid = Math.abs(t - 0.5) < 0.17;
      for (let j = 0; j < 1 + Math.round(tall * 4); j++) rock(skin, x + (rnd() - 0.5) * (mid ? 0.08 : 0.2), j * 0.4 - 0.1, mid ? 15.5 : 15.42 - rnd() * 0.16 + j * 0.05, mid ? 0.32 : 0.34 + rnd() * 0.18, i * 7 + j, high);
    }
    // the ledge it comes over, and what holds it in
    for (const [x, y, z, r] of [[-211.15, 1.5, 15.62, 0.42], [-210.72, 1.56, 15.4, 0.3], [-211.62, 1.58, 15.38, 0.32], [-210.38, 1.1, 15.18, 0.33], [-211.93, 1.08, 15.16, 0.35], [-210.42, 0.45, 15.05, 0.36], [-211.95, 0.42, 15.02, 0.38], [-210.5, -0.12, 14.86, 0.27], [-211.75, -0.14, 14.84, 0.3]] as const) rock(skin, x, y, z, r, Math.round(x * 31 + y * 17), high);
    for (const [x, z, r] of [[-213.25, 14.4, 0.24], [-212.75, 14.75, 0.17], [-209.3, 14.38, 0.26], [-209.75, 14.8, 0.15], [-212.5, 11.66, 0.13], [-209.8, 11.66, 0.15]] as const) rock(skin, x, -0.05, z, r, Math.round(r * 90), high);
    kit.lamp({ x: -211.15, y: 3.3, z: 13.9, color: '#bfeee6', k: 2.4, reach: 3.6, in: 'hall' });
  }
  const water = new Water(
    quality,
    [lagoon, POND],
    [[-194.2, 2.6], [-194, -3.4], [-197.2, 4], [-198.4, -7.9], [-203.8, -8], [-196.4, 0.4], [-211.1, 14.7], [-211.1, 12.6]],
    [...falls, { at: [[-211.15, 1.5, 15.5], [-211.15, 1.485, 15.12], [-211.15, 1.36, 15.0], [-211.15, 0.8, 14.94], [-211.15, WATER, 14.9]], w: 1.12 }],
  );
  group.add(water.group);
  trash.push(...water.own);

  yield;
  // --- the boardwalk ------------------------------------------------------------------------------------------------
  {
    const W = WALK;
    const n = Math.round((W.x1 - W.x0) / 0.15);
    for (let i = 0; i < n; i++) {
      const x = W.x0 + (i * (W.x1 - W.x0)) / n;
      skin.box(timber, x + 0.004, x + (W.x1 - W.x0) / n - 0.004, W.y - 0.035, W.y, W.z0, W.z1, 'y');
    }
    for (const z of [W.z0 + 0.05, W.z1 - 0.05]) skin.box(teal, W.x0, W.x1, W.y - 0.2, W.y - 0.036, z - 0.04, z + 0.04);
    for (const [z, s] of [[W.z0, -1], [W.z1, 1]] as const) {
      const at = Array.from({ length: 7 }, (_, i) => W.x0 + 0.5 + (i * (W.x1 - W.x0 - 1)) / 6);
      at.forEach((x, i) => {
        skin.box(teal, x - 0.045, x + 0.045, -0.2, 0.86, z - s * 0.02 - 0.045, z - s * 0.02 + 0.045);
        skin.box(coral, x - 0.058, x + 0.058, 0.86, 0.9, z - s * 0.02 - 0.058, z - s * 0.02 + 0.058);
        if (i % 2 === 0) {
          kit.light(hdr('#ffc98a', 2), x, 0.96, z - s * 0.02, 0.06, 0.1, 0.06);
          skin.box(teal, x - 0.045, x + 0.045, 1.012, 1.03, z - s * 0.02 - 0.045, z - s * 0.02 + 0.045);
          kit.lamp({ x, y: 1.05, z: z - s * 0.1, color: '#ffbe80', k: 0.9, reach: 2.6, in: 'hall' });
        }
        const q = at[i + 1];
        if (q === undefined) return;
        // two ropes to the next
        for (const y of [0.78, 0.44]) {
          const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y, z - s * 0.02), new THREE.Vector3((x + q) / 2, y - 0.16, z - s * 0.02), new THREE.Vector3(q, y, z - s * 0.02));
          const g = new THREE.TubeGeometry(c, high ? 12 : 6, 0.014, high ? 7 : 5);
          skin.add(g, { of: 'plain', tint: '#e6d3b0', rough: 0.9 });
          g.dispose();
        }
      });
      kit.solid(W.x0 + 0.4, W.x1 - 0.4, z - 0.07, z + 0.07, 0.95, { cam: false });
    }
  }

  yield;
  // --- the beds ---------------------------------------------------------------------------------------------------------
  const moss = new THREE.Color(0.36, 0.5, 0.52);
  const edge = (x0: number, x1: number, z0: number, z1: number) => skin.box(sandstone, x0, x1, 0, 0.075, z0, z1);
  const inHole = (x: number, z: number, r: number) =>
    HOLES.some((h, i) => {
      const p = worldToHole(i, x, z);
      const e = h.edge;
      let c = false;
      let d = 9;
      for (let a = 0, b = e.length - 1; a < e.length; b = a++) {
        const [xa, ya] = e[a]!;
        const [xb, yb] = e[b]!;
        if (ya > p.y !== yb > p.y && p.x < ((xb - xa) * (p.y - ya)) / (yb - ya) + xa) c = !c;
        const t = Math.max(0, Math.min(1, ((p.x - xa) * (xb - xa) + (p.y - ya) * (yb - ya)) / ((xb - xa) ** 2 + (yb - ya) ** 2)));
        d = Math.min(d, Math.hypot(p.x - xa - t * (xb - xa), p.y - ya - t * (yb - ya)));
      }
      return c || d < r + 0.16;
    });
  const wet = (x: number, z: number) => x > -213.9 && x < -208.6 && z > 13;
  const keep = (...no: (readonly [number, number, number])[]) => (x: number, z: number, r: number) => !inHole(x, z, r) && !wet(x, z) && !no.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r);
  const bed = (x0: number, x1: number, z0: number, z1: number) => turf.bed([[x0, z0], [x0, z1], [x1, z1], [x1, z0]], 0.014, moss);
  const wheel: readonly [number, number, number] = [-202.2, -15.1, 1.1];
  // along the north wall, the west, the south; the corner by the first hole
  bed(R.x0, R.x1, R.z0, -14.24);
  bed(R.x0, -218.32, -14.24, 14.34);
  turf.bed([[R.x0, 14.34], [R.x0, R.z1], [-213.3, R.z1], [-213.2, 14.6], [-212.4, 14.35]], 0.014, moss);
  turf.bed([[-209.9, 14.35], [-209.2, 14.6], [-209.1, R.z1], [-190.4, R.z1], [-190.4, 14.35]], 0.014, moss);
  bed(-185.36, R.x1, -14.24, -2.95);
  edge(-185.44, -185.36, -14.1, -2.87);
  edge(-185.36, R.x1, -2.95, -2.87);
  plant(kit, -217.3, -203.9, R.z0 + 0.05, -14.3, 11, high, { keep: keep([-218.15, -14.35, 1.2], wheel, [-213.2, -14.8, 0.3], [-209.2, -14.8, 0.3], [-205.2, -15, 0.4]) });
  plant(kit, -200.5, -185.5, R.z0 + 0.05, -14.3, 12, high, { keep: keep(wheel, [-197.9, -14.9, 0.3], [-191.4, -15, 0.4], [-189.2, -15.05, 0.35], [-184.8, -15, 0.9]) });
  plant(kit, R.x0 + 0.05, -218.4, -13, 14.3, 13, high, { keep: keep([-218.15, -14.35, 1.8], [-218.85, -5, 0.5], [-218.85, 8.8, 0.5], [-218.9, -1.2, 0.35]) });
  plant(kit, R.x0 + 0.4, -213.9, 14.45, R.z1 - 0.05, 14, high, { keep: keep([-217, 15, 0.5]) });
  plant(kit, -208.6, -190.6, 14.45, R.z1 - 0.05, 15, high, { keep: keep([-206, 14.95, 0.45], [-202.4, 15.1, 0.35], [-198.6, 15, 0.45], [-192.2, 15, 0.45]) });
  plant(kit, -185.3, R.x1 - 0.05, -13.8, -3.05, 16, high, { keep: keep([-184, -12.2, 0.5], [-184.1, -8.2, 0.5], [-184, -4.2, 0.5], [-185.26, -6.6, 0.45]) });
  // beside the ninth, and between the eighth and the lagoon
  const mid = (x0: number, x1: number, z0: number, z1: number, seed: number, ...no: (readonly [number, number, number])[]) => {
    bed(x0, x1, z0, z1);
    edge(x0 - 0.08, x1 + 0.08, z0 - 0.08, z0);
    edge(x0 - 0.08, x1 + 0.08, z1, z1 + 0.08);
    edge(x0 - 0.08, x0, z0, z1);
    edge(x1, x1 + 0.08, z0, z1);
    plant(kit, x0, x1, z0, z1, seed, high, { keep: keep(...no) });
    kit.solid(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, 0.4, { cam: false });
  };
  mid(-206.4, -203.9, 6.3, 9.2, 21, [-205.1, 7.8, 0.5], [-204.15, 8.95, 0.12]);
  mid(-213.5, -211, 5.6, 8.9, 22, [-212.3, 7.3, 0.5], [-213.25, 8.6, 0.12]);
  mid(-206.5, -206.05, -1.4, 4.2, 23, [-206.28, 4.02, 0.1]);
  mid(-213.4, -207.2, -3.1, -1.62, 24, [-210.6, -2.3, 0.45]);
  kit.solid(R.x0, -185.4, R.z0, -14.9, 0.5, { cam: false });
  kit.solid(R.x0, -218.75, R.z0, R.z1, 0.5, { cam: false });
  kit.solid(R.x0, -190.4, 14.7, R.z1, 0.5, { cam: false });
  kit.solid(-185.4, R.x1, R.z0, -2.9, 0.5, { cam: false });
  // palms where there is room for them, standing in the beds
  for (const [x, z, s] of [
    [-213.2, -14.9, 3.1], [-197.9, -14.95, 3.2], [-184.8, -15, 3], [-218.85, -5, 3], [-218.85, 8.8, 3.3], [-206, 15, 3], [-192.2, 15, 2.8], [-184, -12.2, 3.3], [-184, -4.2, 3.2], [-205.1, 7.8, 2.9], [-212.3, 7.3, 2.8], [-210.6, -2.3, 2.7],
  ] as const) {
    kit.prop('palm', x, z, s, x * 1.7 + z);
    kit.post(x, z, 0.14, 2);
    tuft(skin, x + 0.12, 0, z + 0.05, 0.4, Math.round(x + z), high);
  }
  // a saguaro where a palm would hang in a player's view
  for (const [x, z, h] of [[-205.2, -15, 1.9], [-191.4, -15, 2.1], [-217.2, 15, 2.2], [-218.9, -1.2, 1.7], [-189.2, -15.05, 1.6], [-202.4, 15.1, 1.8]] as const) {
    cactus(skin, x, z, h, x + z, high);
    kit.post(x, z, 0.2, h);
  }

  yield;
  // --- the clubhouse ----------------------------------------------------------------------------------------------------------
  const words: NeonWord[] = [...course.words];
  const clerk = clubhouse(kit, high, quality, group, trash, words);

  yield;
  // --- the plaza: a chip inlaid in the floor, arrows from it to the first tee, and the arch over that ------------------------
  {
    const [cx, cz] = [-187.3, 0.1];
    const inlay = (look: Look, r0: number, r1: number, a0: number, a1: number, n: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
        const at = (r: number, t: number): V3 => [cx + Math.cos(t) * r, y, cz - Math.sin(t) * r];
        skin.quad(look, at(r0, a), at(r1, a), at(r1, b), at(r0, b));
      }
    };
    const all = Math.PI * 2;
    const q = high ? 64 : 32;
    inlay(coral, 1.28, 1.7, 0, all, q, 0.003);
    for (let i = 0; i < 8; i++) inlay(cream, 1.3, 1.68, (i / 8) * all - 0.15, (i / 8) * all + 0.15, 5, 0.0055);
    inlay(cream, 1.2, 1.28, 0, all, q, 0.003);
    inlay(teal, 0, 1.2, 0, all, q, 0.003);
    inlay(cream, 0.98, 1.02, 0, all, q, 0.0055);
    // a ball on a tee in the middle of it
    inlay(white, 0, 0.44, 0, all, q / 2, 0.0055);
    for (let r = 1; r < 4; r++) for (let i = 0; i < r * 6; i++) {
      const a = (i / (r * 6)) * all;
      const [x, z] = [cx + Math.cos(a) * r * 0.105, cz + Math.sin(a) * r * 0.105];
      skin.quad({ of: 'plain', tint: '#c9d3cf', rough: 0.4 }, [x - 0.022, 0.008, z + 0.022], [x + 0.022, 0.008, z + 0.022], [x + 0.022, 0.008, z - 0.022], [x - 0.022, 0.008, z - 0.022]);
    }
    /** Chevrons from a to b, `s` wide to each side. */
    const arrows = (look: Look, a: readonly [number, number], b: readonly [number, number], n: number, s: number) => {
      const dir = Math.atan2(b[0] - a[0], b[1] - a[1]);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const at = (p: number, q: number): V3 => [x + (Math.sin(dir) * q + Math.cos(dir) * p) * s, 0.0035, z + (Math.cos(dir) * q - Math.sin(dir) * p) * s];
        skin.quad(look, at(1, -0.5), at(0, 0.5), at(0, 1.12), at(1, 0.12));
        skin.quad(look, at(0, 0.5), at(-1, -0.5), at(-1, 0.12), at(0, 1.12));
      }
    };
    arrows(coral, [cx - 0.1, cz - 2.05], [cx + 0.65, cz - 4.6], 4, 0.24);
    // and from each hole to the next, in the colour of its number
    ([[[-190.4, -11], [-192.7, -11.1], 4], [[-203.9, -10.9], [-205.7, -11.25], 3], [[-215.6, -11.6], [-216.5, -10.5], 2], [[-216.9, -0.35], [-216.9, 0.75], 2], [[-217, 10.7], [-217, 13], 4], [[-205.75, 13.1], [-204.5, 13.1], 2], [[-193.1, 12.3], [-191.7, 10.3], 4], [[-203.8, 10], [-208.5, 9.95], 7]] as const).forEach(([a, b, n], i) => arrows({ of: 'plain', tint: ACCENT[i + 1]!, rough: 0.5 }, a, b, n, 0.15));
    // the arch: two striped posts, a board between, bulbs over it
    const az = HOLES[0]!.z + 0.98;
    const ax = HOLES[0]!.x;
    for (const s of [-1, 1]) {
      const x = ax + s * 1.28;
      for (let k = 0; k < 10; k++) skin.add(new THREE.CylinderGeometry(0.075, 0.075, 0.24, 16), k % 2 ? coral : cream, new THREE.Matrix4().makeTranslation(x, 0.12 + k * 0.24, az));
      skin.add(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 18), teal, new THREE.Matrix4().makeTranslation(x, 0.05, az));
      skin.add(new THREE.SphereGeometry(0.13, 20, 14), white, new THREE.Matrix4().makeTranslation(x, 2.5, az));
      kit.post(x, az, 0.14, 2.5);
      kit.shadeRound(x, az, 0.15, 0.8);
    }
    const n = high ? 24 : 12;
    const bow = (t: number) => 2.06 + Math.sin(t * Math.PI) * 0.34;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n];
      const X = (t: number) => ax - 1.28 + t * 2.56;
      const [ya, yb] = [bow(a), bow(b)];
      for (const [z, f] of [[az + 0.05, 1], [az - 0.05, -1]] as const) {
        const v: V3[] = [[X(a), ya, z], [X(b), yb, z], [X(b), yb + 0.46, z], [X(a), ya + 0.46, z]];
        skin.quad(teal, ...((f > 0 ? v : [v[1]!, v[0]!, v[3]!, v[2]!]) as [V3, V3, V3, V3]));
      }
      skin.quad(coral, [X(a), ya + 0.46, az + 0.05], [X(b), yb + 0.46, az + 0.05], [X(b), yb + 0.46, az - 0.05], [X(a), ya + 0.46, az - 0.05]);
      skin.quad(coral, [X(a), ya, az - 0.05], [X(b), yb, az - 0.05], [X(b), yb, az + 0.05], [X(a), ya, az + 0.05]);
    }
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      kit.glow.add(new THREE.SphereGeometry(0.024, 8, 6), hdr(i % 2 ? '#ffe0ac' : '#ff9d86', 2.4), { x: ax - 1.22 + t * 2.44, y: bow(t) + 0.49, z: az + 0.02 });
    }
    words.push({ text: 'Start here', color: '#ffd27a', x: ax, y: 2.56, z: az + 0.062, h: 0.24, ry: 0 });
    kit.lamp({ x: ax, y: 2.4, z: az + 0.7, color: '#ffd9a8', k: 2.4, reach: 3.5, in: 'hall' });
    // pots with palms by the elevators, and a bench each side
    for (const s of [-1, 1]) {
      const z = s * 3.15 + (s > 0 ? 0 : 0.35);
      const x = R.x1 - 0.62;
      if (s > 0) {
        kit.pieces.put('pot', { x, z, s: [1.1, 0.8, 1.1], tint: '#e7d7c0' });
        skin.box({ of: 'plain', tint: '#1c140d', rough: 1 }, x - 0.33, x + 0.33, 0.66, 0.7, z - 0.33, z + 0.33);
        kit.prop('palm', x, z, 2.7, s, 0.68);
        kit.post(x, z, 0.52, 1.4);
        kit.shadeRound(x, z, 0.5, 0.7);
      }
    }
  }
  const records = new RecordWall('golf', 'FEWEST STROKES', '#ffb07c', { x: R.x1 - 0.07, y: 1.92, z: 5.3, ry: -Math.PI / 2, w: 2.5 });
  group.add(records.mesh);
  skin.box(teal, R.x1 - 0.06, R.x1, 1.08, 2.76, 3.98, 6.62);
  kit.lamp({ x: R.x1 - 0.9, y: 3.1, z: 5.3, color: '#ffdcb4', k: 2.2, reach: 3.2, in: 'hall' });

  yield;
  // --- where to sit: benches along the paths, the lounge in the grove behind the boardwalk ----------------------------------------
  let seat = 0;
  const bench = (x: number, z: number, yaw: number) => {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    const put = (l: Look, a: number, b: number, c: number, sx: number, sy: number, sz: number, rx = 0) => {
      const g = new THREE.BoxGeometry(sx, sy, sz).rotateX(rx).translate(a, b, c);
      skin.add(g, l, m);
      g.dispose();
    };
    for (const s of [-0.66, 0.66]) {
      put(teal, s, 0.2, 0.02, 0.07, 0.4, 0.4);
      put(teal, s, 0.62, -0.21, 0.07, 0.5, 0.05, -0.16);
    }
    for (let k = 0; k < 4; k++) put(timber, 0, 0.425, -0.15 + k * 0.115, 1.62, 0.035, 0.1);
    for (let k = 0; k < 3; k++) put(timber, 0, 0.58 + k * 0.13, -0.205 - k * 0.021, 1.62, 0.1, 0.03, -0.16);
    col.box(x, z, 1.66, 0.52, yaw, 0.85, { cam: false });
    kit.shadeTurned(x, z, 1.6, 0.44, yaw, 0.45, true);
    for (const s of [-0.42, 0.42]) kit.seat({ id: `golf.bench.${++seat}`, x: x + Math.cos(yaw) * s, z: z - Math.sin(yaw) * s, yaw, top: 0.443, kind: 'bench' });
  };
  bench(-190.05, -3.6, Math.PI / 2);
  bench(-190.05, 3.5, Math.PI / 2);
  bench(-196.4, -9.95, Math.PI);
  bench(-214.75, -7.1, -Math.PI / 2 + Math.PI);
  bench(-214.2, 3.4, -Math.PI / 2);
  bench(-198.6, 10.05, 0);
  {
    const sofa = FURNITURE.sofa;
    const [gx, gz] = [-210, -6.25];
    for (const s of [-1, 1] as const) {
      const z = gz + s * 1.35;
      const yaw = s < 0 ? 0 : Math.PI;
      kit.pieces.put('terrace-sofa', { x: gx, z, ry: yaw });
      kit.solid(gx - sofa.w / 2, gx + sofa.w / 2, z - sofa.d / 2, z + sofa.d / 2, sofa.h, { cam: false });
      kit.shade(gx - sofa.w / 2, gx + sofa.w / 2, z - sofa.d / 2, z + sofa.d / 2, sofa.h, true);
      sofa.seats!.forEach((p, k) => kit.seat({ id: `golf.sofa.${s < 0 ? 'a' : 'b'}.${k + 1}`, x: gx + (s < 0 ? p.x : -p.x), z: z + (s < 0 ? p.z : -p.z), yaw, top: sofa.top!, kind: 'sofa' }));
    }
    kit.pieces.put('fire-table', { x: gx, z: gz });
    kit.solid(gx - 0.97, gx + 0.97, gz - 0.38, gz + 0.38, 0.62);
    kit.shade(gx - 0.95, gx + 0.95, gz - 0.36, gz + 0.36, 0.4);
    // candles in glass along the burner
    for (let k = -2; k <= 2; k++) {
      skin.add(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 12), { of: 'plain', tint: ['#ff8a70', '#ffd79a', '#5fd0c0'][(k + 2) % 3]!, rough: 0.3, lit: [1.5, 1, 0.6] }, new THREE.Matrix4().makeTranslation(gx + k * 0.24, 0.47, gz));
      kit.glow.add(new THREE.SphereGeometry(0.014, 8, 6).scale(1, 1.8, 1), hdr('#ffc070', 3), { x: gx + k * 0.24, y: 0.535, z: gz });
    }
    kit.lamp({ x: gx, y: 0.9, z: gz, color: '#ffa860', k: 1.6, reach: 3.5, in: 'hall' });
    skin.box({ of: 'plain', tint: '#0f5f5e', rough: 0.95 }, gx - 2.1, gx + 2.1, 0, 0.0022, gz - 2.15, gz + 2.15, 'y');
    skin.box({ of: 'plain', tint: '#efdcc0', rough: 0.95 }, gx - 1.95, gx + 1.95, 0, 0.0046, gz - 2, gz + 2, 'y');
    for (let k = -5; k <= 5; k++) skin.box({ of: 'plain', tint: k % 2 ? '#e2604e' : '#3a9a8e', rough: 0.95 }, gx - 1.94, gx + 1.94, 0, 0.007, gz + k * 0.36 - 0.03, gz + k * 0.36 + 0.03, 'y');
  }
  // things a player would know, out of scale: a ball on its tee in the corner, dice, chips
  {
    const [x, z] = [-184.85, -14.55];
    void x;
    void z;
    const f = new Frame(3, kit);
    die(f, 1.72, 9.15, 0.42, 0.5, white, { of: 'plain', tint: '#12323a', rough: 0.3 }, high, 1, -TURF);
    die(f, 1.78, 9.1, 0.3, 1.1, coral, white, high, 2, 0.42 - TURF);
    chips(skin, -213.9, 0, 9.2, 0.26, 7, ['#e2604e', '#f2c267', '#0f6a66'], high, 1);
    chips(skin, -213.45, 0, 9.55, 0.26, 4, ['#0f6a66', '#e2604e'], high, 2);
    kit.solid(-214.2, -213.15, 8.9, 9.85, 0.5);
    const big: V3 = [-188.9, 0, -9.3];
    skin.add(new THREE.CylinderGeometry(0.62, 0.68, 0.3, high ? 36 : 20), sandstone, new THREE.Matrix4().makeTranslation(big[0], 0.15, big[2]));
    skin.add(new THREE.CylinderGeometry(0.26, 0.05, 0.55, 20), coral, new THREE.Matrix4().makeTranslation(big[0], 0.575, big[2]));
    skin.add(dimpled(0.46, high), white, new THREE.Matrix4().makeTranslation(big[0], 1.26, big[2]));
    for (let i = 0; i < 7; i++) bloom(skin, big[0] + Math.cos(i * 0.9) * 0.47, 0.29, big[2] + Math.sin(i * 0.9) * 0.47, 0.13, i, high, i % 2 ? '#ff7d68' : '#ffb35c');
    kit.post(big[0], big[2], 0.72, 1.7);
    kit.shadeRound(big[0], big[2], 0.66, 0.6);
  }

  yield;
  // --- light: strings of bulbs over the paths, lanterns over the plaza and the water --------------------------------------------------
  // (against a curb or in a bed, never in the way: a path is 1.3 m clear all along)
  const poles = {
    a: [-190.9, -9.75], b: [-198.9, -9.75], c: [-206.9, -9.75], d: [-192.9, -14.75], e: [-205.1, -14.5], f: [-214.9, -12.03], g: [-218.75, -10.4], h: [-218.75, 0.45], i: [-215.48, -1.2], j: [-213.25, 8.6], k: [-218.75, 11.2], l: [-205, 14.55], m: [-204.15, 8.95], n: [-196.9, 9.78], o: [-193.3, 14.6], p: [-191.9, 6.1], q: [-200, 7.24], r: [-206.28, 4.02],
  } as const;
  const H = 3.35;
  for (const p of Object.values(poles)) pole(kit, p[0], p[1], H);
  const tie = (a: readonly [number, number], b: readonly [number, number], sag = 0.5) => bulbs(kit, [a[0], H - 0.03, a[1]], [b[0], H - 0.03, b[1]], sag, high);
  const P = poles;
  for (const [a, b] of [[P.a, P.b], [P.b, P.c], [P.c, P.f], [P.d, P.a], [P.d, P.b], [P.b, P.e], [P.e, P.c], [P.e, P.f], [P.f, P.g], [P.f, P.i], [P.g, P.h], [P.h, P.i], [P.i, P.j], [P.h, P.k], [P.j, P.k], [P.j, P.m], [P.m, P.l], [P.m, P.n], [P.l, P.n], [P.n, P.o], [P.n, P.p], [P.p, P.q], [P.q, P.r], [P.r, P.i], [P.q, P.m], [P.r, P.c]] as const) tie(a, b);
  for (const [a, b] of [[P.a, [R.x1 - 0.05, -5.2]], [P.p, [R.x1 - 0.05, 3.1]], [P.a, P.p]] as const) tie(a, b, 0.7);
  const round: [number, number, number, number, string][] = [
    [-187.4, 3.35, 0.1, 0.34, '#ff8f74'], [-186, 3.75, 1.7, 0.24, '#ffd08a'], [-186.2, 3.85, -1.8, 0.27, '#6fd6c6'], [-188.9, 3.95, 1.5, 0.22, '#ffb0a0'], [-189.1, 3.7, -1.5, 0.25, '#ffd08a'],
    [-193.8, 3.5, 0.9, 0.3, '#ffd08a'], [-195.4, 3.95, 2.9, 0.24, '#ff8f74'], [-194.9, 3.85, -3.2, 0.26, '#ff8f74'], [-197.6, 4, -4.6, 0.2, '#6fd6c6'],
    [-209.2, 3.2, -5.2, 0.28, '#ff8f74'], [-210.9, 3.45, -7, 0.24, '#ffd08a'], [-208.2, 3.7, -7.6, 0.2, '#6fd6c6'], [-212.3, 3.6, -4.7, 0.22, '#ffb0a0'],
  ];
  for (const [x, y, z, r, tint] of round) lantern(kit, x, y, z, r, tint, TOP, high);

  words.push({ text: 'Lucky Links', color: '#ff8a72', x: R.x1 - 0.34, y: 4.02, z: 0, h: 0.5, ry: -Math.PI / 2 });
  const signs = neon(words);
  group.add(signs);

  return finishFloor({
    id: 'golf',
    kit,
    group,
    bank,
    quality,
    site: { x0: R.x0 - 0.5, x1: R.x1 + 2.5, z0: R.z0 - 0.5, z1: R.z1 + 0.5 },
    regions: [{ id: 'hall', x0: R.x0 - 0.5, x1: R.x1, z0: R.z0 - 0.5, z1: R.z1 + 0.5, even: { color: '#ffcfae', k: 0.55, y: 4.6 } }],
    sky: { inside: sky('#a9b9dc', '#6a5046', 0.85, '#ffd2b0', 0.4), outside: sky('#a9b9dc', '#6a5046', 0.85, '#ffd2b0', 0.4) },
    plan: {
      title: 'Lucky Links',
      view: { x0: -221, x1: -179.5, z0: -18, z1: 18 },
      size: 1.25,
      mark: 1,
      parts: [
        ...HOLES.map((h, i) => {
          const p = h.edge.map(([x, y]) => holeToWorld(i, x, y));
          return { id: `hole${i + 1}`, name: `Hole ${i + 1}`, proper: true, about: `${h.name}, par ${h.par}`, area: { x0: Math.min(...p.map((q) => q.x)), x1: Math.max(...p.map((q) => q.x)), z0: Math.min(...p.map((q) => q.z)), z1: Math.max(...p.map((q) => q.z)) }, tint: i % 2 ? '#1f7a66' : '#1c6b4a' };
        }),
        { id: 'lagoon', name: 'Lagoon', about: 'The volcano, its falls, a boardwalk across', area: { x0: -206, x1: -191.5, z0: -9, z1: 5.4 }, tint: '#1f7f92' },
        { id: 'club', name: 'Clubhouse', about: 'Putters, a cold drink, a word of advice', area: { x0: CLUB.x0, x1: CLUB.x1, z0: CLUB.z0, z1: R.z1 }, tint: '#b0503f' },
        { id: 'lounge', name: 'Grove', about: 'Sofas under the lanterns', area: { x0: -213.4, x1: -207, z0: -9.3, z1: -3.3 }, tint: '#4a6a3f' },
        { id: 'plaza', name: 'Elevators', about: 'And the way to the first tee', area: { x0: -190.8, x1: R.x1, z0: -2.9, z1: 6.6 }, tint: '#8a7a62' },
      ],
    },
    ceilingAt: () => TOP,
    groundAt,
    games: (host) => [new Golf(host, group, col, groundAt, quality, course, records), new Staff(host, group, col, [clerk], 'golf-staff', 91)],
    tick(dt, calm) {
      water.update(dt, calm);
    },
    own: [...turf.build(group), ...course.own, ...trash],
  });
}

/** How high the floor is at a place: the greens and the boardwalk, else the paths. */
function groundAt(x: number, z: number): number {
  if (x > WALK.x0 && x < WALK.x1 && z > WALK.z0 && z < WALK.z1) return WALK.y;
  const i = holeUnder(x, z);
  if (i < 0) return 0;
  const p = worldToHole(i, x, z);
  // (the wings that lead into the loop are low enough to stand on)
  if (i === 2 && p.y > 2.9 && p.y < 4.1 && (p.x > 0.34 || p.x < 0.02) && p.y > 2.9 + Math.min(1, p.x > 0 ? (0.95 - p.x) / 0.61 : (p.x + 0.95) / 0.97)) return TURF + 0.11;
  return TURF + Math.max(0, turfAt(HOLES[i]!, p.x, p.y));
}

/** Which green a place in the world is on, or -1. */
export function holeUnder(x: number, z: number): number {
  for (let i = 0; i < HOLES.length; i++) {
    const p = worldToHole(i, x, z);
    const e = HOLES[i]!.edge;
    let c = false;
    for (let a = 0, b = e.length - 1; a < e.length; b = a++) {
      const [xa, ya] = e[a]!;
      const [xb, yb] = e[b]!;
      if (ya > p.y !== yb > p.y && p.x < ((xb - xa) * (p.y - ya)) / (yb - ya) + xa) c = !c;
    }
    if (c) return i;
  }
  return -1;
}

/** The shore as a smooth line, `n` points to a stretch. */
function shore(n: number): (readonly [number, number])[] {
  const c = new THREE.CatmullRomCurve3(SHORE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  return c.getSpacedPoints(SHORE.length * n).slice(0, -1).map((p) => [p.x, p.z] as const);
}

/** A golf ball big enough to sit on: its dimples pressed in. */
function dimpled(r: number, high: boolean): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, high ? 52 : 24, high ? 34 : 16);
  if (!high) return g;
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const n = 150;
  const at = Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.399963;
    const q = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(r);
    let near = -1;
    for (const d of at) near = Math.max(near, d.dot(v));
    const t = Math.acos(Math.min(1, near)) / 0.115;
    v.multiplyScalar(r * (t < 1 ? 1 - 0.03 * (1 - t * t) : 1));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** The clubhouse: a striped awning over a counter, putters and balls behind it, the kitchen's board. */
function clubhouse(kit: Kit, high: boolean, quality: Quality, group: THREE.Group, trash: { dispose(): void }[], words: NeonWord[]) {
  const C = CLUB;
  const skin = kit.skin!;
  const stucco: Look = { of: 'plain', tint: '#f5e2c6', rough: 0.85 };
  const Z1 = LINKS.z1;
  // the house: a back wall with what's for hire on it, closed behind
  skin.box(stucco, C.x0, C.x1, 0, C.top, C.z1, Z1, 'XZy');
  skin.box(stucco, C.x0, C.x0 + 0.22, 0, C.top, C.z0, C.z1, 'y');
  skin.box(teal, C.x0 - 0.06, C.x1, C.top, C.top + 0.14, C.z0 - 0.15, Z1);
  skin.box(coral, C.x0 - 0.09, C.x1, C.top + 0.14, C.top + 0.19, C.z0 - 0.18, Z1);
  skin.box(cream, C.x0 + 0.22, C.x1, C.top - 0.06, C.top - 0.01, C.z0, C.z1, 'Y');
  kit.solid(C.x0, C.x1, C.z1, Z1, C.top);
  kit.solid(C.x0, C.x0 + 0.22, C.z0, C.z1, C.top);
  // (boards to the height of a chair rail, over a dark skirting)
  skin.box(teal, C.x0 - 0.02, C.x0, 0, 0.9, C.z0, Z1, 'y');
  skin.box(coral, C.x0 - 0.045, C.x0, 0.9, 0.96, C.z0 - 0.02, Z1, 'X');
  for (let z = C.z0 + 0.15; z < 14.4; z += 0.3) skin.box(deep, C.x0 - 0.024, C.x0 - 0.02, 0.1, 0.9, z, z + 0.018, 'XyY');

  // the counter, its front in scallops of coral and cream
  const k = { x0: C.x0 + 0.22, x1: C.x1 - 1.1, z0: C.z0 + 0.1, z1: C.z0 + 0.72 };
  skin.box(teal, k.x0, k.x1, 0.1, 1.02, k.z0, k.z1, 'y');
  skin.box(dark, k.x0, k.x1, 0, 0.1, k.z0 + 0.07, k.z1);
  const n = Math.round((k.x1 - k.x0) / 0.3);
  for (let i = 0; i < n; i++) {
    const x = k.x0 + ((i + 0.5) * (k.x1 - k.x0)) / n;
    const w = (k.x1 - k.x0) / n;
    skin.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.78, high ? 14 : 8, 1, false, Math.PI / 2, Math.PI).scale(1, 1, 0.42), i % 2 ? coral : cream, new THREE.Matrix4().makeTranslation(x, 0.53, k.z0));
  }
  skin.box(white, k.x0, k.x1 + 0.05, 1.02, 1.07, k.z0 - 0.14, k.z1 + 0.03);
  kit.light(hdr('#ffb98a', 1.7), (k.x0 + k.x1) / 2, 1.005, k.z0 - 0.08, k.x1 - k.x0 - 0.1, 0.014, 0.02);
  kit.solid(k.x0, k.x1, k.z0 - 0.12, k.z1, 1.07);
  kit.shade(k.x0, k.x1, k.z0 - 0.1, k.z1, 1);
  // (the end of it is a low door, for the staff)
  skin.box(teal, k.x1 + 0.1, C.x1, 0.12, 0.98, k.z0 + 0.3, k.z0 + 0.34);
  kit.solid(k.x1, C.x1, k.z0 + 0.25, k.z0 + 0.4, 1);

  // the awning: stripes, sloping out over the customers, scalloped at its edge
  const stripes = Math.round((C.x1 - C.x0 + 0.2) / 0.37);
  for (let i = 0; i < stripes; i++) {
    const w = (C.x1 - C.x0 + 0.2) / stripes;
    const [a, b] = [C.x0 - 0.2 + i * w, C.x0 - 0.2 + (i + 1) * w];
    const l = i % 2 ? cream : coral;
    const [zt, zb, yt, yb] = [C.z0 - 0.12, C.z0 - 1.25, 3.0, 2.45];
    skin.quad(l, [a, yb, zb], [a, yt, zt], [b, yt, zt], [b, yb, zb]);
    skin.quad(l, [b, yb, zb], [b, yt, zt], [a, yt, zt], [a, yb, zb]);
    // the scallop hanging off it
    const m = high ? 8 : 4;
    for (let j = 0; j < m; j++) {
      const X = (t: number) => a + (b - a) * t;
      const Y = (t: number) => yb - 0.07 - Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) * 0.11;
      const [s, t] = [j / m, (j + 1) / m];
      skin.quad(l, [X(t), Y(t), zb], [X(s), Y(s), zb], [X(s), yb, zb], [X(t), yb, zb]);
      skin.quad(l, [X(s), Y(s), zb], [X(t), Y(t), zb], [X(t), yb, zb], [X(s), yb, zb]);
    }
  }
  for (const x of [C.x0 + 0.02, C.x1 - 0.06]) {
    skin.box(teal, x - 0.03, x + 0.03, 2.43, 2.47, C.z0 - 1.24, C.z0);
  }
  skin.box(teal, C.x0 - 0.2, C.x1, 2.43, 2.455, C.z0 - 1.235, C.z0 - 1.2);
  // lights under it and behind
  for (let i = 0; i < 4; i++) {
    const x = C.x0 + 0.9 + i * 1.85;
    kit.glow.add(new THREE.SphereGeometry(0.07, 14, 10), hdr('#ffe0b6', 2.2), { x, y: 2.36, z: C.z0 - 0.35 });
    skin.add(new THREE.CylinderGeometry(0.05, 0.16, 0.13, 18, 1, true), teal, new THREE.Matrix4().makeTranslation(x, 2.43, C.z0 - 0.35));
    skin.add(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 6), teal, new THREE.Matrix4().makeTranslation(x, 2.67, C.z0 - 0.35));
    kit.lamp({ x, y: 2.5, z: C.z0 - 0.4, color: '#ffd6a6', k: 2.6, reach: 3.6, in: 'hall' });
    kit.lamp({ x, y: 2.9, z: C.z0 + 1.5, color: '#ffe0bd', k: 2.4, reach: 2.8, in: 'hall' });
  }

  // the back wall: putters in a rack, balls in their pigeonholes, the board
  const bz = C.z1;
  skin.box(teal, C.x0 + 0.22, C.x1, 0, 0.92, bz - 0.5, bz, 'yX');
  skin.box(white, C.x0 + 0.22, C.x1, 0.92, 0.96, bz - 0.53, bz, 'X');
  kit.solid(C.x0 + 0.22, C.x1, bz - 0.5, bz, 1);
  const grips = ['#e2604e', '#0f6a66', '#f2c267', '#22343a', '#ff8fa8', '#35c9b4'];
  const rack = { x0: C.x0 + 0.5, x1: C.x0 + 2.55 };
  skin.box(timber, rack.x0 - 0.05, rack.x1 + 0.05, 1.05, 2.25, bz - 0.03, bz);
  for (const y of [1.28, 2.02]) skin.box(teal, rack.x0 - 0.05, rack.x1 + 0.05, y, y + 0.05, bz - 0.11, bz - 0.03);
  for (let i = 0; i < 15; i++) {
    const x = rack.x0 + 0.05 + (i * (rack.x1 - rack.x0 - 0.1)) / 14;
    const at = (y: number, z = bz - 0.085) => new THREE.Matrix4().makeTranslation(x, y, z);
    skin.add(new THREE.CylinderGeometry(0.006, 0.006, 0.62, 8), steel, at(1.5));
    skin.add(new THREE.CylinderGeometry(0.014, 0.01, 0.28, 10), { of: 'plain', tint: grips[i % 6]!, rough: 0.7 }, at(1.95));
    skin.add(new THREE.BoxGeometry(0.028, 0.026, 0.1), steel, at(1.18, bz - 0.1));
  }
  const bx = { x0: C.x0 + 2.85, n: 9, m: 4, s: 0.19 };
  skin.box(timber, bx.x0 - 0.03, bx.x0 + bx.n * bx.s + 0.03, 1.27, 1.33 + bx.m * bx.s, bz - 0.02, bz);
  for (let j = 0; j <= bx.m; j++) skin.box(timber, bx.x0 - 0.02, bx.x0 + bx.n * bx.s + 0.02, 1.29 + j * bx.s, 1.305 + j * bx.s, bz - 0.17, bz - 0.02);
  for (let i = 0; i <= bx.n; i++) skin.box(timber, bx.x0 + i * bx.s - 0.007, bx.x0 + i * bx.s + 0.007, 1.305, 1.29 + bx.m * bx.s, bz - 0.165, bz - 0.02);
  const balls = ['#ff6f5e', '#ffd25a', '#fff6e6', '#35c9b4', '#5f8cff', '#ff8fc0', '#9be15d', '#ff9a3c'];
  for (let j = 0; j < bx.m; j++)
    for (let i = 0; i < bx.n; i++) for (const d of [-0.042, 0.042]) {
      const g = new THREE.SphereGeometry(0.038, high ? 7 : 6, high ? 5 : 4);
      skin.add(g, { of: 'plain', tint: balls[(i + j * 3) % 8]!, rough: 0.25 }, new THREE.Matrix4().makeTranslation(bx.x0 + (i + 0.5) * bx.s + d, 1.305 + j * bx.s + 0.038, bz - 0.1));
      g.dispose();
    }
  // (each of these is a few draw calls for a thing a hand wide: a phone goes without)
  if (high) {
    for (let i = 0; i < 3; i++) kit.prop(['trophy', 'bouquet', 'trophy'][i] as 'trophy', C.x0 + 0.55 + i * 0.32, bz - 0.28, [0.34, 0.3, 0.28][i]!, Math.PI, 0.96);
    kit.prop('urn', C.x1 - 0.75, bz - 0.28, 0.44, Math.PI, 0.96);
    kit.prop('popcorn', C.x1 - 1.6, bz - 0.28, 0.7, Math.PI, 0.96);
  }
  {
    // what there is to eat, the course by the door, and the post on the plaza that points the way: one sheet
    const post: V3 = [-189.35, 0, -1.9];
    const sheet = boards([
      { at: [C.x1 - 1.25, 2.1, bz - 0.023], ry: Math.PI, w: 2.1, h: 0.771, from: [0, 0, 1024, 376] },
      { at: [C.x0 - 0.053, 1.98, C.z0 + 1.35], ry: -Math.PI / 2, w: 1.66, h: 1.931, from: [1024, 0, 880, 1024] },
      ...[1, -1].flatMap((s) => [
        { at: [post[0] + s * 0.021, 1.98, post[2]] as V3, ry: (s * Math.PI) / 2, w: 1.24, h: 0.31, from: (s > 0 ? [0, 392, 512, 128] : [512, 392, 512, 128]) as [number, number, number, number] },
        { at: [post[0] + s * 0.021, 1.6, post[2]] as V3, ry: (s * Math.PI) / 2, w: 1.24, h: 0.31, from: (s > 0 ? [0, 536, 512, 128] : [512, 536, 512, 128]) as [number, number, number, number] },
      ]),
    ]);
    group.add(sheet.mesh);
    trash.push(sheet.texture);
    skin.box(teal, C.x1 - 2.33, C.x1 - 0.17, 1.7, 2.5, bz - 0.02, bz);
    skin.box(teal, C.x0 - 0.05, C.x0, 0.98, 2.98, C.z0 + 0.48, C.z0 + 2.22);
    for (const y of [1.98, 1.6]) skin.box(teal, post[0] - 0.018, post[0] + 0.018, y - 0.17, y + 0.17, post[2] - 0.64, post[2] + 0.64);
    const pole = (y: number, h: number, r: number, l: Look) => skin.add(new THREE.CylinderGeometry(r, r, h, 14), l, new THREE.Matrix4().makeTranslation(post[0], y + h / 2, post[2]));
    for (let k = 0; k < 6; k++) pole(0.1 + k * 0.22, 0.22, 0.045, k % 2 ? cream : coral);
    pole(0, 0.1, 0.17, teal);
    pole(2.15, 0.06, 0.045, coral);
    skin.add(new THREE.SphereGeometry(0.08, 16, 12), white, new THREE.Matrix4().makeTranslation(post[0], 2.28, post[2]));
    kit.post(post[0], post[2], 0.18, 2.3);
    kit.shadeRound(post[0], post[2], 0.18, 0.8);
  }
  // on the counter: jars of balls, a stand of cards, napkins
  for (const [i, x] of [k.x0 + 0.45, k.x0 + 0.72].entries()) {
    for (let j = 0; j < 20; j++) {
      const a = j * 2.4;
      const g = new THREE.SphereGeometry(0.03, high ? 8 : 6, high ? 6 : 4);
      skin.add(g, { of: 'plain', tint: balls[(j + i * 3) % 8]!, rough: 0.25 }, new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.052, 1.102 + Math.floor(j / 4) * 0.05, k.z0 + 0.16 + Math.sin(a) * 0.052));
      g.dispose();
    }
    kit.batch.add(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 24, 1, true), kit.mat('glass'), { x, y: 1.22, z: k.z0 + 0.16 });
    skin.add(new THREE.CylinderGeometry(0.104, 0.104, 0.02, 24), coral, new THREE.Matrix4().makeTranslation(x, 1.38, k.z0 + 0.16));
  }
  if (high) kit.prop('napkins', k.x1 - 0.5, k.z0 + 0.12, 0.15, 0.3, 1.07);
  if (high) kit.prop('squeeze', k.x1 - 0.8, k.z0 + 0.1, 0.19, 0, 1.07);
  // stools along it
  for (let i = 0; i < 4; i++) {
    const x = k.x0 + 1.5 + i * 0.95;
    const z = k.z0 - 0.62;
    if (i === 1) continue;
    kit.prop('stool', x, z, BAR_STOOL.h, 0);
    kit.post(x, z, BAR_STOOL.r, BAR_STOOL.h);
    kit.shadeRound(x, z, BAR_STOOL.r - 0.01, BAR_STOOL.h);
    kit.seat({ id: `golf.stool.${i + 1}`, x, z, yaw: 0, top: BAR_STOOL.h, kind: 'stool' });
  }
  // the side toward the last holes: two round windows, a planter under them
  for (const z of [11.4, 13.5]) {
    const at = (d: number) => new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(C.x0 - d, 1.75, z);
    skin.add(new THREE.TorusGeometry(0.5, 0.06, 10, high ? 40 : 20), teal, at(0.01));
    skin.add(new THREE.CircleGeometry(0.5, high ? 40 : 20), { of: 'plain', tint: '#ffd89c', rough: 0.3, lit: [1.5, 1.02, 0.56] }, at(0.006));
    skin.add(new THREE.BoxGeometry(0.03, 1, 0.03), teal, at(0.014));
    skin.add(new THREE.BoxGeometry(1, 0.03, 0.03), teal, at(0.014));
  }
  skin.box(sandstone, C.x0 - 0.42, C.x0 - 0.031, 0, 0.42, 10.6, 14.3);
  for (let i = 0; i < 9; i++) bloom(skin, C.x0 - 0.23, 0.4, 10.85 + i * 0.4, 0.2, i + 40, high, ['#ff7d68', '#fff0dc', '#ffb35c'][i % 3]!);
  kit.solid(C.x0 - 0.42, C.x0, 10.6, 14.3, 0.6);
  for (const z of [10.8, 12.45, 14.1]) kit.lamp({ x: C.x0 - 0.7, y: 2.8, z, color: '#ffd2a0', k: 1.6, reach: 3, in: 'hall' });
  words.push({ text: 'Clubhouse', color: '#5fe6d4', x: (C.x0 + C.x1) / 2, y: 3.72, z: C.z0 - 0.1, h: 0.44, ry: Math.PI });
  void quality;
  const mid = (k.x0 + k.x1) / 2;
  return {
    role: 'bartender' as const,
    as: 'Clubhouse',
    x: mid - 0.75,
    z: k.z1 + 0.45,
    yaw: Math.PI,
    serve: { label: 'Order at the clubhouse', x: mid - 0.75, z: k.z0 - 0.75, r: 1.5 },
  };
}

/** One sheet for the boards: the kitchen's list, the way to go, the course as you'd walk into it. */
function boards(list: readonly { at: V3; ry: number; w: number; h: number; from: readonly [number, number, number, number] }[]): { mesh: THREE.Mesh; texture: THREE.Texture } {
  const [W, H] = [2048, 1024];
  const [c, g] = canvas(W, H);
  const texture = textureOf(c);
  const menu = () => {
    g.fillStyle = '#0c3b3f';
    g.fillRect(0, 0, 1024, 376);
    const pick = (kind: string, n: number) => BAR_MENU.filter((i) => i.kind === kind).slice(0, n);
    ([['From the kitchen', ACCENT[1], pick('food', 5)], ['To drink', ACCENT[2], pick('drink', 5)]] as const).forEach(([title, tint, items], i) => {
      const x = 34 + i * 500;
      g.textAlign = 'left';
      g.fillStyle = tint;
      g.font = 'italic 800 52px Kanit, sans-serif';
      g.fillText(title, x, 72);
      items.forEach((it, j) => {
        const y = 130 + j * 50;
        g.font = '600 34px Rubik, sans-serif';
        g.fillStyle = '#fbf2e2';
        g.textAlign = 'left';
        g.fillText(it.name, x, y, 330);
        g.fillStyle = tint;
        g.textAlign = 'right';
        g.fillText(`$${Math.round(it.price / DOLLAR)}`, x + 450, y);
      });
    });
  };
  /** Words with an arrow after them (s = 1) or before. */
  const way = (x: number, y: number, text: string, s: 1 | -1, back: string, ink: string) => {
    g.fillStyle = back;
    g.fillRect(x, y, 512, 128);
    g.fillStyle = ink;
    g.textAlign = s > 0 ? 'left' : 'right';
    g.font = 'italic 800 64px Kanit, sans-serif';
    g.fillText(text, x + 256 - s * 222, y + 87, 330);
    g.beginPath();
    const [ax, ay] = [x + 256 + s * 168, y + 64];
    g.moveTo(ax - s * 46, ay - 11);
    g.lineTo(ax + s * 8, ay - 11);
    g.lineTo(ax + s * 8, ay - 36);
    g.lineTo(ax + s * 56, ay);
    g.lineTo(ax + s * 8, ay + 36);
    g.lineTo(ax + s * 8, ay + 11);
    g.lineTo(ax - s * 46, ay + 11);
    g.fill();
  };
  const map = () => {
    const [x0, w, h] = [1024, 880, 1024];
    g.fillStyle = '#0c3b3f';
    g.fillRect(x0, 0, w, h);
    g.fillStyle = '#f7efdf';
    g.textAlign = 'left';
    g.font = 'italic 800 66px Kanit, sans-serif';
    g.fillText('The course', x0 + 46, 88);
    g.textAlign = 'right';
    g.fillStyle = ACCENT[0]!;
    g.font = '600 38px Rubik, sans-serif';
    g.fillText(`9 holes, par ${HOLES.reduce((n, o) => n + o.par, 0)}`, x0 + w - 46, 84);
    // up is the way you face, looking at it
    const k = 25.2;
    const at = (x: number, z: number): [number, number] => [x0 + w / 2 + z * k, 122 + (LINKS.x1 - x) * k * 0.96];
    const line = (pts: readonly (readonly [number, number])[]) => {
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...at(...p)) : g.moveTo(...at(...p))));
      g.closePath();
    };
    g.fillStyle = '#e9dcc6';
    g.beginPath();
    const [ax, ay] = at(LINKS.x1, LINKS.z0);
    const [bx, by] = at(LINKS.x0, LINKS.z1);
    g.roundRect(ax, ay, bx - ax, by - ay, 46);
    g.fill();
    g.fillStyle = '#4fb6c4';
    line(shore(4));
    g.fill();
    line(POND);
    g.fill();
    g.fillStyle = '#5b3f52';
    g.beginPath();
    g.arc(...at(PEAK.x, PEAK.z), 2.6 * k, 0, 7);
    g.fill();
    g.fillStyle = '#ff8a4f';
    g.beginPath();
    g.arc(...at(PEAK.x, PEAK.z), 0.8 * k, 0, 7);
    g.fill();
    g.fillStyle = '#a5683f';
    line([[WALK.x0, WALK.z0], [WALK.x1, WALK.z0], [WALK.x1, WALK.z1], [WALK.x0, WALK.z1]]);
    g.fill();
    g.fillStyle = '#e2604e';
    line([[CLUB.x0, CLUB.z0], [CLUB.x1, CLUB.z0], [CLUB.x1, LINKS.z1 - 0.4], [CLUB.x0, LINKS.z1 - 0.4]]);
    g.fill();
    HOLES.forEach((o, i) => {
      line(o.edge.map(([x, y]) => holeToWorld(i, x, y)).map((p) => [p.x, p.z] as const));
      g.fillStyle = '#1d7a52';
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = '#fff6e6';
      g.stroke();
      const cup = at(holeToWorld(i, ...o.cup).x, holeToWorld(i, ...o.cup).z);
      g.fillStyle = '#0a2a2a';
      g.beginPath();
      g.arc(...cup, 7, 0, 7);
      g.fill();
      const tee = at(o.x, o.z);
      g.fillStyle = ACCENT[i]!;
      g.beginPath();
      g.arc(...tee, 25, 0, 7);
      g.fill();
      g.fillStyle = '#0c3b3f';
      g.textAlign = 'center';
      g.font = '800 36px Kanit, sans-serif';
      g.fillText(String(i + 1), tee[0], tee[1] + 13);
    });
    // you are here
    const [hx, hy] = at(CLUB.x0 - 0.9, CLUB.z0 + 1.35);
    g.fillStyle = '#ff3f5e';
    g.beginPath();
    g.arc(hx, hy, 12, 0, 7);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.stroke();
  };
  const draw = () => {
    g.textBaseline = 'alphabetic';
    menu();
    way(0, 392, 'Hole 1', 1, '#e2604e', '#fff6e6');
    way(512, 392, 'Hole 1', -1, '#e2604e', '#fff6e6');
    way(0, 536, 'Clubhouse', -1, '#f4e6cc', '#0f4a4a');
    way(512, 536, 'Clubhouse', 1, '#f4e6cc', '#0f4a4a');
    map();
    texture.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  const geos = list.map((b) => {
    const p = new THREE.PlaneGeometry(b.w, b.h);
    const u = p.getAttribute('uv') as THREE.BufferAttribute;
    const [x, y, w, h] = b.from;
    for (let i = 0; i < 4; i++) u.setXY(i, (x + u.getX(i) * w) / W, 1 - (y + (1 - u.getY(i)) * h) / H);
    return p.applyMatrix4(new THREE.Matrix4().makeRotationY(b.ry).setPosition(...b.at));
  });
  const geo = mergeGeometries(geos);
  for (const p of geos) p.dispose();
  const mesh = new THREE.Mesh(geo, own(new THREE.MeshBasicMaterial({ map: texture }), 'boards'));
  mesh.name = 'golf:boards';
  (mesh.material as THREE.MeshBasicMaterial).color.setScalar(0.92);
  return { mesh, texture };
}
