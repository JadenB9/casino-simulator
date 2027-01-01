// 2.2: The Speedway's karts, built here: a low floor pan, a bumper right round it, side pods with a
// battery in each, a bucket seat, a fairing with the number on it, four slicks. Every kart on the
// floor, parked or driven, is one of a handful of instanced meshes: the bodies, the wheels, the
// steering wheels, the numbers and the drivers' helmets, so twenty of them cost what one does.
//
// A kart's nose is +z, its left +x, its middle the origin, its wheels on y 0.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Quality } from '../../../render/engine3d.ts';
import { own } from '../common.ts';
import { numberTexture } from './art.ts';

export const KART_COLORS = ['#a6ec1f', '#ff5f14', '#e9edf2', '#1f7dff', '#e8262f', '#ffc21a', '#a6ec1f', '#ff5f14', '#e9edf2', '#1f7dff', '#1b1e24', '#1b1e24', '#1b1e24'] as const;
/** The seat's top where you sit, over the ground, and where the hips are. */
export const SEAT = { y: 0.17, z: -0.2 } as const;
/** The steering wheel's middle, and how far it leans back from upright. */
export const WHEEL_AT = { y: 0.5, z: 0.2, lean: 0.95, r: 0.145 } as const;
const FRONT = { x: 0.5, z: 0.53, r: 0.132 } as const;
const REAR = { x: 0.5, z: -0.53, r: 0.14 } as const;

const DARK = '#16181c';
const BLACK = '#0b0c0e';
const STEEL = '#8d949e';

/** Pieces of one mesh: where they are, their colour, whether they wear the kart's paint, whether they glow. */
class Build {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly how: number[] = [];
  private readonly c = new THREE.Color();

  add(geo: THREE.BufferGeometry, color: string, at?: THREE.Matrix4, paint = 0, glow = 0, shine = 0.5): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (at) g.applyMatrix4(at);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    this.c.set(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.how.push(paint, glow, shine);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }

  /** The same again on the other side. */
  both(geo: () => THREE.BufferGeometry, color: string, at: (s: 1 | -1) => THREE.Matrix4, paint = 0, glow = 0, shine = 0.5): void {
    for (const s of [1, -1] as const) this.add(geo(), color, at(s), paint, glow, shine);
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aKart', new THREE.Float32BufferAttribute(this.how, 3));
    return g;
  }
}

const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function pipe(pts: THREE.Vector3[], r: number, high: boolean, closed = false): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.4);
  return new THREE.TubeGeometry(c, pts.length * (high ? 4 : 2), r, high ? 7 : 4, closed);
}

