import { describe, it, expect } from 'vitest';
import { BALLS, BALL_R, CUP_R, DICE, GolfSim, HOLES, MAX_STROKES, PAR, PUTT, SAILS, SWING_MS, freshRound, gateShut, golfAct, golfLeave, holeToWorld, parsePutt, rollPutt, strokes, turfAt, turn, worldToHole, type GolfCtx, type Putt, type PuttEvent, type Round } from '../src/play/golf.ts';
import { placeOfPlay } from '../src/play/places.ts';
import { BOARDS, isStationId, parsePlay } from '../src/play/protocol.ts';
import { ZONES, inRect } from '../src/zones.ts';
import { seededRng } from './helpers/seeded.ts';

/** 0 to 1, the same run every time. */
const rng = (seed: number) => {
  const r = seededRng(seed);
  return () => r.next32() / 2 ** 32;
};

const T0 = 1_800_000_000_000;
const toward = (a: number, v: number, t = T0): Putt => ({ dx: Math.round(Math.cos(a) * 1000), dy: Math.round(Math.sin(a) * 1000), v, t });
const UP = Math.PI / 2;

/** Inside a hole's curb (and not in one of its blocks). */
function inside(ring: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** How far a place is from a line between two others. */
function off(x: number, y: number, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): number {
  const [ex, ey] = [bx - ax, by - ay];
  const k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
  return Math.hypot(x - ax - ex * k, y - ay - ey * k);
}
const sides = (ring: readonly (readonly [number, number])[]) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]!] as const);
const outline = (i: number) => HOLES[i]!.edge.map(([x, y]) => {
  const w = holeToWorld(i, x, y);
  return [w.x, w.z] as const;
});

describe('mini golf: the ball', () => {
  it('rolls the same way every time, and every putt ends', () => {
    const r = rng(5);
    for (let i = 0; i < 270; i++) {
      const p = toward(r() * Math.PI * 2, Math.round(PUTT.min + r() * (PUTT.max - PUTT.min)), T0 + Math.floor(r() * 20_000));
      const a = rollPutt(i % 9, 0, 0, p);
      expect(rollPutt(i % 9, 0, 0, p)).toEqual(a);
      expect(a.secs).toBeLessThanOrEqual(24);
      expect(['cup', 'water', 'rest']).toContain(a.end);
    }
  });

  it('never gets out over a curb or into a block', () => {
    const r = rng(11);
    for (let i = 0; i < 360; i++) {
      const h = HOLES[i % 9]!;
      const s = new GolfSim(h, 0, 0, toward(r() * Math.PI * 2, 200 + Math.round(r() * 400), T0 + i * 377));
      while (s.step()) if (!s.ride) expect(inside(h.edge, s.x, s.y)).toBe(true);
      for (const b of h.blocks ?? []) expect(inside(b, s.x, s.y)).toBe(false);
    }
  });

  it('knows its sines without asking the machine', () => {
    for (let i = -40; i < 90; i++) {
      const [c, s] = turn(i / 37);
      expect(c).toBeCloseTo(Math.cos((i / 37) * Math.PI * 2), 7);
      expect(s).toBeCloseTo(Math.sin((i / 37) * Math.PI * 2), 7);
    }
  });

  it('drops in the cup when it’s slow enough, and runs over it when it isn’t', () => {
    // from half a metre straight below the sixth's cup
    const [cx, cy] = HOLES[5]!.cup;
    const from = (v: number) => {
      const s = new GolfSim(HOLES[5]!, cx, cy - 0.5, toward(UP, v));
      while (s.step() && !s.knock);
      return s;
    };
    expect(from(130).end).toBe('cup');
    const fast = from(330);
    expect(fast.end).toBeNull();
    expect(fast.knock!.kind).toBe('lip');
    expect(CUP_R).toBeGreaterThan(BALL_R * 2);
  });

  it('is lost in the river, and over it on the bridge', () => {
    expect(rollPutt(5, 0, 0, toward(UP + 0.1, 330)).end).toBe('water');
    // from the tee over the middle of the bridge, where it's highest
    const b = HOLES[5]!.pads![0]!;
    const a = Math.atan2(b.y1, (b.x0 + b.x1) / 2);
    const s = new GolfSim(HOLES[5]!, 0, 0, toward(a, 360));
    while (s.step() && s.y < 5.6);
    expect(s.end).toBeNull();
    expect(turfAt(HOLES[5]!, 0.4, 4.25)).toBeCloseTo(0.1, 5);
  });

  it('goes round the loop only if it’s hit hard enough', () => {
    const l = HOLES[2]!.loop!;
    const at = (v: number) => rollPutt(2, l.x, 3, toward(UP, v));
    expect(at(420).y).toBeGreaterThan(l.y2);
    expect(at(260).y).toBeLessThan(l.y);
  });

  it('falls through a card’s hole to the lower green', () => {
    const p = HOLES[7]!.pipes![1]!;
    const s = new GolfSim(HOLES[7]!, p.x, p.y - 0.4, toward(UP, 110));
    while (s.step() && !s.ride);
    expect(s.ride?.kind).toBe('pipe');
    while (s.step());
    expect(s.y).toBeGreaterThan(p.out[1]);
    expect(turfAt(HOLES[7]!, s.x, s.y)).toBe(0);
  });
});

