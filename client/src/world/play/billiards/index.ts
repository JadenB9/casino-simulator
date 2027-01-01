// 2.2: billiards, at Lucky Lanes and on the table in an apartment. The server plays each shot
// (shared/src/play/pool.ts) and says what it was; this plays it again for everyone who is there: the
// walk round the table, the stroke, the balls. When it's your shot the camera gets down behind the
// cue ball; drag to aim (and up or down to look from higher), or use the keys.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look as BodyLook } from '../../../../../shared/src/look.ts';
import { FULL, HOUSE_SHOOTER, POCKETS, POOL, PoolSim, STROKE_MS, UNIT, canPlace, isSolid, legal, racked, sight, type PoolState, type Shot, type ShotEvent } from '../../../../../shared/src/play/pool.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { motionOf } from '../../contract.ts';
import type { Person } from '../../characters.ts';
import type { Spot } from '../../interact.ts';
import { el } from '../../../ui/kit.ts';
import type { Game, Placed, PlayHost } from '../index.ts';
import { near } from '../sounds.ts';
import { Stage, type Pad, type PowerButton } from '../stage.ts';
import { cueing, leaning } from './motions.ts';
import { CLOTH_Y, TABLE_HALF, ballGeometry, ballMaterial, ballSheet, colorOf, cueGeometry, spotTexture } from './table.ts';

/** A table in the world: its middle, which way it's long, the floor it stands on. */
export interface PoolTable {
  at: string;
  x: number;
  z: number;
  long: 'x' | 'z';
  y?: number;
}

const HOUSE_LOOK: BodyLook = { v: 1, body: 'm', outfit: 'smart', skin: 3, hair: '#8c8a86', top: '#1f2a44', bottom: '#22242b', shoes: '#0c0c0e', height: 1.03 };
/** How far from the rails people stand and walk. */
const ROOM = 0.34;
const PATH = { x: TABLE_HALF.x + ROOM, y: TABLE_HALF.y + ROOM };
const AROUND = 4 * (PATH.x + PATH.y);

/** A place on the way round the table, `s` metres along from the corner (-x, -y). */
function around(s: number): [number, number] {
  const { x, y } = PATH;
  let t = ((s % AROUND) + AROUND) % AROUND;
  if (t < 2 * x) return [t - x, -y];
  t -= 2 * x;
  if (t < 2 * y) return [x, t - y];
  t -= 2 * y;
  if (t < 2 * x) return [x - t, y];
  t -= 2 * x;
  return [-x, y - t];
}
/** Where along it is nearest to a point. */
function along(px: number, py: number): number {
  const { x, y } = PATH;
  const cx = Math.min(x, Math.max(-x, px));
  const cy = Math.min(y, Math.max(-y, py));
  const d = [cy + y, x - cx, y - cy, cx + x];
  const k = d.indexOf(Math.min(...d));
  return k === 0 ? cx + x : k === 1 ? 2 * x + cy + y : k === 2 ? 2 * x + 2 * y + x - cx : 4 * x + 2 * y + y - cy;
}

interface Play {
  e: ShotEvent;
  sim: PoolSim;
  /** When the tip meets the ball (server ms, for this viewer). */
  hit: number;
  struck: boolean;
  heard: number;
  end: number;
  said: boolean;
}

interface Body {
  id: number;
  s: number;
  x: number;
  y: number;
  yaw: number;
  speed: number;
  own: Person | null;
  seen: boolean;
  /** Down on the shot, the cue on the line. */
  down: boolean;
}

class Table {
  s: PoolState | null = null;
  q: ShotEvent[] = [];
  cur: Play | null = null;
  bodies: Body[] = [];
  /** As drawn: where each ball is (m), what's on the table, how each is turned. */
  readonly pos = Array.from({ length: 16 }, () => new THREE.Vector3());
  readonly rot = Array.from({ length: 16 }, () => new THREE.Quaternion());
  readonly sunk = new Float32Array(16);
  on = FULL;
  /** How everything lay when it last stood still. */
  b: number[] = racked();
  /** The shooter's line: the cue ball, the way, how far drawn back. */
  aim: { x: number; y: number; dx: number; dy: number; draw: number } | null = null;

  constructor(readonly t: PoolTable, readonly i: number) {
    this.rot.forEach((q, n) => q.setFromEuler(new THREE.Euler(n * 1.3, n * 2.1, n * 0.7)));
  }

