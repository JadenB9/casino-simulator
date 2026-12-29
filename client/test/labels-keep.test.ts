import { describe, expect, it } from 'vitest';
import { keptCenter } from '../src/render/labels.ts';

/** Where the label's sides land. */
const sides = (c: number, x: number, w: number) => [x - c * w, x + (1 - c) * w];

describe('labels kept on the screen', () => {
  it('stay where they are when they fit', () => {
    expect(keptCenter(0.5, 400, 100, 800)).toBe(0.5);
    expect(keptCenter(0, 700, 80, 800)).toBe(0);
  });
  it('move in from either side until all of them shows', () => {
    for (const x of [-35, 0, 10, 40]) expect(sides(keptCenter(0.5, x, 100, 800), x, 100)[0]).toBeGreaterThanOrEqual(6 - 1e-9);
    for (const x of [760, 795, 800, 835]) expect(sides(keptCenter(0.5, x, 100, 800), x, 100)[1]).toBeLessThanOrEqual(794 + 1e-9);
  });
  it('leave alone what is out of the picture, wider than it, or not measured yet', () => {
    // (a seat well off the side: at a phone's edge the far seats' names would lie on top of each other)
    expect(keptCenter(0.5, -50, 100, 800)).toBe(0.5);
    expect(keptCenter(0.5, -200, 100, 800)).toBe(0.5);
    expect(keptCenter(0.5, 1_000, 100, 800)).toBe(0.5);
    expect(keptCenter(0.5, 10, 900, 800)).toBe(0.5);
    expect(keptCenter(0.5, 10, 0, 800)).toBe(0.5);
  });
});
