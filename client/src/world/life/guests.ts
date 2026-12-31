// 2.1: the casino's guests (guest-spots.ts says who is where), the concierge behind the lobby's
// desk and the pianist on the bar's stage: a crew of their own (crew.ts), so what they cost has a
// ceiling: past a few metres, and beyond so many at once, each is a still copy drawn with the rest.
//
// None of it is waited for: they come once the floor is up, their models one after another, and
// each is only put out where you aren't looking. Talk goes round a group by the shared clock; the
// ones going somewhere walk rounds like the waiters', so everyone sees them in the same place.
//
// They make way for players. A seat or a machine someone takes is theirs at once, and a guest's
// seat isn't offered while they're on it. They speak only to someone who comes close, and seldom.

import * as THREE from 'three';
import { serverNow } from '../../net/clock.ts';
import type { Quality } from '../../render/engine3d.ts';
import { HOLD_MS } from '../../../../shared/src/items.ts';
import type { Characters } from '../characters.ts';
import type { Collider } from '../collision.ts';
import { WALK_CYCLE } from '../contract.ts';
import { STAGE } from '../dressing-spec.ts';
import { FURNITURE } from '../furniture-spec.ts';
import type { Interact, Spot } from '../interact.ts';
import type { FloorPlan } from '../layout.ts';
import type { LifePoints } from '../life-points.ts';
import type { Player } from '../player.ts';
import { Crew, rng, type Member, type MemberOptions } from './crew.ts';
import type { LifeApp } from './ctx.ts';
import { LAUGH, NOD, POINT, SPIN, TALK, TALK_LEFT, WARM, WIN, WRITE, playing } from './guest-motions.ts';
import { guestSpots, guestStrolls, type GuestSpot } from './guest-spots.ts';
import { conciergeSays, guestSays } from './lines.ts';
import type { NavGrid } from './nav.ts';
import { buildRound, type Round } from './rounds.ts';
import type { Speech } from './speech.ts';

/** Drawn live out to here, and at most so many at once. */
const LIVE: Record<Quality, { live: number; cap: number }> = { high: { live: 15, cap: 14 }, low: { live: 8, cap: 4 } };
/** A guest speaks to someone this near; then nobody does for so many seconds, and that one not for as long again. */
const HEAR_M = 1.9;
const QUIET_S = 40;
const ONCE_S = 300;
/** At a table, nobody stands this near the camera. */
const CLEAR_M = 2.4;
/** A seat a player leaves stays empty this long. */
const BACK_S = 25;
/** The concierge's prompt shows this near the desk's front, and the map opens this long after the greeting. */
const DESK_M = 1.5;
const OPEN_S = 1.1;
/** The piano's bench in the piano's own frame, and its top. */
const BENCH = { z: 1.22, top: 0.53 };

export interface GuestsDeps {
  root: THREE.Object3D;
  camera: THREE.Camera;
  characters: Characters;
  plan: FloorPlan;
  points: LifePoints;
  player: Player;
  interact: Interact;
  collider: Collider;
  grid: NavGrid;
  speech: Speech;
  /** Where a player sits at a machine, once its stools are measured (stations.ts seatWorld). */
  stool(station: string): { x: number; z: number; yaw: number; sit: number | null } | null;
  /** Who holds a floor seat, and the stations players are at. */
  holder(seat: string): number | null;
  playing(): ReadonlySet<string>;
  app(): LifeApp | null;
  /** The floor's map, opened by the concierge. */
  openMap(): void;
}

interface Guest {
  m: Member;
  spot: GuestSpot | null;
  /** Out on Low too. */
  core: boolean;
  /** Someone with a round to walk: how far behind the clock they've fallen, waiting for people. */
  round: { r: Round; offset: number; lag: number } | null;
  /** Not put out yet, or not back yet: until nobody would see them appear. `placed`: they've been out before. */
  waiting: boolean;
  placed: boolean;
  backAt: number;
  nextAct: number;
  spokeAt: number;
  rand: () => number;
  held: number;
}

export class Guests {
  crew: Crew | null = null;
  readonly list: Guest[] = [];
  /** Machines and floor seats a guest is at: not offered to players meanwhile. */
  private readonly stations = new Map<string, Guest>();
  private readonly seats = new Map<string, Guest>();
  private readonly groups = new Map<string, { of: Guest[]; turn: number; speaker: number }>();
  private concierge: Member | null = null;
  private pianist: Member | null = null;
  private readonly look = new THREE.Vector3();
  private clock = 0;
  private quietUntil = 0;
  private checkIn = 0;
  private lines = 0;
  private loading = false;
  private opening = 0;
  private greeted = -Infinity;
  private gone = false;
  private quality: Quality = 'high';
  private frustum = new THREE.Frustum();
  private readonly vp = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere(new THREE.Vector3(), 1.4);

