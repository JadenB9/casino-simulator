// The city beyond the casino floor: the elevators and the places they go (the ground floor with the
// valet and the street, the roof terrace, the apartments, and the floors to play on: world/floors/),
// and the switching between them.
//
// The world is one scene; the casino, the ground floor and the roof are patches of it far apart
// (shared/src/zones.ts). Only the zone you're in is drawn: the casino's pieces are hidden while
// you're elsewhere, and the other zones are built the first time you go there and hidden when you
// leave. Other players in another zone aren't drawn either. You move between zones only by the
// server's word (`tp`: the elevator, or the law taking you to jail and letting you out). README.md
// here has the rest.

import * as THREE from 'three';
import { atOnce, breath, firstUse, SLICE_MS, type Making } from '../../render/slices.ts';
import { shadersAhead } from '../../render/ready.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { Sfx } from '../../audio/sfx.ts';
import type { Batch } from '../batch.ts';
import type { GlowMerge, Lighting } from '../lighting.ts';
import type { Mats } from '../materials.ts';
import type { Collider } from '../collision.ts';
import type { Player } from '../player.ts';
import type { Interact, Spot } from '../interact.ts';
import type { Seatable } from '../life-points.ts';
import type { AptInfo, FloorClientMsg, FloorServerMsg } from '../../../../shared/src/protocol.ts';
import { LIFTS, floorOf } from '../../../../shared/src/lifts.ts';
import { ZONES, zoneOf, type ZoneId } from '../../../../shared/src/zones.ts';
import { calm } from '../../app/comfort.ts';
import { toast } from '../../ui/kit.ts';
import { panelTexture, type Bank } from './bank.ts';
import { EntranceLift, type Doorway } from './entrance.ts';
import { defineCityMats } from './kit.ts';
import { buildGround } from './ground.ts';
import { buildRoof, SUN_DIR } from './roof.ts';
import { Dissolve, freePlace, openPanel, ridePose, type PanelHandle } from './ride.ts';
import { LiftSounds } from './sound.ts';
import { letGo } from './letgo.ts';
import { displayAt, displayGoing, glassAt, pressed } from './liftface.ts';
import { FAST, STOREY, Travel } from './travel.ts';
import type { StreetLamps } from './lamps.ts';
import type { ZoneBuild, ZoneSky } from './zone.ts';
import { lampsOff } from './street/lamplight.ts';
import { captureStreet } from './street/mirror.ts';
import type { Knock, RoadCar, Traffic } from './parking.ts';
import { buildHome, type HomeBuild, type HomeInterior } from '../home/zone.ts';
import type { ZonePlan } from './map.ts';
import type { CharacterFactory } from '../contract.ts';
import type { Person } from '../characters.ts';
import type { FloorLife } from '../life/index.ts';
import { PlayFloor, PlayHost, type Seen } from '../play/index.ts';

export { LIFTS } from '../../../../shared/src/lifts.ts';
export { GROUND, ROOF, VALET_STAND, PICKUP, ENTRANCES, stalls } from './plan.ts';

/** What the floor socket gives the city (FloorLink has all of it). */
export interface CityLink {
  send(msg: FloorClientMsg): boolean;
  subscribe(fn: (msg: FloorServerMsg) => void): () => void;
  readonly players: ReadonlyMap<number, Seen & { last: { x: number; z: number } | null; info?: { apt?: number | null; name?: string } }>;
  readonly you?: { id: number; apt?: number | null } | null;
}

export interface CityDeps {
  /** Where the zones go (the floor's root). */
  root: THREE.Object3D;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  mats: Mats;
  col: Collider;
  quality: Quality;
  /** The lobby's street doorway (the floor plan's `door`): the casino's elevator. */
  door: Doorway;
  ui: HTMLElement;
  sfx?: Sfx;
}

/** What the city needs of the floor once it's all built. */
export interface CityFloor {
  player: Player;
  characters: CharacterFactory;
  /** Another player's body, if it is drawn. */
  character(id: number): Person | undefined;
  interact: Interact;
  /** The light rig: out of the casino the zone's light replaces the rooms'. */
  lighting: Lighting;
  /** The casino's life: its menus and your hand, its staff's way of speaking. */
  life: FloorLife;
  /** The casino's own pieces, hidden while you're in another zone. */
  casino: THREE.Object3D[];
  /** Sit-anywhere: more seats (a zone's, once it's built), and getting up (the server moved you). */
  addSeats(seats: Seatable[]): void;
  /** 2.2: the seats whose ids start with `prefix` are these now (an apartment's, as it's furnished). */
  swapSeats(prefix: string, seats: readonly Seatable[]): void;
  standUp(): void;
  /** At a table (the elevator won't go, and a move from the server waits for the app). */
  seated(): boolean;
}

/** 2.2: a ride, all of it in the car: the doors shut, it travels (the floors change on the way), they open. */
interface Ride {
  phase: 'closing' | 'moving' | 'opening';
  from: ZoneId;
  to: ZoneId;
  car: number;
  /** Seconds in this phase. */
  t: number;
  /** You and the camera ease to your places in the car from where they were (0-1). */
  settled: number;
  was: { x: number; z: number; yaw: number; cam: THREE.Vector3; look: THREE.Quaternion };
  travel: Travel;
  hum: ReturnType<LiftSounds['hum']>;
  asked: boolean;
  tp: { x: number; z: number; r: number } | null;
  ready: boolean;
  placed: boolean;
  /** Which of the car's places is yours (someone may be in it already). */
  place: number;
}

/** Easing to your place in the car; the camera easing back behind you after the doors open (s). */
const SETTLE_S = 0.8;
const BACK_S = 0.95;
/** Your hands are your own again this long after the doors start to open. */
const FREE_S = 0.35;
const ease = (k: number) => k * k * (3 - 2 * k);
/** Your eyes' height, standing in the car (through your own eyes). */
const EYES_Y = 1.62;
const _at = { x: 0, z: 0 };
const _to = new THREE.Vector3();
const _turn = new THREE.Quaternion();
/** (a camera's way of looking: an Object3D's own is the other way round) */
const _look = new THREE.PerspectiveCamera();

