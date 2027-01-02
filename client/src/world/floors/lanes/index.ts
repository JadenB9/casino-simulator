// 2.2: Lucky Lanes, the sixth floor: eight bowling lanes under a night-sky board, billiards in the
// north wing, the arcade in the south one, shoes and snacks along the wall the elevators are in.
// Cosmic bowling: a midnight room, pale maple shining under it, neon in pink and cyan. Where the
// lanes and tables stand is shared with the floor server (shared/src/play/places.ts); what happens
// on them is in bowling.ts here and in play/billiards/.

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import type { Quality } from '../../../render/engine3d.ts';
import type { Mats } from '../../materials.ts';
import { hdr } from '../../materials.ts';
import type { Collider } from '../../collision.ts';
import { LIFTS } from '../../../../../shared/src/lifts.ts';
import { LANE, PINS } from '../../../../../shared/src/play/bowling.ts';
import { LANES, MACHINES, TABLES, laneZ } from '../../../../../shared/src/play/places.ts';
import { Bank, bankSpan, panelTexture } from '../../city/bank.ts';
import { Kit } from '../../city/kit.ts';
import type { ZoneBuild } from '../../city/zone.ts';
import type { Look } from '../../city/street/skin.ts';
import { BAR_STOOL } from '../../furniture-spec.ts';
import { BAR_MENU, type BarItem } from '../../../../../shared/src/items.ts';
import { DOLLAR } from '../../../../../shared/src/money.ts';
import { RecordWall, canvas, finishFloor, textureOf, neon, own, signFonts, sky, tube, type NeonWord } from '../common.ts';
import { Monitors, carpetTexture, maskTexture, mapleTexture } from './art.ts';
import { Billiards } from '../../play/billiards/index.ts';
import { buildTable, TABLE_HALF } from '../../play/billiards/table.ts';
import { Arcade, FOOT, buildMachines, type Cab } from '../../play/arcade/index.ts';
import { machineOf } from '../../../../../shared/src/play/arcade.ts';
import { Staff } from '../staff.ts';
import { Bowling, ballGeometry, ballMaterial, BALLS, pinGeometry, pinMaterial } from './bowling.ts';

/** The room, metres. */
export const HALL = {
  x0: -135,
  x1: -117,
  z0: -90,
  z1: -58,
  height: 4.3,
  /** Over the lanes. */
  low: 3.3,
  /** The eight lanes' bay, north to south, and the wall behind the pins. */
  bay: { z0: -81.86, z1: -66.14, back: -155.8 },
} as const;
const PIN = '#ff4fa0';
const CYAN = '#35e4f0';
const GOLD = '#ffcf4a';

const navy: Look = { of: 'plain', tint: '#1b2350', rough: 0.55 };
const ink: Look = { of: 'plain', tint: '#0d1128', rough: 0.6 };
const soot: Look = { of: 'plain', tint: '#07080f', rough: 0.9 };
const plum: Look = { of: 'plain', tint: '#3b2464', rough: 0.5 };
const white: Look = { of: 'plain', tint: '#e9e7f0', rough: 0.35 };
const steel: Look = { of: 'plain', tint: '#9ba1ad', rough: 0.3, metal: 0.85 };
const pinkV: Look = { of: 'plain', tint: '#d43c86', rough: 0.42 };
const tealV: Look = { of: 'plain', tint: '#1f9fb0', rough: 0.42 };

