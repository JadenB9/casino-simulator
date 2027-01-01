import { describe, expect, it } from 'vitest';
import {
  BALL, BOARD, DIVE, POOL, SLIDE, SWIM_DEPTH, TOWER, ballAct, ballAt, boardAct, boardLeave, deckHeight, deckStairs, diveAir, diveAt, diveTurn, freshBall, freshBoard, freshSlide, judge, poolDepth, poolGround, slideAct, tucked,
  type DeckCtx,
} from '../src/play/deck.ts';
import type { PlayEvent, PlayMsg } from '../src/play/protocol.ts';

// The Pool Deck's rules: the pool's floor and the stairs, dives and their marks, the slide, the ball.

const ctx = (id: number, now = 1_000, rnd = () => 0.5) => {
  const ev: PlayEvent[] = [];
  const scores: [string, number, number][] = [];
  const c: DeckCtx = { id, name: `p${id}`, now, pos: { x: 0, z: 0 }, rnd, emit: (e) => ev.push(e), score: (b, i, v) => scores.push([b, i, v]) };
  return { c, ev, scores };
};
const dive = (p: number, d: number, ...t: number[]): PlayMsg => ({ k: 'dive', p, d, ...Object.fromEntries(t.map((v, i) => ['abcefg'[i], v])) }) as PlayMsg;

describe('the pool', () => {
  it('is dry outside, steps down from the east and is deep under the board', () => {
    expect(poolDepth(POOL.x1 + 1, 70)).toBe(0);
    expect(poolDepth(POOL.x0 - 0.2, 70)).toBe(0);
    for (let x = POOL.x1 - 0.05, last = 0; x > POOL.x0 + 0.1; x -= 0.1) {
      const d = poolDepth(x, 76);
      expect(d).toBeGreaterThanOrEqual(last - 1e-9);
      expect(d - last).toBeLessThan(0.32);
      last = d;
    }
    // enough under the tip for a dive, and under the slide's end
    expect(poolDepth(BOARD.x, BOARD.tip + 1)).toBeGreaterThan(3);
    expect(poolDepth(SLIDE.end.x, SLIDE.end.z)).toBeGreaterThan(2);
    expect(poolDepth(POOL.x1 - 4, 76)).toBeLessThan(SWIM_DEPTH + 0.6);
  });

  it('has stairs without a step higher than a foot can climb', () => {
    for (const [r, top, dir] of [[TOWER.stairs, TOWER.top, -1], [BOARD.stairs, BOARD.top, 1]] as const) {
      const z = (r.z0 + r.z1) / 2;
      const from = dir < 0 ? r.x1 - 0.01 : r.x0 + 0.01;
      const to = dir < 0 ? r.x0 - 0.1 : r.x1 + 0.1;
      let last = 0;
      for (let x = from; dir < 0 ? x > to : x < to; x += dir * 0.05) {
        const y = poolGround(x, z);
        expect(y - last).toBeLessThan(0.16);
        expect(y).toBeGreaterThanOrEqual(last - 1e-9);
        last = y;
      }
      expect(last).toBe(top);
    }
    expect(deckStairs(BOARD.x, BOARD.tip - 0.1)).toBe(BOARD.top);
    expect(deckStairs(BOARD.x, BOARD.tip + 0.1)).toBeNull();
    expect(deckStairs(BOARD.x + 0.45, BOARD.tip - 0.1)).toBeNull();
    expect(deckHeight(-190, 71)).toBe(0);
  });
});

