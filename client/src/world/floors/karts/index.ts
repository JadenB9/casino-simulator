// 2.2: The Speedway, under the street: an indoor track for electric karts. A dark hall with a ribbon
// of light hung over the track the whole way round, barriers with a strip of light let into them
// (lime, orange and white by turns, so you know where on the track you are), a tunnel, a pit lane
// with the karts standing in it, and the lobby beside it with a stand to watch from. Where the track
// runs is shared with the floor server (shared/src/play/karts-track.ts); the driving is in game.ts.

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Quality } from '../../../render/engine3d.ts';
import type { Mats } from '../../materials.ts';
import { hdr } from '../../materials.ts';
import type { Collider } from '../../collision.ts';
import { LIFTS } from '../../../../../shared/src/lifts.ts';
import { BAYS, PITLANE, TRACK, along, bayOf, housePark, project, slotPose } from '../../../../../shared/src/play/karts-track.ts';
import { quickWay } from '../../../../../shared/src/play/karts-house.ts';
import { KARTS } from '../../../../../shared/src/play/karts.ts';
import { Bank, bankSpan, panelTexture } from '../../city/bank.ts';
import { Kit } from '../../city/kit.ts';
import type { ZoneBuild } from '../../city/zone.ts';
import type { Look } from '../../city/street/skin.ts';
import { rng } from '../../city/sky.ts';
import { RecordWall, finishFloor, neon, own, sky, tube, type NeonWord } from '../common.ts';
import { Karts } from './game.ts';
import { Staff } from '../staff.ts';
import { BOARDS, INK, LIME, LapBoard, ORANGE, WHITE, arrowTexture, boardTexture, rubberFloor, rubberTexture, trackTexture, wallTexture } from './art.ts';
import { BENDS, HALL, LOBBY, PIT_WALL, THICK, TUNNEL, U, V, barriers, inPit, islands, strip, swept, type Edge } from './shape.ts';
import { Fleet, helmetGeometry, kartPaint, stackGeometry } from './kart.ts';

const soot: Look = { of: 'plain', tint: '#0a0b0d', rough: 0.9 };
const ink: Look = { of: 'plain', tint: '#16181d', rough: 0.55 };
const graphite: Look = { of: 'plain', tint: '#2b2f37', rough: 0.5 };
const slate: Look = { of: 'plain', tint: '#474d58', rough: 0.45 };
const white: Look = { of: 'plain', tint: '#e6eaef', rough: 0.4 };
const limeV: Look = { of: 'plain', tint: '#9fdc22', rough: 0.4 };
const orangeV: Look = { of: 'plain', tint: '#f2600f', rough: 0.42 };
const steel: Look = { of: 'plain', tint: '#8f96a1', rough: 0.32, metal: 0.8 };
const slab: Look = { of: 'concrete', tint: '#3d4047', rough: 0.55 };

/** Which colour the barriers' light is at s: the track in three parts. */
const thirds = [0.38, 0.72] as const;