  constructor(private readonly deps: GuestsDeps) {}

  /** Bring them in (once, with the floor up). `idle` waits for a quiet moment between one and the next. */
  async load(quality: Quality, idle: () => Promise<void>): Promise<void> {
    if (this.loading || this.gone) return;
    this.loading = true;
    this.quality = quality;
    const { plan, points, characters, collider } = this.deps;
    const crew = new Crew(characters, collider, [], { name: 'guests', seed: 2121, ...LIVE[quality] });
    const high = quality === 'high';
    const spots = guestSpots(plan, points).filter((s) => high || s.core);
    const strolls = guestStrolls(plan).filter((s) => high || s.core);
    // the clothes and faces first, one at a time: nothing here is in a hurry
    for (const look of [...spots.map((s) => s.look), ...strolls.map((s) => s.look)]) {
      if (characters.ready(look.body, look.outfit)) continue;
      await characters.load(look).catch(() => {});
      await idle();
      if (this.gone) return;
    }
    const add = (m: Member, spot: GuestSpot | null, core: boolean, round: Guest['round'], n: number): Guest => {
      m.gone = true;
      const g: Guest = { m, spot, core, round, waiting: true, placed: false, backAt: 0, nextAct: 2 + ((n * 37) % 50) / 10, spokeAt: -Infinity, rand: rng(n * 977 + 13), held: 0 };
      this.list.push(g);
      return g;
    };
    let n = 0;
    for (const s of spots) {
      const at = this.placeOf(s);
      if (!at) continue;
      const g = add(crew.add('guest', at.x, at.z, at.yaw, { look: s.look, ...at.opts }), s, s.core, null, n++);
      if ('seat' in s.at) this.seats.set(s.at.seat.id, g);
      if ('station' in s.at) this.stations.set(s.at.station, g);
      const group = this.groups.get(s.group) ?? { of: [], turn: -1, speaker: 0 };
      group.of.push(g);
      this.groups.set(s.group, group);
      if (n % 3 === 0) await idle();
    }
    for (const [i, s] of strolls.entries()) {
      const r = buildRound(this.deps.grid, s.stops.map(([x, z, face, dur]) => ({ x, z, face, dur, kind: 'serve' as const })), i);
      if (!r) continue;
      add(crew.add('guest', s.stops[0]![0], s.stops[0]![1], 0, { look: s.look }), null, s.core, { r, offset: i * 31, lag: 0 }, n++);
    }
    await idle();
    const desk = plan.furniture.find((f) => f.kind === 'concierge');
    if (desk) {
      const back = FURNITURE.concierge.d / 2 + 0.42;
      this.concierge = crew.add('concierge', desk.x - Math.sin(desk.yaw) * back, desk.z - Math.cos(desk.yaw) * back, desk.yaw);
    }
    const stage = plan.dressing.find((d) => d.kind === 'stage');
    if (stage?.kind === 'stage') {
      // (dressing.ts stands the piano here, its keys to the east)
      const at = { x: stage.x - 0.55 + BENCH.z, z: stage.z + stage.d / 2 - 1.25 };
      this.pianist = crew.add('pianist', at.x, at.z, -Math.PI / 2, { y: STAGE.h, sit: { top: BENCH.top, lap: false }, ghost: true });
    }
    for (const m of [this.concierge, this.pianist]) if (m) add(m, null, true, null, n++);
    this.deps.root.add(crew.group);
    await crew.load(idle);
    if (this.gone) {
      crew.dispose();
      return;
    }
    this.crew = crew;
    this.setQuality(this.quality);
    // (a glass in the hand is another model and a sip every little while: High only)
    if (high) for (const g of this.list) {
      if (!g.spot?.drink) continue;
      await idle();
      this.pour(g);
    }
  }

  /** On Low only the first of them are out, and fewer of those move (the rest come back with High). */
  setQuality(q: Quality): void {
    this.quality = q;
    if (this.crew) Object.assign(this.crew, LIVE[q]);
  }

  /** The ones on their feet, for the waiters to step round. */
  *walking(): Iterable<{ x: number; z: number }> {
    if (this.crew) for (const g of this.list) if (g.round && !g.m.gone) yield g.m;
  }

  /** Whether a guest is on this seat, or at this machine, now. */
  onSeat(id: string): boolean {
    const g = this.seats.get(id);
    return !!this.crew && !!g && !g.m.gone;
  }

  atStation(id: string): boolean {
    const g = this.stations.get(id);
    return !!this.crew && !!g && !g.m.gone;
  }

  /** "Ask the concierge" at the desk. */
  spots = (p: { x: number; z: number }): Spot[] => {
    const c = this.concierge;
    if (!this.crew || !c || c.gone) return [];
    const front = 1.35;
    const x = c.x + Math.sin(c.yaw) * front;
    const z = c.z + Math.cos(c.yaw) * front;
    const d = Math.max(0, Math.hypot(x - p.x, z - p.z) - 0.4);
    return d > DESK_M ? [] : [{ key: 'concierge', x: c.x, z: c.z, d, label: 'Ask the concierge · where to find things', use: () => this.ask() }];
  };