/** The zones' own light while you're out there: the hemisphere's sky, ground and strength, and the sun. */
const LIGHT: Partial<Record<ZoneId, { outside: ZoneSky; inside: ZoneSky }>> = {
  ground: {
    outside: { sky: new THREE.Color('#34446e'), ground: new THREE.Color('#4a3422'), k: 0.78, sun: new THREE.Color('#8ea4d8'), sunK: 0.22, dir: new THREE.Vector3(0.35, 0.62, -0.7) },
    inside: { sky: new THREE.Color('#ffe6c8'), ground: new THREE.Color('#a07c5a'), k: 1.25, sun: new THREE.Color('#ffe2be'), sunK: 0.75, dir: new THREE.Vector3(-0.4, 0.8, 0.5) },
  },
  roof: {
    outside: { sky: new THREE.Color('#ffc8a4'), ground: new THREE.Color('#5a3a4a'), k: 1.3, sun: new THREE.Color('#ffa860'), sunK: 1.7, dir: SUN_DIR },
    inside: { sky: new THREE.Color('#ffc8a4'), ground: new THREE.Color('#5a3a4a'), k: 1.3, sun: new THREE.Color('#ffa860'), sunK: 1.7, dir: SUN_DIR },
  },
  // v7: the apartment at night: warm lamps inside, the city's blue on the terrace
  home: {
    outside: { sky: new THREE.Color('#4a5a88'), ground: new THREE.Color('#2a2030'), k: 1.1, sun: new THREE.Color('#9fb0e0'), sunK: 0.35, dir: new THREE.Vector3(0.4, 0.7, 0.5) },
    inside: { sky: new THREE.Color('#ffe8cc'), ground: new THREE.Color('#8a6448'), k: 1.25, sun: new THREE.Color('#ffdcb4'), sunK: 0.7, dir: new THREE.Vector3(-0.3, 0.8, 0.4) },
  },
};

/** Far enough to see the skyline from the roof; the casino keeps the engine's own. */
const FAR_AWAY = 700;

/** Longer than this for a zone's own pictures (ms) and you arrive without them; they come in as they load. */
const LOAD_WAIT = 9000;

/** Standing this near a car's doorway (m), outside it, offers "Call the elevator". */
const CALL_REACH = 2.4;

export class City {
  zone: ZoneId = 'casino';
  /** The casino's elevator, in the lobby's doorway (entrance.ts). */
  readonly casinoBank: EntranceLift;
  private readonly zones = new Map<ZoneId, ZoneBuild>();
  private readonly preparing = new Map<ZoneId, Promise<void>>();
  /** Each zone's own pictures and pieces on their way, and the zones whose reflections are taken. */
  private readonly loading = new Map<ZoneId, Promise<void>>();
  private readonly mirrored = new Set<ZoneId>();
  private readonly compiled = new Set<ZoneId>();
  private readonly ceilings = new Set<(x: number, z: number) => number | null>();
  private readonly guests = new Map<ZoneId, THREE.Object3D[]>();
  /** Floors half built (`buildGently`). */
  private readonly making = new Map<ZoneId, { steps: Making<ZoneBuild>; quality: Quality }>();
  /** 2.2: the floors to play on, fetched once the casino is up (or for the first ride there). */
  private floors: typeof import('../floors/index.ts') | null = null;
  private floorsOn: Promise<void> | null = null;
  /** 2.2: what there is to play where you are, and who is playing it. */
  play: PlayFloor | null = null;
  private floor: CityFloor | null = null;
  private link: CityLink | null = null;
  private offLink: (() => void) | null = null;
  private ride: Ride | null = null;
  private panel: PanelHandle | null = null;
  private readonly sounds: LiftSounds;
  private readonly nearFar: number;
  private quality: Quality;
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly body = new THREE.Box3();
  private readonly people: { x: number; z: number }[] = [];
  /** The light rig as the casino set it, to give back. */
  private sunWas: { color: THREE.Color; pos: THREE.Vector3 } | null = null;
  private lightMix = 0;
  private lightSide: 'inside' | 'outside' = 'outside';
  private readonly hemiTo = { sky: new THREE.Color(), ground: new THREE.Color() };
  /**
   * The app's way off a table (cashing out through the table's session). A move from the server
   * while you sit at one (the law's) stands you up with it, once you're placed.
   */
  leaveTable: (() => void) | null = null;
  /** Tests and the e2e script: what happened with the last ride. */
  lastRide: { to: ZoneId; ok: boolean; msg?: string } | null = null;
  /** v7: the cars being driven on the ground floor (world/drive/ keeps it): the traffic brakes for them. */
  roadCars: readonly RoadCar[] = [];
  /** The valet's cars on their way to the curb or back to the lot (world/cars/ keeps it). */
  valetCars: readonly RoadCar[] = [];
  /** v7: whether the walker is on foot (not driving): only then can a car knock them down. */
  onFoot: () => boolean = () => true;
  /** v7: a car knocked the walker down (the sound, a word). */
  onKnock: ((k: Knock) => void) | null = null;
  /** v7: the traffic crashed into a driven car, and a horn out on the street. */
  onCrash: ((speed: number) => void) | null = null;
  onHorn: ((at: { x: number; z: number }) => void) | null = null;

  constructor(
    private readonly deps: CityDeps,
    batch: Batch,
    glow: GlowMerge,
  ) {
    defineCityMats(deps.mats);
    this.quality = deps.quality;
    this.sounds = new LiftSounds(deps.sfx);
    this.nearFar = deps.camera.far;
    // the casino's elevator stands in the lobby's doorway: its pieces go in with the lobby's
    // (drawn and hidden with the room, no draw calls of their own)
    const room = batch.room;
    const glowRoom = glow.room;
    batch.room = 'lobby';
    glow.room = 'lobby';
    this.casinoBank = new EntranceLift(LIFTS.casino, deps.door, batch, glow, deps.mats, deps.col, panelTexture('casino'));
    this.atFloor('casino');
    batch.room = room;
    glow.room = glowRoom;
    deps.root.add(this.casinoBank.group);
    this.hearDoors(this.casinoBank);
  }