export function* buildKarts(mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  const high = quality === 'high';
  const kit = new Kit('karts', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:karts';
  const lime = hdr('#8cff10', 2.3);
  const orange = hdr('#ff6414', 3);
  const cool = hdr('#eaf2ff', 2.4);
  const L = TRACK.length;
  const line = TRACK.line;
  const lightAt = (s: number) => (s < L * thirds[0] ? lime : s < L * thirds[1] ? orange : cool);
  const trash: { dispose(): void }[] = [];
  const paintwork = kartPaint(quality, null);
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, name: string): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.name = `karts:${name}`;
    o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  };
  const put = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
  /** How far a point is off the track's edge (below 0: on it). */
  const clear = (x: number, z: number) => Math.abs(project(line, x, z).d) - TRACK.half;

  // --- the ground: the slab, the track on it, the pit lane, the rubber --------------------------------------
  skin.box(slab, HALL.x0, HALL.x1, -0.1, -0.012, HALL.z0, HALL.z1, 'yxXzZ');
  const trackMap = trackTexture(high ? 1024 : 512);
  const trackMat = own(high ? new THREE.MeshStandardMaterial({ map: trackMap, roughness: 0.56 }) : new THREE.MeshLambertMaterial({ map: trackMap }), 'track');
  mesh(strip(line, 0, L, () => TRACK.half + 0.05, () => -TRACK.half - 0.05, 0, 0.9, L / Math.round(L / 14), 2), trackMat, 'track');
  const pitMat = own(high ? new THREE.MeshStandardMaterial({ map: trackMap, color: '#b9c0cc', roughness: 0.5 }) : new THREE.MeshLambertMaterial({ map: trackMap, color: '#b9c0cc' }), 'pit');
  {
    const g = strip(PITLANE.line, 0.4, PITLANE.length - 0.4, (s) => PITLANE.left(s) + 0.02, (s) => -PITLANE.right(s) - 0.02, -0.005, 0.7, 14, 1);
    // (its picture by the metre, without the track's lines)
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    const p = g.getAttribute('position');
    for (let i = 0; i < u.count; i++) u.setXY(i, 0.16 + ((p.getX(i) - U(61)) / 9) * 0.68, p.getZ(i) / 14);
    mesh(g, pitMat, 'pit');
  }
  {
    const rubber = rubberTexture(high ? 256 : 128);
    const mat = own(new THREE.MeshLambertMaterial({ map: rubber, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'rubber');
    // heavier where they brake for a corner and lean on it
    const worn = (s: number) => {
      let w = 0.42;
      for (const b of BENDS) {
        const into = ((s - b.from + L * 1.5) % L) - L / 2;
        if (into > -11 && into < b.to - b.from + 3) w = Math.max(w, 0.95 * Math.min(1, (into + 11) / 7, (b.to - b.from + 3 - into) / 3));
      }
      return w;
    };
    const parts = [strip(line, 0, L, (s) => quickWay(s) + 0.95, (s) => quickWay(s) - 0.95, 0.004, 0.8, 6, 1, worn)];
    // and the marks of those who got it wrong
    const rnd = rng(23);
    for (let i = 0; i < (high ? 34 : 16); i++) {
      const b = BENDS[Math.floor(rnd() * BENDS.length)]!;
      const s0 = b.from - 7 + rnd() * 6;
      const len = 6 + rnd() * 9;
      const d0 = quickWay(s0) + (rnd() - 0.5) * 1.6;
      const out = -b.way * (1.2 + rnd() * 2);
      const dark = 0.35 + rnd() * 0.5;
      const at = (s: number) => Math.max(-2.6, Math.min(2.6, d0 + out * ((s - s0) / len) ** 2));
      parts.push(strip(line, s0, s0 + len, (s) => at(s) + 0.85, (s) => at(s) - 0.85, 0.005 + i * 0.00004, 0.7, 6, 1, (s) => dark * Math.min(1, (s - s0) / 1.5, (s0 + len - s) / 2.5)));
    }
    parts.push(strip(PITLANE.line, 1, PITLANE.length - 1, () => 0.9, () => -0.9, 0.0015, 0.8, 6, 1, (s) => 0.5 * Math.min(1, (s - 1) / 4, (PITLANE.length - 1 - s) / 4)));
    const all = merge(parts);
    mesh(all, mat, 'rubber').renderOrder = 1;
  }

  yield;
  // --- paint: kerbs through the corners, the line, the grid, the way into the pits ---------------------------
  for (const b of BENDS) {
    // the inside of the corner, and the outside on the way out of it
    const kerb = (s0: number, s1: number, side: number, other: Look) => {
      const n = Math.max(2, Math.round((s1 - s0) / 0.62));
      for (let i = 0; i < n; i++) {
        const a = s0 + ((s1 - s0) * i) / n;
        const z = s0 + ((s1 - s0) * (i + 1)) / n;
        const edge = side * (TRACK.half - 0.005);
        const inner = side * (TRACK.half - 0.58);
        const ends = Math.min(1, (i + 1) / 2, (n - i) / 2);
        const hi = 0.012 + 0.03 * ends;
        const g = side > 0 ? strip(line, a, z, () => edge, () => inner, (k) => (k ? 0.009 : hi), 0.32, 1) : strip(line, a, z, () => inner, () => edge, (k) => (k ? hi : 0.009), 0.32, 1);
        skin.add(g, i % 2 ? white : other);
        g.dispose();
      }
    };
    if (b.turn < 0.7) continue;
    kerb(b.from - 1, b.to + 1, b.way, orangeV);
    kerb(b.to - 1.5, b.to + 5.5, -b.way, limeV);
  }
  const mark = (s0: number, s1: number, a: number, b: number, look: Look, l = line, y = 0.0075) => {
    const g = strip(l, s0, s1, () => a, () => b, y, 1.2, 1);
    skin.add(g, look);
    g.dispose();
  };
  // the line, three rows of checks
  for (let r = 0; r < 3; r++) for (let k = 0; k < 20; k++) mark(-0.3 + r * 0.2, -0.1 + r * 0.2, 2.8 - k * 0.28, 2.52 - k * 0.28, (r + k) % 2 ? white : soot);
  for (let i = 0; i < 8; i++) {
    const g = slotPose(i);
    const s = g.s - L;
    mark(s + 1.02, s + 1.12, g.d + 0.78, g.d - 0.78, white);
    for (const o of [0.78, -0.7]) mark(s + 0.3, s + 1.02, g.d + o, g.d + o - 0.08, white);
  }
  // arrows down the middle where it straightens
  for (const s of [58, 96, 190, 222, 262]) {
    for (const k of [1, -1] as const) {
      const p = [along(line, s, 0), along(line, s - 0.95, k * 0.5), along(line, s - 0.55, 0)].map((q) => [q.x, 0.0075, q.z] as [number, number, number]);
      const t = along(line, s - 1.25, k * 0.5);
      const e: [number, number, number] = [t.x, 0.0075, t.z];
      const m = along(line, s - 0.3, 0);
      void p[2];
      const tip: [number, number, number] = [m.x, 0.0075, m.z];
      if (k > 0) skin.quad(white, p[0]!, tip, e, p[1]!);
      else skin.quad(white, p[0]!, p[1]!, e, tip);
    }
  }

  yield;
  // --- the barriers ---------------------------------------------------------------------------------------------
  const runs = barriers(high ? 0.55 : 0.9);
  // a fat rounded bumper on a plinth, a groove for the light, a flat top to lean on
  const face: [number, number][] = high
    ? [[0.07, 0.0], [0.07, 0.07], [0.015, 0.1], [0, 0.15], [0, 0.27], [0.015, 0.315], [0.05, 0.335], [0.05, 0.375], [0.015, 0.39], [0.004, 0.42], [0.012, 0.47], [0.05, 0.51], [0.11, 0.525], [THICK - 0.06, 0.525], [THICK, 0.48], [THICK, 0]]
    : [[0.05, 0], [0, 0.12], [0, 0.3], [0.04, 0.335], [0.04, 0.375], [0, 0.4], [0.02, 0.49], [0.1, 0.525], [THICK - 0.03, 0.525], [THICK, 0]];
  const near = (e: Edge, i: number): { s: number; way: number } => {
    const s = e.s[i]!;
    for (const b of BENDS) if (e.track && b.turn > 0.9 && s > b.from - 5 && s < b.to + 4) return { s, way: b.way * e.side };
    return { s, way: 0 };
  };
  const block = high ? 4 : 3;
  for (const e of runs) {
    // what colour each 2 m block is: graphite, with white between, and orange on the outside of a corner
    const kind = (i: number) => {
      const k = Math.floor(i / block);
      const c = near(e, Math.min(e.x.length - 1, k * block + 1)).way;
      if (!e.track) return k % 2 ? 1 : 0;
      if (c < 0) return k % 2 ? 1 : 2;
      return k % 5 === 4 ? 1 : 0;
    };
    for (const [which, look] of [
      [0, graphite],
      [1, white],
      [2, orangeV],
    ] as const) {
      const g = swept(e, face, (i) => kind(i) === which);
      if (!g) continue;
      skin.add(g, look);
      g.dispose();
    }
    // the light in the groove
    const colours = e.track ? [lime, orange, cool] : [cool];
    for (const c of colours) {
      const g = swept(e, high ? [[0.044, 0.339], [0.044, 0.371]] : [[0.035, 0.338], [0.035, 0.372]], (i) => !e.track || lightAt(e.s[i]!) === c, false);
      if (!g) continue;
      kit.glow.add(g, c, {});
      g.dispose();
    }
    // (walked and looked over, not through)
    const n = e.x.length;
    for (let i = 0; i < (e.closed ? n : n - 1); i += 2) {
      const j = e.closed ? (i + 2) % n : Math.min(n - 1, i + 2);
      const ax = e.x[i]! + e.nx[i]! * (THICK / 2);
      const az = e.z[i]! + e.nz[i]! * (THICK / 2);
      const bx = e.x[j]! + e.nx[j]! * (THICK / 2);
      const bz = e.z[j]! + e.nz[j]! * (THICK / 2);
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 0.05) col.box((ax + bx) / 2, (az + bz) / 2, THICK, len + 0.12, Math.atan2(bx - ax, bz - az), 0.55, { cam: false });
    }
  }
  // the pit wall: taller, a counter along its top for the crews, glass over it
  {
    const W = PIT_WALL;
    skin.box(graphite, W.x0 + 0.03, W.x1 - 0.03, 0, W.height - 0.04, W.z0, W.z1);
    skin.box(white, W.x0 - 0.005, W.x1 + 0.005, W.height - 0.04, W.height, W.z0 - 0.02, W.z1 + 0.02);
    for (const x of [W.x0 + 0.026, W.x1 - 0.026]) kit.light(cool, x, 0.355, (W.z0 + W.z1) / 2, 0.01, 0.032, W.z1 - W.z0 - 0.3);
    for (let i = 0; i < 9; i++) {
      const z = W.z0 + 1 + i * 2.05;
      const look = i % 2 ? limeV : orangeV;
      // slanted flashes on both faces
      skin.quad(look, [W.x0 + 0.024, 0.45, z - 0.5], [W.x0 + 0.024, 0.45, z], [W.x0 + 0.024, 0.9, z + 0.45], [W.x0 + 0.024, 0.9, z - 0.05]);
      skin.quad(look, [W.x1 - 0.024, 0.45, z], [W.x1 - 0.024, 0.45, z - 0.5], [W.x1 - 0.024, 0.9, z - 0.05], [W.x1 - 0.024, 0.9, z + 0.45]);
    }
    kit.solid(W.x0, W.x1, W.z0, W.z1, W.height, { cam: false });
  }
  // the islands at its ends, a light round them, a bright top
  for (const line of islands()) {
    const flat = (by: number) => {
      // (drawn in by so much, toward the wall's middle line)
      const s = new THREE.Shape();
      line.forEach(([x, z], i) => {
        const a = line[(i + line.length - 1) % line.length]!;
        const b = line[(i + 1) % line.length]!;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const way = line[0]![1] > line[4]![1] ? 1 : -1;
        const end = i === 0 || i === line.length - 1;
        const px = end ? x + (i ? -by : by) : x - ((b[1] - a[1]) / d) * by * way;
        const pz = end ? z : z + ((b[0] - a[0]) / d) * by * way;
        if (i) s.lineTo(px, -pz);
        else s.moveTo(px, -pz);
      });
      return s;
    };
    const slab = (by: number, y0: number, y1: number, look: Look) => {
      const g = new THREE.ExtrudeGeometry(flat(by), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
      skin.add(g, look);
      g.dispose();
    };
    slab(0, -0.02, 0.33, graphite);
    slab(0.03, 0.33, 0.38, graphite);
    slab(0, 0.38, 0.525, white);
    slab(0.06, 0.525, 0.545, orangeV);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!;
      const [bx, bz] = line[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      const g = new THREE.BoxGeometry(0.012, 0.034, len + 0.004);
      const way = line[0]![1] > line[4]![1] ? 1 : -1;
      kit.glow.add(g, cool, put((ax + bx) / 2 + (-(bz - az) / len) * 0.02 * way, 0.355, (az + bz) / 2 + ((bx - ax) / len) * 0.02 * way, Math.atan2(bx - ax, bz - az)));
      g.dispose();
    }
    // (walked round, not through)
    const zs = line.map((p) => p[1]);
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    for (let z = z0; z < z1 - 0.01; z += 0.5) {
      const near = line.filter((p) => p[1] > z - 0.3 && p[1] < z + 0.8).map((p) => p[0]);
      if (near.length) kit.solid(line[0]![0], Math.max(line[0]![0] + 0.3, ...near), z, Math.min(z1, z + 0.5), 0.55, { cam: false });
    }
  }
  // the kerb at the back of the bays, each kart's place painted out, its number behind it
  {
    const x = U(68.55);
    const z0 = BAYS.z0 - 1.7;
    const z1 = BAYS.z0 + 9 * BAYS.pitch + 1.7;
    skin.box(graphite, x, x + 0.2, -0.01, 0.1, z0, z1);
    kit.light(lime, x - 0.002, 0.06, (z0 + z1) / 2, 0.008, 0.022, z1 - z0 - 0.1);
    for (let i = 0; i <= KARTS; i++) {
      const b = { x: BAYS.x, z: BAYS.z0 + (i - 0.5) * BAYS.pitch, yaw: BAYS.yaw };
      const f = [Math.sin(b.yaw), Math.cos(b.yaw)] as const;
      const l = [Math.cos(b.yaw), -Math.sin(b.yaw)] as const;
      const c = (a: number, s: number): [number, number, number] => [b.x + f[0] * a + l[0] * s, 0.0025, b.z + f[1] * a + l[1] * s];
      skin.quad(white, c(1.15, 0.04), c(1.15, -0.04), c(-1.15, -0.04), c(-1.15, 0.04));
    }
  }

  // where the pit lane meets the track nobody walks on: hatched from the island's nose across, a light post either side
  for (const [s, way] of [[12.2, 1], [PITLANE.length - 13.3, -1]] as const) {
    const l = PITLANE.line;
    const a = PITLANE.left(s) - 0.02;
    const b = -PITLANE.right(s) + 0.02;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const g = strip(l, s - 0.3, s + 0.3, (q) => b + ((a - b) * (i + 1)) / n - (q - s) * 0.4 - 0.12, (q) => b + ((a - b) * i) / n - (q - s) * 0.4 + 0.12, 0.0075, 0.6, 1);
      skin.add(g, i % 2 ? white : orangeV);
      g.dispose();
    }
    const p = along(l, s, (a + b) / 2);
    col.box(p.x, p.z, a - b + 0.6, 0.3, p.yaw, 1.6, { cam: false });
    const tip = islands()[way > 0 ? 0 : 1]![4]!;
    for (const q of [along(l, s, a + 0.24), { x: tip[0], z: tip[1] + way * 0.2 }]) {
      kit.cylinder('steel', q.x, q.z, 0.05, 0.5, 1.02, high ? 12 : 8);
      kit.light(way > 0 ? orange : lime, q.x, 1.09, q.z, 0.085, 0.13, 0.085);
    }
  }

  yield;
  // --- the hall: walls, ceiling, the ribbon of light ---------------------------------------------------------------
  const H = HALL.height;
  const T = 0.2;
  const shell: Look = { of: 'plain', tint: '#1c1f25', rough: 0.7 };
  const wallMap = wallTexture(high ? 4096 : 2048);
  const wallMat = own(new THREE.MeshLambertMaterial({ map: wallMap }), 'wall');
  const panes: THREE.BufferGeometry[] = [];
  /** A picture wall from a to b (seen with b on the right), from y0 up to y1: the two pictures by turns, starting `from` metres into the pair. */
  const pane = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, from: number, tall: number = H) => {
    const len = Math.hypot(bx - ax, bz - az);
    const wide = 4 * tall;
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    for (let at = 0; at < len - 0.001; ) {
      const on = (from * wide) / 24.8 + at;
      const k = Math.floor(on / wide + 1e-6);
      const end = Math.min(len, at + (k + 1) * wide - on);
      const u0 = on / wide - k;
      const u1 = u0 + (end - at) / wide;
      // (a hair inside its half of the sheet)
      const v = (y: number) => (k % 2 ? 0 : 0.5) + 0.001 + (y / tall) * 0.498;
      const p = (t: number): [number, number] => [ax + ((bx - ax) * t) / len, az + ((bz - az) * t) / len];
      const [x0, z0] = p(at);
      const [x1, z1] = p(end);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [nx, 0, nz]).flat(), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v(y0), u1, v(y0), u1, v(y1), u0, v(y0), u1, v(y1), u0, v(y1)], 2));
      panes.push(g);
      at = end;
    }
  };
  const wall = (x0: number, x1: number, z0: number, z1: number, top = H, y0 = 0) => {
    skin.box(shell, x0, x1, y0 - 0.1, top, z0, z1);
    if (y0 === 0) kit.solid(x0, x1, z0, z1, top);
  };
  wall(HALL.x0 - T, HALL.x1 + T, HALL.z0 - T, HALL.z0);
  wall(HALL.x0 - T, HALL.x1 + T, HALL.z1, HALL.z1 + T);
  wall(HALL.x0 - T, HALL.x0, HALL.z0, HALL.z1);
  wall(HALL.x1, HALL.x1 + T, HALL.z0, LOBBY.z0);
  wall(HALL.x1, HALL.x1 + T, LOBBY.z1, HALL.z1);
  wall(HALL.x1, HALL.x1 + T, LOBBY.z0, LOBBY.z1, H, LOBBY.height);
  // (a hand's breadth inside the shell, so nothing shares a plane with it)
  const E = 0.012;
  // (each starts where its ends cut through bars, never through the name or the track: those are 8-21 and 39-49 m along)
  pane(HALL.x0, HALL.z0 + E, HALL.x1, HALL.z0 + E, 0, H, 22.4);
  pane(HALL.x1, HALL.z1 - E, TUNNEL.x1, HALL.z1 - E, 0, H, 0.4);
  pane(TUNNEL.x0, HALL.z1 - E, HALL.x0, HALL.z1 - E, 0, H, 32.4);
  pane(TUNNEL.x1, HALL.z1 - E, TUNNEL.x0, HALL.z1 - E, TUNNEL.height, H, 24.8);
  pane(HALL.x0 + E, HALL.z1, HALL.x0 + E, HALL.z0, 0, H, 23);
  pane(HALL.x1 - E, HALL.z0, HALL.x1 - E, LOBBY.z0, 0, H, 26.4);
  pane(HALL.x1 - E, LOBBY.z1, HALL.x1 - E, HALL.z1, 0, H, 25.6);
  skin.box(soot, HALL.x0 - T, HALL.x1 + T, H, H + 0.1, HALL.z0 - T, HALL.z1 + T, 'Y');
  // a line of light where the walls meet the ceiling, and one low along them
  const around: [number, number, number, number][] = [
    [HALL.x0, HALL.z0, HALL.x1, HALL.z0],
    [HALL.x0, HALL.z1, HALL.x1, HALL.z1],
    [HALL.x0, HALL.z0, HALL.x0, HALL.z1],
  ];
  for (const [ax, az, bx, bz] of around) {
    const alongX = az === bz;
    const inward = alongX ? (az === HALL.z0 ? 1 : -1) : 1;
    const len = alongX ? bx - ax : bz - az;
    const at = (o: number): [number, number] => (alongX ? [(ax + bx) / 2, az + inward * o] : [ax + inward * o, (az + bz) / 2]);
    const [x, z] = at(0.03);
    kit.light(alongX ? (az === HALL.z0 ? orange : lime) : cool, x, H - 0.45, z, alongX ? len : 0.03, 0.035, alongX ? 0.03 : len);
  }
  // the trusses
  for (let i = 0; i < 7; i++) {
    const x = U(6.5 + i * 9.4);
    const y0 = H - 0.62;
    const y1 = H - 0.12;
    for (const [dx, y] of [[0, y0], [-0.2, y1], [0.2, y1]] as const) skin.box(ink, x + dx - 0.03, x + dx + 0.03, y - 0.03, y + 0.03, HALL.z0, HALL.z1, 'zZ');
    const n = high ? 34 : 17;
    for (let k = 0; k < n; k++) {
      const z = HALL.z0 + ((k + 0.5) * (HALL.z1 - HALL.z0)) / n;
      const run = (HALL.z1 - HALL.z0) / n;
      const tilt = Math.atan2(run, y1 - y0) * (k % 2 ? 1 : -1);
      const g = new THREE.BoxGeometry(0.03, Math.hypot(run, y1 - y0), 0.03);
      skin.add(g, ink, put(x, (y0 + y1) / 2, z, 0, tilt));
      g.dispose();
    }
  }
  // the air ducts between them, strapped every few metres
  for (const u of [11.2, 30, 48.8]) {
    const x = U(u);
    const g = new THREE.CylinderGeometry(0.33, 0.33, HALL.z1 - HALL.z0, high ? 18 : 10, 1, true);
    skin.add(g, { of: 'plain', tint: '#3a3f49', rough: 0.35, metal: 0.5, lit: [0.16, 0.17, 0.19] }, put(x, H - 0.42, (HALL.z0 + HALL.z1) / 2, 0, Math.PI / 2));
    g.dispose();
    for (let i = 0; i < 16; i++) {
      const r = new THREE.CylinderGeometry(0.35, 0.35, 0.07, high ? 18 : 10, 1, true);
      skin.add(r, i % 4 === 2 ? orangeV : slate, put(x, H - 0.42, HALL.z0 + 2 + i * 4, 0, Math.PI / 2));
      r.dispose();
    }
  }
  // the ribbon over the track, and its light
  const RIBBON = 5.42;
  {
    const n = Math.round(L / 3.2);
    for (let i = 0; i < n; i++) {
      const s0 = (i * L) / n;
      const mid = s0 + L / n / 2;
      const p = along(line, mid);
      const inTunnel = p.x > TUNNEL.x0 - 1 && p.x < TUNNEL.x1 + 1 && p.z > TUNNEL.z0;
      if (inTunnel) continue;
      const a = s0 + 0.16;
      const b = s0 + L / n - 0.16;
      // (strips face up: these are turned over to shine down)
      const g = strip(line, a, b, () => -0.1, () => 0.1, RIBBON - 0.037, 0.8, 1);
      kit.glow.add(g, cool, {});
      g.dispose();
      for (let k = 0; k < 2; k++) {
        const q0 = along(line, a + ((b - a) * k) / 2);
        const q1 = along(line, a + ((b - a) * (k + 1)) / 2);
        const len = Math.hypot(q1.x - q0.x, q1.z - q0.z);
        const box = new THREE.BoxGeometry(0.26, 0.06, len + 0.02);
        skin.add(box, ink, put((q0.x + q1.x) / 2, RIBBON, (q0.z + q1.z) / 2, Math.atan2(q1.x - q0.x, q1.z - q0.z)));
        box.dispose();
      }
      kit.cylinder('steel', p.x, p.z, 0.008, RIBBON + 0.03, H, 5);
      kit.lamp({ x: p.x, y: RIBBON - 0.05, z: p.z, color: '#e9f1ff', k: 20, reach: 8.5, in: 'hall' });
    }
  }
  // what the barriers' light throws on the track beside them
  const under = (x: number, z: number) => x > TUNNEL.x0 && x < TUNNEL.x1 && z > TUNNEL.z0;
  for (const e of runs) for (let i = 0; i < e.x.length; i += high ? 3 : 2) {
    // (in the tunnel its ribs do it)
    if (under(e.x[i]!, e.z[i]!)) continue;
    const c = e.track ? lightAt(e.s[i]!) : cool;
    kit.lamp({ x: e.x[i]! - e.nx[i]! * 0.25, y: 0.5, z: e.z[i]! - e.nz[i]! * 0.25, color: c === lime ? '#b6ff2e' : c === orange ? '#ff6a1c' : '#dfe9ff', k: 0.6, reach: 2.6, in: 'hall' });
  }

  yield;
  // --- the tunnel -----------------------------------------------------------------------------------------------------
  {
    const t = TUNNEL;
    const a = V(56.5);
    const b = V(64.5);
    const cut = 1.0;
    const up = 2.5;
    const top = t.height - 0.12;
    const wallsOf: [number, number][] = [[a, -0.05], [a, up], [a + cut, top], [b - cut, top], [b, up], [b, -0.05]];
    for (let i = 0; i < 5; i++) {
      const [z0, y0] = wallsOf[i]!;
      const [z1, y1] = wallsOf[i + 1]!;
      skin.quad({ of: 'plain', tint: '#3c414b', rough: 0.35, lit: [0.1, 0.11, 0.1] }, [t.x0, y0, z0], [t.x1, y0, z0], [t.x1, y1, z1], [t.x0, y1, z1]);
    }
    // ribs of light, running from lime to orange
    const ribs = 13;
    for (let r = 0; r < ribs; r++) {
      const x = t.x1 - 0.5 - (r * (t.x1 - t.x0 - 1)) / (ribs - 1);
      const k = r / (ribs - 1);
      const c = new THREE.Color().lerpColors(lime, orange, k);
      for (let i = 0; i < 5; i++) {
        const [z0, y0] = wallsOf[i]!;
        const [z1, y1] = wallsOf[i + 1]!;
        const len = Math.hypot(z1 - z0, y1 - y0);
        const g = new THREE.BoxGeometry(0.09, len, 0.03);
        kit.glow.add(g, c, new THREE.Matrix4().makeRotationX(Math.atan2(z1 - z0, y1 - y0)).setPosition(x, (y0 + y1) / 2, (z0 + z1) / 2));
        g.dispose();
      }
      const tint = new THREE.Color().lerpColors(new THREE.Color('#b6ff2e'), new THREE.Color('#ff6a1c'), k);
      for (const z of [V(58.3), V(60.5), V(62.7)]) kit.lamp({ x, y: top - 0.1, z, color: tint, k: 3.4, reach: 4.6, in: 'tunnel' });
    }
    // its outside: a picture along the track's side, a frame of steel round each mouth
    skin.box(soot, t.x0, t.x1, t.height, t.height + 0.05, t.z0, HALL.z1, 'zZy');
    skin.box(soot, t.x0, t.x1, -0.05, t.height, t.z0 + 0.01, a - 0.001, 'yYxX');
    pane(t.x1, t.z0, t.x0, t.z0, 0, t.height + 0.05, 2.2, 3.72);
    for (const [x, s] of [[t.x0, -1], [t.x1, 1]] as const) {
      const ring = (w: number, look: Look, x0: number, x1: number, y = 0) => {
        skin.box(look, x0, x1, -0.05, up + y, a - w, a + 0.001);
        skin.box(look, x0, x1, -0.05, up + y, b - 0.001, b + Math.min(w, 0.28));
        skin.box(look, x0, x1, t.height - 0.13, t.height + 0.32 + y, a - w, b + Math.min(w, 0.28));
        for (const [z0, z1] of [[a, a + cut], [b, b - cut]] as const) {
          const dir = Math.sign(z1 - z0);
          const q: [[number, number, number], [number, number, number], [number, number, number]] = [[s > 0 ? x1 : x0, up, z0], [s > 0 ? x1 : x0, top + 0.01, z1], [s > 0 ? x1 : x0, top + 0.01, z0]];
          // (the two corner pieces over the slant)
          if (s * dir > 0) skin.quad(look, q[0], q[2], q[1], q[1]);
          else skin.quad(look, q[0], q[1], q[2], q[2]);
        }
      };
      ring(0.3, graphite, s < 0 ? x - 0.16 : x, s < 0 ? x : x + 0.16);
      kit.light(s > 0 ? lime : orange, x + s * 0.166, t.height + 0.12, (a + b) / 2, 0.012, 0.05, b - a + 0.3);
      for (const z of [a - 0.2, b + 0.16]) kit.light(s > 0 ? lime : orange, x + s * 0.166, 1.4, z, 0.012, 2.6, 0.05);
    }
    kit.solid(t.x0 - 0.16, t.x1 + 0.16, t.z0 - 0.05, a, t.height, { walk: true });
  }

  yield;
  // --- inside the track: columns, tyres, boards, arrows -----------------------------------------------------------------
  for (const [u, v] of [[15.5, 40.3], [27, 40.9], [14, 19.6], [33.5, 18.3], [24, 25.2], [50.9, 13.6], [37, 53.6], [14, 53.7]] as const) {
    const x = U(u);
    const z = V(v);
    if (clear(x, z) < THICK + 0.45) continue;
    skin.box(graphite, x - 0.33, x + 0.33, 1.25, H, z - 0.33, z + 0.33, 'xXzZ');
    skin.box(soot, x - 0.42, x + 0.42, -0.01, 1.25, z - 0.42, z + 0.42);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      kit.light(cool, x + dx * 0.336, (1.25 + H) / 2 - 0.3, z + dz * 0.336, dx ? 0.012 : 0.05, H - 2, dx ? 0.05 : 0.012);
      for (const k of [0, 1, 2]) kit.light(k % 2 ? orange : lime, x + dx * 0.424, 0.35 + k * 0.3, z + dz * 0.424, dx ? 0.008 : 0.84, 0.05, dx ? 0.84 : 0.008);
    }
    kit.solid(x - 0.42, x + 0.42, z - 0.42, z + 0.42, H);
    kit.shade(x - 0.42, x + 0.42, z - 0.42, z + 0.42, 1);
  }
  const stacks: { x: number; z: number; c: string; a: number; tall: number }[] = [];
  {
    const rnd = rng(9);
    const stack = (x: number, z: number, tall: number) => {
      if (clear(x, z) < THICK + 0.3 || inPit(x, z, -THICK - 0.3) || x < HALL.x0 + 0.34 || x > HALL.x1 - 0.34 || z < HALL.z0 + 0.34 || z > HALL.z1 - 0.34) return;
      if (x > TUNNEL.x0 - 0.5 && x < TUNNEL.x1 + 0.5 && z > TUNNEL.z0 - 0.4) return;
      if (stacks.some((s) => Math.hypot(s.x - x, s.z - z) < 0.6)) return;
      const c = rnd();
      stacks.push({ x, z, tall, a: rnd() * 6, c: c < 0.3 ? LIME : c < 0.55 ? ORANGE : c < 0.72 ? WHITE : '#2b2d33' });
    };
    // round the outside of every real corner (two deep where there's nothing else to stop you), and along the inside of it
    for (const b of BENDS) {
      if (b.turn < 0.7) continue;
      for (const row of b.turn > 1.9 ? [0, 1] : [0]) for (let s = b.from - 3; s < b.to + 4; s += 0.3) {
        const p = along(line, s, -b.way * (TRACK.half + THICK + 0.33 + row * 0.6));
        stack(p.x, p.z, 4);
      }
    }
    for (const b of BENDS) for (let s = b.from; s < b.to; s += 0.3) {
      const p = along(line, s, b.way * (TRACK.half + THICK + 0.33));
      stack(p.x, p.z, 3);
    }
  }
  for (const tall of [3, 4]) {
    const list = stacks.filter((s) => s.tall === tall);
    const m = new THREE.InstancedMesh(stackGeometry(high, tall), paintwork, list.length);
    const q = new THREE.Matrix4();
    const c = new THREE.Color();
    list.forEach((t, i) => {
      m.setMatrixAt(i, q.makeRotationY(t.a).setPosition(t.x, -0.01, t.z));
      m.setColorAt(i, c.set(t.c));
    });
    m.name = 'karts:tyres';
    m.computeBoundingSphere();
    group.add(m);
    trash.push(m);
  }
  {
    // boards on the barriers along the straights, leaning back, and the same picture on the pit wall's side
    const map = boardTexture(high ? 1024 : 512);
    const mat = own(new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.22 }), 'boards');
    const parts: THREE.BufferGeometry[] = [];
    let n = 0;
    for (const [s, side] of [[8, -1], [48, -1], [97, 1], [97, -1], [116, 1], [190, 1], [224, -1], [224, 1], [274, -1], [281, -1], [2.5, -1], [155, -1]] as const) {
      const p = along(line, s, side * (TRACK.half + THICK * 0.62));
      if (p.x > TUNNEL.x0 - 2.2 && p.x < TUNNEL.x1 + 2.2 && p.z > TUNNEL.z0 - 1) continue;
      const ry = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const at = put(p.x, 0.98, p.z, ry, -0.12);
      const g = new THREE.PlaneGeometry(4, 0.8).applyMatrix4(at).toNonIndexed();
      const u = g.getAttribute('uv') as THREE.BufferAttribute;
      const k = n++ % BOARDS.length;
      for (let i = 0; i < u.count; i++) u.setY(i, 1 - (k + 1 - u.getY(i)) / BOARDS.length);
      parts.push(g);
      const rear = new THREE.PlaneGeometry(4, 0.8).applyMatrix4(at.clone().multiply(put(0, 0, -0.038, Math.PI))).toNonIndexed();
      const ru = rear.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < ru.count; i++) ru.setY(i, 1 - (k + 1 - ru.getY(i)) / BOARDS.length);
      parts.push(rear);
      const back = new THREE.BoxGeometry(4.06, 0.86, 0.03);
      skin.add(back, ink, put(p.x, 0.98, p.z, ry, -0.12).multiply(put(0, 0, -0.019)));
      back.dispose();
      for (const o of [-1.5, 1.5]) {
        const leg = new THREE.BoxGeometry(0.05, 0.3, 0.05);
        skin.add(leg, steel, put(p.x, 0.62, p.z, ry).multiply(put(o, 0, -0.03)));
        leg.dispose();
      }
    }
    // low ones between the pit lane's barriers and the lobby's corners: nobody strolls in behind the barriers
    for (const [ax, az, bx, bz, n] of [[65.48, 16.62, 66.8, 14.2, 1], [65.4, 46.8, 66.8, 52.8, 2]] as const) {
      const len = Math.hypot(bx - ax, bz - az);
      const way = bz > az ? 1 : -1;
      const ry = Math.atan2(((bz - az) / len) * way, (-(bx - ax) / len) * way);
      const at = (t: number) => ({ x: U(ax + (bx - ax) * t), z: V(az + (bz - az) * t) });
      for (let i = 0; i <= n; i++) kit.cylinder('steel', at(i / n).x, at(i / n).z, 0.035, 0, 0.94, high ? 10 : 6);
      for (let i = 0; i < n; i++) {
        const m = at((i + 0.5) / n);
        const w = len / n - 0.16;
        const back = new THREE.BoxGeometry(w + 0.05, w / 5 + 0.05, 0.03);
        skin.add(back, ink, put(m.x, 0.58, m.z, ry));
        back.dispose();
        const rail = new THREE.BoxGeometry(w + 0.12, 0.03, 0.03);
        skin.add(rail, steel, put(m.x, 0.91, m.z, ry));
        rail.dispose();
        for (const side of [1, -1] as const) {
          const k = i ? 0 : 7;
          const g = new THREE.PlaneGeometry(w, w / 5).applyMatrix4(put(m.x, 0.58, m.z, ry).multiply(put(0, 0, side * 0.018, side > 0 ? 0 : Math.PI))).toNonIndexed();
          const t = g.getAttribute('uv') as THREE.BufferAttribute;
          for (let j = 0; j < t.count; j++) t.setY(j, 1 - (k + 1 - t.getY(j)) / BOARDS.length);
          parts.push(g);
        }
      }
      const m = at(0.5);
      col.box(m.x, m.z, len + 0.1, 0.16, ry, 1, { cam: false });
    }
    // and the same on banners hung from the trusses, upright
    for (const [u, v, k] of [[15.9, 41.6, 0], [34.7, 16, 5], [25.3, 27.6, 2], [44.1, 15.2, 4], [34.7, 51.6, 6], [15.9, 52, 3], [44.1, 48, 7], [15.9, 15.5, 1]] as const) {
      const x = U(u);
      const z = V(v);
      for (const s of [1, -1] as const) {
        const g = new THREE.PlaneGeometry(2.6, 0.52).applyMatrix4(put(x, 4.42, z + s * 0.012, s > 0 ? 0 : Math.PI).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2))).toNonIndexed();
        const t = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < t.count; i++) t.setY(i, 1 - (k + 1 - t.getY(i)) / BOARDS.length);
        parts.push(g);
      }
      for (const y of [5.74, 3.1]) skin.box(steel, x - 0.3, x + 0.3, y - 0.02, y + 0.02, z - 0.02, z + 0.02);
      for (const o of [-0.2, 0.2]) skin.box(steel, x + o - 0.006, x + o + 0.006, 5.74, H - 0.6, z - 0.006, z + 0.006);
    }
    mesh(merge(parts), mat, 'boards');
    trash.push(map);
  }
  // the arrow boards round the outside of each corner, their chevrons running the way it goes
  const arrowMap = arrowTexture(high ? 256 : 128);
  const arrowMat = own(new THREE.MeshBasicMaterial({ map: arrowMap }), 'arrows');
  arrowMat.color.copy(hdr('#ff7a1c', 1.9));
  {
    const parts: THREE.BufferGeometry[] = [];
    for (const b of BENDS) {
      if (b.turn < 1) continue;
      const n = b.turn > 2 ? 4 : 2;
      for (let i = 0; i < n; i++) {
        const s = b.from + 1 + ((b.to - b.from - 2) * (i + 0.5)) / n;
        const p = along(line, s, -b.way * (TRACK.half + 0.26));
        // (square to the way they come at it: a little back from facing straight across)
        const ry = p.yaw + b.way * (Math.PI / 2 + 0.42);
        const g = new THREE.PlaneGeometry(1.9, 0.62).applyMatrix4(put(p.x, 1.02, p.z, ry)).toNonIndexed();
        const u = g.getAttribute('uv') as THREE.BufferAttribute;
        for (let k = 0; k < u.count; k++) u.setX(k, (b.way > 0 ? 1 - u.getX(k) : u.getX(k)) * 1.5);
        parts.push(g);
        const back = new THREE.BoxGeometry(2, 0.72, 0.06);
        skin.add(back, soot, put(p.x, 1.02, p.z, ry).multiply(put(0, 0, -0.034)));
        back.dispose();
        for (const o of [-0.7, 0.7]) {
          const leg = new THREE.BoxGeometry(0.05, 0.2, 0.05);
          skin.add(leg, steel, put(p.x, 0.58, p.z, ry).multiply(put(o, 0, -0.03)));
          leg.dispose();
        }
      }
    }
    mesh(merge(parts), arrowMat, 'arrows');
  }

  yield;
  // --- the gantry over the line, with the lights and the lap board ----------------------------------------------------------
  const lap = new LapBoard(high ? 1024 : 512);
  lap.draw('THE SPEEDWAY', 'Free to drive', [
    { place: 0, name: 'Walk up to a kart', text: 'Press E', tint: LIME },
    { place: 0, name: 'Free laps, as many as you like', text: 'Any time', tint: WHITE },
    { place: 0, name: 'Race Roxy, Dash and Otis', text: '3 laps', tint: ORANGE },
  ]);
  const screens: THREE.BufferGeometry[] = [];
  const screen = (x: number, y: number, z: number, ry: number, w: number) => {
    screens.push(new THREE.PlaneGeometry(w, w / 2).applyMatrix4(put(x, y, z, ry)).toNonIndexed());
    const back = new THREE.BoxGeometry(w + 0.12, w / 2 + 0.12, 0.1);
    skin.add(back, soot, put(x, y, z, ry).multiply(put(0, 0, -0.054)));
    back.dispose();
  };
  const GANTRY = { z: V(35), x0: U(53.22), x1: U(61.07), y: 3.72 } as const;
  // the start lights, left to right as the grid sees them, the upper row and then the lower
  const LIGHTS = [GANTRY.y - 0.235, GANTRY.y - 0.475].flatMap((y) => [2, 1, 0, -1, -2].map((i) => ({ x: U(57) + i * 0.62, y, z: GANTRY.z - 0.113 })));
  {
    const { z, x0, x1, y } = GANTRY;
    for (const x of [x0, x1]) {
      const foot = x === x1 ? PIT_WALL.height : 0.525;
      for (const [dx, dz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const) skin.box(steel, x + dx - 0.025, x + dx + 0.025, foot, y + 0.34, z + dz - 0.025, z + dz + 0.025, 'yY');
      for (let k = 0; k < 7; k++) for (const s of [-1, 1] as const) {
        const g = new THREE.BoxGeometry(0.022, 0.5, 0.022);
        skin.add(g, steel, put(x + s * 0.13, foot + 0.25 + k * ((y - foot) / 7.2), z, 0, (k % 2 ? 1 : -1) * 0.53));
        skin.add(g, steel, put(x, foot + 0.25 + k * ((y - foot) / 7.2), z + s * 0.13, 0, 0, (k % 2 ? 1 : -1) * 0.53));
        g.dispose();
      }
    }
    for (const dy of [0, 0.34]) for (const dz of [-0.15, 0.15]) skin.box(steel, x0 - 0.16, x1 + 0.16, y + dy - 0.028, y + dy + 0.028, z + dz - 0.028, z + dz + 0.028);
    for (let k = 0; k < 20; k++) for (const s of [-1, 1] as const) {
      const g = new THREE.BoxGeometry(0.022, 0.5, 0.022);
      skin.add(g, steel, put(x0 + 0.2 + k * 0.392, y + 0.17, z + s * 0.15, 0, 0, (k % 2 ? 1 : -1) * 0.84));
      g.dispose();
    }
    kit.light(lime, (x0 + x1) / 2, y - 0.04, z - 0.15, x1 - x0, 0.02, 0.03);
    kit.light(lime, (x0 + x1) / 2, y - 0.04, z + 0.15, x1 - x0, 0.02, 0.03);
    screen(U(57), y + 0.95, z - 0.06, Math.PI, 2.3);
    screen(U(57), y + 0.95, z + 0.06, 0, 2.3);
    // the lights' boxes, five in a row under it
    for (let i = 0; i < 5; i++) {
      const x = U(57) + (i - 2) * 0.62;
      skin.box(soot, x - 0.24, x + 0.24, y - 0.62, y - 0.09, z - 0.11, z + 0.11);
      skin.box(ink, x - 0.02, x + 0.02, y - 0.09, y, z - 0.02, z + 0.02);
    }
  }

  yield;
  // --- the lobby ------------------------------------------------------------------------------------------------------------
  const B = LOBBY;
  const top = B.height;
  const rubberMap = rubberFloor(high ? 1024 : 512);
  {
    const mat = own(new THREE.MeshLambertMaterial({ map: rubberMap }), 'lobby-floor');
    const g = merge([
      [U(68.75), B.x1, B.z0, B.z1],
      // (beside the bays, where the pit lane's barrier stands off from the lobby)
      [B.x0, U(68.75), B.z0, BAYS.z0 + 0.2],
      [B.x0, U(68.75), BAYS.z0 + 9 * BAYS.pitch - 0.2, B.z1],
    ].map(([x0, x1, z0, z1]) => {
      const q = new THREE.PlaneGeometry(x1! - x0!, z1! - z0!).rotateX(-Math.PI / 2).translate((x0! + x1!) / 2, -0.008, (z0! + z1!) / 2);
      const u = q.getAttribute('uv') as THREE.BufferAttribute;
      const p = q.getAttribute('position');
      for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
      return q.toNonIndexed();
    }));
    mesh(g, mat, 'lobby-floor');
  }
  const span = bankSpan(LIFTS.karts.cars);
  const bz = LIFTS.karts.z / 100;
  const room = (x0: number, x1: number, z0: number, z1: number) => {
    skin.box(graphite, x0, x1, -0.1, top, z0, z1);
    kit.solid(x0, x1, z0, z1, top);
  };
  room(B.x0 + T, B.x1 + 0.25, B.z0 - 0.25, B.z0);
  room(B.x0 + T, B.x1 + 0.25, B.z1, B.z1 + 0.25);
  room(B.x1, B.x1 + 0.25, B.z0, bz - span / 2);
  room(B.x1, B.x1 + 0.25, bz + span / 2, B.z1);
  const bank = new Bank(LIFTS.karts, kit.batch, kit.glow, mats, col, { height: top, clad: 'steel', trim: 'chrome', door: 'lift-door' }, panelTexture('karts'));
  group.add(bank.group);
  skin.box(soot, B.x0 + T, B.x1 + 2.2, top, top + 0.1, B.z0 - 0.25, B.z1 + 0.25, 'Y');

  const extras = lobby(kit, group, high, { lime, orange, cool, screen, pane, paintwork });

  mesh(merge(panes), wallMat, 'walls');
  {
    const mat = own(new THREE.MeshBasicMaterial({ map: lap.texture }), 'lap-board');
    mat.color.setScalar(1.25);
    mesh(merge(screens), mat, 'screens');
  }

  yield;
  // --- the words in neon -------------------------------------------------------------------------------------------------------
  const words: NeonWord[] = [
    { text: 'The Speedway', color: LIME, x: B.x1 - 0.06, y: 3.72, z: bz, h: 0.5, ry: -Math.PI / 2 },
    { text: 'THE SPEEDWAY', color: LIME, x: HALL.x1 - 0.06, y: 5.5, z: bz, h: 0.95, ry: -Math.PI / 2, font: '800 italic @px Kanit, Rubik, sans-serif' },
    { text: 'DRIVE', color: ORANGE, x: U(68.9), y: 4.15, z: bz, h: 0.42, ry: Math.PI / 2, font: '800 italic @px Kanit, Rubik, sans-serif' },
  ];
  group.add(neon(words));
  kit.lamp({ x: B.x1 - 0.6, y: 3.6, z: bz, color: LIME, k: 2.2, reach: 4.5, in: 'lobby' });

  const records = new RecordWall('kart', 'FASTEST LAPS', LIME, { x: B.x1 - 0.045, y: 1.98, z: V(26.4), ry: -Math.PI / 2, w: 3.4 }, ['#08090b', '#16191e']);
  group.add(records.mesh);
  skin.box(steel, B.x1 - 0.04, B.x1, 0.87, 3.09, V(26.4) - 1.76, V(26.4) + 1.76);

  yield;
  // --- the karts ------------------------------------------------------------------------------------------------------------------
  const fleet = new Fleet([...Array.from({ length: KARTS + 3 }, (_, i) => i + 1), 14], 14, quality, null);
  group.add(fleet.group);
  trash.push(fleet);
  for (let n = 1; n <= KARTS; n++) fleet.put(n - 1, { ...bayOf(n), steer: 0, roll: n * 0.31 });
  for (let i = 0; i < 3; i++) fleet.put(KARTS + i, { ...housePark(i), steer: 0, roll: i });
  fleet.put(KARTS + 3, extras.stand);
  fleet.flush();

  const overhead = (x: number, z: number) => (x > HALL.x1 ? top - 0.5 : x > TUNNEL.x0 - 0.2 && x < TUNNEL.x1 + 0.2 && z > TUNNEL.z0 ? TUNNEL.height - 0.3 : RIBBON - 0.25);
  let flow = 0;
  return finishFloor({
    id: 'karts',
    kit,
    group,
    bank,
    quality,
    site: { x0: HALL.x0 - 0.5, x1: B.x1 + 2.2, z0: HALL.z0 - 0.5, z1: HALL.z1 + 0.5 },
    regions: [
      { id: 'hall', x0: HALL.x0, x1: HALL.x1, z0: HALL.z0, z1: HALL.z1, even: { color: '#8d9cb8', k: 0.34, y: 5 } },
      { id: 'tunnel', x0: TUNNEL.x0, x1: TUNNEL.x1, z0: V(56.5), z1: V(64.5) },
      { id: 'lobby', x0: B.x0 + 0.001, x1: B.x1, z0: B.z0, z1: B.z1, even: { color: '#aab4c8', k: 0.4, y: 4 } },
    ],
    sky: { inside: sky('#aeb9cf', '#4b5058', 0.85, '#f2f6ff', 0.4), outside: sky('#aeb9cf', '#4b5058', 0.85, '#f2f6ff', 0.4) },
    plan: {
      title: 'The Speedway',
      view: { x0: U(0), x1: U(86), z0: V(0), z1: V(66) },
      size: 2.2,
      mark: 1.6,
      parts: [
        trackPart(),
        { id: 'tunnel', name: 'Tunnel', about: 'Flat out', area: { x0: TUNNEL.x0, x1: TUNNEL.x1, z0: TUNNEL.z0, z1: TUNNEL.z1 }, tint: '#5a6a22' },
        { id: 'pits', name: 'Pit Lane', about: 'Walk up to a kart and press E', area: { x0: U(61.65), x1: U(68.6), z0: V(18), z1: V(46) }, tint: '#4a505c' },
        { id: 'lobby', name: 'Lobby', about: 'Race control, the stand, and the elevators', area: { x0: U(68.75), x1: B.x1, z0: B.z0, z1: B.z1 }, tint: '#333944' },
      ],
    },
    groundAt: extras.groundAt,
    ceilingAt: overhead,
    games: (host) => [new Karts(host, group, col, fleet, lap, records, overhead, LIGHTS, extras.stand, quality), new Staff(host, group, col, extras.clerks, 'karts-staff', 61)],
    tick(dt, calm) {
      flow = (flow + dt * (calm ? 0.25 : 0.9)) % 1;
      arrowMap.offset.x = -flow * 0.5;
    },
    own: [trackMap, wallMap, rubberMap, arrowMap, lap.texture, ...trash],
  });
}

