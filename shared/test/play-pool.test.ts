import { describe, it, expect } from 'vitest';
import { FULL, HOUSE_SHOOTER, POCKETS, POOL, STROKE_MS, UNIT, canPlace, freshPool, houseShot, legal, parseShot, playShot, poolAct, poolLeave, racked, sight, type PoolCtx, type PoolState, type ShotEvent } from '../src/play/pool.ts';
import { seededRng } from './helpers/seeded.ts';

const rng = (seed: number) => {
  const r = seededRng(seed);
  return () => r.next32() / 2 ** 32;
};
const only = (...put: [number, number, number][]): { b: number[]; on: number } => {
  const b = racked();
  let on = 0;
  for (const [n, x, y] of put) {
    b[n * 2] = Math.round(x * UNIT);
    b[n * 2 + 1] = Math.round(y * UNIT);
    on |= 1 << n;
  }
  return { b, on };
};
const ctx = (id: number, now: number, ev: ShotEvent[] = [], seed = 1): PoolCtx => ({ id, name: `P${id}`, now, rnd: rng(seed + now), emit: (e) => void ev.push(e as unknown as ShotEvent) });

describe('the balls', () => {
  it('are racked inside the table, none touching another', () => {
    const b = racked();
    for (let i = 1; i < 16; i++) {
      expect(Math.abs(b[i * 2]! / UNIT)).toBeLessThan(POOL.L - POOL.r);
      for (let j = i + 1; j < 16; j++) expect(Math.hypot(b[i * 2]! - b[j * 2]!, b[i * 2 + 1]! - b[j * 2 + 1]!) / UNIT).toBeGreaterThan(2 * POOL.r);
    }
    expect(b[16]! / UNIT).toBeGreaterThan(POOL.spot);
    expect(b[17]).toBe(0);
  });

  it('run the same way every time, stay on the table or go down, and never end up inside each other', () => {
    const r = rng(4);
    let b = racked();
    let on = FULL;
    for (let n = 0; n < 120; n++) {
      const s = { dx: Math.round((r() * 2 - 1) * 90_000), dy: Math.round((r() * 2 - 1) * 90_000) || 1, p: 1 + Math.floor(r() * 1000), f: Math.round(r() * 200 - 100), e: Math.round(r() * 200 - 100) };
      const one = playShot(b, on, s);
      const end = one.rest();
      expect(playShot(b, on, s).rest()).toEqual(end);
      expect(one.t).toBeLessThan(25);
      for (let i = 0; i < 16; i++) {
        if (!(end.on & (1 << i))) continue;
        expect(Math.abs(end.b[i * 2]! / UNIT)).toBeLessThan(POOL.L + 0.03);
        expect(Math.abs(end.b[i * 2 + 1]! / UNIT)).toBeLessThan(POOL.W + 0.03);
        for (let j = i + 1; j < 16; j++) if (end.on & (1 << j)) expect(Math.hypot(end.b[i * 2]! - end.b[j * 2]!, end.b[i * 2 + 1]! - end.b[j * 2 + 1]!) / UNIT).toBeGreaterThan(2 * POOL.r - 0.0006);
      }
      b = end.b;
      on = end.on;
      if (!(on & 1) || !(on & ~1)) {
        b = racked();
        on = FULL;
      }
    }
  });

  it('a good break spreads them', () => {
    const b = racked();
    const s = playShot(b, FULL, { dx: 90_000, dy: 260, p: 950, f: 0, e: 0 });
    const moved = s.balls.filter((p, i) => i > 0 && (!p.on || Math.hypot(p.x - b[i * 2]! / UNIT, p.y - b[i * 2 + 1]! / UNIT) > 0.2)).length;
    expect(moved).toBeGreaterThan(8);
  });

  it('a straight shot goes in; follow runs on, draw comes back', () => {
    const [px, py] = POCKETS[3]!;
    const t = only([0, 0, 0], [1, px * 0.4875, py * 0.4775]);
    const shot = (f: number) => playShot(t.b, t.on, { dx: Math.round(px * 0.975 * 50_000), dy: Math.round(py * 0.955 * 50_000), p: 420, f, e: 0 });
    for (const f of [0, 90, -90]) expect(shot(f).potted).toContain(1);
    expect(shot(90).balls[0]!.x).toBeGreaterThan(shot(0).balls[0]!.x + 0.1);
    expect(shot(-90).balls[0]!.x).toBeLessThan(shot(0).balls[0]!.x - 0.1);
  });

  it('the sight line finds the first ball and which way it will go', () => {
    const t = only([0, 0, 0], [1, 0.5, 0], [2, 0.8, 0]);
    expect(sight(t.b, t.on & ~1, 0, 0, 1, 0)).toMatchObject({ ball: 1, nx: 1, ny: 0 });
    expect(sight(t.b, t.on & ~1, 0, 0, 1, 0).d).toBeCloseTo(0.5 - 2 * POOL.r, 6);
    expect(sight(t.b, t.on & ~1, 0, 0, 0, 1).ball).toBe(0);
  });
});

