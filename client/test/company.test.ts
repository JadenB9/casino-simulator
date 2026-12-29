// Who sits round you (world/company.ts) and Hold'em's chairs: everyone in a chair of their own.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TableCompany, hides, lookOf } from '../src/world/company.ts';
import { chairSpots, slotChair, slotEdge } from '../src/games/holdem/table.ts';
import { widerFor } from '../src/table/fit.ts';
import { BOT_NAMES } from '../../shared/src/games/holdem/engine.ts';
import { REGULARS } from '../../shared/src/bots/who.ts';
import type { Character } from '../src/world/contract.ts';

function body(): Character & { sat: number | null; gone: boolean; motion: number } {
  const c = {
    root: new THREE.Group(), sat: null as number | null, gone: false, motion: 0,
    setLook() {}, setName() {}, update() {},
    setMotion(m: number) { c.motion = m; },
    sit(top: number | null) { c.sat = top; },
    dispose() { c.gone = true; },
  };
  return c;
}

describe('the others at your table', () => {
  const made: ReturnType<typeof body>[] = [];
  const parent = new THREE.Group();
  const look = REGULARS[0]!.look;
  const co = new TableCompany({
    factory: { create: () => (made.push(body()), made.at(-1)!) },
    parent,
    seatOf: (seat) => ({ x: seat, z: 0, yaw: 0, sit: 0.6 }),
    eye: () => ({ x: 0, y: 1.6, z: -9 }),
  });
  const run = (s: number) => {
    for (let t = 0; t < s; t += 1 / 30) co.update(1 / 30);
  };

  it('are sitting there when you come, walk up when they come later, and walk off', () => {
    co.set([{ id: -1, name: 'A', look, seat: 2 }]);
    run(0.1);
    expect(made[0]!.sat).toBe(0.6);
    expect(made[0]!.root.position.x).toBe(2);
    co.set([{ id: -1, name: 'A', look, seat: 2 }, { id: -2, name: 'B', look, seat: 5 }]);
    run(0.5);
    expect(made[1]!.sat).toBeNull();
    expect(made[1]!.motion).toBeGreaterThan(0);
    expect(made[1]!.root.position.z).toBeLessThan(-1);
    run(3);
    expect(made[1]!.sat).toBe(0.6);
    expect(made[1]!.root.position.z).toBeCloseTo(0);
    co.set([{ id: -2, name: 'B', look, seat: 5 }]);
    run(0.3);
    expect(made[0]!.sat).toBeNull();
    expect(parent.children).toHaveLength(2);
    run(4);
    expect(made[0]!.gone).toBe(true);
    expect(parent.children).toHaveLength(1);
    co.dispose();
    expect(parent.children).toHaveLength(0);
  });

  it('have a chair each at Hold\'em, the one by their nameplate', () => {
    const chairs = chairSpots();
    for (const n of [6, 9]) {
      const used = Array.from({ length: n }, (_, k) => slotChair(k, n));
      expect(new Set(used).size).toBe(n);
      used.forEach((c, k) => {
        const e = slotEdge(k, n);
        const d = (i: number) => Math.hypot(chairs[i]!.x - e.x, chairs[i]!.z - e.z);
        expect(d(c)).toBeLessThan(Math.min(...chairs.map((_, i) => d(i))) + 0.35);
      });
    }
    for (const name of BOT_NAMES) expect(lookOf(name)).toEqual(lookOf(name));
  });

  it('are left out when they sit between you and the board', () => {
    const eye = { x: 0, y: 2.2, z: 1.2 };
    const wheel = [{ x: -0.9, y: 0.95, z: 0 }, { x: -0.75, y: 0.95, z: 0.45 }];
    // on the line to the wheel, on the far end's stool, and right under the camera
    expect(hides(eye, { x: -0.5, y: 0, z: 0.7 }, 1.3, wheel)).toBe(true);
    expect(hides(eye, { x: 1.6, y: 0, z: 0.1 }, 1.3, wheel)).toBe(false);
    expect(hides(eye, { x: 0, y: 0, z: 1.1 }, 1.3, wheel)).toBe(false);
  });

  it('are taken into the picture on a big screen only, round the middle of the table', () => {
    const lens = { zoom: 1, dx: 0, dy: 0 };
    const board = { left: 200, top: 300, right: 1400, bottom: 800 };
    const w = widerFor(lens, 0.8, board, 1600, 900);
    expect(w.zoom).toBeCloseTo(0.8);
    // the board's middle stays put
    expect((550 - 450) * w.zoom + w.dy).toBeCloseTo(100);
    expect(widerFor(lens, 0.8, board, 390, 844)).toBe(lens);
    expect(widerFor(lens, 0.8, board, 844, 390)).toBe(lens);
    expect(widerFor({ ...lens, zoom: 0.6 }, 0.8, board, 1600, 900).zoom).toBe(0.6);
  });
});
