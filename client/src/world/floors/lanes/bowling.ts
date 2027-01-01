// 2.2: bowling as everyone on the floor sees it. The server decides each ball (shared/src/play/
// lanes.ts) and says what was thrown and when; from that alone this draws the walk up, the roll, the
// pins' fall (the same steps the server worked it out with), the machine, the cards on the monitors.
// Lanes nobody has taken are kept busy by the house's own bowlers, by the clock, the same for all.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look as BodyLook } from '../../../../../shared/src/look.ts';
import { ALL, BOWL_DT, BowlSim, LANE, THROW, count, frameOf, marks, strikesRunning, total, totals, type Throw } from '../../../../../shared/src/play/bowling.ts';
import { HOUSE, SET_MS, WALK_MS, houseGame, type LaneState, type RollEvent } from '../../../../../shared/src/play/lanes.ts';
import { LANES, laneToWorld, laneZ } from '../../../../../shared/src/play/places.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { motionOf } from '../../contract.ts';
import type { Person } from '../../characters.ts';
import type { Spot } from '../../interact.ts';
import { rng } from '../../city/sky.ts';
import type { Game, Placed, PlayHost, Records } from '../../play/index.ts';
import { near } from '../../play/sounds.ts';
import { Stage, type Slider } from '../../play/stage.ts';
import { el } from '../../../ui/kit.ts';
import type { RecordWall } from '../common.ts';
import { own } from '../common.ts';
import type { Monitors, SheetRow } from './art.ts';
import { address, delivery, walked } from './motions.ts';

export const BALLS = ['#d0265c', '#1d5fd0', '#16161c', '#e07a1a', '#16906a', '#7a33c8', '#c9ccd6', '#0f8fa8'] as const;

/** The house's bowlers, dressed for it. */
const HOUSE_LOOKS: BodyLook[] = [
  { v: 1, body: 'm', outfit: 'casual', skin: 2, hair: '#3a2417', top: '#1f9fb0', bottom: '#23262e', shoes: '#e9e7f0', build: 1.12 },
  { v: 1, body: 'f', outfit: 'smart', skin: 1, hair: '#b5552b', top: '#d43c86', bottom: '#1b2350', shoes: '#e9e7f0', height: 0.95 },
  { v: 1, body: 'm', outfit: 'hoodie', skin: 5, hair: '#15110f', top: '#e0a72c', bottom: '#2a2c33', shoes: '#e9e7f0', height: 1.05 },
  { v: 1, body: 'f', outfit: 'punk', skin: 3, hair: '#17110e', top: '#7a33c8', bottom: '#16181d', shoes: '#e9e7f0', height: 1.02 },
];

/** Lanes the house keeps busy while nobody has them (High; Low only the last). */
const AMBIENT = [1, 6];
/** A house game starts on every one of these (ms). */
const HOUSE_SLOT = 600_000;
/** Where a bowler stands to aim: behind the line (m). */
const STANCE = 3.7;
/** The ball is carried this far to the right of the body's middle. */
const CARRY = 0.24;
const BENCH_X = -127.45;
const BENCH_TOP = 0.45;

// --- the pins and the balls --------------------------------------------------------------------------

const PIN_RED = new THREE.Color('#d0263c');
const PIN_WHITE = new THREE.Color('#f7f4ee');

/** A regulation pin turned on a lathe, its two red stripes in the vertices. Its foot at the origin. */
export function pinGeometry(high: boolean): THREE.BufferGeometry {
  const r: [number, number][] = [
    [0, 0], [0.025, 0], [0.0258, 0.004], [0.0359, 0.019], [0.0497, 0.0572], [0.0578, 0.0857], [0.0605, 0.1143], [0.0579, 0.1492], [0.0472, 0.184],
    [0.0375, 0.2143], [0.0322, 0.229], [0.0311, 0.235], [0.0282, 0.2438], [0.0229, 0.254], [0.0233, 0.264], [0.0236, 0.2708], [0.0262, 0.291], [0.0297, 0.315], [0.0323, 0.3429], [0.0304, 0.358], [0.0236, 0.3725], [0.012, 0.3795], [0, 0.381],
  ];
  const g = new THREE.LatheGeometry(r.map(([x, y]) => new THREE.Vector2(x, y)), high ? 20 : 12);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    (y > 0.232 && y < 0.245) || (y > 0.262 && y < 0.275) ? PIN_RED.toArray(c, i * 3) : PIN_WHITE.toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
export function pinMaterial(q: Quality): THREE.Material {
  return own(q === 'high' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }) : new THREE.MeshLambertMaterial({ vertexColors: true }), 'pins');
}

/** A ball with its three holes, drawn into the vertices of a fine sphere. */
export function ballGeometry(high: boolean): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(LANE.ballR, high ? 40 : 20, high ? 28 : 14);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const holes = [new THREE.Vector3(0.16, 1, 0.1), new THREE.Vector3(-0.16, 1, 0.1), new THREE.Vector3(0, 1, -0.34)].map((v) => v.normalize());
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const hole = holes.some((h) => h.dot(v) > 0.991);
    // a marbled swirl through it
    const s = hole ? 0.03 : 0.78 + 0.34 * Math.sin(v.x * 7 + Math.sin(v.y * 6) * 2.2 + v.z * 5);
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
export function ballMaterial(q: Quality): THREE.Material {
  return own(q === 'high' ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }) : new THREE.MeshLambertMaterial({ vertexColors: true }), 'balls');
}

