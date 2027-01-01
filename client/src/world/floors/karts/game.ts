// 2.2: The Speedway, driven. Walk up to a kart, press E, and it's yours: free laps, or a race of
// three against the house's drivers and whoever else lines up. You drive your own kart here
// (drive.ts) and the floor server hears where you are, times your laps and keeps the race; everyone
// else's karts are where it says they are, the house's where the clock says (shared/src/play/
// karts-house.ts). In the kart the walker has the same controls as in a car on the street: the keys
// or the stick drive, the mouse or a finger looks round (drive/look.ts).

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look as BodyLook } from '../../../../../shared/src/look.ts';
import { KARTS, KART_AT, RACE_LAPS, freshKarts, placings, racing, type KartState, type Racer } from '../../../../../shared/src/play/karts.ts';
import { HOUSE_DRIVERS, houseAt, houseFinish, quickWay, raceHome, type HousePose } from '../../../../../shared/src/play/karts-house.ts';
import { BAYS, TRACK, along, bayOf, outSpot, project, slotPose, trackPlace, wrapAngle, type On, type Place } from '../../../../../shared/src/play/karts-track.ts';
import type { PlayEvent, ScoreRow } from '../../../../../shared/src/play/protocol.ts';
import { byteToYaw } from '../../../net/presence.ts';
import { el } from '../../../ui/kit.ts';
import { isTyping, overlayCount } from '../../../ui/keyboard.ts';
import { held, isKey, modified, type KeyAction } from '../../../ui/keys.ts';
import { hdr } from '../../materials.ts';
import type { Person } from '../../characters.ts';
import type { Box, Collider } from '../../collision.ts';
import type { Spot } from '../../interact.ts';
import { CAM_LOW, LookAround, chaseOrbit, underRoof } from '../../drive/look.ts';
import { mph } from '../../drive/physics.ts';
import type { Game, Placed, PlayHost, Records } from '../../play/index.ts';
import { near } from '../../play/sounds.ts';
import { Stage } from '../../play/stage.ts';
import { own, type RecordWall } from '../common.ts';
import { LIME, LapBoard, ORANGE, WHITE, lapText, type BoardRow } from './art.ts';
import { KART, KART_HL, KART_HW, freshKart, pilot, stepKart, type KartDrive, type KartInput } from './drive.ts';
import { KartHud, ordinal } from './hud.ts';
import { KART_COLORS, type Fleet, type KartPose } from './kart.ts';
import { AtTheWheel, Helmeted } from './pose.ts';
import { HALL, TUNNEL, V } from './shape.ts';
import { KartSounds } from './sound.ts';

/** The house's drivers, in their colours. */
const HOUSE_LOOKS: BodyLook[] = [
  { v: 1, body: 'f', outfit: 'casual', skin: 2, hair: '#b5552b', top: '#ff5f14', bottom: '#17191e', shoes: '#e9edf2', height: 0.96 },
  { v: 1, body: 'm', outfit: 'casual', skin: 4, hair: '#17110e', top: '#a6ec1f', bottom: '#17191e', shoes: '#e9edf2' },
  { v: 1, body: 'm', outfit: 'casual', skin: 1, hair: '#3a2417', top: '#e9edf2', bottom: '#2a2d34', shoes: '#16181c', build: 1.05 },
];
const HOUSE_HELMETS = ['#ff5f14', '#a6ec1f', '#e9edf2'] as const;
/** What the kart holds down. */
const KEYS: readonly KeyAction[] = ['forward', 'back', 'left', 'right', 'jump'];
/** How near a kart you get in (m), and no answer from the floor in this long means no kart (ms). */
const REACH = 2.5;
const ANSWER_MS = 4000;
/** Other people's karts are heard of this much late (net/interp.ts): drawn that much further on along the track (s). */
const LATE = 0.28;
const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
/** From the line back to the last place on the grid, and a little. */
const NEAR_LINE = 25;

/** A kart as it's drawn, whoever drives it. */
interface Unit extends KartPose {
  v: number;
  /** Where it really was heard to be, last frame. */
  rx: number;
  rz: number;
  s: number;
  /** Who's in it: a player's id, -1 to -3 for the house's, 0 for nobody. */
  who: number;
  lean: number;
  dive: number;
  solid: Box | null;
  set: boolean;
}

interface Driver {
  wheel: AtTheWheel;
  helmet: Helmeted;
  body: Person | null;
}

interface Mine {
  n: number;
  k: KartDrive;
  /** When the lap being driven began as seen from here, or null. */
  lapAt: number | null;
  last: number | null;
  best: number | null;
  laps: number;
  /** Getting out: asked the floor at (performance ms). */
  leaving: number;
  /** The countdown's last number shown. */
  count: number;
  hop: number;
}

/** The start lights' spots, metres: the middles of ten lamps. */
type Lamps = readonly { x: number; y: number; z: number }[];

export class Karts implements Game {
  private s: KartState = freshKarts();
  private readonly units: Unit[];
  private readonly house: HousePose[] = HOUSE_DRIVERS.map(() => ({ x: 0, z: 0, yaw: 0, v: 0, bend: 0, on: 0, parked: true }));
  private readonly crew: (Person | null)[] = HOUSE_DRIVERS.map(() => null);
  private readonly drivers = new Map<number, Driver>();
  private readonly group = new THREE.Group();
  private readonly lamps: THREE.InstancedMesh;
  private lit = -2;
  private mine: Mine | null = null;
  private asked = 0;
  private after: { h: number; l: number } | null = null;
  private stage: Stage | null = null;
  private card: 'pick' | 'done' | null = null;
  private cardT = 0;
  private done: { at: number; show: number } | null = null;
  private hud: KartHud | null = null;
  private readonly keys = new Set<string>();
  private readonly look = new LookAround();
  private view: 'chase' | 'seat' = 'chase';
  private readonly cam = { yaw: 0, back: 0, far: 0, fov: 0, base: 0, set: false };
  private shake = 0;
  private readonly sounds: KartSounds;
  /** How far each racer has come since the lights (m), by id. */
  private readonly gone = new Map<number, { on: number; s: number }>();
  private raceAt = 0;
  private boardT = 0;
  private today: ScoreRow[] = [];
  private picked = { h: 3, l: 2 };
  private clock = 0;
  private readonly others: { x: number; z: number; yaw: number; v: number; yields: boolean }[] = [];
  private readonly input: KartInput = { throttle: 0, steer: 0, hand: false };