/** A skin over cross-sections from front to back: each a list of points, all as long. */
function loft(rows: THREE.Vector3[][], flip = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const n = rows[0]!.length;
  for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      if (flip) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The bumper: a band of `h` by `t` metres round a rounded oblong, its outer face rounded. */
function bumper(hw: number, hl: number, r: number, y0: number, h: number, t: number, high: boolean): THREE.BufferGeometry {
  const shape = high
    ? [[-t, 0.02], [-0.012, 0], [0, 0.02], [0.012, h * 0.3], [0.012, h * 0.7], [0, h - 0.02], [-0.012, h], [-t, h - 0.02]]
    : [[-t, 0], [0, 0.01], [0.01, h / 2], [0, h - 0.01], [-t, h]];
  const seg = high ? 7 : 3;
  const ring: [number, number, number, number][] = [];
  for (const [cx, cz, a0] of [[hw - r, hl - r, 0], [-(hw - r), hl - r, 1], [-(hw - r), -(hl - r), 2], [hw - r, -(hl - r), 3]] as const)
    for (let i = 0; i <= seg; i++) {
      const a = (a0 + i / seg) * (Math.PI / 2);
      ring.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
  ring.push(ring[0]!);
  return loft(ring.map(([x, z, nx, nz]) => shape.map(([o, y]) => V3(x + nx * o!, y0 + y!, z + nz * o!))), true);
}

/** The seat: a shell lofted up its back, its sides wrapped round the hips and ribs. */
function seat(high: boolean, grow: number): THREE.BufferGeometry {
  // up the middle of it, from the lip under the knees: z, y, half its width, how far the sides come round
  const spine: [number, number, number, number][] = [
    [0.13, 0.15, 0.15, 0.03],
    [0.04, 0.115, 0.19, 0.06],
    [-0.08, 0.1, 0.205, 0.1],
    [-0.2, 0.115, 0.21, 0.13],
    [-0.3, 0.17, 0.21, 0.145],
    [-0.365, 0.28, 0.21, 0.14],
    [-0.41, 0.42, 0.205, 0.12],
    [-0.445, 0.56, 0.185, 0.085],
    [-0.47, 0.68, 0.14, 0.04],
    [-0.475, 0.735, 0.085, 0.01],
  ];
  const n = high ? 12 : 6;
  const rows = spine.map(([z, y, w, wrap], i) => {
    const a = spine[Math.max(0, i - 1)]!;
    const b = spine[Math.min(spine.length - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // out of the seat's face: up from its bottom, ahead from its back
    const nz = (b[1] - a[1]) / len;
    const ny = -(b[0] - a[0]) / len;
    return Array.from({ length: n + 1 }, (_, k) => {
      const t = (k / n) * 2 - 1;
      const side = Math.abs(t) ** 2.6 * wrap - grow;
      return V3(t * (w + grow) * (1 - 0.08 * Math.abs(t) ** 6), y + ny * side, z + nz * side);
    });
  });
  return loft(rows, grow === 0);
}

/** A kart without what moves. */
function bodyGeometry(high: boolean): THREE.BufferGeometry {
  const b = new Build();
  // (rounded where it shows: thin plates and small pieces stay plain)
  const box = (w: number, h: number, d: number, r: number) => (high && r >= 0.01 ? new RoundedBoxGeometry(w, h, d, r >= 0.02 ? 2 : 1, r) : new THREE.BoxGeometry(w, h, d));
  // the floor pan, the frame's tubes
  b.add(box(0.6, 0.016, 1.3, 0.006), '#20232a', M(0, 0.058, 0.03), 0, 0, 0.45);
  b.both(() => pipe([V3(0.3, 0.085, 0.8), V3(0.3, 0.08, 0.3), V3(0.33, 0.08, -0.2), V3(0.3, 0.09, -0.78)], 0.016, high), STEEL, (s) => M(0, 0, 0).scale(V3(s, 1, 1)), 0, 0, 0.25);
  // round it all: the bumper, a painted band let into it, a soft lower lip
  b.add(bumper(0.655, 0.935, 0.3, 0.085, 0.15, 0.09, high), DARK, undefined, 0, 0, 0.6);
  b.add(bumper(0.669, 0.949, 0.308, 0.128, 0.062, 0.03, high), '#ffffff', undefined, 1, 0, 0.32);
  // the nose: a low wedge from the bumper up to the fairing, and the fairing itself
  {
    const rows = [
      [0.84, 0.3, 0.17],
      [0.74, 0.33, 0.235],
      [0.6, 0.27, 0.27],
      [0.46, 0.2, 0.3],
    ].map(([z, w, y]) => Array.from({ length: 9 }, (_, k) => {
      const t = (k / 8) * 2 - 1;
      return V3(t * w!, y! - Math.abs(t) ** 3 * 0.085, z!);
    }));
    b.add(loft(rows), '#ffffff', undefined, 1, 0, 0.3);
    // the front of it, down to the floor
    b.add(loft([rows[0]!, rows[0]!.map((p) => V3(p.x * 0.98, 0.09, p.z + 0.02))], true), DARK, undefined, 0, 0, 0.6);
  }
  {
    // the number's shield, leaning back to the wheel
    const at = M(0, 0.415, 0.475, -0.72);
    b.add(box(0.25, 0.3, 0.022, 0.01), '#ffffff', at.clone(), 1, 0, 0.3);
    b.add(box(0.215, 0.235, 0.012, 0.005), DARK, M(0, 0.418, 0.4855, -0.72).multiply(M(0, 0.006, 0.004)), 0, 0, 0.5);
    b.both(() => pipe([V3(0.085, 0.08, 0.42), V3(0.085, 0.25, 0.4), V3(0.07, 0.43, 0.43)], 0.011, high), STEEL, (s) => M(0, 0, 0).scale(V3(s, 1, 1)), 0, 0, 0.25);
  }
  // the column, and the pedals
  b.add(pipe([V3(0, 0.08, 0.66), V3(0, 0.27, 0.45), V3(0, WHEEL_AT.y - 0.03, WHEEL_AT.z + 0.045)], 0.013, high), STEEL, undefined, 0, 0, 0.25);
  b.both(() => box(0.07, 0.1, 0.014, 0.005), '#c9ced6', (s) => M(s * 0.17, 0.155, 0.56, -0.35), 0, 0, 0.3);
  b.both(() => pipe([V3(0.17, 0.066, 0.54), V3(0.17, 0.12, 0.557)], 0.008, high), STEEL, (s) => M(0, 0, 0).scale(V3(s, 1, 1)), 0, 0, 0.3);
  // the side pods: painted over a dark tray, a slot of light along each, louvres at the back
  b.both(() => box(0.21, 0.075, 0.8, 0.03), DARK, (s) => M(s * 0.475, 0.115, -0.005), 0, 0, 0.6);
  {
    const pod = () => {
      const rows = [
        [0.4, 0.05, 0.165],
        [0.34, 0.095, 0.215],
        [0.1, 0.1, 0.25],
        [-0.2, 0.1, 0.262],
        [-0.36, 0.09, 0.24],
        [-0.41, 0.06, 0.18],
      ].map(([z, w, y]) => Array.from({ length: 9 }, (_, k) => {
        const a = (k / 8) * Math.PI;
        // a rounded slab: flat on top, its sides down to the tray
        const c = Math.cos(a);
        return V3(Math.sign(c) * Math.min(1, Math.abs(c) * 1.35) * w!, 0.13 + (y! - 0.13) * Math.min(1, Math.sin(a) * 1.9), z!);
      }));
      return loft(rows);
    };
    b.both(pod, '#ffffff', (s) => M(s * 0.475, 0, 0), 1, 0, 0.28);
  }
  b.both(() => box(0.006, 0.016, 0.5, 0.002), '#d8ff7a', (s) => M(s * 0.5795, 0.198, -0.03), 0, 1, 0.5);
  if (high) for (let i = 0; i < 4; i++) b.both(() => box(0.11, 0.006, 0.018, 0.002), BLACK, (s) => M(s * 0.475, 0.2615 - i * 0.0006, -0.1 - i * 0.045, 0.02), 0, 0, 0.7);
  // the batteries either side of the seat, the motor and the axle behind it
  b.both(() => box(0.13, 0.17, 0.3, 0.02), '#23262d', (s) => M(s * 0.3, 0.165, -0.28), 0, 0, 0.5);
  b.both(() => box(0.1, 0.02, 0.24, 0.006), '#ffb21a', (s) => M(s * 0.3, 0.255, -0.28), 0, 0, 0.5);
  b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.22, high ? 20 : 10).rotateZ(Math.PI / 2), '#5c636e', M(0.12, 0.17, -0.66), 0, 0, 0.3);
  if (high) for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.094, 0.094, 0.008, 14).rotateZ(Math.PI / 2), '#3b4049', M(0.035 + i * 0.034, 0.17, -0.66), 0, 0, 0.3);
  b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.94, high ? 12 : 6).rotateZ(Math.PI / 2), STEEL, M(0, REAR.r, REAR.z), 0, 0, 0.25);
  b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.86, high ? 10 : 6).rotateZ(Math.PI / 2), STEEL, M(0, FRONT.r, FRONT.z), 0, 0, 0.25);
  // the orange cables from the batteries to it
  b.both(() => pipe([V3(0.27, 0.27, -0.38), V3(0.22, 0.3, -0.52), V3(0.14, 0.27, -0.63)], 0.011, high), ORANGE_WIRE, (s) => M(0, 0, 0).scale(V3(s, 1, 1)), 0, 0, 0.5);
  // the seat: a shell, and the pad in it
  b.add(seat(high, 0), '#2a2e36', undefined, 0, 0, 0.6);
  b.add(seat(high, 0.014), BLACK, undefined, 0, 0, 0.35);
  b.add(box(0.055, 0.3, 0.014, 0.006), '#ffffff', M(0, 0.47, -0.4475, -0.255), 1, 0, 0.55);
  // the tail: a plate on two stays for the number, a bar of light under it
  b.both(() => pipe([V3(0.16, 0.2, -0.84), V3(0.13, 0.36, -0.8), V3(0.1, 0.5, -0.775)], 0.01, high), STEEL, (s) => M(0, 0, 0).scale(V3(s, 1, 1)), 0, 0, 0.25);
  b.add(box(0.3, 0.2, 0.016, 0.007), DARK, M(0, 0.44, -0.797, -0.14), 0, 0, 0.5);
  b.add(box(0.5, 0.02, 0.012, 0.004), '#ff2a20', M(0, 0.262, -0.91), 0, 1, 0.5);
  b.add(box(0.54, 0.036, 0.03, 0.01), DARK, M(0, 0.262, -0.89), 0, 0, 0.5);
  return b.done();
}
const ORANGE_WIRE = '#ff6a1c';

