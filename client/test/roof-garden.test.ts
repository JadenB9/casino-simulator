// 2.2.1: the middle of the sky terrace: what was put there stands on the deck, clear of everything
// that was there before, and leaves room to walk.

import { describe, expect, it } from 'vitest';
import { ROOF, ROOF_TREE as TREE } from '../src/world/city/plan.ts';
import { SCOPE, TABLES, WALK, chairAt } from '../src/world/city/roof-garden.ts';
import { TAKEN } from '../src/world/city/roof-company.ts';

const D = ROOF.deck;
/** What already stood there: the sofa groups on their rugs, the bar with its stools, the hedges, the light posts. */
const BEFORE = [
  { x0: -136.3, x1: -132.7, z0: -7.6, z1: -3.2 },
  { x0: -136.3, x1: -132.7, z0: 3.2, z1: 7.6 },
  { x0: -127.7, x1: -119.1, z0: D.z0, z1: -8.6 },
  ...[-141, -133.5, -126].map((x) => ({ x0: x - 1.65, x1: x + 1.65, z0: 11.55, z1: 12.45 })),
  ...[-141, -133.5].map((x) => ({ x0: x - 1.65, x1: x + 1.65, z0: -12.45, z1: -11.55 })),
  ...[-140.8, -128.6].flatMap((x) => [-8.9, 8.9].map((z) => ({ x0: x - 0.15, x1: x + 0.15, z0: z - 0.15, z1: z + 0.15 }))),
  { x0: ROOF.canopy.x0, x1: ROOF.canopy.x1, z0: ROOF.canopy.z0, z1: ROOF.canopy.z1 },
];
const apart = (p: { x: number; z: number }, r: { x0: number; x1: number; z0: number; z1: number }) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1));

describe('the sky terrace', () => {
  const chairs = TABLES.flatMap((t, i) => Array.from({ length: t.n }, (_, k) => ({ ...chairAt(t, k), t, id: `roof.cafe.${i + 1}.${k + 1}` })));

  it('has its tables and chairs on the deck, clear of what stood there', () => {
    for (const p of [...TABLES, ...chairs]) {
      expect(p.x > D.x0 + 0.6 && p.x < D.x1 - 0.6 && p.z > D.z0 + 0.6 && p.z < D.z1 - 0.6).toBe(true);
      for (const r of BEFORE) expect(apart(p, r), `${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeGreaterThan(0.25);
      expect(Math.hypot(p.x - TREE.x, p.z - TREE.z)).toBeGreaterThan(TREE.ring + 0.4);
    }
    TABLES.forEach((a, i) => TABLES.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.6)));
  });

  it('turns every chair to its table', () => {
    for (const c of chairs) expect(Math.sin(c.yaw) * (c.t.x - c.x) + Math.cos(c.yaw) * (c.t.z - c.z)).toBeCloseTo(Math.hypot(c.t.x - c.x, c.t.z - c.z));
  });

  it('leaves the way from the elevators to the telescope open, round the tree', () => {
    for (const r of BEFORE.slice(0, -1)) expect(r.z0 > WALK + 0.3 || r.z1 < -WALK - 0.3).toBe(true);
    expect(TREE.ring - TREE.bench).toBeGreaterThan(1.1);
    expect(SCOPE.stand).toBeGreaterThan(SCOPE.x + 0.5);
    expect(SCOPE.x).toBeGreaterThan(D.x0 + 0.5);
  });

  it('keeps the seats its own guests have to themselves', () => {
    for (const id of TAKEN) expect(id.startsWith('roof.sofa.') || chairs.some((c) => c.id === id), id).toBe(true);
    expect(chairs.some((c) => !TAKEN.has(c.id))).toBe(true);
  });
});