  constructor(
    private readonly host: PlayHost,
    parent: THREE.Group,
    private readonly col: Collider,
    private readonly fleet: Fleet,
    private readonly lap: LapBoard,
    private readonly wall: RecordWall,
    private readonly over: (x: number, z: number) => number,
    lamps: Lamps,
    private readonly stand: KartPose,
    readonly quality: Quality,
  ) {
    this.sounds = new KartSounds(host.sfx);
    this.group.name = 'karts:game';
    parent.add(this.group);
    this.units = Array.from({ length: KARTS + HOUSE_DRIVERS.length }, () => ({ x: 0, z: 0, yaw: 0, steer: 0, roll: 0, v: 0, rx: 0, rz: 0, s: 0, who: 0, lean: 0, dive: 0, solid: null, set: false }));
    const bulb = new THREE.CircleGeometry(0.092, quality === 'high' ? 20 : 12).rotateY(Math.PI);
    this.lamps = new THREE.InstancedMesh(bulb, own(new THREE.MeshBasicMaterial(), 'start-lights'), lamps.length);
    lamps.forEach((p, i) => this.lamps.setMatrixAt(i, _m.makeTranslation(p.x, p.y, p.z)));
    this.lamps.computeBoundingSphere();
    this.group.add(this.lamps);
    this.light(-1);
    addEventListener('keydown', this.onKey);
    addEventListener('keyup', this.onKey);
    addEventListener('blur', this.onBlur);
  }

  /** For the tests: the kart drives itself round the quick line, no faster than this (m/s). */
  auto: number | null = null;

  /** Your kart while you're in it. */
  get driving(): Readonly<KartDrive> | null {
    return this.mine?.k ?? null;
  }
  get state(): Readonly<KartState> {
    return this.s;
  }

  // --- what the server says ----------------------------------------------------------------------------------

  fits(at: string): boolean {
    return at === KART_AT;
  }

  set(_at: string, s: unknown | null): void {
    this.s = (s as KartState | null) ?? freshKarts();
    const me = this.s.p.some((p) => p.id === this.host.me);
    // (the page was loaded again, or the line came back: the floor still has you in a kart you've left)
    if (me && !this.mine) this.host.send(KART_AT, { k: 'out' });
    else if (!me && this.mine) this.away();
  }

  on(_at: string, id: number, ev: PlayEvent[], s: unknown): void {
    this.s = (s as KartState | null) ?? freshKarts();
    const me = this.host.me;
    for (const e of ev) {
      const who = e.id as number;
      if (e.k === 'take' && who === me) this.enter(e.n as number);
      else if (e.k === 'grid' && who === me) this.lineUp(e.slot as number);
      else if (e.k === 'race' && who !== me && this.mine) this.hud?.tell(`${this.host.name(who)} starts a race. Press R to join.`, 9);
      else if (e.k === 'lap') this.lapDone(who, e.ms as number, e.best as boolean);
      else if (e.k === 'home' && who === me) this.home();
      else if (e.k === 'out') this.drop(who);
    }
    if (id === me && !this.mine) this.asked = 0;
    this.boardT = 0;
  }

  records(r: Records): void {
    this.wall.hear(r);
    if (r.board === 'kart') this.today = r.today;
  }

  private lapDone(id: number, ms: number, best: boolean): void {
    this.wall.soon(1.5);
    const m = this.mine;
    if (id !== this.host.me || !m) return;
    m.last = ms;
    m.laps++;
    if (m.best === null || ms < m.best) m.best = ms;
    if (best && m.laps > 1) {
      this.host.sounds.chime(0.5);
      this.hud?.tell(`Your best lap: ${lapText(ms)}`);
    }
  }

  /** Home from a race: your place now, the card in a moment. */
  private home(): void {
    const r = this.s.race;
    if (!r) return;
    const list = placings(r, this.host.now(), HOUSE_DRIVERS.map((d) => d.name));
    const place = list.findIndex((p) => p.id === this.host.me) + 1;
    this.hud?.shout(place === 1 ? 'You win!' : ordinal(place), 'good', 2.4);
    this.host.sounds.chime(0.8, place <= 2);
    this.done = { at: r.at, show: 2.3 };
  }

  // --- in and out ------------------------------------------------------------------------------------------------

