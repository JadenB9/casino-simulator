// v7: driving your own cars on the ground floor. Your car at the valet's curb (once the keys are
// in your hand), your car where you last parked it, or any car in your garage ("Take it out": it
// comes out onto the street by the garage door): E gets in. W and S drive and brake (and reverse),
// A and D steer, Space is the handbrake, H the horn, C looks from the driver's seat, E gets out and
// the valet takes it back. The mouse (or a finger) looks around, in the seat and round the car
// behind it, without steering (look.ts).
//
// Your car is a Rig (cars/valet.ts) driven by physics.ts as the box it is, stopped by and sliding
// along everything solid (hull.ts: the world's collider, the doorways, the traffic, the valet's
// cars, people), with a crash when it hits something hard: a thump, a jolt of the camera, the speed
// gone. While you drive, the walker's position is the car's,
// so presence carries it to everyone (a driver may go faster: server/src/floor/presence.ts), and
// everyone draws your car there (anyone's car they're driving, and every car left parked).

import * as THREE from 'three';
import { CARS, carItem, type CarItem } from '../../../../shared/src/items.ts';
import { openPicker } from '../../ui/hud/picker.ts';
import type { PlayerInfo } from '../../../../shared/src/protocol.ts';
import { CURB } from '../../../../shared/src/valet.ts';
import { ZONES, inRect } from '../../../../shared/src/zones.ts';
import { serverNow } from '../../net/clock.ts';
import { byteToYaw, type FloorLink } from '../../net/presence.ts';
import { el, toast } from '../../ui/kit.ts';
import { isTyping, overlayCount } from '../../ui/keyboard.ts';
import { held, isKey, type KeyAction } from '../../ui/keys.ts';
import { calm } from '../../app/comfort.ts';
import type { Sfx } from '../../audio/sfx.ts';
import type { FloorWorld } from '../index.ts';
import { Collider } from '../collision.ts';
import { carKit } from '../cars/models.ts';
import { CAR_SPECS, CUSHION, driverSeen, seated } from '../cars/specs.ts';
import { GARAGE, collection } from '../cars/layout.ts';
import { Rig } from '../cars/valet.ts';
import type { CarMaterials } from '../cars/materials.ts';
import type { RoadCar } from '../city/parking.ts';
import { PLAZA_PALMS } from '../city/plan.ts';
import { STORES } from '../../../../shared/src/stores.ts';
import type { Box, Post } from '../collision.ts';
import { besideCar, driveCar, standsIn, type Hull } from './hull.ts';
import { CAM_LOW, LookAround, chaseOrbit, roomBefore, underRoof } from './look.ts';
import { handlingOf, mph, type CarState, type Handling } from './physics.ts';
import { StreetSounds } from './sound.ts';
import './drive.css';

export interface DrivingDeps {
  engine: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; onFrame(fn: (dt: number) => void): () => void };
  world: FloorWorld;
  mats: CarMaterials;
  link: () => FloorLink | null;
  /** The cars you own (the profile's). */
  owned: () => readonly string[];
  /** Your car the valet has at the curb, if any (and whether the keys are in your hand). */
  curb: () => { car: string; slot: number; ready: boolean } | null;
  ui: HTMLElement;
  sfx: Sfx;
  /** Out walking on the floor, nothing open: E may get you in. */
  free: () => boolean;
}

/** Where a garage car comes out: the street's inner lane by the garage's door, facing up it; and
 * the places in the lane it comes out at instead when somebody's car is standing there. */
const OUT_OF_GARAGE = { x: 162.2, z: 18, yaw: Math.PI };
const OUT_PLACES = [18, 25, 11, 32, 39];
/** v1.2.1: inside the garage's door, where the cars that don't fit in the bays are asked for. */
const BACK_ROOM = { x: 171.2, z: 15.2 };
/** How near a car's middle you must be to get in (m). */
const REACH = 3.4;
/** Wait this long for the floor to say you're in before giving up (ms). */
const CONFIRM_MS = 6000;
/** What the car holds down: the walking keys steer and drive it, the jump is the handbrake. */
const DRIVE_KEYS: readonly KeyAction[] = ['forward', 'back', 'left', 'right', 'jump'];
/** A crash this hard (m/s into something) makes a sound and shakes the camera. */
const CRASH_V = 3;
/** Slower than this (m/s), the chase camera comes in front of a column or a palm between it and the car. */
const ROUND_V = 4;
/** From the seat, straight ahead is this far down (radians). */
const SEAT_DOWN = 0.035;
/** The chase camera's feelers for walls: this far round either side of the line to it, and how much more room each gives. */
const FEELERS: readonly (readonly [angle: number, ease: number])[] = [[0, 1], [0.1, 1.2], [-0.1, 1.2], [0.2, 1.7], [-0.2, 1.7], [0.3, 2.6], [-0.3, 2.6]];