  update(dt: number, rooms: ReadonlySet<string> | null, sees: ((room: string, box: THREE.Box3) => boolean) | null, roomOf: (x: number, z: number) => string | null): void {
    const crew = this.crew;
    if (!crew) return;
    this.clock += dt;
    this.checkIn -= dt;
    if (this.checkIn <= 0) {
      this.checkIn = 0.2;
      this.makeWay(rooms, roomOf);
    }
    const now = serverNow() / 1000;
    const p = this.deps.player.position;
    for (const g of this.list) {
      if (g.round) this.walk(g, g.round, now, dt, p);
      if (g.m.gone || !g.m.shown) continue;
      g.nextAct -= dt;
      if (g.nextAct <= 0) this.act(g);
    }
    for (const [, s] of this.groups) if (s.of.length > 1) this.talk(s, now, p);
    this.pair(p, dt);
    this.speak(p);
    if (this.pianist) this.pianist.hold = playing(now % 10_000);
    crew.update(dt, this.deps.camera, rooms, sees, roomOf);
  }

  dispose(): void {
    this.gone = true;
    this.crew?.dispose();
  }

  // --- where they are -------------------------------------------------------------------------

  private placeOf(s: GuestSpot): { x: number; z: number; yaw: number; opts: MemberOptions } | null {
    if ('seat' in s.at) {
      const q = s.at.seat;
      return { x: q.x, z: q.z, yaw: q.yaw, opts: { sit: { top: q.top, lap: true }, ghost: true } };
    }
    if ('station' in s.at) {
      const q = this.deps.stool(s.at.station);
      return q && q.sit !== null ? { x: q.x, z: q.z, yaw: q.yaw, opts: { sit: { top: q.sit, lap: false }, ghost: true } } : null;
    }
    return { x: s.at.x, z: s.at.z, yaw: s.at.yaw, opts: {} };
  }

  /** Who's here and who isn't: a taken seat, a table's camera, and nobody appearing before your eyes. */
  private makeWay(rooms: ReadonlySet<string> | null, roomOf: (x: number, z: number) => string | null): void {
    const cam = this.deps.camera as THREE.PerspectiveCamera;
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const eye = cam.position;
    const seated = this.deps.interact.seated;
    const busy = this.deps.playing();
    for (const g of this.list) {
      if (this.quality === 'low' && !g.core) {
        g.m.gone = g.waiting = true;
        continue;
      }
      const at = g.spot?.at;
      const taken = at && 'seat' in at ? this.deps.holder(at.seat.id) !== null : at && 'station' in at ? busy.has(at.station) || seated?.id === at.station : false;
      if (taken) {
        g.m.gone = g.waiting = true;
        g.backAt = this.clock + BACK_S;
        continue;
      }
      // (sat at a table the camera leans in: whoever stands there is left out while it does)
      if (seated && !g.m.sit && Math.hypot(g.m.x - eye.x, g.m.z - eye.z) < CLEAR_M) {
        g.m.gone = g.waiting = true;
        continue;
      }
      if (!g.waiting || this.clock < g.backAt) continue;
      const room = roomOf(g.m.x, g.m.z);
      this.ball.center.set(g.m.x, g.m.y + 0.9, g.m.z);
      const seen = (!rooms || !room || rooms.has(room)) && this.frustum.intersectsSphere(this.ball);
      // (the first time they're there with the rest of the floor: behind the menu, or a moment after
      // you walk in; after that nobody appears where you'd see it)
      const me = this.deps.player;
      const near = Math.hypot(me.position.x - g.m.x, me.position.z - g.m.z);
      if (g.placed ? seen || near < 1 : me.isEnabled && near < 4) continue;
      g.waiting = g.m.gone = false;
      g.placed = true;
    }
  }

  private walk(g: Guest, w: NonNullable<Guest['round']>, now: number, dt: number, p: THREE.Vector3): void {
    const s = w.r.at(now + w.offset - w.lag);
    // someone in the way: wait a moment for them, then walk a little of the time back
    const ahead = { x: p.x - s.x, z: p.z - s.z };
    const d = Math.hypot(ahead.x, ahead.z);
    const blocked = s.speed > 0.05 && d < 1.05 && (ahead.x * Math.sin(s.heading) + ahead.z * Math.cos(s.heading)) / (d || 1) > 0.35 && w.lag < 20;
    if (blocked) w.lag += dt;
    else w.lag = Math.max(0, w.lag - dt * 0.1);
    g.m.x = s.x;
    g.m.z = s.z;
    g.m.yaw = s.heading;
    g.m.motion = blocked ? 0 : s.speed / WALK_CYCLE;
  }

