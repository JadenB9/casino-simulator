// The cars parked in the valet's stalls: real models in the paint a guest's car would be,
// merged into the cars' materials, so however many there are the whole lot is three or four draw
// calls. The city lays out the stalls and draws the asphalt (world/city/); this fills them.
// Parked cars have their lamps off.

import * as THREE from 'three';
import { atOnce, type Making } from '../../render/slices.ts';
import type { Collider } from '../collision.ts';
import { MatBatch, carKit } from './models.ts';
import type { CarMaterials } from './materials.ts';
import { parked, type Stall } from './layout.ts';

interface LotOptions {
  seed?: number;
  fill?: number;
  collider?: Collider;
}

export interface Lot {
  group: THREE.Group;
  dispose(): void;
}

/**
 * Cars in these stalls (most of them: a few are left empty, the same ones every time for a
 * seed). With a collider, each car also stops the walker (not the camera).
 */
export function lotCars(stalls: readonly Stall[], mats: CarMaterials, opts: LotOptions = {}): Lot {
  return atOnce(lotSteps(stalls, mats, opts));
}

/** The same, a car and a material at a time. */
export function* lotSteps(stalls: readonly Stall[], mats: CarMaterials, opts: LotOptions = {}): Making<Lot> {
  const group = new THREE.Group();
  group.name = 'valet-lot';
  const batch = new MatBatch();
  for (const [i, p] of parked(stalls, opts.seed, opts.fill).entries()) {
    yield;
    // a little off the stall's middle, as people park: sideways only (the next row is right behind)
    const jx = Math.sin(i * 12.9898) * 0.1;
    const yaw = p.stall.yaw + Math.sin(i * 78.233) * 0.02;
    const x = p.stall.x + Math.cos(p.stall.yaw) * jx;
    const z = p.stall.z - Math.sin(p.stall.yaw) * jx;
    batch.car({ id: p.id, paint: p.paint, matrix: new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), lite: true });
    if (opts.collider) {
      const k = carKit(p.id);
      opts.collider.box(x, z, k.width + 0.1, k.length + 0.1, yaw, k.height);
    }
  }
  yield;
  const geos: THREE.BufferGeometry[] = [];
  for (const [m, geo] of yield* batch.buildSteps()) {
    const mesh = new THREE.Mesh(geo, mats.get(m));
    mesh.name = `lot-${m}`;
    group.add(mesh);
    geos.push(geo);
  }
  // v8: every parked car's shadow on the tarmac, one more draw call for the lot
  const shadow = batch.shadows();
  if (shadow) {
    group.add(shadowMesh(shadow, mats.shadow, 'lot-shadows'));
    geos.push(shadow);
  }
  return {
    group,
    dispose() {
      group.removeFromParent();
      for (const g of geos) g.dispose();
    },
  };
}

/** A mesh of cars' shadows (MatBatch.shadows), drawn before the see-through things like the floor's. */
export function shadowMesh(geo: THREE.BufferGeometry, mat: THREE.Material, name: string): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.renderOrder = -1;
  return mesh;
}

/**
 * One car model many times over, moved every frame (the street's traffic): a set of instanced
 * meshes, one per material, lamps lit. `place(i, matrix, paint)` puts the i-th one; `hide(i)`
 * takes it off the road. Each model the traffic uses is one such set (four draw calls).
 */
export class CarFleet {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly paintMeshes: THREE.InstancedMesh[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly tint = new THREE.Color();

  constructor(readonly id: string, readonly count: number, mats: CarMaterials) {
    this.group.name = `fleet-${id}`;
    const batch = new MatBatch().car({ id, paint: '#ffffff', matrix: new THREE.Matrix4(), lite: true, on: true });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, this.zero);
      this.meshes.push(mesh);
      this.geos.push(geo);
      this.group.add(mesh);
      return mesh;
    };
    for (const [m, geo] of batch.build()) {
      const mesh = add(geo, mats.get(m));
      if (m === 'paint') {
        for (let i = 0; i < count; i++) mesh.setColorAt(i, this.tint.set('#ffffff'));
        this.paintMeshes.push(mesh);
      }
    }
    // v8: each car's shadow on the road goes with it, an instance per car like its other parts
    const shadow = batch.shadows();
    if (shadow) {
      const mesh = add(shadow, mats.shadow);
      mesh.name = `fleet-${id}-shadows`;
      mesh.renderOrder = -1;
    }
  }

  place(i: number, matrix: THREE.Matrix4, paint?: string): void {
    for (const m of this.meshes) {
      m.setMatrixAt(i, matrix);
      m.instanceMatrix.needsUpdate = true;
    }
    if (paint)
      for (const m of this.paintMeshes) {
        m.setColorAt(i, this.tint.set(paint));
        m.instanceColor!.needsUpdate = true;
      }
  }

  hide(i: number): void {
    for (const m of this.meshes) {
      m.setMatrixAt(i, this.zero);
      m.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.meshes) m.dispose();
    for (const g of this.geos) g.dispose();
  }
}