  /** The floor's walker, prompts and seats, once they exist. */
  attach(floor: CityFloor): void {
    this.floor = floor;
    this.sunWas = { color: floor.lighting.sun.color.clone(), pos: floor.lighting.sun.position.clone() };
    floor.interact.spots((p) => this.spots(p));
    floor.player.ground = (x, z) => this.groundAt(x, z);
    floor.player.doorway = (p, v, dt) => this.bank.lineUp(p, v, dt);
    const send = (m: FloorClientMsg) => this.link?.send(m) ?? false;
    const host = new PlayHost({
      player: floor.player,
      camera: this.deps.camera,
      ui: this.deps.ui,
      sfx: this.deps.sfx,
      characters: floor.characters,
      send,
      me: () => this.link?.you?.id ?? 0,
      character: (id) => floor.character(id),
      others: () => this.link?.players,
      nameOf: (id) => (id === this.link?.you?.id ? 'You' : (this.link?.players.get(id)?.info?.name ?? 'Someone')),
      link: () => this.link !== null,
      app: () => floor.life.app,
      say: (root, text, role) => void floor.life.speech.say(root, text, role),
    });
    const play = new PlayFloor(host, send);
    this.play = play;
    floor.life.elsewhere = (o) => this.zone !== 'casino' && play.serve(o);
    floor.interact.spots((p) => (this.ride || this.panel ? [] : play.spots(p)));
    // the floors to play on come quietly once the casino's own things are in
    setTimeout(() => void this.fetchFloors(), 8000);
  }

  /** 2.2: the code of the floors to play on. */
  private fetchFloors(): Promise<void> {
    return (this.floorsOn ??= import('../floors/index.ts').then(
      (m) => void (this.floors = m),
      (err) => {
        this.floorsOn = null;
        throw err;
      },
    ));
  }

  /** Whether a zone can be built right now, without waiting for its code. */
  private canBuild(zone: ZoneId): boolean {
    return zone === 'casino' || zone === 'ground' || zone === 'roof' || zone === 'home' || this.floors !== null;
  }

  /** 2.2: how high the ground is under a point (a pool's bottom). */
  groundAt(x: number, z: number): number {
    return this.zones.get(this.zone)?.groundAt?.(x, z) ?? 0;
  }

  /** 2.2: the plan of the floor you're on, if it brings its own. */
  get planHere(): ZonePlan | undefined {
    return this.zones.get(this.zone)?.plan;
  }

  /** The floor socket: rides go through it, and the server's moves (`tp`) come back on it. */
  useLink(link: CityLink | null): void {
    this.offLink?.();
    this.offLink = null;
    this.link = link;
    this.play?.arrived(this.zone);
    if (!link) return;
    this.offLink = link.subscribe((m) => {
      this.play?.hear(m);
      if (m.t === 'tp') this.moved(m.x / 100, m.z / 100, m.r);
      else if (m.t === 'lift.no') this.refused(m.msg);
      // v7.1: the apartment you're in (on arrival, and whenever its owner changes it)
      else if (m.t === 'apt' && [this.aptWanted, this.apt?.id, this.link?.you?.apt].includes(m.apt.id)) this.apt = m.apt;
      else if (m.t === 'apts') this.onApts?.(m.list);
    });
  }

  /** The casino elevator's signs (behind the loading screen). */
  load(): void {
    this.casinoBank.load();
  }

  /** The bank in the zone you're in. */
  get bank(): Bank {
    return this.zone === 'casino' ? this.casinoBank : this.zones.get(this.zone)!.bank;
  }

  /** True from choosing a floor until the doors have opened on it. */
  get riding(): boolean {
    return this.ride !== null;
  }

  /** The ceiling over a point in the city (a car's, the canopies'), or null for the floor's own. */
  ceilingAt(x: number, z: number): number | null {
    const zone = zoneOf(x * 100, z * 100);
    if (!zone) return null;
    const bank = zone === 'casino' ? this.casinoBank : this.zones.get(zone)?.bank;
    if (bank && bank.carAt(x, z, 0.02) >= 0) return bank.ceiling;
    for (const fn of this.ceilings) {
      const c = fn(x, z);
      if (c !== null) return c;
    }
    if (zone === 'casino') return null;
    return this.zones.get(zone)?.ceilingAt(x, z) ?? 6;
  }

  /**
   * Whether someone at (x, z) could be seen from the camera: in the zone you're in and in view.
   * In the casino the floor's own doorway culling says the rest (`inCasino`).
   */
  /** Whether somebody at (cm) is on the floor you're on; in the apartments, in the same one as you (v7.1). */
  private isHere(at: { x: number; z: number }, apt: number | null | undefined): boolean {
    if ((zoneOf(at.x, at.z) ?? 'casino') !== this.zone) return false;
    return this.zone !== 'home' || (apt != null && apt === (this.link?.you?.apt ?? this.apt?.id));
  }

  sees(x: number, z: number, inCasino: (x: number, z: number) => boolean, id?: number): boolean {
    if (!this.isHere({ x: x * 100, z: z * 100 }, id !== undefined ? this.link?.players.get(id)?.info?.apt : null)) return false;
    if (this.zone === 'casino') return inCasino(x, z);
    const b = this.body;
    b.min.set(x - 0.45, 0, z - 0.45);
    b.max.set(x + 0.45, 2.7, z + 0.45);
    return this.frustum.intersectsBox(b);
  }

