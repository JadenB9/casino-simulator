// 2.2: what grows, flows and glows round the greens of Lucky Links: the lagoon and its volcano, the
// river's pond, rocks, agaves and flowers, the strings of bulbs, the lanterns.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { hdr } from '../../materials.ts';
import type { Kit } from '../../city/kit.ts';
import { rng } from '../../city/sky.ts';
import type { Look, Skin } from '../../city/street/skin.ts';
import { own } from '../common.ts';
import { fallTexture, rippleTexture } from './art.ts';
import { coral, steel, teal, type V3 } from './turf.ts';

export const sandstone: Look = { of: 'stone', tint: '#e2a083', rough: 0.55 };
/** Boulders (no joints in them, as the edging has). */
const boulder: Look = { of: 'plaster', tint: '#f2a482', rough: 0.55 };
/** The water lies this far under the paths. */
export const WATER = -0.1;

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth noise in space, 0 to 1. */
function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [f(x - i), f(y - j), f(z - k)];
  let s = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) s += hash(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return s;
}

/** A boulder: a lump with its sides broken flat, sunk a little into the ground. */
export function rock(skin: Skin, x: number, y: number, z: number, r: number, seed: number, high: boolean, look: Look = boulder, squash = 0.72): void {
  const n = r > 0.42 ? (high ? 14 : 8) : high ? 10 : 6;
  const g = new THREE.SphereGeometry(1, n, Math.ceil(n * 0.62));
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  // (cut by a few planes, then roughened)
  const cuts = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(hash(seed, i, 1) - 0.5, hash(seed, i, 2) * 0.7 - 0.2, hash(seed, i, 3) - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const c of cuts) {
      const d = v.dot(c) - 0.72;
      if (d > 0) v.addScaledVector(c, -d * 0.86);
    }
    v.multiplyScalar(0.86 + 0.3 * noise3(v.x * 2.3 + seed, v.y * 2.3, v.z * 2.3));
    p.setXYZ(i, v.x * r * (0.9 + hash(seed, 9, 1) * 0.35), v.y * r * squash, v.z * r * (0.9 + hash(seed, 9, 2) * 0.35));
  }
  g.computeVertexNormals();
  skin.add(g, look, new THREE.Matrix4().makeRotationY(seed * 2.4).setPosition(x, y + r * squash * 0.5, z));
  g.dispose();
}

/** A leaf that bends down, `w` wide at its middle, seen from both sides; `fold`: creased along it. */
function blade(skin: Skin, look: Look, a: V3, dir: number, out: number, up: number, droop: number, w: number, n: number, fold: boolean): void {
  const [dx, dz] = [Math.sin(dir), Math.cos(dir)];
  const at = (t: number): V3 => [a[0] + dx * out * t, a[1] + up * t - droop * t * t, a[2] + dz * out * t];
  const wide = (t: number) => w * (t < 0.35 ? 0.55 + t * 1.3 : 1.0 - ((t - 0.35) / 0.65) ** 1.6);
  const lift = fold ? 0.35 : 0;
  for (let i = 0; i < n; i++) {
    const [s, t] = [i / n, (i + 1) / n];
    const [p, q] = [at(s), at(t)];
    const [ws, wt] = [wide(s) / 2, wide(t) / 2];
    const l: V3 = [p[0] - dz * ws, p[1] + ws * lift, p[2] + dx * ws];
    const r: V3 = [p[0] + dz * ws, p[1] + ws * lift, p[2] - dx * ws];
    const l2: V3 = [q[0] - dz * wt, q[1] + wt * lift, q[2] + dx * wt];
    const r2: V3 = [q[0] + dz * wt, q[1] + wt * lift, q[2] - dx * wt];
    if (fold) {
      skin.quad(look, p, r, r2, q);
      skin.quad(look, l, p, q, l2);
    } else skin.quad(look, l, r, r2, l2);
    skin.quad(look, r, l, l2, r2);
  }
}

