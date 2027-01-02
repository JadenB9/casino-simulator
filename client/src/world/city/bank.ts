// A bank of elevators (shared/src/lifts.ts says where): a front of stone with a metal portal round
// each car's opening; over each the display that counts its car in and the lamp that lights when it's
// there, and the call buttons beside them (landing.ts); behind each opening a car panelled in wood with
// a mirror, a rail and a lit ceiling; and the doors, two leaves in the hall and the car's own two
// behind them, that part in the middle and slide into the piers. Each leaf reaches in behind its
// jamb and the lintel, so a shut door shows nothing past it.
//
// 2.2: each door has a frosted window the floors' light goes by behind, and the car a display over
// its doors (liftface.ts). 2.2.2: the cars go about their business and come when they're called
// (cars.ts), and the casino's elevator is a bank like the others, set into the lobby's wall (entrance.ts).
//
// The static pieces go into the zone's Batch (for the casino, the floor's own, in the lobby's
// room, so they cost no draw calls of their own and hide with the lobby); the doors are one
// instanced mesh for the bank, the cars' button panels one mesh with one canvas, what shows in the
// hall another.

import * as THREE from 'three';
import type { Batch } from '../batch.ts';
import type { GlowMerge } from '../lighting.ts';
import type { Mats } from '../materials.ts';
import type { Collider, Box } from '../collision.ts';
import { GLOW } from '../lighting.ts';
import { CAR_DEPTH_CM, CAR_DOOR_CM, CAR_PITCH_CM, carCentre, type LiftBank } from '../../../../shared/src/lifts.ts';
import { LEAVES, LIVE_RATIO, PLATE, glassMaterial, liveDisplay, paneGeometry } from './liftface.ts';
import { Cars, lineUp, PASSABLE, rolled, type Sensed } from './cars.ts';
import { DISPLAY, landing, landingMaterial, landingPart, shaftAt } from './landing.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOORS } from '../../../../shared/src/lifts.ts';
import { serverNow } from '../../net/clock.ts';

export { panelTexture } from './liftface.ts';

/** Metres: the pitch of the cars, their door openings, how deep they are. */
export const PITCH = CAR_PITCH_CM / 100;
export const DOOR_W = CAR_DOOR_CM / 100;
export const DEPTH = CAR_DEPTH_CM / 100;
/** The front wall's thickness, the doors' height, the car's ceiling. */
const FRONT = 0.25;
export const DOOR_H = 2.25;
export const CAR_H = 2.45;
/** The end piers either side of the bank. */
const END = 0.4;

/** 1.3: a bank's front, pier to pier (m): what a wall's opening for it must be, to the centimetre. */
export function bankSpan(cars: number): number {
  return cars * PITCH + 2 * END;
}
/** Standing this near a car's doorway (m, either side) calls it, and keeps its doors open. */
const SENSE = 2.4;
/** In the car, this near its doors (m) is on your way out. */
const LEAVING = 0.72;
/** A door's window: wide, high, its foot (m); the leaf's thickness. */
const PANE = { w: 0.2, h: 1.3, y: 0.74 } as const;
const LEAF = 0.035;
/** Where the leaves run (m behind the front): the hall's pair, and the car's own behind them, which lags a little. */
const RUN = [-0.085, -0.165] as const;
const LAG = 0.07;
/** A leaf's width: half the opening, and 2 cm in behind the jamb. */
const LEAF_W = DOOR_W / 2 + 0.02;

export interface CarBox {
  /** The car's floor, world metres (a rect, axis-aligned since banks face along x or z). */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface BankOpts {
  /** How tall the front stands (the room's ceiling, or less for a free-standing bank). */
  height: number;
  /** The front's cladding and its portal trims (materials.ts names). */
  clad: string;
  trim: string;
  /** The doors' finish. */
  door: string;
  /** How near its doors somebody calls a car (m); SENSE if not given. */
  sense?: number;
}

/** Local (bank) to world: +z out of the doors, +x to the left looking out. */
function frame(b: LiftBank): THREE.Matrix4 {
  const yaw = (b.r / 256) * Math.PI * 2;
  return new THREE.Matrix4().makeRotationY(yaw).setPosition(b.x / 100, 0, b.z / 100);
}

/** What an elevator lets you hear (City plays it, when you're near). */
export interface LiftEars {
  bell(car: number, down: boolean): void;
  doors(car: number, opening: boolean): void;
  pressed(car: number): void;
}

export class Bank {
  /** The cars' ceiling (m), for the follow camera. */
  readonly ceiling = CAR_H;
  readonly group = new THREE.Group();
  readonly yaw: number;
  readonly cars: CarBox[] = [];
  /** Where the cars are, and how open their doors. */
  readonly run: Cars;
  /** A car that's taking someone somewhere: its doors stay shut whoever stands there. */
  held = -1;
  private readonly doorBoxes: Box[] = [];
  private readonly doors: THREE.InstancedMesh;
  private readonly panes: THREE.InstancedMesh;
  private readonly plates: THREE.MeshBasicMaterial;
  private readonly local: THREE.Matrix4;
  private readonly centres: { x: number; z: number }[] = [];
  private readonly m = new THREE.Matrix4();
  /** The bell, the doors and the buttons (sound.ts), when there are ears. */
  ears: LiftEars | null = null;
  private readonly sense: number;
  private readonly sensed: Sensed[] = [];