/** A slick on its rim, 13 cm in radius and 1 wide (scaled to each axle's), turning about x; its outside is +x. */
function wheelGeometry(high: boolean): THREE.BufferGeometry {
  const b = new Build();
  const n = high ? 22 : 12;
  // the tyre's outline: [across, radius] for a width and radius of 1
  const tyre: [number, number][] = high
    ? [[-0.44, 0.56], [-0.5, 0.64], [-0.5, 0.82], [-0.44, 0.95], [-0.34, 0.995], [0, 1], [0.34, 0.995], [0.44, 0.95], [0.5, 0.82], [0.5, 0.64], [0.44, 0.56]]
    : [[-0.46, 0.56], [-0.5, 0.8], [-0.38, 0.99], [0.38, 0.99], [0.5, 0.8], [0.46, 0.56]];
  const turned = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), n).rotateZ(-Math.PI / 2);
  b.add(turned(tyre), '#131417', undefined, 0, 0, 0.75);
  b.add(turned([[0.44, 0.57], [0.4, 0.5], [0.12, 0.46], [0.1, 0]]), '#b9c0ca', undefined, 0, 0, 0.22);
  b.add(turned([[-0.1, 0], [-0.12, 0.46], [-0.44, 0.56]]), '#4a5059', undefined, 0, 0, 0.3);
  // five spokes, the hub and its nut
  for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.1, 0.44, 0.15), '#767d88', new THREE.Matrix4().makeRotationX((i * Math.PI * 2) / 5).multiply(M(0.16, 0.27, 0)), 0, 0, 0.25);
  b.add(new THREE.CylinderGeometry(0.16, 0.19, 0.24, high ? 14 : 8).rotateZ(-Math.PI / 2), '#2a2d33', M(0.18, 0, 0), 0, 0, 0.3);
  b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 6).rotateZ(-Math.PI / 2), ORANGE_WIRE, M(0.32, 0, 0), 0, 0, 0.3);
  return b.done();
}