  /** Every frame, after the walker has moved. */
  update(dt: number): void {
    const f = this.floor;
    if (!f) return;
    const p = f.player.position;
    this.syncZone();
    const cam = this.deps.camera;
    cam.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    // everyone in this zone, you first: the doors' sensors, the traffic
    this.people.length = 0;
    this.people.push({ x: p.x, z: p.z });
    for (const r of this.link?.players.values() ?? []) if (r.last && this.isHere(r.last, r.info?.apt)) this.people.push({ x: r.last.x / 100, z: r.last.z / 100 });
    this.bank.update(dt, this.people);
    const z = this.zones.get(this.zone);
    const me = !this.ride && f.player.isEnabled && this.onFoot() ? this.people[0]! : null;
    z?.update(dt, this.people, calm(), me, this.roadCars, cam.position);
    z?.shine?.(this.deps.renderer);
    // v7.1: cars on the road are solid: a walker is pushed out of the traffic and others' cars
    if (me) for (const c of [...(z?.traffic?.cars() ?? []), ...this.roadCars]) pushOut(c, p);
    // (the valet's too, and while the camera watches yours come in: you step aside for it)
    if (this.zone === 'ground' && !this.ride && this.onFoot())
      for (const c of this.valetCars) {
        stepAside(c, p, dt);
        pushOut(c, p);
      }
    this.step(dt);
    this.shoulder(dt);
    this.play?.update(dt);
  }

  /** After the light rig's own update: out of the casino the zone's light replaces the rooms'. */
  light(dt: number): void {
    const f = this.floor;
    if (this.zone === 'casino' || !f) return;
    const l = f.lighting;
    const z = this.zones.get(this.zone);
    const side = z?.light(f.player.position.x, f.player.position.z) ?? 'outside';
    if (side !== this.lightSide) this.lightSide = side;
    const L = (z?.sky ?? LIGHT[this.zone])?.[this.lightSide];
    if (!L) return;
    const k = this.lightMix < 1 ? 1 : 1 - Math.exp(-dt * 3);
    this.lightMix = 1;
    l.hemi.color.lerp(this.hemiTo.sky.copy(L.sky), k);
    l.hemi.groundColor.lerp(this.hemiTo.ground.copy(L.ground), k);
    const hk = L.k * (this.quality === 'high' ? 1 : 1.3);
    l.hemi.intensity += (hk - l.hemi.intensity) * k;
    l.sun.color.lerp(L.sun, k);
    l.sun.intensity += (L.sunK * (this.quality === 'high' ? 1 : 1.25) - l.sun.intensity) * k;
    l.sun.position.copy(l.sun.target.position).addScaledVector(L.dir, 50);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    for (const z of this.zones.values()) z.setQuality(q);
  }

  /** Build a zone if it isn't yet, between frames, and make its shaders ready (a ride does it from the button on). */
  prepare(zone: ZoneId): Promise<void> {
    if (zone === 'casino') return Promise.resolve();
    let p = this.preparing.get(zone);
    if (!p) {
      p = this.compile(zone);
      this.preparing.set(zone, p);
      // (not for good: the next ride there tries again)
      p.catch(() => this.preparing.delete(zone));
    }
    return p;
  }

  /**
   * 2.2.5: the street with its shops, the roof, and your apartment if you have one, made ready while
   * you walk about: the first ride there then has nothing to wait for.
   */
  async ahead(): Promise<void> {
    for (const zone of ['ground', 'roof', 'home'] as const) {
      if (zone !== 'home' || this.homeTier() > 0) await this.prepare(zone).catch(() => {});
    }
  }

  private async compile(zone: Exclude<ZoneId, 'casino'>): Promise<void> {
    if (!this.canBuild(zone)) await this.fetchFloors();
    const z = await this.buildGently(zone);
    await Promise.race([this.loading.get(zone), new Promise((r) => setTimeout(r, LOAD_WAIT))]);
    // shown only while the shaders are asked for, not until they're done: a frame drawn in between
    // would stand still until every one of them had linked
    const shown = z.group.visible;
    z.group.visible = true;
    try {
      const { renderer, camera, scene } = this.deps;
      const roots = [z.group, ...(this.guests.get(zone) ?? [])];
      if (this.ride) {
        const compiled = roots.map((o) => renderer.compileAsync(o, camera, scene));
        z.group.visible = shown;
        await Promise.all(compiled);
        await firstUse(renderer, true);
      } else {
        z.group.visible = shown;
        const all: THREE.Object3D[] = [];
        for (const r of roots) r.traverse((o) => void ((o as THREE.Mesh).material && all.push(o)));
        await shadersAhead(renderer, all, camera, scene, () => this.ride !== null);
      }
    } catch {
      /* compiled when first drawn instead */
    }
    // (what its glass mirrors is taken as you come in: a ride covers that with a picture)
    this.compiled.add(zone);
    if (this.zone === zone) this.reflect(zone, z);
    z.group.visible = shown || this.zone === zone;
  }

  /**
   * What another slice has standing in a zone (the garage and its cars, the jail, the range's
   * targets): its shaders are made ready with the zone's. Left out, the first frame on the street
   * stood still for most of a second while they were.
   */
  addGuest(zone: Exclude<ZoneId, 'casino'>, group: THREE.Object3D): void {
    const has = this.guests.get(zone);
    if (has) has.push(group);
    else this.guests.set(zone, [group]);
  }

  /** What a zone's wet ground and glass mirror, taken once from the middle of it with nothing else drawn. */
  private reflect(zone: ZoneId, z: ZoneBuild): void {
    if (!z.mirror || this.mirrored.has(zone)) return;
    const { scene, renderer } = this.deps;
    const hidden = [...(this.floor?.casino ?? []), this.casinoBank.group, ...[...this.zones.values()].filter((o) => o !== z).map((o) => o.group)].filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    z.group.visible = true;
    z.enter?.();
    z.mirror((at, far) => captureStreet(renderer, scene, at, far));
    this.mirrored.add(zone);
    for (const o of hidden) o.visible = true;
    this.lightZone();
  }

  /** The lamps of the zone you're in are the ones that light (the casino's own are baked). */
  private lightZone(): void {
    lampsOff();
    this.zones.get(this.zone)?.enter?.();
  }

  /**
   * Another slice's roof over part of a zone (the garage's, the jail's): the follow camera keeps
   * under it. The returned function takes it back.
   */
  addCeiling(fn: (x: number, z: number) => number | null): () => void {
    this.ceilings.add(fn);
    return () => this.ceilings.delete(fn);
  }