  // --- what they do ---------------------------------------------------------------------------

  private act(g: Guest): void {
    const crew = this.crew!;
    const r = g.rand;
    switch (g.spot?.doing) {
      case 'play':
        crew.play(g.m, r() < 0.09 ? WIN : SPIN);
        g.nextAct = 4.5 + r() * 5;
        break;
      case 'write':
        crew.play(g.m, WRITE);
        g.nextAct = 9 + r() * 5;
        break;
      case 'look':
        if (r() < 0.3 && !g.held) crew.play(g.m, POINT);
        else if (r() < 0.5) crew.play(g.m, NOD);
        g.nextAct = 7 + r() * 9;
        break;
      default:
        // (the two by the yard's fire)
        if (g.spot?.room === 'yard') crew.play(g.m, WARM);
        g.nextAct = 8 + r() * 8;
    }
  }

  /** One of a group tells it for a few seconds, the others listen; then another does. */
  private talk(s: { of: Guest[]; turn: number; speaker: number }, now: number, p: THREE.Vector3): void {
    const crew = this.crew!;
    const talking = s.of[0]!.spot!.doing === 'talk';
    const turn = Math.floor(now / (talking ? 4.6 : 11) + s.of[0]!.m.x);
    const fresh = turn !== s.turn;
    if (fresh) {
      s.turn = turn;
      s.speaker = Math.abs(turn * 7 + (turn >> 2)) % s.of.length;
    }
    if (!talking) return;
    const one = s.of[s.speaker]!;
    s.of.forEach((g, i) => {
      if (g.m.gone || !g.m.shown) return;
      const other = g === one ? s.of[(i + 1 + (s.turn & 1 && s.of.length > 2 ? 1 : 0)) % s.of.length]! : one;
      // whoever comes up to them is looked at by the ones who aren't speaking (crew.ts does that by itself)
      const mind = g !== one && Math.hypot(p.x - g.m.x, p.z - g.m.z) < 2.2;
      g.m.look = mind || other.m.gone ? null : (g.m.look ?? new THREE.Vector3()).set(other.m.x, headOf(other.m), other.m.z);
      if (!fresh || crew.playing(g.m) > 0) return;
      if (g === one) {
        const list = g.held ? TALK_LEFT : TALK;
        crew.play(g.m, list[Math.floor(g.rand() * list.length)]!);
      } else if (g.rand() < 0.22) crew.play(g.m, LAUGH);
      else if (g.rand() < 0.5) crew.play(g.m, NOD);
    });
  }

  /** The concierge and you. */
  private pair(p: THREE.Vector3, dt: number): void {
    const c = this.concierge;
    if (!c) return;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    c.look = d < 6 ? this.look.set(p.x, 1.55, p.z) : null;
    if (d < 3.4 && this.clock - this.greeted > 240 && c.shown) {
      this.greeted = this.clock;
      this.crew!.play(c, 'greet');
    }
    if (this.opening > 0 && (this.opening -= dt) <= 0) this.deps.openMap();
  }

  private ask(): void {
    const c = this.concierge;
    if (!c || this.opening > 0) return;
    this.greeted = this.clock;
    this.crew!.play(c, 'greet');
    this.deps.speech.say(c.ch.root, conciergeSays(this.deps.app()?.name() ?? null, new Date().getHours(), this.lines++), 'Concierge');
    this.opening = OPEN_S;
  }

  /** Now and then one of them says a word to you as you come by. */
  private speak(p: THREE.Vector3): void {
    if (this.clock < this.quietUntil || !this.deps.player.isEnabled || this.deps.interact.seated) return;
    for (const g of this.list) {
      if (!g.spot || g.m.gone || !g.m.shown || this.clock - g.spokeAt < ONCE_S) continue;
      if (Math.hypot(p.x - g.m.x, p.z - g.m.z) > HEAR_M) continue;
      const line = guestSays(g.spot.room, g.spot.doing, this.lines++);
      if (!line) continue;
      g.spokeAt = this.clock;
      this.quietUntil = this.clock + QUIET_S;
      this.deps.speech.say(g.m.ch.root, line, 'Guest');
      return;
    }
  }

  /** Their drink, and the next one when it's gone. */
  private pour(g: Guest): void {
    const drink = g.spot?.drink;
    if (!drink || this.gone) return;
    g.held++;
    const until = serverNow() + HOLD_MS;
    g.m.ch.setLook({ ...g.spot!.look, held: { item: drink, order: `guest-${g.spot!.id}-${g.held}`, until } });
    setTimeout(() => this.pour(g), HOLD_MS + 4000);
  }
}

/** About where someone's eyes are. */
const headOf = (m: Member): number => m.y + (m.sit ? m.sit.top + 0.72 : 1.56 * m.scale);