describe('mini golf: what moves', () => {
  it('the slot machine always has just one door open', () => {
    const g = HOLES[4]!.gates!;
    const open = [0, 0, 0];
    for (let ms = 0; ms < g[0]!.period * 2; ms += 7) {
      const now = g.map((d) => !gateShut(d, T0 + ms));
      expect(now.filter(Boolean).length).toBe(1);
      open[now.indexOf(true)]!++;
    }
    for (const n of open) expect(n).toBeGreaterThan(400);
  });

  it('a ball meets a shut door and passes an open one', () => {
    const g = HOLES[4]!.gates![1]!;
    // (0.56 m at 3 m/s: there in about 190 ms)
    const at = (ms: number) => rollPutt(4, 0, 3.9, toward(UP, 300, ms)).y;
    const base = T0 - (T0 % g.period);
    const times = Array.from({ length: g.period / 50 }, (_, i) => base + i * 50);
    const through = times.filter((t) => at(t) > 5.5);
    for (const t of through) expect(gateShut(g, t + 190) && gateShut(g, t + 130) && gateShut(g, t + 250)).toBe(false);
    expect(through.length / times.length).toBeGreaterThan(0.25);
    expect(through.length / times.length).toBeLessThan(0.4);
  });

  it('the windmill’s sail is down at the door when the door is shut', () => {
    const g = HOLES[6]!.gates![0]!;
    for (let k = 0; k < 4; k++) {
      expect(gateShut(g, k * SAILS.period)).toBe(true);
      expect(gateShut(g, (k + 0.5) * SAILS.period)).toBe(false);
    }
  });

  it('the roulette ring lets a ball in by its gaps and turns it away elsewhere', () => {
    const r = HOLES[1]!.ring!;
    const at = (t: number) => {
      const o = rollPutt(1, 0, 6.6, toward(UP, 200, t));
      return o.end === 'cup' || Math.hypot(o.x - r.x, o.y - r.y) < r.r0;
    };
    const n = Array.from({ length: 100 }, (_, i) => at(T0 + i * 100)).filter(Boolean).length;
    expect(n).toBeGreaterThan(15);
    expect(n).toBeLessThan(70);
  });
});

