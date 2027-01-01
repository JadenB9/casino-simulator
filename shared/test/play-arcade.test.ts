import { describe, it, expect } from 'vitest';
import { HOOP, arcadeAct, arcadeLeave, freshArcade, hoopWorth, hoopX, throwBall, type ArcadeCtx } from '../src/play/arcade.ts';
import type { PlayEvent } from '../src/play/protocol.ts';

const ctx = (id: number, now: number, ev: PlayEvent[] = [], scores: [string, number, number][] = []): ArcadeCtx => ({ id, name: `P${id}`, now, emit: (e) => void ev.push(e), score: (b, who, v) => void scores.push([b, who, v]) });

describe('the arcade machines', () => {
  it('one player at a time; a score counts once, and only if there was time for it', () => {
    const s = freshArcade('cab:1');
    const scores: [string, number, number][] = [];
    expect(arcadeAct(s, { k: 'start' }, ctx(1, 0))).toMatch(/not at this machine/);
    expect(arcadeAct(s, { k: 'join' }, ctx(1, 0))).toBeNull();
    expect(arcadeAct(s, { k: 'join' }, ctx(2, 0))).toMatch(/P1 is on this one/);
    arcadeAct(s, { k: 'start' }, ctx(1, 1000));
    arcadeAct(s, { k: 'over', v: 9_000_000 }, ctx(1, 31_000, [], scores));
    expect(scores).toEqual([]);
    arcadeAct(s, { k: 'start' }, ctx(1, 40_000));
    arcadeAct(s, { k: 'over', v: 2400 }, ctx(1, 70_000, [], scores));
    arcadeAct(s, { k: 'over', v: 2500 }, ctx(1, 70_100, [], scores));
    expect(scores).toEqual([['arcade', 1, 2400]]);
    expect(arcadeLeave(s, ctx(2, 0))).toBe(false);
    expect(arcadeLeave(s, ctx(1, 0))).toBe(true);
    expect(s.p).toBeNull();
  });

  it('the machines in an apartment are the same as the arcade’s', () => {
    expect(['cab', 'pin', 'hoop', 'air'].map((k) => freshArcade(`apt:4:${k}`).g)).toEqual(['runner', 'pinball', 'hoops', 'air']);
    const s = freshArcade('apt:4:pin');
    arcadeAct(s, { k: 'join' }, ctx(1, 0));
    expect(s.p).toMatchObject({ id: 1 });
  });
});

describe('hoops', () => {
  const rate = (t: number, a = 0) => {
    const good: number[] = [];
    for (let p = 0; p <= 1000; p += 10) if (throwBall(a, p, t).made) good.push(p);
    return good;
  };

  it('a good throw goes in and a bad one doesn’t, with a window you can learn', () => {
    const good = rate(0);
    expect(good.length).toBeGreaterThan(12);
    expect(good.length).toBeLessThan(50);
    expect(throwBall(0, 0, 0).made).toBe(false);
    expect(throwBall(0, 1000, 0).made).toBe(false);
    const mid = good[Math.floor(good.length / 2)]!;
    expect(throwBall(1000, mid, 0).made).toBe(false);
    expect(throwBall(0, mid, 0)).toMatchObject({ made: true });
    expect(throwBall(0, mid, 0).ms).toEqual(throwBall(0, mid, 0).ms);
  });

  it('the hoop keeps still, then goes from side to side; a lead finds it', () => {
    expect(hoopX(14_000)).toBe(0);
    let lo = 0;
    let hi = 0;
    for (let t = HOOP.moves; t < HOOP.ms; t += 50) {
      lo = Math.min(lo, hoopX(t));
      hi = Math.max(hi, hoopX(t));
      expect(Math.abs(hoopX(t + 50) - hoopX(t))).toBeLessThan(0.02);
    }
    expect([lo, hi].map((v) => Math.round(Math.abs(v) * 100))).toEqual([24, 24]);
    expect([-800, -400, 0, 400, 800].some((a) => rate(HOOP.moves + 900, a).length > 5)).toBe(true);
  });

  it('a game: throws count two, three at the end; not before it starts, nor after', () => {
    const s = freshArcade('hoop:1');
    const ev: PlayEvent[] = [];
    const scores: [string, number, number][] = [];
    arcadeAct(s, { k: 'join' }, ctx(1, 0));
    arcadeAct(s, { k: 'start' }, ctx(1, 0, ev));
    const t0 = HOOP.ready;
    const p = rate(0)[8]!;
    const shot = (t: number) => arcadeAct(s, { k: 'shot', a: 0, p }, ctx(1, t0 + t, ev, scores));
    shot(-1000);
    expect(s.v).toBe(0);
    shot(100);
    shot(150);
    expect(s.v).toBe(2);
    shot(700);
    expect(s.v).toBe(4);
    shot(HOOP.ms + 900);
    expect(s.v).toBe(4);
    expect(hoopWorth(HOOP.ms - 5000)).toBe(3);
    arcadeAct(s, { k: 'over', v: 0 }, ctx(1, t0 + HOOP.ms + 2000, ev, scores));
    expect(scores).toEqual([['hoops', 1, 4]]);
    expect(ev.filter((e) => e.k === 'ball').length).toBe(2);
  });
});