  spots(p: THREE.Vector3): Spot[] {
    if (this.asked && performance.now() - this.asked < ANSWER_MS) return [];
    let best = 0;
    let bd = REACH;
    for (let n = 1; n <= KARTS; n++) {
      if (this.units[n - 1]!.who || this.s.p.some((q) => q.n === n)) continue;
      const b = bayOf(n);
      const d = Math.hypot(p.x - b.x - 0.5, p.z - b.z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    if (!best) return [];
    const b = bayOf(best);
    return [{ key: `kart:${best}`, x: b.x, z: b.z, d: bd, label: `Drive kart ${best}`, use: () => this.pick(best) }];
  }

  /** The card: free laps or a race, and against whom. `n` is the kart to take, 0 if you're in one. */
  private pick(n: number): void {
    if (this.stage) return;
    const host = this.host;
    if (!this.mine) host.take(this);
    const stage = (this.stage = new Stage(host.ui, n ? `Kart ${n}` : 'The Speedway', () => this.shut(), 'Back'));
    this.card = 'pick';
    const now = host.now();
    const race = this.s.race;
    const on = racing(this.s, now);
    const joining = on && now < race!.at - 3000;
    stage.say(joining ? 'A race is about to start.' : on ? 'A race is on. You can drive laps meanwhile.' : n ? 'It’s free. Stay as long as you like.' : 'Three laps, from the lights.');
    const go = (h: number | null) => {
      this.shut(true);
      this.after = h === null ? null : { h, l: this.picked.l };
      if (n) {
        this.asked = performance.now();
        if (!host.send(KART_AT, { k: 'take', n })) this.asked = 0;
        else if (this.after) host.send(KART_AT, { k: 'race', h: this.after.h, l: this.after.l });
        if (!this.asked) host.free(this);
      } else if (this.after) host.send(KART_AT, { k: 'race', h: this.after.h, l: this.after.l });
    };
    if (!on) {
      stage.row.append(
        this.choice('House drivers', ['0', '1', '2', '3'], this.picked.h, (i) => (this.picked.h = i)),
        this.choice('How quick', LEVELS, this.picked.l - 1, (i) => (this.picked.l = i + 1)),
      );
    }
    if (n) stage.button('Free laps', 'KeyF', () => go(null), 'kart-go');
    if (!on || joining) stage.button(joining ? 'Join the race' : `Race: ${RACE_LAPS} laps`, 'KeyR', () => go(this.picked.h), 'primary kart-go');
  }

  /** A few words in a row, one of them chosen. */
  private choice(label: string, words: readonly string[], at: number, change: (i: number) => void): HTMLElement {
    const box = el('div', 'kart-pick');
    const row = el('div');
    row.setAttribute('role', 'radiogroup');
    row.setAttribute('aria-label', label);
    const all = words.map((w, i) => {
      const b = el('button', '', w);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(i === at));
      b.addEventListener('click', () => {
        for (const o of all) o.setAttribute('aria-checked', String(o === b));
        change(i);
        this.host.sounds.tick(0.6);
      });
      return b;
    });
    row.append(...all);
    box.append(el('span', '', label), row);
    return box;
  }

  /** The card away; `on`: something comes of it, so the walk isn't handed back yet. */
  private shut(on = false): void {
    this.stage?.close();
    this.stage = null;
    this.card = null;
    this.keys.clear();
    this.hud?.hide(false);
    if (!this.mine && !on) this.host.free(this);
  }

  private enter(n: number): void {
    const b = bayOf(n);
    this.asked = 0;
    const host = this.host;
    if (!this.mine) {
      host.take(this);
      host.player.drive((dx, dy) => this.look.add(dx, dy, this.view));
      this.hud = new KartHud(host.ui, { race: () => this.raceKey(), view: () => this.otherView(), out: () => this.getOut() });
      if (!this.after) this.hud.tell('Out of the pits, then the lights on the barriers show you round.', 6);
    }
    this.mine = { n, k: freshKart(b.x, b.z, b.yaw), lapAt: null, last: null, best: null, laps: 0, leaving: 0, count: 99, hop: 0 };
    this.after = null;
    this.place(0);
    this.ahead();
  }

  /** Onto the grid, and wait for the lights. */
  private lineUp(slot: number): void {
    const m = this.mine;
    if (!m) return;
    const g = slotPose(slot);
    m.k = freshKart(g.x, g.z, g.yaw);
    m.lapAt = null;
    m.count = 99;
    this.done = null;
    this.hud?.tell('You’re on the grid. Watch the lights.');
    this.place(0);
    this.ahead();
  }

  private ahead(): void {
    this.look.reset();
    this.cam.set = false;
  }

  /** E: back to the pits on foot (the floor puts you behind your kart's place). */
  private getOut(): void {
    const m = this.mine;
    if (!m || m.leaving) return;
    if (this.host.send(KART_AT, { k: 'out' })) m.leaving = performance.now();
    else this.away();
  }

  /** The floor moved you, or took you off: out of the kart at once. */
  quit(): void {
    this.stage?.close();
    this.stage = null;
    this.card = null;
    this.asked = 0;
    this.leave();
    this.host.free(this);
  }

  /** Out without the floor's word: where it would have put you. */
  private away(): void {
    const m = this.mine;
    if (!m) return;
    const o = outSpot(m.n);
    this.quit();
    this.host.player.spawn(o.x, o.z, o.yaw);
  }

  private leave(): void {
    if (!this.mine) return;
    this.mine = null;
    this.done = null;
    this.keys.clear();
    this.hud?.dispose();
    this.hud = null;
    this.sounds.stop();
    const host = this.host;
    host.player.drive(null);
    host.player.speed = 0;
    host.player.character.root.visible = true;
    this.drop(host.me);
    const cam = host.camera;
    if (this.cam.base) {
      cam.fov = this.cam.base;
      cam.updateProjectionMatrix();
    }
    this.cam.fov = this.cam.base = 0;
  }

  /** Nobody of that id drives any more: their body is their own again. */
  private drop(id: number): void {
    if (!this.drivers.delete(id)) return;
    const b = id > 0 ? this.host.body(id) : undefined;
    b?.hold(null);
    if (b) b.inKart = false;
  }

  left(): void {
    for (const id of [...this.drivers.keys()]) if (id > 0) this.drop(id);
    this.sounds.stop();
  }

  private raceKey(): void {
    if (!this.mine || this.stage) return;
    const r = this.s.race;
    const now = this.host.now();
    const me = r?.who.find((w) => w.id === this.host.me);
    if (racing(this.s, now) && me && !me.out && me.ms === null) {
      this.host.send(KART_AT, { k: 'quit' });
      this.hud?.tell('You’re out of the race. Drive on, or start another.');
    } else if (racing(this.s, now) && now < r!.at - 3000) this.host.send(KART_AT, { k: 'race' });
    else {
      this.hud?.hide(true);
      this.pick(0);
    }
  }

  private otherView(): void {
    this.view = this.view === 'chase' ? 'seat' : 'chase';
    this.ahead();
  }

  private readonly onBlur = () => this.keys.clear();
  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.mine || isTyping(e)) return;
    if (e.type === 'keyup') {
      this.keys.delete(e.code);
      return;
    }
    if (overlayCount() > 0 || modified(e)) return;
    if (KEYS.some((a) => isKey(e, a))) {
      this.keys.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (isKey(e, 'interact')) this.getOut();
    else if (isKey(e, 'carView')) this.otherView();
    else if (e.code === 'KeyR') this.raceKey();
    else return;
    e.preventDefault();
  };

