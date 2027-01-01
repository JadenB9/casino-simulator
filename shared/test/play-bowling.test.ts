import { describe, it, expect } from 'vitest';
import { ALL, FRAMES, LANE, PINS, THROW, botThrow, count, frameOf, marks, parseThrow, rackAfter, roll, strikesRunning, total, totals, type Card } from '../src/play/bowling.ts';
import { HOUSE, MAX_BOWLERS, SET_MS, WALK_MS, freshLane, houseGame, laneAct, laneLeave, type LaneCtx, type LaneState, type RollEvent } from '../src/play/lanes.ts';
import { LANES, laneToWorld, laneZ, placeOfPlay } from '../src/play/places.ts';
import { isStationId, parsePlay } from '../src/play/protocol.ts';
import { ZONES, inRect } from '../src/zones.ts';
import { seededRng } from './helpers/seeded.ts';

/** 0 to 1, the same run every time. */
const rng = (seed: number) => {
  const r = seededRng(seed);
  return () => r.next32() / 2 ** 32;
};

const strike = [10];

describe('bowling: the score', () => {
  it('counts strikes and spares with the balls after them', () => {
    expect(total(Array.from({ length: 9 }, () => [...strike]).concat([[10, 10, 10]]))).toBe(300);
    expect(total(Array.from({ length: 9 }, () => [9, 1]).concat([[9, 1, 9]]))).toBe(190);
    expect(total(Array.from({ length: 10 }, () => [9, 0]))).toBe(90);
    expect(total([[10], [7, 3], [9, 0], [10], [0, 8], [8, 2], [0, 6], [10], [10], [10, 8, 1]])).toBe(167);
  });

  it('leaves a frame open until the balls it waits for are thrown', () => {
    expect(totals([[10], [7]])[0]).toBeNull();
    expect(totals([[10], [7, 3]])[0]).toBe(20);
    expect(totals([[10], [7, 3]])[1]).toBeNull();
    expect(totals([[3, 4], [5]])[0]).toBe(7);
  });

  it('writes X, / and - as a score sheet does, and knows a run of strikes', () => {
    expect(marks([10], 0)).toEqual(['X']);
    expect(marks([7, 3], 2)).toEqual(['7', '/']);
    expect(marks([0, 4], 2)).toEqual(['-', '4']);
    expect(marks([10, 10, 3], 9)).toEqual(['X', 'X', '3']);
    expect(strikesRunning([[10], [10], [10]])).toBe(3);
    expect(strikesRunning([[10], [3, 4]])).toBe(0);
  });

  it('sets a full rack after a frame, and leaves what stands within one', () => {
    expect(rackAfter(ALL, 0b11, false)).toBe(ALL & ~0b11);
    expect(rackAfter(ALL, ALL, true)).toBe(ALL);
  });
});

describe('bowling: the ball', () => {
  it('rolls the same way every time, and always comes to rest', () => {
    const r = rng(5);
    for (let i = 0; i < 200; i++) {
      const t = { x: Math.round((r() * 2 - 1) * THROW.x), a: Math.round((r() * 2 - 1) * THROW.a), v: Math.round(THROW.v[0] + r() * (THROW.v[1] - THROW.v[0])), s: Math.round((r() * 2 - 1) * THROW.s) };
      const a = roll(t);
      expect(roll(t)).toEqual(a);
      expect(a.secs).toBeLessThan(9);
      expect(a.down & ~ALL).toBe(0);
    }
  });

  it('only knocks down pins that stood', () => {
    const r = rng(8);
    for (let i = 0; i < 60; i++) {
      const standing = 1 + Math.floor(r() * 1022);
      expect(roll(botThrow(standing, r, 0.9), standing).down & ~standing).toBe(0);
    }
  });

  it('a gutter ball is a gutter ball', () => {
    expect(count(roll({ x: 400, a: 60, v: 800, s: 0 }).down)).toBe(0);
  });

  it('refuses throws nobody could make', () => {
    expect(parseThrow({ x: 0, a: 0, v: 800, s: 0 })).not.toBeNull();
    for (const bad of [{ x: 441, a: 0, v: 800, s: 0 }, { x: 0, a: 71, v: 800, s: 0 }, { x: 0, a: 0, v: 1001, s: 0 }, { x: 0, a: 0, v: 800, s: 0.5 }, { x: 0, a: 0, v: 800 }]) expect(parseThrow(bad)).toBeNull();
  });
});

const ctx = (id: number, now: number, ev: RollEvent[], scores: number[][] = []): LaneCtx => ({ id, name: `P${id}`, now, rnd: rng(id * 7 + now), emit: (e) => void ev.push(e as unknown as RollEvent), score: (who, n) => void scores.push([who, n]) });

