// 2.2: whoever is in the pool. Nobody presses anything to swim: past the depth of your chest the
// walk turns into treading water, and moving into the crawl, for you and for everyone you see, all
// from where they are. Here too are the rings and splashes they make, and the beach ball, which
// goes where the last one to touch it sent it.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { paceBoost } from '../../player.ts';
import type { Game, PlayHost } from '../../play/index.ts';
import { near } from '../../play/sounds.ts';
import { BALL, POOL, SWIM_DEPTH, ballAt, deckHeight, freshBall, poolDepth, type BallState } from '../../../../../shared/src/play/deck.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { canvas, own, textureOf } from '../common.ts';
import type { Water } from './water.ts';
import { swim } from './motions.ts';

interface Swimmer {
  x: number;
  z: number;
  y: number;
  /** How fast, eased (m/s), and how far over into the crawl. */
  v: number;
  k: number;
  t: number;
  stroke: number;
  /** In the water at all, and out of their depth. */
  wet: boolean;
  deep: boolean;
  ring: number;
  seen: number;
}

export class Swimmers implements Game {
  private readonly all = new Map<number, Swimmer>();
  private tick = 0;
  private readonly ball: THREE.Mesh;
  private state: BallState = freshBall();
  private was = new THREE.Vector3();
  private flew = false;
  private hitAt = 0;
  private readonly trash: { dispose(): void }[] = [];