// --- a lane ---------------------------------------------------------------------------------------------

interface Roll {
  e: RollEvent;
  sim: BowlSim;
  /** Stepped this far, and whether it's come to rest (at `secs`). */
  done: boolean;
  secs: number;
  rolled: boolean;
  hit: boolean;
  gutter: boolean;
  said: boolean;
  machine: boolean;
  /** Each pin's way of going over: the direction it was knocked, how fast, a twist. */
  fall: ({ x: number; y: number; v: number } | null)[];
}

interface Actor {
  id: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  sit: boolean;
  seen: boolean;
  /** One of the house's: a body of this game's own. */
  body: Person | null;
  /** When they last let go of a ball (server ms), for the way they follow it. */
  pose: 'none' | 'hold' | 'deliver';
}

class Lane {
  s: LaneState | null = null;
  q: RollEvent[] = [];
  cur: Roll | null = null;
  /** The pins standing for the next ball, as drawn. */
  rack = ALL;
  /** The cards as shown: a ball counts once the pins have settled. */
  cards = new Map<number, number[][]>();
  actors: Actor[] = [];
  /** The house is playing here by itself (which game, by the clock), or nobody. */
  house = -1;
  word = '';
  wordT = 0;
  drawn = '';
  /** A new rack coming down after someone joined or started again (s left). */
  reset = 0;

  constructor(readonly i: number) {}