describe('a lane', () => {
  it('plays a whole game against the house, one ball after another', () => {
    const s = freshLane();
    const ev: RollEvent[] = [];
    const scores: number[][] = [];
    let now = 1_000_000;
    expect(laneAct(s, { k: 'join', h: 2 }, ctx(5, now, ev))).toBeNull();
    expect(s.p.map((p) => p.id > 0)).toEqual([true, false, false]);
    expect(new Set(s.p.map((p) => p.name)).size).toBe(3);
    for (let n = 0; n < 30 && !s.over; n++) {
      expect(s.p[s.turn]!.id).toBe(5);
      now = s.until + 500;
      laneAct(s, { k: 'throw', x: 120, a: 5, v: 820, s: -35 }, ctx(5, now, ev, scores));
    }
    expect(s.over).toBe(true);
    for (const p of s.p) expect(frameOf(p.card)).toBe(FRAMES);
    expect(scores).toEqual([[5, total(s.p[0]!.card)]]);
    // never two balls at once
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.at - ev[i - 1]!.at).toBeGreaterThan(WALK_MS + SET_MS);
    laneAct(s, { k: 'again' }, ctx(5, s.until + 10, ev));
    expect(s.over).toBe(false);
    expect(s.p[0]!.card).toEqual([]);
  });

  it('hears nobody out of turn, and no second ball while the pins are being set', () => {
    const s = freshLane();
    const ev: RollEvent[] = [];
    laneAct(s, { k: 'join', h: 0 }, ctx(5, 1000, ev));
    expect(laneAct(s, { k: 'throw', x: 0, a: 0, v: 800, s: 0 }, ctx(6, 1000, ev))).toBe('Join the lane first.');
    laneAct(s, { k: 'join' }, ctx(6, 1000, ev));
    laneAct(s, { k: 'throw', x: 0, a: 0, v: 800, s: 0 }, ctx(6, 1000, ev));
    expect(ev.length).toBe(0);
    laneAct(s, { k: 'throw', x: 0, a: 0, v: 800, s: 0 }, ctx(5, 1000, ev));
    laneAct(s, { k: 'throw', x: 0, a: 0, v: 800, s: 0 }, ctx(s.p[s.turn]!.id, 1200, ev));
    expect(ev.length).toBe(1);
  });

  it('a friend takes a house bowler’s place on a full lane, and the lane empties when the last one goes', () => {
    const s: LaneState = freshLane();
    laneAct(s, { k: 'join', h: 2 }, ctx(1, 0, []));
    for (const id of [2, 3, 4]) expect(laneAct(s, { k: 'join' }, ctx(id, 0, []))).toBeNull();
    expect(s.p.length).toBe(MAX_BOWLERS);
    expect(s.p.filter((p) => p.id > 0).map((p) => p.id)).toEqual([1, 2, 3, 4]);
    expect(laneAct(s, { k: 'join' }, ctx(5, 0, []))).toMatch(/full/);
    for (const id of [1, 2, 3, 4]) expect(laneLeave(s, ctx(id, 0, []))).toBe(true);
    expect(s).toEqual(freshLane());
  });

  it('the house’s own game is the same for everyone who looks', () => {
    expect(houseGame(2, 600_000, rng(3))).toEqual(houseGame(2, 600_000, rng(3)));
    const g = houseGame(2, 0, rng(3));
    expect(g.s.p.every((p) => p.id < 0 && HOUSE.some((h) => h.name === p.name))).toBe(true);
    expect(g.ev.at(-1)!.at).toBeLessThan(600_000);
  });
});

describe('where the lanes are', () => {
  it('eight lanes side by side inside their zone, none over another', () => {
    const zs = Array.from({ length: LANES.count }, (_, i) => laneZ(i)).sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) expect(zs[i]! - zs[i - 1]!).toBeGreaterThan(LANES.wide);
    for (let i = 0; i < LANES.count; i++) {
      for (const [x, y] of [[0, 0], [0, LANE.length + LANE.deck]] as const) {
        const w = laneToWorld(i, x, y);
        expect(inRect(ZONES.lanes, w.x * 100, w.z * 100)).toBe(true);
      }
      expect(placeOfPlay(`lane:${i + 1}`)?.zone).toBe('lanes');
    }
    expect(placeOfPlay('lane:9')).toBeNull();
    // (x to the bowler's right, who faces the pins)
    expect(laneToWorld(0, 1, 0).z).toBeLessThan(laneToWorld(0, 0, 0).z);
    expect(PINS.length).toBe(10);
  });
});

describe('what goes over the socket', () => {
  it('lets through a station, a verb and small numbers, and nothing else', () => {
    expect(parsePlay({ t: 'play', at: 'lane:3', m: { k: 'throw', x: 1, a: 2, v: 800, s: -4 } })).toEqual({ t: 'play', at: 'lane:3', m: { k: 'throw', x: 1, a: 2, v: 800, s: -4 } });
    expect(parsePlay({ t: 'plays', extra: 1 })).toEqual({ t: 'plays' });
    expect(parsePlay({ t: 'records', board: 'bowl' })).toEqual({ t: 'records', board: 'bowl' });
    for (const bad of [
      null,
      { t: 'records', board: 'toString' },
      { t: 'play', at: 'LANE:3', m: { k: 'join' } },
      { t: 'play', at: 'lane:3', m: { k: 'j' } },
      { t: 'play', at: 'lane:3', m: { k: 'join', h: 0.5 } },
      { t: 'play', at: 'lane:3', m: { k: 'join', h: {} } },
      { t: 'play', at: 'lane:3', m: { k: 'join', word: 'x'.repeat(25) } },
      { t: 'play', at: 'lane:3', m: { k: 'join', __proto__: 1, constructor: 1 } },
    ]) expect(parsePlay(bad)).toBeNull();
  });

  it('knows a station’s id when it sees one', () => {
    for (const good of ['lane:3', 'apt:12:tv', 'golf', 'table:1']) expect(isStationId(good)).toBe(true);
    for (const bad of ['', 'lane:', 'lane:3:4:5', 'Lane:3', 'lane 3', 7, null]) expect(isStationId(bad)).toBe(false);
  });
});

export type { Card };
