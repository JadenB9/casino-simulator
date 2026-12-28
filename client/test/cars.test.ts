// The cars' layout and models: stalls that fit the valet lot and keep the drive clear, a called
// car's way to its curb space and away, bays for every car in the garage that stay inside its walls
// and clear of each other and the door, the collection order, and every car building into a
// sensible shape.

import { beforeAll, describe, expect, it } from 'vitest';
import { CARS } from '../../shared/src/items.ts';
import { CURB } from '../../shared/src/valet.ts';
import { LOTS, inRect } from '../../shared/src/zones.ts';
import { CURB_LANE, GARAGE, STALL_D, STALL_W, THROUGH_LANE, VALET, along, arrivalPath, bays, collection, departurePath, parked, pathLength, stalls } from '../src/world/cars/layout.ts';
import { CAR_SPECS } from '../src/world/cars/specs.ts';
import { CAR_SIZES } from '../src/world/cars/sizes.ts';
import { carKit, mergeCars, wheelMatrix } from '../src/world/cars/models.ts';
import { CarFleet, lotCars } from '../src/world/cars/lot.ts';
import { CarMaterials } from '../src/world/cars/materials.ts';
import { Collider } from '../src/world/collision.ts';
import * as THREE from 'three';
import { existsSync, readFileSync } from 'node:fs';
import { carsFromDisk, packed } from './cars-disk.ts';

beforeAll(() => carsFromDisk());

describe('valet lot', () => {
  it('lays the stand-in stalls where the city does: inside the lot, apart, and clear of the drive', () => {
    const all = stalls();
    expect(all.length).toBe(40);
    for (const s of all) {
      expect(inRect(LOTS.valet, s.x * 100, s.z * 100), `${s.x},${s.z}`).toBe(true);
      // the drive's far lane runs past on the west, the plaza between the stacks stays open
      expect(s.x - STALL_D / 2).toBeGreaterThan(THROUGH_LANE + 1.1);
      expect(Math.abs(s.z)).toBeGreaterThan(11.4);
    }
    for (const a of all)
      for (const b of all) if (a !== b) expect(Math.abs(a.x - b.x) >= STALL_D - 0.01 || Math.abs(a.z - b.z) >= STALL_W - 0.01, `${a.x},${a.z} / ${b.x},${b.z}`).toBe(true);
  });

  it('parks the same cars every time, and only cars that fit a stall', () => {
    const one = parked();
    expect(parked()).toEqual(one);
    expect(one.length).toBeGreaterThan(stalls().length / 2);
    for (const p of one) expect(carKit(p.id).length, p.id).toBeLessThan(5.6);
    // any stalls (the city's): a different seed parks differently
    expect(parked(stalls(), 7)).not.toEqual(one);
  });

  it('brings a called car to its curb space nose south, and takes it off down the street', () => {
    CURB.forEach((c, slot) => {
      const path = arrivalPath(slot);
      const end = along(path, pathLength(path));
      expect(end.done).toBe(true);
      expect(end.x).toBeCloseTo(c.x);
      expect(end.z).toBeCloseTo(c.z);
      // its last leg heads south-ish (nose -z)
      expect(Math.cos(end.yaw)).toBeLessThan(-0.7);
      // the drive in comes down the far lane, past the other spaces, never back up it
      const lane = path.filter((w) => w.z > c.z + 3 && w.z < 9.5);
      for (const w of lane) expect(w.x).toBeCloseTo(THROUGH_LANE);
      for (let i = 1; i < path.length; i++) expect(Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z)).toBeGreaterThan(0.5);
      expect(path.slice(3).every((w, i, a) => i === 0 || w.z <= a[i - 1]!.z)).toBe(true);
      const away = departurePath(slot);
      expect(away[0]).toEqual({ x: CURB_LANE, z: c.z });
      expect(away.at(-1)!.z).toBeLessThan(LOTS.valet.minZ / 100);
    });
    expect(CURB_LANE).toBeGreaterThan(VALET.x0);
  });

  it('walks a path at the right distances', () => {
    const p = [{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: 5, z: 10 }];
    expect(pathLength(p)).toBe(15);
    expect(along(p, 5)).toMatchObject({ x: 0, z: 5, done: false });
    expect(along(p, 12)).toMatchObject({ x: 2, z: 10, done: false });
    expect(along(p, 99)).toMatchObject({ x: 5, z: 10, done: true });
    expect(along(p, 5).yaw).toBeCloseTo(0);
    expect(along(p, 12).yaw).toBeCloseTo(Math.PI / 2);
  });
});

