// Nothing on a car shares a plane with something of another colour (the far-off flicker the owner
// hates): every car, in both weights (full: the garage, the valet's turntable, the curb; light: the
// lot and the traffic).

import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CARS } from '../../shared/src/items.ts';
import { carKit } from '../src/world/cars/models.ts';
import { describeFight, findFights, type Surface } from '../src/world/zfight.ts';
import { carsFromDisk } from './cars-disk.ts';

beforeAll(() => carsFromDisk());

/** A car's body as surfaces: most of it is one material, so by colour, and by which plain material it is. */
function surfaces(id: string, light: boolean): Surface[] {
  const by = new Map<string, number[]>();
  for (const [part, g] of carKit(id, light).body) {
    const p = g.getAttribute('position').array;
    const c = g.getAttribute('color').array;
    const t = g.getAttribute('uv')?.array;
    const idx = g.index!.array;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, d] = [idx[i]!, idx[i + 1]!, idx[i + 2]!];
      const picture = t && (t[a * 2] !== t[b * 2] || t[a * 2 + 1] !== t[b * 2 + 1] || t[a * 2] !== t[d * 2] || t[a * 2 + 1] !== t[d * 2 + 1]);
      const key = `${part} ${[0, 1, 2].map((k) => c[a * 4 + k]! >> 7).join('.')} ${picture ? 'picture' : t ? t[a * 2]! >> 6 : ''}`;
      const list = by.get(key) ?? [];
      for (const v of [a, b, d]) list.push(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!);
      by.set(key, list);
    }
  }
  return [...by].map(([name, pos]) => ({ name, mat: name, pos }));
}

describe('car models: no z-fighting', () => {
  for (const light of [false, true])
    for (const c of CARS)
      it(`${c.id}${light ? ' (light)' : ''}`, () => {
        // (what faces the ground lower than a hip is never seen; a few square centimetres inside a
        // lamp or a grille don't show)
        const fights = findFights(surfaces(c.id, light), { gap: 0.001, minArea: 4e-3, unseen: ([, y], [, ny]) => ny < -0.6 && y < 0.7 });
        expect(fights.map(describeFight)).toEqual([]);
      });
});

describe('the checker, far from the origin', () => {
  // two panels 1 mm apart, turned and set out where the garage is: a real fight, found; the same
  // two 5 mm apart: none (the checker once found fights out here that weren't, and missed some that were)
  const panel = (lift: number, mat: string): Surface => {
    const g = new THREE.PlaneGeometry(0.4, 0.3).translate(0, 0, lift).applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2 - 0.55).setPosition(180, 0.6, 15.5)).toNonIndexed();
    return { name: mat, mat, pos: g.getAttribute('position').array };
  };
  it('finds a real fight and nothing else', () => {
    expect(findFights([panel(0, 'paint'), panel(0.001, 'trim')]).length).toBe(1);
    expect(findFights([panel(0, 'paint'), panel(0.005, 'trim')])).toEqual([]);
  });
});

describe('the city lot of parked cars: no z-fighting', () => {
  it('fills every stall without a single fight', async () => {
    const { stalls } = await import('../src/world/city/plan.ts');
    const { lotCars } = await import('../src/world/cars/lot.ts');
    const { CarMaterials } = await import('../src/world/cars/materials.ts');
    const lot = lotCars(stalls(), new CarMaterials('low', null), { seed: 0xca75, fill: 0.78 });
    const out: Surface[] = [];
    for (const o of lot.group.children as THREE.Mesh[]) out.push({ name: o.name, mat: o.name, pos: (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).getAttribute('position').array });
    const fights = findFights(out, { gap: 0.001, minArea: 4e-3, unseen: ([, y], [, ny]) => y < 0.02 || ny < -0.6 });
    expect(fights.map(describeFight).slice(0, 8)).toEqual([]);
  });
});
