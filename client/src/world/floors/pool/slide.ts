// 2.2: the water slide: up the stairs, out over the edge of the building with the street a hundred
// metres under your feet, round and back in over the railing, and into the deep end. The flume is a
// half pipe swept along a curve, leaning into its bends, clear where it hangs over the city.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Kit } from '../../city/kit.ts';
import type { Game, Placed, PlayHost } from '../../play/index.ts';
import type { Spot } from '../../interact.ts';
import { near } from '../../play/sounds.ts';
import { FLOATS, POOL, SLIDE, TOWER, poolDepth, type SlideState } from '../../../../../shared/src/play/deck.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { hdr } from '../../materials.ts';
import { own } from '../common.ts';
import type { Water } from './water.ts';
import { sliding } from './motions.ts';

/** The way down the middle of the flume's floor; the last two are past its lip, into the water. */
const WAY: readonly [number, number, number][] = [
  [-202.2, 4.52, 57.6], [-205.4, 4.34, 57.5], [-209.4, 4.06, 57.15], [-213.6, 3.74, 57.05], [-217.6, 3.38, 58.3], [-220.3, 2.98, 61.3], [-220.9, 2.56, 65.2],
  [-219.1, 2.14, 68.9], [-215.6, 1.68, 70.9], [-212.5, 1.12, 70.2], [-211.2, 0.62, 67.9], [-211.0, 0.3, 65.9],
];
const R = 0.52;
const curve = new THREE.CatmullRomCurve3(WAY.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
const LONG = curve.getLength();
/** The city side of the edge: clear there. */
const EDGE = -216.2;

/** Which way is up in the flume at `u`: leaning into the bend. */
function frame(u: number, at: THREE.Vector3, ahead: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3): void {
  curve.getPointAt(u, at);
  curve.getTangentAt(u, ahead);
  const a = curve.getTangentAt(Math.max(0, u - 0.03));
  const b = curve.getTangentAt(Math.min(1, u + 0.03));
  const bend = (b.x * a.z - b.z * a.x) / (0.06 * LONG);
  side.set(-ahead.z, 0, ahead.x).normalize();
  up.crossVectors(side, ahead).normalize();
  if (up.y < 0) up.negate();
  const lean = THREE.MathUtils.clamp(-bend * 2.6, -0.62, 0.62);
  up.applyAxisAngle(ahead, lean);
  side.applyAxisAngle(ahead, lean);
}

/** The flume between `u0` and `u1`: the half pipe's inside and outside, and its rolled edges. */
function flume(high: boolean, want: (x: number) => boolean): THREE.BufferGeometry {
  const N = high ? 110 : 64;
  const M = high ? 14 : 9;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const [at, ahead, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const v = new THREE.Vector3();
  const rows: boolean[] = [];
  for (let i = 0; i <= N; i++) {
    frame(i / N, at, ahead, side, up);
    rows.push(want(at.x));
    for (const r of [R, R + 0.035]) {
      for (let k = 0; k <= M; k++) {
        // from one lip round under to the other: a little over half a turn
        const a = (-0.58 + (1.16 * k) / M) * Math.PI;
        v.copy(side).multiplyScalar(Math.sin(a)).addScaledVector(up, -Math.cos(a));
        pos.push(at.x + v.x * r + up.x * R, at.y + v.y * r + up.y * R, at.z + v.z * r + up.z * R);
        const s = r > R ? 1 : -1;
        nor.push(v.x * s, v.y * s, v.z * s);
        uv.push((i / N) * LONG, k / M);
      }
    }
  }
  const row = (M + 1) * 2;
  for (let i = 0; i < N; i++) {
    if (!rows[i]) continue;
    for (const o of [0, M + 1]) {
      for (let k = 0; k < M; k++) {
        const a = i * row + o + k;
        const b = a + row;
        if (o) index.push(a, a + 1, b, a + 1, b + 1, b);
        else index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    for (const k of [0, M]) {
      const a = i * row + k;
      const b = a + M + 1;
      if (k) index.push(a, a + row, b, b, a + row, b + row);
      else index.push(a, b, a + row, b, b + row, a + row);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** What stands: the flume's two halves, its lines of light, and what holds it up. */
export function buildSlide(kit: Kit, group: THREE.Group, quality: Quality, time: { value: number }): { dispose(): void }[] {
  const high = quality === 'high';
  const trash: { dispose(): void }[] = [];
  const dye = (clear: boolean) => {
    const base = { color: clear ? '#9fe6f2' : '#e9f6fa', side: THREE.DoubleSide, transparent: clear, opacity: clear ? 0.36 : 1 };
    const m = own(high ? new THREE.MeshStandardMaterial({ ...base, roughness: 0.16, emissive: clear ? '#12606e' : '#0a2c3a' }) : new THREE.MeshLambertMaterial({ ...base, emissive: clear ? '#12606e' : '#0a2c3a' }), `flume-${clear ? 'clear' : 'solid'}`);
    // the water running down the middle of it
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRun;\nuniform float uTime;').replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          float mid = smoothstep( 0.30, 0.44, vRun.y ) * smoothstep( 0.70, 0.56, vRun.y );
          float run = vRun.x * 1.7 + uTime * 5.5;
          float w = 0.5 + 0.5 * sin( run * 2.1 + sin( vRun.y * 26.0 + run * 0.7 ) * 1.6 );
          w *= 0.55 + 0.45 * sin( vRun.y * 64.0 + sin( run * 1.3 ) * 2.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.25, 0.78, 0.88 ), vec3( 0.9, 1.0, 1.0 ), w * w ), mid * 0.75 );
          diffuseColor.a = mix( diffuseColor.a, 0.8, mid * 0.8 );
          float band = step( 0.985, sin( vRun.x * 2.0944 ) );
          diffuseColor.rgb *= 1.0 - 0.3 * band;
        }`,
      );
    };
    if (clear) m.depthWrite = false;
    return m;
  };
  for (const clear of [false, true]) {
    const g = flume(high, (x) => x < EDGE === clear);
    const m = dye(clear);
    const mesh = new THREE.Mesh(g, m);
    mesh.name = clear ? 'pool:flume-clear' : 'pool:flume';
    if (clear) mesh.renderOrder = 2;
    group.add(mesh);
    trash.push(g, m);
  }
  // a line of light along each lip
  const [at, ahead, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const s of [-1, 1] as const) {
    const pts: THREE.Vector3[] = [];
    const n = high ? 60 : 36;
    for (let i = 0; i <= n; i++) {
      frame(i / n, at, ahead, side, up);
      const a = 0.58 * Math.PI * s;
      pts.push(at.clone().addScaledVector(up, R - Math.cos(a) * (R + 0.02)).addScaledVector(side, Math.sin(a) * (R + 0.02)));
    }
    kit.glow.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), high ? 110 : 60, 0.022, high ? 7 : 5), s < 0 ? hdr('#ff4fa0', 2.1) : hdr('#35e4f0', 2.0), {});
  }
  // steel under it: posts on the deck and in the pool, arms out from the edge of the building
  const steel = 'brushed';
  for (const u of [0.1, 0.215, 0.325, 0.445, 0.56, 0.67, 0.775, 0.875, 0.965]) {
    frame(u, at, ahead, side, up);
    const foot = at.clone();
    const out = at.x < EDGE;
    // a hoop hugging the pipe
    const hoop = new THREE.TorusGeometry(R + 0.07, 0.032, 6, high ? 18 : 12, Math.PI * 1.16);
    const m = new THREE.Matrix4().makeBasis(side.clone(), up.clone(), ahead.clone().negate());
    hoop.rotateZ(Math.PI * 1.5 - Math.PI * 0.58);
    hoop.applyMatrix4(m).translate(at.x + up.x * R, at.y + up.y * R, at.z + up.z * R);
    kit.piece(hoop, steel, {});
    const top = at.clone().addScaledVector(up, -0.09);
    if (out) foot.set(-216.05, top.y - 1.9 > -1 ? top.y - 1.9 : -1, THREE.MathUtils.clamp(at.z, 58, 71.5));
    else foot.set(at.x, at.z > POOL.z0 && at.x > POOL.x0 && at.x < POOL.x1 ? -poolDepth(at.x, at.z) : 0, at.z);
    beam(kit, top, foot, out ? 0.05 : 0.075);
    if (!out && foot.y === 0) {
      kit.post(foot.x, foot.z, 0.12, top.y);
      kit.shadeRound(foot.x, foot.z, 0.14, 0.9);
      kit.cylinder(steel, foot.x, foot.z, 0.16, 0, 0.025, 16);
    } else if (!out) kit.post(foot.x, foot.z, 0.12, top.y);
  }
  return trash;
}

const Y = new THREE.Vector3(0, 1, 0);
/** A round bar from one point to another. */
export function beam(kit: Kit, a: THREE.Vector3, b: THREE.Vector3, r: number, mat = 'brushed'): void {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.clone().normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  kit.piece(g, mat, {});
}

/** How far along after `k` (0-1) of the time: a slow push off, quicker all the way. */
const along = (k: number) => 0.26 * k + 0.74 * k * k;
/** The lip is reached at this part of the time; the rest is the drop into the water. */
const LIP = 0.93;

interface Rider {
  id: number;
  at: number;
  splashed: boolean;
}

export class Slide implements Game {
  private readonly riders: Rider[] = [];
  private asked = 0;
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private fresh = true;
  private hiss = 0;

  constructor(
    private readonly host: PlayHost,
    private readonly water: Water,
  ) {}

  fits(at: string): boolean {
    return at === 'slide:1';
  }

  has(id: number): boolean {
    return this.riders.some((r) => r.id === id);
  }

  spots(p: THREE.Vector3): Spot[] {
    if (p.y < TOWER.top - 0.6 || p.x > TOWER.x1 || this.host.player.position.y < TOWER.top - 0.6) return [];
    const d = Math.hypot(p.x - SLIDE.start.x, p.z - SLIDE.start.z);
    return d < 2.4 ? [{ key: 'slide', x: SLIDE.start.x, z: SLIDE.start.z, d: d * 0.5, label: 'Slide down', use: () => this.go() }] : [];
  }

  private go(): void {
    if (performance.now() - this.asked < 800) return;
    this.asked = performance.now();
    this.host.send('slide:1', { k: 'go' });
  }

  on(_at: string, id: number, ev: PlayEvent[]): void {
    for (const e of ev) if (e.k === 'go') this.riders.push({ id, at: e.at, splashed: false });
    if (id === this.host.me) {
      this.fresh = true;
      this.host.take(this);
    }
  }

  set(_at: string, s: unknown | null): void {
    this.riders.length = 0;
    for (const r of (s as SlideState | null)?.r ?? []) if (r.id !== this.host.me) this.riders.push({ ...r, splashed: false });
  }

  private at(r: Rider, now: number): Placed & { k: number } {
    const k = Math.min(1, Math.max(0, (now - r.at) / SLIDE.ms));
    if (k <= LIP) {
      const u = along(k / LIP);
      frame(u, _at, _ahead, _side, _up);
      // (sat in the bottom of the pipe; leaning with it moves the middle of the body, not the seat)
      const v = (LONG * (0.26 + 1.48 * (k / LIP))) / ((SLIDE.ms / 1000) * LIP);
      return { x: _at.x + _up.x * 0.06, y: _at.y + 0.03, z: _at.z + _up.z * 0.06, yaw: Math.atan2(_ahead.x, _ahead.z), speed: v, k };
    }
    const end = curve.getPointAt(1);
    const q = (k - LIP) / (1 - LIP);
    return { x: end.x + (SLIDE.end.x - end.x) * q, y: end.y + (-FLOATS - end.y) * q * q, z: end.z + (SLIDE.end.z - end.z) * q, yaw: Math.PI, k };
  }

  placed(id: number): Placed | null {
    const r = this.riders.find((x) => x.id === id);
    if (!r || id === this.host.me) return null;
    const { k: _k, speed: _s, ...p } = this.at(r, this.host.now());
    return p;
  }

  update(dt: number, now: number): void {
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const r = this.riders[i]!;
      const p = this.at(r, now);
      const mine = r.id === this.host.me;
      const body = this.host.body(r.id);
      const loud = near(Math.hypot(this.host.camera.position.x - p.x, this.host.camera.position.z - p.z));
      body?.hold?.(sliding(now / 1000, (p.k - 0.12) * 5 * (1 - Math.max(0, (p.k - 0.86) * 12))), 0.3);
      if (!r.splashed && p.k > LIP + (1 - LIP) * 0.55) {
        r.splashed = true;
        this.water.splash(p.x, p.z, 0.85);
        this.host.sounds.splash(loud, true);
      }
      if (mine) {
        this.host.stand({ x: p.x, y: p.y, z: p.z, yaw: p.yaw });
        this.film(p, dt);
        if ((this.hiss -= dt) <= 0 && p.k < LIP) {
          this.hiss = 0.28;
          this.host.sounds.splash(0.25 + 0.5 * p.k);
        }
      }
      if (p.k >= 1) {
        this.riders.splice(i, 1);
        body?.hold?.(null, 0.35);
        if (mine) {
          this.host.stand({ x: SLIDE.end.x, y: -FLOATS, z: SLIDE.end.z, yaw: Math.PI });
          this.host.free(this);
        }
      }
    }
  }

  /** The camera rides along behind and above, looking down the flume. */
  private film(p: Placed & { k: number }, dt: number): void {
    const u = Math.min(1, along(Math.min(1, p.k / LIP)) + 0.13);
    const ahead = curve.getPointAt(u, _look);
    if (p.k > 0.8) ahead.lerp(_v.set(SLIDE.end.x, 0.1, SLIDE.end.z - 1), (p.k - 0.8) * 5);
    const back = this.host.calm ? 3.6 : 2.9;
    _v.set(p.x - Math.sin(p.yaw) * back, p.y + 1.75, p.z - Math.cos(p.yaw) * back);
    if (this.fresh) {
      this.fresh = false;
      this.cam.copy(this.host.camera.position);
      this.host.camera.getWorldDirection(this.look).multiplyScalar(4).add(this.cam);
    }
    const ease = 1 - Math.exp(-dt * 5.5);
    this.cam.lerp(_v, ease);
    this.look.lerp(ahead.setY(ahead.y + 0.35), ease);
    this.host.camera.position.copy(this.cam);
    this.host.camera.lookAt(this.look);
  }

  quit(): void {
    const i = this.riders.findIndex((r) => r.id === this.host.me);
    if (i >= 0) this.riders.splice(i, 1);
    this.host.free(this);
  }

  left(): void {
    this.quit();
    for (const r of this.riders) this.host.body(r.id)?.hold?.(null);
    this.riders.length = 0;
  }
}
const _at = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _side = new THREE.Vector3();
const _up = new THREE.Vector3();
const _look = new THREE.Vector3();
const _v = new THREE.Vector3();