  get z(): number {
    return laneZ(this.i);
  }
  /** Whose ball it is as shown: the one playing, the next to come, or the state's. */
  get turn(): number {
    if (this.cur && !this.cur.machine) return this.cur.e.i;
    if (this.q.length) return this.q[0]!.i;
    return this.s && !this.s.over ? this.s.turn : -1;
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3();
const _flip = new THREE.Matrix4().makeScale(1, -1, 1);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const smooth = (k: number) => {
  const t = Math.min(1, Math.max(0, k));
  return t * t * (3 - 2 * t);
};

export class Bowling implements Game {
  private readonly lanes = Array.from({ length: LANES.count }, (_, i) => new Lane(i));
  private readonly pins: THREE.InstancedMesh;
  private readonly balls: THREE.InstancedMesh;
  private readonly sweeps: THREE.InstancedMesh;
  private readonly aim: THREE.Mesh;
  private readonly group: THREE.Group;
  /** The lane you're bowling on. */
  private mine: Lane | null = null;
  private stage: Stage | null = null;
  private sheet: HTMLElement | null = null;
  private stand: Slider | null = null;
  private point: Slider | null = null;
  private spin: Slider | null = null;
  private sentAt = 0;
  private joining = 0;
  private aimed = '';
  private ended = '';
  private readonly cam = { at: new THREE.Vector3(), to: new THREE.Vector3(), set: false };
  private clock = 0;

  constructor(
    private readonly host: PlayHost,
    parent: THREE.Group,
    private readonly monitors: Monitors,
    private readonly quality: Quality,
    private readonly wall: RecordWall,
  ) {
    const high = quality === 'high';
    this.group = new THREE.Group();
    this.group.name = 'bowling';
    parent.add(this.group);
    const n = LANES.count * 10;
    // (each twice: itself, and itself in the lane's polish)
    this.pins = new THREE.InstancedMesh(pinGeometry(high), pinMaterial(quality), n * 2);
    this.pins.frustumCulled = false;
    this.balls = new THREE.InstancedMesh(ballGeometry(high), ballMaterial(quality), LANES.count * 2);
    this.balls.frustumCulled = false;
    for (let i = 0; i < LANES.count * 2; i++) this.balls.setColorAt(i, new THREE.Color(BALLS[(i % LANES.count) % BALLS.length]!));
    (this.pins.material as THREE.Material).side = THREE.DoubleSide;
    (this.balls.material as THREE.Material).side = THREE.DoubleSide;
    this.sweeps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.13, LANES.wide - 0.04), own(new THREE.MeshLambertMaterial({ color: '#3a4160' }), 'sweep'), LANES.count);
    this.sweeps.frustumCulled = false;
    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 2 * 3), 3));
    line.setAttribute('color', new THREE.BufferAttribute(new Float32Array(26 * 2 * 4), 4));
    const index: number[] = [];
    for (let i = 0; i < 25; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    line.setIndex(index);
    this.aim = new THREE.Mesh(line, own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'aim'));
    this.aim.renderOrder = 3;
    this.aim.frustumCulled = false;
    this.aim.visible = false;
    this.group.add(this.pins, this.balls, this.sweeps, this.aim);
  }

  // --- what the server says --------------------------------------------------------------------------------

  fits(at: string): boolean {
    return at.startsWith('lane:');
  }
  private lane(at: string): Lane | null {
    return this.lanes[Number(at.slice(5)) - 1] ?? null;
  }

  set(at: string, s: unknown | null): void {
    const l = this.lane(at);
    if (!l) return;
    const st = s as LaneState | null;
    l.q.length = 0;
    l.cur = null;
    l.s = st && st.p.length ? st : null;
    l.rack = l.s?.rack ?? ALL;
    l.cards = new Map(l.s?.p.map((p) => [p.id, p.card]));
    l.house = -1;
    this.cast(l);
  }

  on(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    const l = this.lane(at);
    if (!l) return;
    if (l.house >= 0) {
      l.house = -1;
      l.q.length = 0;
      l.cur = null;
      l.rack = ALL;
      l.cards.clear();
    }
    const st = s as LaneState | null;
    const rolls = ev.filter((e) => e.k === 'roll') as unknown as RollEvent[];
    l.q.push(...rolls);
    const was = l.s;
    l.s = st && st.p.length ? st : null;
    if (l.s) {
      const coming = new Set([...(l.cur && !l.cur.machine ? [l.cur.e.by] : []), ...l.q.map((e) => e.by)]);
      for (const p of l.s.p) if (!coming.has(p.id)) l.cards.set(p.id, p.card);
      // a fresh game: everything set again
      if (!rolls.length && l.s.p.every((p) => p.card.length === 0) && (!was || was.p.some((p) => p.card.length))) {
        l.rack = ALL;
        l.reset = 1.2;
      }
    } else {
      l.q.length = 0;
      l.cur = null;
      l.rack = ALL;
      l.cards.clear();
    }
    this.cast(l);
    if (id === this.host.me) {
      this.sentAt = 0;
      const on = l.s?.p.some((p) => p.id === id) ?? false;
      if (on && !this.mine && this.joining) this.start(l);
      else if (!on && this.mine === l) this.stop();
    }
  }

  records(r: Records): void {
    this.wall.hear(r);
  }

  /** The bodies for who's on a lane now: the house's get one of this game's own. */
  private cast(l: Lane): void {
    const want = l.s?.p ?? [];
    for (const a of l.actors) if (!want.some((p) => p.id === a.id)) this.letGo(a);
    l.actors = want.map((p, i) => {
      const had = l.actors.find((a) => a.id === p.id);
      if (had) return had;
      const seat = this.seat(l, i);
      const a: Actor = { id: p.id, ...seat, yaw: -Math.PI / 2, speed: 0, sit: true, seen: false, body: null, pose: 'none' };
      if (p.id < 0) {
        const k = -1 - p.id;
        a.body = this.host.characters.create(HOUSE_LOOKS[k % HOUSE_LOOKS.length]!, `${HOUSE[k]?.name ?? 'House'} (bot)`) as Person;
        this.group.add(a.body.root);
      } else {
        // where they stand now, walking over
        const b = this.host.body(p.id);
        if (b) Object.assign(a, { x: b.root.position.x, z: b.root.position.z, yaw: b.root.rotation.y, sit: false });
      }
      return a;
    });
  }

  private letGo(a: Actor): void {
    if (a.body) {
      a.body.root.removeFromParent();
      a.body.dispose();
    } else this.host.body(a.id)?.hold(null);
  }

  /** Where bowler i waits: on the bench behind the lane. */
  private seat(l: Lane, i: number): { x: number; z: number } {
    const side = l.i % 2 === 0 ? 1 : -1;
    const pair = (laneZ(l.i) + laneZ(l.i + (l.i % 2 === 0 ? 1 : -1))) / 2;
    return { x: BENCH_X, z: pair + side * (0.37 + Math.min(i, 2) * 0.53) + (i > 2 ? side * 0.4 : 0) };
  }

  // --- every frame -------------------------------------------------------------------------------------------

  update(dt: number, now: number): void {
    this.clock += dt;
    this.wall.update(dt, this.host);
    if (this.joining && now > this.joining) this.joining = 0;
    for (const l of this.lanes) {
      this.housekeeping(l, now);
      this.advance(l, dt, now);
      this.people(l, dt, now);
      this.draw(l, now);
      this.monitor(l, dt);
    }
    this.pins.instanceMatrix.needsUpdate = true;
    this.balls.instanceMatrix.needsUpdate = true;
    this.sweeps.instanceMatrix.needsUpdate = true;
    if (this.mine) this.playing(dt, now);
    this.ask();
  }

  /** A lane nobody has: the house's own game, by the clock. */
  private housekeeping(l: Lane, now: number): void {
    const busy = this.quality === 'high' ? AMBIENT.includes(l.i) : l.i === AMBIENT[1];
    if (!busy) return;
    if (l.s && l.house < 0) return;
    const slot = Math.floor(now / HOUSE_SLOT);
    if (l.house === slot) return;
    const g = houseGame(2, slot * HOUSE_SLOT, rng(slot * 31 + l.i));
    // (two of the house's who aren't on the other lane)
    const shift = l.i === AMBIENT[0] ? 0 : 2;
    const first = firstOf(g.s);
    const as = (id: number) => -1 - ((-1 - id - first + HOUSE.length + shift) % HOUSE.length);
    for (const p of g.s.p) p.id = as(p.id);
    for (const e of g.ev) e.by = as(e.by);
    l.house = slot;
    l.cards.clear();
    l.q = g.ev.filter((e) => {
      if (e.at + WALK_MS + 9000 < now) {
        l.cards.set(e.by, e.card);
        l.rack = e.rack2;
        return false;
      }
      return true;
    });
    l.cur = null;
    l.s = { ...g.s, over: true, p: g.s.p.map((p) => ({ ...p, name: HOUSE[-1 - p.id]!.name })) };
    for (const a of l.actors) this.letGo(a);
    l.actors = [];
    this.cast(l);
  }

  private advance(l: Lane, dt: number, now: number): void {
    l.reset = Math.max(0, l.reset - dt);
    if (l.wordT > 0 && (l.wordT -= dt) <= 0) l.word = '';
    if (!l.cur && l.q.length && now >= l.q[0]!.at - 20) {
      const e = l.q.shift()!;
      l.cur = { e, sim: new BowlSim(e.b, e.rack), done: false, secs: 0, rolled: false, hit: false, gutter: false, said: false, machine: false, fall: Array.from({ length: 10 }, () => null) };
      l.rack = e.rack;
      l.reset = 0;
    }
    const c = l.cur;
    if (!c) return;
    const t = (now - c.e.at - WALK_MS) / 1000;
    if (t < 0) return;
    const loud = this.loud(l);
    if (!c.rolled) {
      c.rolled = true;
      if (t < 0.6) this.host.sounds.roll(loud, 18.6 / (c.e.b.v / 100));
    }
    // (caught up at most a second's steps a frame: a hidden tab, a house game joined halfway)
    for (let n = 0; n < 2400 && !c.done && c.sim.t < t; n++) {
      if (!c.sim.step()) {
        c.done = true;
        c.secs = c.sim.t;
      }
      c.sim.pins.forEach((p, i) => {
        if (p.down && !c.fall[i]) c.fall[i] = { x: p.vx, y: p.vy, v: Math.hypot(p.vx, p.vy) };
      });
    }
    void BOWL_DT;
    if (!c.hit && c.sim.hitAt >= 0) {
      c.hit = true;
      if (t - c.sim.hitAt < 0.5) this.host.sounds.pins(this.loud(l, LANE.length), count(c.e.down));
    }
    if (!c.gutter && c.sim.ball.gutter !== 0) {
      c.gutter = true;
      if (t < 4) this.host.sounds.gutter(this.loud(l, c.sim.ball.y));
    }
    if (!c.said && c.done && t > c.secs + 0.15) {
      c.said = true;
      this.settle(l, c);
    }
    if (c.done && t > c.secs + SET_MS / 1000 - 0.35) c.machine = true;
    if (c.done && t >= c.secs + SET_MS / 1000) {
      l.rack = c.e.rack2;
      l.cur = null;
    }
  }

  /** The pins have come to rest: the card, the word for it, how the bowler takes it. */
  private settle(l: Lane, c: Roll): void {
    l.cards.set(c.e.by, c.e.card);
    const n = count(c.e.down);
    const f = c.e.card.length - 1;
    const balls = c.e.card[f] ?? [];
    const mark = marks(balls, f).at(-1);
    const strikes = mark === 'X' ? strikesRunning(c.e.card) : 0;
    const word = mark === 'X' ? (strikes === 2 ? 'DOUBLE!' : strikes === 3 ? 'TURKEY!' : strikes > 3 ? `${strikes} IN A ROW!` : 'STRIKE!') : mark === '/' ? 'SPARE!' : '';
    if (word) {
      l.word = word;
      l.wordT = 2.6;
      const loud = this.loud(l, 4);
      this.host.sounds.chime(loud * (mark === 'X' ? 1 : 0.7));
      const a = l.actors.find((q) => q.id === c.e.by);
      const body = a && (a.body ?? this.host.body(a.id));
      if (body && a?.seen !== false) body.gesture(mark === 'X' ? 'cheer' : 'thumbs');
      // whoever is bowling with them claps
      if (mark === 'X') for (const o of l.actors) if (o !== a && o.body) o.body.gesture('clap');
    }
    if (this.mine === l && this.stage) {
      const who = l.s?.p.find((p) => p.id === c.e.by);
      const own = c.e.by === this.host.me;
      if (word) this.stage.shout(own ? word : `${who?.name ?? ''}: ${word}`, mark === 'X' ? 'win' : 'plain');
      else this.stage.shout(c.gutter && n === 0 ? 'Gutter ball' : n === 0 ? 'Missed' : String(n), 'plain', 1.2);
    }
    this.host.sounds.machine(this.loud(l, LANE.length) * 0.8);
    if (c.e.over || frameOf(c.e.card) >= 10) this.wall.soon(1.5);
  }

  private loud(l: Lane, down = 0): number {
    const p = this.host.camera.position;
    const w = laneToWorld(l.i, 0, down);
    return near(Math.hypot(p.x - w.x, p.z - w.z), this.mine && this.mine !== l ? 4 : 9);
  }

  // --- bodies --------------------------------------------------------------------------------------------------

  private people(l: Lane, dt: number, now: number): void {
    const c = l.cur;
    const t = c ? (now - c.e.at) / 1000 : 0;
    const walk = WALK_MS / 1000;
    l.actors.forEach((a, i) => {
      a.pose = 'none';
      const mineToAim = this.mine === l && a.id === this.host.me;
      let pose = null;
      if (c && c.e.i === i && c.e.by === a.id && t < walk + Math.min(3.2, (c.sim.hitAt > 0 ? c.sim.hitAt : 2.2) + 0.9)) {
        // up to the line with it
        const p = t / walk;
        const line = laneToWorld(l.i, c.e.b.x / 1000 - CARRY, 0);
        const k = walked(Math.max(0, p));
        if (t < 0) a.x += (LANES.foul + STANCE - a.x) * Math.min(1, dt * 8);
        const from = LANES.foul + STANCE;
        const x = t < 0 ? a.x : from + (LANES.foul + 0.42 - from) * k;
        a.speed = p < 0.92 && p > 0 ? Math.min(3.6, Math.abs(x - a.x) / Math.max(dt, 0.004)) : 0;
        a.x = x;
        a.z += (line.z - a.z) * Math.min(1, dt * 9);
        // turned by as much as the ball is sent sideways
        a.yaw = -Math.PI / 2 - c.e.b.a / 1000;
        a.sit = false;
        pose = delivery(Math.max(0, p));
        a.pose = p < 1 ? 'hold' : 'deliver';
      } else {
        const up = l.turn === i && !(c && !c.machine && t > 0 && c.e.i !== i) && (l.house < 0 || l.q.length > 0);
        const s = up ? { x: LANES.foul + STANCE, z: laneToWorld(l.i, (mineToAim && this.stand ? this.stand.value / 1000 : 0.15) - CARRY, 0).z } : this.seat(l, i);
        const dx = s.x - a.x;
        const dz = s.z - a.z;
        const d = Math.hypot(dx, dz);
        const standing = up || i > 2;
        // the last shuffle sideways while aiming is a slide of the feet, not a walk
        if (d > 0.5 || (d > 0.04 && !up)) {
          a.sit = false;
          a.speed = Math.min(2.3, 0.7 + d * 2);
          const k = Math.min(1, (a.speed * dt) / d);
          a.x += dx * k;
          a.z += dz * k;
          a.yaw = turnTo(a.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
        } else {
          a.speed = up && d > 0.02 ? Math.min(0.6, d * 4) : 0;
          a.x += dx * Math.min(1, dt * 7);
          a.z += dz * Math.min(1, dt * 7);
          const aim = mineToAim && up && this.point ? this.point.value / 1000 : 0;
          a.yaw = turnTo(a.yaw, -Math.PI / 2 - aim, 1 - Math.exp(-dt * 9));
          a.sit = !standing;
          if (up && !l.reset) {
            pose = address(this.clock + i);
            a.pose = 'hold';
          }
        }
      }
      const body = a.body ?? this.host.body(a.id);
      if (!body) return;
      if (a.body) {
        const r = a.body.root;
        r.position.set(a.x, 0, a.z);
        r.rotation.y = a.yaw;
        const eye = this.host.camera.position;
        a.seen = Math.hypot(eye.x - a.x, eye.z - a.z) < (this.quality === 'high' ? 30 : 18);
        r.visible = a.seen;
        if (!a.seen) return;
        a.body.sit(a.sit ? BENCH_TOP : null, true);
        a.body.setMotion(motionOf(a.speed));
      } else if (a.id === this.host.me) {
        a.seen = true;
        if (this.mine === l) {
          this.host.stand({ x: a.x, y: 0, z: a.z, yaw: a.yaw, sit: a.sit ? BENCH_TOP : undefined });
          body.setMotion(motionOf(a.speed));
        }
      } else a.seen = body.root.visible;
      body.hold(pose, a.pose === 'deliver' ? 0.1 : 0.22);
      a.body?.update(dt);
    });
  }

  placed(id: number): Placed | null {
    for (const l of this.lanes) {
      if (l.house >= 0) continue;
      const a = l.actors.find((q) => q.id === id);
      if (a) return { x: a.x, y: 0, z: a.z, yaw: a.yaw, sit: a.sit ? BENCH_TOP : undefined, speed: a.speed };
    }
    return null;
  }

  // --- the pins, the ball, the machine ---------------------------------------------------------------------------

  private draw(l: Lane, now: number): void {
    const c = l.cur;
    const z0 = l.z;
    const F = LANES.foul;
    const t = c ? (now - c.e.at - WALK_MS) / 1000 : 0;
    /** Seconds into the machine's part, or -1. */
    const u = c && c.done ? t - c.secs - 0.25 : -1;
    const left = c ? c.e.rack & ~c.e.down : 0;
    const keeps = c ? c.e.rack2 !== ALL || left === ALL : false;
    for (let i = 0; i < 10; i++) {
      const k = l.i * 10 + i;
      const p = c?.sim.pins[i];
      let shown = false;
      if (c && p && p.up && (u < 1.25 || (keeps && !p.down))) {
        // as the roll has it
        shown = !p.gone;
        let lift = 0;
        let back = 0;
        if (u > 0) {
          if (!p.down) lift = keeps ? 0.46 * (smooth((u - 0.3) / 0.35) - smooth((u - 1.4) / 0.6)) : 0;
          if (p.down || !keeps) back = Math.max(0, smooth((u - 0.7) / 0.5) * 1.5 - (p.y - LANE.length + 0.35));
        }
        const f = c.fall[i];
        const y = p.y + back;
        if (y > LANE.length + LANE.deck + 0.55) shown = false;
        if (!p.down || !f) {
          // (pushed back standing: it goes over the edge with the rest)
          _q.identity();
          _p.set(F - y, lift, z0 - p.x);
        } else {
          const a = Math.min(Math.PI / 2, p.t * (3 + f.v * 2.2) + p.t * p.t * 9);
          const hop = Math.max(0, Math.min(1.9, f.v * 0.3) * p.t - 4.9 * p.t * p.t);
          const n = f.v || 1;
          // over about the axis square to the way it was knocked, turning as it goes
          _a.set(-f.x / n, 0, f.y / n);
          _q.setFromAxisAngle(_a, a * (hop > 0.02 ? 1.15 : 1));
          _r.setFromAxisAngle(_a.set(0, 1, 0), (i % 2 ? 1 : -1) * Math.min(1, p.t * 2.2) * (0.6 + (i % 3) * 0.7));
          _q.premultiply(_r);
          const sink = y > LANE.length + LANE.deck ? (y - LANE.length - LANE.deck) * 0.7 : 0;
          _p.set(F - y, Math.sin(a) * LANE.pinR + hop - sink, z0 - p.x);
          // its foot stays behind as it goes over: the middle is where the roll has it
          const lean = Math.sin(a) * 0.14;
          _p.x += (f.y / n) * lean;
          _p.z += (f.x / n) * lean;
        }
      }
      if (!shown && (!c || u >= 1.3)) {
        // the next rack let down
        const want = c ? c.e.rack2 : l.rack;
        const fresh = c ? !(keeps && left & (1 << i)) : true;
        if (want & (1 << i) && fresh) {
          const d = c ? smooth((u - 1.45) / 0.6) : 1 - smooth(l.reset / 0.8);
          const [px, py] = PIN_AT[i]!;
          shown = d > 0.01;
          _q.identity();
          _p.set(F - py, 0.5 * (1 - d), z0 - px);
        }
      }
      if (shown) this.pins.setMatrixAt(k, _m.compose(_p, _q, _s));
      else this.pins.setMatrixAt(k, HIDE);
      if (shown && _p.y >= -0.02) this.pins.setMatrixAt(LANES.count * 10 + k, _m.premultiply(_flip));
      else this.pins.setMatrixAt(LANES.count * 10 + k, HIDE);
    }
    // the bar that clears them
    {
      const down = u > 0 ? smooth(u / 0.3) - smooth((u - 2.0) / 0.3) : 0;
      const push = u > 0 ? smooth((u - 0.7) / 0.5) - smooth((u - 1.25) / 0.35) : 0;
      if (down > 0.01) this.sweeps.setMatrixAt(l.i, _m.compose(_p.set(F - LANE.length + 0.36 - push * 1.25, 0.9 - down * 0.82, z0), _q.identity(), _s));
      else this.sweeps.setMatrixAt(l.i, HIDE);
    }
    // the ball: in the hand, then down the lane
    let ball = false;
    _q.identity();
    const holder = l.actors.find((a) => a.pose === 'hold' && a.seen);
    if (c && t >= 0 && !c.sim.ball.gone) {
      const b = c.sim.ball;
      ball = b.y < LANE.length + LANE.deck + 0.1;
      const dip = b.gutter ? Math.min(0.095, Math.abs(Math.abs(b.x) - LANE.width / 2) * 0.9) : 0;
      // (set down from the hand: it drops the last of the way as it rolls off)
      const drop = Math.max(0, 0.16 * (1 - b.y / 0.9));
      _p.set(F - b.y, LANE.ballR - dip + drop * drop * 3, z0 - b.x);
      _q.setFromAxisAngle(_a.set(0, 0, 1), b.y / LANE.ballR);
      _r.setFromAxisAngle(_a.set(1, 0, 0), b.x * 6 + b.spin * b.y * 0.3);
      _q.premultiply(_r);
    } else if (holder) {
      const body = holder.body ?? this.host.body(holder.id);
      const h = body?.part('hand', _p);
      if (body && h) {
        const p = c && c.e.by === holder.id ? Math.max(0, (now - c.e.at) / WALK_MS) : 0;
        const k = smooth((p - 0.12) / 0.3);
        // on the palm at first, then hanging from the fingers through the swing
        h.y += 0.085 * (1 - k) - 0.085 * k;
        h.z += 0.03 * (1 - k) + (p > 0.6 && p < 0.9 ? -0.05 : 0.02) * k;
        h.x += 0.02;
        body.root.localToWorld(h);
        ball = true;
      }
    }
    if (ball) {
      this.balls.setMatrixAt(l.i, _m.compose(_p, _q, _s));
      this.balls.setMatrixAt(LANES.count + l.i, _p.x < F ? _m.premultiply(_flip) : HIDE);
    } else {
      this.balls.setMatrixAt(l.i, HIDE);
      this.balls.setMatrixAt(LANES.count + l.i, HIDE);
    }
  }

  private rows(l: Lane): SheetRow[] {
    const turn = l.turn;
    return (l.s?.p ?? []).map((p, i) => ({ name: p.id === this.host.me ? 'You' : p.name, card: l.cards.get(p.id) ?? [], on: i === turn }));
  }

  private monitor(l: Lane, _dt: number): void {
    const rows = this.rows(l);
    const key = JSON.stringify([rows, l.word]);
    if (key === l.drawn) return;
    l.drawn = key;
    this.monitors.draw(l.i, `LANE ${l.i + 1}`, rows, l.word);
    if (this.mine === l) this.drawSheet(rows);
  }

  // --- you --------------------------------------------------------------------------------------------------------

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    for (const l of this.lanes) {
      const x = LANES.foul + 3.6;
      const d = Math.hypot(Math.max(0, Math.abs(p.x - x) - 1.1), p.z - l.z);
      if (d > 1.25) continue;
      const people = l.house < 0 ? (l.s?.p.filter((q) => q.id > 0) ?? []) : [];
      out.push({
        key: `lane:${l.i}:${people.length}`,
        x,
        z: l.z,
        d: d * 0.5,
        any: true,
        label: people.length ? `Bowl with ${people[0]!.name} · Lane ${l.i + 1}` : `Bowl · Lane ${l.i + 1}`,
        use: () => (people.length ? this.join(l, 0) : this.choose(l)),
      });
    }
    return out;
  }

  /** The card that asks who bowls, its lane, and who was there when it was last drawn. */
  private asking: { l: Lane; st: Stage; who: string | null } | null = null;

  private join(l: Lane, rivals: number): void {
    if (this.host.send(`lane:${l.i + 1}`, { k: 'join', h: rivals })) this.joining = this.host.now() + 4000;
  }

  /** Alone, or against the house's bowlers. */
  private choose(l: Lane): void {
    this.host.take(this);
    const st = new Stage(this.host.ui, `Lane ${l.i + 1}`, () => {
      st.close();
      if (this.stage === st) this.stage = null;
      if (!this.mine) this.host.free(this);
    });
    this.stage = st;
    this.asking = { l, st, who: null };
    this.ask();
  }

  /** What there is to choose; 2.2.1: asked again when somebody starts on the lane meanwhile. */
  private ask(): void {
    const a = this.asking;
    if (!a) return;
    const { l, st } = a;
    if (this.stage !== st || this.mine) {
      this.asking = null;
      return;
    }
    const who = l.house < 0 ? (l.s?.p.find((q) => q.id > 0 && q.id !== this.host.me)?.name ?? '') : '';
    if (who === a.who) return;
    a.who = who;
    st.clear();
    st.live(true);
    const go = (n: number) => {
      st.live(false);
      this.join(l, n);
      setTimeout(() => this.stage === st && !this.mine && st.leave(), 4200);
    };
    if (who) {
      st.say(`${who} has just started here.`);
      st.button(`Bowl with ${who}`, 'Digit1', () => go(0), 'primary wide');
      return;
    }
    st.say('Ten frames. Who’s bowling?');
    st.button('On my own', 'Digit1', () => go(0), 'wide');
    st.button('Against one', 'Digit2', () => go(1), 'primary wide');
    st.button('Against two', 'Digit3', () => go(2), 'wide');
  }

  private start(l: Lane): void {
    this.joining = 0;
    this.stage?.close();
    this.mine = l;
    this.host.take(this);
    this.cam.set = false;
    const st = new Stage(this.host.ui, `Lane ${l.i + 1}`, () => this.leave());
    this.stage = st;
    this.sheet = el('div', 'play-sheet-box');
    st.top.append(this.sheet);
    // (a phone on its side: small, under your balance, clear of the menu: play.css)
    st.top.classList.add('links');
    l.drawn = '';
    this.controls();
  }

  private controls(): void {
    const st = this.stage!;
    st.clear();
    this.ended = '';
    this.stand = st.slider('Stand', ['KeyA', 'KeyD'], { min: -THROW.x, max: THROW.x, value: 0, step: 380 }, () => {});
    this.point = st.slider('Aim', ['ArrowLeft', 'ArrowRight'], { min: -THROW.a, max: THROW.a, value: 0, step: 46 }, () => {});
    this.spin = st.slider('Hook', ['KeyQ', 'KeyE'], { min: -THROW.s, max: THROW.s, value: 0, step: 110 }, () => {});
    st.power('Hold to bowl', (k) => this.bowl(k));
    st.onDrag = (dx, dy) => {
      // across to aim; with a finger low down it is the same slide of the sights
      this.point?.set(this.point.value + dx * 0.16);
      void dy;
    };
  }

  private throwNow(k: number): Throw {
    // a good hand strays a little; a ball flung as hard as it goes strays more
    const wild = 1 + Math.max(0, k - 0.86) * 16;
    const err = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    const clampI = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
    return {
      x: clampI(this.stand!.value + err() * 7 * wild, -THROW.x, THROW.x),
      a: clampI(this.point!.value + err() * 1.5 * wild, -THROW.a, THROW.a),
      v: clampI(THROW.v[0] + (THROW.v[1] - THROW.v[0]) * (0.12 + 0.88 * k), THROW.v[0], THROW.v[1]),
      s: clampI(this.spin!.value + err() * 3 * wild, -THROW.s, THROW.s),
    };
  }

  private bowl(k: number): void {
    const l = this.mine;
    if (!l || !this.myTurn(l)) return;
    const t = this.throwNow(k);
    if (this.host.send(`lane:${l.i + 1}`, { k: 'throw', x: t.x, a: t.a, v: t.v, s: t.s })) this.sentAt = this.host.now();
  }

  private myTurn(l: Lane): boolean {
    const now = this.host.now();
    return !l.cur && !l.q.length && !!l.s && !l.s.over && l.s.p[l.s.turn]?.id === this.host.me && now > l.s.until - 100 && (this.sentAt === 0 || now - this.sentAt > 3000);
  }

  private playing(dt: number, now: number): void {
    const l = this.mine!;
    const st = this.stage!;
    st.update(dt);
    const s = l.s;
    if (!s) return;
    const mine = this.myTurn(l);
    const over = s.over && !l.cur && !l.q.length;
    if (over && this.ended !== 'over') {
      this.ended = 'over';
      const best = [...s.p].sort((a, b) => total(b.card) - total(a.card));
      const me = s.p.find((p) => p.id === this.host.me);
      const won = s.p.length > 1 && best[0]!.id === this.host.me;
      st.clear();
      st.say(s.p.length > 1 ? (won ? `You win with ${total(me!.card)}!` : `${best[0]!.name} wins with ${total(best[0]!.card)}. You bowled ${me ? total(me.card) : 0}.`) : `You bowled ${me ? total(me.card) : 0}.`);
      st.button('Bowl again', 'Enter', () => this.host.send(`lane:${l.i + 1}`, { k: 'again' }), 'primary wide');
      st.button('Leave the lane', null, () => this.leave(), 'wide');
      st.live(true);
      if (won) this.host.player.character.gesture?.('cheer');
    } else if (!over) {
      if (this.ended) this.controls();
      st.live(mine);
      const who = s.p[l.turn];
      st.say(mine ? 'Line up, then hold the button and let go.' : who && who.id !== this.host.me ? `${who.name}’s ball` : l.cur && !l.cur.done ? 'There it goes…' : 'Setting the pins…');
    }
    this.sights(l, mine && !over);
    this.camera(l, dt, now);
  }

  /** The line the ball will take, as far as you can judge it from the foul line. */
  private sights(l: Lane, on: boolean): void {
    this.aim.visible = on;
    if (!on) {
      this.aimed = '';
      return;
    }
    const t: Throw = { x: Math.round(this.stand!.value), a: Math.round(this.point!.value), v: 780, s: Math.round(this.spin!.value) };
    const key = `${l.i}|${t.x}|${t.a}|${t.s}`;
    if (key === this.aimed) return;
    this.aimed = key;
    const sim = new BowlSim(t, 0);
    const pos = this.aim.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.aim.geometry.getAttribute('color') as THREE.BufferAttribute;
    let i = 0;
    const end = 12.5;
    while (i < 26) {
      const y = (i / 25) * end;
      while (sim.ball.y < y && sim.step());
      const w = laneToWorld(l.i, sim.ball.x, y);
      const wide = 0.022 + 0.02 * (1 - i / 25);
      pos.setXYZ(i * 2, w.x, 0.006, w.z - wide);
      pos.setXYZ(i * 2 + 1, w.x, 0.006, w.z + wide);
      const a = sim.ball.gutter ? 0 : 0.85 * (1 - (i / 25) ** 1.5) * (i % 2 ? 0.55 : 1);
      for (const k of [0, 1]) col.setXYZW(i * 2 + k, 0.35, 1.3, 1.5, a);
      i++;
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private camera(l: Lane, dt: number, now: number): void {
    const c = l.cur;
    const F = LANES.foul;
    const tall = this.host.camera.aspect < 0.8;
    const x = this.stand ? this.stand.value / 1000 : 0;
    // behind the bowler and to the right, so the lane is clear of them
    _p.set(F + (tall ? 7.4 : 6.3), 1.92, l.z - 0.62 - x * 0.35);
    _a.set(F - 11, tall ? -0.6 : 0.1, l.z + 0.05);
    let quick = 3.2;
    if (c && !this.host.calm) {
      const t = (now - c.e.at - WALK_MS) / 1000;
      const mine = c.e.by === this.host.me;
      if (t > 0 && !c.machine) {
        const b = c.sim.ball;
        const far = mine ? 13.4 : 9;
        const go = Math.max(0, Math.min(far, Math.min(b.y, LANE.length) - 2.6));
        if (go > 0) {
          _p.set(F - go + 1.2, 1.5 - 0.35 * (go / 13.4), l.z - 0.16);
          _a.set(Math.min(F - LANE.length + 1, F - go - 5), 0.2, l.z);
          quick = 5;
        }
      }
    }
    const k = this.cam.set ? 1 - Math.exp(-dt * quick) : 1;
    this.cam.at.lerp(_p, k);
    this.cam.to.lerp(_a, k);
    this.cam.set = true;
    const cam = this.host.camera;
    cam.position.copy(this.cam.at);
    cam.lookAt(this.cam.to);
  }

  private drawSheet(rows: SheetRow[]): void {
    const box = this.sheet;
    if (!box) return;
    const t = el('table', 'play-sheet');
    for (const r of rows) {
      const tr = el('tr', r.on ? 'on' : '');
      tr.append(el('th', '', r.name));
      const sums = totals(r.card);
      const at = frameOf(r.card);
      for (let f = 0; f < 10; f++) {
        const td = el('td', r.on && f === at ? 'now' : '');
        td.append(el('small', '', marks(r.card[f] ?? [], f).join(' ')), sums[f] === null || sums[f] === undefined ? ' ' : String(sums[f]));
        tr.append(td);
      }
      tr.append(el('td', 'sum', String(total(r.card))));
      t.append(tr);
    }
    box.replaceChildren(t);
  }

  private leave(): void {
    const l = this.mine;
    if (l) this.host.send(`lane:${l.i + 1}`, { k: 'leave' });
    this.stop();
  }

  /** Off the lane: up from the bench or the line, the walk yours again. */
  private stop(): void {
    const l = this.mine;
    this.mine = null;
    this.joining = 0;
    this.aim.visible = false;
    this.stage?.close();
    this.stage = null;
    this.sheet = null;
    this.stand = this.point = this.spin = null;
    if (l) {
      this.host.stand({ x: LANES.foul + 5, y: 0, z: l.z, yaw: -Math.PI / 2 });
      l.actors = l.actors.filter((a) => a.id !== this.host.me);
    }
    this.host.free(this);
  }

  quit(): void {
    if (this.mine) this.leave();
    else {
      this.stage?.close();
      this.stage = null;
      this.host.free(this);
    }
  }

  dispose(): void {
    for (const l of this.lanes) for (const a of l.actors) this.letGo(a);
    this.pins.dispose();
    this.balls.dispose();
    this.sweeps.dispose();
  }
}

const PIN_AT: readonly (readonly [number, number])[] = new BowlSim({ x: 0, a: 0, v: 500, s: 0 }).pins.map((p) => [p.x, p.y] as const);

/** Which of the house's a house game began with (its first bowler's place on the list). */
const firstOf = (s: LaneState): number => -1 - s.p[0]!.id;

function turnTo(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
