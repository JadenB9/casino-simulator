// The valet out front: the podium with its key box and sign, the valet behind it, and the cars
// called round to the curb. A call (the floor's `car` message, everyone hears it) plays out on the
// server's clock, so everyone out front sees the same thing: the car comes out of the lot and down
// the drive into its space, a runner gets out of the driver's door and hands the keys over, the
// car waits at the curb, and when its time is up (or it's sent back) it drives off into the other
// lot. Where it drives, and that it's clear of everything there, is drives.ts's.

import * as THREE from 'three';
import { ARRIVE_MS, CURB, VALET_ATTENDANT, VALET_STAND, type CarCall } from '../../../../shared/src/valet.ts';
import { carItem } from '../../../../shared/src/items.ts';
import type { Look } from '../../../../shared/src/look.ts';
import { uniformOutfit } from '../characters.ts';
import type { Box, Collider } from '../collision.ts';
import type { Character, CharacterFactoryExt } from '../contract.ts';
import type { Spot } from '../interact.ts';
import { turnToward } from '../npcs.ts';
import { MatBatch, carKit, carShadow, loadCar, wheelMatrix } from './models.ts';
import { shadowMesh } from './lot.ts';
import type { CarMaterials } from './materials.ts';
import type { RoadCar } from '../city/parking.ts';
import { DRIVE_S, callKey, calledCar, timetable, type Times } from './drives.ts';

/** The valets' uniform: a black vest over a white shirt, a red tie's worth of colour in the vest. */
const VALET_LOOKS: Look[] = [
  { v: 1, body: 'm', outfit: uniformOutfit('vest', 4), skin: 2, hair: '#1b1512', top: '#5c1a1f', bottom: '#15161a', shoes: '#0c0c0e' },
  { v: 1, body: 'f', outfit: uniformOutfit('vest', 3), skin: 5, hair: '#0e0c0b', top: '#5c1a1f', bottom: '#15161a', shoes: '#0c0c0e' },
];

/** The attendant faces the guest's side of the podium. */
const STAND_YAW = VALET_ATTENDANT.yaw;
/** A call is remembered this long after its time was up (ms): the others' waiting goes by it. */
const REMEMBER_MS = 40_000;
const WALK = 1.35;

/**
 * A car rigged to drive: its body, and its four wheels to turn (v7: and the front two to steer),
 * its lamps on. The light model until the full one is in (fetched the first time that car is out).
 */
export class Rig {
  readonly root = new THREE.Group();
  private readonly wheels: THREE.Group[] = [];
  private parts: THREE.Mesh[] = [];
  private spin = 0;
  private gone = false;
  private inside = false;
  readonly radius: number;
  readonly half: number;

