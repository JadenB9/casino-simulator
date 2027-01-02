// The cars on the ground floor: the valet and the cars called round to the curb, and the garage
// across the street showing your own collection. The city (world/city/) lays out the ground floor,
// the podium and the stalls; `lotCars()` fills its stalls with parked cars. Everything is built into one group that's drawn only while the camera is in the
// ground zone (zones.ts): from the casino or the roof none of it costs a thing.
//
//   const cars = new Cars({ engine, world, now: serverNow, me: () => link.you?.id ?? null, onValet });
//   engine.onFrame((dt) => cars.update(dt));
//   link.subscribe((m) => cars.hear(m));       // the floor's car / cars messages
//   cars.setOwned(profile.owned, profile.name); // your garage

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { FloorServerMsg } from '../../../../shared/src/protocol.ts';
import type { CarCall } from '../../../../shared/src/valet.ts';
import { ZONES, inRect } from '../../../../shared/src/zones.ts';
import type { Collider } from '../collision.ts';
import type { CharacterFactoryExt } from '../contract.ts';
import type { SpotProvider } from '../interact.ts';
import { carMaterials, type CarMaterials } from './materials.ts';
import { streetEnv } from './env.ts';
import { lotCars, type Lot } from './lot.ts';
import { GARAGE, stalls } from './layout.ts';
import { Valet } from './valet.ts';
import type { RoadCar } from '../city/parking.ts';
import { Garage } from './garage.ts';
import { Showcase } from './showcase.ts';
import { CURB } from '../../../../shared/src/valet.ts';

export { CarMaterials, carMaterials } from './materials.ts';
export { carKit } from './models.ts';
export { CarFleet, lotCars, type Lot } from './lot.ts';

export interface CarsDeps {
  engine: { scene: THREE.Scene; camera: THREE.Camera; renderer: THREE.WebGLRenderer };
  world: {
    collider: Collider;
    characterFactory: CharacterFactoryExt;
    quality: Quality;
    spots(fn: SpotProvider): () => void;
    /** Hold the walker still (a camera show), and give it back. */
    player: { position: THREE.Vector3; setEnabled(on: boolean): void };
    /** The city, for the garage's ceiling (the follow camera stays under it), and told where the valet's cars drive. */
    city?: {
      addCeiling(fn: (x: number, z: number) => number | null): () => void;
      addGuest?(zone: 'ground', group: THREE.Object3D): void;
      valetCars?: readonly RoadCar[];
    };
  };
  /** Server time (ms): calls play out on the floor's clock. */
  now(): number;
  /** Your floor id, when connected. */
  me(): number | null;
  /** E at the valet's podium. */
  onValet(): void;
  /** Your car pulled up and the valet handed you the keys. */
  onKeys?(call: CarCall): void;
  /** Whether you're out walking (not at a table, no panel open): the camera shows only start then. */
  free?(): boolean;
  /** Stand-ins for what the city draws (the podium, a car park in the stacks): the dev page, before the city is in. */
  standIns?: boolean;
}

/** Where a called car comes out from behind the building, onto the drive (x, m). */
const ROUND_CORNER_X = 129;

export class Cars {
  readonly group = new THREE.Group();
  readonly mats: CarMaterials;
  readonly valet: Valet;
  readonly garage: Garage;
  /** The camera's short shows: your car pulling up, your best car as you walk into the garage. */
  readonly show: Showcase;
  private shownCall = '';
  private readonly lot: Lot | null;
  private readonly offSpots: () => void;
  private readonly offCeiling: () => void;
  private active = false;