  // --- every frame ---------------------------------------------------------------------------------------------------

  update(dt: number, now: number): void {
    this.clock += dt;
    this.wall.update(dt, this.host);
    this.heard(dt, now);
    if (this.mine) this.drive(Math.min(dt, 0.1), now);
    else {
      this.sounds.motor(0, null);
      this.sidestep();
    }
    this.run(now);
    this.draw(dt, now);
    this.lights(now);
    this.nearest();
    if ((this.boardT -= dt) <= 0) {
      this.boardT = 0.4;
      this.board(now);
      if (this.card === 'done') this.results(now);
    }
    if (this.stage) {
      this.stage.update(dt);
      if (this.card === 'pick' && !this.mine) this.admire(dt);
    }
    if (this.asked && !this.mine && performance.now() - this.asked > ANSWER_MS) {
      this.asked = 0;
      this.host.free(this);
    }
  }

  /** Where everyone else's karts are, and the ones nobody has. */
  private heard(dt: number, now: number): void {
    const me = this.host.me;
    for (let n = 1; n <= KARTS; n++) {
      const u = this.units[n - 1]!;
      let by = 0;
      for (const p of this.s.p) if (p.n === n) by = p.id;
      if (by === me && this.mine) {
        u.who = me;
        this.solid(u, false);
        continue;
      }
      const pose = by && by !== me ? (this.host.other(by)?.track?.at(now) ?? null) : null;
      const bay = bayOf(n);
      if (!pose) {
        u.who = 0;
        this.rest(u, bay);
        continue;
      }
      if (u.who !== by) u.set = false;
      u.who = by;
      this.solid(u, false);
      this.follow(u, pose.x / 100, pose.z / 100, byteToYaw(pose.r), dt);
    }
    for (let i = 0; i < HOUSE_DRIVERS.length; i++) {
      const h = houseAt(this.s, i, now, this.house[i]!);
      const u = this.units[KARTS + i]!;
      u.who = h.parked ? 0 : -1 - i;
      const jump = !u.set || Math.hypot(h.x - u.x, h.z - u.z) > 8;
      const was = u.v;
      u.roll += jump ? 0 : Math.hypot(h.x - u.x, h.z - u.z);
      u.x = h.x;
      u.z = h.z;
      u.yaw = h.yaw;
      u.v = h.v;
      u.steer += (Math.atan(KART.wheelbase * h.bend) * 1.15 - u.steer) * Math.min(1, dt * 12);
      this.weight(u, h.v * h.v * h.bend, jump || dt <= 0 ? 0 : (h.v - was) / dt, dt);
      u.set = true;
      this.solid(u, h.parked);
    }
  }

  private rest(u: Unit, at: { x: number; z: number; yaw: number }): void {
    u.x = at.x;
    u.z = at.z;
    u.yaw = at.yaw;
    u.v = u.steer = u.lean = u.dive = 0;
    u.set = false;
    this.solid(u, true);
  }

  /** Somebody else's kart: from where it was heard to be, on along the track by as long as that took to get here. */
  private follow(u: Unit, x: number, z: number, yaw: number, dt: number): void {
    const step = Math.hypot(x - u.rx, z - u.rz);
    const at = project(TRACK.line, x, z, u.set && step < 6 ? u.s : undefined, 10, _pl);
    if (!u.set || step > 8) {
      Object.assign(u, { rx: x, rz: z, v: 0, yaw, set: true });
    } else {
      const along = (x - u.rx) * Math.sin(yaw) + (z - u.rz) * Math.cos(yaw);
      const was = u.v;
      if (dt > 0) u.v += (Math.max(-5, Math.min(18, along / dt)) - u.v) * Math.min(1, dt * 7);
      u.roll += along;
      this.weight(u, 0, dt > 0 ? (u.v - was) / dt : 0, dt);
    }
    u.rx = x;
    u.rz = z;
    u.s = at.s;
    const on = Math.max(0, u.v) * LATE;
    let to = yaw;
    if (Math.abs(at.d) < TRACK.half + 0.2 && on > 0.05) {
      const a = along(TRACK.line, at.s, 0, _on).yaw;
      const p = along(TRACK.line, at.s + on, at.d, _on);
      u.x = p.x;
      u.z = p.z;
      to = yaw + wrapAngle(p.yaw - a);
    } else {
      u.x = x + Math.sin(yaw) * on;
      u.z = z + Math.cos(yaw) * on;
    }
    const turn = wrapAngle(to - u.yaw);
    const swing = turn * Math.min(1, dt * 12);
    u.yaw = wrapAngle(u.yaw + swing);
    const r = dt > 0 ? swing / dt : 0;
    const steer = Math.max(-0.5, Math.min(0.5, Math.atan((KART.wheelbase * r) / Math.max(2, u.v))));
    u.steer += (steer - u.steer) * Math.min(1, dt * 8);
    u.lean += (Math.max(-0.03, Math.min(0.03, u.v * r * 0.0022)) - u.lean) * Math.min(1, dt * 8);
  }

  /** How a kart leans out of a corner and dips its nose braking: a stiff frame, so not much. */
  private weight(u: Unit, side: number, ahead: number, dt: number): void {
    const k = Math.min(1, dt * 9);
    if (side) u.lean += (Math.max(-0.03, Math.min(0.03, side * 0.0022)) - u.lean) * k;
    u.dive += (Math.max(-0.02, Math.min(0.03, -ahead * 0.0024)) - u.dive) * k;
  }

  /** A kart nobody drives can be walked into. */
  private solid(u: Unit, on: boolean): void {
    if (on && !u.solid) u.solid = this.col.box(u.x, u.z, KART_HW * 2, KART_HL * 2, u.yaw, 0.7, { cam: false });
    else if (!on && u.solid) {
      this.col.remove(u.solid);
      u.solid = null;
    }
  }

