// 2.1: the casino's guests (client/src/world/life/guest-spots.ts) against the building: every seat
// and machine they're given is there, everyone standing is on open floor and out of the way of the
// waiters and the celebrities, the ones going somewhere can walk there, and nobody is in anybody's
// place. And the pianist's tune (client/src/audio/piano.ts), which is worked out from the bar's number.

import { describe, expect, it } from 'vitest';
import { planFloor, roomAt } from '../src/world/layout.ts';
import { lifePoints } from '../src/world/life-points.ts';
import { walkGrid } from '../src/world/reach.ts';
import { NAV_CELL, NAV_RADIUS, NavGrid } from '../src/world/life/nav.ts';
import { waiterRounds } from '../src/world/life/routes.ts';
import { buildRound } from '../src/world/life/rounds.ts';
import { statueSpots } from '../src/world/fx/scope.ts';
import { guestPosts, guestSpots, guestStrolls } from '../src/world/life/guest-spots.ts';
import { GAMES } from '../src/games/index.ts';
import { ROUTES } from '../../shared/src/celebs.ts';
import { barItem } from '../../shared/src/items.ts';
import { STAFF } from '../../shared/src/law/patrol.ts';
import { BAR_S, barOf } from '../src/audio/piano.ts';

const plan = planFloor((g) => GAMES[g].footprint, undefined, { seats: (g, v) => GAMES[g].seats(v) });
const points = lifePoints(plan);
const grid = NavGrid.fromWalk(walkGrid(plan, { radius: NAV_RADIUS, cell: NAV_CELL }));
const spots = guestSpots(plan, points);
const strolls = guestStrolls(plan);
const standing = spots.flatMap((s) => ('x' in s.at ? [{ ...s, ...s.at }] : []));