const GREENS = ['#2f7a5c', '#3f8f6a', '#4f9f86', '#2a6a5a'] as const;

/** An agave: stiff blue-green blades in a rosette. */
export function agave(skin: Skin, x: number, y: number, z: number, r: number, seed: number, high: boolean): void {
  const n = high ? 13 : 9;
  for (let i = 0; i < n; i++) {
    const ring = i < n * 0.55 ? 0 : 1;
    const a = (i / n) * Math.PI * 2 * 1.62 + seed;
    const look: Look = { of: 'plain', tint: ring ? '#8fc0aa' : '#5f9c88', rough: 0.55 };
    blade(skin, look, [x, y + 0.02, z], a, r * (ring ? 0.55 : 1), r * (ring ? 1.05 : 0.75), r * (ring ? 0.12 : 0.34), r * 0.26, high ? 3 : 2, high);
  }
}

/** Long grass. */
export function tuft(skin: Skin, x: number, y: number, z: number, h: number, seed: number, high: boolean, tint?: string): void {
  const n = high ? 12 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const k = 0.6 + hash(seed, i, 4) * 0.5;
    blade(skin, { of: 'plain', tint: tint ?? GREENS[i % 4]!, rough: 0.7 }, [x + Math.sin(a) * 0.03, y, z + Math.cos(a) * 0.03], a, h * 0.55 * k, h * 1.15 * k, h * 0.45 * k, h * 0.055, 2, false);
  }
}

/** A flowering bush: a low dome of pointed leaves, flowers standing on it. */
export function bloom(skin: Skin, x: number, y: number, z: number, r: number, seed: number, high: boolean, flower: string): void {
  /** A place on the dome: where it is, which way is out, which way is down it. */
  const dome = (u: number, a: number, q: number) => {
    const el = Math.acos(1 - u * 0.97);
    const [s, c] = [Math.sin(el), Math.cos(el)];
    return { at: [x + s * Math.cos(a) * q, y + c * q * 0.82 + 0.02, z + s * Math.sin(a) * q] as V3, out: [s * Math.cos(a), c, s * Math.sin(a)] as V3, down: [c * Math.cos(a), -s, c * Math.sin(a)] as V3, side: [-Math.sin(a), 0, Math.cos(a)] as V3 };
  };
  const put = (o: V3, a: V3, k: number, b: V3, j: number, c: V3, i: number): V3 => [o[0] + a[0] * k + b[0] * j + c[0] * i, o[1] + a[1] * k + b[1] * j + c[1] * i, o[2] + a[2] * k + b[2] * j + c[2] * i];
  const n = high ? 66 : 26;
  for (let i = 0; i < n; i++) {
    const p = dome((i + 0.5) / n, i * 2.399963 + seed, r * 0.86);
    const spin = (hash(seed, i, 7) - 0.5) * 1.9;
    const [c, s] = [Math.cos(spin), Math.sin(spin)];
    const along: V3 = [p.down[0] * c + p.side[0] * s, p.down[1] * c + p.side[1] * s, p.down[2] * c + p.side[2] * s];
    const wide: V3 = [p.side[0] * c - p.down[0] * s, p.side[1] * c - p.down[1] * s, p.side[2] * c - p.down[2] * s];
    const l = r * (high ? 0.34 : 0.46) * (0.8 + hash(seed, i, 6) * 0.5);
    const look: Look = { of: 'plain', tint: GREENS[(i * 7 + seed) % 4]!, rough: 0.7 };
    // (its tip stands off, so each leaf has an edge to catch the light)
    skin.quad(look, put(p.at, along, -l * 0.4, wide, 0, p.out, 0), put(p.at, along, l * 0.1, wide, l * 0.27, p.out, l * 0.22), put(p.at, along, l * 0.75, wide, 0, p.out, l * 0.42), put(p.at, along, l * 0.1, wide, -l * 0.27, p.out, l * 0.22));
  }
  const m = high ? 11 : 5;
  for (let i = 0; i < m; i++) {
    const p = dome(((i + 0.35) / m) * 0.86, i * 2.399963 * 1.7 + seed * 3, r * 1.04);
    const s = r * (0.13 + hash(seed, i, 5) * 0.05);
    const petals = high ? 5 : 3;
    for (let k = 0; k < petals; k++) {
      const a = (k / petals) * Math.PI * 2 + i;
      const b = Math.PI / petals;
      const go = (t: number, q: number, up: number) => put(p.at, p.down, Math.cos(t) * q, p.side, Math.sin(t) * q, p.out, up);
      skin.quad({ of: 'plain', tint: flower, rough: 0.6 }, go(a, 0, 0), go(a + b * 0.85, s * 0.75, s * 0.3), go(a, s * 1.25, s * 0.42), go(a - b * 0.85, s * 0.75, s * 0.3));
    }
    if (high) skin.quad({ of: 'plain', tint: '#ffe08a', rough: 0.6 }, put(p.at, p.down, s * 0.24, p.side, 0, p.out, s * 0.24), put(p.at, p.down, 0, p.side, s * 0.24, p.out, s * 0.24), put(p.at, p.down, -s * 0.24, p.side, 0, p.out, s * 0.24), put(p.at, p.down, 0, p.side, -s * 0.24, p.out, s * 0.24));
  }
  // (dark inside, so it isn't hollow)
  const g = new THREE.SphereGeometry(r * 0.84, high ? 12 : 8, high ? 5 : 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.82, 1);
  skin.add(g, { of: 'plain', tint: '#1a463a', rough: 0.9 }, new THREE.Matrix4().makeTranslation(x, y, z));
  g.dispose();
}