/** The steering wheel, facing +y, its top toward +z; its middle the origin. */
function steeringGeometry(high: boolean): THREE.BufferGeometry {
  const b = new Build();
  const r = WHEEL_AT.r;
  // flat at the bottom
  const pts = Array.from({ length: high ? 20 : 12 }, (_, i) => {
    const a = (i / (high ? 20 : 12)) * Math.PI * 2;
    return V3(Math.sin(a) * r, 0, Math.max(-0.62, Math.cos(a)) * r);
  });
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), high ? 30 : 14, 0.0145, high ? 7 : 4, true), '#101114', undefined, 0, 0, 0.7);
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) b.add(new THREE.BoxGeometry(0.03, 0.006, r * 0.95), '#3a3f48', new THREE.Matrix4().makeRotationY(a).multiply(M(0, 0, r * 0.48)).scale(V3(1, 1, a === Math.PI ? 0.66 : 1)), 0, 0, 0.3);
  b.add(new THREE.CylinderGeometry(0.038, 0.042, 0.022, high ? 18 : 8), '#1a1c20', undefined, 0, 0, 0.4);
  // a small screen, two buttons
  b.add(new THREE.BoxGeometry(0.07, 0.014, 0.036), '#9dff6a', M(0, 0.012, 0.05), 0, 0.5, 0.5);
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 8), s > 0 ? '#ff5f14' : '#a6ec1f', M(s * 0.062, 0.008, 0.012), 0, 0, 0.4);
  return b.done();
}