describe('mini golf: the course', () => {
  it('every hole can be done in par', () => {
    HOLES.forEach((h, i) => {
      const r = rng(40 + i);
      let from: { x: number; y: number }[] = [{ x: 0, y: 0 }];
      let took = 0;
      for (let n = 1; n <= h.par && !took; n++) {
        const next: { x: number; y: number }[] = [];
        for (const b of from)
          for (let k = 0; k < (n === 1 ? 900 : 260) && !took; k++) {
            const cup = Math.atan2(h.cup[1] - b.y, h.cup[0] - b.x);
            const a = k % 2 ? cup + (r() - 0.5) * 0.5 : UP + (r() - 0.5) * 1.2;
            const o = rollPutt(i, b.x, b.y, toward(a, Math.round(60 + r() * 500), T0 + Math.floor(r() * 10_000)));
            if (o.end === 'cup') took = n;
            else if (o.end === 'rest') next.push(o);
          }
        // (the nearest to the cup, and the furthest down the hole)
        const near = (p: { x: number; y: number }) => Math.hypot(p.x - h.cup[0], p.y - h.cup[1]);
        from = [...[...next].sort((p, q) => near(p) - near(q)).slice(0, 8), ...[...next].sort((p, q) => q.y - p.y).slice(0, 4)];
      }
      expect(took, h.name).toBeGreaterThan(0);
      expect(took).toBeLessThanOrEqual(h.par);
    });
  }, 60_000);

  it('lies inside its floor, each hole clear of the others, the cup and the tee on its green', () => {
    HOLES.forEach((h, i) => {
      for (const [x, z] of outline(i)) expect(inRect(ZONES.golf, x * 100, z * 100)).toBe(true);
      expect(inside(h.edge, 0, 0)).toBe(true);
      expect(inside(h.edge, ...h.cup)).toBe(true);
      for (const [a, b] of sides(h.edge)) expect(off(...h.cup, a, b)).toBeGreaterThan(0.3);
      for (const b of h.blocks ?? []) expect(inside(b, ...h.cup) || inside(b, 0, 0)).toBe(false);
      for (let j = i + 1; j < HOLES.length; j++) {
        const o = outline(j);
        // (a curb's width each, and room between)
        for (const [x, z] of outline(i)) {
          expect(inside(o, x, z), `${i + 1} in ${j + 1}`).toBe(false);
          expect(Math.min(...sides(o).map(([a, b]) => off(x, z, a, b))), `${i + 1} by ${j + 1}`).toBeGreaterThan(0.6);
        }
      }
    });
    expect(PAR).toBe(27);
    expect(DICE.length).toBe(3);
  });

  it('leaves the way round at least 1.3 m wide', () => {
    // from the elevators past the first tee, along the north, down the west, back along the south
    const round = [[-184.5, 0], [-188.4, -2.6], [-189.4, -10.6], [-214.7, -10.75], [-214.7, 10.9], [-204, 10.8], [-191.2, 10.8], [-191.1, 6.2], [-184.5, 0]] as const;
    for (let k = 0; k < round.length - 1; k++) {
      const [a, b] = [round[k]!, round[k + 1]!];
      for (let t = 0; t <= 1; t += 0.01) {
        const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        HOLES.forEach((_, i) => {
          const o = outline(i);
          expect(inside(o, x, z), `${i + 1} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
          expect(Math.min(...sides(o).map(([p, q]) => off(x, z, p, q))), `${i + 1} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0.65 + 0.12);
        });
      }
    }
  });

  it('a place in the world and on a hole are the same place', () => {
    HOLES.forEach((_, i) => {
      const w = holeToWorld(i, 0.37, 4.2);
      const p = worldToHole(i, w.x, w.z);
      expect(p.x).toBeCloseTo(0.37, 9);
      expect(p.y).toBeCloseTo(4.2, 9);
      // (x is to the right of somebody looking down the hole)
      const [o, f, r] = [holeToWorld(i, 0, 0), holeToWorld(i, 0, 1), holeToWorld(i, 1, 0)];
      expect((f.x - o.x) * (r.z - o.z) - (f.z - o.z) * (r.x - o.x)).toBeCloseTo(1, 9);
    });
  });
});