/** A saguaro: a ribbed trunk, arms that turn up. */
export function cactus(skin: Skin, x: number, z: number, h: number, seed: number, high: boolean): void {
  const look: Look = { of: 'plain', tint: '#3c8265', rough: 0.75 };
  const ribbed = (r: number, l: number) => {
    const g = new THREE.CapsuleGeometry(r, l, high ? 5 : 3, high ? 22 : 10);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.09 * Math.cos(a * 11);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const put = (g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    skin.add(g, look, new THREE.Matrix4().makeRotationY(seed).setPosition(x, 0, z).multiply(m));
    g.dispose();
  };
  const r = h * 0.075;
  put(ribbed(r, h - r * 2), new THREE.Matrix4().makeTranslation(0, h / 2, 0));
  for (const [s, at, up] of [[1, 0.42, 0.36], [-1, 0.56, 0.24]] as const) {
    const q = r * 0.66;
    const bend = h * 0.1;
    // out from the trunk, round the bend, and up
    put(new THREE.TorusGeometry(bend, q, high ? 10 : 6, high ? 8 : 4, Math.PI / 2).rotateZ(s > 0 ? -Math.PI / 2 : Math.PI), new THREE.Matrix4().makeTranslation(s * (r * 0.8), h * at + bend, 0));
    put(ribbed(q, h * up), new THREE.Matrix4().makeTranslation(s * (r * 0.8 + bend), h * at + bend + (h * up) / 2, 0));
  }
}

/** A bed planted as it goes: rocks, agaves, grasses and flowers along a strip, by a seed. */
export function plant(kit: Kit, x0: number, x1: number, z0: number, z1: number, seed: number, high: boolean, o: { gap?: number; flowers?: readonly string[]; keep?: (x: number, z: number, r: number) => boolean } = {}): void {
  const rnd = rng(seed);
  const skin = kit.skin!;
  const area = (x1 - x0) * (z1 - z0);
  const n = Math.round(area / (o.gap ?? 0.34));
  const taken: [number, number, number][] = [];
  for (let i = 0; i < n * 3 && taken.length < n; i++) {
    const r = 0.14 + rnd() ** 2 * 0.3;
    const x = x0 + r + rnd() * (x1 - x0 - 2 * r);
    const z = z0 + r + rnd() * (z1 - z0 - 2 * r);
    if (taken.some(([a, b, c]) => Math.hypot(a - x, b - z) < (c + r) * 0.92) || (o.keep && !o.keep(x, z, r))) continue;
    taken.push([x, z, r]);
    const k = rnd();
    const s = Math.floor(rnd() * 1000);
    if (k < 0.24) rock(skin, x, 0, z, r * 1.05, s, high);
    else if (k < 0.5) agave(skin, x, 0, z, r * 1.35, s, high);
    else if (k < 0.74) tuft(skin, x, 0, z, r * 2, s, high);
    else bloom(skin, x, 0, z, r * 1.05, s, high, (o.flowers ?? ['#ff7d68', '#ffb35c', '#ff8fb0', '#fff0dc'])[s % (o.flowers?.length ?? 4)]!);
  }
}

// --- water ---------------------------------------------------------------------------------------------------

export class Water {
  readonly group = new THREE.Group();
  readonly own: { dispose(): void }[] = [];
  private readonly time = { value: 0 };
  private readonly falls: THREE.Texture;

  /** `pools`: their outlines (x, z); `lamps`: lights under the water; `sheets`: falls, top edge to foot. */
  constructor(quality: Quality, pools: readonly (readonly (readonly [number, number])[])[], lamps: readonly (readonly [number, number])[], sheets: readonly { at: readonly V3[]; w: number }[]) {
    const size = quality === 'high' ? 512 : 256;
    const ripple = rippleTexture(size);
    this.falls = fallTexture(size / 2);
    this.own.push(ripple, this.falls);
    const pos: number[] = [];
    for (const pool of pools) {
      const pts = pool.map((p) => new THREE.Vector2(...p));
      for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
        const [a, b, c] = t.map((i) => pts[i]!) as [THREE.Vector2, THREE.Vector2, THREE.Vector2];
        const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
        for (const p of up ? [a, b, c] : [a, c, b]) pos.push(p.x, WATER, p.y);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = own(new THREE.MeshBasicMaterial(), 'water');
    const at = lamps.map((l) => new THREE.Vector2(...l));
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time;
      s.uniforms.uRipple = { value: ripple };
      s.uniforms.uLamp = { value: at };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\nuniform float uT;\nuniform sampler2D uRipple;\nuniform vec2 uLamp[ ${at.length} ];`).replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec2 p = vAt.xz;
        float a = texture2D( uRipple, p * 0.31 + vec2( uT * 0.021, uT * 0.013 ) ).r;
        float b = texture2D( uRipple, p * 0.43 - vec2( uT * 0.017, uT * 0.024 ) + 0.37 ).r;
        float net = a * b * 1.7 + min( a, b ) * 0.55;
        float glow = 0.0;
        for ( int i = 0; i < ${at.length}; i ++ ) {
          vec2 d = p - uLamp[ i ];
          glow += 1.0 / ( 1.0 + dot( d, d ) * 1.1 );
        }
        vec3 deepC = vec3( 0.004, 0.072, 0.088 );
        vec3 litC = vec3( 0.02, 0.52, 0.52 );
        outgoingLight = mix( deepC, litC, min( 1.0, glow * 0.62 + 0.06 ) ) + litC * net * ( 0.16 + glow * 0.9 );
        // flatter along it, more of the sky is in it
        vec3 v = normalize( cameraPosition - vAt );
        float f = pow( 1.0 - clamp( v.y + ( a - b ) * 0.1, 0.0, 1.0 ), 3.4 );
        outgoingLight = mix( outgoingLight, vec3( 0.34, 0.16, 0.17 ) + ( a - 0.3 ) * 0.1, f * 0.72 );
        #include <opaque_fragment>`,
      );
    };
    const water = new THREE.Mesh(g, m);
    water.name = 'golf:water';
    this.group.add(water);

    // the falls: a sheet each, thrown out a little as it drops
    const fp: number[] = [];
    const fu: number[] = [];
    for (const { at: line, w } of sheets) {
      let down = 0;
      for (let i = 0; i < line.length - 1; i++) {
        const [p, q] = [line[i]!, line[i + 1]!];
        const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        // (its width lies level, square to the way it falls)
        const [fx, fz] = [line.at(-1)![0] - line[0]![0], line.at(-1)![2] - line[0]![2]];
        const k = w / 2 / (Math.hypot(fx, fz) || 1);
        const s: V3 = [fz * k, 0, -fx * k];
        const v = [
          [q[0] - s[0], q[1], q[2] - s[2], 0, down + len],
          [q[0] + s[0], q[1], q[2] + s[2], w, down + len],
          [p[0] + s[0], p[1], p[2] + s[2], w, down],
          [p[0] - s[0], p[1], p[2] - s[2], 0, down],
        ] as const;
        for (const j of [0, 1, 2, 0, 2, 3]) {
          fp.push(v[j]![0], v[j]![1], v[j]![2]);
          fu.push(v[j]![3] / 0.9, -v[j]![4] / 1.1);
        }
        down += len;
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    const fm = own(new THREE.MeshBasicMaterial({ color: '#a8f2ea', alphaMap: this.falls, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'falls');
    const fall = new THREE.Mesh(fg, fm);
    fall.name = 'golf:falls';
    fall.renderOrder = 2;
    this.group.add(fall);
  }

  update(dt: number, calm: boolean): void {
    const k = calm ? 0.35 : 1;
    this.time.value = (this.time.value + dt * k) % 1000;
    this.falls.offset.y = (this.falls.offset.y + dt * 1.15 * k) % 1;
  }
}

// --- the volcano in the lagoon -----------------------------------------------------------------------------------

export const PEAK = { x: -201.9, z: -1, r: 4, top: 3.25, crater: 0.72 } as const;

/** How high its rock stands at a place, before the water. */
export function peakAt(x: number, z: number): number {
  const [dx, dz] = [x - PEAK.x, z - PEAK.z];
  const r = Math.hypot(dx, dz);
  const a = Math.atan2(dz, dx);
  const wob = 1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5 + 2.2);
  const R = PEAK.r * (0.86 + 0.14 * wob);
  const t = Math.min(1, Math.max(0, (r - PEAK.crater) / (R - PEAK.crater)));
  let h = PEAK.top * (1 - t) ** 1.45;
  // gullies and ledges
  const n = noise3(x * 1.3, 0, z * 1.3) * 0.62 + noise3(x * 2.9, 5, z * 2.9) * 0.38;
  const ridge = Math.abs(Math.sin(a * 7 + n * 2.4)) * 0.3;
  h += (n - 0.5) * 1.15 * Math.sin(Math.min(1, t * 1.4) * Math.PI) - ridge * Math.sin(t * Math.PI) * 0.8;
  if (r < PEAK.crater) h = PEAK.top - 0.5 * (1 - (r / PEAK.crater) ** 2) + (n - 0.5) * 0.12;
  return h - 0.42 * t ** 3;
}

export function peak(quality: Quality, mat: THREE.Material): THREE.Mesh {
  const high = quality === 'high';
  const rings = high ? 28 : 16;
  const seg = high ? 84 : 44;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const k = j / rings;
    const r = k < 0.16 ? Math.max(0.01, k / 0.16) * PEAK.crater : PEAK.crater + ((k - 0.16) / 0.84) * (PEAK.r * 1.06 - PEAK.crater);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const [x, z] = [PEAK.x + Math.cos(a) * r, PEAK.z + Math.sin(a) * r];
      pos.push(x, peakAt(x, z), z);
      const u = (r < PEAK.crater ? (r / PEAK.crater) * 0.33 : 0.33 + ((r - PEAK.crater) / (PEAK.r - PEAK.crater)) * 0.64) / 2;
      uv.push(0.5 + Math.cos(a) * u, 0.5 - Math.sin(a) * u);
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < seg; i++) {
      const o = j * (seg + 1) + i;
      index.push(o, o + seg + 2, o + seg + 1, o, o + 1, o + seg + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.name = 'golf:peak';
  return m;
}

// --- lights -------------------------------------------------------------------------------------------------------

/** A pole for the strings of bulbs. */
export function pole(kit: Kit, x: number, z: number, h = 3.35): void {
  const skin = kit.skin!;
  const at = (y: number) => new THREE.Matrix4().makeTranslation(x, y, z);
  const put = (g: THREE.BufferGeometry, l: Look, y: number) => {
    skin.add(g, l, at(y));
    g.dispose();
  };
  put(new THREE.CylinderGeometry(0.028, 0.036, h, 10), teal, h / 2);
  put(new THREE.CylinderGeometry(0.07, 0.085, 0.16, 12), coral, 0.08);
  put(new THREE.SphereGeometry(0.05, 12, 8), coral, h + 0.03);
  kit.post(x, z, 0.1, h);
  kit.shadeRound(x, z, 0.09, 0.6);
}

/** A string of bulbs between two points, hanging in the middle. */
export function bulbs(kit: Kit, a: V3, b: V3, sag: number, high: boolean, k = 2.5): void {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(3, Math.round(long / 0.5));
  const at = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t);
  const wire: Look = { of: 'plain', tint: '#10201f', rough: 0.8 };
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), high ? 16 : 10, 0.006, 3);
  kit.skin!.add(g, wire);
  g.dispose();
  const warm = hdr('#ffd3a0', 2.5);
  const lamps = Math.max(1, Math.round(long / 1.7));
  for (let i = 1; i < n; i++) {
    const p = at(i / n);
    if (high) kit.skin!.add(new THREE.CylinderGeometry(0.011, 0.015, 0.04, 4, 1, true), wire, new THREE.Matrix4().makeTranslation(p.x, p.y - 0.022, p.z));
    kit.glow.add(new THREE.SphereGeometry(0.03, high ? 7 : 5, high ? 5 : 3).scale(1, 1.25, 1), warm, { x: p.x, y: p.y - 0.07, z: p.z });
  }
  for (let i = 0; i < lamps; i++) {
    const p = at((i + 0.5) / lamps);
    kit.lamp({ x: p.x, y: p.y - 0.05, z: p.z, color: '#ffc68c', k, reach: 5.2, in: 'hall' });
  }
}

/** A round paper lantern hung from the sky, its colour lit from inside. */
export function lantern(kit: Kit, x: number, y: number, z: number, r: number, tint: string, top: number, high: boolean): void {
  const skin = kit.skin!;
  const c = new THREE.Color(tint);
  const body: Look = { of: 'plain', tint, rough: 0.8, lit: [0.85 + c.r * 1.4, 0.55 + c.g * 1.25, 0.4 + c.b * 1.1] };
  const g = new THREE.SphereGeometry(r, high ? 20 : 14, high ? 12 : 10);
  // (ribs round it)
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) / r;
    const k = 1 - 0.035 * (0.5 + 0.5 * Math.cos(v * 26));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.84, p.getZ(i) * k);
  }
  skin.add(g, body, new THREE.Matrix4().makeTranslation(x, y, z));
  g.dispose();
  for (const s of [-1, 1]) skin.add(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.03, 12), teal, new THREE.Matrix4().makeTranslation(x, y + s * r * 0.84, z));
  skin.add(new THREE.CylinderGeometry(0.004, 0.004, top - y - r * 0.84, 4), steel, new THREE.Matrix4().makeTranslation(x, (top + y + r * 0.84) / 2, z));
  kit.lamp({ x, y: y - r, z, color: tint, k: 1.6 + r * 5, reach: 5.5, in: 'hall' });
}