describe('the guests', () => {
  it('are all out: no seat or machine they name is missing', () => {
    // (the rows in guest-spots.ts, counted: one that names a thing the building hasn't got is dropped)
    expect(spots.length).toBe(49);
    expect(spots.filter((s) => s.core).length).toBeGreaterThanOrEqual(12);
    expect(spots.filter((s) => s.core).length).toBeLessThanOrEqual(18);
    expect(new Set(spots.map((s) => s.id)).size).toBe(spots.length);
  });

  it('have a place each', () => {
    const at = spots.map((s) => ('seat' in s.at ? s.at.seat.id : 'station' in s.at ? s.at.station : `${s.at.x},${s.at.z}`));
    expect(new Set(at).size).toBe(at.length);
    for (const s of standing) for (const o of standing) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z), `${s.id} and ${o.id}`).toBeGreaterThan(0.75);
  });

  it('leave room to play and to sit: never more than half of the machines of a kind, or of a room’s seats', () => {
    const kinds = new Map<string, number>();
    for (const s of spots) if ('station' in s.at) kinds.set(s.at.station.replace(/-\d+$/, ''), (kinds.get(s.at.station.replace(/-\d+$/, '')) ?? 0) + 1);
    for (const [kind, n] of kinds) expect(n, kind).toBeLessThanOrEqual(plan.stations.filter((p) => p.id.startsWith(`${kind}-`)).length / 2);
    for (const r of plan.rooms) {
      const taken = spots.filter((s) => 'seat' in s.at && s.room === r.id).length;
      expect(taken, r.id).toBeLessThanOrEqual(points.seats.filter((s) => s.room === r.id).length / 2);
    }
  });

  it('stand in their own room, on open floor', () => {
    for (const s of standing) {
      expect(roomAt(plan, s.x, s.z)?.id, s.id).toBe(s.room);
      expect(grid.isClear(s.x, s.z), `${s.id} (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) on open floor`).toBe(true);
    }
  });

  it('stand clear of the doors', () => {
    for (const d of plan.doors) for (const s of standing) {
      const [x, z] = d.axis === 'x' ? [Math.max(d.a0, Math.min(d.a1, s.x)), d.c] : [d.c, Math.max(d.a0, Math.min(d.a1, s.z))];
      expect(Math.hypot(s.x - x, s.z - z), `${s.id} by the door ${d.a}-${d.b}`).toBeGreaterThan(1);
    }
  });

  it("are out of the waiters', the guards' and the celebrities' way", () => {
    const way: [number, number, string][] = [];
    for (const r of waiterRounds(points, plan, grid, 4)) for (let t = 0; t < r.round.period; t += 0.25) way.push([r.round.at(t).x, r.round.at(t).z, 'a waiter']);
    for (const [id, r] of Object.entries(ROUTES)) for (let i = 1; i < r.pts.length; i++) {
      const [[ax, az], [bx, bz]] = [r.pts[i - 1]!, r.pts[i]!];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
      for (let k = 0; k <= n; k++) way.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, `the celebrities (${id})`]);
    }
    for (const s of STAFF) s.route.forEach((a, i) => {
      const b = s.route[(i + 1) % s.route.length]!;
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let k = 0; k <= n; k++) way.push([a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, s.name]);
    });
    const near: string[] = [];
    for (const s of standing) {
      let best: [number, string] = [Infinity, ''];
      for (const [x, z, who] of way) {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < best[0]) best = [d, who];
      }
      if (best[0] < 0.55) near.push(`${s.id} at (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) is ${best[0].toFixed(2)} m from ${best[1]}`);
    }
    expect(near).toEqual([]);
  });

  it('leave the lobby\'s statues their places (a player can buy one: fx/statues.ts)', () => {
    const statues = statueSpots(plan);
    expect(statues.length).toBeGreaterThan(0);
    for (const st of statues) for (const s of standing) expect(Math.hypot(st.x - s.x, st.z - s.z), s.id).toBeGreaterThan(1.1);
  });

  it('are walked round: with them on the floor every waiter still has a round, and none is through a guest', () => {
    const posts = guestPosts(plan, points);
    expect(posts.length).toBe(standing.length);
    const round = NavGrid.fromWalk(walkGrid(plan, { radius: NAV_RADIUS, cell: NAV_CELL, extra: posts.map((p) => ({ kind: 'round' as const, x: p.x, z: p.z, r: 0.28 })) }));
    const rounds = waiterRounds(points, plan, round, 4);
    expect(rounds).toHaveLength(4);
    for (const r of rounds) for (let t = 0; t < r.round.period; t += 0.25) {
      const w = r.round.at(t);
      for (const p of posts) expect(Math.hypot(p.x - w.x, p.z - w.z)).toBeGreaterThan(0.5);
    }
  });

  it('who are going somewhere can get there and back', () => {
    for (const s of strolls) {
      for (const [x, z] of s.stops) expect(grid.isClear(x, z), `${s.id} stops at (${x.toFixed(2)}, ${z.toFixed(2)})`).toBe(true);
      const r = buildRound(grid, s.stops.map(([x, z, face, dur]) => ({ x, z, face, dur, kind: 'serve' as const })), 1);
      expect(r, s.id).not.toBeNull();
      expect(r!.period, s.id).toBeGreaterThan(60);
    }
  });

  it('hold something the bar serves, and no two are dressed alike', () => {
    for (const s of spots) if (s.drink) expect(barItem(s.drink), s.drink).toBeTruthy();
    const looks = [...spots, ...strolls].map((s) => JSON.stringify([s.look.outfit, s.look.top, s.look.skin, s.look.hair]));
    expect(new Set(looks).size).toBe(looks.length);
  });

  it('are the same people every time', () => {
    expect(guestSpots(plan, points)).toEqual(spots);
  });
});

describe("the pianist's tune", () => {
  it('is the same bar for everyone, on the keys, inside its bar', () => {
    let melody = 0;
    for (let n = 0; n < 400; n++) {
      const notes = barOf(n);
      expect(barOf(n)).toEqual(notes);
      expect(notes.length).toBeGreaterThan(3);
      expect(notes.length).toBeLessThan(16);
      for (const k of notes) {
        expect(k.key).toBeGreaterThanOrEqual(28);
        expect(k.key).toBeLessThanOrEqual(86);
        expect(k.at).toBeGreaterThanOrEqual(0);
        expect(k.at).toBeLessThan(4);
        expect(k.vel).toBeLessThanOrEqual(1);
        expect(k.len).toBeGreaterThan(0);
      }
      melody += notes.filter((k) => k.key >= 60 && k.vel > 0.4).length;
    }
    expect(melody / 400).toBeGreaterThan(1.5);
    expect(BAR_S).toBeGreaterThan(2);
  });
});