const ctx = (id: number, now: number, ev: PuttEvent[], scores: number[][] = [], owner = id): GolfCtx => ({ owner, id, name: `P${id}`, now, emit: (e) => void ev.push(e as unknown as PuttEvent), score: (who, n) => void scores.push([who, n]) });
const putt = (x: number, y: number, v: number, t: number) => ({ k: 'putt', x, y, v, t });

describe('a round', () => {
  it('goes through all nine holes and scores once', () => {
    const s = freshRound();
    const ev: PuttEvent[] = [];
    const scores: number[][] = [];
    const r = rng(9);
    let now = T0;
    golfAct(s, { k: 'tee', h: 6, c: 2 }, ctx(5, now, ev));
    expect(s).toMatchObject({ id: 5, name: 'P5', h: 6, c: 2, n: 0 });
    for (let n = 0; n < 9 * MAX_STROKES && !s.over; n++) {
      const h = HOLES[s.h]!;
      const a = Math.atan2(h.cup[1] - s.y, h.cup[0] - s.x) + (r() - 0.5) * 0.3;
      now = s.until + 900;
      golfAct(s, putt(Math.round(Math.cos(a) * 1000), Math.round(Math.sin(a) * 1000), 150 + Math.round(r() * 250), now + SWING_MS), ctx(5, now, ev, scores));
    }
    expect(s.over).toBe(true);
    expect(s.done).toBe(9);
    expect(s.card.every((n) => n >= 1 && n <= MAX_STROKES)).toBe(true);
    expect(scores).toEqual([[5, strokes(s.card)]]);
    // in order from the tee it began at, one putt after another
    expect([...new Set(ev.map((e) => e.h))]).toEqual([6, 7, 8, 0, 1, 2, 3, 4, 5]);
    for (let i = 1; i < ev.length; i++) expect(ev[i]!.p.t).toBeGreaterThan(ev[i - 1]!.p.t + ev[i - 1]!.secs * 1000 - 1);
    expect(ev.filter((e) => e.got).length).toBe(9);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    // another putt changes nothing; another round starts afresh
    const was = JSON.stringify(s);
    golfAct(s, putt(0, 1000, 200, now), ctx(5, s.until + 5000, ev, scores));
    expect(JSON.stringify(s)).toBe(was);
    golfAct(s, { k: 'tee', h: 0, c: 1 }, ctx(5, s.until + 5000, ev));
    expect(s).toMatchObject({ h: 0, done: 0, over: false, card: [0, 0, 0, 0, 0, 0, 0, 0, 0] });
  });

  it('the event says it all: whoever replays it ends where the server did', () => {
    const s = freshRound();
    const ev: PuttEvent[] = [];
    golfAct(s, { k: 'tee', h: 1, c: 0 }, ctx(5, T0, ev));
    golfAct(s, putt(31, 999, 310, T0 + SWING_MS), ctx(5, T0, ev));
    const e = JSON.parse(JSON.stringify(ev[0])) as PuttEvent;
    expect(e.at).toBe(T0);
    const o = rollPutt(e.h, e.x, e.y, e.p);
    expect([o.end, o.secs]).toEqual([e.end, e.secs]);
    if (o.end === 'rest') expect([o.x, o.y]).toEqual([s.x, s.y]);
  });

  it('water costs a stroke and brings the ball back; the seventh stroke is the last', () => {
    const s: Round = freshRound();
    const ev: PuttEvent[] = [];
    golfAct(s, { k: 'tee', h: 5, c: 0 }, ctx(5, T0, ev));
    golfAct(s, putt(-100, 995, 330, T0 + SWING_MS), ctx(5, T0, ev));
    expect(ev[0]).toMatchObject({ end: 'water', n: 1, got: 0 });
    expect(s).toMatchObject({ n: 2, x: 0, y: 0, h: 5 });
    for (let i = 0; i < 5; i++) golfAct(s, putt(-1000, 0, 20, s.until + 600), ctx(5, s.until + 100, ev));
    expect(ev.at(-1)).toMatchObject({ n: 7, got: MAX_STROKES });
    expect(s).toMatchObject({ h: 6, n: 0, done: 1 });
    expect(s.card[5]).toBe(MAX_STROKES);
  });

  it('hears nobody else, no putt before the ball lies still, and no nonsense', () => {
    const s = freshRound();
    const ev: PuttEvent[] = [];
    expect(golfAct(s, { k: 'tee', h: 0, c: 0 }, ctx(6, T0, ev, [], 5))).toMatch(/someone else/);
    expect(golfAct(s, putt(0, 1000, 200, T0), ctx(5, T0, ev))).toMatch(/Start at a tee/);
    for (const bad of [{ h: 9, c: 0 }, { h: -1, c: 0 }, { h: 0.5, c: 0 }, { h: 0, c: BALLS.length }, { h: 0, d: 0 }] as Record<string, number>[]) golfAct(s, { k: 'tee', ...bad }, ctx(5, T0, ev));
    expect(s.id).toBe(0);
    golfAct(s, { k: 'tee', h: 0, c: 0 }, ctx(5, T0, ev));
    golfAct(s, putt(0, 1000, 300, T0 + SWING_MS), ctx(5, T0, ev));
    golfAct(s, putt(0, 1000, 300, T0 + SWING_MS + 200), ctx(5, T0 + 200, ev));
    // (nor a new round in the middle of this one)
    golfAct(s, { k: 'tee', h: 3, c: 0 }, ctx(5, T0 + 300, ev));
    expect(ev.length).toBe(1);
    expect(s.h).toBe(0);
  });

  it('a putt can’t be hit in the past, nor far ahead', () => {
    for (const [t, lo, hi] of [[0, -250, -250], [T0 + 900_000, SWING_MS + 500, SWING_MS + 500], [T0 + 300, 300, 300]] as const) {
      const s = freshRound();
      const ev: PuttEvent[] = [];
      golfAct(s, { k: 'tee', h: 0, c: 0 }, ctx(5, T0, ev));
      golfAct(s, putt(0, 1000, 300, t), ctx(5, T0, ev));
      expect(ev[0]!.p.t - T0).toBeGreaterThanOrEqual(lo);
      expect(ev[0]!.p.t - T0).toBeLessThanOrEqual(hi);
    }
  });

  it('refuses putts nobody could make', () => {
    expect(parsePutt({ x: 0, y: 1000, v: 300, t: T0 })).not.toBeNull();
    for (const bad of [{ x: 0, y: 0, v: 300, t: 1 }, { x: 50, y: 50, v: 300, t: 1 }, { x: 1001, y: 0, v: 300, t: 1 }, { x: 0, y: 1000, v: PUTT.max + 1, t: 1 }, { x: 0, y: 1000, v: PUTT.min - 1, t: 1 }, { x: 0.5, y: 1000, v: 300, t: 1 }, { x: 0, y: 1000, v: 300, t: -1 }, { x: 0, y: 1000, v: 300 }, { x: NaN, y: 1000, v: 300, t: 1 }, { x: '0', y: 1000, v: 300, t: 1 }]) expect(parsePutt(bad)).toBeNull();
  });

  it('is forgotten when its player goes', () => {
    const s = freshRound();
    golfAct(s, { k: 'tee', h: 4, c: 3 }, ctx(5, T0, []));
    expect(golfLeave(s)).toBe(true);
    expect(s).toEqual(freshRound());
    expect(golfLeave(s)).toBe(false);
  });

  it('is a station of its own floor, and its messages fit the socket', () => {
    expect(placeOfPlay('golf:123')?.zone).toBe('golf');
    for (const bad of ['golf:', 'golf:x', 'golf:-1', 'golf:1:2', 'golf']) expect(placeOfPlay(bad)).toBeNull();
    expect(isStationId('golf:123')).toBe(true);
    const m = { t: 'play', at: 'golf:123', m: putt(-707, 707, 412, T0) };
    expect(parsePlay(m)).toEqual(m);
    expect(BOARDS.golf!.best).toBe('low');
  });
});