  constructor(
    readonly spec: LiftBank,
    batch: Batch,
    glow: GlowMerge,
    mats: Mats,
    col: Collider,
    opts: BankOpts,
    panels: THREE.Texture,
  ) {
    this.group.name = `lifts:${spec.zone}`;
    this.yaw = (spec.r / 256) * Math.PI * 2;
    this.local = frame(spec);
    const N = spec.cars;
    this.sense = opts.sense ?? SENSE;
    this.run = new Cars(spec.zone, N, serverNow, {
      bell: (i, down) => this.ears?.bell(i, down),
      doors: (i, opening) => this.ears?.doors(i, opening),
      pressed: (i) => this.ears?.pressed(i),
    });
    const span = bankSpan(N);
    const clad = mats.get(opts.clad);
    const trim = mats.get(opts.trim);
    // the cars are panelled in the casino's wainscot
    const wood = mats.get('wainscot');
    const H = opts.height;
    const L = this.local;
    // a box in bank space: x from a to b, y, z
    const box = (mat: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, uv?: number) => {
      const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
      batch.add(g, mat, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).premultiply(L), uv);
    };
    // the cars' back wall; the end piers reach a little further, so no two backs share a plane
    const back = -DEPTH - 0.05;
    // car i's middle along the front, in bank space (+x is to the left looking out)
    const cx = (i: number) => -(i - (N - 1) / 2) * PITCH;
    // the ends: solid piers the full depth
    box(clad, span / 2 - END, span / 2, 0, H, back - 0.03, 0, 1.2);
    box(clad, -span / 2, -span / 2 + END, 0, H, back - 0.03, 0, 1.2);
    // the piers between the openings, and the lintel over them
    for (let i = 0; i <= N; i++) {
      const a = i === 0 ? -span / 2 + END : cx(N - i) + DOOR_W / 2;
      const c = i === N ? span / 2 - END : cx(N - 1 - i) - DOOR_W / 2;
      if (c - a > 0.01) box(clad, a, c, 0, DOOR_H, -FRONT, 0, 1.2);
    }
    box(clad, -span / 2 + END, span / 2 - END, DOOR_H, H, -FRONT, 0, 1.2);
    // a bronze cornice along the top, and the top closed over the cars
    box(trim, -span / 2 - 0.04, span / 2 + 0.04, H - 0.14, H, 0, 0.05);
    box(clad, -span / 2 + END, span / 2 - END, H - 0.1, H, back, -FRONT, 1.2);
    // the cars: walls between them (up to the ceiling slab), the back, the ceiling, the floor
    for (let i = 0; i <= N; i++) {
      const x = -(i - N / 2) * PITCH;
      box(wood, x - 0.1, x + 0.1, 0, CAR_H, back, -FRONT, 1.4);
    }
    box(wood, -N * PITCH / 2, N * PITCH / 2, 0, CAR_H, back, -DEPTH, 1.4);
    box(clad, -N * PITCH / 2, N * PITCH / 2, CAR_H, CAR_H + 0.1, back, -FRONT, 1.2);
    const mirror = mats.get('mirror');
    // matte in the car: a polished floor or chrome sill under the lobby's lights and the zone's sun
    // throws a specular hot spot at your feet, and the glow blooms it into a blob
    const steel = mats.get('steel');
    const floor = mats.get('lift-floor');
    const slot = mats.get('marble-black');
    const hall: THREE.BufferGeometry[] = [];
    for (let i = 0; i < N; i++) {
      const c = cx(i);
      const w = PITCH - 0.2;
      box(floor, c - w / 2, c + w / 2, 0, 0.012, -DEPTH, -FRONT + 0.001, 0.9);
      // the sill in the doorway, with the grooves the leaves run in
      box(steel, c - DOOR_W / 2, c + DOOR_W / 2, 0, 0.014, -FRONT, 0.01);
      for (const z of RUN) box(slot, c - DOOR_W / 2, c + DOOR_W / 2, 0.013, 0.017, z - 0.007, z + 0.007);
      // bronze linings in the opening, over the piers' cut faces
      box(trim, c - DOOR_W / 2, c - DOOR_W / 2 + 0.025, 0, DOOR_H, -FRONT - 0.004, 0.035);
      box(trim, c + DOOR_W / 2 - 0.025, c + DOOR_W / 2, 0, DOOR_H, -FRONT - 0.004, 0.035);
      box(trim, c - DOOR_W / 2, c + DOOR_W / 2, DOOR_H - 0.025, DOOR_H, -FRONT - 0.004, 0.035);
      // the portal: a bronze architrave standing proud of the marble
      box(trim, c - DOOR_W / 2 - 0.12, c - DOOR_W / 2, 0, DOOR_H + 0.12, 0, 0.035);
      box(trim, c + DOOR_W / 2, c + DOOR_W / 2 + 0.12, 0, DOOR_H + 0.12, 0, 0.035);
      box(trim, c - DOOR_W / 2, c + DOOR_W / 2, DOOR_H, DOOR_H + 0.12, 0, 0.035);
      // inside: the mirror on the back wall, the rail, the lit ceiling
      box(mirror, c - 0.62, c + 0.62, 0.95, 2.2, -DEPTH, -DEPTH + 0.008);
      box(steel, c - 0.7, c + 0.7, 0.9, 0.94, -DEPTH + 0.05, -DEPTH + 0.09);
      box(steel, c - 0.66, c - 0.62, 0.9, 0.94, -DEPTH, -DEPTH + 0.05);
      box(steel, c + 0.62, c + 0.66, 0.9, 0.94, -DEPTH, -DEPTH + 0.05);
      glow.add(new THREE.BoxGeometry(w - 0.5, 0.012, DEPTH - FRONT - 0.5), GLOW.soft, new THREE.Matrix4().makeTranslation(c, CAR_H - 0.006, (-DEPTH - FRONT) / 2).premultiply(L));
      // the display and the lamp over the doors; the call buttons' plate right of them (a single car's too)
      hall.push(landingPart('display', i, false, DISPLAY.w, DISPLAY.h, c, DOOR_H + 0.3, 0.03));
      box(trim, c - DISPLAY.w / 2 - 0.014, c + DISPLAY.w / 2 + 0.014, DOOR_H + 0.3 - DISPLAY.h / 2 - 0.014, DOOR_H + 0.3 + DISPLAY.h / 2 + 0.014, 0, 0.027);
      hall.push(landingPart('lamp', i, false, 0.4, 0.024, c, DOOR_H + 0.475, 0.024));
      box(trim, c - 0.214, c + 0.214, DOOR_H + 0.475 - 0.021, DOOR_H + 0.475 + 0.021, 0, 0.021);
      if (i === 0 || N === 1) {
        const px = c - DOOR_W / 2 - 0.34;
        box(trim, px - 0.06, px + 0.06, 0.98, 1.3, 0, 0.012);
        for (const [y, down] of [[1.21, false], [1.07, true]] as const) {
          batch.add(new THREE.CylinderGeometry(0.036, 0.038, 0.012, 24).rotateX(Math.PI / 2), steel, new THREE.Matrix4().makeTranslation(px, y, 0.016).premultiply(L));
          hall.push(landingPart('button', i, down, 0.07, 0.07, px, y, 0.0255));
        }
      }
      this.sensed.push({ near: false, you: false, others: 0 });
      const w0 = new THREE.Vector3(c - w / 2, 0, -DEPTH).applyMatrix4(L);
      const w1 = new THREE.Vector3(c + w / 2, 0, -FRONT).applyMatrix4(L);
      this.cars.push({ x0: Math.min(w0.x, w1.x), x1: Math.max(w0.x, w1.x), z0: Math.min(w0.z, w1.z), z1: Math.max(w0.z, w1.z) });
      const cc = carCentre(spec, i);
      this.centres.push({ x: cc.x / 100, z: cc.z / 100 });
    }
    // each car's plate of buttons inside, beside its door: one mesh, one canvas (liftface.ts); over the
    // doors inside, the display that counts
    const planes: THREE.BufferGeometry[] = [];
    const live: THREE.BufferGeometry[] = [];
    for (let i = 0; i < N; i++) {
      const c = cx(i);
      const cop = new THREE.PlaneGeometry(PLATE.wide, PLATE.high);
      cop.rotateY(Math.PI);
      cop.translate(c - DOOR_W / 2 - 0.13, 1.32, -FRONT - 0.006);
      planes.push(cop);
      const d = new THREE.PlaneGeometry(0.15 * LIVE_RATIO, 0.15);
      d.rotateY(Math.PI);
      d.translate(c, (DOOR_H + CAR_H) / 2, -FRONT - 0.006);
      live.push(d);
    }
    const merged = mergePlanes(planes);
    merged.applyMatrix4(L);
    this.plates = new THREE.MeshBasicMaterial({ map: panels, color: new THREE.Color(1, 1, 1).multiplyScalar(1.15) });
    this.plates.name = 'lift-plates';
    const signs = new THREE.Mesh(merged, this.plates);
    signs.name = 'lift-plates';
    const display = new THREE.Mesh(mergePlanes(live).applyMatrix4(L), liveDisplay().material);
    display.name = 'lift-live';
    const landings = new THREE.Mesh(mergeGeometries(hall).applyMatrix4(L), landingMaterial());
    landings.name = 'lift-landing';
    this.group.add(signs, display, landings);