  /** On foot in the pit lane: out of the way of a kart that comes by. */
  private sidestep(): void {
    const p = this.host.player;
    if (!p.isEnabled) return;
    for (const u of this.units) {
      if (!u.who || Math.abs(u.x - p.position.x) > 3 || Math.abs(u.z - p.position.z) > 3) continue;
      pushOut(u, p.position);
    }
  }

  private me(): Racer | null {
    const r = this.s.race;
    return r ? (r.who.find((w) => w.id === this.host.me && !w.out) ?? null) : null;
  }

  private drive(dt: number, now: number): void {
    const m = this.mine!;
    const k = m.k;
    const host = this.host;
    const r = this.s.race;
    const entry = this.me();
    // waiting for the lights, a card up, or driving
    const waiting = !!entry && !!r && !r.over && now < r.at;
    const keys = this.keys;
    const i = this.input;
    if (this.stage || m.leaving) {
      // (it drives itself while you read: slowly round if it was moving on the track, else it stops)
      const on = Math.abs(project(TRACK.line, k.x, k.z, k.s, 8, _pl).d) < TRACK.half;
      if (on && k.v > 1.5 && !m.leaving) pilot(k, quickWay, this.card === 'done' ? 8 : 5, 9, i);
      else {
        i.throttle = k.v > 0.3 ? -0.7 : 0;
        i.steer = 0;
      }
      i.hand = false;
    } else {
      i.throttle = (held(keys, 'forward') ? 1 : 0) - (held(keys, 'back') ? 1 : 0);
      i.steer = (held(keys, 'left') ? 1 : 0) - (held(keys, 'right') ? 1 : 0);
      const stick = host.player.stickInput;
      if (!i.throttle && !i.steer && stick) {
        // (a thumb up and to the side is flat out and steering, not half of each)
        i.throttle = Math.max(-1, Math.min(1, stick.y * 1.7));
        i.steer = -Math.max(-1, Math.min(1, stick.x * 1.25));
      }
      i.hand = held(keys, 'jump');
      if (overlayCount() > 0) i.throttle = i.hand ? 0 : Math.min(0, i.throttle);
    }
    if (this.auto !== null && !this.stage && !m.leaving) pilot(k, quickWay, this.auto, 11, i);
    if (waiting) {
      i.throttle = 0;
      i.hand = false;
    }
    // the other karts it can touch
    const others = this.others;
    others.length = 0;
    for (const u of this.units) {
      if (u === this.units[m.n - 1] || Math.abs(u.x - k.x) > 6 || Math.abs(u.z - k.z) > 6) continue;
      others.push({ x: u.x, z: u.z, yaw: u.yaw, v: u.v, yields: u.who > 0 });
    }
    const was = { x: k.x, z: k.z, s: k.s, v: k.v };
    const hit = stepKart(k, i, dt, others);
    if (hit.hard > 1.2) {
      this.sounds.knock(Math.min(1, hit.hard / 9));
      if (!host.calm && hit.hard > 2.5) this.shake = Math.min(0.3, 0.1 + hit.hard * 0.02);
    }
    const u = this.units[m.n - 1]!;
    u.roll += (k.x - was.x) * Math.sin(k.yaw) + (k.z - was.z) * Math.cos(k.yaw);
    u.steer = k.steer * KART.lock * (1 - 0.45 * Math.min(1, Math.abs(k.v) / KART.top));
    u.v = k.v;
    this.weight(u, k.v * k.r, dt > 0 ? (k.v - was.v) / dt : 0, dt);
    // over the line: a lap begins (the floor has the last word on how long it took)
    const on = Math.abs(project(TRACK.line, k.x, k.z, k.s, 8, _pl).d) < TRACK.half;
    if (on && was.s > TRACK.length - NEAR_LINE && k.s < NEAR_LINE && !waiting) m.lapAt = now;
    else if (!on) m.lapAt = null;
    const slide = Math.max(0, Math.abs(k.w) - 0.55) / 2.6 + (i.hand && Math.abs(k.v) > 4 ? 0.5 : 0) + (i.throttle < -0.5 && k.v > 9 ? 0.18 : 0);
    this.sounds.squeal(Math.min(1, slide));
    this.sounds.motor(0, Math.min(1, Math.abs(k.v) / KART.top), Math.max(0, i.throttle));
    this.place(dt);
    this.camera(dt, waiting);
    this.tellHud(dt, now, entry, waiting);
    if (m.leaving && performance.now() - m.leaving > ANSWER_MS) this.away();
    if (this.done && (this.done.show -= dt) <= 0 && !this.stage) this.finish();
  }

  /** Your kart's drawing, the walker (presence sends where that is) and your body go where the kart is. */
  private place(_dt: number): void {
    const m = this.mine!;
    const u = this.units[m.n - 1]!;
    const p = this.host.player;
    u.x = m.k.x;
    u.z = m.k.z;
    u.yaw = m.k.yaw;
    u.s = m.k.s;
    u.who = this.host.me;
    p.position.set(m.k.x, 0, m.k.z);
    p.heading = m.k.yaw;
    p.speed = Math.hypot(m.k.v, m.k.w);
    const ch = p.character as Person;
    ch.root.position.copy(p.position);
    ch.root.rotation.y = m.k.yaw;
    ch.setMotion(0);
    ch.root.visible = this.view === 'chase';
  }

  // --- the camera -----------------------------------------------------------------------------------------------------------