describe('a game of eight-ball', () => {
  const two = (): PoolState => {
    const s = freshPool();
    poolAct(s, { k: 'join' }, ctx(1, 0));
    poolAct(s, { k: 'join' }, ctx(2, 0));
    return s;
  };
  const lay = (s: PoolState, t: { b: number[]; on: number }, more: Partial<PoolState> = {}) => Object.assign(s, t, { brk: false, hand: false, turn: 0, until: 0 }, more);
  const at = (from: [number, number], to: readonly [number, number], p = 420) => ({ k: 'shot', dx: Math.round((to[0] - from[0]) * 50_000), dy: Math.round((to[1] - from[1]) * 50_000), p, f: 0, e: 0 });
  const corner = [POCKETS[3]![0] * 0.975, POCKETS[3]![1] * 0.955] as const;

  it('the first ball down says who has what, and lets you shoot again', () => {
    const s = two();
    lay(s, only([0, 0, 0], [3, corner[0] / 2, corner[1] / 2], [9, -0.9, 0.3], [8, -0.9, -0.3]));
    poolAct(s, at([0, 0], corner), ctx(1, 10));
    expect(s.grp).toBe(1);
    expect(s.turn).toBe(0);
    expect(legal(s, 1)).toBe(1 << 9);
  });

  it('hitting theirs first is a foul: ball in hand for them', () => {
    const s = two();
    const ev: ShotEvent[] = [];
    lay(s, only([0, 0, 0], [9, 0.6, 0], [3, -0.9, 0.3], [8, -0.9, -0.3]), { grp: 1 });
    poolAct(s, at([0, 0], [1, 0], 200), ctx(1, 10, ev));
    expect(ev[0]!.foul).toBe('wrong');
    expect(s).toMatchObject({ turn: 1, hand: true, over: false });
    expect(poolAct(s, { ...at([0, 0], [1, 0]), x: 9 * UNIT, y: 0 } as never, ctx(2, s.until))).toBeNull();
    expect(poolAct(s, { ...at([0, 0], [1, 0]), x: s.b[18]!, y: s.b[19]! } as never, ctx(2, s.until))).toMatch(/can’t go there/);
  });

  it('the eight wins once yours are down, and loses before', () => {
    for (const [left, win] of [[[], 0], [[[3, -0.9, 0.3]], 1]] as [[number, number, number][], number][]) {
      const s = two();
      lay(s, only([0, 0, 0], [8, corner[0] / 2, corner[1] / 2], [9, -0.9, -0.3], ...left), { grp: 1 });
      poolAct(s, at([0, 0], corner), ctx(1, 10));
      expect(s.over).toBe(true);
      expect(s.win).toBe(win);
    }
  });

  it('the house plays its turns at once, one after the other', () => {
    const s = freshPool();
    const ev: ShotEvent[] = [];
    poolAct(s, { k: 'join', h: 1 }, ctx(7, 0, ev));
    expect(s.p[1]).toEqual(HOUSE_SHOOTER);
    let now = 0;
    for (let n = 0; n < 200 && !s.over; n++) {
      expect(s.p[s.turn]!.id).toBe(7);
      now = s.until + 100;
      expect(poolAct(s, { k: 'shot', ...houseShot(s, rng(n)) }, ctx(7, now, ev, n))).toBeNull();
    }
    expect(s.over).toBe(true);
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.at).toBeGreaterThan(ev[i - 1]!.at + STROKE_MS);
    poolAct(s, { k: 'again' }, ctx(7, s.until, ev));
    expect(s.over).toBe(false);
  });

  it('practice counts shots and ends when the table is clear; a friend who joins gets a new game', () => {
    const s = freshPool();
    poolAct(s, { k: 'join', h: 0 }, ctx(7, 0));
    lay(s, only([0, 0, 0], [8, corner[0] / 2, corner[1] / 2]));
    poolAct(s, at([0, 0], corner), ctx(7, 10));
    expect(s).toMatchObject({ over: true, win: 0, n: 1 });
    poolAct(s, { k: 'join' }, ctx(8, 20));
    expect(s).toMatchObject({ over: false, n: 0, brk: true });
    expect(s.p.map((p) => p.id)).toEqual([7, 8]);
    expect(poolAct(s, { k: 'join' }, ctx(9, 20))).toMatch(/middle of a game/);
    expect(poolLeave(s, ctx(7, 30))).toBe(true);
    expect(s.p.map((p) => p.id)).toEqual([8]);
  });

  it('refuses shots nobody could make', () => {
    expect(parseShot({ dx: 1, dy: 0, p: 500, f: 0, e: 0 })).not.toBeNull();
    for (const bad of [{ dx: 0, dy: 0, p: 500, f: 0, e: 0 }, { dx: 1, dy: 0, p: 0, f: 0, e: 0 }, { dx: 1, dy: 0, p: 1001, f: 0, e: 0 }, { dx: 1, dy: 0, p: 5, f: 101, e: 0 }, { dx: 1, dy: 0, p: 5, f: 0, e: 0, x: 4 }, { dx: 1.5, dy: 0, p: 5, f: 0, e: 0 }]) expect(parseShot(bad)).toBeNull();
    expect(canPlace(racked(), FULL, 0, 0, true)).toBe(false);
    expect(canPlace(racked(), FULL, 0, 0, false)).toBe(true);
  });
});