  /** Call a car in this zone, as E does in front of the doors. */
  call(car?: number): void {
    const f = this.floor;
    if (!f) return;
    const i = car ?? this.bank.nearest(f.player.position.x, f.player.position.z).car;
    this.bank.call(i);
  }

  /**
   * Take the elevator to `to` from where you stand (you must be in a car, or at the doors: the
   * checks and the e2e scripts step you in). False when there's no going.
   */
  go(to: ZoneId): boolean {
    const f = this.floor;
    if (!f || this.ride || to === this.zone || f.seated()) return false;
    const p = f.player.position;
    let car = this.bank.carAt(p.x, p.z, 0.05);
    if (car < 0) {
      const n = this.bank.nearest(p.x, p.z);
      if (n.d > CALL_REACH + 1) return false;
      car = n.car;
    }
    this.panel?.close();
    this.start(to, car);
    return true;
  }

  dispose(): void {
    this.offLink?.();
    this.play?.dispose();
    this.panel?.close();
    this.ride?.hum?.stop();
    document.body.classList.remove('lift-shut');
    this.ride = null;
    this.dissolve?.drop();
    for (const z of this.zones.values()) z.dispose();
    this.zones.clear();
    this.making.clear();
    lampsOff();
    this.casinoBank.dispose();
    this.deps.camera.far = this.nearFar;
    this.deps.camera.updateProjectionMatrix();
  }

  // --- zones -------------------------------------------------------------------------------------

  /** Follow the walker into whatever zone it stands in now. */
  private syncZone(): void {
    const p = this.floor?.player.position;
    if (!p) return;
    const here = zoneOf(p.x * 100, p.z * 100) ?? 'casino';
    if (here === this.zone) return;
    // (put down on a floor whose code hasn't come yet: in the next frame or two)
    if (!this.canBuild(here)) return void this.fetchFloors().catch(() => {});
    this.enter(here);
  }

  private build(zone: Exclude<ZoneId, 'casino'>): ZoneBuild {
    const had = this.zones.get(zone);
    if (had) return had;
    // (what a ride has done of it so far is kept)
    const m = this.make(zone);
    try {
      return this.put(zone, atOnce(m.steps), m.quality);
    } finally {
      this.making.delete(zone);
    }
  }

  /** The same a few milliseconds a frame, so the car you're in and the floor outside keep moving. */
  private async buildGently(zone: Exclude<ZoneId, 'casino'>): Promise<ZoneBuild> {
    const had = this.zones.get(zone);
    if (had) return had;
    const m = this.make(zone);
    for (;;) {
      const t = performance.now();
      try {
        do {
          const s = m.steps.next();
          if (!s.done) continue;
          this.making.delete(zone);
          return this.put(zone, s.value, m.quality);
        } while (performance.now() - t < SLICE_MS);
      } catch (err) {
        this.making.delete(zone);
        throw err;
      }
      await breath();
      // (wanted at once in the meantime, or the whole place is gone)
      const z = this.zones.get(zone);
      if (z) return z;
      if (this.making.get(zone) !== m) throw new Error(`${zone}: not built`);
    }
  }

  private make(zone: Exclude<ZoneId, 'casino'>): { steps: Making<ZoneBuild>; quality: Quality } {
    let m = this.making.get(zone);
    if (!m) {
      const { mats, col } = this.deps;
      const q = this.quality;
      const steps: Making<ZoneBuild> = zone === 'ground' ? buildGround(mats, col, q) : zone === 'home' ? buildHome(mats, col, q) : zone === 'roof' ? buildRoof(mats, col, q) : this.floors!.buildFloor(zone, mats, col, q);
      m = { steps, quality: q };
      this.making.set(zone, m);
    }
    return m;
  }

  /** A floor just built: into the world, hidden, with its doors heard, its seats to sit on, its games. */
  private put(zone: Exclude<ZoneId, 'casino'>, z: ZoneBuild, quality: Quality): ZoneBuild {
    const d = this.deps;
    if (quality !== this.quality) z.setQuality(this.quality);
    z.group.visible = false;
    // v7: a car that reaches the walker knocks them down
    if (z.traffic) {
      z.traffic.onKnock = (k) => this.knocked(k);
      z.traffic.onCrash = (_car, speed) => this.onCrash?.(speed);
      z.traffic.onHorn = (at) => this.onHorn?.(at);
    }
    d.root.add(z.group);
    this.zones.set(zone, z);
    if (z.load) this.loading.set(zone, z.load(d.renderer).catch((err) => console.warn(`${zone}: its pictures failed to load`, err)));
    this.hearDoors(z.bank);
    this.floor?.addSeats(z.seats);
    if (this.play && z.games) this.play.add(zone, z.games(this.play.host));
    return z;
  }

  /** You're in another zone now: draw it and nothing else. */
  private enter(zone: ZoneId): void {
    const f = this.floor;
    const left = this.zones.get(this.zone);
    this.zone = zone;
    // a panel still open in the zone you left goes with it
    this.panel?.close();
    if (zone !== 'casino') this.build(zone);
    for (const [id, z] of this.zones) z.group.visible = id === zone;
    for (const o of f?.casino ?? []) o.visible = zone === 'casino';
    this.play?.arrived(zone);
    this.casinoBank.group.visible = zone === 'casino';
    const cam = this.deps.camera;
    cam.far = zone === 'casino' ? this.nearFar : FAR_AWAY;
    cam.updateProjectionMatrix();
    const here = this.zones.get(zone);
    if (here && this.compiled.has(zone)) this.reflect(zone, here);
    this.lightZone();
    if (!this.ride) this.atFloor(zone);
    // (a phone hasn't the memory for every floor at once)
    if (left && this.quality === 'low') letGo(left.group, this.deps.scene, new Set([...this.zones.values()].filter((z) => z !== here).map((z) => z.group)));
    const l = f?.lighting;
    if (!l) return;
    if (zone === 'casino') {
      // the rig's own again: its rooms' ambient drifts back, the sun as it was
      if (this.sunWas) {
        l.sun.color.copy(this.sunWas.color);
        l.sun.position.copy(this.sunWas.pos);
      }
      l.sun.intensity = this.quality === 'high' ? 0.55 : 0.8;
      l.setRoom('lobby', true);
    } else {
      l.setRoom(`zone:${zone}`);
      l.setFocus(null);
      this.lightMix = 0;
    }
  }