interface Mine {
  car: string;
  rig: Rig;
  s: CarState;
  h: Handling;
  hl: number;
  hw: number;
  height: number;
  /** What it stood in when you got in (the valet's own box round it at the curb): driven out of, not thrown out of. */
  skip: Set<Box | Post>;
  /** Sent the floor our getting in, when (performance ms); confirmed once it says so. */
  sentAt: number;
  /** Asked the floor a second time (no word after a while). */
  asked: boolean;
  confirmed: boolean;
  /** Where you sit and where your eyes are (car-local), and whether you're seen in it (an open car). */
  seat: THREE.Vector3;
  eye: THREE.Vector3;
  shown: boolean;
}

interface Drawn {
  car: string;
  rig: Rig;
  x: number;
  z: number;
  yaw: number;
  /** How fast it's going (m/s, reversing negative), as far as it can be seen. */
  v: number;
}

/** What the driving needs of another player's character: to seat it in their car. */
interface RemoteBody {
  root: THREE.Object3D;
  sit?: (top: number | null) => void;
  /** The floor under them, set after they've been posed (characters.ts). */
  floorAt?: (y: number) => void;
}

/** Put a driver over their seat (`at`: where their feet's floor is, cars/specs.ts seated()). */
function seatAt(ch: RemoteBody, at: THREE.Vector3): void {
  ch.root.position.x = at.x;
  ch.root.position.z = at.z;
  if (ch.floorAt) ch.floorAt(at.y);
  else ch.root.position.y = at.y;
}

interface Parked extends Drawn {
  solid: ReturnType<Collider['box']> | null;
}

export class Driving {
  readonly group = new THREE.Group();
  private mine: Mine | null = null;
  private readonly others = new Map<number, Drawn>();
  private readonly parked = new Map<number, Parked>();
  private readonly keys = new Set<string>();
  private readonly doors = new Collider();
  private readonly sounds: StreetSounds;
  private readonly hud = el('div', 'drive-hud panel');
  private readonly speedEl = el('div', 'drive-speed');
  private readonly offs: (() => void)[] = [];
  private shake = 0;
  private view: 'chase' | 'seat' = 'chase';
  private readonly look = new LookAround();
  /** The chase camera, eased: the car's heading as it follows it, how far back, how far it may go; `set` once placed. */
  private readonly cam = { yaw: 0, back: 0, far: 0, round: 0, set: false };
  private lastCrash = 0;
  private hornAt = 0;
  /** Your car just parked is kept drawn until then (performance ms), while the floor confirms it. */
  private keepMine = 0;
  private readonly _v = new THREE.Vector3();
  private readonly _w = new THREE.Vector3();

  constructor(private readonly d: DrivingDeps) {
    this.group.name = 'driving';
    d.engine.scene.add(this.group);
    this.sounds = new StreetSounds(d.sfx);
    this.hud.hidden = true;
    const name = el('div', 'drive-name');
    const keysHint = el('div', 'drive-keys', 'W S drive · A D steer · Mouse look around · Space handbrake · H horn · C view · E get out');
    // v7.1: a touch screen has no E: its own button out of the car
    const out = el('button', 'btn drive-out', 'Get out');
    out.type = 'button';
    out.addEventListener('click', () => {
      if (this.mine && Math.abs(this.mine.s.v) > 3) toast('Slow down to get out.');
      else this.getOut();
    });
    // (nor a C: the other view)
    const view = el('button', 'btn drive-out', 'View');
    view.type = 'button';
    view.addEventListener('click', () => this.otherView());
    const buttons = el('div', 'drive-buttons');
    buttons.append(view, out);
    this.hud.append(this.speedEl, name, keysHint, buttons);
    d.ui.append(this.hud);
    // the doorways a car can't go through (a walker can)
    const doorway = (x: number, z0: number, z1: number) => this.doors.box(x, (z0 + z1) / 2, 0.24, z1 - z0 + 0.6, 0, 3);
    doorway(127.7, -2.4, 2.4);
    for (const s of Object.values(STORES)) doorway(s.room.x0, s.door.z0, s.door.z1);
    doorway(167, -26.2, -23.8);
    doorway(GARAGE.x0, GARAGE.doorZ - GARAGE.doorW / 2, GARAGE.doorZ + GARAGE.doorW / 2);
    this.offs.push(d.world.spots((p) => this.spots(p)));
    this.offs.push(d.engine.onFrame((dt) => this.update(dt)));
    d.world.city.onFoot = () => this.mine === null;
    addEventListener('keydown', this.onKey);
    addEventListener('keyup', this.onKey);
    addEventListener('blur', this.onBlur);
  }