  constructor(private readonly deps: CarsDeps) {
    this.group.name = 'cars';
    const aniso = Math.min(8, deps.engine.renderer.capabilities.getMaxAnisotropy());
    this.mats = carMaterials(deps.world.quality);
    this.mats.setEnv(streetEnv(deps.engine.renderer));
    const col = deps.world.collider;
    this.lot = deps.standIns ? lotCars(stalls(), this.mats, { collider: col }) : null;
    this.valet = new Valet({
      mats: this.mats,
      characters: deps.world.characterFactory,
      col,
      now: deps.now,
      me: deps.me,
      player: deps.world.player.position,
      onUse: deps.onValet,
      onKeys: deps.onKeys,
      podium: !!deps.standIns,
    });
    this.garage = new Garage({ mats: this.mats, col, aniso, renderer: deps.engine.renderer, quality: deps.world.quality });
    this.show = new Showcase(deps.engine.camera, deps.world.player, () => deps.free?.() ?? true);
    this.group.add(this.valet.group, this.garage.group, this.mats.specks());
    if (this.lot) this.group.add(this.lot.group);
    this.group.visible = false;
    deps.engine.scene.add(this.group);
    deps.world.city?.addGuest?.('ground', this.group);
    this.offSpots = deps.world.spots((p) => (this.active ? this.valet.spots(p) : []));
    this.offCeiling = deps.world.city?.addCeiling((x, z) => (x > GARAGE.x0 && x < GARAGE.x1 && z > GARAGE.z0 && z < GARAGE.z1 ? GARAGE.height - 0.1 : null)) ?? (() => {});
  }

  /** The valets' models (call once, behind the loading screen or after). */
  load(): Promise<unknown> {
    return this.valet.load();
  }

  /** The floor's messages: a car called or sent back, and what's at the curb after hello. */
  hear(m: FloorServerMsg): void {
    if (m.t === 'car') {
      const { t: _t, ...call } = m;
      this.valet.hear(call);
    } else if (m.t === 'cars') this.valet.all(m.list);
  }

  /** Your collection, for the garage (ids you own; anything not a car is ignored). */
  setOwned(owned: readonly string[] | undefined, name: string): void {
    this.garage.set(owned ?? [], name);
  }

  /** Whether the camera is on the ground floor (the cars are drawn). */
  get shown(): boolean {
    return this.active;
  }

  update(dt: number): void {
    const c = this.deps.engine.camera.position;
    const on = inRect(ZONES.ground, c.x * 100, c.z * 100);
    if (on !== this.active) {
      this.active = on;
      this.group.visible = on;
    }
    this.valet.update(dt, on);
    // (the walker steps out of their way, and a driven car can't go through them)
    if (this.deps.world.city) this.deps.world.city.valetCars = on ? this.valet.cars() : [];
    if (on) this.garage.update(dt);
    if (on) this.shows();
    this.show.update(dt);
  }

  /** Start a show when there's one to see: your car on its way round. */
  private shows(): void {
    const p = this.deps.world.player.position;
    if (this.show.playing) return;
    const a = this.valet.arriving();
    // (once it sets off: called right behind another, it waits its turn first)
    if (a && a.key !== this.shownCall && a.off && Math.hypot(p.x - CURB[a.call.slot]!.x, p.z - CURB[a.call.slot]!.z) < 16) {
      // from the sidewalk up the curb from its space: the car coming down the drive and pulling in
      const c = CURB[a.call.slot]!;
      const from = new THREE.Vector3(c.x - 3.4, 2.4, c.z + 9.5);
      const look = new THREE.Vector3();
      // (until it's round the building's corner, the camera waits for it where it will come out)
      const seen = () => new THREE.Vector3(Math.max(a.at.x, ROUND_CORNER_X), 0.7, a.at.z);
      const started = this.show.play({
        from: () => from,
        at: () => look.lerp(seen(), 0.12),
        secs: 16,
        done: () => this.valet.arriving()?.handed === true && this.handedFor++ > 70,
      });
      if (started) {
        look.copy(seen());
        this.handedFor = 0;
        this.shownCall = a.key;
      }
      return;
    }
    // (v7: walking into the garage no longer takes the camera: the door is just a door)
  }

  private handedFor = 0;

  setQuality(q: Quality): void {
    this.garage.setQuality(q);
    const old = this.mats.get('paint');
    this.mats.setQuality(q);
    const now = this.mats.get('paint');
    if (now === old) return;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material === old) m.material = now;
    });
  }

  dispose(): void {
    this.show.dispose();
    this.offSpots();
    this.offCeiling();
    this.valet.dispose();
    this.garage.dispose();
    this.lot?.dispose();
    this.group.removeFromParent();
  }
}