  private camera(dt: number, waiting: boolean): void {
    const m = this.mine!;
    const k = m.k;
    const calm = this.host.calm;
    const cam = this.host.camera;
    const c = this.cam;
    const fast = Math.min(1, Math.abs(k.v) / KART.top);
    this.look.update(dt, k.v, calm);
    // (a little wider the faster it goes)
    if (c.fov !== cam.fov) c.base = cam.fov;
    const fov = c.base + (calm ? 0 : 9 * fast * fast) + (this.view === 'seat' ? 8 : 0);
    if (Math.abs(fov - cam.fov) > 0.04) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    c.fov = cam.fov;
    if (this.view === 'seat') {
      const sin = Math.sin(k.yaw);
      const cos = Math.cos(k.yaw);
      cam.position.set(k.x - sin * 0.24, 0.93, k.z - cos * 0.24);
      const yaw = k.yaw + this.look.yaw + (calm ? 0 : k.steer * 0.1 * fast);
      const pitch = 0.1 + this.look.pitch;
      const flat = Math.cos(pitch);
      cam.lookAt(_w.set(Math.sin(yaw) * flat, -Math.sin(pitch), Math.cos(yaw) * flat).add(cam.position));
    } else {
      const back = 3.0 + 0.9 * fast;
      if (!c.set) {
        c.yaw = k.yaw;
        c.back = back;
      }
      // (behind the way it's going more than the way it points: a slide is seen from outside it)
      const way = k.v > 4 ? k.yaw + Math.atan2(k.w, k.v) * 0.5 : k.yaw;
      c.yaw += wrapAngle(way - c.yaw) * (1 - Math.exp(-dt * 7.5));
      c.back += (back - c.back) * (1 - Math.exp(-dt * 3));
      const pivot = 0.92;
      const from = { x: k.x, y: pivot, z: k.z };
      const high = chaseOrbit(c.yaw, this.look, c.back, pivot + 0.72, pivot);
      const o = underRoof(from, high, Math.min(this.over(from.x, from.z), this.over(from.x + high.dir.x * high.far, from.z + high.dir.z * high.far)));
      const room = Math.max(1.2, Math.min(o.far, this.col.raycast(from, o.dir, o.far + 0.3, 'boxes') - 0.3));
      if (!c.set) c.far = room;
      c.set = true;
      c.far = room < c.far ? room : c.far + (room - c.far) * (1 - Math.exp(-dt * 4));
      const pos = cam.position.set(from.x + o.dir.x * c.far, Math.max(CAM_LOW, from.y + o.dir.y * c.far), from.z + o.dir.z * c.far);
      // inside the hall, and inside the tunnel's walls while it's in there
      pos.x = Math.max(HALL.x0 + 0.25, pos.x);
      pos.z = Math.max(HALL.z0 + 0.25, Math.min(HALL.z1 - 0.25, pos.z));
      if (pos.x > TUNNEL.x0 - 0.3 && pos.x < TUNNEL.x1 + 0.3 && k.z > TUNNEL.z0) pos.z = Math.max(V(56.75), Math.min(V(64.25), pos.z));
      const reach = Math.hypot(pos.x - from.x, pos.z - from.z) + 3;
      // (waiting on the grid you see the lights over the line)
      cam.lookAt(_w.set(from.x + Math.sin(o.yaw) * 3, pivot - 0.12 + (waiting ? 0.75 : 0) + Math.tan(o.tilt) * reach, from.z + Math.cos(o.yaw) * 3));
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.22;
      cam.position.x += (Math.random() - 0.5) * this.shake * 0.16;
    }
  }

  /** Choosing: round to the kart's front, looking down on it. */
  private admire(dt: number): void {
    const spot = this.host.player.position;
    const cam = this.host.camera;
    const n = Math.max(1, Math.min(KARTS, Math.round((spot.z - BAYS.z0) / BAYS.pitch) + 1));
    const b = bayOf(n);
    const a = b.yaw - 0.95 + (this.host.calm ? 0 : Math.sin(this.clock * 0.25) * 0.12);
    const k = 1 - Math.exp(-dt * 3.2);
    _v.set(b.x + Math.sin(a) * 2.7, 1.35, b.z + Math.cos(a) * 2.7);
    cam.position.lerp(_v, k);
    _m.lookAt(cam.position, _w.set(b.x, cam.aspect < 1 ? 0.05 : 0.2, b.z), cam.up);
    cam.quaternion.slerp(_q.setFromRotationMatrix(_m), k);
  }

  // --- the race as it's seen from here ------------------------------------------------------------------------------------------

  /** How far everyone in the race has come. */
  private run(now: number): void {
    const r = this.s.race;
    if (!r) return;
    if (r.at !== this.raceAt) {
      this.raceAt = r.at;
      this.gone.clear();
    }
    const L = TRACK.length;
    for (const w of r.who) {
      const u = this.units[w.n - 1]!;
      if (w.out || u.who !== w.id) continue;
      let g = this.gone.get(w.id);
      if (!g) this.gone.set(w.id, (g = { on: slotPose(w.slot).s - L, s: slotPose(w.slot).s }));
      const at = trackPlace(u.x, u.z);
      let d = at.s - g.s;
      if (d > L / 2) d -= L;
      else if (d < -L / 2) d += L;
      g.s = at.s;
      if (now >= r.at - 500 || Math.abs(d) < 4) g.on += d;
      // (joined late, or a page just loaded: the floor's laps are the least it can be)
      if (g.on < (w.laps - 0.5) * L) g.on = w.laps * L + at.s;
    }
  }

  /** How far on racer `id` is, home ones first by when they got there. */
  private score(id: number, now: number): number {
    const r = this.s.race!;
    if (id < 0) {
      const ms = houseFinish(r, -1 - id);
      return now >= r.at + ms ? 1e7 - ms : now < r.at ? slotPose(-1 - id).s - TRACK.length : this.house[-1 - id]!.on;
    }
    const w = r.who.find((x) => x.id === id);
    return w?.ms != null ? 1e7 - w.ms : (this.gone.get(id)?.on ?? -99);
  }

  /** Your place among those still in it, and how many they are. */
  private standing(now: number): [place: number, of: number] {
    const r = this.s.race!;
    const mine = this.score(this.host.me, now);
    let place = 1;
    let of = r.house;
    for (let i = 0; i < r.house; i++) if (this.score(-1 - i, now) > mine) place++;
    for (const w of r.who) {
      if (w.out) continue;
      of++;
      if (w.id !== this.host.me && this.score(w.id, now) > mine) place++;
    }
    return [place, of];
  }