  // --- the ride ----------------------------------------------------------------------------------

  /** What E offers at the elevators: calling a car at its doors, the panel inside. */
  private spots(p: THREE.Vector3): Spot[] {
    if (this.ride || this.panel) return [];
    const bank = this.bank;
    const inCar = bank.carAt(p.x, p.z, 0.02);
    if (inCar >= 0) {
      return [{ key: `lift:panel:${this.zone}:${inCar}`, x: p.x, z: p.z, d: 0, label: 'Choose a floor', any: true, use: () => this.openPanel(inCar) }];
    }
    const n = bank.nearest(p.x, p.z);
    if (n.d > CALL_REACH || bank.isOpen(n.car) || bank.isComing(n.car)) return [];
    const w = bank.doorway(n.car);
    // (the doorway's middle stands in for the whole portal: anywhere in front of it is close enough)
    return [{ key: `lift:call:${this.zone}:${n.car}`, x: w.x, z: w.z, d: Math.max(0, n.d - 1.2), label: 'Call the elevator', use: () => bank.call(n.car) }];
  }

  private openPanel(car: number): void {
    if (this.panel || this.ride) return;
    const f = this.floor;
    if (f?.seated()) return;
    // the car you're in waits for you
    this.bank.call(car);
    this.panel = openPanel(
      this.deps.ui,
      this.zone,
      (to) => {
        this.panel = null;
        this.start(to, car);
      },
      () => {
        this.panel = null;
      },
      () => true,
      // v7.1: the apartments: choose whose floor
      (done) => this.residents((list) => done(list, this.link?.you?.id ?? null)),
      (apt) => (this.aptWanted = apt),
      () => (this.homeTier() > 0 ? (this.link?.you?.id ?? null) : null),
      {
        in: this.zone === 'home' ? (this.apt?.id ?? null) : null,
        first: this.visiting,
        there: (apt) => [...(this.link?.players.values() ?? [])].filter((r) => r.info?.apt === apt).length,
      },
    );
    this.visiting = null;
  }

  /** v7.1: who lives in the tower, and on which floors. */
  residents(done: (list: { id: number; name: string; floor: number }[]) => void): void {
    this.onApts = (list) => {
      this.onApts = null;
      this.floorsOfApts.clear();
      for (const r of list) this.floorsOfApts.set(r.id, r.floor);
      done(list);
    };
    if (!this.link?.send({ t: 'apts' })) done([]);
  }
  private readonly floorsOfApts = new Map<number, number>();

  /** 2.2: off to somebody's apartment: the next elevator you take offers it first. */
  visit(apt: number): void {
    this.visiting = apt;
  }
  private visiting: number | null = null;

  /** v7: how far your apartment is done (0: none) (the app sets it). */
  homeTier: () => number = () => 0;
  /** v7.1: the apartment you're in (or riding to), as the floor described it. */
  apt: AptInfo | null = null;
  /** The apartment the next ride to the apartments goes to (its owner's id). */
  private aptWanted: number | null = null;
  /** The tower's list, when asked for (the panel's second page). */
  private onApts: ((list: { id: number; name: string; floor: number }[]) => void) | null = null;

  /** The cars' display and glass as they stand at a floor. */
  private atFloor(zone: ZoneId): void {
    displayAt(zone, zone === 'home' ? this.apt?.floor : undefined);
    glassAt(0, 0, zone, zone, 0);
  }

  private start(to: ZoneId, car: number): void {
    const f = this.floor;
    if (!f || this.ride) return;
    const from = this.zone;
    const p = f.player.position;
    const cam = this.deps.camera;
    // (2.2: from one apartment straight to another: by their own floors)
    const next = from === 'home' && to === 'home';
    const here = this.apt?.floor ?? floorOf('home').level;
    const [a, b] = next ? [here, this.floorsOfApts.get(this.aptWanted ?? -1) ?? here + 1] : [floorOf(from).level, floorOf(to).level];
    f.player.setEnabled(false);
    this.back = null;
    this.bank.held = car;
    this.sounds.doors();
    pressed(from, to);
    displayGoing(a, to, Math.sign(b - a), next);
    const ride: Ride = {
      phase: 'closing',
      from,
      to,
      car,
      t: 0,
      settled: 0,
      was: { x: p.x, z: p.z, yaw: f.player.heading, cam: cam.position.clone(), look: cam.quaternion.clone() },
      travel: new Travel(a, b),
      hum: null,
      asked: false,
      tp: null,
      ready: false,
      placed: false,
      place: this.place(car),
    };
    this.ride = ride;
    this.lastRide = null;
    // (the code of the floors to play on, if it hasn't come yet)
    if (!this.canBuild(to)) void this.fetchFloors().catch(() => {});
    // the floor you're going to is put together from now on, a little each frame
    void this.prepare(to).catch(() => {});
  }

  /** The place in a car that nobody here has taken. */
  private place(car: number): number {
    const others = [...(this.link?.players.values() ?? [])].filter((r) => r.last && this.isHere(r.last, r.info?.apt)).map((r) => ({ x: r.last!.x / 100, z: r.last!.z / 100 }));
    return freePlace(this.bank, car, this.floor!.player.view === 'first' ? EYES_Y : null, this.deps.camera, others);
  }

