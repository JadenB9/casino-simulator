import { describe, it, expect } from 'vitest';
import { KARTS, KART_AT, MAX_GRID, RACE_LAPS, freshKarts, kartAct, kartCar, kartLeave, kartMoved, kartNo, placings, racing, type KartCtx, type KartState } from '../src/play/karts.ts';
import { HOUSE_DRIVERS, houseAt, houseFinish, quickWay, raceHome, type HousePose } from '../src/play/karts-house.ts';
import { BAYS, PITLANE, TRACK, along, bayOf, housePark, outSpot, project, slotPose, trackPlace } from '../src/play/karts-track.ts';
import { placeOfPlay } from '../src/play/places.ts';
import { isStationId, type PlayEvent } from '../src/play/protocol.ts';
import { ZONES, inRect } from '../src/zones.ts';

const L = TRACK.length;
const Z = ZONES.karts;
/** A barrier's thickness beyond the track's edge. */
const THICK = 0.46;
const steps = (n: number) => Array.from({ length: n }, (_, i) => i / n);

describe('the kart track', () => {
  it('closes, is as long as a kart track is, and turns once round', () => {
    const a = along(TRACK.line, 0);
    const b = along(TRACK.line, L - 1e-6);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01);
    expect(Math.abs(a.yaw - b.yaw)).toBeLessThan(0.02);
    expect(L).toBeGreaterThan(220);
    expect(L).toBeLessThan(300);
    expect(TRACK.half * 2).toBeGreaterThanOrEqual(6.5);
  });

  it('stays inside its zone with its barriers, and so does the pit lane', () => {
    for (const f of steps(600)) for (const d of [-1, 1]) {
      const p = along(TRACK.line, f * L, d * (TRACK.half + THICK));
      expect(inRect({ minX: Z.minX + 100, maxX: Z.maxX - 100, minZ: Z.minZ + 100, maxZ: Z.maxZ - 100 }, p.x * 100, p.z * 100)).toBe(true);
    }
    for (let n = 1; n <= KARTS; n++) expect(inRect(Z, bayOf(n).x * 100, bayOf(n).z * 100)).toBe(true);
  });

  it('never runs into itself: two stretches keep a barrier each between them', () => {
    const at = steps(560).map((f) => ({ s: f * L, ...along(TRACK.line, f * L) }));
    for (const a of at) for (const b of at) {
      const gap = Math.min(Math.abs(a.s - b.s), L - Math.abs(a.s - b.s));
      if (gap < 24) continue;
      expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.s.toFixed(0)} and ${b.s.toFixed(0)}`).toBeGreaterThan(TRACK.half * 2 + THICK * 2 - 0.02);
    }
  });

  it('knows where a point on it is', () => {
    for (const f of steps(97)) for (const d of [-3, 0, 2.5]) {
      const p = along(TRACK.line, f * L, d);
      const q = trackPlace(p.x, p.z);
      expect(Math.min(Math.abs(q.s - f * L), L - Math.abs(q.s - f * L))).toBeLessThan(0.25);
      expect(Math.abs(q.d - d)).toBeLessThan(0.08);
    }
  });

  it('has its checkpoints in order, each a short drive from the last', () => {
    expect(TRACK.gates[0]).toBe(0);
    TRACK.gates.forEach((g, i) => {
      const next = i + 1 < TRACK.gates.length ? TRACK.gates[i + 1]! : L;
      expect(next - g).toBeGreaterThan(5);
      expect(next - g).toBeLessThan(23);
    });
  });

  it('has room on the grid for everyone, behind the line and not inside each other', () => {
    for (let i = 0; i < MAX_GRID; i++) {
      const a = slotPose(i);
      expect(a.s).toBeGreaterThan(L - 30);
      expect(Math.abs(a.d)).toBeLessThan(TRACK.half - 0.8);
      for (let j = 0; j < i; j++) {
        const b = slotPose(j);
        expect(Math.abs(a.s - b.s) > 1.95 || Math.abs(a.d - b.d) > 1.4).toBe(true);
      }
    }
  });

  it('has a pit lane that leaves the track and comes back, and places beside it', () => {
    for (const s of [0, PITLANE.length]) expect(Math.abs(trackPlace(along(PITLANE.line, s).x, along(PITLANE.line, s).z).d)).toBeLessThan(TRACK.half);
    for (let i = 0; i < 3; i++) {
      const h = housePark(i);
      expect(project(PITLANE.line, h.x, h.z).d).toBeGreaterThan(-PITLANE.right(h.s));
    }
    // (you get out on the lobby's side, off the lane)
    for (let n = 1; n <= KARTS; n++) expect(outSpot(n).x).toBeGreaterThan(BAYS.x + 1.5);
  });
});

const pose = (): HousePose => ({ x: 0, z: 0, yaw: 0, v: 0, bend: 0, on: 0, parked: false });
const race = (seed: number, level: number, house = 3): KartState => ({ ...freshKarts(), race: { at: 100_000, seed, level, house, over: false, who: [{ id: 1, name: 'a', n: 1, slot: house, laps: 0, ms: null, best: null }] } });
/** How far apart two karts are, corner to side (below 0: in each other), near enough. */
const clear = (a: HousePose, b: HousePose) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const on = Math.abs(dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw));
  const off = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw));
  return Math.max(on - 1.88, off - 1.32);
};

describe('the house’s drivers', () => {
  it('are where the clock says, the same for everyone', () => {
    const s = race(77, 2);
    for (let t = 99_000; t < 170_000; t += 613) for (let i = 0; i < 3; i++) expect(houseAt(s, i, t, pose())).toEqual(houseAt(structuredClone(s), i, t, pose()));
  });

  it('wait on the grid, then drive on the track, never through each other, and park again', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const level = (seed % 3) + 1;
      const s = race(seed, level);
      for (let i = 0; i < 3; i++) {
        const g = slotPose(i);
        const p = houseAt(s, i, 97_000, pose());
        expect(Math.hypot(p.x - g.x, p.z - g.z)).toBeLessThan(0.05);
      }
      const was: HousePose[] = [];
      for (let t = 100_000; t < raceHome(s.race!); t += 50) {
        const at = [0, 1, 2].map((i) => houseAt(s, i, t, pose()));
        at.forEach((p, i) => {
          const q = trackPlace(p.x, p.z);
          const pit = project(PITLANE.line, p.x, p.z);
          const inPit = pit.d < PITLANE.left(pit.s) - 0.5 && pit.d > -PITLANE.right(pit.s) + 0.5;
          expect(Math.abs(q.d) < TRACK.half - 0.6 || inPit, `seed ${seed}, ${i} at ${t}: ${q.d.toFixed(2)}`).toBe(true);
          // (as smooth as a kart is)
          if (was[i]) expect(Math.hypot(p.x - was[i]!.x, p.z - was[i]!.z)).toBeLessThan(1);
          for (let j = 0; j < i; j++) expect(clear(p, at[j]!), `seed ${seed}: ${i} and ${j} at ${t}`).toBeGreaterThan(0.05);
          was[i] = p;
        });
      }
      for (let i = 0; i < 3; i++) expect(houseAt(s, i, raceHome(s.race!) + 400_000, pose())).toBeDefined();
    }
  });

  it('are quicker the harder you asked, and never as quick as a kart can go', () => {
    const lap = (level: number) => Math.min(...[5, 6, 7, 8].flatMap((seed) => [0, 1, 2].map((i) => houseFinish(race(seed, level).race!, i)))) / RACE_LAPS / 1000;
    expect(lap(1)).toBeGreaterThan(lap(2) + 0.7);
    expect(lap(2)).toBeGreaterThan(lap(3) + 0.7);
    expect(lap(3)).toBeGreaterThan(20.8);
    expect(lap(1)).toBeLessThan(30);
  });
});

/** A track with people in karts, and a way to drive them by their positions as the floor hears them. */
function floor() {
  const s = freshKarts();
  const ev: PlayEvent[] = [];
  const scores: [number, number][] = [];
  const pos = new Map<number, { x: number; z: number }>();
  const car = new Map<number, string | null>();
  let now = 1_000_000;
  const ctx = (id: number): KartCtx => ({
    id,
    name: `p${id}`,
    now,
    riding: car.get(id) ?? null,
    pos: pos.get(id) ?? { x: bayOf(1).x + 1.5, z: bayOf(1).z },
    rnd: () => 0.5,
    emit: (e) => ev.push(e),
    score: (who, ms) => scores.push([who, ms]),
    car: (who, c) => car.set(who, c),
    put: (who, x, z) => pos.set(who, { x, z }),
    stand: (who, x, z) => pos.set(who, { x, z }),
  });
  const say = (id: number, m: { k: string; [k: string]: number | string }) => kartAct(s, m, ctx(id));
  const go = (id: number, x: number, z: number, ms = 200) => {
    now += ms;
    pos.set(id, { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 });
    return kartMoved(s, ctx(id));
  };
  /** Round the track from s0 to s1 (m, laps counted on) at `v` m/s. */
  const drive = (id: number, s0: number, s1: number, v = 13, d = quickWay) => {
    for (let x = s0; x <= s1; x += v * 0.2) {
      const p = along(TRACK.line, x, d(x));
      go(id, p.x, p.z);
    }
  };
  return { s, ev, scores, pos, car, ctx, say, go, drive, laps: () => ev.filter((e) => e.k === 'lap'), get now() { return now; }, skip: (ms: number) => (now += ms) };
}

describe('the karts', () => {
  it('are one place for the whole floor, and a car of their own kind', () => {
    expect(isStationId(KART_AT)).toBe(true);
    const p = placeOfPlay(KART_AT)!;
    expect(p.zone).toBe('karts');
    for (const f of steps(60)) {
      const q = along(TRACK.line, f * L);
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(p.reach);
    }
    expect(kartNo(kartCar(7))).toBe(7);
    for (const c of ['kart-0', 'kart-11', 'kart-', 'karts-1', 'roadster', null, undefined]) expect(kartNo(c)).toBe(0);
  });

  it('are given out one each, at the pits only, and come back', () => {
    const f = floor();
    f.pos.set(1, along(TRACK.line, 120));
    expect(f.say(1, { k: 'take', n: 3 })).toMatch(/Walk up/);
    f.pos.delete(1);
    expect(f.say(1, { k: 'take', n: 3 })).toBeNull();
    expect(f.car.get(1)).toBe('kart-3');
    expect(f.say(2, { k: 'take', n: 3 })).toMatch(/has that one/);
    expect(f.say(2, { k: 'take' })).toBeNull();
    expect(f.car.get(2)).toBe('kart-1');
    expect(f.say(1, { k: 'out' })).toBeNull();
    expect(f.car.get(1)).toBeNull();
    expect(f.pos.get(1)).toEqual({ x: outSpot(3).x, z: outSpot(3).z });
    for (let id = 3; id < 12; id++) expect(f.say(id, { k: 'take' })).toBeNull();
    expect(f.say(20, { k: 'take' })).toMatch(/Every kart is out/);
  });

  it('time a lap from line to line', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.drive(1, L - 12, 3 * L + 6);
    const laps = f.laps();
    expect(laps.length).toBe(2);
    for (const l of laps) expect(Math.abs((l.ms as number) - (L / 13) * 1000)).toBeLessThan(140);
    expect(f.scores.map(([id]) => id)).toEqual([1, 1]);
    expect(f.s.p[0]).toMatchObject({ laps: 2, last: laps[1]!.ms, best: Math.min(laps[0]!.ms as number, laps[1]!.ms as number) });
  });

  it('count no lap that was jumped, cut, driven backwards or too quick', () => {
    // jumped from just after the line to just before it
    const jump = floor();
    jump.say(1, { k: 'take', n: 1 });
    jump.drive(1, L - 8, L + 10);
    jump.skip(25_000);
    jump.drive(1, 2 * L - 10, 2 * L + 8);
    expect(jump.laps().length).toBe(0);
    // across the middle, through the barriers, in short steps
    const cut = floor();
    cut.say(1, { k: 'take', n: 1 });
    cut.drive(1, L - 8, L + 70);
    const a = along(TRACK.line, 70);
    const b = along(TRACK.line, 200);
    for (let k = 0; k <= 30; k++) cut.go(1, a.x + ((b.x - a.x) * k) / 30, a.z + ((b.z - a.z) * k) / 30);
    cut.drive(1, L + 200, 2 * L + 8);
    expect(cut.laps().length).toBe(0);
    // the wrong way round
    const back = floor();
    back.say(1, { k: 'take', n: 1 });
    for (let s = L + 8; s > -L; s -= 2.5) {
      const p = along(TRACK.line, s, 0);
      back.go(1, p.x, p.z);
    }
    expect(back.laps().length).toBe(0);
    // over the line and back and over it again
    const rock = floor();
    rock.say(1, { k: 'take', n: 1 });
    for (let k = 0; k < 200; k++) {
      const p = along(TRACK.line, L + Math.sin(k / 3) * 6, 0);
      rock.go(1, p.x, p.z);
    }
    expect(rock.laps().length).toBe(0);
    // quicker than a kart is
    const fast = floor();
    fast.say(1, { k: 'take', n: 1 });
    fast.drive(1, L - 8, 3 * L, 19);
    expect(fast.laps().length).toBe(0);
    expect(fast.scores.length).toBe(0);
  });

  it('count the next lap after one that was thrown away, and after a hole in what was heard', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.drive(1, L - 8, L + 60);
    f.drive(1, L + 110, 3 * L + 5);
    expect(f.laps().length).toBe(1);
  });

  it('survive the floor sleeping: the state is plain JSON', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.say(1, { k: 'race', h: 3, l: 2 });
    f.drive(1, L - 8, L + 90);
    expect(JSON.parse(JSON.stringify(f.s))).toEqual(f.s);
  });
});

describe('a kart race', () => {
  it('has a countdown, takes others until just before the lights, and is over when everyone is home', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.say(2, { k: 'take', n: 2 });
    f.say(3, { k: 'take', n: 3 });
    expect(f.say(1, { k: 'race', h: 2, l: 3 })).toBeNull();
    const at = f.s.race!.at;
    expect(at - f.now).toBeGreaterThan(8000);
    expect(f.s.race).toMatchObject({ house: 2, level: 3 });
    expect(f.pos.get(1)).toEqual({ x: slotPose(2).x, z: slotPose(2).z });
    expect(f.say(2, { k: 'race' })).toBeNull();
    expect(f.say(2, { k: 'race' })).toBeNull();
    expect(f.s.race!.who.map((w) => w.slot)).toEqual([2, 3]);
    f.skip(at - f.now - 1000);
    expect(f.say(3, { k: 'race' })).toMatch(/race on/);
    f.skip(1000);
    f.drive(1, slotPose(2).s, (RACE_LAPS + 1) * L + 5, 13.5);
    expect(f.s.race!.who[0]!.ms).toBeGreaterThan(60_000);
    expect(racing(f.s, f.now)).toBe(true);
    expect(f.ev.filter((e) => e.k === 'home').map((e) => e.id)).toEqual([1]);
    // the other gives up
    expect(f.say(2, { k: 'quit' })).toBeNull();
    expect(f.s.race!.over).toBe(true);
    const card = placings(f.s.race!, raceHome(f.s.race!) + 60_000, HOUSE_DRIVERS.map((d) => d.name));
    expect(card.length).toBe(4);
    expect(card.at(-1)).toMatchObject({ id: 2, out: true, ms: null });
    const ms = card.filter((c) => c.ms !== null).map((c) => c.ms!);
    expect([...ms].sort((a, b) => a - b)).toEqual(ms);
  });

  it('counts nothing driven before the lights', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.say(1, { k: 'race', h: 0 });
    f.drive(1, slotPose(0).s, L + 20, 10);
    expect(f.s.p[0]!.at).toBe(0);
    f.drive(1, L + 20, 2 * L + 4, 13);
    expect(f.s.race!.who[0]!.laps).toBe(0);
  });

  it('goes on without someone who leaves the floor', () => {
    const f = floor();
    f.say(1, { k: 'take', n: 1 });
    f.say(1, { k: 'race', h: 1 });
    expect(kartLeave(f.s, f.ctx(1))).toBe(true);
    expect(f.s.race!.over).toBe(true);
    expect(f.s.p.length).toBe(0);
    expect(f.car.get(1)).toBeNull();
    expect(kartLeave(f.s, f.ctx(1))).toBe(false);
  });

  it('has no more on the grid than there is room for', () => {
    const f = floor();
    for (let id = 1; id <= 8; id++) f.say(id, { k: 'take' });
    f.say(1, { k: 'race', h: 3 });
    const said = [2, 3, 4, 5, 6, 7].map((id) => f.say(id, { k: 'race' }));
    expect(said.filter((x) => x === null).length).toBe(MAX_GRID - 3 - 1);
    expect(said.at(-1)).toMatch(/grid is full/);
  });
});