  private tellHud(dt: number, now: number, entry: Racer | null, waiting: boolean): void {
    const m = this.mine!;
    const hud = this.hud!;
    const r = this.s.race;
    const inRace = !!entry && !!r && (!r.over || entry.ms !== null) && now < r.at + 240_000;
    const live = inRace && entry.ms === null;
    if (waiting) {
      const left = Math.ceil((r!.at - now) / 1000);
      if (left !== m.count) {
        m.count = left;
        if (left <= 3) {
          hud.shout(String(left));
          this.host.sounds.light(0.5);
        } else if (left === 5 || left === 10) hud.tell(r!.who.length > 1 || this.s.p.length > 1 ? `Lights in ${left} seconds. Others can still join.` : `Lights in ${left} seconds.`, 3);
      }
    } else if (live && m.count > 0 && m.count < 99) {
      m.count = 0;
      hud.shout('Go!', 'go', 1);
      this.host.sounds.light(0.6, true);
    }
    const [place, of] = live ? this.standing(now) : [0, 0];
    hud.show({
      mph: mph(Math.abs(m.k.v)),
      k: Math.abs(m.k.v) / KART.top,
      lap: live ? `Lap ${Math.min(RACE_LAPS, entry.laps + 1)} of ${RACE_LAPS}` : m.lapAt === null ? 'To the line' : `Lap ${m.laps + 1}`,
      clock: waiting ? 0 : (m.lapAt ?? (live ? r!.at : null)) === null ? null : now - (m.lapAt ?? r!.at),
      last: m.last,
      best: m.best,
      place,
      of,
      race: live ? 'Leave race' : 'Race',
    });
    hud.update(dt);
  }

  // --- what came of it --------------------------------------------------------------------------------------------------------------

  private finish(): void {
    const host = this.host;
    this.done = null;
    if (!this.mine || !this.s.race) return;
    this.hud?.hide(true);
    const stage = (this.stage = new Stage(host.ui, 'Race over', () => this.shut(), 'Close'));
    this.card = 'done';
    stage.button('Race again', 'KeyR', () => {
      this.shut();
      host.send(KART_AT, { k: 'race', h: this.picked.h, l: this.picked.l });
    }, 'primary kart-go');
    stage.button('Free laps', 'KeyF', () => this.shut(), 'kart-go');
    stage.button('Get out', 'KeyE', () => {
      this.shut();
      this.getOut();
    }, 'kart-go');
    this.results(host.now());
  }

  private cardWas = '';
  private results(now: number): void {
    const r = this.s.race;
    const stage = this.stage;
    if (!r || !stage) return;
    const list = placings(r, now, HOUSE_DRIVERS.map((d) => d.name));
    // (who's still driving stands in the order they're in)
    const live = list.filter((p) => p.ms === null && !p.out).sort((a, b) => this.score(b.id, now) - this.score(a.id, now));
    let i = 0;
    const order = list.map((p) => (p.ms === null && !p.out ? live[i++]! : p));
    const key = JSON.stringify(order);
    if (stage.top.firstChild && key === this.cardWas) return;
    this.cardWas = key;
    const card = el('div', 'kart-card panel');
    const place = order.findIndex((p) => p.id === this.host.me) + 1;
    card.append(el('h3', '', place === 1 ? 'You win!' : `You came ${ordinal(place)}`));
    const t = el('table');
    order.forEach((p, k) => {
      const row = el('tr', p.id === this.host.me ? 'you' : '');
      row.append(el('td', '', p.out ? '–' : ordinal(k + 1)), el('td', '', p.id === this.host.me ? 'You' : p.name), el('td', '', p.ms !== null ? lapText(p.ms) : p.out ? 'Out' : 'Still driving'));
      t.append(row);
    });
    card.append(t);
    stage.top.replaceChildren(card);
    const best = r.who.find((w) => w.id === this.host.me)?.best;
    stage.say(best != null ? `Your best lap: ${lapText(best)}` : '');
  }

  /** The board over the line: the race, or everyone's laps, or what there is to do. */
  private board(now: number): void {
    const r = this.s.race;
    const tint = (n: number) => KART_COLORS[n - 1] ?? WHITE;
    if (r && (racing(this.s, now) || now < raceHome(r) - 20_000) && r.who.some((w) => !w.out)) {
      const L = TRACK.length;
      const rows = [
        ...Array.from({ length: r.house }, (_, i) => ({ id: -1 - i, name: HOUSE_DRIVERS[i]!.name, n: HOUSE_DRIVERS[i]!.n })),
        ...r.who.filter((w) => !w.out).map((w) => ({ id: w.id, name: w.name, n: w.n })),
      ].map((x) => ({ ...x, k: this.score(x.id, now) })).sort((a, b) => b.k - a.k);
      this.lap.draw('RACE', now < r.at ? `Lights in ${Math.ceil((r.at - now) / 1000)}` : `${RACE_LAPS} laps`, rows.map((x, i): BoardRow => ({
        place: i + 1,
        name: x.name,
        text: x.k > 1e6 ? lapText(1e7 - x.k) : now < r.at ? 'Ready' : `Lap ${Math.max(1, Math.min(RACE_LAPS, Math.floor(x.k / L) + 1))}`,
        tint: x.id < 0 ? HOUSE_HELMETS[-1 - x.id]! : tint(x.n),
        you: x.id === this.host.me,
      })));
      return;
    }
    if (this.s.p.length) {
      const rows = [...this.s.p].sort((a, b) => (a.best ?? 1e9) - (b.best ?? 1e9));
      this.lap.draw('LAP TIMES', 'Free laps', rows.map((p, i): BoardRow => ({ place: p.best === null ? 0 : i + 1, name: p.name, text: p.best === null ? 'Out lap' : lapText(p.best), tint: tint(p.n), you: p.id === this.host.me })));
      return;
    }
    if (this.today.length) {
      this.lap.draw('TODAY', 'Fastest laps', this.today.slice(0, 4).map((x, i): BoardRow => ({ place: i + 1, name: x.name, text: lapText(x.v), tint: i ? WHITE : LIME })));
      return;
    }
    this.lap.draw('THE SPEEDWAY', 'Free to drive', [
      { place: 0, name: 'Walk up to a kart', text: 'Press E', tint: LIME },
      { place: 0, name: 'Free laps, as many as you like', text: 'Any time', tint: WHITE },
      { place: 0, name: 'Race Roxy, Dash and Otis', text: `${RACE_LAPS} laps`, tint: ORANGE },
    ]);
  }