  constructor(readonly car: string, private readonly mats: CarMaterials) {
    const kit = carKit(car);
    this.radius = kit.wheels[0]!.y;
    this.half = kit.width / 2;
    // v8: its shadow on the road (shared by every rig of this car: not one of the rig's own to dispose)
    this.root.add(shadowMesh(carShadow(car), mats.shadow, 'car-shadow'));
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Group();
      w.matrixAutoUpdate = false;
      w.matrix.copy(wheelMatrix(kit, i));
      this.wheels.push(w);
      this.root.add(w);
    }
    this.build();
    if (!kit.full)
      void loadCar(car).then((got) => {
        if (got && !this.gone) this.build();
      });
  }

  /** The meshes, from the best model there is now. */
  private build(): void {
    this.clear();
    const at = new THREE.Matrix4();
    const add = (parent: THREE.Object3D, b: MatBatch) => {
      for (const [m, g] of b.build()) {
        const mesh = new THREE.Mesh(g, this.mats.get(m));
        mesh.name = `car-${m}`;
        this.parts.push(mesh);
        parent.add(mesh);
      }
    };
    add(this.root, new MatBatch().body({ id: this.car, matrix: at, on: true }));
    // (one wheel's geometry, drawn four times)
    const wheel = new MatBatch().wheel(this.car, at).build();
    for (const w of this.wheels)
      for (const [m, g] of wheel) {
        const mesh = new THREE.Mesh(g, this.mats.get(m));
        this.parts.push(mesh);
        w.add(mesh);
      }
    if (this.inside) this.tint(false);
  }

  /** Seen from the driver's seat: its own tinted glass out of the way (it's made to be looked at from outside). */
  lookOut(on: boolean): void {
    if (on === this.inside) return;
    this.inside = on;
    this.tint(!on);
  }

  private tint(on: boolean): void {
    for (const p of this.parts) if (p.name === 'car-window' || p.name === 'car-tint') p.visible = on;
  }

  private clear(): void {
    for (const g of new Set(this.parts.map((p) => p.geometry))) g.dispose();
    for (const p of this.parts) p.removeFromParent();
    this.parts = [];
  }

  /** Roll the wheels on by `d` metres (v7: the front pair turned `steer` radians, left +). */
  roll(d: number, steer = 0): void {
    this.spin += d / this.radius;
    const kit = carKit(this.car);
    this.wheels.forEach((w, i) => {
      w.matrix.copy(wheelMatrix(kit, i, this.spin));
      // (the front wheels are the first two: turned about their own middle)
      if (steer && i < 2) {
        const p = kit.wheels[i]!;
        _steer.makeRotationY(steer);
        w.matrix.premultiply(_toO.makeTranslation(-p.x, -p.y, -p.z)).premultiply(_steer).premultiply(_back.makeTranslation(p.x, p.y, p.z));
      }
    });
  }

  dispose(): void {
    this.gone = true;
    this.root.removeFromParent();
    this.clear();
  }
}

const _steer = new THREE.Matrix4();
const _toO = new THREE.Matrix4();
const _back = new THREE.Matrix4();

interface Out {
  call: CarCall;
  rig: Rig;
  /** How far along its way it was last frame (to roll the wheels by the difference). */
  d: number;
  leaving: boolean;
  /** On its way in or out just now (not waiting at the curb), and how fast (m/s). */
  moving: boolean;
  v: number;
  runner: { ch: Character; t: number; to: THREE.Vector3; back: THREE.Vector3; handed: boolean; gone: boolean } | null;
  /** While it stands at the curb, it's in the way like any car. */
  solid: Box | null;
}

export interface ValetDeps {
  mats: CarMaterials;
  characters: CharacterFactoryExt;
  col: Collider;
  /** Server time now (ms). */
  now(): number;
  /** Your account id (your own car's keys come to you), and where you stand. */
  me(): number | null;
  player: THREE.Vector3;
  /** The valet's E: open the valet's panel. */
  onUse(): void;
  /** Your car is at the curb and the keys are in your hand. */
  onKeys?(call: CarCall): void;
  /** Build a podium, key box and sign (the city builds the real podium; the dev page wants one). */
  podium?: boolean;
}

export class Valet {
  readonly group = new THREE.Group();
  /** Cars out, by call (`id:at`): a player's new car and the one it replaces, driving off, can both be. */
  private readonly out = new Map<string, Out>();
  /** Every call lately, and when each car really drives in and out (drives.ts). */
  private calls: CarCall[] = [];
  private times = new Map<string, Times>();
  private readonly staff: Character;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly extra: { dispose(): void }[] = [];

  constructor(private readonly deps: ValetDeps) {
    this.group.name = 'valet';
    if (deps.podium) this.buildStand();
    this.staff = deps.characters.create(VALET_LOOKS[0]!, '');
    this.staff.setName('');
    this.staff.root.position.set(VALET_ATTENDANT.x, 0, VALET_ATTENDANT.z);
    this.staff.root.rotation.y = STAND_YAW;
    this.group.add(this.staff.root);
    deps.col.post(VALET_ATTENDANT.x, VALET_ATTENDANT.z, 0.3, 1.9, { cam: false });
  }

  load(): Promise<unknown> {
    return Promise.all(VALET_LOOKS.map((l) => this.deps.characters.load(l).catch(() => {})));
  }

