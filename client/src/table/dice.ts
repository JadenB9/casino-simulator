// Dice: a real tumble that always lands on the faces the server rolled. The throw is worked out
// as a small rigid body (gravity, the bounce and grip of the cloth on each corner) before it's
// shown: a cube tumbles the same whichever numbers are on its faces, so the faces are dealt round
// it such that the one the server rolled is the one that ends on top. Nothing is steered in the
// air. The path is then turned and stretched to end where the table wants the die.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tween, ease } from './tween.ts';
import { savedQuality } from '../render/engine3d.ts';

const SIZE = 0.019; // 19 mm casino dice
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [[0.25, 0.25], [0.75, 0.75]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
};

const high = savedQuality() === 'high';
const PX = high ? 256 : 128;

/** A face as it's lit from inside: clear red resin, brighter toward the edges where light gathers. */
function faceTex(n: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = PX;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b3121c';
  g.fillRect(0, 0, PX, PX);
  if (high) {
    const depth = g.createRadialGradient(PX * 0.5, PX * 0.5, PX * 0.08, PX * 0.5, PX * 0.5, PX * 0.72);
    depth.addColorStop(0, '#8d0a13');
    depth.addColorStop(0.7, '#a90f19');
    depth.addColorStop(1, '#c41824');
    g.fillStyle = depth;
    g.fillRect(0, 0, PX, PX);
  }
  for (const [x, y] of PIPS[n]!) {
    g.fillStyle = 'rgba(60, 0, 4, 0.55)';
    g.beginPath();
    g.arc(x * PX, y * PX, PX * 0.092, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f7f4ec';
    g.beginPath();
    g.arc(x * PX, y * PX, PX * 0.086, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// BoxGeometry face order: +x, -x, +y, -y, +z, -z. Opposite faces sum to 7.
const FACE_ORDER = [3, 4, 1, 6, 2, 5];
const NORMALS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];
let mats: THREE.Material[] | null = null;
let shape: THREE.BufferGeometry | null = null;

export class Die extends THREE.Mesh {
  constructor() {
    mats ??= FACE_ORDER.map((n) => {
      const map = faceTex(n);
      // polished resin: a hard clear surface, and a little of the light that gets in coming back out
      const m = high
        ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.55, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.22 })
        : new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 0.6 });
      m.userData.shared = true;
      map.userData.shared = true;
      return m;
    });
    if (!shape) {
      // casino dice are cut square: only the hairline of the edge is rounded
      shape = high ? new RoundedBoxGeometry(SIZE, SIZE, SIZE, 2, SIZE * 0.055) : new THREE.BoxGeometry(SIZE, SIZE, SIZE);
      shape.userData.shared = true;
    }
    super(shape, mats);
  }
}

// ---- the tumble ---------------------------------------------------------------------------------

/** A throw worked out: the die's middle (m, the cloth at 0) and its turn at every step, `DT` apart. */
export interface Tumble {
  steps: number;
  at: Float32Array;
  turn: Float32Array;
}

const DT = 1 / 600;
const KEEP = 5; // every fifth step is kept
const HALF = SIZE / 2;
const G = 9.81;
/** How much a corner bounces, and how the cloth grips it. */
const BOUNCE = 0.36;
const GRIP = 0.42;
const MAX_S = 2.2;

const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new THREE.Vector3(x * HALF, y * HALF, z * HALF))));

/**
 * Throw a cube along +x from `height` at `speed` m/s, turning at `spin` (rad/s about each axis),
 * from the turn `q0`, and follow it until it lies still on the cloth.
 */
export function tumble(speed: number, height: number, spin: THREE.Vector3, q0: THREE.Quaternion): Tumble {
  const p = new THREE.Vector3(0, Math.max(height, HALF * 1.8), 0);
  const v = new THREE.Vector3(speed, 0.35, 0);
  const w = spin.clone();
  const q = q0.clone();
  const at: number[] = [];
  const turn: number[] = [];
  const r = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const j = new THREE.Vector3();
  const t = new THREE.Vector3();
  const dq = new THREE.Quaternion();
  // per unit mass: a cube's inertia is the same about every axis
  const I = (SIZE * SIZE) / 6;
  let calm = 0;
  for (let i = 0; i * DT < MAX_S; i++) {
    if (i % KEEP === 0) {
      at.push(p.x, p.y, p.z);
      turn.push(q.x, q.y, q.z, q.w);
    }
    v.y -= G * DT;
    p.addScaledVector(v, DT);
    dq.set(w.x * DT * 0.5, w.y * DT * 0.5, w.z * DT * 0.5, 0).multiply(q);
    q.set(q.x + dq.x, q.y + dq.y, q.z + dq.z, q.w + dq.w).normalize();
    let deepest = 0;
    let touching = 0;
    for (const c of CORNERS) {
      r.copy(c).applyQuaternion(q);
      const y = p.y + r.y;
      if (y > 0.0002) continue;
      touching++;
      deepest = Math.min(deepest, y);
      vc.copy(w).cross(r).add(v);
      if (vc.y >= 0) continue;
      // the push that stops the corner going through the cloth (and throws it back, if it came hard)
      const kn = 1 + (r.x * r.x + r.z * r.z) / I;
      const jn = (-(1 + (vc.y < -0.12 ? BOUNCE : 0)) * vc.y) / kn;
      // the cloth's grip along the table, up to its share of that push
      t.set(vc.x, 0, vc.z);
      const slip = t.length();
      j.set(0, jn, 0);
      if (slip > 1e-6) {
        t.multiplyScalar(1 / slip);
        const kt = 1 + (r.y * r.y + (r.x * t.z - r.z * t.x) ** 2) / I;
        j.addScaledVector(t, -Math.min(GRIP * jn, slip / kt));
      }
      v.add(j);
      w.addScaledVector(r.cross(j), 1 / I);
    }
    if (deepest < 0) p.y -= deepest * 0.6;
    if (touching > 0) {
      // the nap takes the last of it
      v.multiplyScalar(1 - 1.2 * DT);
      w.multiplyScalar(1 - 3.5 * DT);
    }
    calm = touching >= 3 && v.lengthSq() < 0.0009 && w.lengthSq() < 0.9 ? calm + 1 : 0;
    if (calm > 24) break;
  }
  // flat on its face, whatever hair of a tilt is left
  const up = upAxis(q);
  const flat = new THREE.Quaternion().setFromUnitVectors(NORMALS[up]!.clone().applyQuaternion(q), NORMALS[2]!).multiply(q);
  at.push(p.x, HALF, p.z);
  turn.push(flat.x, flat.y, flat.z, flat.w);
  return { steps: at.length / 3, at: Float32Array.from(at), turn: Float32Array.from(turn) };
}