/** A full-face helmet round the origin (the middle of the skull), facing +z: the shell, a stripe over it, a dark visor. */
function helmetGeometry(high: boolean, far = false): THREE.BufferGeometry {
  const b = new Build();
  // rings from ear to ear, so the stripe over the top and the visor's edges run along them
  const half = high ? [0, 12, 24, 37, 50, 63, 79] : far ? [0, 24, 50, 79] : [0, 24, 44, 62, 79];
  const rings = [...half, ...(high ? [90] : []), ...half.map((a) => 180 - a).reverse()].map(THREE.MathUtils.degToRad);
  const up = [-15, ...(high ? [3] : []), 21];
  const rest = high ? 22 : far ? 8 : 12;
  const spokes = [...up, ...Array.from({ length: rest - 1 }, (_, i) => 21 + ((i + 1) * 324) / rest)].map(THREE.MathUtils.degToRad);
  const pos: number[] = [];
  for (const t of rings) for (const f of spokes) {
    let x = Math.cos(t) * 0.137;
    let y = Math.sin(t) * Math.sin(f) * 0.15;
    const k0 = Math.sin(t) * Math.cos(f);
    let z = k0 * 0.163;
    // the chin comes forward and the back of the neck is cut off
    if (y < 0 && z > 0) z += 0.03 * Math.min(1, -y / 0.07) * k0 ** 2;
    if (y < -0.105) {
      const k = (-0.105 - y) / 0.045;
      y = -0.105 - k * 0.018;
      x *= 1 - k * 0.3;
      z *= 1 - k * 0.3;
    }
    pos.push(x, y, z);
  }
  const n = spokes.length;
  const faces = { shell: [] as number[], stripe: [] as number[], visor: [] as number[] };
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j;
    const c = i * n + ((j + 1) % n);
    const band = j < up.length - 1 && i >= half.indexOf(24) && i < rings.length - 1 - half.indexOf(24);
    const mid = i >= half.length - 1 && i < rings.length - half.length;
    // (the stripe goes from the visor's brow over the top and down the back)
    const top = mid && Math.sin(((spokes[j]! + (j + 1 < n ? spokes[j + 1]! : spokes[0]! + Math.PI * 2)) / 2)) > -0.3;
    faces[band ? 'visor' : top ? 'stripe' : 'shell'].push(a, c, a + n, c, c + n, a + n);
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  whole.setIndex([...faces.shell, ...faces.stripe, ...faces.visor]);
  whole.computeVertexNormals();
  const part = (index: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', whole.getAttribute('position'));
    g.setAttribute('normal', whole.getAttribute('normal'));
    g.setIndex(index);
    const o = g.toNonIndexed();
    g.dispose();
    return o;
  };
  b.add(part(faces.shell), '#ffffff', undefined, 1, 0, 0.16);
  b.add(part(faces.stripe), '#16181c', undefined, 0, 0, 0.2);
  b.add(part(faces.visor), '#0a0d12', new THREE.Matrix4().makeScale(1.012, 1, 1.012), 0, 0, 0.05);
  b.both(() => new THREE.CylinderGeometry(0.02, 0.02, 0.012, high ? 12 : 6).rotateZ(Math.PI / 2), '#3a3f48', (s) => M(s * 0.137, 0.006, 0.01), 0, 0, 0.3);
  whole.dispose();
  return b.done();
}