  get turn(): number {
    return this.cur ? this.cur.e.i : this.q.length ? this.q[0]!.i : this.s && !this.s.over ? this.s.turn : -1;
  }
  world(x: number, y: number, out: THREE.Vector3, up = 0): THREE.Vector3 {
    const t = this.t;
    return t.long === 'x' ? out.set(t.x + x, (t.y ?? 0) + up, t.z + y) : out.set(t.x - y, (t.y ?? 0) + up, t.z + x);
  }
  /** A way along the table as rotation.y in the world. */
  yaw(dx: number, dy: number): number {
    return this.t.long === 'x' ? Math.atan2(dx, dy) : Math.atan2(-dy, dx);
  }
  local(x: number, z: number): [number, number] {
    const t = this.t;
    return t.long === 'x' ? [x - t.x, z - t.z] : [z - t.z, t.x - x];
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _scale = new THREE.Vector3(1, 1, 1);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Billiards implements Game {
  private readonly tables: Table[];
  private readonly balls: THREE.InstancedMesh;
  private readonly spots_: THREE.InstancedMesh;
  private readonly cues: THREE.InstancedMesh;
  private readonly lines: THREE.Mesh;
  private readonly group = new THREE.Group();
  private readonly sheet: THREE.Texture;
  private readonly blot: THREE.Texture;
  private mine: Table | null = null;
  private stage: Stage | null = null;
  private joining = 0;
  private sentAt = 0;
  private clock = 0;
  /** Your line: which way (radians, table frame), where the cue ball is put when it's in hand, how high you look from. */
  private way = 0;
  private put: { x: number; y: number } | null = null;
  private placing = false;
  private tilt = 0.22;
  private zoom = 1;
  private pad: Pad | null = null;
  private power: PowerButton | null = null;
  private board: HTMLElement | null = null;
  private shown = '';
  private mode: '' | 'place' | 'aim' | 'over' | 'wait' = '';
  private readonly cam = { at: new THREE.Vector3(), to: new THREE.Vector3(), set: false };

  constructor(
    private readonly host: PlayHost,
    parent: THREE.Object3D,
    tables: readonly PoolTable[],
    private readonly quality: Quality,
  ) {
    const high = quality === 'high';
    this.tables = tables.map((t, i) => new Table(t, i));
    const n = tables.length * 16;
    this.sheet = ballSheet(high);
    this.blot = spotTexture();
    this.balls = new THREE.InstancedMesh(ballGeometry(n, high), ballMaterial(this.sheet, quality), n);
    const spot = new THREE.MeshBasicMaterial({ map: this.blot, transparent: true, depthWrite: false, color: '#000000' });
    spot.name = 'own-pool-spots';
    this.spots_ = new THREE.InstancedMesh(new THREE.PlaneGeometry(POOL.r * 3.1, POOL.r * 3.1).rotateX(-Math.PI / 2), spot, n);
    this.spots_.renderOrder = 1;
    const wood = high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
    wood.name = 'own-pool-cue';
    this.cues = new THREE.InstancedMesh(cueGeometry(high), wood, tables.length * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(600 * 4), 4));
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    lit.name = 'own-pool-lines';
    this.lines = new THREE.Mesh(g, lit);
    this.lines.renderOrder = 2;
    this.lines.visible = false;
    for (const m of [this.balls, this.spots_, this.cues, this.lines]) m.frustumCulled = false;
    this.group.name = 'billiards';
    this.group.add(this.balls, this.spots_, this.cues, this.lines);
    parent.add(this.group);
    for (const t of this.tables) this.rest(t);
  }

  // --- what the server says ---------------------------------------------------------------------------------

  fits(at: string): boolean {
    return this.tables.some((t) => t.t.at === at);
  }
  private find(at: string): Table | undefined {
    return this.tables.find((t) => t.t.at === at);
  }

  set(at: string, s: unknown | null): void {
    const t = this.find(at);
    if (!t) return;
    const st = s as PoolState | null;
    t.q.length = 0;
    t.cur = null;
    t.s = st?.p.length ? st : null;
    this.rest(t);
    this.cast(t);
  }

  on(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    const t = this.find(at);
    if (!t) return;
    const st = s as PoolState | null;
    t.s = st?.p.length ? st : null;
    t.q.push(...(ev.filter((e) => e.k === 'shot') as unknown as ShotEvent[]));
    if (!t.s) {
      t.q.length = 0;
      t.cur = null;
    }
    if (!t.cur && !t.q.length) this.rest(t);
    this.cast(t);
    if (id === this.host.me) this.sentAt = 0;
    const on = t.s?.p.some((p) => p.id === this.host.me) ?? false;
    if (on && !this.mine && this.joining && id === this.host.me) this.start(t);
    else if (!on && this.mine === t) this.stop();
    else if (this.mine === t && id !== this.host.me && !ev.length) this.mode = '';
  }

  /** Everything as the state has it. */
  private rest(t: Table): void {
    t.b = t.s?.b ?? racked();
    t.on = t.s?.on ?? FULL;
    t.sunk.fill(0);
    for (let i = 0; i < 16; i++) t.pos[i]!.set(t.b[i * 2]! / UNIT, 0, t.b[i * 2 + 1]! / UNIT);
  }

  private cast(t: Table): void {
    const want = t.s?.p ?? [];
    for (const a of t.bodies) if (!want.some((p) => p.id === a.id)) this.letGo(a);
    t.bodies = want.map((p, i) => {
      const had = t.bodies.find((a) => a.id === p.id);
      if (had) return had;
      const from = p.id > 0 ? this.host.body(p.id)?.root.position : undefined;
      const s = from ? along(...t.local(from.x, from.z)) : i * (AROUND / 2) + PATH.x * 0.6;
      const [x, y] = around(s);
      const a: Body = { id: p.id, s, x, y, yaw: 0, speed: 0, own: null, seen: true, down: false };
      if (p.id === HOUSE_SHOOTER.id) {
        a.own = this.host.characters.create(HOUSE_LOOK, `${HOUSE_SHOOTER.name} (bot)`) as Person;
        this.group.add(a.own.root);
      }
      return a;
    });
  }

  private letGo(a: Body): void {
    if (a.own) {
      a.own.root.removeFromParent();
      a.own.dispose();
    } else this.host.body(a.id)?.hold(null);
  }

  // --- every frame ----------------------------------------------------------------------------------------------

  update(dt: number, now: number): void {
    this.clock += dt;
    if (this.joining && now > this.joining) this.joining = 0;
    const eye = this.host.camera.position;
    for (const t of this.tables) {
      this.advance(t, now);
      const far = Math.hypot(eye.x - t.t.x, eye.z - t.t.z) > 26;
      if (this.mine === t) this.aimed(t, dt, now);
      this.people(t, dt, now, far);
      this.draw(t, dt);
    }
    this.balls.instanceMatrix.needsUpdate = true;
    this.spots_.instanceMatrix.needsUpdate = true;
    this.cues.instanceMatrix.needsUpdate = true;
    if (this.mine) this.playing(this.mine, dt, now);
    this.ask();
  }

  private advance(t: Table, now: number): void {
    if (!t.cur && t.q.length && now >= t.q[0]!.at - 20) {
      const e = t.q.shift()!;
      // (your own stroke is at the tip already: it goes now; the others see you get down to it first)
      const lead = e.by === this.host.me ? STROKE_MS - 190 : 0;
      t.cur = { e, sim: new PoolSim(e.b, e.on, e.s), hit: e.at + STROKE_MS - lead, struck: false, heard: 0, end: 0, said: false };
      t.b = e.b;
      t.on = e.on;
      t.sunk.fill(0);
    }
    const c = t.cur;
    if (!c) return;
    const secs = (now - c.hit) / 1000;
    if (secs < 0) return;
    const loud = this.loud(t);
    if (!c.struck) {
      c.struck = true;
      if (secs < 0.5) this.host.sounds.cue(loud * (0.35 + 0.65 * (c.e.s.p / 1000)));
    }
    for (let n = 0; n < 1200 && !c.sim.done && c.sim.t < secs; n++) c.sim.step();
    for (; c.heard < c.sim.knocks.length; c.heard++) {
      const k = c.sim.knocks[c.heard]!;
      if (secs - k.t > 0.3) continue;
      const v = loud * clamp(k.v / 3.5, 0.06, 1);
      if (k.k === 'ball') this.host.sounds.click(v);
      else if (k.k === 'rail') this.host.sounds.cushion(v);
      else this.host.sounds.pocket(loud * 0.9);
    }
    if (c.sim.done && !c.end) c.end = c.hit + c.sim.t * 1000;
    if (c.end && !c.said && now > c.end + 120) {
      c.said = true;
      this.say(t, c.e);
    }
    if (c.end && now > c.end + 620) {
      t.cur = null;
      if (t.q.length) {
        const r = c.sim.rest();
        t.b = r.b;
        t.on = r.on | (c.e.foul ? 1 : 0);
      } else this.rest(t);
      if (c.e.foul) t.on &= ~1;
      if (this.mine === t) this.mode = '';
    }
  }

  private loud(t: Table): number {
    const p = this.host.camera.position;
    return near(Math.hypot(p.x - t.t.x, p.z - t.t.z), this.mine && this.mine !== t ? 2.5 : 5);
  }

  /** What came of a shot, in a word, for whoever is playing. */
  private say(t: Table, e: ShotEvent): void {
    const s = t.s;
    if (this.mine !== t || !this.stage || !s) return;
    const me = s.p.findIndex((p) => p.id === this.host.me);
    const own = e.i === me;
    const solo = s.p.length < 2;
    const pots = e.pots.filter((n) => n > 0);
    if (e.win >= 0) {
      this.stage.shout(solo ? `Cleared in ${s.n}` : e.win === me ? 'You win!' : `${s.p[e.win]!.name} wins`, e.win === me ? 'win' : 'plain', 2.6);
      if (e.win === me) this.host.sounds.chime(0.9);
      (this.host.player.character as Person).gesture(e.win === me ? 'cheer' : 'clap');
    } else if (e.foul) this.stage.shout(e.foul === 'scratch' ? (own ? 'Scratch' : 'Scratch. Ball in hand.') : own ? 'Foul' : 'Foul. Ball in hand.', 'plain', 1.8);
    else if (pots.length > 1) this.stage.shout(`${pots.length} down!`, 'win', 1.4);
    else if (pots.length && own) this.stage.shout(e.next === e.i ? 'Nice shot' : 'Theirs', 'plain', 1.2);
  }

  // --- bodies ---------------------------------------------------------------------------------------------------

  private people(t: Table, dt: number, now: number, far: boolean): void {
    const c = t.cur;
    const coming = !c && t.q.length ? t.q[0]! : null;
    // the line of the shot being played, or coming up, or yours as you turn it
    const e = c?.e ?? (coming && now > coming.at - 900 ? coming : null);
    const mineNow = this.mine === t && this.mode === 'aim' && !c;
    if (e) {
      const n = Math.hypot(e.s.dx, e.s.dy);
      const hit = c ? c.hit : e.at + STROKE_MS;
      const u = (now - hit) / 1000;
      // drawn back twice, then through
      const draw = u < -0.75 ? 0.1 : u < -0.16 ? 0.55 + 0.45 * Math.sin((u + 0.75) * 5.2 - 1.2) : u < 0 ? Math.max(0, -u / 0.16) * (0.6 + 0.4 * (e.s.p / 1000)) : -0.22;
      t.aim = { x: (e.s.x ?? e.b[0]!) / UNIT, y: (e.s.y ?? e.b[1]!) / UNIT, dx: e.s.dx / n, dy: e.s.dy / n, draw };
      if (c && u > 1.1) t.aim = null;
    } else if (!mineNow) t.aim = null;
    const turn = t.turn;
    t.bodies.forEach((a, i) => {
      const person = a.own ?? this.host.body(a.id);
      const shooting = t.aim !== null && (e ? e.i === i : turn === i);
      let pose = null;
      let yaw: number;
      let to: number;
      let tx: number;
      let ty: number;
      if (shooting) {
        // behind the ball along the line, or as near as the table lets you
        const { x, y, dx, dy } = t.aim!;
        const reach = Math.min(dx ? ((dx > 0 ? -PATH.x : PATH.x) - x) / -dx : 9, dy ? ((dy > 0 ? -PATH.y : PATH.y) - y) / -dy : 9);
        const back = Math.max(0.98, reach);
        // (the cue passes on the body's right)
        tx = x - dx * back + dy * 0.2;
        ty = y - dy * back - dx * 0.2;
        to = along(tx, ty);
        yaw = t.yaw(dx, dy);
      } else {
        // out of the way: across the table from whoever is at it
        const other = t.bodies.find((_, k) => k !== i);
        to = t.aim ? along(-t.aim.dx * -3, -t.aim.dy * -3) : other ? other.s + AROUND / 2 : along(-PATH.x, 0);
        if (!other && !t.aim) to = a.s;
        [tx, ty] = around(to);
        yaw = t.yaw(-a.x, -a.y);
      }
      let d = (to - a.s) % AROUND;
      if (d > AROUND / 2) d -= AROUND;
      if (d < -AROUND / 2) d += AROUND;
      // when it's nearly time they hurry
      const pace = shooting && e ? 3.4 : 1.5;
      const own = a.id === this.host.me && this.mine === t && shooting;
      const step = own ? d : clamp(d, -pace * dt, pace * dt);
      const close = Math.abs(d) < 0.25;
      a.s += step;
      const [px, py] = around(a.s);
      const wx = close && shooting ? tx : px;
      const wy = close && shooting ? ty : py;
      const k = own ? 1 : 1 - Math.exp(-dt * 8);
      const ox = a.x;
      const oy = a.y;
      a.x += (wx - a.x) * k;
      a.y += (wy - a.y) * k;
      const v = Math.hypot(a.x - ox, a.y - oy) / Math.max(dt, 0.004);
      a.speed += ((own ? 0 : Math.min(v, 3.4)) - a.speed) * Math.min(1, dt * 10);
      if (a.speed > 0.35 && !own) yaw = t.yaw(a.x - ox, a.y - oy);
      a.yaw = own ? yaw : turnTo(a.yaw, yaw, 1 - Math.exp(-dt * 9));
      a.down = shooting && (own || (close && a.speed < 0.6));
      if (a.down) pose = cueing(clamp(t.aim!.draw, -0.3, 1), this.clock);
      else pose = leaning(a.speed < 0.3 ? this.clock + i * 3 : 0);
      if (!person) return;
      t.world(a.x, a.y, _p);
      if (a.own) {
        a.own.root.visible = a.seen = !far;
        if (far) return;
        a.own.root.position.copy(_p);
        a.own.root.rotation.y = a.yaw;
        a.own.setMotion(motionOf(a.speed));
      } else if (a.id === this.host.me) {
        if (this.mine !== t) return;
        this.host.stand({ x: _p.x, y: _p.y, z: _p.z, yaw: a.yaw });
        person.setMotion(motionOf(a.speed));
        // (out of the picture when the camera is where your head would be)
        const eye = this.host.camera.position;
        person.root.visible = !mineNow && !(c && c.e.by === a.id) && Math.hypot(eye.x - _p.x, eye.z - _p.z) > 1.5;
      }
      person.hold(pose, 0.25);
      a.own?.update(dt);
    });
  }

  placed(id: number): Placed | null {
    for (const t of this.tables) {
      const a = t.bodies.find((b) => b.id === id);
      if (!a) continue;
      t.world(a.x, a.y, _p);
      return { x: _p.x, y: _p.y, z: _p.z, yaw: a.yaw, speed: a.speed };
    }
    return null;
  }

  // --- the balls, the cues -----------------------------------------------------------------------------------------

  private draw(t: Table, dt: number): void {
    const c = t.cur;
    const base = t.i * 16;
    for (let i = 0; i < 16; i++) {
      const at = t.pos[i]!;
      let shown = (t.on & (1 << i)) !== 0;
      let y = POOL.r;
      if (c) {
        const b = c.sim.balls[i]!;
        const nx = b.x;
        const nz = b.y;
        const dx = nx - at.x;
        const dz = nz - at.z;
        const d = Math.hypot(dx, dz);
        if (b.on && d > 1e-6 && d < 0.4) this.roll(t, i, dx, dz, d);
        if (b.on) at.set(nx, 0, nz);
        else if (shown || t.sunk[i]! > 0) {
          // down the hole
          const k = Math.min(1, (t.sunk[i]! += dt) / 0.2);
          const pot = c.sim.knocks.find((n) => n.k === 'pot' && n.a === i);
          const [hx, hy] = POCKETS[pot?.b ?? 0]!;
          at.x += (hx - at.x) * Math.min(1, k * 0.6);
          at.z += (hy - at.z) * Math.min(1, k * 0.6);
          y = POOL.r - 0.13 * k * k;
          shown = k < 1;
        }
      } else if (i === 0 && this.mine === t && this.put) {
        // in your hand: where you have it
        const dx = this.put.x - at.x;
        const dz = this.put.y - at.z;
        const d = Math.hypot(dx, dz);
        if (d > 1e-5) this.roll(t, 0, dx, dz, d);
        at.set(this.put.x, 0, this.put.y);
        shown = true;
        if (this.placing) y += 0.012;
      } else if (i === 0 && t.s?.hand) shown = false;
      t.world(at.x, at.z, _p, CLOTH_Y + y);
      if (shown) this.balls.setMatrixAt(base + i, _m.compose(_p, t.rot[i]!, _s));
      else this.balls.setMatrixAt(base + i, HIDE);
      if (shown && y >= POOL.r) {
        // (a touch away from the lamps, which hang over the middle)
        _p.y = (t.t.y ?? 0) + CLOTH_Y + 0.0016;
        this.spots_.setMatrixAt(base + i, _m.makeTranslation(_p.x + at.x * 0.004, _p.y, _p.z + at.z * 0.004));
      } else this.spots_.setMatrixAt(base + i, HIDE);
    }
    // the shooter's cue along the line, lifted to clear the rail; the other's stands at their side
    const a = t.aim;
    for (const k of [0, 1]) this.cues.setMatrixAt(t.i * 2 + k, HIDE);
    const at = a ? t.bodies.find((b) => b.down) : undefined;
    if (a && at) {
      const back = POOL.r + 0.012 + Math.max(-0.16, a.draw * 0.26);
      const nose = Math.min(a.dx ? Math.abs(((a.dx > 0 ? -POOL.L : POOL.L) - a.x) / a.dx) : 9, a.dy ? Math.abs(((a.dy > 0 ? -POOL.W : POOL.W) - a.y) / a.dy) : 9);
      // (2.2.1: by a cushion the ball is struck high and the cue only a little steeper; lifted over the
      // rail on its middle it stood nearly on end, in front of the aim)
      const near = clamp(1 - (nose - 0.03) / 0.25, 0, 1);
      const lift = 0.07 + 0.09 * near;
      t.world(a.x - a.dx * back * Math.cos(lift), a.y - a.dy * back * Math.cos(lift), _p, CLOTH_Y + POOL.r + 0.017 * near + back * Math.sin(lift));
      _q.setFromAxisAngle(Y, t.yaw(a.dx, a.dy));
      _r.setFromAxisAngle(_a.set(1, 0, 0), lift);
      // (an extension on the butt for a ball too far off to reach)
      const far = (a.x - at.x) * a.dx + (a.y - at.y) * a.dy;
      _scale.set(1, 1, clamp((far + 0.28) / 1.45, 1, 1.75));
      this.cues.setMatrixAt(t.i * 2, _m.compose(_p, _q.multiply(_r), _scale));
    }
    t.bodies.forEach((b, i) => {
      const body = b.own ?? this.host.body(b.id);
      if (b === at || !body?.root.visible) return;
      const h = body.part('hand', _p);
      if (!h) return;
      h.y = 1.42;
      h.z += 0.045;
      h.x += 0.03;
      body.root.localToWorld(h);
      // (upright, its butt on the floor, tip up)
      _q.setFromAxisAngle(_a.set(1, 0, 0), -Math.PI / 2 + 0.03);
      _r.setFromAxisAngle(Y, b.yaw);
      this.cues.setMatrixAt(t.i * 2 + (at ? 1 : i & 1), _m.compose(h, _r.multiply(_q), _s));
    });
  }

  private roll(t: Table, i: number, dx: number, dz: number, d: number): void {
    // over the way it runs, as far as it ran (in the world's frame)
    if (t.t.long === 'x') _a.set(dz / d, 0, -dx / d);
    else _a.set(dx / d, 0, dz / d);
    t.rot[i]!.premultiply(_r.setFromAxisAngle(_a, d / POOL.r)).normalize();
  }

  // --- you ----------------------------------------------------------------------------------------------------------

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    for (const t of this.tables) {
      const [x, y] = t.local(p.x, p.z);
      const d = Math.hypot(Math.max(0, Math.abs(x) - TABLE_HALF.x), Math.max(0, Math.abs(y) - TABLE_HALF.y));
      if (d > 1.25) continue;
      const people = t.s?.p.filter((q) => q.id > 0) ?? [];
      if (people.length > 1) continue;
      out.push({
        key: `${t.t.at}:${people.length}`,
        x: t.t.x,
        z: t.t.z,
        d: d * 0.5 + 0.2,
        any: true,
        label: people.length ? `Play ${people[0]!.name} at pool` : 'Play pool',
        use: () => (people.length ? this.join(t, 0) : this.choose(t)),
      });
    }
    return out;
  }

