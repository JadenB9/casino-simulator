import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Collider } from '../src/world/collision.ts';
import { Kit } from '../src/world/city/kit.ts';
import { dressAcross, PLAZA_END } from '../src/world/city/street/across.ts';
import type { Block } from '../src/world/city/street/facade.ts';
import type { ShopsOut } from '../src/world/city/street/shops.ts';
import type { Mats } from '../src/world/materials.ts';
import { describeFight, findFights, type Surface } from '../src/world/zfight.ts';
import { JAIL } from '../../shared/src/law/rules.ts';
import { STORES } from '../../shared/src/stores.ts';
import { GARAGE } from '../src/world/cars/layout.ts';
import { GROUND } from '../src/world/city/plan.ts';

// The buildings across the street from the casino: they stand over their lots and nowhere else,
// leave the rooms under them and the jail's yard alone, and nothing on them flickers.

function build(high: boolean) {
  const col = new Collider();
  const kit = new Kit('ground', { get: () => new THREE.MeshBasicMaterial(), quality: high ? 'high' : 'low' } as unknown as Mats, col, true);
  const shops: ShopsOut = { glow: kit.glow, lamps: kit.lights, regions: [], signs: [], glass: [] };
  return { kit, col, shops, across: dressAcross(kit, high, shops) };
}

/** What the skin holds so far, a surface for each look of it. */
function skinned(kit: Kit): Surface[] {
  const by = new Map<string, number[]>();
  const parts = (kit.skin as unknown as { parts: Map<string, { pos: number[]; surf: number[]; tint: number[]; lit: number[]; index: number[] }> }).parts;
  for (const p of parts.values())
    for (let i = 0; i < p.index.length; i += 3) {
      const v = p.index[i]! * 4;
      const key = `${p.surf[v]}|${p.tint.slice(v, v + 3).join('.')}|${p.lit.slice(v, v + 3).some((l) => l > 0) ? 'lit' : ''}`;
      const list = by.get(key) ?? [];
      for (let k = 0; k < 3; k++) list.push(...p.pos.slice(p.index[i + k]! * 3, p.index[i + k]! * 3 + 3));
      by.set(key, list);
    }
  return [...by].map(([name, pos]) => ({ name, mat: name, pos }));
}

/** The houses' own walls and roofs (street/facade.ts draws them as plain faces, without a floor). */
const walls = (blocks: readonly Block[]): Surface[] =>
  blocks.map((b, i) => {
    const pos = new THREE.BoxGeometry(b.w, b.y1 - b.y0, b.d).translate(b.x, (b.y0 + b.y1) / 2, b.z).toNonIndexed().getAttribute('position').array;
    // (BoxGeometry's faces: +x, -x, +y, -y, +z, -z, six corners each)
    return { name: `house ${i}`, mat: `house ${i}`, pos: [...pos.slice(0, 36), ...(b.open ? [] : pos.slice(36, 54)), ...pos.slice(72)] };
  });

describe('the block across the street', () => {
  for (const high of [true, false])
    it(`has no two surfaces in one plane (${high ? 'High' : 'Low'})`, () => {
      const { kit, across } = build(high);
      // (nobody sees the underside of what rests on the ground floors' walls)
      const fights = findFights([...skinned(kit), ...walls(across.blocks)], { gap: 0.002, minArea: 4e-3, unseen: ([, y], [, ny]) => ny < -0.6 && y < 5.95 });
      expect(fights.map(describeFight).slice(0, 12)).toEqual([]);
    });

  it('keeps its houses over their own lots, clear of the rooms under them', () => {
    const { across } = build(false);
    const J = JAIL.building;
    const over = [
      { x0: J.x0 - 0.1, x1: J.x1, z0: J.z0, z1: J.z1, roof: 4.2 },
      { x0: GARAGE.x0, x1: GARAGE.x1 + 0.3, z0: GARAGE.z0 - 0.3, z1: GARAGE.z1 + 0.3, roof: GARAGE.height + 0.3 },
      ...Object.values(STORES).map((s) => ({ x0: s.room.x0, x1: s.room.x1 + 0.25, z0: s.room.z0 - 0.25, z1: s.room.z1 + 0.25, roof: s.height + 0.5 })),
      { ...PLAZA_END, roof: 0 },
    ];
    for (const b of across.blocks) {
      const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
      const lot = over.find((o) => x0 >= o.x0 - 1e-6 && x1 <= o.x1 + 1e-6 && z0 >= o.z0 - 1e-6 && z1 <= o.z1 + 1e-6);
      expect(lot, `a house at ${b.x}, ${b.z}`).toBeTruthy();
      expect(b.y0).toBeGreaterThanOrEqual(lot!.roof - 1e-6);
      // the yard (x 172-195, z -41..-30) stays under the open sky
      expect(x1 > 172 && x0 < J.x1 && z0 < -30 && z1 > J.z0).toBe(false);
    }
  });

  it('leaves the ways round the plaza’s end open, and the sidewalk', () => {
    const { col } = build(false);
    const free = (x: number, z: number) => {
      const p = { x, z };
      col.resolve(p, 0.35);
      expect(Math.hypot(p.x - x, p.z - z), `at ${x}, ${z}`).toBeLessThan(1e-6);
    };
    for (let x = GROUND.walkEast.x1; x < 199; x += 0.5) for (const z of [-6, 6.4]) free(x, z);
    for (let z = -44; z < 44; z += 0.5) free(165, z);
  });
});