  /** A podium in walnut and brass, a key box on a post behind it, and a sign on the sidewalk (stand-ins for the city's). */
  private buildStand(): void {
    const { x, z } = VALET_STAND;
    const b = new MatBatch();
    const wood = '#3a2416';
    const brass = '#9a7732';
    b.add('trim', new THREE.BoxGeometry(0.62, 1.05, 0.5).translate(x, 0.525, z), wood);
    b.add('trim', new THREE.BoxGeometry(0.72, 0.05, 0.62).rotateZ(-0.12).translate(x - 0.02, 1.1, z), wood);
    b.add('metal', new THREE.BoxGeometry(0.66, 0.04, 0.54).translate(x, 0.04, z), brass);
    // a brass rail round the front panel, not a sheet of it
    for (const y of [0.18, 0.92]) b.add('metal', new THREE.BoxGeometry(0.02, 0.025, 0.5).translate(x - 0.315, y, z), brass);
    for (const d of [-0.24, 0.24]) b.add('metal', new THREE.BoxGeometry(0.02, 0.76, 0.025).translate(x - 0.315, 0.55, z + d), brass);
    // a reading lamp on the desk
    b.add('metal', new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6).translate(x + 0.2, 1.23, z + 0.18), brass);
    b.add('glow', new THREE.CylinderGeometry(0.06, 0.035, 0.05, 12).translate(x + 0.16, 1.34, z + 0.18), '#ffe7b8');
    // the key box: a cabinet on a post, rows of hooks
    const kx = x + 1.5;
    const kz = z + 0.9;
    b.add('trim', new THREE.BoxGeometry(0.12, 1.4, 0.12).translate(kx, 0.7, kz), '#1d1e21');
    b.add('trim', new THREE.BoxGeometry(0.16, 0.8, 0.62).translate(kx, 1.65, kz), wood);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) b.add('metal', new THREE.BoxGeometry(0.03, 0.05, 0.02).translate(kx - 0.09, 1.38 + r * 0.16, kz - 0.22 + c * 0.11), brass);
    // the sign's frame (its face is drawn below)
    const sx = x - 1.3;
    const sz = z - 1.1;
    for (const d of [-0.28, 0.28]) b.add('metal', new THREE.CylinderGeometry(0.015, 0.015, 1.25, 6).translate(sx, 0.62, sz + d), brass);
    b.add('trim', new THREE.BoxGeometry(0.05, 0.62, 0.62).translate(sx, 0.95, sz), '#15161a');
    for (const [m, geo] of b.build()) {
      this.geos.push(geo);
      this.group.add(new THREE.Mesh(geo, this.deps.mats.get(m)));
    }
    // the sign's face, both sides: VALET in brass capitals, what it costs underneath
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = '#15161a';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#b8913f';
    g.lineWidth = 4;
    g.strokeRect(14, 14, 228, 228);
    g.fillStyle = '#d8b25a';
    g.textAlign = 'center';
    g.font = '600 58px "Playfair Display", Georgia, serif';
    g.fillText('VALET', 128, 112);
    g.font = '500 22px "Inter", Arial, sans-serif';
    g.fillStyle = '#cfc6b4';
    g.fillText('CARS BROUGHT ROUND', 128, 158);
    g.fillText('BUY AT THE STAND', 128, 190);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#b9b2a6' });
    const face = new THREE.PlaneGeometry(0.58, 0.58);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(face, mat);
      m.position.set(sx + side * 0.029, 0.95, sz);
      m.rotation.y = side * Math.PI / 2;
      this.group.add(m);
    }
    this.extra.push(tex, mat, face);
    this.deps.col.box(x, z, 0.62, 0.5, 0, 1.1, { cam: false });
    this.deps.col.post(kx, kz, 0.12, 2);
    this.deps.col.post(sx, sz, 0.35, 1.3, { cam: false });
  }

  /** E at the podium: from the lobby side or either end. */
  *spots(p: THREE.Vector3): Iterable<Spot> {
    const { x, z } = VALET_STAND;
    const d = Math.max(0, Math.hypot(p.x - x, p.z - z) - 0.4);
    if (d < 2.2) yield { key: 'valet', x, z, d, label: 'Valet', any: d < 0.9, use: () => this.deps.onUse() };
  }

  /** The floor says a car was called (or sent back). */
  hear(call: CarCall): void {
    const key = callKey(call);
    const same = this.out.get(key);
    // v7: its owner got in and drove it off: it's their car on the road now, not the valet's
    if (call.taken) {
      this.drop(key);
      this.plan((c) => callKey(c) !== key);
      return;
    }
    if (same) {
      same.call = call;
      this.plan();
      return;
    }
    // a different car of theirs in the same space: the old one drives off now
    const now = this.deps.now();
    for (const o of this.out.values()) if (o.call.id === call.id && o.call.until > now) o.call = { ...o.call, until: now };
    if (!carItem(call.car) || call.slot >= CURB.length || call.until <= now) return;
    const rig = new Rig(call.car, this.deps.mats);
    rig.root.visible = false;
    this.group.add(rig.root);
    this.out.set(key, { call, rig, d: 0, leaving: false, moving: false, v: 0, runner: null, solid: null });
    this.plan();
  }

  /** Work out again when each car drives, now that the calls changed (`keep`: those still going). */
  private plan(keep: (c: CarCall) => boolean = () => true): void {
    const now = this.deps.now();
    // (a car already gone is remembered a while: another may be waiting where it is because of it)
    this.calls = [...this.calls.filter((c) => !this.out.has(callKey(c)) && c.until + REMEMBER_MS > now), ...[...this.out.values()].map((o) => o.call)].filter(keep);
    this.times = timetable(this.calls, now, this.times);
  }

  /** The cars on their way in or out now, as the road's (for the driving and the walker to keep clear of). */
  cars(): RoadCar[] {
    const list: RoadCar[] = [];
    for (const o of this.out.values()) {
      if (!o.moving) continue;
      const kit = carKit(o.call.car);
      list.push({ x: o.rig.root.position.x, z: o.rig.root.position.z, yaw: o.rig.root.rotation.y, v: o.v, hl: kit.length / 2, hw: kit.width / 2 });
    }
    return list;
  }

  /** Everything at the curb, as the floor has it after hello. */
  all(list: CarCall[]): void {
    for (const [key, o] of [...this.out]) if (!list.some((c) => c.id === o.call.id && c.at === o.call.at)) this.drop(key);
    this.calls = [];
    for (const c of list) this.hear(c);
  }

  /** Your car on its way in: whether it has set off, where it is now, and whether the keys are in your hand yet (the camera watches). */
  arriving(): { key: string; call: CarCall; off: boolean; at: THREE.Vector3; handed: boolean } | null {
    const id = this.deps.me();
    const now = this.deps.now();
    for (const [key, o] of this.out) {
      const off = this.times.get(key)?.off ?? o.call.at;
      if (o.call.id === id && o.call.until > now && now - off < ARRIVE_MS + 4000) return { key, call: o.call, off: now >= off, at: o.rig.root.position, handed: !!o.runner?.handed };
    }
    return null;
  }

  /** Your car at the curb (or on its way), for the panel. */
  mine(): CarCall | null {
    const id = this.deps.me();
    const now = this.deps.now();
    for (const o of this.out.values()) if (o.call.id === id && o.call.until > now) return o.call;
    return null;
  }

  private unsolid(o: Out): void {
    if (!o.solid) return;
    const i = this.deps.col.boxes.indexOf(o.solid);
    if (i >= 0) this.deps.col.boxes.splice(i, 1);
    o.solid = null;
  }

  private drop(key: string): void {
    const o = this.out.get(key);
    if (!o) return;
    o.rig.dispose();
    if (o.runner && !o.runner.gone) {
      o.runner.ch.root.removeFromParent();
      o.runner.ch.dispose();
    }
    this.unsolid(o);
    this.out.delete(key);
  }

  update(dt: number, active: boolean): void {
    const now = this.deps.now();
    this.staff.update(dt);
    // the valet at the podium looks at whoever comes up to it
    const p = this.deps.player;
    const sx = this.staff.root.position.x;
    const sz = this.staff.root.position.z;
    const near = Math.hypot(p.x - sx, p.z - sz) < 5;
    const want = near ? this.staff.root.rotation.y + turnToward(this.staff.root.rotation.y, sx, sz, p.x, p.z) : STAND_YAW;
    this.staff.root.rotation.y += (want - this.staff.root.rotation.y) * Math.min(1, dt * 3);
    for (const [key, o] of this.out) {
      const times = this.times.get(key)!;
      const pose = calledCar(o.call.slot, now, times);
      // (gone, or called off before it ever set off)
      if (!pose && (now >= times.away || times.off === Infinity)) {
        this.drop(key);
        continue;
      }
      // (called behind another: it waits its turn out of sight)
      o.rig.root.visible = pose !== null;
      if (!active || !pose) continue;
      if (pose.doing === 'out' && !o.leaving) {
        o.leaving = true;
        o.d = 0;
        this.unsolid(o);
      }
      o.moving = pose.doing !== 'waiting';
      o.v = dt > 0 ? Math.max(0, pose.d - o.d) / dt : 0;
      const wheels = carKit(o.call.car).wheels;
      o.rig.roll(pose.d - o.d, Math.atan(pose.bend * (wheels[0]!.z - wheels[2]!.z)));
      o.d = pose.d;
      o.rig.root.position.set(pose.x, 0, pose.z);
      o.rig.root.rotation.y = pose.yaw;
      if (!o.moving) {
        if (!o.solid) {
          const kit = carKit(o.call.car);
          o.solid = this.deps.col.box(pose.x, pose.z, kit.width, kit.length, pose.yaw, kit.height, { cam: false });
        }
        this.handover(o, dt, (now - times.off) / 1000 - DRIVE_S);
      }
    }
  }

  /**
   * The runner: out of the driver's door (the sidewalk side), over to the car's owner if they're
   * waiting at the curb (anyone else's car: to the curb's edge), the keys handed over, and back to
   * the podium, where they go in behind it.
   */
  private handover(o: Out, dt: number, t: number): void {
    const c = CURB[o.call.slot] ?? CURB[0]!;
    if (!o.runner) {
      if (t > 20) return; // arrived long ago (seen after the fact): no one gets out
      const ch = this.deps.characters.create(VALET_LOOKS[1]!, '');
      ch.setName('');
      this.group.add(ch.root);
      const door = new THREE.Vector3(c.x - o.rig.half - 0.35, 0, c.z - 0.3);
      const mine = o.call.id === this.deps.me();
      const p = this.deps.player;
      const meet = mine && Math.hypot(p.x - door.x, p.z - door.z) < 7 ? new THREE.Vector3(p.x, 0, p.z) : new THREE.Vector3(c.x - o.rig.half - 1.4, 0, c.z);
      // stop short of the person
      const dir = meet.clone().sub(door);
      const len = dir.length();
      const to = len > 0.9 ? door.clone().addScaledVector(dir.normalize(), len - 0.85) : door.clone();
      ch.root.position.copy(door);
      o.runner = { ch, t: 0, to, back: new THREE.Vector3(VALET_ATTENDANT.x + 0.7, 0, VALET_ATTENDANT.z - 0.5), handed: false, gone: false };
    }
    const r = o.runner;
    if (r.gone) return;
    r.t += dt;
    const ch = r.ch;
    const walkTo = (target: THREE.Vector3) => {
      const pos = ch.root.position;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) {
        ch.setMotion(0);
        return true;
      }
      const step = Math.min(dist, WALK * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      ch.root.rotation.y = Math.atan2(dx, dz);
      ch.setMotion(1);
      return false;
    };
    if (!r.handed) {
      if (walkTo(r.to)) {
        const p = this.deps.player;
        ch.root.rotation.y = Math.atan2(p.x - ch.root.position.x, p.z - ch.root.position.z);
        ch.gesture?.('pay' as never);
        r.handed = true;
        r.t = 0;
        if (o.call.id === this.deps.me()) this.deps.onKeys?.(o.call);
      }
    } else if (r.t > 1.6 && walkTo(r.back)) {
      // back behind the podium: gone in with the keys box
      ch.root.removeFromParent();
      ch.dispose();
      r.gone = true;
      return;
    }
    ch.update(dt);
  }

  dispose(): void {
    for (const key of [...this.out.keys()]) this.drop(key);
    this.staff.dispose();
    for (const g of this.geos) g.dispose();
    for (const e of this.extra) e.dispose();
    this.group.removeFromParent();
  }
}