  /** The card that asks for practice or a game, its table, and who was there when it was last drawn. */
  private asking: { t: Table; st: Stage; who: string | null } | null = null;

  private join(t: Table, h: number): void {
    if (this.host.send(t.t.at, { k: 'join', h })) this.joining = this.host.now() + 4000;
  }

  private choose(t: Table): void {
    this.host.take(this);
    const st = new Stage(this.host.ui, 'Eight-ball', () => {
      st.close();
      if (this.stage === st) this.stage = null;
      if (!this.mine) this.host.free(this);
    });
    this.stage = st;
    this.asking = { t, st, who: null };
    this.ask();
  }

  /** What there is to choose; 2.2.1: asked again when somebody starts at the table meanwhile. */
  private ask(): void {
    const a = this.asking;
    if (!a) return;
    const { t, st } = a;
    if (this.stage !== st || this.mine) {
      this.asking = null;
      return;
    }
    const there = t.s?.p.filter((q) => q.id !== this.host.me) ?? [];
    const who = there.map((q) => q.name).join(' and ');
    if (who === a.who) return;
    a.who = who;
    st.clear();
    st.live(true);
    const go = (n: number) => {
      st.live(false);
      this.join(t, n);
      setTimeout(() => this.stage === st && !this.mine && st.leave(), 4200);
    };
    if (there.length > 1) return st.say(`${who} are playing here.`);
    if (who) {
      st.say(`${who} has just started here.`);
      st.button(`Play ${who}`, 'Digit1', () => go(0), 'primary wide');
      return;
    }
    st.say('Practice, or a game?');
    st.button('Practice alone', 'Digit1', () => go(0), 'wide');
    st.button(`Play ${HOUSE_SHOOTER.name}`, 'Digit2', () => go(1), 'primary wide');
  }