describe('garage', () => {
  const inside = (x: number, z: number, m = 0) => x > GARAGE.x0 + m && x < GARAGE.x1 - m && z > GARAGE.z0 + m && z < GARAGE.z1 - m;

  it('has a bay for every car, inside the walls, apart, with the door aisle clear', () => {
    const b = bays();
    // (v7: more cars than bays: the showroom holds thirteen, yours first)
    expect(b.length).toBe(Math.min(CARS.length, 13));
    expect(b.filter((x) => x.hero)).toHaveLength(1);
    expect(inRect(LOTS.garage, GARAGE.x0 * 100, GARAGE.z0 * 100) && inRect(LOTS.garage, GARAGE.x1 * 100, GARAGE.z1 * 100)).toBe(true);
    for (const bay of b) {
      // the longest car fits the bay whichever way it's turned
      expect(inside(bay.x, bay.z, 2.9), `${bay.x},${bay.z}`).toBe(true);
      // nothing stands in the way in from the door
      if (!bay.hero) expect(Math.abs(bay.z - GARAGE.doorZ) > 3.5 || bay.x > GARAGE.x0 + 9, `${bay.x},${bay.z}`).toBe(true);
    }
    for (const p of b)
      for (const q of b) if (p !== q) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.x},${p.z} / ${q.x},${q.z}`).toBeGreaterThan(5.3);
  });

  it('shows your cars dearest first, the dearest on the turntable, then empty bays for the rest', () => {
    const none = collection([]);
    expect(none.every((c) => !c.owned)).toBe(true);
    expect(none.map((c) => c.car)).toEqual(CARS.slice(0, 13).map((c) => c.id));
    const some = collection(['halden-roadster', 'ombra-oro', 'not-a-car', 'raffica-v10']);
    expect(some.slice(0, 3).map((c) => c.car)).toEqual(['ombra-oro', 'raffica-v10', 'halden-roadster']);
    expect(some[0]!.bay.hero).toBe(true);
    expect(some.slice(3).every((c) => !c.owned)).toBe(true);
    expect(new Set(some.map((c) => c.car)).size).toBe(Math.min(CARS.length, 13));
    const all = collection(CARS.map((c) => c.id));
    expect(all.every((c) => c.owned)).toBe(true);
    expect(all[0]!.car).toBe('ombra-oro');
  });
});

describe('car models', () => {
  const boxOf = (geos: Iterable<THREE.BufferGeometry>, m = new THREE.Matrix4()) => {
    const box = new THREE.Box3();
    for (const g of geos) {
      g.computeBoundingBox();
      box.union(g.boundingBox!.clone().applyMatrix4(m));
    }
    return box;
  };

  it('has a model for every car, full and light, car-sized, on four wheels on the ground', () => {
    for (const c of CARS) {
      expect(CAR_SPECS[c.id], c.id).toBeTruthy();
      for (const light of [false, true]) {
        const k = carKit(c.id, light);
        expect(k.full, c.id).toBe(!light);
        expect(k.length, c.id).toBeGreaterThan(3.5);
        expect(k.length, c.id).toBeLessThan(8);
        expect(k.width, c.id).toBeGreaterThan(1.4);
        // (v7: a lifted truck stands wider and taller than the rest)
        const truck = c.id === 'kodiak-monster';
        expect(k.width, c.id).toBeLessThan(truck ? 2.8 : 2.5);
        expect(k.height, c.id).toBeGreaterThan(0.8);
        expect(k.height, c.id).toBeLessThan(truck ? 3 : 2.1);
        // the body's inside its measured size, off the ground, its middle at 0
        const box = boxOf(k.body.values());
        expect(box.min.y, c.id).toBeGreaterThan(-0.02);
        expect(box.max.y, c.id).toBeLessThan(k.height + 0.03);
        expect(box.max.z, c.id).toBeCloseTo(k.length / 2, 1);
        expect(box.min.z, c.id).toBeCloseTo(-k.length / 2, 1);
        expect(Math.abs(box.max.x + box.min.x), c.id).toBeLessThan(0.2);
        // each wheel stands on the ground, under the car
        expect(k.wheels).toHaveLength(4);
        k.wheels.forEach((w, i) => {
          expect(Math.abs(w.z), c.id).toBeLessThan(k.length / 2);
          const at = boxOf(k.wheel.values(), wheelMatrix(k, i));
          expect(at.min.y, `${c.id} wheel ${i}`).toBeGreaterThan(-0.03);
          expect(at.min.y, `${c.id} wheel ${i}`).toBeLessThan(0.03);
        });
        // (the paint is what a car's colour goes on; the gold one's gold all over)
        expect(k.body.has('paint'), c.id).toBe(c.id !== 'ombra-oro');
      }
      // the light one is light, whatever the source weighed
      const tris = [...carKit(c.id, true).body.values()].reduce((n, g) => n + g.index!.count / 3, 0);
      expect(tris, c.id).toBeLessThan(6000);
    }
  });

  it("has a lightest model of every car for Low, light enough for a phone's car park", async () => {
    const minis = new Map((await packed('mini')).map((c) => [c.id, c]));
    expect([...minis.keys()].sort()).toEqual(CARS.map((c) => c.id).sort());
    const count = (m: ReadonlyMap<string, THREE.BufferGeometry>) => [...m.values()].reduce((n, g) => n + g.index!.count / 3, 0);
    for (const [id, c] of minis) {
      expect(count(c.wheel), id).toBeLessThan(100);
      expect(count(c.body), id).toBeGreaterThan(900);
      expect(count(c.body), id).toBeLessThan(4000);
      const box = boxOf(c.body.values());
      expect(box.min.y, id).toBeGreaterThan(-0.05);
      expect(box.max.z - box.min.z, id).toBeGreaterThan(CAR_SIZES[id]!.length * 0.93);
      expect(box.max.z - box.min.z, id).toBeLessThan(CAR_SIZES[id]!.length + 0.08);
    }
    for (const p of parked()) expect(count(minis.get(p.id)!.body), p.id).toBeLessThan(1500);
  });

  it('knows no car it has no size or picture for, and credits every model', () => {
    expect(Object.keys(CAR_SIZES).sort()).toEqual(CARS.map((c) => c.id).sort());
    for (const c of CARS) expect(existsSync(new URL(`../public/assets/cars/${c.id}.webp`, import.meta.url)), c.id).toBe(true);
    const credits = readFileSync(new URL('../../docs/CREDITS.md', import.meta.url), 'utf8');
    const sources = readFileSync(new URL('../../scripts/cars/sources.mjs', import.meta.url), 'utf8');
    for (const id of new Set([...sources.matchAll(/from: '(\w+)'|\$\{staging\}\/(\w+)\//g)].map((m) => m[1] ?? m[2]!))) expect(credits, id).toContain(id);
  });

  it('merges a car park into one geometry per material', () => {
    const lot = parked().slice(0, 6).map((p) => ({ id: p.id, paint: p.paint, lite: true, matrix: new THREE.Matrix4().makeTranslation(p.stall.x, 0, p.stall.z) }));
    const merged = mergeCars(lot);
    // (paint, lamps and everything else)
    expect(merged.size).toBe(3);
    for (const g of merged.values()) {
      expect(g.getAttribute('color')).toBeTruthy();
      expect(g.getAttribute('normal')).toBeTruthy();
    }
  });

  it('fills any stalls with parked cars (one mesh per material), and each stops the walker', () => {
    const col = new Collider();
    const mats = new CarMaterials('low', null);
    const lot = lotCars(stalls(), mats, { collider: col });
    // (and their shadows)
    expect(lot.group.children.length).toBe(4);
    expect(col.boxes.length).toBe(parked(stalls()).length);
    lot.dispose();
  });

  it('runs traffic as instances: placed, painted and taken off the road', () => {
    const fleet = new CarFleet('aurelian-saloon', 4, new CarMaterials('low', null));
    const meshes = fleet.group.children as THREE.InstancedMesh[];
    expect(meshes.length).toBe(4);
    fleet.place(2, new THREE.Matrix4().makeTranslation(155, 0, -20), '#5a0f16');
    const m = new THREE.Matrix4();
    meshes[0]!.getMatrixAt(2, m);
    expect(new THREE.Vector3().setFromMatrixPosition(m).x).toBe(155);
    fleet.hide(2);
    meshes[0]!.getMatrixAt(2, m);
    expect(m.determinant()).toBe(0);
    fleet.dispose();
  });
});
