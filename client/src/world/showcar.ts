// 2.1: the car on show in the pit: the Ombra Oro on its platform behind the ropes (dressing.ts draws
// those), the casino's dearest thing on wheels. It isn't waited for: the light model every floor has
// stands there first, and on High the full one takes its place once the floor is up. E at the ropes
// opens the valet's showroom at it.

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import { carItem } from '../../../shared/src/items.ts';
import { formatMoney } from '../../../shared/src/money.ts';
import { carMaterials } from './cars/materials.ts';
import { MatBatch, loadCar } from './cars/models.ts';
import { shadowMesh } from './cars/lot.ts';
import { SHOWCAR } from './dressing-spec.ts';
import type { Spot, SpotProvider } from './interact.ts';
import type { FloorPlan } from './layout.ts';

/** How near the ropes E works. */
const REACH = 1.5;

export class ShowCars {
  readonly group = new THREE.Group();
  private readonly cars: { id: string; room: string; x: number; z: number; ry: number; at: THREE.Matrix4 }[] = [];
  private open: ((car: string) => void) | null = null;
  private gone = false;

  constructor(plan: FloorPlan, private quality: Quality) {
    this.group.name = 'showcars';
    for (const d of plan.dressing) {
      if (d.kind !== 'showcar') continue;
      // the platform stands to the wall side of the ropes (dressing.ts), its nose turned a little to the room
      const [c, s] = [Math.cos(d.ry), Math.sin(d.ry)];
      const at = new THREE.Matrix4().makeRotationY(d.ry).setPosition(d.x + 0.22 * c, SHOWCAR.h + 0.017, d.z - 0.22 * s);
      this.cars.push({ id: d.car, room: d.room, x: d.x, z: d.z, ry: d.ry, at });
    }
    this.build(true);
  }

  /** With the floor up: the full models, on High. `ready` has the card take them in before they're shown (no frame waits for it). */
  async refine(ready?: (o: THREE.Object3D) => Promise<void>): Promise<void> {
    if (this.quality !== 'high' || this.cars.length === 0) return;
    const got = await Promise.all(this.cars.map((c) => loadCar(c.id)));
    if (this.gone || this.quality !== 'high' || !got.every(Boolean)) return;
    const full = this.make(false);
    const wait = new THREE.Group();
    wait.add(...full);
    await ready?.(wait).catch(() => {});
    if (this.gone || this.quality !== 'high') {
      for (const m of full) m.geometry.dispose();
      return;
    }
    this.clear();
    this.group.add(...full);
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    this.build(true);
    void this.refine();
  }

  setRooms(visible: ReadonlySet<string>): void {
    this.group.visible = this.cars.some((c) => visible.has(c.room));
  }

  /** What E does at a car: open the showroom at it. */
  onLook(open: (car: string) => void): void {
    this.open = open;
  }

  readonly spots: SpotProvider = (p) => this.near(p);

  private *near(p: { x: number; z: number }): Generator<Spot> {
    if (!this.open) return;
    for (const c of this.cars) {
      // the player's place in the platform's own frame: how far outside its edge
      const [dx, dz] = [p.x - c.x, p.z - c.z];
      const lx = dx * Math.cos(c.ry) - dz * Math.sin(c.ry);
      const lz = dx * Math.sin(c.ry) + dz * Math.cos(c.ry);
      const ex = Math.max(-SHOWCAR.w / 2, Math.min(SHOWCAR.w / 2, lx));
      const ez = Math.max(-SHOWCAR.l / 2, Math.min(SHOWCAR.l / 2, lz));
      const d = Math.hypot(lx - ex, lz - ez);
      if (d > REACH) continue;
      const item = carItem(c.id);
      if (!item) continue;
      yield { key: `showcar:${c.id}`, x: c.x, z: c.z, d, label: `See the ${item.name} · ${formatMoney(item.price)}`, use: () => this.open?.(c.id) };
    }
  }

  private build(light: boolean): void {
    this.clear();
    this.group.add(...this.make(light));
  }

  private make(light: boolean): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const mats = carMaterials(this.quality);
    mats.setQuality(this.quality);
    const batch = new MatBatch();
    for (const c of this.cars) batch.car({ id: c.id, matrix: c.at, lite: light });
    for (const [m, geo] of batch.build()) {
      const mesh = new THREE.Mesh(geo, mats.get(m));
      mesh.name = `showcar-${m}`;
      out.push(mesh);
    }
    const shadow = batch.shadows();
    if (shadow) out.push(shadowMesh(shadow, mats.shadow, 'showcar-shadow'));
    return out;
  }

  private clear(): void {
    for (const o of [...this.group.children]) {
      (o as THREE.Mesh).geometry.dispose();
      o.removeFromParent();
    }
  }

  dispose(): void {
    this.gone = true;
    this.clear();
    this.group.removeFromParent();
  }
}