export function* buildLanes(mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  const high = quality === 'high';
  const H = HALL;
  const F = LANES.foul;
  const kit = new Kit('lanes', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:lanes';
  const pink = hdr(PIN, 2.3);
  const cyan = hdr(CYAN, 2.0);
  const gold = hdr(GOLD, 2.0);
  const trash: { dispose(): void }[] = [];

  // --- floors: the carpet, the billiard room's boards ------------------------------------------------
  const carpet = carpetTexture(high ? 1024 : 512);
  const carpetMat = own(new THREE.MeshLambertMaterial({ map: carpet }), 'carpet');
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material, uv: (x: number, z: number) => [number, number]) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.getAttribute('position');
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) u.setXY(i, ...uv(p.getX(i), p.getZ(i)));
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  };
  const appr = { x0: F, x1: -130.1 };
  const N = H.bay.z0;
  const S = H.bay.z1;
  const woven = (x: number, z: number): [number, number] => [x / 3.2, z / 3.2];
  flat(appr.x1, H.x1, H.z0, H.z1, 0, carpetMat, woven);
  flat(H.x0, appr.x1, S + 0.16, H.z1, 0, carpetMat, woven);
  kit.box('floor-wood', H.x0, appr.x1, -0.1, 0, H.z0, N - 0.16, 1.6);

  yield;
  // --- the lanes: one polished sheet of maple each, over what it mirrors (bowling.ts draws that) ------
  const maple = mapleTexture(high ? 1024 : 512);
  const approachMat = own(high ? new THREE.MeshStandardMaterial({ map: maple, color: '#e9d8c0', roughness: 0.24 }) : new THREE.MeshLambertMaterial({ map: maple, color: '#e9d8c0' }), 'approach');
  // see-through the more so the flatter you look along it, as a polish mirrors
  const laneMat = own(new THREE.MeshLambertMaterial({ map: maple, color: '#f0dcc0', transparent: true }), 'lane');
  laneMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = mix( 0.97, 0.5, pow( 1.0 - abs( dot( normalize( vViewPosition ), normal ) ), 3.0 ) );\n#include <opaque_fragment>');
  };
  const boards = (x: number, z: number): [number, number] => [z / LANE.width, x / 2.4];
  flat(appr.x0, appr.x1, N, S, 0, approachMat, boards);
  kit.box('steel', appr.x1 - 0.03, appr.x1 + 0.03, 0.0005, 0.0045, N, S);
  const end = F - LANE.length - LANE.deck;
  const half = LANE.width / 2;
  const sheets: THREE.BufferGeometry[] = [];
  for (let i = 0; i < LANES.count; i++) {
    const z = laneZ(i);
    const g = new THREE.PlaneGeometry(F - end, LANE.width, 1, 1).rotateX(-Math.PI / 2).translate((F + end) / 2, 0, z);
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) u.setXY(k, (p.getZ(k) - z + half) / LANE.width, p.getX(k) / 2.4);
    sheets.push(g);
    // the foul line, the arrows and the dots, inlaid
    const dark: Look = { of: 'plain', tint: '#3a2012', rough: 0.35 };
    for (let n = -3; n <= 3; n++) {
      const ax = F - (4.75 - Math.abs(n) * 0.32);
      const az = z - n * 0.1351;
      skin.quad(dark, [ax + 0.075, 0.0025, az + 0.021], [ax + 0.075, 0.0025, az - 0.021], [ax - 0.075, 0.0025, az - 0.003], [ax - 0.075, 0.0025, az + 0.003]);
    }
    for (const n of [-4, -3, -2, 2, 3, 4]) skin.quad(dark, [F - 2.1 + 0.02, 0.0025, z + n * 0.108 + 0.02], [F - 2.1 + 0.02, 0.0025, z + n * 0.108 - 0.02], [F - 2.1 - 0.02, 0.0025, z + n * 0.108 - 0.02], [F - 2.1 - 0.02, 0.0025, z + n * 0.108 + 0.02]);
    for (const back of [0.1, 3.66, 4.3]) for (let n = -3; n <= 3; n++) skin.quad(dark, [F + back + 0.014, 0.0025, z + n * 0.1351 + 0.014], [F + back + 0.014, 0.0025, z + n * 0.1351 - 0.014], [F + back - 0.014, 0.0025, z + n * 0.1351 - 0.014], [F + back - 0.014, 0.0025, z + n * 0.1351 + 0.014]);
    // the gutters, and the lane's edge down into them
    for (const s of [-1, 1] as const) {
      const a = z + s * half;
      const b = z + s * (half + LANE.gutter);
      const mid = (a + b) / 2;
      const pts = Array.from({ length: 7 }, (_, k) => {
        const t = (k / 6) * Math.PI;
        return [mid - s * Math.cos(t) * (LANE.gutter / 2), -0.012 - Math.sin(t) * 0.095] as const;
      });
      for (let k = 0; k < 6; k++) {
        const [za, ya] = pts[k]!;
        const [zb, yb] = pts[k + 1]!;
        const q: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]] = s > 0 ? [[F, ya, za], [end, ya, za], [end, yb, zb], [F, yb, zb]] : [[F, yb, zb], [end, yb, zb], [end, ya, za], [F, ya, za]];
        skin.quad({ of: 'plain', tint: '#2b2f45', rough: 0.4 }, q[0], q[3], q[2], q[1]);
      }
      // a thread of light along the lane's outer edge, pink on one side, cyan on the other
      kit.light(s > 0 ? pink.clone().multiplyScalar(0.55) : cyan.clone().multiplyScalar(0.55), (F + end) / 2, -0.004, a + s * 0.006, F - end - 0.1, 0.008, 0.006);
    }
  }
  const lane = new THREE.BufferGeometry();
  {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    for (const s of sheets) {
      const g = s.toNonIndexed();
      pos.push(...g.getAttribute('position').array);
      nor.push(...g.getAttribute('normal').array);
      uv.push(...g.getAttribute('uv').array);
      g.dispose();
      s.dispose();
    }
    lane.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lane.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    lane.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  const laneMesh = new THREE.Mesh(lane, laneMat);
  laneMesh.name = 'lanes:maple';
  laneMesh.renderOrder = 1;
  group.add(laneMesh);
  skin.box({ of: 'plain', tint: '#1a1020', rough: 0.4 }, F - 0.02, F + 0.03, -0.1, 0.003, N, S);
  // what's under the maple: nothing to see but the mirrored pins and board
  skin.box(soot, H.bay.back, F - 0.03, -2.72, -2.7, N, S);
  for (const z of [N - 0.1, S]) skin.box(soot, H.bay.back, F, -2.7, -0.15, z, z + 0.1);
  skin.box(soot, H.bay.back - 0.1, H.bay.back, -2.7, 0, N, S);

  // the caps between the lanes: a ball's way back under the one inside each pair
  for (let p = 0; p < LANES.count / 2; p++) {
    const z = (laneZ(p * 2) + laneZ(p * 2 + 1)) / 2;
    const w = LANES.ret / 2;
    skin.box(navy, end - 0.2, F - 0.02, -0.14, 0.05, z - w, z + w);
    kit.light(hdr('#7a5bff', 1.6), (F + end) / 2, 0.053, z, F - end - 0.6, 0.006, 0.02);
  }
  for (let p = 0; p < LANES.count / 2 - 1; p++) {
    const z = (laneZ(p * 2 + 1) + laneZ(p * 2 + 2)) / 2;
    const w = (LANES.pitch - LANES.ret - 2 * LANES.wide) / 2;
    skin.box(navy, end - 0.2, F - 0.02, -0.14, 0.05, z - w, z + w);
  }
  // the walls either side of the bay, the kickbacks between the decks, the curtain behind the pins
  skin.box(ink, H.bay.back, H.x0, -0.1, H.low + 0.1, N - 0.16, N);
  skin.box(ink, H.bay.back, H.x0, -0.1, H.low + 0.1, S, S + 0.16);
  const maskX = end + 1.35;
  for (let i = 0; i < LANES.count; i++)
    for (const s of [-1, 1] as const) {
      const a = laneZ(i) + s * (half + LANE.gutter + 0.004);
      const b = a + s * 0.05;
      skin.box(soot, end - 0.9, maskX + 0.35, -0.12, 0.84, Math.min(a, b), Math.max(a, b));
    }
  skin.box({ of: 'plain', tint: '#11131f', rough: 0.95 }, end - 0.95, end - 0.9, -0.4, 0.84, N, S);
  skin.box(soot, end - 0.9, end - 0.05, -0.42, -0.36, N, S);

  yield;
  // --- the board over the pins, and the deck's light under it ------------------------------------------
  const W = S - N;
  const maskH = W * 0.0866;
  const maskY = 0.8;
  const maskTex = { value: maskTexture(high ? 4096 : 2048) };
  const maskMat = own(new THREE.MeshBasicMaterial({ map: maskTex.value }), 'mask');
  maskMat.color.setScalar(1.25);
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(W, maskH), maskMat);
  mask.rotation.y = Math.PI / 2;
  mask.position.set(maskX, maskY + maskH / 2, (N + S) / 2);
  mask.name = 'lanes:mask';
  group.add(mask);
  // (the same in the polish)
  const under = mask.clone();
  under.scale.y = -1;
  under.position.y = -mask.position.y;
  const underMat = own(new THREE.MeshBasicMaterial({ map: maskTex.value, side: THREE.BackSide }), 'mask-under');
  underMat.color.setScalar(0.8);
  under.material = underMat;
  group.add(under);
  void signFonts().then(() => {
    const t = maskTexture(high ? 4096 : 2048);
    maskTex.value.dispose();
    maskTex.value = t;
    maskMat.map = underMat.map = t;
  });
  skin.box(ink, maskX - 0.3, maskX - 0.005, maskY - 0.02, H.low + 0.05, N, S);
  skin.box(steel, maskX - 0.02, maskX + 0.02, maskY - 0.035, maskY, N, S);
  skin.box(navy, maskX - 0.02, maskX + 0.01, maskY + maskH, H.low + 0.05, N, S);
  for (const y of [maskY - 0.05, maskY + maskH + 0.03]) kit.light(y < 1 ? hdr('#dfe8ff', 2.6) : pink, maskX + (y < 1 ? -0.09 : 0.02), y, (N + S) / 2, 0.02, 0.018, W - 0.1);
  for (let i = 0; i < LANES.count; i++) {
    const z = laneZ(i);
    kit.lamp({ x: F - LANE.length - 0.3, y: 0.86, z, color: '#f4f2ff', k: 1.5, reach: 2.1, in: 'bay' });
    for (const d of [3, 7.5, 12]) kit.lamp({ x: F - d, y: 2.6, z, color: i % 2 ? '#c38bff' : '#7fb0ff', k: 1.15, reach: 4, in: 'bay' });
  }

  yield;
  // --- the front room: walls, ceiling --------------------------------------------------------------------
  const top = H.height;
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1: number = top) => {
    skin.box(navy, x0, x1, y0, y1, z0, z1);
    if (y0 === 0) kit.solid(x0, x1, z0, z1, top);
  };
  const T = 0.25;
  // (nobody walks past the foul line: down the lanes there was a way round behind the walls)
  kit.solid(F - 0.5, F - 0.1, N, S, 0.3, { cam: false });
  wall(H.x0 - T, H.x1 + T, H.z0 - T, H.z0);
  wall(H.x0 - T, H.x1 + T, H.z1, H.z1 + T);
  wall(H.x0 - T, H.x0, H.z0, N);
  wall(H.x0 - T, H.x0, S, H.z1);
  wall(H.x0 - T, H.x0, N, S, H.low, top);
  const span = bankSpan(LIFTS.lanes.cars);
  const bz = LIFTS.lanes.z / 100;
  wall(H.x1, H.x1 + T, H.z0, bz - span / 2);
  wall(H.x1, H.x1 + T, bz + span / 2, H.z1);
  // the partitions of the two wings, beside the approach
  wall(H.x0, appr.x1, N - 0.16, N - 0.001);
  wall(H.x0, appr.x1, S + 0.001, S + 0.16);
  const bank = new Bank(LIFTS.lanes, kit.batch, kit.glow, mats, col, { height: top, clad: 'marble-black', trim: 'chrome', door: 'lift-door' }, panelTexture('lanes'));
  group.add(bank.group);
  // a dado of ribs, a skirting, and a line of neon at the top of it all the way round
  const dado = (x0: number, x1: number, z0: number, z1: number, n: 'x' | 'X' | 'z' | 'Z') => {
    const alongX = n === 'z' || n === 'Z';
    const len = alongX ? x1 - x0 : z1 - z0;
    const k = Math.max(1, Math.round(len / 0.16));
    for (let i = 0; i < k; i++) {
      const a = (alongX ? x0 : z0) + (i + 0.5) * (len / k);
      const d = 0.03;
      if (alongX) skin.box(i % 2 ? plum : navy, a - len / k / 2 + 0.006, a + len / k / 2 - 0.006, 0.12, 1.05, n === 'Z' ? z0 : z0 - d, n === 'Z' ? z0 + d : z0, 'yY');
      else skin.box(i % 2 ? plum : navy, n === 'X' ? x0 : x0 - d, n === 'X' ? x0 + d : x0, 0.12, 1.05, a - len / k / 2 + 0.006, a + len / k / 2 - 0.006, 'yY');
    }
    const c = n === 'X' || n === 'Z' ? 1 : -1;
    if (alongX) {
      skin.box(ink, x0, x1, 0, 0.12, c > 0 ? z0 : z0 - 0.045, c > 0 ? z0 + 0.045 : z0);
      skin.box(steel, x0, x1, 1.05, 1.085, c > 0 ? z0 : z0 - 0.05, c > 0 ? z0 + 0.05 : z0);
      kit.light(pink, (x0 + x1) / 2, 1.12, z0 + c * 0.03, len - 0.1, 0.018, 0.018);
    } else {
      skin.box(ink, c > 0 ? x0 : x0 - 0.045, c > 0 ? x0 + 0.045 : x0, 0, 0.12, z0, z1);
      skin.box(steel, c > 0 ? x0 : x0 - 0.05, c > 0 ? x0 + 0.05 : x0, 1.05, 1.085, z0, z1);
      kit.light(pink, x0 + c * 0.03, 1.12, (z0 + z1) / 2, 0.018, 0.018, len - 0.1);
    }
  };
  dado(H.x0, H.x1, H.z0, H.z0, 'Z');
  dado(H.x0, H.x1, H.z1, H.z1, 'z');
  dado(H.x0, H.x0, H.z0, N - 0.16, 'X');
  dado(H.x0, H.x0, S + 0.16, H.z1, 'X');
  // the ceilings, black, with rafts hung under the front one and a tube of light round each
  skin.box(soot, H.x0 - T, H.x1 + T + 2, top, top + 0.1, H.z0 - T, H.z1 + T);
  skin.box(soot, H.bay.back, H.x0 - T, H.low, H.low + 0.1, N, S);
  for (const [cx, cz, w, d, c] of [
    [-123.2, -83.5, 7.4, 8.4, cyan],
    [-123.2, -74, 7.4, 7.2, pink],
    [-123.2, -64.5, 7.4, 8.4, cyan],
  ] as const) {
    skin.box(plum, cx - w / 2, cx + w / 2, top - 0.42, top - 0.34, cz - d / 2, cz + d / 2);
    tube(kit, c, [[cx - w / 2 - 0.03, top - 0.38, cz - d / 2 - 0.03], [cx + w / 2 + 0.03, top - 0.38, cz - d / 2 - 0.03], [cx + w / 2 + 0.03, top - 0.38, cz + d / 2 + 0.03], [cx - w / 2 - 0.03, top - 0.38, cz + d / 2 + 0.03], [cx - w / 2 - 0.03, top - 0.38, cz - d / 2 - 0.03]], 0.018);
    for (const dx of [-w / 3, 0, w / 3])
      for (const dz of [-d / 3, 0, d / 3]) {
        kit.glow.add(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 14), hdr('#ffe9d2', 2.6), { x: cx + dx, y: top - 0.426, z: cz + dz });
        kit.lamp({ x: cx + dx, y: top - 0.43, z: cz + dz, color: '#ffdcc2', k: 5.2, reach: 5.4, in: 'hall' });
      }
  }
  // chevrons of light running down over the lanes toward the pins
  for (let n = 0; n < 6; n++) {
    const x = H.x0 - 1.6 - n * 2.9;
    const c = n % 2 ? cyan : pink;
    for (const s of [-1, 1] as const) tube(kit, c, [[x, H.low - 0.03, (N + S) / 2 + s * 0.02], [x + 1.5, H.low - 0.03, (N + S) / 2 + s * (W / 2 - 0.3)]], 0.016);
  }

  yield;
  // --- the monitors over the foul line ------------------------------------------------------------------
  const monitors = new Monitors(LANES.count, high ? 1 : 0.5);
  {
    const pos: number[] = [];
    const uv: number[] = [];
    for (let i = 0; i < LANES.count; i++) {
      const z = laneZ(i);
      const x = H.x0 + 0.3;
      const y = top - 0.72;
      skin.box(soot, x - 0.1, x - 0.004, y - 0.43, y + 0.43, z - 0.8, z + 0.8);
      const g = new THREE.PlaneGeometry(1.54, 0.818).rotateY(Math.PI / 2).translate(x, y, z).toNonIndexed();
      const [u0, u1, v0, v1] = monitors.uv(i);
      const u = g.getAttribute('uv');
      for (let k = 0; k < u.count; k++) uv.push(u0 + u.getX(k) * (u1 - u0), v0 + u.getY(k) * (v1 - v0));
      pos.push(...g.getAttribute('position').array);
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = own(new THREE.MeshBasicMaterial({ map: monitors.texture }), 'monitors');
    m.color.setScalar(1.15);
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'lanes:monitors';
    group.add(mesh);
  }

  yield;
  // --- the ball returns, the benches behind the approach ------------------------------------------------
  const ballsAt: { x: number; y: number; z: number; c: number }[] = [];
  for (let p = 0; p < LANES.count / 2; p++) {
    const z = (laneZ(p * 2) + laneZ(p * 2 + 1)) / 2;
    const x0 = -131.75;
    const x1 = -130.35;
    // a low plinth, a body with rounded ends, the tray, and the hood the balls come up under
    skin.box(soot, x0 + 0.1, x1 - 0.1, 0, 0.1, z - 0.2, z + 0.2);
    skin.box(navy, x0, x1, 0.1, 0.46, z - 0.26, z + 0.26);
    for (const x of [x0, x1]) skin.add(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 24), navy, new THREE.Matrix4().makeTranslation(x, 0.28, z));
    for (const s of [-1, 1] as const) {
      skin.box(steel, x0 - 0.05, x1 + 0.05, 0.46, 0.52, z + s * 0.235 - 0.02, z + s * 0.235 + 0.02);
      kit.light(s > 0 ? pink : cyan, (x0 + x1) / 2, 0.42, z + s * 0.262, x1 - x0, 0.016, 0.008);
    }
    skin.box(ink, x0, x1, 0.46, 0.475, z - 0.21, z + 0.21);
    skin.add(new THREE.SphereGeometry(0.27, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.95, 0.92), plum, new THREE.Matrix4().makeTranslation(x0 + 0.04, 0.47, z));
    for (let k = 0; k < 4; k++) for (const s of [-1, 1] as const) ballsAt.push({ x: x0 + 0.5 + k * 0.245, y: 0.475 + LANE.ballR, z: z + s * 0.112, c: p * 3 + k * 2 + (s > 0 ? 1 : 0) });
    kit.solid(x0 - 0.25, x1 + 0.25, z - 0.28, z + 0.28, 0.75);
    kit.shade(x0 - 0.2, x1 + 0.2, z - 0.25, z + 0.25, 0.5);
    // the bench: a moulded shell with two-tone pads, its back to the hall
    const bx = -127.4;
    const w = 1.62;
    for (const s of [-1, 1] as const) {
      const a = z + (s > 0 ? 0.1 : -w - 0.1 + 0);
      const b = a + w;
      const pad = s > 0 ? pinkV : tealV;
      skin.box(soot, bx - 0.16, bx + 0.2, 0, 0.14, a + 0.1, b - 0.1);
      skin.box(white, bx - 0.28, bx + 0.28, 0.14, 0.36, a, b);
      skin.box(pad, bx - 0.27, bx + 0.16, 0.36, 0.45, a + 0.02, b - 0.02);
      skin.box(white, bx + 0.17, bx + 0.28, 0.36, 0.86, a, b);
      for (let k = 0; k < 3; k++) skin.box(pad, bx + 0.12, bx + 0.175, 0.47, 0.82, a + 0.03 + (k * (w - 0.04)) / 3, a + 0.01 + ((k + 1) * (w - 0.04)) / 3);
      kit.solid(bx - 0.3, bx + 0.3, a, b, 0.86);
      kit.shade(bx - 0.28, bx + 0.28, a, b, 0.5);
    }
  }
  const racked = new THREE.InstancedMesh(ballGeometry(high), ballMaterial(quality), ballsAt.length + 24);
  {
    // and the house's balls on a rack along the billiard room's wall, by weight
    const rx = -128.5;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) ballsAt.push({ x: -121.4 + k * 0.26, y: 0.36 + r * 0.36, z: H.z0 + 0.36 + (2 - r) * 0.09, c: r * 5 + k });
    for (let r = 0; r < 3; r++) for (const s of [-0.075, 0.075]) skin.box(steel, -121.62, -119.3, 0.25 + r * 0.36, 0.272 + r * 0.36, H.z0 + 0.36 + (2 - r) * 0.09 + s - 0.01, H.z0 + 0.36 + (2 - r) * 0.09 + s + 0.01);
    for (const x of [-121.62, -119.32]) skin.box(ink, x - 0.03, x + 0.03, 0, 1.15, H.z0 + 0.06, H.z0 + 0.66);
    kit.solid(-121.7, -119.25, H.z0, H.z0 + 0.7, 1.2);
    kit.shade(-121.65, -119.3, H.z0 + 0.06, H.z0 + 0.66, 0.9, true);
    void rx;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    ballsAt.forEach((b, i) => {
      racked.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromEuler(e.set(i * 1.7, i * 2.9, i)), one));
      racked.setColorAt(i, new THREE.Color(BALLS[b.c % BALLS.length]!));
    });
    racked.count = ballsAt.length;
    racked.name = 'lanes:balls';
    group.add(racked);
    trash.push(racked);
  }

  // high tables with stools behind the benches, for whoever is watching
  let seat = 0;
  for (const z of [-79.9, -76.9, -71.1, -68.1]) {
    const x = -124.9;
    skin.add(new THREE.CylinderGeometry(0.42, 0.42, 0.035, 32), white, new THREE.Matrix4().makeTranslation(x, 1.06, z));
    skin.add(new THREE.CylinderGeometry(0.425, 0.425, 0.012, 32), pinkV, new THREE.Matrix4().makeTranslation(x, 1.036, z));
    skin.add(new THREE.CylinderGeometry(0.035, 0.035, 1.03, 14), steel, new THREE.Matrix4().makeTranslation(x, 0.52, z));
    skin.add(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 24), steel, new THREE.Matrix4().makeTranslation(x, 0.0125, z));
    kit.post(x, z, 0.4, 1.08);
    kit.shadeRound(x, z, 0.3, 0.9, true);
    for (const a of [-0.75, 0.75]) {
      const sx = x + Math.cos(a) * 0.86;
      const sz = z + Math.sin(a) * 0.86;
      kit.prop('stool', sx, sz, BAR_STOOL.h, -Math.PI / 2 - a);
      kit.post(sx, sz, BAR_STOOL.r, BAR_STOOL.h);
      kit.shadeRound(sx, sz, BAR_STOOL.r - 0.01, BAR_STOOL.h);
      kit.seat({ id: `lanes.stool.${++seat}`, x: sx, z: sz, yaw: -Math.PI / 2, top: BAR_STOOL.h, kind: 'stool' });
    }
  }

  yield;
  // --- shoes: the counter and the wall of them ------------------------------------------------------------
  const shoes = { x0: -119.4, x1: -118.75, z0: -86, z1: -79.2 };
  counter(kit, skin, shoes, pinkV, pink);
  {
    const x = H.x1;
    skin.box(ink, x - 0.05, x, 0.1, 2.5, shoes.z0, shoes.z1);
    for (let k = 0; k <= 4; k++) {
      const z = shoes.z0 + (k * (shoes.z1 - shoes.z0)) / 4;
      skin.box(ink, x - 0.37, x - 0.05, 0.1, 2.5, Math.max(shoes.z0, z - 0.02), Math.min(shoes.z1, z + 0.02));
    }
    skin.box(ink, x - 0.39, x, 2.48, 2.54, shoes.z0, shoes.z1);
    const [last, upper, toe] = shoe(high);
    for (let r = 0; r < 6; r++) {
      const y = 0.32 + r * 0.36;
      skin.box(white, x - 0.38, x - 0.02, y - 0.02, y, shoes.z0 + 0.05, shoes.z1 - 0.05);
      kit.light(hdr('#ffe2ee', 1.2), x - 0.37, y - 0.028, (shoes.z0 + shoes.z1) / 2, 0.01, 0.008, shoes.z1 - shoes.z0 - 0.2);
      // pairs, heels out: a sole, an upper in two colours
      for (let z = shoes.z0 + 0.2; z < shoes.z1 - 0.12; z += 0.27) {
        if (Math.abs(((z - shoes.z0 + 0.85) % 1.7) - 0.85) < 0.13) continue;
        const c = (['#d43c86', '#1f9fb0', '#e9e7f0', '#e0a72c'] as const)[(r + Math.round(z * 3.7)) & 3]!;
        for (const s of [-0.055, 0.055]) {
          const at = new THREE.Matrix4().makeRotationY(0.5).setPosition(x - 0.2, y, z + s);
          skin.add(last, white, at);
          skin.add(upper, { of: 'plain', tint: c, rough: 0.45 }, at);
          skin.add(toe, { of: 'plain', tint: '#26305e', rough: 0.45 }, at);
        }
      }
    }
    kit.solid(x - 0.38, x, shoes.z0, shoes.z1, 2.5);
  }
  yield;
  // --- snacks ------------------------------------------------------------------------------------------------
  const snacks = { x0: -119.4, x1: -118.75, z0: -68.8, z1: -62 };
  counter(kit, skin, snacks, tealV, cyan);
  {
    const x = H.x1;
    skin.box(ink, x - 0.55, x, 0, 0.95, snacks.z0, snacks.z1);
    skin.box(white, x - 0.57, x, 0.95, 0.99, snacks.z0, snacks.z1);
    kit.solid(x - 0.57, x, snacks.z0, snacks.z1, 1.6);
    kit.prop('popcorn', x - 0.32, snacks.z0 + 0.6, 0.78, -Math.PI / 2, 0.99);
    // the fountain: a steel head with a row of taps, cups beside it
    const fz = snacks.z0 + 2.4;
    skin.box(steel, x - 0.5, x - 0.12, 0.99, 1.52, fz - 0.55, fz + 0.55);
    kit.light(cyan, x - 0.505, 1.44, fz, 0.008, 0.1, 1);
    for (let k = 0; k < 6; k++) skin.box({ of: 'plain', tint: ['#c0283a', '#e0a72c', '#2f9e4a', '#2a66d0', '#7a3bd0', '#e9e7f0'][k]!, rough: 0.35 }, x - 0.55, x - 0.5, 1.2, 1.32, fz - 0.46 + k * 0.17, fz - 0.37 + k * 0.17);
    for (let k = 0; k < 4; k++) skin.add(new THREE.CylinderGeometry(0.045, 0.034, 0.34, 14), k % 2 ? pinkV : white, new THREE.Matrix4().makeTranslation(x - 0.3, 1.16, fz + 0.72 + k * 0.11));
    // the hot dog roller under its glass
    const hz = snacks.z0 + 4.2;
    skin.box(steel, x - 0.5, x - 0.08, 0.99, 1.1, hz - 0.35, hz + 0.35);
    for (let k = 0; k < 7; k++) skin.add(new THREE.CapsuleGeometry(0.017, 0.15, 4, 10).rotateZ(Math.PI / 2), { of: 'plain', tint: '#a8452c', rough: 0.3 }, new THREE.Matrix4().makeTranslation(x - 0.29, 1.125, hz - 0.26 + k * 0.087));
    kit.box('glass', x - 0.5, x - 0.08, 1.11, 1.4, hz - 0.36, hz - 0.352);
    kit.box('glass', x - 0.5, x - 0.08, 1.11, 1.4, hz + 0.352, hz + 0.36);
    skin.box(steel, x - 0.5, x - 0.06, 1.4, 1.425, hz - 0.37, hz + 0.37);
    kit.light(hdr('#ffb060', 1.8), x - 0.28, 1.395, hz, 0.3, 0.008, 0.5);
    // what there is, lit, over the back counter
    const menu = menuBoard();
    menu.mesh.position.set(x - 0.075, 2.16, (snacks.z0 + snacks.z1) / 2);
    menu.mesh.rotation.y = -Math.PI / 2;
    group.add(menu.mesh);
    trash.push(menu.texture);
    skin.box(ink, x - 0.07, x, 1.76, 2.56, (snacks.z0 + snacks.z1) / 2 - 2.34, (snacks.z0 + snacks.z1) / 2 + 2.34);
    kit.prop('napkins', shoes.x0 + 0.3, snacks.z0 + 0.9, 0.16, 0, 1.1);
    kit.prop('squeeze', shoes.x0 + 0.24, snacks.z0 + 1.25, 0.2, 0, 1.1);
  }
  for (let z = snacks.z0 + 0.7; z < snacks.z1 - 0.3; z += 1.1) {
    const x = snacks.x0 - 0.5;
    kit.prop('stool', x, z, BAR_STOOL.h, Math.PI / 2);
    kit.post(x, z, BAR_STOOL.r, BAR_STOOL.h);
    kit.shadeRound(x, z, BAR_STOOL.r - 0.01, BAR_STOOL.h);
    kit.seat({ id: `lanes.stool.${++seat}`, x, z, yaw: Math.PI / 2, top: BAR_STOOL.h, kind: 'stool' });
  }

  yield;
  // --- words in neon, a pin and a ball in tube over the elevators ------------------------------------------
  const words: NeonWord[] = [
    { text: 'Lucky Lanes', color: PIN, x: H.x1 - 0.06, y: 3.45, z: bz, h: 0.5, ry: -Math.PI / 2 },
    { text: 'SHOES', color: GOLD, x: H.x1 - 0.06, y: 3.0, z: (shoes.z0 + shoes.z1) / 2, h: 0.38, ry: -Math.PI / 2 },
    { text: 'SNACK BAR', color: CYAN, x: H.x1 - 0.06, y: 3.0, z: (snacks.z0 + snacks.z1) / 2, h: 0.38, ry: -Math.PI / 2 },
    { text: 'Billiards', color: CYAN, x: -128, y: 3.0, z: H.z0 + 0.06, h: 0.46, ry: 0 },
    { text: 'ARCADE', color: GOLD, x: -128, y: 3.0, z: H.z1 - 0.06, h: 0.46, ry: Math.PI },
  ];
  group.add(neon(words));
  for (const w of words) {
    const nx = Math.sin(w.ry);
    const nz = Math.cos(w.ry);
    for (const o of [-0.9, 0.9]) kit.lamp({ x: w.x + nx * 0.5 + nz * o, y: w.y, z: w.z + nz * 0.5 - nx * o, color: w.color, k: 1.5, reach: 4.5, in: 'hall' });
  }

  yield;
  // --- the billiard room: lamps over the tables, cues on the wall -------------------------------------------
  for (const t of TABLES) {
    const at = new THREE.Matrix4().makeTranslation(t.x, 0, t.z);
    if (t.long === 'z') at.multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    buildTable((g, l, m) => skin.add(g, l, m), at, { cloth: '#1c74a8', wood: { of: 'plain', tint: '#15131f', rough: 0.22 }, legs: { of: 'plain', tint: '#221a3a', rough: 0.4 }, trim: steel }, high);
    const [hx, hz] = t.long === 'x' ? [TABLE_HALF.x, TABLE_HALF.y] : [TABLE_HALF.y, TABLE_HALF.x];
    kit.solid(t.x - hx, t.x + hx, t.z - hz, t.z + hz, 0.82);
    kit.shade(t.x - hx + 0.08, t.x + hx - 0.08, t.z - hz + 0.08, t.z + hz - 0.08, 0.7, true);
    for (const d of [-0.75, 0, 0.75]) {
      const x = t.x + d;
      skin.add(new THREE.CylinderGeometry(0.06, 0.24, 0.2, 24, 1, true), { of: 'plain', tint: '#0f6a5a', rough: 0.3 }, new THREE.Matrix4().makeTranslation(x, 2.06, t.z));
      skin.add(new THREE.CylinderGeometry(0.235, 0.055, 0.19, 24, 1, true).scale(1, -1, 1), { of: 'plain', tint: '#f4efe2', rough: 0.6, lit: [1.6, 1.35, 1] }, new THREE.Matrix4().makeTranslation(x, 2.055, t.z));
      kit.glow.add(new THREE.SphereGeometry(0.05, 14, 10), hdr('#ffe2b4', 3), { x, y: 2.02, z: t.z });
      skin.add(new THREE.CylinderGeometry(0.006, 0.006, top - 2.16, 6), steel, new THREE.Matrix4().makeTranslation(x, (top + 2.16) / 2, t.z));
      kit.lamp({ x, y: 1.98, z: t.z, color: '#ffe6c4', k: 2.1, reach: 3.2, in: 'hall' });
    }
  }
  for (const x of [-131, -125.2]) kit.prop('cue-rack', x, H.z0 + 0.05, 1.3, 0, 0.9);

  yield;
  // --- the arcade ------------------------------------------------------------------------------------------
  const cabs: Cab[] = MACHINES.map((m) => ({ at: m.id, g: machineOf(m.id)!, x: m.x, z: m.z, ry: m.ry }));
  const faces = buildMachines((g, l, m) => skin.add(g, l, m), cabs, high);
  for (const c of cabs) {
    const f = FOOT[c.g];
    const s = Math.round(Math.sin(c.ry));
    const k = Math.round(Math.cos(c.ry));
    const xs = [-f.x * k + f.z0 * s, f.x * k + f.z1 * s].sort((p, q) => p - q);
    const zs = [f.z0 * k - f.x * s, f.z1 * k + f.x * s].sort((p, q) => p - q);
    kit.solid(c.x + xs[0]!, c.x + xs[1]!, c.z + zs[0]!, c.z + zs[1]!, f.h);
    kit.shade(c.x + xs[0]! + 0.03, c.x + xs[1]! - 0.03, c.z + zs[0]! + 0.03, c.z + zs[1]! - 0.03, 0.8, c.g === 'pinball' || c.g === 'air');
    const [lx, lz] = [c.x + s * (f.z1 + 0.25), c.z + k * (f.z1 + 0.25)];
    kit.lamp({ x: lx, y: 1.75, z: lz, color: { runner: '#ff7ac0', pinball: '#ffb070', hoops: '#8fb8ff', air: '#9fe8ff' }[c.g], k: 0.8, reach: 2.6, in: 'hall' });
  }
  const boards3 = (['arcade', 'pinball', 'hoops'] as const).map((b, i) => {
    const z = -65.0 + i * 1.72;
    skin.box(steel, H.x0, H.x0 + 0.04, 1.43, 2.49, z - 0.83, z + 0.83);
    const w = new RecordWall(b, { arcade: 'NEON RUNNER', pinball: 'HIGH ROLLER', hoops: 'LUCKY HOOPS' }[b], { arcade: PIN, pinball: GOLD, hoops: CYAN }[b], { x: H.x0 + 0.045, y: 1.96, z, ry: Math.PI / 2, w: 1.6 });
    group.add(w.mesh);
    return w;
  });

  yield;
  // --- who holds the records ----------------------------------------------------------------------------------
  const records = new RecordWall('bowl', 'TOP BOWLERS', PIN, { x: H.x1 - 0.045, y: 1.95, z: -89 + 0.55, ry: -Math.PI / 2, w: 2.3 });
  group.add(records.mesh);
  skin.box(steel, H.x1 - 0.04, H.x1, 1.2, 2.7, -89.63, -87.27);

  return finishFloor({
    id: 'lanes',
    kit,
    group,
    bank,
    quality,
    site: { x0: H.bay.back - 0.2, x1: H.x1 + 2.2, z0: H.z0 - 0.5, z1: H.z1 + 0.5 },
    regions: [
      { id: 'hall', x0: H.x0, x1: H.x1, z0: H.z0, z1: H.z1, even: { color: '#6a72c8', k: 0.5, y: 3.6 } },
      { id: 'bay', x0: H.bay.back, x1: H.x0, z0: N, z1: S, even: { color: '#5a50c0', k: 0.35, y: 2.8 } },
    ],
    sky: { inside: sky('#8f98e0', '#4a3a78', 0.95, '#ffd9e8', 0.42), outside: sky('#8f98e0', '#4a3a78', 0.95, '#ffd9e8', 0.42) },
    plan: {
      title: 'Lucky Lanes',
      view: { x0: -157, x1: -113, z0: -92, z1: -56 },
      size: 1.3,
      mark: 1,
      parts: [
        ...Array.from({ length: LANES.count }, (_, i) => ({ id: `lane${i + 1}`, name: `Lane ${i + 1}`, proper: true, about: 'Ten frames, against the house or a friend', area: { x0: end - 0.9, x1: F, z0: laneZ(i) - LANES.wide / 2, z1: laneZ(i) + LANES.wide / 2 }, tint: i % 2 ? '#8a6a48' : '#7a5c3e' })),
        { id: 'approach', name: 'The Line', about: 'Walk up to a lane and press E', area: { x0: F, x1: appr.x1, z0: N, z1: S }, tint: '#9a7a54' },
        { id: 'hall', name: 'Lobby', about: 'Shoes, snacks, and the elevators', area: { x0: appr.x1, x1: H.x1, z0: H.z0, z1: H.z1 }, tint: '#26305e' },
        { id: 'billiards', name: 'Billiards', proper: true, about: 'Two tables: practice, the house, or a friend', area: { x0: H.x0, x1: -122, z0: H.z0, z1: N }, tint: '#1a5a4c' },
        { id: 'arcade', name: 'Arcade', about: 'Neon Runner, pinball, hoops and air hockey', area: { x0: H.x0, x1: -122, z0: S, z1: H.z1 }, tint: '#5a2a78' },
      ],
    },
    ceilingAt: (x) => (x < H.x0 ? H.low : top - 0.45),
    games: (host) => [
      new Bowling(host, group, monitors, quality, records),
      new Arcade(host, group, cabs, faces, quality, boards3),
      new Billiards(host, group, TABLES.map((t) => ({ at: t.id, x: t.x, z: t.z, long: t.long })), quality),
      new Staff(
        host,
        group,
        col,
        [
          { role: 'bartender', as: 'Snack bar', x: -118.1, z: -66.2, yaw: -Math.PI / 2, serve: { label: 'Order a snack', x: -120.1, z: -66.2, r: 1.5 } },
          {
            role: 'waiter',
            as: 'Shoes',
            x: -118.1,
            z: -82.4,
            yaw: -Math.PI / 2,
            talk: {
              label: 'Ask about bowling',
              x: -120.1,
              z: -82.4,
              r: 1.5,
              lines: [
                'Your shoes are fine in here. Just walk up to any free lane and press E.',
                'Hit the pins a little off center. Straight down the middle leaves splits.',
                'Want a hook? Stand to the right, aim left of the pocket, and give it some spin.',
                'Don’t throw it as hard as you can. The last bit of power costs you your aim.',
                'The best scores are on the wall behind you. Beat today’s and your name goes up.',
              ],
            },
          },
        ],
        'lanes-staff',
        77,
      ),
    ],
    own: [carpet, maple, monitors.texture, ...trash],
  });
}