  constructor(
    private readonly host: PlayHost,
    group: THREE.Group,
    private readonly water: Water,
    quality: Quality,
    /** Whoever a slide or a dive has (they're posed there). */
    private readonly taken: (id: number) => boolean,
  ) {
    const g = new THREE.SphereGeometry(BALL.r, quality === 'high' ? 28 : 18, quality === 'high' ? 20 : 12);
    const [c, pen] = canvas(512, 64);
    ['#f4f5f7', '#e8364f', '#f4f5f7', '#ffb81f', '#f4f5f7', '#1e9be0'].forEach((tint, i) => {
      pen.fillStyle = tint;
      pen.fillRect((i * 512) / 6, 0, 512 / 6 + 1, 64);
    });
    pen.fillStyle = '#f4f5f7';
    pen.fillRect(0, 0, 512, 5);
    pen.fillRect(0, 59, 512, 5);
    const tex = textureOf(c);
    const mat = own(quality === 'high' ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, emissive: '#1a3a44' }) : new THREE.MeshLambertMaterial({ map: tex, emissive: '#1a3a44' }), 'beach-ball');
    this.ball = new THREE.Mesh(g, mat);
    this.ball.name = 'pool:ball';
    group.add(this.ball);
    this.trash.push(g, tex, mat);
  }

  fits(at: string): boolean {
    return at === 'ball:1';
  }

  on(_at: string, id: number, _ev: PlayEvent[], s: unknown): void {
    this.state = s as BallState;
    if (id !== this.host.me) this.host.sounds.thud(0.5 * this.near(this.state.x / 100, this.state.z / 100));
    this.water.ring(this.state.x / 100, this.state.z / 100, 0.5);
  }

  set(_at: string, s: unknown | null): void {
    this.state = (s as BallState | null) ?? freshBall();
  }

  private near(x: number, z: number): number {
    return near(Math.hypot(this.host.camera.position.x - x, this.host.camera.position.z - z));
  }

  update(dt: number, now: number): void {
    this.tick++;
    for (const id of this.host.everyone()) this.one(id, dt);
    for (const [id, s] of this.all)
      if (s.seen !== this.tick) {
        if (s.deep) this.host.body(id)?.hold?.(null);
        this.all.delete(id);
      }
    this.play(dt, now);
  }

  private one(id: number, dt: number): void {
    const b = this.host.body(id);
    const mine = id === this.host.me;
    if (!b || !b.root.visible) return;
    const p = b.root.position;
    let s = this.all.get(id);
    if (!s) this.all.set(id, (s = { x: p.x, z: p.z, y: p.y, v: 0, k: 0, t: (id * 1.7) % 6, stroke: (id * 2.3) % 6, wet: false, deep: false, ring: 0, seen: 0 }));
    s.seen = this.tick;
    const step = Math.hypot(p.x - s.x, p.z - s.z);
    const v = dt > 0 && step < 1.5 ? step / dt : 0;
    s.v += (v - s.v) * (1 - Math.exp(-dt * 6));
    const fell = s.y - p.y;
    const depth = poolDepth(p.x, p.z);
    const floor = deckHeight(p.x, p.z);
    // (standing on the board, sat in a ring or dropping in from above: not in it yet)
    const on = !this.taken(id) && depth > 0 && p.y < floor + 0.45;
    const deep = on && depth >= SWIM_DEPTH;
    if (on && !s.wet) {
      // in with a jump, or wading down the steps
      const big = s.y > 0.5 || fell / Math.max(dt, 1e-3) > 3;
      this.water.splash(p.x, p.z, big ? 0.6 : 0.12);
      this.host.sounds.splash(big ? this.near(p.x, p.z) : 0.6 * this.near(p.x, p.z), big);
    }
    if (on) {
      s.ring -= dt;
      if (s.ring <= 0 && (s.v > 0.3 || deep)) {
        s.ring = s.v > 0.3 ? 0.42 : 1.5;
        this.water.ring(p.x, p.z, s.v > 0.3 ? (deep ? 0.55 : 0.4) : 0.16);
      }
    }
    if (deep) {
      s.t += dt;
      const go = Math.min(1, Math.max(0, (s.v - 0.25) / 0.5));
      s.k += (go - s.k) * (1 - Math.exp(-dt * 4));
      const before = Math.floor(s.stroke / Math.PI);
      s.stroke += dt * (2.6 + 1.5 * s.v) * s.k;
      if (Math.floor(s.stroke / Math.PI) !== before && s.k > 0.6) {
        const yaw = b.root.rotation.y;
        this.water.splash(p.x + Math.sin(yaw) * 0.9, p.z + Math.cos(yaw) * 0.9, 0.05);
        this.host.sounds.splash(0.5 * this.near(p.x, p.z));
      }
      b.hold?.(swim(s.t, s.k, s.stroke), 0.35);
    } else if (s.deep) {
      s.k = 0;
      if (!this.taken(id)) b.hold?.(null, 0.3);
    }
    if (mine) paceBoost.swim = deep;
    s.x = p.x;
    s.z = p.z;
    s.y = p.y;
    s.wet = on;
    s.deep = deep;
  }

  /** The beach ball: where it is, and a knock when you reach it. */
  private play(dt: number, now: number): void {
    const b = ballAt(this.state, Math.max(0, now - this.state.at) / 1000);
    const bob = b.flying ? 0 : 0.02 * Math.sin(now / 620);
    const y = POOL.water + b.y + BALL.r * 0.62 + bob;
    const dx = b.x - this.was.x;
    const dz = b.z - this.was.z;
    const d = Math.hypot(dx, dz);
    if (d > 1e-4 && d < 1) this.ball.rotateOnWorldAxis(_axis.set(dz / d, 0, -dx / d), d / BALL.r);
    this.ball.position.set(b.x, y, b.z);
    this.was.set(b.x, y, b.z);
    if (this.flew && !b.flying) {
      this.water.splash(b.x, b.z, 0.14);
      this.host.sounds.splash(0.7 * this.near(b.x, b.z));
    }
    this.flew = b.flying;
    void dt;
    // a hand on it: away from you, the harder the faster you come at it
    const me = this.host.player;
    const p = me.position;
    const reach = Math.hypot(b.x - p.x, b.z - p.z);
    const s = this.all.get(this.host.me);
    if (!me.isEnabled || !s || reach > BALL.reach * 0.72 || b.y > 1.1 || now - this.hitAt < 420 || me.seatY !== null) return;
    this.hitAt = now;
    const ux = reach > 0.05 ? (b.x - p.x) / reach : Math.sin(me.heading);
    const uz = reach > 0.05 ? (b.z - p.z) / reach : Math.cos(me.heading);
    const k = 1.5 + 1.1 * Math.min(4, s.v);
    const cm = (v: number) => Math.round(v * 100);
    const P = POOL;
    this.host.send('ball:1', {
      k: 'hit',
      x: cm(Math.min(P.x1, Math.max(P.x0, b.x))),
      z: cm(Math.min(P.z1, Math.max(P.z0, b.z))),
      y: cm(Math.min(4, b.y)),
      vx: cm(Math.max(-7, Math.min(7, ux * k))),
      vz: cm(Math.max(-7, Math.min(7, uz * k))),
      vy: cm(2.3 + 0.5 * Math.min(3, s.v)),
    });
    this.host.sounds.thud(0.7);
  }

  left(): void {
    for (const [id, s] of this.all) if (s.deep) this.host.body(id)?.hold?.(null);
    this.all.clear();
    paceBoost.swim = false;
  }

  dispose(): void {
    this.left();
    this.ball.removeFromParent();
    for (const t of this.trash) t.dispose();
  }
}
const _axis = new THREE.Vector3();
