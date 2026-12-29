import { describe, expect, it } from 'vitest';
import { aside } from '../src/world/aside.ts';

const open = () => {};
const at = { x: 0, z: 12.8 };

describe('arriving where someone stands', () => {
  it('stands on the spot when it is free', () => {
    expect(aside(at, Math.PI, [], open)).toBe(at);
    expect(aside(at, Math.PI, [{ x: 3, z: 12.8 }], open)).toBe(at);
  });
  it('gives a crowd of arrivals a place each', () => {
    const here: { x: number; z: number }[] = [];
    for (let i = 0; i < 20; i++) here.push(aside(at, Math.PI, here, open));
    for (const [i, p] of here.entries()) for (const q of here.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.8);
    expect(here[1]!.z).toBeCloseTo(12.8); // beside, not ahead
  });
  it('keeps out of the furniture, and stays put when there is no room at all', () => {
    const wall = (p: { x: number; z: number }) => void (p.x > 0.5 && (p.x = 0.5));
    expect(aside(at, Math.PI, [at], wall).x).toBeLessThan(0);
    const shut = (p: { x: number; z: number }) => void (p.x += 1);
    expect(aside(at, Math.PI, [at], shut)).toBe(at);
  });
});