/** The track as the map draws it. */
function trackPart() {
  const n = Math.round(TRACK.length / 2);
  const line = Array.from({ length: n }, (_, i) => {
    const p = along(TRACK.line, (i * TRACK.length) / n);
    return [p.x, p.z] as [number, number];
  });
  const xs = line.map(([x]) => x);
  const zs = line.map(([, z]) => z);
  const area = { x0: Math.min(...xs) - 2.6, x1: Math.max(...xs) + 2.6, z0: Math.min(...zs) - 2.6, z1: Math.max(...zs) + 2.6 };
  return { id: 'track', name: 'Track', about: `${Math.round(TRACK.length)} meters, thirteen corners and a tunnel`, area, tint: '#5c626e', way: { line, wide: 5.2, at: [U(20), V(40.6)] as [number, number] } };
}

/** Geometries with the same attributes as one. */
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = ['position', 'normal', 'uv', 'color'].filter((n) => parts[0]!.getAttribute(n));
  const data = new Map<string, number[]>(names.map((n) => [n, []]));
  const index: number[] = [];
  let base = 0;
  for (const g of parts) {
    for (const n of names) for (const v of g.getAttribute(n).array) data.get(n)!.push(v);
    const count = g.getAttribute('position').count;
    if (g.index) for (const i of g.index.array) index.push(base + i);
    else for (let i = 0; i < count; i++) index.push(base + i);
    base += count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const n of names) out.setAttribute(n, new THREE.Float32BufferAttribute(data.get(n)!, parts[0]!.getAttribute(n).itemSize));
  out.setIndex(index);
  return out;
}