  /** Driving now (the app keeps punches, rides and tables off while you are). */
  get driving(): boolean {
    return this.mine !== null;
  }

  /** The car you're driving (for the checks). */
  get state(): Readonly<CarState> | null {
    return this.mine?.s ?? null;
  }

  // --- getting in and out ------------------------------------------------------------------------

  /** What E offers: your car at the curb, your parked car, your cars in the garage. */
  private *spots(p: THREE.Vector3): Generator<{ key: string; x: number; z: number; d: number; label: string; any?: boolean; use(): void }> {
    if (this.mine || !this.d.free() || !inRect(ZONES.ground, p.x * 100, p.z * 100)) return;
    const curb = this.d.curb();
    if (curb?.ready) {
      const c = CURB[curb.slot]!;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < REACH) yield { key: `drive:curb:${curb.car}`, x: c.x, z: c.z, d: Math.max(0, d - 1.5), label: `Drive the ${carItem(curb.car)?.name ?? 'car'}`, any: true, use: () => this.getIn(curb.car, c.x, c.z, Math.PI) };
    }
    const me = this.d.link()?.you?.id;
    const mineParked = me !== undefined ? this.parked.get(me) : undefined;
    if (mineParked) {
      const d = Math.hypot(p.x - mineParked.x, p.z - mineParked.z);
      if (d < REACH) yield { key: `drive:parked:${mineParked.car}`, x: mineParked.x, z: mineParked.z, d: Math.max(0, d - 1.5), label: `Drive the ${carItem(mineParked.car)?.name ?? 'car'}`, any: true, use: () => this.getIn(mineParked.car, mineParked.x, mineParked.z, mineParked.yaw) };
    }
    // the garage: your cars in their bays
    if (p.x > GARAGE.x0 && p.x < GARAGE.x1 && p.z > GARAGE.z0 && p.z < GARAGE.z1) {
      const shown = collection(this.d.owned()).filter((c) => c.owned);
      for (const c of shown) {
        const d = Math.hypot(p.x - c.bay.x, p.z - c.bay.z);
        if (d < REACH + 0.6) yield { key: `drive:garage:${c.car}`, x: c.bay.x, z: c.bay.z, d: Math.max(0, d - 2), label: `Take the ${carItem(c.car)?.name ?? 'car'} out`, any: true, use: () => this.takeOut(c.car) };
      }
      // v1.2.1: more cars than bays: the rest wait in the back, taken out from beside the door
      const back = CARS.filter((c) => this.d.owned().includes(c.id) && !shown.some((s) => s.car === c.id));
      const d = Math.hypot(p.x - BACK_ROOM.x, p.z - BACK_ROOM.z);
      if (back.length && d < REACH + 0.4) yield { key: 'drive:garage:back', x: BACK_ROOM.x, z: BACK_ROOM.z, d, label: `Your other cars (${back.length}) · take one out`, any: true, use: () => this.pickBack(back) };
    }
  }

  /** Choose one of your cars kept in the back (the garage's bays are full) and drive it out. */
  private pickBack(back: readonly CarItem[]): void {
    openPicker({
      root: this.d.ui,
      title: 'Your other cars',
      subtitle: 'Kept in the back: the bays show your dearest',
      rows: [...back].reverse().map((c) => ({ id: c.id, name: c.name })),
      pick: (id) => {
        if (this.d.free()) this.takeOut(id);
      },
    });
  }

  /** One of your garage's cars out onto the street, at the first place in the lane that's clear. */
  private takeOut(car: string): boolean {
    const me = this.d.link()?.you?.id;
    const half = carKit(car, true).length / 2;
    const there = [...this.others.values(), ...[...this.parked].filter(([id]) => id !== me).map(([, p]) => p)].filter((o) => Math.abs(o.x - OUT_OF_GARAGE.x) < 3.2);
    const clear = (z: number) => there.every((o) => Math.abs(o.z - z) > half + carKit(o.car, true).length / 2 + 0.5);
    return this.getIn(car, OUT_OF_GARAGE.x, OUT_PLACES.find(clear) ?? OUT_OF_GARAGE.z, OUT_OF_GARAGE.yaw);
  }

  /** Into `car`, standing at (x, z) facing `yaw`. */
  getIn(car: string, x: number, z: number, yaw: number): boolean {
    const link = this.d.link();
    if (this.mine || !link?.you || !carItem(car) || !this.d.owned().includes(car)) return false;
    const kit = carKit(car);
    const spec = CAR_SPECS[car]!;
    const rig = new Rig(car, this.d.mats);
    this.group.add(rig.root);
    const wheelbase = kit.wheels[0]!.z - kit.wheels[2]!.z;
    // your parked one is the car now
    this.unpark(link.you.id);
    const size = { hl: kit.length / 2, hw: kit.width / 2 };
    this.mine = {
      car,
      rig,
      s: { x, z, yaw, v: 0, steer: 0 },
      h: handlingOf(car, { wheelbase, height: kit.height }),
      ...size,
      height: kit.height,
      skip: standsIn({ x, z, yaw, ...size }, [this.d.world.collider, this.doors], kit.height),
      sentAt: performance.now(),
      asked: false,
      confirmed: false,
      seat: new THREE.Vector3(...seated(spec)),
      eye: new THREE.Vector3(spec.seat[0], ...spec.eye),
      shown: driverSeen(spec),
    };
    const w = this.d.world;
    this.look.reset();
    w.walker.drive((dx, dy) => this.look.add(dx, dy, this.view));
    w.player.character.sit?.(CUSHION);
    link.send({ t: 'drive', car });
    this.cam.set = false;
    (this.hud.querySelector('.drive-name') as HTMLElement).textContent = carItem(car)?.name ?? '';
    this.hud.hidden = false;
    this.keys.clear();
    this.sounds.engineAt(0, 0);
    this.place();
    return true;
  }

  /** The floor refused something while a get-in waits for its word: it was the car (it says why). */
  refused(): void {
    if (this.mine && !this.mine.confirmed) this.getOut(true);
  }

  /** Out of the car, on the driver's side; it stays where it is. */
  getOut(quiet = false): void {
    const m = this.mine;
    if (!m) return;
    this.mine = null;
    const w = this.d.world;
    // by the driver's door if there's room there, or wherever there is beside the car
    let at = besideCar(this.hull(m), [w.collider], this.traffic());
    if (!at) {
      at = { x: m.s.x + Math.cos(m.s.yaw) * (m.hw + 0.55), z: m.s.z - Math.sin(m.s.yaw) * (m.hw + 0.55) };
      w.collider.resolve(at, 0.3);
    }
    w.player.character.sit?.(null);
    w.player.character.root.visible = true;
    w.walker.speed = 0;
    w.walker.drive(null);
    // (facing away from the car, whichever side of it that is)
    w.walker.spawn(at.x, at.z, Math.atan2(at.x - m.s.x, at.z - m.s.z));
    w.walker.setEnabled(true);
    this.d.world.city.roadCars = [];
    this.sounds.engineAt(null);
    this.hud.hidden = true;
    const link = this.d.link();
    // left parked where it stands, for everyone (the floor confirms with the player's `parked`)
    const me = link?.you?.id;
    // v7.1: nothing is left in the road: the valet takes it back to your garage
    m.rig.dispose();
    void me;
    if (m.confirmed) toast(`The valet takes the ${carItem(m.car)?.name ?? 'car'} back to your garage.`);
    // (unconfirmed too: a yes that comes late mustn't leave the floor thinking you drive)
    link?.send({ t: 'drive', car: null });
    if (!quiet && !m.confirmed) toast("The floor didn't answer, so the car stays put. If this keeps happening, reload the page.");
  }

  // --- every frame ----------------------------------------------------------------------------

  private update(dt: number): void {
    this.syncOthers(dt);
    const m = this.mine;
    if (!m) return;
    const w = this.d.world;
    const link = this.d.link();
    if (!m.confirmed) {
      if (link?.you?.car === m.car) m.confirmed = true;
      else if (!m.asked && performance.now() - m.sentAt > CONFIRM_MS / 2.4) {
        // (v7.4: no word yet: ask once more, the floor takes the same car twice as once)
        m.asked = true;
        link?.send({ t: 'drive', car: m.car });
      } else if (performance.now() - m.sentAt > CONFIRM_MS) {
        this.getOut();
        return;
      }
    }
    // a panel over the floor, a table, the law: out you get
    if (w.seated || !inRect(ZONES.ground, m.s.x * 100, m.s.z * 100)) {
      this.getOut(true);
      return;
    }
    const k = this.keys;
    let throttle = (held(k, 'forward') ? 1 : 0) - (held(k, 'back') ? 1 : 0);
    let steer = (held(k, 'left') ? 1 : 0) - (held(k, 'right') ? 1 : 0);
    const stick = w.walker.stickInput;
    if (throttle === 0 && steer === 0 && stick) {
      throttle = stick.y;
      steer = -stick.x;
    }
    const handbrake = held(k, 'jump');
    const was = m.s.v;
    const before = { x: m.s.x, z: m.s.z };
    const people = [...this.walkersNear(m.s.x, m.s.z)].map(([, p]) => p);
    const input = { throttle: overlayCount() > 0 ? 0 : throttle, steer, handbrake };
    const around = { cols: [w.collider, this.doors], cars: this.traffic(), people, skip: m.skip };
    // (a frame that took too long is driven as a tenth of a second: slower, not further)
    const bump = driveCar(m.s, input, m.h, m, around, Math.min(dt, 0.1));
    if (bump && bump.speed > CRASH_V) this.crash(bump.speed);
    if (handbrake && Math.abs(m.s.v) > 8 && Math.abs(m.s.steer) > 0.1 && Math.random() < dt * 3) this.sounds.screech(0, 0.4);
    if (was > 12 && m.s.v < 2 && throttle < 0) this.sounds.screech(0, 0.5);
    // (the wheels turn by the way it went along its own length: sliding along a wall doesn't roll them)
    m.rig.roll((m.s.x - before.x) * Math.sin(m.s.yaw) + (m.s.z - before.z) * Math.cos(m.s.yaw), m.s.steer);
    this.place();
    // the engine: its note with the speed, louder under throttle
    this.sounds.engineAt(Math.min(1, Math.abs(m.s.v) / m.h.top), Math.max(0, throttle));
    this.speedEl.textContent = `${mph(m.s.v)} mph`;
    this.camera(dt);
    // the traffic brakes for (and crashes into) the car
    this.d.world.city.roadCars = [this.roadCar(m)];
  }

  /** Put the car, the walker (its position is the car's, for presence) and you in the seat. */
  private place(): void {
    const m = this.mine!;
    const w = this.d.world;
    m.rig.root.position.set(m.s.x, 0, m.s.z);
    m.rig.root.rotation.y = m.s.yaw;
    w.walker.position.set(m.s.x, 0, m.s.z);
    w.walker.heading = m.s.yaw;
    w.walker.speed = Math.abs(m.s.v);
    const ch = w.player.character;
    m.rig.root.updateMatrixWorld(true);
    seatAt(ch as RemoteBody, this._v.copy(m.seat).applyMatrix4(m.rig.root.matrixWorld));
    ch.root.rotation.y = m.s.yaw;
    ch.root.visible = m.shown && this.view === 'chase';
    m.rig.lookOut(this.view === 'seat');
    ch.setMotion(0);
  }

  /** The other cars it can run into: the traffic, the ones others drive, the valet's on their way. */
  private traffic(): RoadCar[] {
    const city = this.d.world.city;
    return [...(city.traffic()?.cars() ?? []), ...city.valetCars, ...[...this.others.values()].map((o) => this.drawnCar(o))];
  }

  private hull(m: Mine): Hull {
    return { x: m.s.x, z: m.s.z, yaw: m.s.yaw, hl: m.hl, hw: m.hw };
  }

  private crash(speed: number): void {
    const now = performance.now();
    if (now - this.lastCrash < 350) return;
    this.lastCrash = now;
    const hard = Math.min(1, speed / 20);
    this.sounds.crash(hard);
    if (!calm()) this.shake = 0.25 + hard * 0.35;
  }

  /** C: from behind the car or from the driver's seat, looking ahead. */
  private otherView(): void {
    if (!this.mine) return;
    this.view = this.view === 'chase' ? 'seat' : 'chase';
    this.look.reset();
    this.cam.set = false;
  }

  /** The chase camera, or the driver's eyes, turned by the look; shaken by a crash. */
  private camera(dt: number): void {
    const m = this.mine!;
    const cam = this.d.engine.camera;
    this.look.update(dt, m.s.v, calm());
    if (this.view === 'seat') {
      cam.position.copy(this._v.copy(m.eye).applyMatrix4(m.rig.root.matrixWorld));
      // (straight ahead is a little down, over the bonnet)
      const yaw = m.s.yaw + this.look.yaw;
      const pitch = SEAT_DOWN + this.look.pitch;
      const c = Math.cos(pitch);
      cam.lookAt(this._w.set(Math.sin(yaw) * c, -Math.sin(pitch), Math.cos(yaw) * c).add(cam.position));
    } else this.chase(dt, m, cam);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = this.shake * 0.25;
      cam.position.x += (Math.random() - 0.5) * a;
      cam.position.y += (Math.random() - 0.5) * a;
    }
  }

  /**
   * Behind the car, swinging round after it as it turns, further back the faster it goes. It keeps
   * out of walls: along a wall it closes in as the wall comes near the line to it (the rays either
   * side feel it coming), and it backs off again slowly, so nothing makes it jump.
   */
  private chase(dt: number, m: Mine, cam: THREE.PerspectiveCamera): void {
    const c = this.cam;
    const back = 6.2 + Math.min(6, Math.abs(m.s.v) * 0.2) + m.hl * 0.4;
    if (!c.set) {
      c.yaw = m.s.yaw;
      c.back = back;
    }
    c.yaw += Math.atan2(Math.sin(m.s.yaw - c.yaw), Math.cos(m.s.yaw - c.yaw)) * (1 - Math.exp(-dt * 6));
    c.back += (back - c.back) * (1 - Math.exp(-dt * 3));
    const pivot = Math.max(1.4, m.height * 0.75);
    const from = { x: m.s.x, y: pivot, z: m.s.z };
    const city = this.d.world.city;
    const high = chaseOrbit(c.yaw, this.look, c.back, pivot + (m.shown ? 1 : 0.7), pivot);
    // (under the canopy, a roof)
    const over = (x: number, z: number) => Math.min(city.ceilingAt(x, z) ?? Infinity, city.ceilingAt(from.x, from.z) ?? Infinity) - 0.2;
    const o = underRoof(from, high, over(from.x + high.dir.x * high.far, from.z + high.dir.z * high.far));
    const col = this.d.world.collider;
    let room = o.far;
    for (const [side, ease] of FEELERS) {
      const cs = Math.cos(side);
      const sn = Math.sin(side);
      const dir = { x: o.dir.x * cs + o.dir.z * sn, y: o.dir.y, z: o.dir.z * cs - o.dir.x * sn };
      room = Math.min(room, (col.raycast(from, dir, o.far * ease + 0.3, 'boxes') - 0.3) * ease);
    }
    room = Math.max(1.2, room);
    // columns and palms, eased in as well as out, and only at a crawl: driving on, one is past
    // before it's in the way, and isn't worth a jolt
    // (and never so close that it's inside the car itself)
    const side = o.yaw - m.s.yaw;
    const body = Math.min(m.hl / Math.max(1e-3, Math.abs(Math.cos(side))), m.hw / Math.max(1e-3, Math.abs(Math.sin(side)))) + 0.6;
    const round = Math.abs(m.s.v) < ROUND_V ? Math.max(body, roomBefore(from, o.dir, o.far, col.posts, PLAZA_PALMS)) : o.far;
    if (!c.set) {
      c.far = room;
      c.round = round;
    }
    c.set = true;
    c.far = room < c.far ? room : c.far + (room - c.far) * (1 - Math.exp(-dt * 3));
    c.round += (round - c.round) * (1 - Math.exp(-dt * (round < c.round ? 10 : 3)));
    const far = Math.min(c.far, c.round);
    const pos = cam.position.set(from.x + o.dir.x * far, from.y + o.dir.y * far, from.z + o.dir.z * far);
    pos.y = Math.max(CAM_LOW, Math.min(pos.y, over(pos.x, pos.z)));
    // past the car, a little ahead of it the way you look
    const reach = Math.hypot(pos.x - from.x, pos.z - from.z) + 3;
    cam.lookAt(this._w.set(from.x + Math.sin(o.yaw) * 3, pivot - 0.3 + Math.tan(o.tilt) * reach, from.z + Math.cos(o.yaw) * 3));
  }

  private roadCar(m: Mine): RoadCar {
    return { x: m.s.x, z: m.s.z, yaw: m.s.yaw, v: m.s.v, hl: m.hl, hw: m.hw };
  }

  private drawnCar(d: Drawn): RoadCar {
    const kit = carKit(d.car);
    return { x: d.x, z: d.z, yaw: d.yaw, v: d.v, hl: kit.length / 2, hw: kit.width / 2 };
  }

  /** Other people standing near (x, z) on the ground floor (not driving). */
  private *walkersNear(x: number, z: number): Generator<[number, { x: number; z: number }]> {
    const link = this.d.link();
    if (!link) return;
    const now = serverNow();
    for (const [id, p] of link.players) {
      if (p.info.car || p.info.at) continue;
      const pose = p.track.at(now);
      if (!pose) continue;
      const px = pose.x / 100;
      const pz = pose.z / 100;
      if (Math.abs(px - x) < 6 && Math.abs(pz - z) < 6) yield [id, { x: px, z: pz }];
    }
  }

  // --- everyone else's cars -------------------------------------------------------------------

  /** Draw the cars others are driving, and every parked car, from the floor's roster. */
  private syncOthers(dt: number): void {
    const link = this.d.link();
    const onGround = this.d.world.zone === 'ground';
    this.group.visible = onGround;
    if (!link) return;
    const now = serverNow();
    const seen = new Set<number>();
    const parkedSeen = new Set<number>();
    const road: RoadCar[] = [];
    const consider = (id: number, info: PlayerInfo) => {
      if (info.parked && carItem(info.parked.car) && !(id === link.you?.id && this.mine)) {
        parkedSeen.add(id);
        const p = info.parked;
        const had = this.parked.get(id);
        if (!had || had.car !== p.car || Math.hypot(had.x - p.x / 100, had.z - p.z / 100) > 0.2) this.park(id, p.car, p.x / 100, p.z / 100, byteToYaw(p.r));
      }
    };
    for (const [id, p] of link.players) {
      consider(id, p.info);
      if (!p.info.car || !carItem(p.info.car)) continue;
      const pose = p.track.at(now);
      if (!pose) continue;
      seen.add(id);
      let d = this.others.get(id);
      if (!d || d.car !== p.info.car) {
        d?.rig.dispose();
        const rig = new Rig(p.info.car, this.d.mats);
        this.group.add(rig.root);
        d = { car: p.info.car, rig, x: pose.x / 100, z: pose.z / 100, yaw: byteToYaw(pose.r), v: 0 };
        this.others.set(id, d);
      }
      const x = pose.x / 100;
      const z = pose.z / 100;
      const step = Math.hypot(x - d.x, z - d.z);
      // a turn eased to the new heading, the short way round
      const yaw = byteToYaw(pose.r);
      const dy = Math.atan2(Math.sin(yaw - d.yaw), Math.cos(yaw - d.yaw));
      d.yaw += dy * Math.min(1, dt * 10);
      const along = step < 5 ? (x - d.x) * Math.sin(yaw) + (z - d.z) * Math.cos(yaw) : 0;
      d.rig.roll(along, Math.max(-0.5, Math.min(0.5, dy * 2)));
      if (dt > 0) d.v += (along / dt - d.v) * Math.min(1, dt * 8);
      d.x = x;
      d.z = z;
      d.rig.root.position.set(x, 0, z);
      d.rig.root.rotation.y = d.yaw;
      road.push(this.drawnCar(d));
      // the driver: seated in it (seen in an open car), not walking beside it
      const ch = this.remoteCharacter(id);
      if (ch) {
        const spec = CAR_SPECS[p.info.car]!;
        d.rig.root.updateMatrixWorld(true);
        seatAt(ch, this._v.set(...seated(spec)).applyMatrix4(d.rig.root.matrixWorld));
        ch.root.rotation.y = d.yaw;
        ch.root.visible = onGround && driverSeen(spec);
        ch.sit?.(CUSHION);
      }
    }
    const you = link.you;
    if (you) consider(you.id, you);
    for (const [id, d] of [...this.others]) {
      if (seen.has(id)) continue;
      d.rig.dispose();
      this.others.delete(id);
      this.remoteCharacter(id)?.sit?.(null);
    }
    // (your own, just left, stands until the floor's word on it arrives)
    for (const id of [...this.parked.keys()]) if (!parkedSeen.has(id) && !(id === link.you?.id && performance.now() < this.keepMine)) this.unpark(id);
    if (!this.mine) this.d.world.city.roadCars = road;
    else this.d.world.city.roadCars = [this.roadCar(this.mine), ...road];
  }

  private remoteCharacter(id: number): RemoteBody | undefined {
    return this.characterOf?.(id);
  }

  /** Where RemotePlayers' characters are found (the app sets it). */
  characterOf: ((id: number) => RemoteBody | undefined) | null = null;

  private park(id: number, car: string, x: number, z: number, yaw: number, rig?: Rig): void {
    this.unpark(id);
    const r = rig ?? new Rig(car, this.d.mats);
    if (!rig) this.group.add(r.root);
    r.root.position.set(x, 0, z);
    r.root.rotation.y = yaw;
    const kit = carKit(car);
    const solid = this.d.world.collider.box(x, z, kit.width, kit.length, yaw, 1.3);
    this.parked.set(id, { car, rig: r, x, z, yaw, v: 0, solid });
  }

  private unpark(id: number): void {
    const p = this.parked.get(id);
    if (!p) return;
    p.rig.dispose();
    if (p.solid) {
      const boxes = this.d.world.collider.boxes;
      const i = boxes.indexOf(p.solid);
      if (i >= 0) boxes.splice(i, 1);
    }
    this.parked.delete(id);
  }

  // --- keys -------------------------------------------------------------------------------------

  private onKey = (e: KeyboardEvent): void => {
    if (!this.mine) return;
    if (isTyping(e)) return;
    if (e.type === 'keyup') {
      this.keys.delete(e.code);
      return;
    }
    if (overlayCount() > 0) return;
    if (DRIVE_KEYS.some((a) => isKey(e, a))) {
      this.keys.add(e.code);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (isKey(e, 'interact')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (Math.abs(this.mine.s.v) > 3) {
        toast('Slow down to get out.');
        return;
      }
      this.getOut();
    } else if (isKey(e, 'horn')) {
      const now = performance.now();
      if (now - this.hornAt > 500) {
        this.hornAt = now;
        this.sounds.horn(0, 0.5);
      }
    } else if (isKey(e, 'carView')) {
      this.otherView();
    }
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  /** The traffic hit your car (or you hit it): the sound and the jolt. */
  hitByTraffic(speed: number): void {
    if (this.mine) this.crash(speed);
  }

  /** A car horn out on the street (the traffic's), `at` metres. */
  horn(at: { x: number; z: number }): void {
    const cam = this.d.engine.camera.position;
    this.sounds.horn(Math.hypot(at.x - cam.x, at.z - cam.z), 0.35);
  }

  /** A knock from the traffic: a thump. */
  knocked(speed: number): void {
    this.sounds.crash(Math.min(1, speed / 25) * 0.6);
  }

  dispose(): void {
    this.getOut(true);
    for (const off of this.offs) off();
    removeEventListener('keydown', this.onKey);
    removeEventListener('keyup', this.onKey);
    removeEventListener('blur', this.onBlur);
    for (const id of [...this.parked.keys()]) this.unpark(id);
    for (const d of this.others.values()) d.rig.dispose();
    this.others.clear();
    this.sounds.dispose();
    this.hud.remove();
    this.group.removeFromParent();
  }
}