/** The karts' paint: the instance's colour only where a vertex wears it, light where it glows. */
function paint(q: Quality, env: THREE.Texture | null): THREE.Material {
  const m = own(
    q === 'high' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08, envMap: env, envMapIntensity: 0.5, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    'kart',
  );
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aKart;\nvarying vec2 vKart;')
      .replace(
        '#include <color_vertex>',
        `vColor = vec4( color, 1.0 );
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, aKart.x );
#endif
	vKart = aKart.yz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKart;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKart.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vKart.x * 2.4;');
  };
  return m;
}

/** Four old slicks, one on the other, the top one in the instance's colour: the origin under the lowest. */
export function stackGeometry(high: boolean, tall: number): THREE.BufferGeometry {
  const b = new Build();
  const n = high ? 14 : 8;
  for (let k = 0; k < tall; k++) {
    const top = k === tall - 1;
    // (each a little off the one under it; only the top one's inside can be seen)
    const at = M(Math.sin(k * 2.4) * 0.012, k * 0.19, Math.cos(k * 3.1) * 0.012);
    const r: [number, number][] = [[0.2, 0.004], [0.268, 0.012], [0.292, 0.06], [0.292, 0.13], [0.268, 0.176]];
    if (top) r.push([0.2, 0.184], [0.135, 0.172], [0.125, 0.06]);
    b.add(new THREE.LatheGeometry((high ? r : r.filter((_, i) => i !== 1 && i !== 3 && i !== 5)).map(([x, y]) => new THREE.Vector2(x, y)), n), top ? '#ffffff' : '#2b2d33', at, top ? 1 : 0, 0, 0.8);
  }
  b.add(new THREE.CircleGeometry(0.2, 8).rotateX(-Math.PI / 2), '#08090a', M(0, tall * 0.19 - 0.14, 0), 0, 0, 1);
  return b.done();
}

/** What a kart looks like this frame. */
export interface KartPose {
  x: number;
  z: number;
  yaw: number;
  /** The front wheels' angle (+ to the left, radians), and how far the wheels have rolled (m). */
  steer: number;
  roll: number;
  /** Leaning: out of a corner, and nose down braking (radians). */
  lean?: number;
  dive?: number;
  /** Off the ground, for a knock or a kerb (m). */
  hop?: number;
}

const _m = new THREE.Matrix4();
const _k = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Every kart there is, drawn together. */
export class Fleet {
  readonly group = new THREE.Group();
  private readonly bodies: THREE.InstancedMesh;
  private readonly wheels: THREE.InstancedMesh;
  private readonly steering: THREE.InstancedMesh;
  private readonly plates: THREE.InstancedMesh;
  readonly helmets: THREE.InstancedMesh;
  private helmetsOn = 0;
  private readonly size: number;

  /** `numbers`: each kart's number, in the order they're drawn in; `helmets` how many heads there may be. */
  constructor(numbers: readonly number[], helmets: number, quality: Quality, env: THREE.Texture | null) {
    const high = quality === 'high';
    const n = (this.size = numbers.length);
    const mat = paint(quality, env);
    const make = (g: THREE.BufferGeometry, m: THREE.Material, count: number, name: string) => {
      const mesh = new THREE.InstancedMesh(g, m, count);
      mesh.name = `karts:${name}`;
      // (they're all over the floor: one box round the lot would always be in view)
      mesh.frustumCulled = false;
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, NOWHERE);
      this.group.add(mesh);
      return mesh;
    };
    this.group.name = 'karts:fleet';
    this.bodies = make(bodyGeometry(high), mat, n, 'bodies');
    this.wheels = make(wheelGeometry(high), mat, n * 4, 'wheels');
    this.steering = make(steeringGeometry(high), mat, n, 'steering');
    this.helmets = make(helmetGeometry(high), mat, helmets, 'helmets');
    const c = new THREE.Color();
    for (const m of [this.wheels, this.steering]) for (let i = 0; i < m.count; i++) m.setColorAt(i, c.set('#ffffff'));
    numbers.forEach((no, i) => this.bodies.setColorAt(i, c.set(KART_COLORS[no - 1] ?? '#ffffff')));
    for (let i = 0; i < helmets; i++) this.helmets.setColorAt(i, c.set('#ffffff'));
    // the numbers: on the shield ahead of the driver, and on the plate at the back
    const plate = new THREE.BufferGeometry();
    {
      const pos: number[] = [];
      const nor: number[] = [];
      const uv: number[] = [];
      for (const [w, h, at] of [
        [0.2, 0.2, M(0, 0.418, 0.4855, -0.72).multiply(M(0, 0.006, 0.0115))],
        [0.185, 0.185, M(0, 0.44, -0.797, -0.14).multiply(M(0, 0, -0.0095, 0, Math.PI))],
      ] as const) {
        const g = new THREE.PlaneGeometry(w, h).applyMatrix4(at).toNonIndexed();
        pos.push(...g.getAttribute('position').array);
        nor.push(...g.getAttribute('normal').array);
        uv.push(...g.getAttribute('uv').array);
        g.dispose();
      }
      plate.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      plate.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      plate.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      plate.setAttribute('aNo', new THREE.InstancedBufferAttribute(new Float32Array(numbers.flatMap((no) => [((no - 1) % 4) / 4, 1 - (Math.floor((no - 1) / 4) + 1) / 4])), 2));
    }
    const face = own(new THREE.MeshLambertMaterial({ map: numberTexture(high ? 1024 : 512) }), 'numbers');
    face.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aNo;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * 0.25 + aNo;');
    };
    this.plates = make(plate, face, n, 'numbers');
  }

  /** Kart i of the list, here; its wheels turned and rolled. */
  put(i: number, p: KartPose): void {
    _k.compose(_p.set(p.x, p.hop ?? 0, p.z), _q.setFromEuler(_e.set(p.dive ?? 0, p.yaw, p.lean ?? 0, 'YXZ')), _s.set(1, 1, 1));
    this.bodies.setMatrixAt(i, _k);
    this.plates.setMatrixAt(i, _k);
    for (let w = 0; w < 4; w++) {
      const front = w < 2;
      const side = w % 2 ? -1 : 1;
      const at = front ? FRONT : REAR;
      // (the right-hand ones turned round, so their outsides face out)
      _e.set(0, (front ? p.steer : 0) + (side < 0 ? Math.PI : 0), 0, 'YXZ');
      _m.makeRotationFromEuler(_e).setPosition(at.x * side, at.r, at.z);
      _m.multiply(_roll.makeRotationX(((p.roll / at.r) % (Math.PI * 2)) * side)).scale(_s.set(front ? 0.125 : 0.18, at.r, at.r));
      this.wheels.setMatrixAt(i * 4 + w, _m.premultiply(_k));
    }
    this.steering.setMatrixAt(i, steeringAt(p.steer, _m).premultiply(_k));
  }

  hide(i: number): void {
    this.bodies.setMatrixAt(i, NOWHERE);
    this.plates.setMatrixAt(i, NOWHERE);
    this.steering.setMatrixAt(i, NOWHERE);
    for (let w = 0; w < 4; w++) this.wheels.setMatrixAt(i * 4 + w, NOWHERE);
  }

  /** The heads that wear a helmet this frame: call once for each, then flush(). */
  helmet(at: THREE.Matrix4, color: THREE.Color): void {
    if (this.helmetsOn >= this.helmets.count) return;
    this.helmets.setMatrixAt(this.helmetsOn, at);
    this.helmets.setColorAt(this.helmetsOn++, color);
  }

  flush(): void {
    for (let i = this.helmetsOn; i < this.helmets.count; i++) this.helmets.setMatrixAt(i, NOWHERE);
    this.helmetsOn = 0;
    for (const m of [this.bodies, this.wheels, this.steering, this.plates, this.helmets]) m.instanceMatrix.needsUpdate = true;
    this.helmets.instanceColor!.needsUpdate = true;
    void this.size;
  }

  dispose(): void {
    for (const m of [this.bodies, this.wheels, this.steering, this.plates, this.helmets]) m.dispose();
  }
}
const _roll = new THREE.Matrix4();

/** The steering wheel in its kart's frame, turned for the front wheels' angle. */
export function steeringAt(steer: number, out: THREE.Matrix4): THREE.Matrix4 {
  return out.makeTranslation(0, WHEEL_AT.y, WHEEL_AT.z).multiply(_roll.makeRotationX(-WHEEL_AT.lean)).multiply(_turn.makeRotationY(steer * 2.3));
}
const _turn = new THREE.Matrix4();

/** A helmet's shell on its own, for the rack (still, instanced by the room). */
export { helmetGeometry, paint as kartPaint };