/** A bowling shoe, its toe toward -x: the sole, the back and tongue, and the toe of another colour. */
function shoe(high: boolean): [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry] {
  const side = (pts: [number, number][], wide: number, round: number) => {
    const s = new THREE.Shape();
    s.moveTo(...pts[0]!);
    if (round) s.splineThru(pts.slice(1, 1 + round).map((p) => new THREE.Vector2(...p)));
    for (const p of pts.slice(1 + round)) s.lineTo(...p);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: wide - 0.016, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: high ? 2 : 1, curveSegments: high ? 3 : 2 });
    return g.translate(0, 0, -(wide - 0.016) / 2);
  };
  return [
    side([[0.125, 0.008], [0.125, 0.016], [-0.14, 0.016], [-0.14, 0.008]], 0.088, 0),
    side([[0.118, 0.026], [0.112, 0.06], [0.116, 0.1], [0.06, 0.088], [0.0, 0.102], [-0.045, 0.072], [-0.045, 0.026]], 0.078, 5),
    side([[-0.05, 0.026], [-0.05, 0.068], [-0.1, 0.05], [-0.13, 0.034], [-0.132, 0.026]], 0.08, 0),
  ];
}

/** The snack bar's board: what the kitchen has, in three lit panels. */
function menuBoard(): { mesh: THREE.Mesh; texture: THREE.Texture } {
  const w = 1536;
  const h = 250;
  const [cv, g] = canvas(w, h);
  const texture = textureOf(cv);
  const draw = () => {
    g.fillStyle = '#0a1030';
    g.fillRect(0, 0, w, h);
    const lists: [string, string, BarItem[]][] = [
      ['BITES', PIN, BAR_MENU.filter((i) => i.kind === 'food').slice(0, 4)],
      ['DRINKS', CYAN, BAR_MENU.filter((i) => i.kind === 'drink').slice(0, 4)],
      ['TREATS', GOLD, BAR_MENU.filter((i) => ['macarons', 'birthday-cake', 'energy-drink', 'margarita'].includes(i.id))],
    ];
    lists.forEach(([title, color, items], k) => {
      const x = 24 + k * (w / 3);
      const r = x + w / 3 - 52;
      g.fillStyle = 'rgba(120,150,255,0.10)';
      g.fillRect(x - 12, 12, w / 3 - 24, h - 24);
      g.fillStyle = color;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.font = `italic 800 42px Kanit, sans-serif`;
      g.fillText(title, x + 4, 62);
      g.font = '600 28px Rubik, sans-serif';
      items.forEach((it, n) => {
        const y = 104 + n * 38;
        g.fillStyle = '#eef1ff';
        g.textAlign = 'left';
        g.fillText(it.name, x + 4, y, w / 3 - 170);
        g.fillStyle = color;
        g.textAlign = 'right';
        g.fillText(`$${Math.round(it.price / DOLLAR)}`, r, y);
      });
    });
    texture.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  const m = own(new THREE.MeshBasicMaterial({ map: texture }), 'menu');
  return { mesh: new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6 * (h / w)), m), texture };
}