/** Which of the die's own six sides (NORMALS' order) points up most under `q`. */
export function upAxis(q: THREE.Quaternion): number {
  let best = 0;
  let y = -2;
  NORMALS.forEach((n, i) => {
    const u = _u.copy(n).applyQuaternion(q).y;
    if (u > y) {
      y = u;
      best = i;
    }
  });
  return best;
}
const _u = new THREE.Vector3();

/** The turn (one of the cube's own) that puts the side with face `n` where side `axis` is. */
export function dealFaces(n: number, axis: number): THREE.Quaternion {
  const from = NORMALS[FACE_ORDER.indexOf(n)]!;
  const to = NORMALS[axis]!;
  if (from.dot(to) < -0.5) {
    // opposite sides: half a turn about any other axis of the cube
    const about = Math.abs(from.x) > 0.5 ? NORMALS[2]! : NORMALS[0]!;
    return new THREE.Quaternion().setFromAxisAngle(about, Math.PI);
  }
  return new THREE.Quaternion().setFromUnitVectors(from, to);
}

/** Throw a die from `from` to rest at `to` (on the cloth), ending with `face` up. `spin` (+-1) varies the throw. */
export async function throwDie(die: Die, from: THREE.Vector3, to: THREE.Vector3, face: number, ms = 1600, spin = 1): Promise<void> {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const far = Math.max(0.02, Math.hypot(dx, dz));
  const heading = new THREE.Quaternion().setFromAxisAngle(NORMALS[2]!, Math.atan2(-dz, dx));
  const back = heading.clone().invert();
  // the throw is worked out heading along +x, from the turn the die has now
  const q0 = back.clone().multiply(die.quaternion);
  const drop = Math.max(0.03, Math.min(0.16, from.y - to.y));
  let speed = 0.55 + far * 1.5;
  let t: Tumble | null = null;
  // three goes at the speed that carries it as far as it has to go; the last few percent are stretched
  for (let i = 0; i < 4; i++) {
    t = tumble(speed, drop, new THREE.Vector3(7 * spin, 5 * spin, -speed / HALF * 0.55), q0);
    const went = Math.max(0.01, t.at[(t.steps - 1) * 3]!);
    if (Math.abs(went / far - 1) < 0.08) break;
    speed = THREE.MathUtils.clamp(speed * (far / went) ** 0.7, 0.12, 6);
  }
  const last = t!.steps - 1;
  const end = new THREE.Quaternion().fromArray(t!.turn, last * 4);
  const faces = dealFaces(face, upAxis(end));
  const ex = t!.at[last * 3]!;
  const ez = t!.at[last * 3 + 2]!;
  const stretch = far / Math.max(0.01, ex);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const y0 = from.y - to.y;
  await tween(ms, (k) => {
    const s = k * last;
    const i = Math.min(last - 1, Math.floor(s));
    const f = s - i;
    a.fromArray(t!.at, i * 3).lerp(b.fromArray(t!.at, i * 3 + 3), f);
    // where the table wants it: the drift across taken out toward the end, the reach stretched
    a.set(a.x * stretch, a.y, a.z - ez * (a.x / Math.max(0.01, ex)));
    a.applyQuaternion(heading);
    die.position.set(from.x + a.x, to.y + a.y, from.z + a.z);
    // (from a lower or higher hand than the throw's: eased in over the first tenth)
    if (k < 0.1) die.position.y += (y0 - t!.at[1]!) * (1 - k / 0.1);
    qa.fromArray(t!.turn, i * 4).slerp(qb.fromArray(t!.turn, i * 4 + 4), f);
    die.quaternion.copy(heading).multiply(qa).multiply(faces);
  }, ease.linear);
  die.position.set(to.x, to.y + HALF, to.z);
  die.quaternion.copy(heading).multiply(end).multiply(faces);
}