  private step(dt: number): void {
    this.dissolve = this.dissolve?.update() ? this.dissolve : null;
    const r = this.ride;
    if (!r) return this.stepBack(dt);
    const f = this.floor!;
    r.t += dt;
    if (r.phase === 'closing') {
      if (!r.asked && (this.bank.isShut(r.car) || r.t > 3)) {
        // shut: ask the floor; the car sets off on its answer
        r.asked = true;
        // (the other floor is being put together since the button; the floors change places once it's ready)
        void this.prepare(r.to).then(() => (r.ready = true));
        document.body.classList.add('lift-shut');
        if (!this.link) {
          // the dev floor, with no server: the car goes where the server would send it
          const a = LIFTS[r.to].arrive;
          r.tp = { x: a.x / 100, z: a.z / 100, r: a.r };
        } else {
          const apt = r.to === 'home' ? (this.aptWanted ?? this.link.you?.id ?? undefined) : undefined;
          this.aptWanted = apt ?? null;
          if (!this.link.send(apt ? { t: 'lift', to: r.to, apt } : { t: 'lift', to: r.to })) return this.refused('The elevator can’t reach the floor right now. Try again.');
        }
      }
      if (r.tp && r.settled >= 1) {
        r.phase = 'moving';
        r.hum = this.sounds.hum();
      } else if (r.t > 8) return this.refused('The elevator didn’t come. Try again.');
    } else if (r.phase === 'moving') {
      const v = r.travel;
      v.update(dt, r.placed);
      displayGoing(v.level, r.to, v.dir, r.from === r.to);
      glassAt(v.rise, v.v, r.from, r.to, v.done);
      r.hum?.pace(v.v / FAST);
      // at speed: the floors change places, under a picture of the car as it is
      if (!r.placed && r.ready && v.pos > 0.4 * STOREY) this.swap(r);
      if (v.there) {
        r.hum?.stop();
        this.sounds.chime(v.dir < 0);
        this.sounds.doors();
        this.atFloor(r.to);
        this.bank.held = -1;
        this.bank.call(r.car);
        document.body.classList.remove('lift-shut');
        r.phase = 'opening';
        r.t = 0;
        this.lastRide = { to: r.to, ok: true };
      }
    }
    this.inCar(r, dt);
    if (r.phase === 'opening' && r.t >= FREE_S) {
      const cam = this.deps.camera;
      this.back = { t: 0, cam: cam.position.clone(), look: cam.quaternion.clone() };
      this.ride = null;
      f.player.setEnabled(true);
    }
  }