/** A counter along z: a glowing fascia, a white top, a place for your feet. */
function counter(kit: Kit, skin: NonNullable<Kit['skin']>, c: { x0: number; x1: number; z0: number; z1: number }, pad: Look, glow: THREE.Color): void {
  skin.box(soot, c.x0 + 0.08, c.x1, 0, 0.1, c.z0, c.z1);
  skin.box(navy, c.x0, c.x1, 0.1, 1.05, c.z0, c.z1);
  const n = Math.round((c.z1 - c.z0) / 0.34);
  for (let i = 0; i < n; i++) {
    const a = c.z0 + ((i + 0.5) * (c.z1 - c.z0)) / n;
    skin.add(new THREE.CylinderGeometry(0.15, 0.15, 0.72, 16, 1, false, Math.PI, Math.PI), pad, new THREE.Matrix4().makeTranslation(c.x0, 0.56, a));
  }
  skin.box(white, c.x0 - 0.2, c.x1 + 0.03, 1.05, 1.1, c.z0 - 0.04, c.z1 + 0.04);
  for (const y of [0.155, 1.0]) kit.light(glow, c.x0 - 0.16, y, (c.z0 + c.z1) / 2, 0.012, 0.014, c.z1 - c.z0);
  kit.solid(c.x0 - 0.2, c.x1, c.z0, c.z1, 1.1);
  kit.shade(c.x0 - 0.15, c.x1, c.z0, c.z1, 1);
}
