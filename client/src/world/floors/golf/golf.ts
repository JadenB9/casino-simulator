// 2.2: mini golf as everyone on the floor sees it. The server rolls each putt (shared/src/play/
// golf.ts) and says which way it was hit, how hard and when; from that alone this draws the stroke,
// the roll (the same steps the server took), the walk to the ball and on to the next tee. Your own
// putt starts at once and takes the server's word for it when that comes.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Collider } from '../../collision.ts';
import { BALLS, BALL_R, GolfSim, HOLES, PAR, PUTT, SWING_MS, holeToWorld, strokes, turfAt, type Hole, type Putt, type PuttEvent, type Round } from '../../../../../shared/src/play/golf.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { motionOf } from '../../contract.ts';
import type { Spot } from '../../interact.ts';
import type { Game, Placed, PlayHost, Records } from '../../play/index.ts';
import { near } from '../../play/sounds.ts';
import { Stage, type PowerButton, type Slider } from '../../play/stage.ts';
import { el } from '../../../ui/kit.ts';
import { own, type RecordWall } from '../common.ts';
import { address, reach, stroke, swing } from './motions.ts';
import type { Obstacles } from './obstacles.ts';
import { TURF } from './turf.ts';

/** How far from the ball a player stands (m). */
const STANCE = 0.5;
/** Hands on the grip over the putter's sole, as it is modelled. */
const SHAFT = 0.92;
/** Players drawn with a ball and a putter at once. */
const MOST = 40;
/** What the colours are called, in BALLS' order. */
const NAMES = ['Coral', 'Sunny', 'Cream', 'Teal', 'Blue', 'Pink', 'Lime', 'Orange'] as const;
/** The clubhouse's jars of balls. */
const JARS = { x: -189.6, z: 7 } as const;

interface Rolling {
  e: PuttEvent;
  sim: GolfSim;
  /** Yours, drawn before the server has said anything. */
  mine: boolean;
  struck: boolean;
  /** The knock last heard (its step). */
  heard: number;
  said: boolean;
}

/** Where to stand to a ball. */
interface Stand {
  x: number;
  y: number;
  z: number;
  yaw: number;
  side: 1 | -1;
}

/** Somebody's round, as shown. */
class Play {
  q: PuttEvent[] = [];
  cur: Rolling | null = null;
  /** The hole they're on, the ball on it, the strokes so far, as they look now. */
  h: number;
  x: number;
  y: number;
  n: number;
  card: number[];
  /** Which way they face the ball (the hole's frame, unit). */
  ax = 0;
  ay = 1;
  // the body
  bx = 0;
  by = 0;
  bz = 0;
  yaw = 0;
  speed = 0;
  placed = false;
  stand: Stand | null = null;
  /** The way there, if something stands between (world x, z), and where it was worked out for. */
  via: [number, number][] = [];
  viaTo = '';
  pose: 'none' | 'address' | 'putt' = 'none';
  readonly roll = new THREE.Quaternion();
  readonly ball = new THREE.Vector3();
  shown = false;

