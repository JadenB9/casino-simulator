// 2.2: what stands on the nine greens: the turning roulette ring, the loop, the dice, the slot machine
// with its three doors, the bridge, the windmill, the house of cards, the volcano. Each fits the
// numbers the ball rolls by; what moves goes by the server's clock, as it does for the ball.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Quality } from '../../../render/engine3d.ts';
import { CUP_R, DICE, DIE, HOLES, SAILS, gateShut, turfAt } from '../../../../../shared/src/play/golf.ts';
import { hdr } from '../../materials.ts';
import type { Kit } from '../../city/kit.ts';
import type { Look } from '../../city/street/skin.ts';
import { own, type NeonWord } from '../common.ts';
import { ACCENT, CARDS, cardsTexture, type Lava, reelTexture, ringTexture, wheelTexture } from './art.ts';
import { CURB_H, Frame, TURF, chips, coral, cream, dark, deep, steel, teal, timber, white, type V3 } from './turf.ts';

/** How long a door takes to slide (ms). */
const SLIDE = 170;

/** Geometries in one colour each, as one. */
function painted(parts: readonly (readonly [THREE.BufferGeometry, string])[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const list = parts.map(([g, color]) => {
    const n = g.index ? g.toNonIndexed() : g;
    if (n !== g) g.dispose();
    n.deleteAttribute('uv');
    c.set(color);
    const a = new Float32Array(n.getAttribute('position').count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    n.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return n;
  });
  const g = mergeGeometries(list);
  for (const n of list) n.dispose();
  return g;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);

export class Obstacles {
  readonly group = new THREE.Group();
  readonly words: NeonWord[] = [];
  readonly own: { dispose(): void }[] = [];
  /** The lava's light: it breathes, and flares when somebody finishes the course. */
  private readonly hot: { m: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial; k: number }[] = [];
  private flare = 0;
  private ring!: THREE.Mesh;
  private sails!: THREE.Mesh;
  private doors!: THREE.InstancedMesh;
  private lamps!: THREE.InstancedMesh;
  private reels!: THREE.InstancedMesh;
  private bigWheel!: THREE.Mesh;
  private high!: THREE.Group;
  private readonly spin = [0, 0, 0];
  private t = 0;

  constructor(
    private readonly kit: Kit,
    private readonly quality: Quality,
    private readonly lava: Lava,
  ) {
    this.group.name = 'golf:obstacles';
    this.chipsOn();
    this.roulette();
    this.loop();
    this.dice();
    this.slots();
    this.bridge();
    this.windmill();
    this.cards();
    this.volcano();
  }

  private get hi(): boolean {
    return this.quality === 'high';
  }
  private lit(p: THREE.MeshStandardMaterialParameters, name: string): THREE.MeshLambertMaterial | THREE.MeshStandardMaterial {
    if (this.hi) return own(new THREE.MeshStandardMaterial(p), name);
    const { roughness: _r, metalness: _mm, ...rest } = p;
    return own(new THREE.MeshLambertMaterial(rest), name);
  }
  /** A mesh in a hole's frame: x right, y up, z back toward the tee. */
  private hang(m: THREE.Object3D, f: Frame, x: number, y: number, u: number): void {
    const p = f.p(x, y, u);
    m.position.set(...p);
    m.rotation.y = f.yaw;
    this.group.add(m);
  }

  // --- 1: chips to bounce off ------------------------------------------------------------------------------
  private chipsOn(): void {
    const f = new Frame(0, this.kit);
    f.hole.posts!.forEach((p, i) => {
      const [x, y, z] = f.p(p.x, p.y);
      chips(f.skin, x, y, z, p.r, 4, i ? ['#0f6a66', '#e2604e'] : ['#e2604e', '#0f6a66'], this.hi, i);
      this.kit.post(x, z, p.r, 0.2);
      this.kit.shadeRound(x, z, p.r, 0.3);
    });
    // the bank in the corner, capped and lit
    f.box(teal, 1 + 0.12, 1.3, 6.3, 7.9, -TURF, 0.3);
    f.box(teal, -0.4, 1.3, 7.6 + 0.12, 7.9, -TURF, 0.3);
    for (const k of [0, 1, 2, 3]) f.add(new THREE.SphereGeometry(0.05, 12, 8), steel, 1.21, 6.45 + k * 0.35, 0.34);
  }

  // --- 2: the ring that turns round the cup, and the big wheel behind it ---------------------------------------
  private roulette(): void {
    const f = new Frame(1, this.kit);
    const r = f.hole.ring!;
    const top = 0.075;
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const seg = this.hi ? 26 : 14;
    const quad = (v: V3[], n: V3[], t: [number, number][]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...v[i]!);
        nor.push(...n[i]!);
        uv.push(...t[i]!);
      }
    };
    for (let g = 0; g < r.gaps; g++) {
      const [a0, a1] = [(g / r.gaps + r.half) * Math.PI * 2, ((g + 1) / r.gaps - r.half) * Math.PI * 2];
      const at = (a: number, q: number, u: number): V3 => [Math.cos(a) * q, u, -Math.sin(a) * q];
      for (let k = 0; k < seg; k++) {
        const a = a0 + ((a1 - a0) * k) / seg;
        const b = a0 + ((a1 - a0) * (k + 1)) / seg;
        const [ua, ub] = [a / (Math.PI * 2), b / (Math.PI * 2)];
        const up: V3 = [0, 1, 0];
        quad([at(a, r.r0, top), at(a, r.r1, top), at(b, r.r1, top), at(b, r.r0, top)], [up, up, up, up], [[ua, 1], [ua, 0], [ub, 0], [ub, 1]]);
        const o = (t: number, s: number): V3 => [Math.cos(t) * s, 0, -Math.sin(t) * s];
        quad([at(a, r.r1, 0.002), at(b, r.r1, 0.002), at(b, r.r1, top), at(a, r.r1, top)], [o(a, 1), o(b, 1), o(b, 1), o(a, 1)], [[ua, 0.02], [ub, 0.02], [ub, 0.1], [ua, 0.1]]);
        quad([at(b, r.r0, 0.002), at(a, r.r0, 0.002), at(a, r.r0, top), at(b, r.r0, top)], [o(b, -1), o(a, -1), o(a, -1), o(b, -1)], [[ub, 0.02], [ua, 0.02], [ua, 0.1], [ub, 0.1]]);
      }
      for (const [a, s] of [[a0, -1], [a1, 1]] as const) {
        const n: V3 = [-Math.sin(a) * s, 0, -Math.cos(a) * s];
        const v = [at(a, r.r0, 0.002), at(a, r.r1, 0.002), at(a, r.r1, top), at(a, r.r0, top)];
        quad(s > 0 ? [v[1]!, v[0]!, v[3]!, v[2]!] : v, [n, n, n, n], [[0, 0.03], [0.01, 0.03], [0.01, 0.1], [0, 0.1]]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const tex = ringTexture();
    this.own.push(tex);
    this.ring = new THREE.Mesh(geo, this.lit({ map: tex, roughness: 0.32, metalness: 0.25 }, 'ring'));
    this.ring.name = 'golf:ring';
    this.hang(this.ring, f, r.x, r.y, 0);
    // a star of inlays round the cup
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const at = (q: number, d: number) => f.p(r.x + Math.cos(a + d) * q, r.y + Math.sin(a + d) * q, 0.0035);
      f.skin.quad(k % 2 ? coral : cream, at(0.16, 0), at(0.3, -0.16), at(0.56, 0), at(0.3, 0.16));
    }
    // the big wheel on the wall: a rim with bulbs round it, the face turning slowly
    const face = wheelTexture(this.hi ? 1024 : 512);
    this.own.push(face);
    const [wx, , wz] = [f.p(0, 8.2)[0], 0, -15.24];
    const R = 1.42;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, this.hi ? 72 : 40), this.lit({ map: face, roughness: 0.35, transparent: false }, 'wheel'));
    disc.position.set(wx, 2.02, wz + 0.1);
    this.bigWheel = disc;
    this.group.add(disc);
    const skin = f.skin;
    const at = new THREE.Matrix4().makeTranslation(wx, 2.02, wz);
    skin.add(new THREE.TorusGeometry(R + 0.06, 0.1, this.hi ? 14 : 8, this.hi ? 72 : 36), teal, at);
    skin.add(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.1, 48).rotateX(Math.PI / 2), deep, new THREE.Matrix4().makeTranslation(wx, 2.02, wz - 0.06));
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      this.kit.glow.add(new THREE.SphereGeometry(0.03, 8, 6), hdr(k % 2 ? '#ffd9a0' : '#ff8f7a', 2.3), { x: wx + Math.cos(a) * (R + 0.06), y: 2.02 + Math.sin(a) * (R + 0.06), z: wz + 0.1 });
    }
    // it stands on two feet in the bed
    for (const s of [-1, 1]) skin.box(teal, wx + s * 0.9 - 0.08, wx + s * 0.9 + 0.08, 0, 1.1, wz - 0.1, wz + 0.04);
    this.kit.lamp({ x: wx, y: 3.3, z: wz + 1.1, color: '#ffd9ae', k: 3, reach: 4, in: 'hall' });
  }

  // --- 3: the loop --------------------------------------------------------------------------------------------------
  private loop(): void {
    const f = new Frame(2, this.kit);
    const l = f.hole.loop!;
    const yc = (l.y + l.y2) / 2;
    const n = this.hi ? 48 : 26;
    const half = l.half - 0.01;
    // once over, drifting left as it goes, with a straight piece at each end
    const path = (t: number): { x: number; y: number; u: number; a: number } => {
      const a = t * Math.PI * 2;
      return { x: l.x + (l.x2 - l.x) * t, y: yc + Math.sin(a) * l.r, u: l.r * (1 - Math.cos(a)), a };
    };
    const at = (t: number, side: number, off: number): V3 => {
      const p = path(t);
      // (off: toward the middle of the loop)
      return f.p(p.x + side, p.y - Math.sin(p.a) * off, p.u + Math.cos(p.a) * off + 0.004);
    };
    for (let k = 0; k < n; k++) {
      const [a, b] = [k / n, (k + 1) / n];
      const stripe = Math.floor(k / (n / 12)) % 2 ? coral : white;
      f.skin.quad(stripe, at(a, -half, 0), at(a, half, 0), at(b, half, 0), at(b, -half, 0));
      f.skin.quad(teal, at(a, half, -0.018), at(a, -half, -0.018), at(b, -half, -0.018), at(b, half, -0.018));
      for (const s of [-1, 1]) {
        const e = s * half;
        const o = s * (half + 0.014);
        const q: V3[] = [at(a, o, -0.018), at(b, o, -0.018), at(b, o, 0.05), at(a, o, 0.05)];
        const i: V3[] = [at(b, e, 0), at(a, e, 0), at(a, e, 0.05), at(b, e, 0.05)];
        const t: V3[] = [at(a, o, 0.05), at(b, o, 0.05), at(b, e, 0.05), at(a, e, 0.05)];
        for (const v of [q, i, t]) f.skin.quad(teal, ...((s > 0 ? v : [v[1]!, v[0]!, v[3]!, v[2]!]) as [V3, V3, V3, V3]));
      }
    }
    // bulbs along both of its edges
    const m = this.hi ? 26 : 18;
    for (const s of [-1, 1])
      for (let k = 1; k < m; k++) {
        const [x, y, z] = at(k / m, s * (half + 0.03), 0.02);
        this.kit.glow.add(new THREE.SphereGeometry(0.014, 7, 5), hdr(s > 0 ? '#ffb38a' : '#8ff0e0', 2.4), { x, y, z });
      }
    // its two legs, and the walls that lead the ball in
    for (const s of [-1, 1]) {
      const x = s * 0.44;
      f.add(new THREE.CylinderGeometry(0.02, 0.026, l.r + 0.06, 12), steel, x, yc, (l.r + 0.06) / 2);
      f.add(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 10), steel, s * 0.33, yc, l.r, 0, 0, Math.PI / 2);
      f.add(new THREE.SphereGeometry(0.034, 12, 8), coral, x, yc, l.r + 0.07);
    }
    for (const b of f.hole.blocks!) {
      const pts = b.map((p) => [p[0], p[1]] as const);
      const h = 0.11;
      for (let i = 0; i < pts.length; i++) {
        const [a, c] = [pts[i]!, pts[(i + 1) % pts.length]!];
        f.skin.quad(cream, f.p(...a, 0), f.p(...c, 0), f.p(...c, h), f.p(...a, h));
      }
      f.skin.quad(teal, f.p(...pts[0]!, h), f.p(...pts[1]!, h), f.p(...pts[2]!, h), f.p(...pts[3]!, h));
    }
    f.solid(-0.95, 0.95, 3.5, 4.2, 1, { cam: false });
    // (a camera sees past it on both sides, and over it)
    f.solid(l.x2 - l.half, l.x + l.half, yc - 0.3, yc + 0.3, l.r * 2 + 0.03, { walk: false });
    // (round the sides of the raised green, not over them)
    for (const x of [-1, 1]) f.solid(x - 0.08, x + 0.08, 5.5, 9.5, 0.6, { cam: false });
    f.solid(-0.9, 0.9, 9.92, 10.1, 0.6, { cam: false });

    // the High Roller itself, turning in the corner behind the green
    const wheel = new THREE.Group();
    const R = 1.42;
    const parts: [THREE.BufferGeometry, string][] = [];
    const seg = this.hi ? 56 : 32;
    for (const z of [-0.17, 0.17]) {
      parts.push([new THREE.TorusGeometry(R, 0.028, 8, seg).translate(0, 0, z), '#f4ead8']);
      parts.push([new THREE.TorusGeometry(R * 0.72, 0.014, 6, seg).translate(0, 0, z), '#e2604e']);
      for (let k = 0; k < 12; k++) parts.push([new THREE.CylinderGeometry(0.011, 0.011, R, 6).translate(0, R / 2, 0).rotateZ((k / 12) * Math.PI * 2).translate(0, 0, z), '#f4ead8']);
    }
    parts.push([new THREE.CylinderGeometry(0.1, 0.1, 0.5, 20).rotateX(Math.PI / 2), '#e2604e']);
    const turning = new THREE.Mesh(painted(parts), this.lit({ vertexColors: true, roughness: 0.4 }, 'high-roller'));
    const bulbs: [THREE.BufferGeometry, string][] = [];
    for (let k = 0; k < 36; k++) for (const z of [-0.2, 0.2]) bulbs.push([new THREE.SphereGeometry(0.02, 6, 5).translate(R + 0.01, 0, z).rotateZ((k / 36) * Math.PI * 2), k % 3 === 0 ? '#ff8f7a' : k % 3 === 1 ? '#ffe0ac' : '#7ef0dd']);
    const shine = own(new THREE.MeshBasicMaterial({ vertexColors: true }), 'high-roller-bulbs');
    shine.color.setScalar(2.2);
    const dots = new THREE.Mesh(painted(bulbs), shine);
    turning.name = 'wheel';
    dots.name = 'bulbs';
    // the cabins hang level as it goes round
    const cab = painted([
      [new THREE.SphereGeometry(0.105, 14, 10).scale(1, 0.92, 1), '#0f6a66'],
      [new THREE.CylinderGeometry(0.1065, 0.1065, 0.07, 14, 1, true).translate(0, 0.01, 0), '#ffe7bd'],
      [new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6).translate(0, 0.16, 0), '#f4ead8'],
    ]);
    const cabins = new THREE.InstancedMesh(cab, turning.material as THREE.Material, 12);
    cabins.name = 'cabins';
    cabins.frustumCulled = false;
    wheel.add(turning, dots, cabins);
    const at2: V3 = [-218.15, 1.78, -14.35];
    wheel.position.set(...at2);
    wheel.rotation.y = Math.PI / 4;
    this.high = wheel;
    this.group.add(wheel);
    const legs = new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(at2[0], 0, at2[2]);
    for (const z of [-0.3, 0.3])
      for (const s of [-1, 1]) f.skin.add(new THREE.CylinderGeometry(0.03, 0.045, 1.9, 10), teal, new THREE.Matrix4().makeRotationZ(s * 0.35).setPosition(s * 0.33, 0.9, z).premultiply(legs));
    f.skin.add(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 14).rotateX(Math.PI / 2), steel, new THREE.Matrix4().makeTranslation(0, 1.78, 0).premultiply(legs));
    this.kit.lamp({ x: at2[0] + 0.8, y: 3.2, z: at2[2] + 0.8, color: '#ffd9ae', k: 2.6, reach: 4, in: 'hall' });
  }

  // --- 4: three dice the size of a stool --------------------------------------------------------------------------------
  private dice(): void {
    const f = new Frame(3, this.kit);
    const looks: [Look, Look][] = [[coral, white], [white, { of: 'plain', tint: '#12323a', rough: 0.3 }], [{ of: 'plain', tint: '#138a80', rough: 0.34 }, white]];
    DICE.forEach((d, i) => {
      const ry = Math.atan2(d.s, d.c);
      die(f, d.x, d.y, DIE, ry, looks[i]![0], looks[i]![1], this.hi, i);
      const [x, , z] = f.p(d.x, d.y);
      this.kit.col.box(x, z, DIE, DIE, f.yaw + ry, DIE + TURF);
    });
  }

  // --- 5: the slot machine ------------------------------------------------------------------------------------------------
  private slots(): void {
    const f = new Frame(4, this.kit);
    const [y0, y1] = [4.4, 5.5];
    const W = 1.13;
    const red: Look = { of: 'plain', tint: '#df5747', rough: 0.26 };
    const gold: Look = { of: 'plain', tint: '#f0c67c', rough: 0.3, metal: 0.55 };
    // the foot, with its three ways through
    for (const b of f.hole.blocks!) {
      const [a, c] = [b[0]![0], b[1]![0]];
      f.box(red, a < -0.9 ? -W : a, c > 0.9 ? W : c, y0, y1, 0, 0.36);
    }
    f.box(red, -W, W, y0, y1, 0.36, 0.56);
    for (let i = 0; i < 3; i++) {
      const x = -0.6 + i * 0.6;
      // (a dark way through, a lit frame round its door)
      f.box(dark, x - 0.2, x + 0.2, y0 + 0.02, y1 - 0.02, 0.35, 0.358);
      for (const s of [-1, 1]) f.box(gold, x + s * 0.212 - 0.012, x + s * 0.212 + 0.012, y0 - 0.014, y0 + 0.002, 0.002, 0.37);
      f.box(gold, x - 0.224, x + 0.224, y0 - 0.014, y0 + 0.002, 0.35, 0.374);
      for (const s of [-1, 1]) f.box(gold, x + s * 0.212 - 0.012, x + s * 0.212 + 0.012, y1 - 0.002, y1 + 0.014, 0.002, 0.37);
      f.box(gold, x - 0.224, x + 0.224, y1 - 0.002, y1 + 0.014, 0.35, 0.374);
    }
    // the body, open in front where the reels are
    const back = y0 + 0.5;
    f.box(red, -W, W, back, y1, 0.56, 1.9);
    f.box(red, -W, -0.9, y0, back, 0.56, 1.9);
    f.box(red, 0.9, W, y0, back, 0.56, 1.9);
    f.box(red, -0.9, 0.9, y0, back, 0.56, 0.74);
    f.box(red, -0.9, 0.9, y0, back, 1.34, 1.9);
    f.box(dark, -0.9, 0.9, back - 0.012, back - 0.004, 0.74, 1.34);
    for (const x of [-0.3, 0.3]) f.box(gold, x - 0.035, x + 0.035, y0 + 0.01, y0 + 0.06, 0.74, 1.34);
    for (const [a, b] of [[0.7, 0.74], [1.34, 1.38]] as const) f.box(gold, -0.94, 0.94, y0 - 0.02, y0 + 0.03, a, b);
    for (const s of [-1, 1]) f.box(gold, s * 0.92 - 0.02, s * 0.92 + 0.02, y0 - 0.02, y0 + 0.03, 0.74, 1.34);
    // the line across the reels that pays
    this.kit.light(hdr('#ff5a4a', 2), ...f.p(0, y0 - 0.012, 1.04), ...(f.hole.q % 2 ? [0.006, 0.01, 1.78] : [1.78, 0.01, 0.006]) as [number, number, number]);
    // the crown: an arch over the top with the name in it, lit all round
    const arch = new THREE.Shape();
    arch.moveTo(-W, 0);
    arch.lineTo(W, 0);
    arch.lineTo(W, 0.1);
    arch.absellipse(0, 0.1, W, 0.58, 0, Math.PI, false);
    f.add(new THREE.ExtrudeGeometry(arch, { depth: 0.62, bevelEnabled: false, curveSegments: this.hi ? 28 : 14 }).translate(0, 0, -0.62), teal, 0, y0 + 0.1, 1.9);
    f.box(gold, -W - 0.02, W + 0.02, y0 - 0.02, y1 + 0.02, 1.885, 1.925);
    for (let k = 0; k <= 16; k++) {
      const a = (k / 16) * Math.PI;
      const [x, y, z] = f.p(Math.cos(a) * (W - 0.05), y0 + 0.085, 2 + Math.sin(a) * 0.53);
      this.kit.glow.add(new THREE.SphereGeometry(0.022, 8, 6), hdr(k % 2 ? '#ffe0ac' : '#ff9d86', 2.6), { x, y, z });
    }
    const name = f.p(0, y0 + 0.075, 2.2);
    this.words.push({ text: 'Three Reels', color: '#ffcf66', x: name[0], y: name[1], z: name[2], h: 0.2, ry: f.yaw, font: 'italic 800 @px Kanit, Rubik, sans-serif' });
    // side panels, buttons on a ledge, the lever
    for (const s of [-1, 1]) {
      for (const u of [0.62, 1.28]) {
        f.box(cream, s * W - (s > 0 ? 0 : 0.012), s * W + (s > 0 ? 0.012 : 0), y0 + 0.14, y1 - 0.14, u, u + 0.54);
        // a row of diamonds on each
        for (let k = 0; k < 3; k++) {
          const [my, mu] = [y0 + 0.14 + ((k + 0.5) * (y1 - y0 - 0.28)) / 3, u + 0.27];
          for (const [look, h, o] of [[k === 1 ? coral : teal, 0.2, 0.0145], [cream, 0.1, 0.017]] as const) {
            const x = s * (W + o);
            const v: V3[] = [f.p(x, my - h * 0.62, mu), f.p(x, my, mu - h), f.p(x, my + h * 0.62, mu), f.p(x, my, mu + h)];
            f.skin.quad(look, ...((s > 0 ? v : [v[0]!, v[3]!, v[2]!, v[1]!]) as [V3, V3, V3, V3]));
          }
        }
      }
    }
    f.box(cream, -0.96, 0.96, y1, y1 + 0.012, 0.62, 1.82);
    f.box(teal, -0.86, 0.86, y1 + 0.012, y1 + 0.022, 0.72, 1.72);
    f.add(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 20), steel, W + 0.06, y0 + 0.42, 0.98, 0, 0, Math.PI / 2);
    f.add(new THREE.CylinderGeometry(0.02, 0.024, 0.66, 12), steel, W + 0.12, y0 + 0.37, 1.3, 0, 0.16);
    f.add(new THREE.SphereGeometry(0.075, 20, 14), coral, W + 0.12, y0 + 0.315, 1.65);
    f.solid(-W - 0.05, W + 0.05, y0, y1, 2.5);
    this.kit.shade(...(Object.values(span(f, -W, W, y0, y1)) as [number, number, number, number]), 1.4);

    // the doors, the lamps over them, the reels
    const mat = this.lit({ color: '#f2e6d2', roughness: 0.3, metalness: 0.1 }, 'doors');
    this.doors = new THREE.InstancedMesh(
      painted([
        [new THREE.BoxGeometry(0.4, 0.345, 0.024), '#f2e6d2'],
        [new THREE.BoxGeometry(0.34, 0.03, 0.03).translate(0, 0.09, 0), '#e2604e'],
        [new THREE.BoxGeometry(0.34, 0.03, 0.03).translate(0, 0.02, 0), '#e2604e'],
        [new THREE.BoxGeometry(0.34, 0.03, 0.03).translate(0, -0.05, 0), '#e2604e'],
      ]),
      mat,
      3,
    );
    mat.vertexColors = true;
    this.doors.name = 'golf:doors';
    const glow = own(new THREE.MeshBasicMaterial({ color: '#ffffff' }), 'door-lamps');
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.03, 0.012), glow, 3);
    this.lamps.name = 'golf:door-lamps';
    const sheet = reelTexture(this.hi ? 1 : 0.5);
    this.own.push(sheet);
    const drum = new THREE.CylinderGeometry(0.34, 0.34, 0.52, this.hi ? 48 : 24, 1, true).rotateZ(Math.PI / 2);
    const u = drum.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, 1 - u.getY(i), u.getX(i));
    this.reels = new THREE.InstancedMesh(drum, this.lit({ map: sheet, roughness: 0.4, emissive: '#ffffff', emissiveMap: sheet, emissiveIntensity: 0.32 }, 'reels'), 3);
    this.reels.name = 'golf:reels';
    for (const m of [this.doors, this.lamps, this.reels]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    f.lamp(0, 2.9, 2.9, '#ffe2bd', 3.2, 4);
  }

  // --- 6: the bridge ------------------------------------------------------------------------------------------------------
  private bridge(): void {
    const f = new Frame(5, this.kit);
    const [a, b] = f.hole.pads!;
    const n = 12;
    const up = (y: number) => turfAt(f.hole, (a!.x0 + a!.x1) / 2, y);
    for (const [x, s] of [[a!.x0, -1], [a!.x1, 1]] as const) {
      // a beam under each side, bowed below as a footbridge is
      for (let k = 0; k < n; k++) {
        const [p, q] = [a!.y0 + ((b!.y1 - a!.y0) * k) / n, a!.y0 + ((b!.y1 - a!.y0) * (k + 1)) / n];
        const low = (y: number) => up(y) - 0.06 - 0.16 * Math.abs((y - a!.y1) / (a!.y1 - a!.y0)) ** 2;
        const o = x + s * 0.05;
        const v: V3[] = [f.p(o, p, low(p)), f.p(o, q, low(q)), f.p(o, q, up(q) + 0.004), f.p(o, p, up(p) + 0.004)];
        const t: V3[] = [f.p(x, p, up(p) + 0.004), f.p(o, p, up(p) + 0.004), f.p(o, q, up(q) + 0.004), f.p(x, q, up(q) + 0.004)];
        f.skin.quad(coral, ...((s > 0 ? v : [v[1]!, v[0]!, v[3]!, v[2]!]) as [V3, V3, V3, V3]));
        f.skin.quad(coral, ...((s > 0 ? t : [t[1]!, t[0]!, t[3]!, t[2]!]) as [V3, V3, V3, V3]));
      }
      // a lantern on a post at each corner
      for (const y of [a!.y0 - 0.02, b!.y1 + 0.02]) {
        const px = x + s * 0.13;
        f.box(coral, px - 0.032, px + 0.032, y - 0.032, y + 0.032, -0.1, 0.42);
        f.box(teal, px - 0.045, px + 0.045, y - 0.045, y + 0.045, 0.42, 0.44);
        f.light(hdr('#ffc98a', 2.1), px, y, 0.49, 0.055, 0.055, 0.09);
        f.add(new THREE.ConeGeometry(0.075, 0.06, 4, 1).rotateY(Math.PI / 4), teal, px, y, 0.57);
        f.lamp(px, y, 0.52, '#ffb878', 0.5, 1.8);
      }
    }
  }

  // --- 7: the windmill -------------------------------------------------------------------------------------------------------
  private windmill(): void {
    const f = new Frame(6, this.kit);
    const base = 0.16;
    const stone: Look = { of: 'pale-brick', tint: '#fff0de', rough: 0.5 };
    const wall: Look = { of: 'plain', tint: '#fff1da', rough: 0.8 };
    const H = base + 0.46;
    for (const [x0, x1] of [[-1, -0.21], [0.21, 1]] as const) f.box(stone, x0, x1, 4.5, 5.9, -TURF, H);
    f.box(stone, -0.21, 0.21, 4.5, 5.9, base + 0.33, H);
    f.box(coral, -1.02, 1.02, 4.47, 5.93, H, H + 0.05);
    for (const y of [4.49, 5.905])
      for (const [x0, x1, u0, u1] of [[-0.27, -0.21, base, base + 0.39], [0.21, 0.27, base, base + 0.39], [-0.21, 0.21, base + 0.33, base + 0.39]] as const) f.box(teal, x0, x1, y - 0.005, y + 0.012, u0, u1);
    // the tower: eight sides, drawn in toward the top, bands of coral, a door and windows
    const T = 1.72;
    const [r0, r1] = [0.66, 0.46];
    const u0 = H + 0.05;
    const seg = 8;
    f.add(new THREE.CylinderGeometry(r1, r0, T, seg, 1).rotateY(Math.PI / seg), wall, 0, 5.2, u0 + T / 2);
    const rAt = (u: number) => r0 + ((r1 - r0) * (u - u0)) / T;
    for (const u of [u0 + 0.05, u0 + T - 0.06]) f.add(new THREE.CylinderGeometry(rAt(u + 0.04) + 0.025, rAt(u - 0.04) + 0.025, 0.08, seg, 1).rotateY(Math.PI / seg), coral, 0, 5.2, u);
    for (const [side, u, w, h] of [[0, u0 + 0.55, 0.2, 0.3], [1, u0 + 0.75, 0.2, 0.3], [-1, u0 + 0.75, 0.2, 0.3], [2, u0 + 0.55, 0.2, 0.3]] as const) {
      const ry = (side * Math.PI) / 2;
      const d = rAt(u) * Math.cos(Math.PI / seg) + 0.004;
      const lean = Math.atan((r0 - r1) / T) * -1;
      const px = Math.sin(ry) * d;
      const pz = Math.cos(ry) * d;
      const g = new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03).rotateX(lean);
      const l = new THREE.BoxGeometry(w, h, 0.034).rotateX(lean);
      f.add(g, teal, px, 5.2 - pz, u, ry);
      f.add(l, { of: 'plain', tint: '#ffdf9e', rough: 0.4, lit: [2.2, 1.5, 0.75] }, px, 5.2 - pz, u, ry);
      for (const [bw, bh] of [[0.014, h], [w, 0.014]] as const) f.add(new THREE.BoxGeometry(bw, bh, 0.042).rotateX(lean), teal, px, 5.2 - pz, u, ry);
    }
    // the cap, and the axle out of it
    const capU = u0 + T;
    f.add(new THREE.CylinderGeometry(r1 + 0.1, r1 + 0.1, 0.05, this.hi ? 28 : 16), teal, 0, 5.2, capU + 0.025);
    f.add(new THREE.SphereGeometry(r1 + 0.05, this.hi ? 28 : 16, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1), coral, 0, 5.2, capU + 0.05);
    f.add(new THREE.SphereGeometry(0.05, 14, 10), { of: 'plain', tint: '#f0c67c', rough: 0.3, metal: 0.6 }, 0, 5.2, capU + 0.05 + (r1 + 0.05) * 1.15 + 0.03);
    const hub = base + 1.5;
    f.add(new THREE.CylinderGeometry(0.055, 0.07, 0.5, 14).rotateX(Math.PI / 2), timber, 0, 4.62, hub);
    f.add(new THREE.BoxGeometry(0.3, 0.3, 0.2), teal, 0, 4.78, hub);
    f.solid(-1.02, 1.02, 4.5, 5.9, 2.6);
    for (const x of [-1.06, 1.06]) f.solid(x - 0.06, x + 0.06, 3, 6.9, 0.3, { cam: false });

    // the sails: a spar each, a lattice behind, cloth on half of it
    const L = 1.44;
    const parts: [THREE.BufferGeometry, string][] = [];
    for (let k = 0; k < SAILS.n; k++) {
      const turn = (g: THREE.BufferGeometry) => g.rotateZ((k / SAILS.n) * Math.PI * 2);
      const c = k % 2 ? '#e2604e' : '#138a80';
      parts.push([turn(new THREE.BoxGeometry(0.05, L, 0.035).translate(0, -L / 2, 0)), '#f3e3c8']);
      for (let j = 0; j < 9; j++) parts.push([turn(new THREE.BoxGeometry(0.27, 0.014, 0.014).translate(0.155, -0.34 - j * ((L - 0.36) / 8), 0)), '#f3e3c8']);
      for (const x of [0.11, 0.2, 0.285]) parts.push([turn(new THREE.BoxGeometry(0.012, L - 0.34, 0.014).translate(x, -(L + 0.34) / 2, 0.001)), '#f3e3c8']);
      parts.push([turn(new THREE.BoxGeometry(0.245, L - 0.4, 0.005).translate(0.155, -(L + 0.36) / 2, 0.0115)), c]);
    }
    parts.push([new THREE.CylinderGeometry(0.1, 0.1, 0.08, 20).rotateX(Math.PI / 2), '#e2604e']);
    parts.push([new THREE.SphereGeometry(0.06, 14, 10).translate(0, 0, 0.04), '#f0c67c']);
    this.sails = new THREE.Mesh(painted(parts), this.lit({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }, 'sails'));
    this.sails.name = 'golf:sails';
    this.hang(this.sails, f, 0, 4.39, hub);
  }

  // --- 8: the house of cards ---------------------------------------------------------------------------------------------------
  private cards(): void {
    const f = new Frame(7, this.kit);
    const h = 0.5;
    // the step the pipes come out of, flowers along its top
    f.box(teal, -0.95, 0.95, 5.9, 6.5, h - 0.02, h + CURB_H);
    f.box(teal, -0.95, 0.95, 6.44, 6.5, -TURF, h - 0.02);
    f.box(cream, -0.97, 0.97, 5.88, 6.52, h + CURB_H, h + CURB_H + 0.03);
    for (const p of f.hole.pipes!) {
      f.add(new THREE.TorusGeometry(0.085, 0.016, 10, 24), steel, p.out[0], 6.505, 0.085);
      f.add(new THREE.CircleGeometry(0.083, 22).rotateY(Math.PI), dark, p.out[0], 6.503, 0.085);
    }
    // the cards' feet stand against low blocks
    for (const [a, b] of f.hole.rails!) {
      if (a[0] === b[0]) f.box(teal, a[0] - 0.004, a[0] + 0.004, a[1], b[1], h, h + 0.05);
      else f.box(coral, a[0], b[0], a[1] - 0.002, a[1] + 0.04, h, h + 0.07);
    }
    const tex = cardsTexture(this.hi ? 1 : 0.5);
    this.own.push(tex);
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const W = 0.43;
    const L = 0.6;
    /** One card: its middle, how far it leans to the right (0: flat on its back), which face. */
    const card = (x: number, y: number, u: number, lean: number, face: number) => {
      const c = Math.cos(lean);
      const s = Math.sin(lean);
      for (const side of [1, -1]) {
        const o = side * 0.004;
        // (across: along the hole; up the card: its long way)
        const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (b! * L * c) / 2 - s * o, y + (a! * W) / 2, u + (b! * L * s) / 2 + c * o] as const);
        const n = f.p(-s * side, 0, c * side);
        const z = f.p(0, 0, 0);
        const k = side > 0 ? face : CARDS - 1;
        const t = [[k, 0], [k + 1, 0], [k + 1, 1], [k, 1]] as const;
        for (const i of side > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          pos.push(...f.p(...v[i]!));
          nor.push(n[0] - z[0], n[1] - z[1], n[2] - z[2]);
          uv.push(t[i]![0] / CARDS, t[i]![1]);
        }
      }
    };
    const half = 0.27;
    const rise = Math.sqrt(L * L - half * half);
    const lean = Math.atan2(rise, half);
    let n = 0;
    for (let row = 0; row < 3; row++) {
      const u = h + 0.012 + row * (rise + 0.022);
      for (let i = 0; i < 3 - row; i++) {
        const x = (i - (2 - row) / 2) * 0.6;
        for (const y of [5.16, 5.62]) {
          card(x - half / 2, y, u + rise / 2, lean, n++ % 4);
          card(x + half / 2, y, u + rise / 2, Math.PI - lean, n++ % 4);
        }
      }
      if (row < 2) for (let i = 0; i < 3 - row; i++) for (const y of [5.16, 5.62]) card((i - (2 - row) / 2) * 0.6, y, u + rise + 0.011, 0, CARDS - 1);
    }
    // a hand of them standing in a holder on the step, facing the tee
    f.box(teal, -0.56, 0.56, 6.12, 6.3, h + CURB_H + 0.03, h + CURB_H + 0.13);
    f.box(coral, -0.58, 0.58, 6.1, 6.32, h + CURB_H + 0.13, h + CURB_H + 0.155);
    [-0.57, -0.19, 0.19, 0.57].forEach((a, i) => {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [low, tall, w] = [0.2, 0.95, 0.68];
      const y = 6.222 - i * 0.008;
      const at = (x: number, t: number, d: number) => f.p(x * c + t * s, y + d, h + CURB_H - 0.1 + t * c - x * s);
      const to = f.p(0, 0, 0);
      for (const side of [-1, 1]) {
        const n = f.p(0, side, 0);
        const v = [at(-w / 2, low, side * 0.003), at(w / 2, low, side * 0.003), at(w / 2, low + tall, side * 0.003), at(-w / 2, low + tall, side * 0.003)];
        const k = side < 0 ? i : CARDS - 1;
        const t = [[k, 0], [k + 1, 0], [k + 1, 1], [k, 1]] as const;
        for (const j of side < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
          pos.push(...v[j]!);
          nor.push(n[0] - to[0], n[1] - to[1], n[2] - to[2]);
          uv.push(t[j]![0] / CARDS, t[j]![1]);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const house = new THREE.Mesh(g, this.lit({ map: tex, roughness: 0.42, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.14 }, 'cards'));
    house.name = 'golf:cards';
    this.group.add(house);
    f.solid(-0.95, 0.95, 4.9, 6.5, 2.2);
    for (const x of [-1, 1]) f.solid(x - 0.08, x + 0.08, 2.6, 4.9, 0.6, { cam: false });
    f.lamp(0, 5.3, 3, '#ffe6c8', 3.4, 4);
  }

  // --- 9: the volcano ------------------------------------------------------------------------------------------------------------
  private volcano(): void {
    const f = new Frame(8, this.kit);
    const m = f.hole.mounds![0]!;
    const rings = [CUP_R, 0.12, 0.25, 0.42, m.r0 - 0.035, m.r0, m.r0 + 0.05, 0.9, 1.3, 1.7, m.r1];
    const seg = this.hi ? 72 : 40;
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (const r of rings)
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        const [x, y] = [m.x + Math.cos(a) * r, m.y + Math.sin(a) * r];
        pos.push(...f.p(x, y, turfAt(f.hole, x, y) + (r === m.r1 ? 0.001 : 0)));
        uv.push(0.5 + (Math.cos(a) * r) / m.r1 / 2, 0.5 + (Math.sin(a) * r) / m.r1 / 2);
      }
    for (let j = 0; j < rings.length - 1; j++)
      for (let k = 0; k < seg; k++) {
        const o = j * (seg + 1) + k;
        index.push(o, o + seg + 1, o + seg + 2, o, o + seg + 2, o + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const t = this.lava;
    this.own.push(t.map, t.glow);
    const mat = this.lit({ map: t.map, roughness: 0.85, emissive: '#ffffff', emissiveMap: t.glow, emissiveIntensity: 1.3 }, 'lava');
    this.hot.push({ m: mat, k: 1.3 });
    const cone = new THREE.Mesh(g, mat);
    cone.name = 'golf:volcano';
    this.group.add(cone);
    for (const [x, y] of [[0, 4.9], [-1.1, 6.3], [1.1, 6.3], [0, 7.7]] as const) f.lamp(x, y, 1.5, '#ff7a44', 0.55, 2.4);
  }

  /** The lava of the mountain behind breathes with the cone's. */
  glowWith(m: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial): void {
    this.hot.push({ m, k: m.emissiveIntensity });
  }
  /** Somebody has finished the course. */
  erupt(): void {
    this.flare = 1;
  }

  /** What moves, by the server's clock (and the slow wheels by it too, so everyone sees them alike). */
  update(dt: number, now: number): void {
    this.t += dt;
    const ring = HOLES[1]!.ring!;
    const f1 = HOLES[1]!;
    this.ring.rotation.y = (f1.q - 2) * (Math.PI / 2) + ((now % ring.period) / ring.period) * Math.PI * 2;
    const around = SAILS.period * SAILS.n;
    this.sails.rotation.z = ((now % around) / around) * Math.PI * 2;
    this.bigWheel.rotation.z = (-(now % 24_000) / 24_000) * Math.PI * 2;
    const turn = ((now % 90_000) / 90_000) * Math.PI * 2;
    for (const c of this.high.children) {
      if (c.name !== 'cabins') c.rotation.z = turn;
      else {
        const m = c as THREE.InstancedMesh;
        for (let k = 0; k < 12; k++) {
          const a = turn + (k / 12) * Math.PI * 2;
          m.setMatrixAt(k, _m.makeTranslation(Math.cos(a) * 1.42, Math.sin(a) * 1.42 - 0.24, 0));
        }
        m.instanceMatrix.needsUpdate = true;
      }
    }
    // the slot machine: a door slides up before its time and comes down in time; its reel stands while it's open
    const h = HOLES[4]!;
    const yaw = (h.q - 2) * (Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const g = h.gates![i]!;
      const ms = Math.floor(now);
      const p = ms % g.period;
      const shut = gateShut(g, ms);
      const since = (((p - (shut ? g.from : g.to)) % g.period) + g.period) % g.period;
      const k = Math.min(1, since / SLIDE);
      const up = shut ? 1 - k : k;
      const x = (g.a[0] + g.b[0]) / 2;
      const put = (m: THREE.InstancedMesh, px: number, py: number, u: number, rx = 0) => {
        const w = holeAt(h, px, py);
        _q.setFromEuler(_e.set(rx, yaw, 0, 'YXZ'));
        m.setMatrixAt(i, _m.compose(_p.set(w.x, TURF + u, w.z), _q, _s));
      };
      put(this.doors, x, g.a[1] + 0.012, 0.176 + up * 0.335);
      put(this.lamps, x, 4.393, 0.46);
      this.lamps.setColorAt(i, shut ? RED : GREEN);
      // (a turn every half second or so, easing to a stop on the seven)
      if (shut) this.spin[i] = (this.spin[i]! + dt * 7.5) % (Math.PI * 2);
      else this.spin[i] = this.spin[i]! + (near(SEVEN, this.spin[i]!) - this.spin[i]!) * (1 - Math.exp(-dt * 11));
      put(this.reels, x, 4.4 + 0.39, 1.04, this.spin[i]!);
    }
    for (const m of [this.doors, this.lamps, this.reels]) m.instanceMatrix.needsUpdate = true;
    this.lamps.instanceColor!.needsUpdate = true;
    this.flare = Math.max(0, this.flare - dt * 0.28);
    const breath = 1 + Math.sin(this.t * 1.3) * 0.1 + Math.sin(this.t * 3.1) * 0.05 + this.flare * 2.6;
    for (const o of this.hot) o.m.emissiveIntensity = o.k * breath;
  }
}

const _e = new THREE.Euler();
const RED = new THREE.Color('#ff3b3b').multiplyScalar(1.7);
const GREEN = new THREE.Color('#4dffa0').multiplyScalar(1.9);
/** The reel's turn that shows its seven. */
const SEVEN = -Math.PI / 6;
/** The same angle, whole turns away, nearest to one. */
const near = (a: number, to: number) => a + Math.round((to - a) / (Math.PI * 2)) * Math.PI * 2;

function holeAt(h: (typeof HOLES)[number], x: number, y: number): { x: number; z: number } {
  const [fx, fz] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[h.q]!;
  return { x: h.x + y * fx - x * fz, z: h.z + y * fz + x * fx };
}

function span(f: Frame, x0: number, x1: number, y0: number, y1: number): { a: number; b: number; c: number; d: number } {
  const p = f.p(x0, y0);
  const q = f.p(x1, y1);
  return { a: Math.min(p[0], q[0]), b: Math.max(p[0], q[0]), c: Math.min(p[2], q[2]), d: Math.max(p[2], q[2]) };
}

/** Where a die's pips go, by number, in quarters of its side. */
const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0]],
  [[-1, -1], [1, 1]],
  [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [1, 1], [-1, 1], [1, -1]],
  [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]],
  [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]],
];

/** A die with its edges rounded, standing on a green (or anywhere in its frame). */
export function die(f: Frame, x: number, y: number, size: number, ry: number, body: Look, dot: Look, high: boolean, seed: number, u = 0): void {
  f.add(new RoundedBoxGeometry(size, size, size, high ? 3 : 2, size * 0.09), body, x, y, u + size / 2, ry);
  const faces = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const;
  const shown = [[0, 5, 2, 3, 4], [3, 2, 0, 5, 1], [1, 4, 5, 0, 2]][seed % 3]!;
  faces.forEach((n, i) => {
    for (const [a, b] of PIPS[shown[i]!]!) {
      const g = new THREE.CircleGeometry(size * 0.085, high ? 20 : 10).translate((a * size) / 4, (b * size) / 4, size / 2 + 0.002);
      if (n[0]) g.rotateY((n[0] * Math.PI) / 2);
      else if (n[2] < 0) g.rotateY(Math.PI);
      else if (n[1]) g.rotateX(-Math.PI / 2);
      f.add(g, dot, x, y, u + size / 2, ry);
    }
  });
}