  /** You and the camera in the car: easing to your places, then still but for a dip as it sets off and stops. */
  private inCar(r: Ride, dt: number): void {
    const me = this.floor!.player;
    const cam = this.deps.camera;
    const yaw = this.bank.yaw;
    const before = r.settled;
    r.settled = Math.min(1, r.settled + dt / SETTLE_S);
    const k = ease(r.settled);
    const eyes = me.view === 'first' ? EYES_Y : null;
    ridePose(this.bank, r.car, eyes, _at, cam, r.place);
    if (before < 1) {
      const w = r.was;
      me.spawn(w.x + (_at.x - w.x) * k, w.z + (_at.z - w.z) * k, w.yaw + Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw)) * k);
      // (a step or two over, if you weren't there already)
      const far = Math.hypot(_at.x - w.x, _at.z - w.z);
      me.character.setMotion(r.settled < 1 && far > 0.12 ? Math.min(1.3, (far * 1.5) / SETTLE_S) * Math.sin(k * Math.PI) : 0);
      cam.position.lerpVectors(w.cam, _to.copy(cam.position), k);
      cam.quaternion.slerpQuaternions(w.look, _turn.copy(cam.quaternion), k);
    }
    me.hideHead(eyes !== null);
    if (!calm()) cam.position.y -= r.travel.push * r.travel.dir * 0.022;
  }

  /** The floors change places mid-ride: you're in the other one's car, which goes on as this one did. */
  private swap(r: Ride): void {
    const { renderer, scene, camera } = this.deps;
    const me = this.floor!.player;
    this.dissolve?.drop();
    this.dissolve = new Dissolve(renderer.domElement, () => {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    });
    r.placed = true;
    pressed(r.from, null);
    me.spawn(r.tp!.x, r.tp!.z, (r.tp!.r / 256) * Math.PI * 2);
    this.bank.held = -1;
    this.syncZone();
    r.car = Math.max(0, this.bank.carAt(r.tp!.x, r.tp!.z, 0.1));
    this.bank.shut(r.car);
    this.bank.held = r.car;
    r.place = this.place(r.car);
    ridePose(this.bank, r.car, me.view === 'first' ? EYES_Y : null, _at, camera, r.place);
    me.spawn(_at.x, _at.z, this.bank.yaw);
  }

  /** The doors are open and you walk: the camera comes round behind you from where it stood in the car. */
  private back: { t: number; cam: THREE.Vector3; look: THREE.Quaternion } | null = null;
  private dissolve: Dissolve | null = null;

  /** How much the camera looks over your shoulder rather than follows you: in a car there's no room behind you (0-1). */
  private over = 0;

  private shoulder(dt: number): void {
    const f = this.floor!;
    const me = f.player;
    const p = me.position;
    const i = this.ride ? 1 : me.view === 'third' && me.isEnabled && !me.inCar && !me.down ? this.bank.carAt(p.x, p.z, 0) : -1;
    if (this.ride) this.over = 1;
    else this.over += ((i >= 0 ? 1 : 0) - this.over) * (1 - Math.exp(-dt * 7));
    if (this.ride || this.over < 0.004) return;
    const yaw = me.camYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const side = 0.44 * Math.min(1, 0.42 + this.deps.camera.aspect * 0.45);
    _to.set(p.x - fx * 0.74 - fz * side, 1.74, p.z - fz * 0.74 + fx * side);
    // (kept inside the car while you are)
    const c = this.bank.cars[i >= 0 ? i : this.bank.nearest(p.x, p.z).car];
    if (c) {
      _to.x = Math.min(c.x1 - 0.14, Math.max(c.x0 + 0.14, _to.x));
      _to.z = Math.min(c.z1 - 0.14, Math.max(c.z0 + 0.14, _to.z));
    }
    const cam = this.deps.camera;
    const k = ease(this.over);
    _look.position.copy(_to);
    _look.lookAt(_to.x + fx, _to.y - Math.tan(me.camPitch - 0.2), _to.z + fz);
    cam.position.lerp(_to, k);
    cam.quaternion.slerp(_look.quaternion, k);
    // (a ride just over: from where the camera stood in it)
    const b = this.back;
    if (b) {
      const q = ease(Math.min(1, b.t));
      cam.position.lerpVectors(b.cam, _to.copy(cam.position), q);
      cam.quaternion.slerpQuaternions(b.look, _turn.copy(cam.quaternion), q);
    }
  }

  private stepBack(dt: number): void {
    const b = this.back;
    if (!b) return;
    const f = this.floor;
    b.t += dt / BACK_S;
    // (at a table, in a car: the camera is somebody else's)
    if (b.t >= 1 || !f?.player.isEnabled || f.player.inCar) {
      this.back = null;
      return;
    }
  }

  private refused(msg: string): void {
    const r = this.ride;
    if (!r || r.placed) {
      // (a ride asked for some other way, a script's)
      if (!r) toast(msg);
      return;
    }
    this.lastRide = { to: r.to, ok: false, msg };
    this.endRide();
    this.bank.call(r.car);
    toast(msg);
  }

  /** A ride that isn't going: the doors open again where you are, and you're free. */
  private endRide(): void {
    const r = this.ride;
    if (!r) return;
    r.hum?.stop();
    document.body.classList.remove('lift-shut');
    pressed(r.from, null);
    this.bank.held = -1;
    this.ride = null;
    this.atFloor(this.zone);
    const cam = this.deps.camera;
    this.back = { t: 0, cam: cam.position.clone(), look: cam.quaternion.clone() };
    this.floor?.player.setEnabled(true);
  }

  /**
   * The server moved you: the lift's answer (the ride shows it on the way), or the law taking
   * you away or letting you go, which happens at once.
   */
  private moved(x: number, z: number, r: number): void {
    const ride = this.ride;
    if (ride?.asked && !ride.placed) {
      ride.tp = { x, z, r };
      return;
    }
    // (anywhere else it's the law: the ride is off)
    this.endRide();
    this.back = null;
    const f = this.floor;
    if (!f) return;
    this.panel?.close();
    const zone = zoneOf(x * 100, z * 100) ?? 'casino';
    this.play?.quit();
    if (zone !== 'casino' && this.canBuild(zone)) this.build(zone);
    f.standUp();
    f.player.spawn(x, z, (r / 256) * Math.PI * 2);
    this.syncZone();
    // (placed first, so the camera flies back from the table to behind you where you are now)
    if (f.seated()) this.leaveTable?.();
  }

  /** v7: the traffic hit the walker: down they go, slid the way the car was going. */
  private knocked(k: Knock): void {
    const f = this.floor;
    if (!f || !f.player.isEnabled || f.player.down) return;
    f.player.knock(k.dx, k.dz, 0.8 + Math.min(4, k.speed * 0.25));
    this.onKnock?.(k);
  }

  /** v1.1: the materials the zones are built from (a piece carried about your apartment is built from them). */
  get mats(): Mats {
    return this.deps.mats;
  }

  /** 2.2: where you can sit in the apartment, as it stands now. */
  seatsAtHome(): void {
    this.floor?.swapSeats('apt', this.homeInterior()?.seats ?? []);
  }

  /** v7: your apartment's interior, once its floor is built (the app furnishes it). */
  homeInterior(): HomeInterior | null {
    return (this.zones.get('home') as HomeBuild | undefined)?.home ?? null;
  }

  /** 1.3: the ground floor's street lamps, once it's built (the look scripts). */
  lamps(): StreetLamps | null {
    return this.zones.get('ground')?.lamps ?? null;
  }

  /** 1.3: the standing lamp nearest a point, for the look scripts. */
  lampNear(x: number, z: number): { x: number; z: number } | null {
    return this.lamps()?.nearest(x, z) ?? null;
  }

  /** v7: the ground floor's traffic, once it's built. */
  traffic(): Traffic | null {
    return this.zones.get('ground')?.traffic ?? null;
  }

  private hearDoors(bank: Bank): void {
    /** Whether you're near enough to car i to hear it (a ride has its own sounds). */
    const by = (car: number): boolean => {
      const f = this.floor;
      if (!f || bank !== this.bank || this.ride) return false;
      const w = bank.doorway(car);
      return Math.hypot(w.x - f.player.position.x, w.z - f.player.position.z) < 6;
    };
    bank.ears = {
      bell: (car, down) => void (by(car) && this.sounds.chime(down)),
      doors: (car) => void (by(car) && this.sounds.doors(0.035)),
      pressed: (car) => void (by(car) && this.sounds.press()),
    };
  }
}

export { ZONES };

/** Someone standing in front of a car that's coming moves over to the nearer side of it, at a brisk walk. */
function stepAside(c: RoadCar, p: { x: number; z: number }, dt: number): void {
  const fx = Math.sin(c.yaw);
  const fz = Math.cos(c.yaw);
  const ahead = (p.x - c.x) * fx + (p.z - c.z) * fz - c.hl;
  const side = (p.x - c.x) * fz - (p.z - c.z) * fx;
  const need = c.hw + 0.5 - Math.abs(side);
  if (c.v < 0.3 || ahead < 0 || ahead > 1.5 + c.v * 1.2 || need <= 0) return;
  const k = Math.sign(side || 1) * Math.min(need, 2.6 * dt);
  p.x += fz * k;
  p.z -= fx * k;
}

/** v7.1: push a walker (radius 0.32) at `p` out of a car's footprint, by the shortest way. */
function pushOut(c: RoadCar, p: { x: number; z: number }): void {
  const fx = Math.sin(c.yaw);
  const fz = Math.cos(c.yaw);
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const along = dx * fx + dz * fz;
  const side = dx * fz - dz * fx;
  const r = 0.32;
  const ea = c.hl + r - Math.abs(along);
  const es = c.hw + r - Math.abs(side);
  if (ea <= 0 || es <= 0) return;
  if (ea < es) {
    const k = Math.sign(along || 1) * ea;
    p.x += fx * k;
    p.z += fz * k;
  } else {
    const k = Math.sign(side || 1) * es;
    p.x += fz * k;
    p.z -= fx * k;
  }
}