  private start(t: Table): void {
    this.joining = 0;
    this.stage?.close();
    this.mine = t;
    this.host.take(this);
    this.cam.set = false;
    this.mode = '';
    this.shown = '';
    this.put = null;
    this.way = 0;
    const st = new Stage(this.host.ui, 'Eight-ball', () => this.leave());
    this.stage = st;
    this.board = el('div', 'play-sheet-box');
    st.top.append(this.board);
    st.onDrag = (dx, dy, e) => {
      if (this.placing) return this.slide(t, e);
      // slower the lower you are down on it
      this.way += dx * 0.0042 * (e.shiftKey ? 0.2 : 1);
      this.tilt = clamp(this.tilt + dy * 0.003, 0, 1);
    };
    st.onWheel = (dy) => (this.zoom = clamp(this.zoom * (1 + dy * 0.0012), 0.75, 1.5));
  }

  /** The cue ball in hand goes where you point on the cloth. */
  private slide(t: Table, e: PointerEvent): void {
    const cam = this.host.camera;
    const r = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    _p.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 0.5).unproject(cam).sub(cam.position);
    const y = (t.t.y ?? 0) + CLOTH_Y + POOL.r;
    if (_p.y > -0.02) return;
    const k = (y - cam.position.y) / _p.y;
    const [x, z] = t.local(cam.position.x + _p.x * k, cam.position.z + _p.z * k);
    this.move(t, x, z);
  }

  private move(t: Table, x: number, y: number): void {
    const s = t.s;
    if (!s) return;
    const lim = POOL.r + 0.0015;
    const to = { x: clamp(x, lim - POOL.L, s.brk ? -POOL.spot : POOL.L - lim), y: clamp(y, lim - POOL.W, POOL.W - lim) };
    // (pushed clear of any ball it would sit on)
    for (let n = 0; n < 4; n++)
      for (let i = 1; i < 16; i++) {
        if (!(s.on & (1 << i))) continue;
        const dx = to.x - s.b[i * 2]! / UNIT;
        const dy = to.y - s.b[i * 2 + 1]! / UNIT;
        const d = Math.hypot(dx, dy);
        const gap = POOL.r * 2 + 0.0008;
        if (d >= gap) continue;
        to.x += d > 1e-4 ? (dx / d) * (gap - d) : gap;
        to.y += d > 1e-4 ? (dy / d) * (gap - d) : 0;
      }
    if (canPlace(s.b, s.on, Math.round(to.x * UNIT), Math.round(to.y * UNIT), s.brk)) this.put = to;
  }

  private myTurn(t: Table): boolean {
    const now = this.host.now();
    const s = t.s;
    return !t.cur && !t.q.length && !!s && !s.over && s.p[s.turn]?.id === this.host.me && now > s.until - 250 && (this.sentAt === 0 || now - this.sentAt > 3000);
  }

  /** The controls for what there is to do now. */
  private controls(t: Table, mode: 'place' | 'aim' | 'over' | 'wait'): void {
    const st = this.stage!;
    const s = t.s!;
    this.mode = mode;
    this.placing = mode === 'place';
    st.clear();
    this.pad = null;
    this.power = null;
    if (mode === 'place') {
      if (!this.put) {
        this.put = { x: -POOL.spot, y: 0 };
        this.move(t, -POOL.spot, 0);
        for (let k = 1; k < 40 && !canPlace(s.b, s.on, Math.round(this.put.x * UNIT), Math.round(this.put.y * UNIT), s.brk); k++) this.move(t, -POOL.spot + (s.brk ? -0.014 : 0.04) * k, (k % 5) * 0.08 - 0.16);
      }
      this.tilt = 1;
      st.button('Put it here', 'Enter', () => {
        this.tilt = 0.25;
        this.face(t);
        this.controls(t, 'aim');
      }, 'primary wide');
    } else if (mode === 'aim') {
      if (!s.hand) this.put = null;
      if (this.tilt > 0.9) this.tilt = 0.25;
      if (s.hand) st.button('Move the ball', 'KeyB', () => this.controls(t, 'place'));
      this.pad = st.pad('Spin', ['KeyQ', 'KeyE', 'KeyS', 'KeyW']);
      st.fine('Fine aim', (v) => (this.way += v * 0.0009));
      this.power = st.power('Hold to shoot', (k) => this.shoot(t, k), 1.5);
    } else if (mode === 'over') {
      this.put = null;
      const me = s.p.findIndex((p) => p.id === this.host.me);
      st.say(s.p.length < 2 ? `Table cleared in ${s.n} shots.` : s.win === me ? 'You won the game.' : `${s.p[s.win]?.name ?? 'They'} won this one.`);
      st.button(s.p.length < 2 ? 'Rack them up again' : 'Play again', 'Enter', () => this.host.send(t.t.at, { k: 'again' }), 'primary wide');
      st.button('Leave the table', null, () => this.leave(), 'wide');
    } else this.put = null;
  }

  /** Turned toward the nearest ball worth hitting. */
  private face(t: Table): void {
    const s = t.s!;
    const ok = legal(s, s.turn);
    const [x, y] = this.cueAt(t);
    let best = Infinity;
    for (let i = 1; i < 16; i++) {
      if (!(ok & (1 << i))) continue;
      const dx = s.b[i * 2]! / UNIT - x;
      const dy = s.b[i * 2 + 1]! / UNIT - y;
      const d = Math.hypot(dx, dy) + (sight(s.b, s.on, x, y, dx, dy).ball === i ? 0 : 3);
      if (d >= best) continue;
      best = d;
      this.way = Math.atan2(dy, dx);
    }
  }

  private cueAt(t: Table): [number, number] {
    return this.put ? [this.put.x, this.put.y] : [t.b[0]! / UNIT, t.b[1]! / UNIT];
  }

  private line(): { dx: number; dy: number } {
    return { dx: Math.cos(this.way), dy: Math.sin(this.way) };
  }

  private shoot(t: Table, k: number): void {
    if (!this.myTurn(t) || this.mode !== 'aim') return;
    const { dx, dy } = this.line();
    const shot: Shot = { dx: Math.round(dx * 99_000), dy: Math.round(dy * 99_000), p: clamp(Math.round(k * 1000), 12, 1000), f: Math.round((this.pad?.y ?? 0) * 100), e: Math.round((this.pad?.x ?? 0) * 100) };
    if (t.s!.hand && this.put) Object.assign(shot, { x: Math.round(this.put.x * UNIT), y: Math.round(this.put.y * UNIT) });
    if (this.host.send(t.t.at, { k: 'shot', ...shot } as never)) {
      this.sentAt = this.host.now();
      this.mode = 'wait';
      this.stage?.live(false);
      this.pad?.set(0, 0);
    }
  }

  /** Your line as you turn it, for the body, the cue and the marks on the cloth. */
  private aimed(t: Table, dt: number, now: number): void {
    const st = this.stage;
    if (!st) return;
    st.update(dt);
    void now;
    const mine = this.myTurn(t);
    if (mine && this.mode === 'aim') {
      const slow = st.keys.has('ShiftLeft') || st.keys.has('ShiftRight') ? 0.12 : 1;
      const turn = (st.keys.has('ArrowRight') ? 1 : 0) - (st.keys.has('ArrowLeft') ? 1 : 0);
      this.way += turn * dt * 0.55 * slow;
      const up = (st.keys.has('ArrowUp') ? 1 : 0) - (st.keys.has('ArrowDown') ? 1 : 0);
      this.tilt = clamp(this.tilt + up * dt * 0.9, 0, 1);
      const [x, y] = this.cueAt(t);
      const l = this.line();
      t.aim = { x, y, ...l, draw: this.power?.charging ? 0.12 + this.power.k * 0.88 : 0.1 };
    } else if (mine && this.mode === 'place' && this.put) {
      const k = dt * 0.7;
      const side = (st.keys.has('ArrowRight') || st.keys.has('KeyD') ? 1 : 0) - (st.keys.has('ArrowLeft') || st.keys.has('KeyA') ? 1 : 0);
      const fwd = (st.keys.has('ArrowUp') || st.keys.has('KeyW') ? 1 : 0) - (st.keys.has('ArrowDown') || st.keys.has('KeyS') ? 1 : 0);
      // (up the screen is up the table: you look along it)
      if (side || fwd) this.move(t, this.put.x + fwd * k, this.put.y + side * k);
    }
  }

  private playing(t: Table, dt: number, now: number): void {
    const st = this.stage;
    const s = t.s;
    if (!st || !s) return;
    const mine = this.myTurn(t);
    const over = s.over && !t.cur && !t.q.length;
    if (over) {
      if (this.mode !== 'over') this.controls(t, 'over');
      st.live(true);
    } else if (mine) {
      if (this.mode !== 'place' && this.mode !== 'aim') {
        this.put = null;
        if (!s.hand) this.face(t);
        this.controls(t, s.hand ? 'place' : 'aim');
      }
      st.live(true);
      const ok = legal(s, s.turn);
      st.say(this.mode === 'place' ? (s.brk ? 'Your break. Put the cue ball behind the line.' : 'Ball in hand. Put it anywhere.') : s.p.length > 1 && ok === 256 ? 'Eight ball to win.' : 'Drag to aim, up and down to look from higher.');
    } else {
      if (this.mode !== 'wait') this.controls(t, 'wait');
      st.live(false);
      const who = s.p[t.turn];
      // (while the balls roll it's still the shot of whoever played it)
      const shot = t.cur && !t.cur.end ? t.s?.p.find((q) => q.id === t.cur!.e.by) : who;
      st.say(shot && shot.id !== this.host.me ? `${shot.name}’s shot` : '');
    }
    this.scores(t);
    this.marks(t, mine && this.mode === 'aim');
    this.camera(t, dt, now);
  }

  private scores(t: Table): void {
    const s = t.s!;
    const turn = t.turn;
    const key = JSON.stringify([s.p.map((p) => p.id), s.grp, t.on, turn, s.n, s.over]);
    if (key === this.shown || !this.board) return;
    this.shown = key;
    const box = el('div', 'pool-score');
    const row = (name: string, balls: number[], word: string, on: boolean) => {
      const r = el('div', on ? 'pool-side on' : 'pool-side');
      const dots = el('span', 'pool-balls');
      for (const n of balls) {
        const d = el('i', `${n > 8 ? 'stripe' : ''}${t.on & (1 << n) ? '' : ' down'}`.trim());
        d.style.setProperty('--ball', colorOf(n));
        dots.append(d);
      }
      r.append(el('b', '', name), dots, el('small', '', word));
      box.append(r);
    };
    const all = Array.from({ length: 15 }, (_, i) => i + 1);
    if (s.p.length < 2) row('Practice', all, `${s.n} ${s.n === 1 ? 'shot' : 'shots'}`, true);
    else
      s.p.forEach((p, i) => {
        const solids = s.grp !== 0 && (s.grp === 1) === (i === 0);
        row(p.id === this.host.me ? 'You' : p.name, s.grp === 0 ? [] : [...all.filter((n) => n !== 8 && isSolid(n) === solids), 8], s.grp === 0 ? 'Open table' : solids ? 'Solids' : 'Stripes', i === turn);
      });
    this.board.replaceChildren(box);
  }

  /** The line to the first ball, a ring where the cue ball will be then, and which way each goes on. */
  private marks(t: Table, on: boolean): void {
    this.lines.visible = on;
    if (!on) return;
    const s = t.s!;
    const [x, y] = this.cueAt(t);
    const { dx, dy } = this.line();
    const hit = sight(s.b, s.on & ~1, x, y, dx, dy);
    const pos = this.lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.lines.geometry.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    const quad = (x0: number, y0: number, x1: number, y1: number, w: number, a0: number, a1: number, bad = false) => {
      const d = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / d) * w;
      const ny = ((x1 - x0) / d) * w;
      const v: [number, number, number][] = [[x0 + nx, y0 + ny, a0], [x0 - nx, y0 - ny, a0], [x1 + nx, y1 + ny, a1], [x1 - nx, y1 - ny, a1]];
      for (const i of [0, 1, 2, 1, 3, 2]) {
        t.world(v[i]![0], v[i]![1], _p, CLOTH_Y + 0.003);
        pos.setXYZ(n, _p.x, _p.y, _p.z);
        bad ? col.setXYZW(n, 1.6, 0.35, 0.3, v[i]![2]) : col.setXYZW(n, 1.5, 1.5, 1.45, v[i]![2]);
        n++;
      }
    };
    const gx = x + dx * hit.d;
    const gy = y + dy * hit.d;
    const ok = hit.ball === 0 || (legal(s, s.turn) & (1 << hit.ball)) !== 0 || s.brk;
    quad(x + dx * 0.04, y + dy * 0.04, gx - dx * POOL.r, gy - dy * POOL.r, 0.0018, 0.85, 0.55, !ok);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const b = ((i + 1) / 20) * Math.PI * 2;
      quad(gx + Math.cos(a) * POOL.r, gy + Math.sin(a) * POOL.r, gx + Math.cos(b) * POOL.r, gy + Math.sin(b) * POOL.r, 0.0013, 0.8, 0.8, !ok);
    }
    if (hit.ball && ok) {
      const bx = s.b[hit.ball * 2]! / UNIT;
      const by = s.b[hit.ball * 2 + 1]! / UNIT;
      const cut = dx * hit.nx + dy * hit.ny;
      quad(bx + hit.nx * POOL.r, by + hit.ny * POOL.r, bx + hit.nx * (POOL.r + 0.1 + 0.26 * cut), by + hit.ny * (POOL.r + 0.1 + 0.26 * cut), 0.002, 0.9, 0);
      // the cue ball goes on square to that
      const tx = dx - hit.nx * cut;
      const ty = dy - hit.ny * cut;
      const k = Math.hypot(tx, ty);
      if (k > 0.06) quad(gx + (tx / k) * POOL.r, gy + (ty / k) * POOL.r, gx + (tx / k) * (POOL.r + 0.24 * k), gy + (ty / k) * (POOL.r + 0.24 * k), 0.0014, 0.5, 0);
    }
    this.lines.geometry.setDrawRange(0, n);
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  /** Which end you watch the other's shot from: -1 the head, 1 the foot. */
  private end: -1 | 1 = -1;

  private camera(t: Table, dt: number, now: number): void {
    const cam = this.host.camera;
    const tall = cam.aspect < 0.8;
    const c = t.cur;
    let quick = 7;
    const over = (k: number) => {
      // from behind the head of the table, high enough to see it all; 2.2.1: or its foot, when the
      // other player is standing at the head (their hair was all you saw of their shot)
      const back = POOL.L + (tall ? 1.15 : 0.72) * k;
      const taken = (end: number) => t.bodies.some((b) => b.id !== this.host.me && Math.hypot(b.x - end * back, b.y) < 1.2);
      if (this.mode === 'place') this.end = -1;
      else if (taken(this.end) && !taken(-this.end)) this.end = this.end === 1 ? -1 : 1;
      t.world(this.end * back, 0, _p, CLOTH_Y + (tall ? 1.5 : 1.12) * k);
      t.world(-this.end * (tall ? 0.1 : 0.16), 0, _a, CLOTH_Y - 0.1);
    };
    if (this.mode === 'aim' && !c) {
      const [x, y] = this.cueAt(t);
      const { dx, dy } = this.line();
      const k = this.tilt;
      const d = (tall ? 0.95 : 0.78) * (1 + k * 0.75) * this.zoom;
      t.world(x - dx * d, y - dy * d, _p, CLOTH_Y + (0.24 + k * 0.92) * this.zoom);
      t.world(x + dx * (0.55 - k * 0.2), y + dy * (0.55 - k * 0.2), _a, CLOTH_Y);
      if (!this.cam.set) quick = 1e3;
      else quick = 14;
    } else if (c && !this.host.calm && now < c.hit + 250 && c.e.by === this.host.me) return this.look(cam, dt, 0);
    else {
      over(1);
      quick = this.mode === 'place' ? 5 : 2.6;
    }
    this.cam.set ||= false;
    this.look(cam, dt, quick);
  }

  private look(cam: THREE.PerspectiveCamera, dt: number, quick: number): void {
    const k = this.cam.set ? 1 - Math.exp(-dt * quick) : 1;
    if (quick > 0) {
      this.cam.at.lerp(_p, k);
      this.cam.to.lerp(_a, k);
      this.cam.set = true;
    }
    cam.position.copy(this.cam.at);
    cam.lookAt(this.cam.to);
  }

  private leave(): void {
    if (this.mine) this.host.send(this.mine.t.at, { k: 'leave' });
    this.stop();
  }

  private stop(): void {
    const t = this.mine;
    this.mine = null;
    this.joining = 0;
    this.put = null;
    this.placing = false;
    this.mode = '';
    this.lines.visible = false;
    this.stage?.close();
    this.stage = null;
    this.board = null;
    this.pad = this.power = null;
    this.host.player.character.root.visible = true;
    if (t) {
      t.aim = null;
      const a = t.bodies.find((b) => b.id === this.host.me);
      if (a) {
        const [x, y] = around(a.s);
        t.world(x, y, _p);
        this.host.stand({ x: _p.x, y: _p.y, z: _p.z, yaw: t.yaw(-x, -y) });
      }
      t.bodies = t.bodies.filter((b) => b.id !== this.host.me);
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
    for (const t of this.tables) for (const a of t.bodies) this.letGo(a);
    for (const m of [this.balls, this.spots_, this.cues]) m.dispose();
    for (const m of [this.balls, this.spots_, this.cues, this.lines]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.sheet.dispose();
    this.blot.dispose();
    this.group.removeFromParent();
  }
}

function turnTo(a: number, b: number, k: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}
