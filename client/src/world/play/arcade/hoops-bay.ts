// The basketball machines: a clock, a hoop that starts to wander, and balls. Every throw comes from
// the server, so whoever stands beside you sees the same ones go in.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pose } from '../../gestures.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { HOOP, HoopBall, hoopX } from '../../../../../shared/src/play/arcade.ts';
import type { PowerButton, Stage } from '../stage.ts';
import { near } from '../sounds.ts';
import { Room, fill, lookFrom, screenTexture, type Arc, type Bay, type Slot } from './bay.ts';
import { CLOCK, hoopGeometry } from './machines.ts';

interface Thrown {
  ball: HoopBall;
  /** When it left the hands (server ms, for this viewer). */
  at: number;
  heard: number;
  /** Rolling back down the ramp once it has dropped. */
  rollZ: number;
  rollX: number;
}
interface Court {
  at: number;
  v: number;
  last: number;
  balls: Thrown[];
  clock: ReturnType<typeof screenTexture>;
  shown: string;
  best: number;
}

const MAX = 7;
/** How full the meter should be (the good throws, in shared/src/play/arcade.ts). */
const SWEET: [number, number] = [0.54, 0.72];
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class HoopsBay implements Bay {
  readonly front = 1.62;
  readonly name = 'hoops';
  private readonly courts: Court[];
  private readonly balls: THREE.InstancedMesh;
  private readonly hoops: THREE.InstancedMesh;
  private readonly panes: THREE.InstancedMesh;
  private readonly clocks: THREE.Mesh[] = [];
  private readonly dots: THREE.InstancedMesh;
  private readonly skin: THREE.CanvasTexture;
  private readonly mats: THREE.Material[] = [];
  private mine: { c: Slot; i: number; st: Stage; room: Room; aim: number; power: PowerButton | null; sent: number; tick: number; done: boolean } | null = null;

  constructor(
    private readonly a: Arc,
    readonly slots: Slot[],
  ) {
    const high = a.high;
    const n = slots.length;
    this.skin = ballSkin();
    const ball = high ? new THREE.MeshStandardMaterial({ map: this.skin, roughness: 0.62, emissive: '#2a1206' }) : new THREE.MeshLambertMaterial({ map: this.skin, emissive: '#2a1206' });
    const metal = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#1c1c22' });
    const dot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.3), transparent: true, opacity: 0.75, depthWrite: false });
    ball.name = 'own-hoops-ball';
    metal.name = 'own-hoops-ring';
    dot.name = 'own-hoops-dots';
    this.mats.push(ball, metal, dot);
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, count: number) => {
      const i = new THREE.InstancedMesh(g, m, count);
      i.frustumCulled = false;
      a.group.add(i);
      return i;
    };
    this.balls = inst(new THREE.SphereGeometry(HOOP.ball, high ? 24 : 14, high ? 16 : 10), ball, n * MAX);
    const { body, looks, board } = hoopGeometry(high);
    body.forEach((g, k) => {
      const count = g.getAttribute('position').count;
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) col.set(looks[k]!, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    });
    this.hoops = inst(mergeGeometries(body)!, metal, n);
    for (const g of body) g.dispose();
    this.panes = inst(board, a.sheet, n);
    // (the sheet's material takes its brightness from a vertex colour)
    board.setAttribute('color', new THREE.BufferAttribute(new Float32Array(board.getAttribute('position').count * 3).fill(0.85), 3));
    this.dots = inst(new THREE.SphereGeometry(0.009, 8, 6), dot, 12);
    this.dots.visible = false;
    const face = new THREE.PlaneGeometry(CLOCK.w, CLOCK.h);
    this.courts = slots.map((s) => {
      const clock = screenTexture(448, 128);
      const mat = new THREE.MeshBasicMaterial({ map: clock.t, color: new THREE.Color(1.5, 1.5, 1.5) });
      mat.name = 'own-hoops-clock';
      this.mats.push(mat);
      const m = new THREE.Mesh(face, mat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(s.m).multiply(_m.makeTranslation(0, CLOCK.y, CLOCK.z));
      a.group.add(m);
      this.clocks.push(m);
      return { at: 0, v: 0, last: 0, balls: [], clock, shown: '', best: 0 };
    });
    slots.forEach((_, i) => this.place(i, 0));
  }

  event(c: Slot, e: PlayEvent): void {
    const i = this.slots.indexOf(c);
    const k = this.courts[i]!;
    if (e.k === 'start') {
      k.at = e.at;
      k.v = 0;
      k.balls.length = 0;
    } else if (e.k === 'ball') {
      const mine = e.by === this.a.host.me;
      // (your own is in the air already, from the moment you let go)
      if (mine && k.balls.some((b) => b.ball.ms < 900 && !b.heard && Math.abs(b.at - e.at) < 1500 && (b as Thrown & { own?: boolean }).own)) return;
      this.throwNow(k, Number(e.a), Number(e.p), Number(e.t), this.a.host.now(), false);
    }
  }

  private throwNow(k: Court, a: number, p: number, t: number, now: number, own: boolean): void {
    const b: Thrown & { own?: boolean } = { ball: new HoopBall(a, p, t), at: now, heard: 0, rollZ: 0, rollX: 0, own };
    k.balls.push(b);
    if (k.balls.length > MAX - 1) k.balls.shift();
  }

  // --- you ---------------------------------------------------------------------------------------------------

  begin(c: Slot, st: Stage): void {
    const i = this.slots.indexOf(c);
    this.mine = { c, i, st, room: new Room(st), aim: 0, power: null, sent: 0, tick: 99, done: true };
    lookFrom(this.a.host.camera);
    st.onDrag = (dx) => this.turn(dx * 3.2);
    this.controls();
  }

  private controls(): void {
    const m = this.mine!;
    const st = m.st;
    st.clear();
    if (m.done) {
      const k = this.courts[m.i]!;
      m.power = null;
      st.button(k.at ? 'Play again' : 'Start', 'Space', () => this.a.host.send(m.c.at, { k: 'start' }), 'primary wide');
      st.say(k.at ? `${k.v} points. Best ${k.best}.` : '45 seconds. Two a basket, three at the end.');
    } else {
      st.fine('Aim', (px) => this.turn(px * 3.2));
      m.power = st.power('Hold to throw', (p) => this.shoot(p), 0.85, SWEET);
      st.say('Let go in the light band.');
    }
  }

  private turn(d: number): void {
    const m = this.mine;
    if (m) m.aim = Math.max(-1000, Math.min(1000, m.aim + d));
  }

  private shoot(p: number): void {
    const m = this.mine!;
    const k = this.courts[m.i]!;
    const now = this.a.host.now();
    const t = Math.round(now - k.at);
    if (m.done || t < 0 || t > HOOP.ms || now - m.sent < HOOP.every) return;
    const a = Math.round(m.aim);
    const s = Math.round(p * 1000);
    if (!this.a.host.send(m.c.at, { k: 'shot', a, p: s })) return;
    m.sent = now;
    this.throwNow(k, a, s, t, now, true);
    this.a.host.sounds.tick(0.6);
  }

  // --- every frame ---------------------------------------------------------------------------------------------

  update(dt: number, now: number, seen: (c: Slot) => number): void {
    const S = this.a.host.sounds;
    this.slots.forEach((c, i) => {
      const own = this.mine?.i === i;
      const d = own ? 0 : seen(c);
      const k = this.courts[i]!;
      if (c.s?.p) {
        // (what the server has is the score; the clock runs from when it started)
        k.at = c.s.at || k.at;
        k.v = Math.max(k.v, c.s.at ? c.s.v : 0);
      } else if (!own) k.at = 0;
      if (d > 16) return;
      const vol = near(d, 4);
      for (const b of k.balls) {
        for (let n = 0; n < 60 && !b.ball.done && b.ball.ms < now - b.at; n++) b.ball.step();
        for (; b.heard < b.ball.knocks.length; b.heard++) {
          const e = b.ball.knocks[b.heard]!;
          if (e.k === 'rim') S.rim(vol * Math.min(1, e.v / 3));
          else if (e.k === 'board') S.thud(vol * 0.7);
          else {
            S.net(vol);
            if (own) S.coin(0.6, 4);
          }
        }
        if (b.ball.done && !b.rollZ) {
          S.thud(vol * 0.6);
          b.rollZ = b.ball.z;
          b.rollX = b.ball.x;
        } else if (b.rollZ) b.rollZ += dt * (0.7 + (b.rollZ + 1.1) * 0.9);
      }
      k.balls = k.balls.filter((b) => b.rollZ < 0.94);
      this.place(i, now);
      this.face(k, now, own);
    });
    for (const m of [this.balls, this.hoops, this.panes]) m.instanceMatrix.needsUpdate = true;
    if (this.mine) this.playing(dt, now);
  }

  private playing(dt: number, now: number): void {
    const m = this.mine!;
    const k = this.courts[m.i]!;
    const keys = m.st.keys;
    const side = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    if (side) this.turn(side * dt * 1100);
    const t = now - k.at;
    const on = k.at > 0 && t < HOOP.ms + 1300;
    if (on === m.done) {
      m.done = !on;
      if (m.done) {
        this.a.host.send(m.c.at, { k: 'over', v: k.v });
        m.st.shout(`${k.v} points`, k.v > k.best ? 'win' : 'plain', 2.4);
        this.a.host.sounds.chime(0.9, k.v >= k.best);
        k.best = Math.max(k.best, k.v);
      } else m.tick = 99;
      this.controls();
    }
    if (on) {
      // three, two, one; and the last five seconds
      const left = t < 0 ? Math.ceil(-t / 1000) : Math.ceil((HOOP.ms - t) / 1000);
      if (left !== m.tick && (t < 0 ? left <= 3 : left <= 5 && left >= 0)) {
        if (t < 0) m.st.shout(String(left), 'plain', 0.7);
        this.a.host.sounds.light(0.5);
      }
      if (t >= 0 && m.tick !== 99 && m.tick < 4 && left > 40) {
        m.st.shout('Go!', 'win', 0.7);
        this.a.host.sounds.light(0.7, true);
      }
      m.tick = left;
    }
    // where a good throw goes, for its first half
    this.dots.visible = on && t > -1500 && t < HOOP.ms;
    if (this.dots.visible) {
      const b = new HoopBall(Math.round(m.aim), Math.round(((SWEET[0] + SWEET[1]) / 2) * 1000), 0);
      for (let n = 0; n < 24; n++) b.step();
      for (let i = 0; i < 12; i++) {
        for (let n = 0; n < 8; n++) b.step();
        _v.set(b.x, b.y, b.z).applyMatrix4(m.c.m);
        const s = 1 - i * 0.045;
        this.dots.setMatrixAt(i, _m.makeScale(s, s, s).setPosition(_v));
      }
      this.dots.instanceMatrix.needsUpdate = true;
    }
  }

  private place(i: number, now: number): void {
    const k = this.courts[i]!;
    const m = this.slots[i]!.m;
    const t = k.at && now - k.at < HOOP.ms ? now - k.at : 0;
    _m.makeTranslation(hoopX(t), HOOP.y, HOOP.z).premultiply(m);
    this.hoops.setMatrixAt(i, _m);
    this.panes.setMatrixAt(i, _m);
    for (let n = 0; n < MAX; n++) {
      const b = k.balls[n];
      const at = i * MAX + n;
      if (b) {
        const roll = b.rollZ !== 0;
        const z = roll ? b.rollZ : b.ball.z;
        _v.set(roll ? b.rollX * (1 - (z + 0.6) * 0.2) : b.ball.x, roll ? 0.942 - z * 0.075 : b.ball.y, z);
        _q.setFromAxisAngle(_a.set(1, 0, 0), roll ? z / HOOP.ball : -b.ball.ms * 0.007);
        this.balls.setMatrixAt(at, _m.compose(_v, _q, _s).premultiply(m));
      } else if (n >= MAX - 3) {
        // three waiting at the foot of the ramp (one in your hands while you throw)
        const j = n - (MAX - 3);
        const held = this.mine?.i === i && !this.mine.done && j === 1;
        if (held) {
          const c = this.mine!.power?.k ?? 0;
          const fresh = Math.min(1, (now - this.mine!.sent) / 260);
          _v.set(0, 1.5 - 0.2 * c - 0.35 * (1 - fresh), 1.02 + 0.1 * c);
        } else _v.set((j - 1) * 0.21, 0.873, 0.985);
        _q.setFromAxisAngle(_a.set(0.5, 0.3, 0.8).normalize(), j * 2.1);
        this.balls.setMatrixAt(at, _m.compose(_v, _q, _s).premultiply(m));
      } else this.balls.setMatrixAt(at, HIDE);
    }
  }

  private face(k: Court, now: number, own: boolean): void {
    const t = now - k.at;
    const on = k.at > 0 && t < HOOP.ms + 1500;
    const left = on ? Math.max(0, Math.min(45, Math.ceil((HOOP.ms - Math.max(0, t)) / 1000))) : 45;
    const hot = on && left <= 10;
    const text = `${left}|${k.v}|${hot}`;
    void own;
    if (text === k.shown) return;
    k.shown = text;
    const { g, c, t: tex } = k.clock;
    g.fillStyle = '#0a0a12';
    g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = '600 22px Rubik, sans-serif';
    g.fillStyle = '#9fb0d8';
    g.fillText('TIME', 112, 20);
    g.fillText(hot ? 'THREES' : 'SCORE', 336, 20);
    g.font = '700 78px DSEG7, Rubik, sans-serif';
    g.fillStyle = hot ? '#ff4a3a' : '#ffb03a';
    g.fillText(String(left).padStart(2, '0'), 112, 80);
    g.fillStyle = '#ff5a4a';
    g.fillText(String(k.v).padStart(3, '0'), 336, 80);
    tex.needsUpdate = true;
  }

  view(cam: THREE.PerspectiveCamera, dt: number): void {
    const m = this.mine!;
    const tall = innerWidth < innerHeight;
    fill(cam, m.c.m, [0, tall ? 1.95 : 1.98, -0.6], [0, tall ? 0.02 : -0.03, 1], 1.0, tall ? 1.9 : 1.62, m.room.update(dt));
  }

  pose(c: Slot, t: number): Pose {
    // up from the chest and out, as each ball goes
    const k = this.courts[this.slots.indexOf(c)]!;
    const last = k.balls[k.balls.length - 1];
    const u = last ? (this.a.host.now() - last.at) / 1000 : 9;
    const up = u < 0.35 ? 1 - u / 0.35 : 0;
    const b = Math.sin(t * 3) * 0.01;
    return {
      handL: { at: [0.1, -0.1 + 0.55 * up + b, 0.36 + 0.14 * up], elbow: [0.5, -0.8, 0], palm: [-0.6, 0.2, 0.8], fingers: [0, 1, 0.3], fist: 0.1 },
      handR: { at: [-0.1, -0.1 + 0.6 * up + b, 0.36 + 0.16 * up], elbow: [-0.5, -0.8, 0], palm: [0.6, 0.2, 0.8], fingers: [0, 1, 0.3], fist: 0.1 },
      torso: [-0.03 - 0.05 * up, 0, 0],
      head: [-0.12, 0, 0],
      legs: 0,
    };
  }

  end(): void {
    const m = this.mine;
    if (!m) return;
    if (!m.done) this.a.host.send(m.c.at, { k: 'over', v: 0 });
    const k = this.courts[m.i]!;
    k.at = 0;
    k.v = 0;
    this.dots.visible = false;
    this.mine = null;
  }

  dispose(): void {
    this.end();
    for (const m of [this.balls, this.hoops, this.panes, this.dots]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.clocks[0]?.geometry.dispose();
    for (const k of this.courts) k.clock.t.dispose();
    for (const m of this.mats) m.dispose();
    this.skin.dispose();
  }
}

/** A basketball: orange, its seams black. */
function ballSkin(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e0702a';
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = i % 2 ? 'rgba(90,30,5,0.16)' : 'rgba(255,190,130,0.14)';
    g.fillRect((i * 97) % 256, (i * 57) % 128, 2, 1);
  }
  g.strokeStyle = '#1e120c';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 64);
  g.lineTo(256, 64);
  for (const x of [0, 128, 256]) {
    g.moveTo(x, 0);
    g.lineTo(x, 128);
  }
  for (const x of [64, 192]) {
    g.moveTo(x - 34, 0);
    g.bezierCurveTo(x - 34, 46, x - 34, 82, x - 34, 128);
    g.moveTo(x + 34, 0);
    g.bezierCurveTo(x + 34, 46, x + 34, 82, x + 34, 128);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