  constructor(
    readonly id: number,
    public s: Round,
  ) {
    this.h = s.h;
    this.x = s.x;
    this.y = s.y;
    this.n = s.n;
    this.card = [...s.card];
  }
  get over(): boolean {
    return this.s.over && !this.cur && !this.q.length;
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();

/** A way in a hole's frame as one in the world. */
function way(h: number, dx: number, dy: number): { x: number; z: number } {
  const a = holeToWorld(h, 0, 0);
  const b = holeToWorld(h, dx, dy);
  return { x: b.x - a.x, z: b.z - a.z };
}

/** A putter standing on its sole: its face toward +x, its shaft up +y to the hands at SHAFT. */
function putterGeometry(high: boolean): THREE.BufferGeometry {
  const n = high ? 12 : 7;
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.BoxGeometry(0.02, 0.026, 0.115).translate(0, 0.015, 0), '#dfe5e8'],
    [new THREE.CylinderGeometry(0.046, 0.046, 0.018, high ? 20 : 10, 1, false, Math.PI, Math.PI).translate(-0.008, 0.012, 0), '#e2604e'],
    [new THREE.BoxGeometry(0.05, 0.003, 0.006).translate(-0.026, 0.0225, 0), '#fff6e6'],
    [new THREE.CylinderGeometry(0.0055, 0.0048, SHAFT - 0.13, n).translate(0, 0.02 + (SHAFT - 0.13) / 2, 0), '#cfd6da'],
    [new THREE.CylinderGeometry(0.0145, 0.0105, 0.27, n).translate(0, SHAFT - 0.045, 0), '#123b3d'],
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  for (const [g, color] of parts) {
    const f = g.index ? g.toNonIndexed() : g;
    pos.push(...f.getAttribute('position').array);
    nor.push(...f.getAttribute('normal').array);
    _c.set(color);
    for (let i = 0; i < f.getAttribute('position').count; i++) col.push(_c.r, _c.g, _c.b);
    g.dispose();
    f.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** A ball with a stripe round it, so that one can see it roll. */
function ballGeometry(high: boolean): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(BALL_R, high ? 24 : 14, high ? 16 : 10);
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.fill(Math.abs(p.getY(i)) < BALL_R * 0.22 ? 0.42 : 1, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

/** What a hole came to, in a golfer's words. */
function called(got: number, par: number, holed: boolean): string {
  if (!holed) return 'Picked up';
  if (got === 1) return 'Hole in one!';
  const d = got - par;
  return d <= -2 ? 'Eagle' : d === -1 ? 'Birdie' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : `${got} strokes`;
}

export class Golf implements Game {
  private readonly plays = new Map<string, Play>();
  private readonly balls: THREE.InstancedMesh;
  private readonly blobs: THREE.InstancedMesh;
  private readonly putters: THREE.InstancedMesh;
  private readonly aim: THREE.Mesh;
  /** Your round, while you're playing it. */
  private mine: Play | null = null;
  private stage: Stage | null = null;
  private turn: Slider | null = null;
  private power: PowerButton | null = null;
  private sheet: HTMLElement | null = null;
  private note: HTMLElement | null = null;
  private joining = 0;
  private sent = 0;
  private ended = false;
  /** Whether you could putt a frame ago. */
  private could = false;
  private drawn = '';
  /** What the aim slider counts from: a putt's first direction (the hole's frame), and for which lie. */
  private readonly base = { x: 0, y: 1, key: '' };
  private readonly cam = { at: new THREE.Vector3(), to: new THREE.Vector3(), set: false, from: new THREE.Vector3(), dir: new THREE.Vector3(), run: 0, lost: 0, key: '' };
  private clock = 0;
  private colour = -1;

  constructor(
    private readonly host: PlayHost,
    parent: THREE.Group,
    private readonly col: Collider,
    private readonly ground: (x: number, z: number) => number,
    private readonly quality: Quality,
    private readonly course: Obstacles,
    private readonly wall: RecordWall,
  ) {
    const high = quality === 'high';
    const lit = (o: THREE.MeshStandardMaterialParameters, name: string) => {
      const { roughness: _r, metalness: _mm, ...rest } = o;
      return own(high ? new THREE.MeshStandardMaterial(o) : new THREE.MeshLambertMaterial(rest), name);
    };
    this.balls = new THREE.InstancedMesh(ballGeometry(high), lit({ vertexColors: true, roughness: 0.28, emissive: '#2c2622' }, 'golf-balls'), MOST);
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(BALL_R * 1.5, 16).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ color: '#03160f', transparent: true, opacity: 0.42, depthWrite: false }), 'golf-blobs'), MOST);
    this.putters = new THREE.InstancedMesh(putterGeometry(high), lit({ vertexColors: true, roughness: 0.3, metalness: 0.2 }, 'golf-putters'), MOST);
    this.balls.setColorAt(0, _c.set('#fff'));
    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 3), 3));
    line.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 4), 4));
    const index: number[] = [];
    for (let i = 0; i < RIBBON - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    line.setIndex(index);
    this.aim = new THREE.Mesh(line, own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'golf-aim'));
    this.aim.visible = false;
    this.aim.renderOrder = 3;
    this.blobs.renderOrder = 1;
    for (const [m, name] of [[this.balls, 'balls'], [this.blobs, 'blobs'], [this.putters, 'putters'], [this.aim, 'aim']] as const) {
      m.name = `golf:${name}`;
      m.frustumCulled = false;
      if (m instanceof THREE.InstancedMesh) m.count = 0;
      parent.add(m);
    }
  }

  // --- what the server says --------------------------------------------------------------------------------

  fits(at: string): boolean {
    return at.startsWith('golf:');
  }

  set(at: string, s: unknown | null): void {
    const r = s as Round | null;
    this.drop(at);
    if (!r?.id) return;
    // (a round of your own from before, which you aren't playing: it's over)
    if (r.id === this.host.me && !this.mine) {
      this.host.send(at, { k: 'leave' });
      return;
    }
    this.add(at, r);
  }

  private add(at: string, r: Round): Play {
    const p = new Play(r.id, r);
    this.face(p);
    this.plays.set(at, p);
    return p;
  }

  private drop(at: string): void {
    const p = this.plays.get(at);
    if (!p) return;
    this.plays.delete(at);
    this.host.body(p.id)?.hold(null);
    if (this.mine === p) this.stop();
  }

  on(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    const r = s as Round | null;
    if (!r?.id) {
      this.drop(at);
      return;
    }
    const putts = ev.filter((e) => e.k === 'putt') as unknown as PuttEvent[];
    let p = this.plays.get(at);
    if (!p || (!putts.length && r.done === 0 && r.n === 0)) {
      // teed off, or again
      const again = this.mine && this.mine === p;
      if (p) this.plays.delete(at);
      const was = p;
      p = this.add(at, r);
      if (was) Object.assign(p, { bx: was.bx, by: was.by, bz: was.bz, yaw: was.yaw, placed: was.placed });
      if (again) {
        this.mine = p;
        this.ended = false;
        this.controls();
      }
    }
    p.s = r;
    for (const e of putts) {
      const c = p.cur;
      if (c?.mine && c.e.h === e.h && c.e.n === e.n) {
        c.mine = false;
        // (the server moved the moment it was hit: what stands in the way may stand elsewhere)
        if (c.e.p.t !== e.p.t || c.e.p.v !== e.p.v) c.sim = new GolfSim(HOLES[e.h]!, e.x, e.y, e.p);
        c.e = e;
      } else p.q.push(e);
    }
    if (id === this.host.me && r.id === id) {
      this.sent = 0;
      if (!this.mine && this.joining) this.start(p);
    }
  }

  records(r: Records): void {
    this.wall.hear(r);
  }

  // --- every frame -------------------------------------------------------------------------------------------

  update(dt: number, now: number): void {
    this.clock += dt;
    this.course.update(dt, now);
    this.wall.update(dt, this.host);
    if (this.joining && now > this.joining) this.joining = 0;
    for (const p of this.plays.values()) {
      this.advance(p, now);
      this.body(p, dt, now);
      this.placeBall(p, dt, now);
    }
    this.draw();
    if (this.mine) this.playing(this.mine, dt, now);
  }

  private advance(p: Play, now: number): void {
    if (!p.cur && p.q.length && now >= p.q[0]!.at - 20) {
      const e = p.q.shift()!;
      this.hit(p, e, false);
    }
    const c = p.cur;
    if (!c) return;
    const t = (now - c.e.p.t) / 1000;
    if (t < 0) return;
    if (!c.struck) {
      c.struck = true;
      if (t < 0.5) this.host.sounds.putt(this.loud(p) * (0.35 + 0.65 * Math.min(1, c.e.p.v / 400)));
    }
    // (a hidden tab catches up a few seconds a frame)
    for (let n = 0; n < 4000 && !c.sim.end && c.sim.secs < t; n++) {
      c.sim.step();
      const k = c.sim.knock;
      if (!k || k.n === c.heard) continue;
      // (rubbing along a curb is one sound, not hundreds)
      const fresh = k.n - c.heard > 24 && t - c.sim.secs < 0.3;
      c.heard = k.n;
      if (!fresh) continue;
      const loud = this.loud(p);
      if (k.kind === 'pipe') this.host.sounds.pocket(loud * 0.7);
      else if (k.kind === 'loop') this.host.sounds.roll(loud * 0.25, 0.7);
      else if (k.kind === 'lip') this.host.sounds.tick(loud);
      else this.host.sounds.board(loud * Math.min(1, 0.15 + k.v / 2.2));
    }
    if (!c.sim.end) return;
    const since = t - c.sim.secs;
    if (!c.said) {
      c.said = true;
      if (since < 1) this.settle(p, c);
    }
    const e = c.e;
    const wait = c.sim.end === 'cup' || e.got ? 1.9 : c.sim.end === 'water' ? 1.2 : 0.3;
    if (since < wait && !(p.q.length && now >= p.q[0]!.at)) return;
    // (your own, and the server hasn't said what came of it: a moment more, then as it was)
    if (c.mine) {
      if (since < wait + 3) return;
      p.cur = null;
      this.sent = 0;
      return;
    }
    p.cur = null;
    p.n = e.n + (e.end === 'water' ? 1 : 0);
    if (e.end === 'rest') {
      p.x = c.sim.x;
      p.y = c.sim.y;
    }
    if (e.got) {
      p.card[e.h] = e.got;
      p.n = p.x = p.y = 0;
      const last = p.s.over && !p.q.length;
      if (!last) p.h = (e.h + 1) % HOLES.length;
      if (p.s.over) {
        this.wall.soon(1.5);
        this.course.erupt();
      }
    }
    this.face(p);
  }

  private hit(p: Play, e: PuttEvent, mine: boolean): void {
    p.cur = { e, sim: new GolfSim(HOLES[e.h]!, e.x, e.y, e.p), mine, struck: false, heard: -99, said: false };
    p.h = e.h;
    p.x = e.x;
    p.y = e.y;
    const d = Math.hypot(e.p.dx, e.p.dy);
    p.ax = e.p.dx / d;
    p.ay = e.p.dy / d;
    p.stand = null;
    if (p === this.mine) this.cam.key = '';
  }

  /** The ball has come to rest, or is gone: the sounds and the words for it. */
  private settle(p: Play, c: Rolling): void {
    const loud = this.loud(p);
    const end = c.sim.end;
    const par = HOLES[c.e.h]!.par;
    // (worked out here too: your own may be down before the server has said so)
    const n = c.e.n + (end === 'water' ? 1 : 0);
    const holed = end === 'cup';
    if (end === 'water') this.host.sounds.splash(loud);
    if (holed) {
      this.host.sounds.cup(loud);
      if (n <= par) this.host.sounds.chime(loud * (n < par ? 1 : 0.6));
      if (c.e.h === 8) this.course.erupt();
      this.host.body(p.id)?.gesture(n < par ? 'cheer' : n === par ? 'thumbs' : 'clap');
    }
    if (p !== this.mine || !this.stage) return;
    const up = !holed && n >= 7;
    if (holed || up) this.stage.shout(called(n, par, holed), holed && n < par ? 'win' : 'plain', 2);
    else if (end === 'water') this.stage.shout('In the water', 'plain', 1.3);
  }

  private loud(p: Play): number {
    const c = this.host.camera.position;
    return near(Math.hypot(c.x - p.ball.x, c.z - p.ball.z), this.mine && this.mine !== p ? 3 : 6);
  }

  /** Which way to look at a ball where it lies: at the cup if the way is clear, else on down the hole. */
  private face(p: Play): void {
    const h = HOLES[p.h]!;
    const [dx, dy] = [h.cup[0] - p.x, h.cup[1] - p.y];
    const d = Math.hypot(dx, dy) || 1;
    const start = p.x === 0 && p.y === 0;
    const clear = !start && this.free(h, p.x, p.y, dx / d, dy / d) > d - 0.05;
    [p.ax, p.ay] = clear || (p.y > h.cup[1] - 1.2 && !start) ? [dx / d, dy / d] : [0, 1];
    p.stand = null;
  }

  /** How far a ball would go straight before it met something (m). */
  private free(h: Hole, x: number, y: number, dx: number, dy: number): number {
    let best = 20;
    const wall = (a: readonly [number, number], b: readonly [number, number]) => {
      const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
      const det = dx * ey - dy * ex;
      if (Math.abs(det) < 1e-9) return;
      const [ox, oy] = [a[0] - x, a[1] - y];
      const t = (ox * ey - oy * ex) / det;
      const k = (ox * dy - oy * dx) / det;
      if (t > 0 && k >= 0 && k <= 1) best = Math.min(best, t);
    };
    for (const ring of [h.edge, ...(h.blocks ?? [])]) ring.forEach((a, i) => wall(a, ring[(i + 1) % ring.length]!));
    for (const [a, b] of h.rails ?? []) wall(a, b);
    return best;
  }

  // --- bodies --------------------------------------------------------------------------------------------------

  /** Where to stand to a ball hit that way: to its left, or its right where there's no room. */
  private stance(h: number, x: number, y: number, ax: number, ay: number, had: 1 | -1 | 0): Stand {
    const b = holeToWorld(h, x, y);
    const a = way(h, ax, ay);
    const level = TURF + turfAt(HOLES[h]!, x, y);
    let best: Stand | null = null;
    let least = Infinity;
    for (const side of [1, -1] as const) {
      const [lx, lz] = [a.z * side, -a.x * side];
      const s = { x: b.x + lx * STANCE, z: b.z + lz * STANCE };
      const to = { ...s };
      this.col.resolve(to, 0.2);
      const up = this.ground(s.x, s.z);
      const cost = Math.hypot(to.x - s.x, to.z - s.z) * 5 + Math.max(0, Math.abs(up - level) - 0.06) * 4 + (side < 0 ? 0.3 : 0) - (side === had ? 0.35 : 0);
      if (cost < least) {
        least = cost;
        best = { x: s.x, y: up, z: s.z, yaw: Math.atan2(-lx, -lz), side };
      }
    }
    return best!;
  }

  /** Whether somebody can walk straight from one place to another. */
  private open(x0: number, z0: number, x1: number, z1: number): boolean {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(d / 0.3);
    for (let i = 1; i < n; i++) {
      const at = { x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n };
      const to = { ...at };
      this.col.resolve(to, 0.12);
      if (Math.hypot(to.x - at.x, to.z - at.z) > 0.05) return false;
    }
    return true;
  }

  /** The way from where they are to a stance: straight, or round by the path on the hole's left. */
  private route(p: Play, s: Stand): void {
    const key = `${s.x.toFixed(1)},${s.z.toFixed(1)}`;
    if (key === p.viaTo) return;
    p.viaTo = key;
    p.via = [];
    if (Math.hypot(s.x - p.bx, s.z - p.bz) < 1 || this.open(p.bx, p.bz, s.x, s.z)) return;
    const lane = (wx: number, wz: number) => {
      const o = HOLES[p.h]!;
      const a = way(p.h, 0, 1);
      const y = (wx - o.x) * a.x + (wz - o.z) * a.z;
      const left = Math.min(...o.edge.filter((e) => Math.abs(e[1] - y) < 3).map((e) => e[0]), -0.9) - 0.5;
      const w = holeToWorld(p.h, left, y);
      return [w.x, w.z] as [number, number];
    };
    const ways = [[lane(s.x, s.z)], [lane(p.bx, p.bz), lane(s.x, s.z)]];
    for (const w of ways) {
      const line: [number, number][] = [[p.bx, p.bz], ...w, [s.x, s.z]];
      p.via = w;
      // (the first and last steps are on and off the green: only the walk between has to be clear)
      if (line.slice(1).every((b, i) => i === 0 || i === line.length - 2 || this.open(...line[i]!, ...b))) return;
    }
  }

  private body(p: Play, dt: number, now: number): void {
    const body = this.host.body(p.id);
    const me = p === this.mine;
    if (!p.placed) {
      // where they are now, walking over
      const r = body?.root;
      const t = holeToWorld(p.h, p.x, p.y);
      p.bx = r ? r.position.x : t.x;
      p.by = r ? r.position.y : 0;
      p.bz = r ? r.position.z : t.z;
      p.yaw = r ? r.rotation.y : 0;
      p.placed = true;
    }
    const c = p.cur;
    const beat = c ? (now - c.e.at) / SWING_MS : 0;
    // (the aim of your own changes under you)
    if (me && !c && !p.over) p.stand = null;
    p.stand ??= this.stance(p.h, p.x, p.y, p.ax, p.ay, me ? this.side : 0);
    if (me) this.side = p.stand.side;
    const wait = me ? 0 : this.behindWhom(p);
    const s = wait ? this.aside(p, p.stand, wait) : p.stand;
    p.pose = 'none';
    let pose = null;
    if (c && beat < 3.4 && !wait) {
      p.bx += (s.x - p.bx) * Math.min(1, dt * 14);
      p.bz += (s.z - p.bz) * Math.min(1, dt * 14);
      p.yaw = turnTo(p.yaw, s.yaw, 1 - Math.exp(-dt * 16));
      p.speed = 0;
      pose = stroke(beat, c.e.p.v, s.side);
      p.pose = 'putt';
    } else if (c || p.over) {
      // watching it go
      p.speed = 0;
    } else {
      this.route(p, s);
      const [gx, gz] = p.via[0] ?? [s.x, s.z];
      const [dx, dz] = [gx - p.bx, gz - p.bz];
      const d = Math.hypot(dx, dz);
      if (p.via.length && d < 0.45) p.via.shift();
      if (p.via.length || d > 0.4) {
        p.speed = Math.min(3.1, 1.1 + d * 1.6 + p.via.length);
        const k = Math.min(1, (p.speed * dt) / Math.max(d, 0.001));
        p.bx += dx * k;
        p.bz += dz * k;
        p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      } else {
        p.speed = d > 0.05 ? Math.min(0.6, d * 4) : 0;
        p.bx += dx * Math.min(1, dt * 8);
        p.bz += dz * Math.min(1, dt * 8);
        p.yaw = turnTo(p.yaw, s.yaw, 1 - Math.exp(-dt * 10));
        if (!wait) {
          pose = address(this.clock + p.id, s.side);
          p.pose = 'address';
        }
      }
    }
    // (up a step takes a moment)
    const up = this.ground(p.bx, p.bz);
    p.by += (up - p.by) * (1 - Math.exp(-dt * 12));
    if (!body) return;
    if (me) {
      this.host.stand({ x: p.bx, y: p.by, z: p.bz, yaw: p.yaw });
      body.setMotion(motionOf(p.speed));
    }
    body.hold(pose, p.pose === 'putt' ? 0.08 : 0.25);
  }

  /** How many stand where this one would, and came first as you see it (you, then by number). */
  private behindWhom(p: Play): number {
    const s = p.stand!;
    let n = 0;
    for (const q of this.plays.values()) {
      if (q === p || !q.stand || q.h !== p.h || q.over) continue;
      if ((q === this.mine || q.id < p.id) && Math.hypot(q.stand.x - s.x, q.stand.z - s.z) < 0.55) n++;
    }
    return n;
  }

  /** A step back from a ball somebody else stands over, one further along for each who waits. */
  private aside(p: Play, s: Stand, n: number): Stand {
    const a = way(p.h, p.ax, p.ay);
    const at = { x: s.x + a.z * s.side * 0.85 - a.x * 0.7 * (n - 1), z: s.z - a.x * s.side * 0.85 - a.z * 0.7 * (n - 1) };
    this.col.resolve(at, 0.25);
    return { ...s, ...at };
  }

  /** The side of the ball you stand on now. */
  private side: 1 | -1 | 0 = 0;

  placed(id: number): Placed | null {
    for (const p of this.plays.values()) if (p.id === id && p.placed) return { x: p.bx, y: p.by, z: p.bz, yaw: p.yaw, speed: p.speed };
    return null;
  }

  // --- the balls, the putters ------------------------------------------------------------------------------------

  /** Where a ball is now, in the world; whether it can be seen. */
  private placeBall(p: Play, dt: number, now: number): void {
    const c = p.cur;
    const h = HOLES[p.h]!;
    let [x, y] = [p.x, p.y];
    let u = turfAt(h, x, y) + BALL_R;
    p.shown = !p.over;
    if (c) {
      const sim = c.sim;
      const r = sim.ride;
      const t = (now - c.e.p.t) / 1000;
      [x, y] = [sim.x, sim.y];
      u = turfAt(h, x, y) + BALL_R;
      if (r?.kind === 'pipe') {
        // down the one hole, out of the other
        u -= Math.min(0.2, r.t * 1.4);
        p.shown = r.t < 0.16;
      } else if (r?.kind === 'loop') {
        const l = h.loop!;
        const k = Math.min(1, r.t / r.secs);
        const a = r.back ? Math.sin(k * Math.PI) * r.top * 2.2 : k * Math.PI * 2;
        const mid = (l.y + l.y2) / 2;
        const go = r.back ? 0 : k;
        x = sim.x + ((r.back ? sim.x : l.x2) - sim.x) * go;
        y = mid + Math.sin(a) * (l.r - BALL_R) + (l.y - mid) * (1 - go) + (l.y2 - mid) * go;
        u = l.r - Math.cos(a) * (l.r - BALL_R) + 0.004;
      }
      if (sim.end) {
        const since = t - sim.secs;
        if (sim.end === 'cup') {
          const k = Math.min(1, since / 0.1);
          x += (h.cup[0] - x) * k;
          y += (h.cup[1] - y) * k;
          u -= Math.min(0.085, 4.9 * Math.max(0, since - 0.03) ** 2 * 4);
          p.shown = since < 1.6;
        } else if (sim.end === 'water') {
          u -= since * 0.5;
          p.shown = since < 0.25;
        }
      }
    }
    const w = holeToWorld(p.h, x, y);
    _p.set(w.x, TURF + u, w.z);
    // rolled by as much as it has moved
    _a.subVectors(_p, p.ball).setY(0);
    const d = _a.length();
    if (d > 1e-5 && d < 0.6) p.roll.premultiply(_q.setFromAxisAngle(_b.set(_a.z / d, 0, -_a.x / d), d / BALL_R));
    p.ball.copy(_p);
    void dt;
  }

  private draw(): void {
    let b = 0;
    let n = 0;
    let s = 0;
    const eye = this.host.camera.position;
    for (const p of this.plays.values()) {
      if (b >= MOST) break;
      if (p.shown) {
        this.balls.setMatrixAt(b, _m.compose(p.ball, p.roll, _one));
        this.balls.setColorAt(b++, _c.set(BALLS[p.s.c] ?? BALLS[2]));
        const r = p.cur?.sim.ride;
        const in2 = p.cur?.sim.end === 'cup' || p.cur?.sim.end === 'water';
        if (!r && !in2) this.blobs.setMatrixAt(s++, _m.makeTranslation(p.ball.x, p.ball.y - BALL_R + 0.003, p.ball.z));
      }
      const body = this.host.body(p.id);
      if (!body || !body.root.visible || Math.hypot(eye.x - p.bx, eye.z - p.bz) > (this.quality === 'high' ? 40 : 22)) continue;
      const hand = body.part('hand', _p);
      if (!hand || !p.stand) continue;
      const a = way(p.h, p.ax, p.ay);
      _x.set(a.x, 0, a.z);
      if (p.pose !== 'none') {
        // its sole behind the ball, swung along the line
        const c = p.cur;
        const beat = c ? (this.host.now() - c.e.at) / SWING_MS : 0;
        const off = c ? swing(beat) * reach(c.e.p.v) : 0;
        const o = holeToWorld(p.h, p.x, p.y);
        const back = off - BALL_R - 0.014;
        _a.set(o.x + a.x * back, 0, o.z + a.z * back);
        const lift = (off / 0.46) ** 2 * 0.11;
        _a.y = TURF + turfAt(HOLES[p.h]!, p.x, p.y) + 0.004 + lift;
        body.root.localToWorld(hand);
      } else {
        // carried low in the right hand, the head ahead of them
        _a.set(hand.x - 0.03, Math.max(0.05, hand.y - 0.76), hand.z + 0.42);
        body.root.localToWorld(hand);
        body.root.localToWorld(_a);
        _x.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      }
      _y.subVectors(hand, _a);
      const long = _y.length();
      _y.divideScalar(long);
      _x.addScaledVector(_y, -_x.dot(_y)).normalize();
      _z.crossVectors(_x, _y);
      _m.makeBasis(_x, _y.multiplyScalar(Math.min(1.12, Math.max(0.85, long / SHAFT))), _z).setPosition(_a);
      this.putters.setMatrixAt(n++, _m);
    }
    this.balls.count = b;
    this.blobs.count = s;
    this.putters.count = n;
    for (const m of [this.balls, this.blobs, this.putters]) m.instanceMatrix.needsUpdate = true;
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
  }

  // --- you --------------------------------------------------------------------------------------------------------

  private get ballColour(): number {
    if (this.colour < 0) this.colour = Math.abs(this.host.me) % BALLS.length;
    return this.colour;
  }

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    HOLES.forEach((h, i) => {
      const at = holeToWorld(i, 0, -0.2);
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d > 1.7) return;
      out.push({ key: `golf:tee:${i}`, x: at.x, z: at.z, d: d * 0.6, any: true, label: i === 0 ? 'Play nine holes of mini golf' : `Tee off · Hole ${i + 1}, ${h.name}`, use: () => this.tee(i) });
    });
    const d = Math.hypot(p.x - JARS.x, p.z - JARS.z);
    if (d < 1.2)
      out.push({
        key: `golf:ball:${this.ballColour}`,
        x: JARS.x,
        z: JARS.z,
        d: d * 0.7,
        any: true,
        label: `Pick another ball · ${NAMES[this.ballColour]} now`,
        use: () => {
          this.colour = (this.ballColour + 1) % BALLS.length;
          this.host.sounds.click(0.5);
        },
      });
    return out;
  }

  private get station(): string {
    return `golf:${this.host.me}`;
  }

  private tee(h: number): void {
    if (this.host.send(this.station, { k: 'tee', h, c: this.ballColour })) this.joining = this.host.now() + 4000;
  }

  private start(p: Play): void {
    this.joining = 0;
    this.mine = p;
    this.ended = false;
    this.side = 0;
    this.host.take(this);
    this.cam.set = false;
    this.cam.key = '';
    const st = new Stage(this.host.ui, 'Mini golf', () => this.leave());
    this.stage = st;
    this.sheet = el('div', 'play-sheet-box');
    this.note = el('div', 'play-note');
    st.top.classList.add('links');
    st.top.append(this.sheet, this.note);
    this.drawn = '';
    this.controls();
  }

  private controls(): void {
    const st = this.stage!;
    st.row.replaceChildren();
    this.base.key = '';
    this.turn = st.slider('Aim', ['ArrowLeft', 'ArrowRight'], { min: -180, max: 180, value: 0, step: 38 }, () => {});
    this.power = st.power('Hold to putt', (k) => this.putt(k), 1.5);
    // (not before they stand to the ball)
    st.live(false);
    this.could = false;
    st.onDrag = (dx) => this.turn?.set(this.turn.value + dx * 0.11);
  }

  /** How hard a full-held meter of `k` is (cm/s). */
  private speed(k: number): number {
    return Math.round(PUTT.min + (PUTT.max - PUTT.min) * k ** 1.3);
  }

  private ready(p: Play, now: number): boolean {
    return !p.cur && !p.q.length && !p.s.over && p.pose === 'address' && now > p.s.until - 50 && (this.sent === 0 || now - this.sent > 3000);
  }

  private putt(k: number): void {
    const p = this.mine;
    const now = this.host.now();
    if (!p || !this.ready(p, now)) return;
    const t = Math.round(now) + SWING_MS;
    const putt: Putt = { dx: Math.round(p.ax * 1000), dy: Math.round(p.ay * 1000), v: this.speed(k), t };
    if (!this.host.send(this.station, { k: 'putt', x: putt.dx, y: putt.dy, v: putt.v, t })) return;
    this.sent = now;
    this.hit(p, { k: 'putt', at: t - SWING_MS, h: p.h, x: p.x, y: p.y, p: putt, n: p.n + 1, end: 'rest', got: 0, secs: 0 }, true);
  }

  private playing(p: Play, dt: number, now: number): void {
    const st = this.stage!;
    st.update(dt);
    if (p.over) this.finish(p);
    const on = this.ready(p, now);
    if (!p.over) {
      // a new lie: the slider counts from the way the ball asks for
      const key = `${p.h}|${p.x}|${p.y}|${p.card.join()}`;
      if (!p.cur && key !== this.base.key) {
        Object.assign(this.base, { key, x: p.ax, y: p.ay });
        this.turn?.set(0);
      }
      if (!p.cur) {
        // (to the right is clockwise, seen from above)
        const a = ((this.turn?.value ?? 0) * Math.PI) / 180;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        p.ax = this.base.x * c + this.base.y * s;
        p.ay = this.base.y * c - this.base.x * s;
      }
      st.live(on);
      // (Space held a moment too soon, while the feet were still moving: it counts from now)
      if (on && !this.could && st.keys.has('Space')) this.power?.press();
      this.could = on;
      const h = HOLES[p.h]!;
      st.title(`Hole ${p.h + 1} · ${h.name}`);
      st.say(p.cur ? (p.cur.sim.end ? '' : 'There it goes…') : on ? `Stroke ${p.n + 1} · Par ${h.par}` : 'On the way to the ball…');
      const tip = !p.cur && p.n === 0 ? h.tip : '';
      if (this.note && this.note.textContent !== tip) this.note.textContent = tip;
    }
    this.sights(p, on);
    this.camera(p, dt);
    this.score(p);
  }

  private finish(p: Play): void {
    if (this.ended) return;
    this.ended = true;
    const st = this.stage!;
    const n = strokes(p.card);
    const d = n - PAR;
    st.row.replaceChildren();
    this.turn = null;
    this.power = null;
    st.onDrag = null;
    st.title('Round finished');
    st.say(`${n} strokes, ${d === 0 ? 'level with par' : `${Math.abs(d)} ${d < 0 ? 'under' : 'over'} par`}`);
    if (this.note) this.note.textContent = '';
    st.shout(d <= 0 ? `${n} strokes!` : `${n} strokes`, d <= 0 ? 'win' : 'plain', 2.6);
    st.button('Play again', 'Enter', () => this.tee(0), 'primary wide');
    st.button('Leave the course', null, () => this.leave(), 'wide');
    st.live(true);
    this.host.body(p.id)?.gesture('cheer');
  }

  /** The way the ball would set off, drawn on the turf; while the meter fills, as far as it would roll. */
  private sights(p: Play, on: boolean): void {
    this.aim.visible = on;
    if (!on) return;
    const k = this.power?.charging ? this.power.k : -1;
    const h = HOLES[p.h]!;
    const sim = new GolfSim(h, p.x, p.y, { dx: Math.round(p.ax * 1000), dy: Math.round(p.ay * 1000), v: k < 0 ? 320 : this.speed(k), t: Math.round(this.host.now()) });
    const pos = this.aim.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.aim.geometry.getAttribute('color') as THREE.BufferAttribute;
    const end = k < 0 ? 2.2 : 4.4;
    const step = end / (RIBBON - 1);
    let gone = 0;
    let [lx, ly] = [p.x, p.y];
    let dead = false;
    const a = way(p.h, p.ax, p.ay);
    for (let i = 0; i < RIBBON; i++) {
      while (!dead && gone < i * step) {
        dead = !sim.step() || sim.knock !== null;
        gone += Math.hypot(sim.x - lx, sim.y - ly);
        [lx, ly] = [sim.x, sim.y];
      }
      const w = holeToWorld(p.h, lx, ly);
      const u = TURF + turfAt(h, lx, ly) + 0.006;
      const wide = 0.013 + 0.01 * (i / RIBBON);
      pos.setXYZ(i * 2, w.x - a.z * wide, u, w.z + a.x * wide);
      pos.setXYZ(i * 2 + 1, w.x + a.z * wide, u, w.z - a.x * wide);
      const s = i * step;
      const on2 = s < 0.07 || dead ? 0 : 0.9 * (1 - (i / (RIBBON - 1)) ** 2) * (Math.floor(s / 0.11) % 2 ? 0.25 : 1);
      for (const j of [0, 1]) k < 0 ? col.setXYZW(i * 2 + j, 1.5, 1.35, 1.05, on2) : col.setXYZW(i * 2 + j, 1.7, 1.25 - k * 0.85, 0.5 - k * 0.3, Math.min(1, on2 * 1.3));
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  private camera(p: Play, dt: number): void {
    const c = p.cur;
    const cam = this.cam;
    const tall = this.host.camera.aspect < 0.8;
    const b = p.ball;
    let quick = 4;
    const struck = c?.struck ?? false;
    if (!struck) {
      const w = way(p.h, p.ax, p.ay);
      const s = p.stand?.side ?? 1;
      this.behind(b, w.x, w.z, tall, s, _p);
      // (on a phone held sideways the card takes the foot of the view: looking further down lifts the ball over it)
      const ahead = innerHeight < 480 ? 0.3 : tall ? 1 : 1.5;
      _a.set(b.x + w.x * ahead, b.y + 0.12, b.z + w.z * ahead);
      if (p.over) quick = 1.5;
    } else {
      const key = `${c!.e.h}|${c!.e.n}|${c!.e.p.t}`;
      if (key !== cam.key) {
        cam.key = key;
        cam.from.copy(cam.at);
        const w = way(p.h, p.ax, p.ay);
        cam.dir.set(w.x, 0, w.z);
        cam.run = this.col.raycast(cam.at, cam.dir, 14) - 0.7;
        cam.lost = 0;
      }
      // after it, no further than there is room, looking at it
      const gone = (b.x - cam.from.x) * cam.dir.x + (b.z - cam.from.z) * cam.dir.z;
      const go = this.host.calm ? 0 : Math.max(0, Math.min(cam.run, gone - (tall ? 3.3 : 2.9)));
      _p.copy(cam.from).addScaledVector(cam.dir, go);
      _a.copy(b);
      quick = 5;
      // gone behind something: look from behind it again, on the side it came out
      const sim = c!.sim;
      if (!sim.ride && p.shown) {
        _b.subVectors(b, cam.at);
        const d = _b.length();
        cam.lost = this.col.raycast(cam.at, _b.divideScalar(d), d) < d - 0.25 ? cam.lost + dt : 0;
        if (cam.lost > 0.3) {
          const v = Math.hypot(sim.vx, sim.vy);
          let w = v > 0.2 ? way(p.h, sim.vx / v, sim.vy / v) : { x: cam.dir.x, z: cam.dir.z };
          // (rolling back toward you: still looked at from your side)
          if (w.x * cam.dir.x + w.z * cam.dir.z < -0.3) w = { x: cam.dir.x, z: cam.dir.z };
          this.behind(b, w.x, w.z, tall, 1, _p);
          cam.at.copy(_p);
          cam.to.copy(b);
          cam.from.copy(_p);
          cam.dir.set(w.x, 0, w.z);
          cam.run = this.col.raycast(_p, cam.dir, 14) - 0.7;
          cam.lost = -0.6;
        }
      }
    }
    // (far off, or with something between: a cut, not a flight)
    _b.subVectors(_p, cam.at);
    const d = _b.length();
    if (!cam.set || d > 7 || (d > 1.4 && (this.host.calm || this.col.raycast(cam.at, _b.divideScalar(d), d) < d))) {
      cam.at.copy(_p);
      cam.to.copy(_a);
      cam.set = true;
    }
    const k = 1 - Math.exp(-dt * quick);
    cam.at.lerp(_p, k);
    cam.to.lerp(_a, 1 - Math.exp(-dt * quick * 1.5));
    this.host.camera.position.copy(cam.at);
    this.host.camera.lookAt(cam.to);
  }

  /** Behind a ball about to go that way, a little to the side away from who stands over it, clear of what's there. */
  private behind(b: THREE.Vector3, ax: number, az: number, tall: boolean, side: number, out: THREE.Vector3): void {
    const [back, up] = tall ? [2.6, 1.6] : [2.2, 1.32];
    _b.set(b.x, b.y + 0.4, b.z);
    let most = -1;
    // (something in the way: from higher up, and only if that's no use either from nearer)
    for (const [far, high] of HIGHER) {
      _x.set(b.x - ax * back * far - az * 0.16 * side, b.y + up * high, b.z - az * back * far + ax * 0.16 * side);
      _z.subVectors(_x, _b);
      const d = _z.length();
      const free = this.col.raycast(_b, _z.divideScalar(d), d + 0.2);
      if (free >= d + 0.2) {
        out.copy(_x);
        return;
      }
      if (free <= most) continue;
      most = free;
      out.copy(_b).addScaledVector(_z, Math.max(0.35, free - 0.2));
    }
  }

  /** The card: the pars, you, whoever else is out. */
  private score(p: Play): void {
    const box = this.sheet;
    if (!box) return;
    const rows = [p, ...[...this.plays.values()].filter((q) => q !== p).slice(0, this.host.camera.aspect < 0.8 ? 1 : 3)];
    const key = rows.map((q) => `${q.id}|${q.h}|${q.n}|${q.card.join()}|${q.cur?.said ? 1 : 0}`).join('/');
    if (key === this.drawn) return;
    this.drawn = key;
    const t = el('table', 'play-sheet');
    const head = el('tr', '');
    head.append(el('th', '', 'Par'));
    HOLES.forEach((h, i) => {
      const td = el('td', '');
      td.append(el('small', '', String(i + 1)), String(h.par));
      head.append(td);
    });
    head.append(el('td', 'sum', String(PAR)));
    t.append(head);
    for (const q of rows) {
      const tr = el('tr', q === p ? 'on' : '');
      tr.append(el('th', '', q === p ? 'You' : q.s.name));
      HOLES.forEach((_, i) => {
        const now = i === q.h && !q.over;
        tr.append(el('td', now ? 'now' : '', q.card[i] ? String(q.card[i]) : now && q.n ? `${q.n}` : '\u00a0'));
      });
      tr.append(el('td', 'sum', String(strokes(q.card) + (q.over ? 0 : q.n))));
      t.append(tr);
    }
    box.replaceChildren(t);
  }

  private leave(): void {
    if (this.mine) this.host.send(this.station, { k: 'leave' });
    const p = this.mine;
    this.stop();
    for (const [at, q] of this.plays) if (q === p) this.plays.delete(at);
  }

  /** Off the course: the walk is yours again, from where you stand. */
  private stop(): void {
    const p = this.mine;
    this.mine = null;
    this.joining = 0;
    this.sent = 0;
    this.aim.visible = false;
    this.stage?.close();
    this.stage = null;
    this.sheet = null;
    this.note = null;
    this.turn = null;
    this.power = null;
    if (p) {
      const at = { x: p.bx, z: p.bz };
      this.col.resolve(at, 0.3);
      this.host.stand({ x: at.x, y: this.ground(at.x, at.z), z: at.z, yaw: p.yaw });
      this.host.body(p.id)?.hold(null);
    }
    this.host.free(this);
  }

  quit(): void {
    this.leave();
  }

  left(): void {
    for (const p of this.plays.values()) this.host.body(p.id)?.hold(null);
    this.plays.clear();
  }

  dispose(): void {
    this.left();
    this.balls.dispose();
    this.blobs.dispose();
    this.putters.dispose();
  }
}

/** Where the camera may stand behind a ball: how far back and how high, of what it would like. */
const HIGHER = [[1, 1], [0.72, 1.4], [0.4, 1.7]] as const;
/** Points along the line on the turf. */
const RIBBON = 44;

function turnTo(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