interface Glows {
  paintwork: THREE.Material;
  pane: (ax: number, az: number, bx: number, bz: number, y0: number, y1: number, from: number, tall?: number) => void;
  lime: THREE.Color;
  orange: THREE.Color;
  cool: THREE.Color;
  screen: (x: number, y: number, z: number, ry: number, w: number) => void;
}

/** What's in the lobby: race control, the stand, the helmets, the workshop. */
function lobby(kit: Kit, group: THREE.Group, high: boolean, c: Glows) {
  const skin = kit.skin!;
  const B = LOBBY;
  const put = (x: number, y: number, z: number, ry = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));

  // the ceiling: dark fins across the room, and long lines of light hung under them
  for (let i = 0; i < 34; i++) {
    const z = B.z0 + 0.7 + i * 1.135;
    skin.box({ of: 'plain', tint: '#30343c', rough: 0.7, lit: [0.13, 0.14, 0.16] }, B.x0 + 0.24, B.x1 - 0.02, B.height - 0.3, B.height - 0.001, z - 0.03, z + 0.03, 'xXY');
  }
  for (const [u, v, w, d] of [[70.6, 33.5, 0.42, 34], [77.4, 33.5, 0.42, 34], [74, 22.4, 0.16, 12], [74, 44.6, 0.16, 12], [81, 43, 0.16, 12], [81, 21, 0.16, 11]] as const) {
    const x = U(u);
    const z = V(v);
    skin.box(ink, x - w / 2 - 0.03, x + w / 2 + 0.03, B.height - 0.4, B.height - 0.304, z - d / 2 - 0.03, z + d / 2 + 0.03);
    kit.light(c.cool, x, B.height - 0.402, z, w, 0.008, d);
    const n = Math.round(d / 2.6);
    for (let i = 0; i < n; i++) kit.lamp({ x, y: B.height - 0.42, z: z - d / 2 + ((i + 0.5) * d) / n, color: '#eef3ff', k: w > 0.3 ? 8 : 4.6, reach: 6.4, in: 'lobby' });
  }
  // the pictures on its walls: the same two, in this room's size
  {
    const H = B.height;
    const E = 0.012;
    c.pane(B.x0 + 0.2, B.z0 + E, B.x1, B.z0 + E, 0, H, 23.8);
    c.pane(B.x1 - E, B.z0, B.x1 - E, V(33) - bankSpan(LIFTS.karts.cars) / 2, 0, H, 24.8 + 20.9 - 17.2);
    c.pane(B.x1 - E, V(33) + bankSpan(LIFTS.karts.cars) / 2, B.x1 - E, B.z1, 0, H, 4.5);
    c.pane(B.x1, B.z1 - E, B.x0 + 0.2, B.z1 - E, 0, H, 22);
  }

  // the floor's stripes: from the elevators out to the karts, like a pit box
  for (const [v, w, look] of [[30.2, 0.5, limeV], [31, 0.18, white], [35.6, 0.18, white], [36.1, 0.5, orangeV]] as const) skin.quad(look, [U(68.8), -0.004, V(v)], [U(68.8), -0.004, V(v + w)], [U(82.95), -0.004, V(v + w)], [U(82.95), -0.004, V(v)]);
  for (let i = 0; i < 6; i++) {
    const x = U(80.6 - i * 1.9);
    for (const s of [1, -1] as const) {
      const z = V(33.35);
      const q: [number, number, number][] = [[x - 0.8, -0.004, z], [x, -0.004, z + s * 0.8], [x + 0.45, -0.004, z + s * 0.8], [x - 0.35, -0.004, z]];
      if (s > 0) skin.quad(white, q[0]!, q[1]!, q[2]!, q[3]!);
      else skin.quad(white, q[0]!, q[3]!, q[2]!, q[1]!);
    }
  }

  // the stands either side of the way through: three rows, a stair up the middle, their backs to the lobby
  const ROW = 0.9;
  const RISE = 0.4;
  const STAND_X = U(72.4);
  const STANDS = [
    { z0: V(17.6), z1: V(27.4) },
    { z0: V(39.4), z1: V(49.2) },
  ] as const;
  let seat = 0;
  for (const s of STANDS) {
    const mid = (s.z0 + s.z1) / 2;
    const end = STAND_X + 3 * ROW;
    for (let r = 0; r < 3; r++) {
      const x0 = STAND_X + r * ROW;
      const h = r * RISE;
      if (r) {
        skin.box(graphite, x0, end, h - RISE - 0.01, h, s.z0, s.z1, 'y');
        kit.light(r % 2 ? c.lime : c.orange, x0 - 0.004, h - 0.05, mid, 0.008, 0.02, s.z1 - s.z0 - 0.06);
        skin.box(slate, x0, x0 + 0.44, h - 0.2, h - 0.2 + 0.001, mid - 0.6, mid + 0.6);
        skin.box(white, x0 - 0.45, x0, h - RISE, h - 0.2, mid - 0.6, mid + 0.6);
      }
      for (const [a, b] of [[s.z0 + 0.1, mid - 0.68], [mid + 0.68, s.z1 - 0.1]] as const) {
        const cx = x0 + 0.68;
        skin.box(ink, cx - 0.1, cx + 0.12, h, h + 0.36, a + 0.2, b - 0.2);
        skin.box(r % 2 ? white : limeV, cx - 0.2, cx + 0.2, h + 0.36, h + 0.43, a, b);
        kit.solid(cx - 0.2, cx + 0.2, a, b, h + 0.43, { cam: false });
        const n = Math.floor((b - a) / 0.72);
        for (let i = 0; i < n; i++) kit.seat({ id: `karts.seat.${++seat}`, x: cx, z: a + ((i + 0.5) * (b - a)) / n, yaw: -Math.PI / 2, top: 0.43, kind: 'bench' });
      }
    }
    // the back of it: a wall with a rail of light
    skin.box(graphite, end, end + 0.12, 0, 2.05, s.z0, s.z1);
    skin.box(orangeV, end + 0.12, end + 0.135, 0.9, 1.3, s.z0, s.z1);
    skin.box(white, end + 0.12, end + 0.135, 0.8, 0.84, s.z0, s.z1);
    kit.light(c.cool, end + 0.06, 2.07, mid, 0.05, 0.03, s.z1 - s.z0 - 0.1);
    for (const z of [s.z0, s.z1]) {
      const d = z === s.z0 ? 1 : -1;
      // the ends: a side panel cut to the steps
      if (d > 0) skin.quad(slate, [STAND_X + 0.5, 0, z - 0.02], [end, 0, z - 0.02], [end, 1.75, z - 0.02], [STAND_X + 0.9, 0.95, z - 0.02]);
      else skin.quad(slate, [end, 0, z + 0.02], [STAND_X + 0.5, 0, z + 0.02], [STAND_X + 0.9, 0.95, z + 0.02], [end, 1.75, z + 0.02]);
      kit.solid(STAND_X + 0.5, end, z - 0.06, z + 0.06, 1.2, { cam: false });
    }
    kit.solid(end, end + 0.14, s.z0, s.z1, 2.1);
    kit.shade(STAND_X + 0.5, end + 0.12, s.z0, s.z1, 1);
  }
  const groundAt = (x: number, z: number): number => {
    for (const s of STANDS) {
      if (z < s.z0 || z > s.z1) continue;
      const o = x - STAND_X;
      if (o < 0 || o > 3 * ROW) return 0;
      const r = Math.floor(o / ROW);
      const stair = Math.abs(z - (s.z0 + s.z1) / 2) < 0.62;
      // (on the stair each row has a half step at its front edge)
      if (stair && r < 2 && o - r * ROW > ROW - 0.45) return r * RISE + RISE / 2;
      return r * RISE;
    }
    return 0;
  };

  // race control: a long desk with a glowing front, screens, and helmets on the wall behind
  const D = { x0: U(79.3), x1: U(79.95), z0: V(38.6), z1: V(46.4) };
  skin.box(soot, D.x0 + 0.1, D.x1, 0, 0.1, D.z0, D.z1);
  skin.box(ink, D.x0 + 0.04, D.x1, 0.1, 1.02, D.z0, D.z1);
  for (let i = 0; i < 13; i++) {
    const z = D.z0 + 0.3 + i * 0.6;
    skin.quad(i % 3 === 0 ? limeV : i % 3 === 1 ? graphite : white, [D.x0 + 0.03, 0.16, z - 0.28], [D.x0 + 0.03, 0.16, z + 0.02], [D.x0 + 0.03, 0.96, z + 0.28], [D.x0 + 0.03, 0.96, z - 0.02]);
  }
  skin.box(white, D.x0 - 0.06, D.x1 + 0.04, 1.02, 1.07, D.z0 - 0.06, D.z1 + 0.06);
  kit.light(c.lime, D.x0 - 0.02, 1.0, (D.z0 + D.z1) / 2, 0.02, 0.016, D.z1 - D.z0);
  kit.light(c.lime, D.x0 + 0.06, 0.05, (D.z0 + D.z1) / 2, 0.02, 0.02, D.z1 - D.z0);
  kit.solid(D.x0 - 0.06, D.x1 + 0.04, D.z0 - 0.06, D.z1 + 0.06, 1.1);
  kit.shade(D.x0, D.x1, D.z0, D.z1, 1);
  for (const z of [D.z0 + 1.1, D.z1 - 1.1]) {
    const g = new THREE.BoxGeometry(0.03, 0.34, 0.56);
    skin.add(g, soot, put(D.x0 + 0.36, 1.33, z, 0.12));
    g.dispose();
    skin.box(ink, D.x0 + 0.34, D.x0 + 0.4, 1.07, 1.2, z - 0.05, z + 0.05);
    kit.light(hdr('#7fd0ff', 0.9), D.x0 + 0.38, 1.33, z, 0.004, 0.28, 0.5, 0.12);
  }

  // behind it: the lap board once more, and a cupboard under it
  c.screen(B.x1 - 0.12, 2.5, V(42.5), -Math.PI / 2, 3.4);
  skin.box(ink, B.x1 - 0.5, B.x1 - 0.014, 0, 0.9, V(39.2), V(45.8));
  skin.box(white, B.x1 - 0.53, B.x1 - 0.014, 0.9, 0.94, V(39.1), V(45.9));
  for (let i = 0; i < 8; i++) skin.box(i % 3 ? graphite : limeV, B.x1 - 0.515, B.x1 - 0.5, 0.08, 0.84, V(39.27 + i * 0.815), V(39.99 + i * 0.815));
  kit.solid(B.x1 - 0.53, B.x1, V(39.1), V(45.9), 0.95);

  // the podium, by the record wall: second, first, third
  {
    const x0 = U(81.75);
    const seven = ['', 'bc', 'abged', 'abgcd'];
    for (const [v, n, h] of [[20, 2, 0.42], [21.15, 1, 0.62], [22.3, 3, 0.26]] as const) {
      const a = V(v - 0.56);
      const b = V(v + 0.56);
      skin.box(graphite, x0, B.x1 - 0.014, 0, h - 0.05, a, b);
      skin.box(n === 1 ? limeV : white, x0 - 0.02, B.x1 - 0.014, h - 0.05, h, a - 0.015, b + 0.015);
      kit.solid(x0 - 0.02, B.x1, a, b, h, { walk: true });
      // the number, in bars
      const s = Math.min(0.085, (h - 0.1) / 4.4);
      const mid = V(v);
      const y = (h - 0.05) / 2;
      const bars: Record<string, [number, number, number, number]> = { a: [0, 1, 1, 0.16], b: [0.5, 0.5, 0.16, 1], c: [0.5, -0.5, 0.16, 1], d: [0, -1, 1, 0.16], e: [-0.5, -0.5, 0.16, 1], g: [0, 0, 1, 0.16] };
      for (const k of seven[n]!) {
        const [dz, dy, w, t] = bars[k]!;
        skin.box(n === 1 ? limeV : orangeV, x0 - 0.012, x0, y + (dy * 1.7 - t * 0.9) * s, y + (dy * 1.7 + t * 0.9) * s, mid + (dz * 2 - w) * s, mid + (dz * 2 + w) * s);
      }
    }
  }
  // two long padded benches in the middle, to put your helmet on at
  for (const v of [24.2, 47.6]) {
    const x = U(78.3);
    const z = V(v);
    skin.box(ink, x - 0.2, x + 0.2, 0, 0.34, z - 1.1, z + 1.1);
    const pad = high ? new RoundedBoxGeometry(0.62, 0.12, 2.7, 2, 0.05) : new THREE.BoxGeometry(0.62, 0.12, 2.7);
    skin.add(pad, v < 30 ? limeV : orangeV, put(x, 0.4, z));
    pad.dispose();
    kit.light(c.cool, x, 0.05, z, 0.42, 0.02, 2.22);
    kit.solid(x - 0.31, x + 0.31, z - 1.35, z + 1.35, 0.46, { cam: false });
    kit.shade(x - 0.3, x + 0.3, z - 1.35, z + 1.35, 1);
    for (const o of [-0.85, 0, 0.85]) for (const s of [-1, 1] as const) kit.seat({ id: `karts.bench.${++seat}`, x: x + s * 0.14, z: z + o, yaw: (s * Math.PI) / 2, top: 0.46, kind: 'bench' });
  }

  // the helmets: a wall of them, to pick from
  const shelf = { z: B.z1, x0: U(71.2), x1: U(81.6) };
  skin.box(ink, shelf.x0 - 0.1, shelf.x1 + 0.1, 0.35, 3.1, shelf.z - 0.05, shelf.z, 'Z');
  const heads: [number, number, number, string][] = [];
  const inks = ['#eef1f4', LIME, '#1b1e24', ORANGE, '#1f7dff', '#eef1f4', '#e8262f', '#8f96a1'];
  for (let r = 0; r < 5; r++) {
    const y = 0.5 + r * 0.52;
    skin.box(white, shelf.x0, shelf.x1, y - 0.03, y, shelf.z - 0.42, shelf.z - 0.05);
    kit.light(c.cool, (shelf.x0 + shelf.x1) / 2, y - 0.036, shelf.z - 0.4, shelf.x1 - shelf.x0 - 0.1, 0.01, 0.014);
    if (r < 4) for (let i = 0; i < 24; i++) heads.push([shelf.x0 + 0.24 + i * 0.431, y + 0.123, shelf.z - 0.235, inks[(i * 5 + r * 3 + (i >> 2)) % inks.length]!]);
  }
  for (const x of [shelf.x0 - 0.06, shelf.x1 + 0.06]) skin.box(graphite, x - 0.06, x + 0.06, 0, 3.1, shelf.z - 0.46, shelf.z);
  kit.solid(shelf.x0 - 0.12, shelf.x1 + 0.12, shelf.z - 0.46, shelf.z, 3.1);
  {
    const rack = new THREE.InstancedMesh(helmetGeometry(false, !high), c.paintwork, heads.length);
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    heads.forEach(([x, y, z, k], i) => {
      rack.setMatrixAt(i, m.makeRotationY(Math.PI + Math.sin(i * 2.7) * 0.35).setPosition(x, y, z));
      rack.setColorAt(i, col.set(k));
    });
    rack.name = 'karts:rack';
    rack.computeBoundingSphere();
    group.add(rack);
  }

  // the workshop, in the corner: a kart up on a stand, a bench with a board of tools, tyres on a rail
  const W = { x: U(79.2), z: V(18.1) };
  for (const s of [-1, 1] as const) {
    skin.box(steel, W.x - 0.55, W.x + 0.55, 0, 0.04, W.z + s * 0.38 - 0.04, W.z + s * 0.38 + 0.04);
    for (const o of [-0.35, 0.35]) skin.box(steel, W.x + o - 0.025, W.x + o + 0.025, 0.04, 0.62, W.z + s * 0.38 - 0.025, W.z + s * 0.38 + 0.025);
    skin.box(orangeV, W.x - 0.5, W.x + 0.5, 0.62, 0.66, W.z + s * 0.38 - 0.03, W.z + s * 0.38 + 0.03);
  }
  skin.box(steel, W.x - 0.02, W.x + 0.02, 0.3, 0.34, W.z - 0.38, W.z + 0.38);
  kit.solid(W.x - 1, W.x + 1, W.z - 0.7, W.z + 0.7, 1.4);
  kit.shade(W.x - 0.9, W.x + 0.9, W.z - 0.6, W.z + 0.6, 0.6, true);
  const N = B.z0;
  skin.box(ink, U(75.4), U(82.4), 0, 0.86, N, N + 0.62);
  skin.box(steel, U(75.35), U(82.45), 0.86, 0.9, N, N + 0.66);
  for (let i = 0; i < 10; i++) for (let r = 0; r < 3; r++) skin.box(r === 2 ? orangeV : graphite, U(75.46 + i * 0.694), U(76.04 + i * 0.694), 0.1 + r * 0.25, 0.32 + r * 0.25, N + 0.62, N + 0.635);
  kit.solid(U(75.35), U(82.45), N, N + 0.66, 0.95);
  skin.box(slate, U(75.6), U(82.2), 1.15, 2.5, N, N + 0.03);
  {
    // the tools' outlines on the board: spanners by size, a saw, hammers
    const rnd = rng(3);
    for (let i = 0; i < 26; i++) {
      const x = U(75.9 + i * 0.24);
      const len = 0.16 + ((i * 7) % 5) * 0.045;
      const y = 2.3 - (i % 2) * 0.55;
      skin.box(i % 5 ? steel : orangeV, x - 0.012, x + 0.012, y - len, y, N + 0.032, N + 0.045);
      if (rnd() < 0.8) skin.box(steel, x - 0.03, x + 0.03, y - 0.005, y + 0.04, N + 0.032, N + 0.046);
    }
    kit.light(c.cool, U(78.9), 2.56, N + 0.14, 6, 0.03, 0.05);
    for (let i = 0; i < 4; i++) kit.lamp({ x: U(76.6 + i * 1.6), y: 2.5, z: N + 0.5, color: '#eef3ff', k: 1.3, reach: 2.6, in: 'lobby' });
  }

  // the lap board again, high over the bays, for whoever is watching
  for (const v of [22.5, 44.3]) {
    c.screen(U(69.1), 3.3, V(v), Math.PI / 2, 2.9);
    c.screen(U(68.88), 3.3, V(v), -Math.PI / 2, 2.9);
  }

  return {
    groundAt,
    stand: { x: W.x, z: W.z, yaw: Math.PI / 2 + 0.0001, steer: 0.25, roll: 0, hop: 0.605 },
    clerks: [
      {
        role: 'waiter' as const,
        as: 'Race control',
        x: U(80.75),
        z: V(42.5),
        yaw: -Math.PI / 2,
        talk: {
          label: 'Ask about driving',
          x: U(78.6),
          z: V(42.5),
          r: 1.5,
          lines: [
            'Walk up to any kart and press E. They’re free, and nobody keeps count of the dents.',
            'Brake in a straight line, turn in late, and get back on the power early.',
            'The lights on the barriers tell you where you are: lime, then orange, then white.',
            'Your best lap goes up on the wall. Cut a corner and it doesn’t count.',
            'Want a race? Get in a kart and line up. Roxy, Dash and Otis are always ready.',
          ],
        },
      },
    ],
  };
}