  /** The gantry: a pair of red lamps a second, all out (green for a moment) when it starts. */
  private lights(now: number): void {
    const r = this.s.race;
    const left = r && !r.over ? r.at - now : 1e9;
    this.light(left < -2500 || left > 5000 ? -1 : left <= 0 ? 9 : Math.min(5, 5 - Math.floor(left / 1000)));
  }
  private light(n: number): void {
    if (n === this.lit) return;
    this.lit = n;
    const count = this.lamps.count;
    for (let i = 0; i < count; i++) this.lamps.setColorAt(i, n === 9 ? GREEN : i % (count / 2) < n ? RED : DIM);
    this.lamps.instanceColor!.needsUpdate = true;
  }

  // --- drawing ---------------------------------------------------------------------------------------------------------------------------

  private driver(id: number): Driver {
    let d = this.drivers.get(id);
    if (!d) this.drivers.set(id, (d = { wheel: new AtTheWheel(), helmet: new Helmeted(), body: null }));
    return d;
  }

  private draw(dt: number, now: number): void {
    const fleet = this.fleet;
    const eye = this.host.camera.position;
    const seated = this.mine && this.view === 'seat' ? this.host.me : 0;
    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i]!;
      fleet.put(i, u);
      if (!u.who) {
        if (i >= KARTS) this.crewAway(i - KARTS);
        continue;
      }
      const d = this.driver(u.who);
      const side = -u.lean / 0.0022;
      if (u.who < 0) {
        const k = -1 - u.who;
        let b = this.crew[k]!;
        if (!b) {
          b = this.crew[k] = this.host.characters.create(HOUSE_LOOKS[k]!, `${HOUSE_DRIVERS[k]!.name} (bot)`) as Person;
          b.inKart = true;
          this.group.add(b.root);
        }
        d.body = b;
        b.root.visible = true;
        b.root.position.set(u.x, 0, u.z);
        b.root.rotation.y = u.yaw;
        b.setMotion(0);
        b.hold(d.wheel.turn(u.steer, side), 0.01);
        // (far off, a body that sits still needn't be worked out every frame)
        if (Math.hypot(u.x - eye.x, u.z - eye.z) < 26 || (Math.floor(now / 50) + k) % 3 === 0) b.update(dt);
      } else {
        const b = this.host.body(u.who);
        d.body = b ?? null;
        if (b) {
          b.inKart = true;
          b.hold(d.wheel.turn(u.steer, side), 0.01);
          if (u.who !== this.host.me) {
            b.root.position.set(u.x, 0, u.z);
            b.root.rotation.y = u.yaw;
          }
        }
      }
      if (!d.body || u.who === seated || !d.body.root.visible) continue;
      const at = d.helmet.matrix(d.body, now, _m);
      if (at) fleet.helmet(at, _c.set(u.who < 0 ? HOUSE_HELMETS[-1 - u.who]! : KART_COLORS[i]!));
    }
    fleet.put(this.units.length, this.stand);
    fleet.flush();
  }

  private crewAway(k: number): void {
    const b = this.crew[k];
    if (b) b.root.visible = false;
  }

  /** The nearest kart that isn't yours is heard. */
  private nearest(): void {
    const eye = this.host.camera.position;
    let best = 30;
    let by: Unit | null = null;
    for (const u of this.units) {
      if (!u.who || (this.mine && u.who === this.host.me) || u.v < 0.5) continue;
      const d = Math.hypot(u.x - eye.x, u.z - eye.z);
      if (d < best) {
        best = d;
        by = u;
      }
    }
    if (by) this.sounds.motor(1, Math.min(1, by.v / KART.top), 0.4, near(best, 7) * 0.8);
    else this.sounds.motor(1, null);
  }

  placed(id: number): Placed | null {
    for (let i = 0; i < KARTS; i++) {
      const u = this.units[i]!;
      if (u.who !== id || !u.set) continue;
      _at.x = u.x;
      _at.z = u.z;
      _at.yaw = u.yaw;
      return _at;
    }
    return null;
  }

  dispose(): void {
    this.stage?.close();
    this.leave();
    removeEventListener('keydown', this.onKey);
    removeEventListener('keyup', this.onKey);
    removeEventListener('blur', this.onBlur);
    for (const b of this.crew) b?.dispose();
    this.sounds.stop();
    this.lamps.dispose();
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _c = new THREE.Color();
const _pl: Place = { s: 0, d: 0 };
const _on: On = { x: 0, z: 0, yaw: 0, bend: 0 };
const _at: Placed = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const RED = hdr('#ff2414', 3.6);
const GREEN = hdr('#4dff3a', 3);
const DIM = new THREE.Color('#2a0a08');

/** Push a walker (radius 0.32) at `p` out of a kart's footprint, by the shortest way (as the street's cars do: city/index.ts). */
function pushOut(u: { x: number; z: number; yaw: number }, p: { x: number; z: number }): void {
  const fx = Math.sin(u.yaw);
  const fz = Math.cos(u.yaw);
  const dx = p.x - u.x;
  const dz = p.z - u.z;
  const ahead = dx * fx + dz * fz;
  const side = dx * fz - dz * fx;
  const ea = KART_HL + 0.32 - Math.abs(ahead);
  const es = KART_HW + 0.32 - Math.abs(side);
  if (ea <= 0 || es <= 0) return;
  const k = ea < es ? Math.sign(ahead || 1) * ea : Math.sign(side || 1) * es;
  p.x += (ea < es ? fx : fz) * k;
  p.z += (ea < es ? fz : -fx) * k;
}