describe('the springboard', () => {
  it('leaves the board at the top and meets the water, sooner with less spring', () => {
    for (const p of [0, 300, DIVE.best[0], DIVE.best[1], 1000]) {
      const T = diveAir(p);
      expect(T).toBeGreaterThan(1.2);
      expect(T).toBeLessThan(2.6);
      expect(diveAt(p, 0)).toEqual({ out: 0, y: BOARD.top });
      // (the middle of the body, when the hands or toes go in)
      expect(diveAt(p, T).y + DIVE.middle).toBeCloseTo(POOL.water + DIVE.enter, 5);
    }
    expect(diveAir(200)).toBeLessThan(diveAir(DIVE.best[1]));
    expect(diveAir(1000)).toBeLessThan(diveAir(DIVE.best[1]));
  });

  it('spins while tucked, and only then quickly', () => {
    expect(tucked([200, 500, 700, 800], 1)).toBeCloseTo(0.4);
    expect(tucked([200], 1)).toBeCloseTo(0.8);
    expect(diveTurn([], 1)).toBeCloseTo(DIVE.slow);
    expect(diveTurn([0, 1000], 1)).toBeCloseTo(DIVE.fast);
  });

  it('marks a clean dive high and a flat one low, for the same dive', () => {
    const p = DIVE.best[1];
    const T = diveAir(p);
    const r = [0.5, 0.5, 0.5] as const;
    const need = (halves: number) => Math.round(((halves * Math.PI - DIVE.slow * T) / (DIVE.fast - DIVE.slow)) * 1000);
    for (let h = 1; h <= 4; h++) {
      const good = judge('front', p, [150, 150 + need(h)], r);
      expect(good.halves).toBe(h);
      expect(good.marks.every((m) => m >= 19)).toBe(true);
      const bad = judge('front', p, [150, 150 + need(h) + 170], r);
      expect(bad.points).toBeLessThan(good.points * 0.75);
      if (h > 1) expect(good.points).toBeGreaterThan(judge('front', p, [150, 150 + need(h - 1)], r).points);
    }
    expect(judge('back', p, [150, 150 + need(2)], r).name).toBe('Back somersault');
    // never more than the record board takes
    for (let i = 0; i < 2000; i++) {
      const j = judge(i % 2 ? 'front' : 'back', (i * 37) % 1001, [(i * 13) % 600, 600 + ((i * 29) % 1500)], [Math.random(), Math.random(), Math.random()]);
      expect(j.points).toBeGreaterThanOrEqual(0);
      expect(j.points).toBeLessThanOrEqual(150);
      expect(j.marks.every((m) => Number.isInteger(m) && m >= 0 && m <= 20)).toBe(true);
    }
  });

  it('takes one at a time, and marks whoever is up', () => {
    const s = freshBoard();
    const a = ctx(1);
    expect(boardAct(s, { k: 'up' }, a.c)).toBeNull();
    expect(boardAct(s, { k: 'up' }, ctx(2).c)).toContain('You');
    expect(boardAct(s, dive(700, 0), ctx(2).c)).toBe('Step onto the board first.');
    expect(boardAct(s, dive(1200, 0), a.c)).toBe('That wasn’t a dive.');
    expect(boardAct(s, dive(700, 0, 500, 300), a.c)).toBe('That wasn’t a dive.');
    expect(boardAct(s, dive(800, 0, 300, 700), a.c)).toBeNull();
    expect(a.scores).toEqual([['dive', 1, s.last!.points]]);
    expect(s.p).toBeNull();
    expect(a.ev.at(-1)).toMatchObject({ k: 'dive', p: 800, way: 'front', tucks: [300, 700] });
    boardAct(s, { k: 'up' }, ctx(2).c);
    expect(boardLeave(s, ctx(1).c)).toBe(false);
    expect(boardLeave(s, ctx(2).c)).toBe(true);
    expect(s.p).toBeNull();
  });
});

describe('the slide and the ball', () => {
  it('sends people down one after the other', () => {
    const s = freshSlide();
    const at: number[] = [];
    for (let id = 1; id <= 5; id++) {
      const c = ctx(id, 10_000 + id);
      expect(slideAct(s, { k: 'go' }, c.c)).toBeNull();
      at.push(c.ev[0]!.at as number);
    }
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(SLIDE.gap);
    expect(slideAct(s, { k: 'go' }, ctx(6, 10_010).c)).toContain('full');
    expect(slideAct(s, { k: 'go' }, ctx(1, 10_011).c)).toContain('already');
    expect(slideAct(s, { k: 'go' }, ctx(1, 10_000 + SLIDE.ms * 3).c)).toBeNull();
    expect(s.r.length).toBe(1);
  });

  it('keeps the ball in the pool, whoever hits it however', () => {
    const s = freshBall();
    for (let i = 0; i < 300; i++) {
      const c = ctx(1, 1_000 * (i + 1));
      const r = (n: number) => Math.round((Math.random() * 2 - 1) * n);
      expect(ballAct(s, { k: 'hit', x: -20_700 + r(700), z: 7_000 + r(800), y: 40, vx: r(700), vz: r(700), vy: Math.abs(r(700)) } as PlayMsg, c.c)).toBeNull();
      for (const t of [0, 0.3, 1, 4, 30, 4000]) {
        const b = ballAt(s, t);
        expect(b.x).toBeGreaterThanOrEqual(POOL.x0 + BALL.r);
        expect(b.x).toBeLessThanOrEqual(POOL.x1 - BALL.r);
        expect(b.z).toBeGreaterThanOrEqual(POOL.z0 + BALL.r);
        expect(b.z).toBeLessThanOrEqual(POOL.z1 - BALL.r);
        expect(b.y).toBeGreaterThanOrEqual(0);
      }
    }
    // (the second of two at once doesn't count)
    const was = { ...s };
    ballAct(s, { k: 'hit', x: -20_700, z: 7_000, y: 0, vx: 100, vz: 0, vy: 0 } as PlayMsg, ctx(2, s.at + 50).c);
    expect(s).toEqual(was);
  });
});