    // the doors: two brushed leaves in the hall and two to the car, parted from the middle. They meet
    // there, and their far edges are in behind the jambs
    const panelGeo = new THREE.BoxGeometry(LEAF_W, DOOR_H - 0.008, LEAF);
    this.doors = new THREE.InstancedMesh(panelGeo, mats.get(opts.door), N * LEAVES);
    this.doors.name = 'lift-doors';
    this.doors.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // the windows ride on the doors (the same places, so nothing more to move)
    this.panes = new THREE.InstancedMesh(paneGeometry(PANE.w, PANE.h, PANE.y - DOOR_H / 2, LEAF, 'both', -DOOR_H / 2), glassMaterial(), N * LEAVES);
    this.panes.name = 'lift-glass';
    this.panes.instanceMatrix = this.doors.instanceMatrix;
    this.group.add(this.doors, this.panes);
    this.writeDoors();
    this.doors.computeBoundingSphere();
    this.panes.boundingSphere = this.doors.boundingSphere;

    // what the walker and the camera bump into
    const wbox = (x0: number, x1: number, z0: number, z1: number, top: number, o: { walk?: boolean; cam?: boolean; bottom?: number } = {}) => {
      const p = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2).applyMatrix4(L);
      return col.box(p.x, p.z, x1 - x0, z1 - z0, this.yaw, top, o);
    };
    wbox(span / 2 - END, span / 2, back, 0, H);
    wbox(-span / 2, -span / 2 + END, back, 0, H);
    for (let i = 0; i <= N; i++) {
      const a = i === 0 ? -span / 2 + END : cx(N - i) + DOOR_W / 2;
      const c = i === N ? span / 2 - END : cx(N - 1 - i) - DOOR_W / 2;
      if (c - a > 0.01) wbox(a, c, -FRONT, 0, DOOR_H);
      const x = -(i - N / 2) * PITCH;
      wbox(x - 0.1, x + 0.1, back, -FRONT, CAR_H);
    }
    wbox(-span / 2, span / 2, -FRONT, 0, H, { walk: false, bottom: DOOR_H });
    wbox(-N * PITCH / 2, N * PITCH / 2, back, -DEPTH, CAR_H);
    for (let i = 0; i < N; i++) this.doorBoxes.push(wbox(cx(i) - DOOR_W / 2, cx(i) + DOOR_W / 2, -0.12, -0.05, DOOR_H));
  }

  /** The car a point stands in, or -1. */
  carAt(x: number, z: number, margin = 0): number {
    return this.cars.findIndex((c) => x >= c.x0 - margin && x <= c.x1 + margin && z >= c.z0 - margin && z <= c.z1 + margin);
  }

  /** The middle of car i's floor (world metres). */
  centre(i: number): { x: number; z: number } {
    return this.centres[i]!;
  }

  /** The middle of car i's doorway, on the hall side (world metres). */
  doorway(i: number): { x: number; z: number } {
    const p = new THREE.Vector3(-(i - (this.spec.cars - 1) / 2) * PITCH, 0, 0.1).applyMatrix4(this.local);
    return { x: p.x, z: p.z };
  }

  /** The car whose doorway is nearest (x, z), and how far. */
  nearest(x: number, z: number): { car: number; d: number } {
    let car = 0;
    let d = Infinity;
    for (let i = 0; i < this.spec.cars; i++) {
      const w = this.doorway(i);
      const k = Math.hypot(w.x - x, w.z - z);
      if (k < d) {
        d = k;
        car = i;
      }
    }
    return { car, d };
  }

  /** A walker's step `p` at velocity `v`, eased toward the middle of the doorway they're walking at. */
  lineUp(p: { x: number; z: number }, v: { x: number; y: number }, dt: number): void {
    const { car, d } = this.nearest(p.x, p.z);
    if (d > 2) return;
    const w = this.doorway(car);
    // (out of the car, and along the wall)
    const [ox, oz] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [dx, dz] = [p.x - w.x, p.z - w.z];
    const k = lineUp(dx * ox + dz * oz, dx * oz - dz * ox, v.x * ox + v.y * oz, v.x * oz - v.y * ox, dt);
    p.x += oz * k;
    p.z -= ox * k;
  }

  /** Call car i: its doors open for a while, at once if it's here. */
  call(i: number): void {
    this.run.call(i);
  }

  isOpen(i: number): boolean {
    return (this.run.cars[i]?.open ?? 0) >= PASSABLE;
  }

  isShut(i: number): boolean {
    return (this.run.cars[i]?.open ?? 0) <= 0.001;
  }

  /** Car i has been called and is on its way. */
  isComing(i: number): boolean {
    return this.run.cars[i]?.coming ?? false;
  }

  /** Car i here with its doors shut (arriving in it: they open once it has "stopped"). */
  shut(i: number): void {
    this.run.arrive(i);
    this.writeDoors();
    this.show();
  }

  /** Every frame: who's at or in each car (you first in `people`), the cars, the doors' travel, the collision. */
  update(dt: number, people: Iterable<{ x: number; z: number }>): void {
    const N = this.spec.cars;
    for (const s of this.sensed) {
      s.near = s.you = false;
      s.others = 0;
    }
    let you = true;
    for (const p of people) {
      const inCar = this.carAt(p.x, p.z, 0.05);
      const s = this.sensed[inCar];
      if (!s) {
        // (the doors you're nearest, not every pair in reach)
        const n = this.nearest(p.x, p.z);
        if (n.d < this.sense) this.sensed[n.car]!.near = true;
      } else if (you) s.you = true;
      else {
        s.others++;
        const w = this.doorway(inCar);
        if (Math.hypot(w.x - p.x, w.z - p.z) < LEAVING) s.near = true;
      }
      you = false;
    }
    const moved = this.run.update(dt, this.sensed, this.held);
    for (let i = 0; i < N; i++) {
      const b = this.doorBoxes[i]!;
      const open = this.run.cars[i]!.open;
      b.walk = open < PASSABLE;
      b.cam = open < 0.3;
    }
    if (moved) this.writeDoors();
    landing.uTick.value = (landing.uTick.value + dt) % 1000;
    this.show();
  }

  /** What the hall shows of the cars (one material for every bank: the one you're at writes it). */
  private show(): void {
    let called = false;
    this.run.cars.forEach((c, i) => {
      landing.uCars.value[i]!.set(rolled(c.level), c.dir, c.open > 0 ? 1 : Math.min(1, c.lit * 2), shaftAt(c.level - this.run.home));
      called ||= c.coming;
    });
    const up = this.run.home < FLOORS[0]!.level;
    const down = this.run.home > FLOORS.at(-1)!.level;
    landing.uWays.value.set(up ? 1 : 0, down ? 1 : 0);
    landing.uCall.value.set(called && up ? 1 : 0, called && !up ? 1 : 0);
  }

  private writeDoors(): void {
    const N = this.spec.cars;
    for (let i = 0; i < N; i++) {
      const c = -(i - (N - 1) / 2) * PITCH;
      RUN.forEach((z, k) => {
        // eased: quick to start, settling at the end (a real operator's S-curve)
        const t = Math.max(0, Math.min(1, (this.run.cars[i]!.open - (k ? LAG : 0)) / (1 - LAG)));
        const slide = t * t * (3 - 2 * t) * (DOOR_W / 2 - 0.02);
        for (const side of [-1, 1]) {
          this.m.makeTranslation(c + side * (LEAF_W / 2 + slide), (DOOR_H - 0.008) / 2 + 0.004, z).premultiply(this.local);
          this.doors.setMatrixAt(i * LEAVES + k * 2 + (side < 0 ? 0 : 1), this.m);
        }
      });
    }
    this.doors.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    // (its own plates, picture and all; the displays', landings' and glass's materials are every bank's)
    for (const o of this.group.children) if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
    this.plates.map?.dispose();
    this.plates.dispose();
    this.group.removeFromParent();
  }
}

function mergePlanes(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  for (const g of list) {
    const n = g.toNonIndexed();
    pos.push(...(n.getAttribute('position').array as Float32Array));
    uv.push(...(n.getAttribute('uv').array as Float32Array));
    g.dispose();
    n.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
