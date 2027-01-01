import { env, exports } from 'cloudflare:workers';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { describe, it, expect } from 'vitest';
import { ORIGIN, TEST_PASSWORD, connect, type Client } from './helpers.ts';
import type { CasinoFloor } from '../src/floor/index.ts';
import { LIFTS } from '../../shared/src/lifts.ts';
import { KART_AT, freshKarts } from '../../shared/src/play/karts.ts';
import { quickWay } from '../../shared/src/play/karts-house.ts';
import { TRACK, along, bayOf, outSpot, slotPose } from '../../shared/src/play/karts-track.ts';

// The Speedway through the real floor object: a kart is the floor's to give, its speed is for its
// own floor only, and a lap is what the floor heard (shared/test/play-karts.test.ts has the rules).

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cm = (m: number) => Math.round(m * 100);
const byte = (yaw: number) => Math.round((yaw / (Math.PI * 2)) * 256) & 255;
const L = TRACK.length;

let ipSeq = 0;
/** Log in from an address of its own, so this file's many accounts stay under the sign-up limit. */
async function login(name: string): Promise<{ token: string }> {
  const res = await exports.default.fetch(
    new Request('http://casino.test/casino/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': `10.43.0.${++ipSeq}` },
      body: JSON.stringify({ name, password: TEST_PASSWORD }),
    }),
  );
  if (res.status !== 200) throw new Error(`login ${res.status} ${await res.text()}`);
  return (await res.json()) as any;
}

interface Who {
  id: number;
  c: Client;
}
async function arrive(name: string, x: number, z: number): Promise<Who> {
  const { token } = await login(name);
  const { client } = await connect('floor', token);
  const hello = await client!.next<any>((m) => m.t === 'hello');
  client!.send({ t: 'st', x, z, r: 0 });
  return { id: hello.you.id, c: client! };
}
const pits = (n: number) => [cm(bayOf(n).x + 2), cm(bayOf(n).z)] as const;
const bye = async (...cs: Who[]) => {
  for (const { c } of cs) if (!c.closed) c.ws.close(1000, 'bye');
  await wait(40);
};
const play = (w: Who, m: Record<string, unknown>) => w.c.send({ t: 'play', at: KART_AT, m });
/** The car someone is in, as another player was last told. */
const carSeen = (by: Who, id: number): string | null | undefined => {
  for (let i = by.c.msgs.length - 1; i >= 0; i--) {
    const m = by.c.msgs[i] as any;
    if (m.t === 'player' && m.id === id && m.car !== undefined) return m.car;
  }
  return undefined;
};
/** Where the floor last said someone is (cm). */
const seen = (by: Who, id: number): { x: number; z: number } | undefined => {
  for (let i = by.c.msgs.length - 1; i >= 0; i--) {
    const m = by.c.msgs[i] as any;
    const e = m.t === 's' ? m.p.find((q: number[]) => q[0] === id) : null;
    if (e) return { x: e[1], z: e[2] };
  }
  return undefined;
};

describe('The Speedway', () => {
  it('gives a kart at the pits, everyone sees it, and it is back when you get out', async () => {
    const a = await arrive('kart_take_a', ...pits(4));
    const b = await arrive('kart_take_b', ...pits(7));
    await wait(40);
    play(a, { k: 'take', n: 4 });
    const took = await b.c.next<any>((m) => m.t === 'play' && m.at === KART_AT);
    expect(took.ev[0]).toMatchObject({ k: 'take', id: a.id, n: 4 });
    expect(took.s.p[0]).toMatchObject({ id: a.id, n: 4 });
    await wait(60);
    expect(carSeen(b, a.id)).toBe('kart-4');
    play(b, { k: 'take', n: 4 });
    expect((await b.c.next<any>((m) => m.t === 'play.no')).msg).toMatch(/has that one/);
    // the street's way out of a car isn't the way out of a kart
    a.c.send({ t: 'drive', car: null });
    await wait(60);
    expect(carSeen(b, a.id)).toBe('kart-4');
    play(a, { k: 'out' });
    const tp = await a.c.next<any>((m) => m.t === 'tp');
    expect(Math.hypot(tp.x - cm(outSpot(4).x), tp.z - cm(outSpot(4).z))).toBeLessThan(3);
    await wait(60);
    expect(carSeen(b, a.id)).toBeNull();
    await bye(a, b);
  });

  it('gives none anywhere else, and no kart’s speed without a kart', async () => {
    const far = await arrive('kart_far_a', 0, 1300);
    const b = await arrive('kart_far_b', ...pits(7));
    await wait(40);
    play(far, { k: 'take', n: 2 });
    expect((await far.c.next<any>((m) => m.t === 'play.no')).msg).toBe('Walk up to it first.');
    // on foot along the track at a kart's speed: held back
    const walk = await arrive('kart_far_c', cm(along(TRACK.line, 5).x), cm(along(TRACK.line, 5).z));
    await wait(40);
    for (let i = 1; i <= 20; i++) {
      await wait(150);
      const p = along(TRACK.line, 5 + i * 2.5);
      walk.c.send({ t: 'mv', x: cm(p.x), z: cm(p.z), r: 0 });
    }
    await wait(120);
    const at = seen(b, walk.id)!;
    const there = along(TRACK.line, 55);
    expect(Math.hypot(at.x - cm(there.x), at.z - cm(there.z))).toBeGreaterThan(300);
    play(walk, { k: 'race', h: 1 });
    expect((await walk.c.next<any>((m) => m.t === 'play.no')).msg).toBe('Take a kart first.');
    await bye(far, b, walk);
  });

  it('times a lap that was driven and not one that was cut, and keeps the best', { timeout: 60_000 }, async () => {
    const a = await arrive('kart_lap_a', ...pits(1));
    const b = await arrive('kart_lap_b', ...pits(2));
    await wait(40);
    play(a, { k: 'take', n: 1 });
    play(b, { k: 'take', n: 2 });
    await wait(60);
    // (a race of two: it puts both on the grid, just behind the line)
    play(a, { k: 'race', h: 0 });
    const grid = await a.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'grid' && e.id === a.id));
    play(b, { k: 'race' });
    await wait(60);
    const go = grid.s.race.at as number;
    // a stale position from before is not where the kart is
    a.c.send({ t: 'mv', x: pits(1)[0], z: pits(1)[1], r: 0 });
    await wait(Math.max(0, go - Date.now()) + 30);
    const t0 = Date.now();
    const V = 14.6;
    const from = [slotPose(0).s - L, slotPose(1).s - L];
    for (;;) {
      const on = ((Date.now() - t0) / 1000) * V;
      const sa = from[0]! + on;
      if (sa > L + 6) break;
      const p = along(TRACK.line, sa, quickWay(sa));
      a.c.send({ t: 'mv', x: cm(p.x), z: cm(p.z), r: byte(p.yaw) });
      // b goes the same way, but from 60 m it crosses the infield to 190 m
      let sb = from[1]! + on;
      let q: { x: number; z: number; yaw: number } = along(TRACK.line, sb, 0);
      if (sb > 60) {
        const A = along(TRACK.line, 60);
        const B = along(TRACK.line, 190);
        const k = (sb - 60) / Math.hypot(B.x - A.x, B.z - A.z);
        if (k < 1) q = { x: A.x + (B.x - A.x) * k, z: A.z + (B.z - A.z) * k, yaw: 0 };
        else {
          sb = 190 + (k - 1) * Math.hypot(B.x - A.x, B.z - A.z);
          q = along(TRACK.line, sb, 0);
        }
      }
      b.c.send({ t: 'mv', x: cm(q.x), z: cm(q.z), r: byte(q.yaw) });
      await wait(150);
    }
    await wait(120);
    const laps = b.c.msgs.filter((m: any) => m.t === 'play').flatMap((m: any) => m.ev).filter((e: any) => e.k === 'lap');
    expect(laps.map((e: any) => e.id)).toEqual([a.id]);
    expect(Math.abs(laps[0].ms - (L / V) * 1000)).toBeLessThan(500);
    a.c.send({ t: 'plays' });
    const plays = await a.c.next<any>((m) => m.t === 'plays');
    const s = plays.list.find((p: any) => p.at === KART_AT).s;
    expect(s.p.find((p: any) => p.id === a.id)).toMatchObject({ laps: 1, best: laps[0].ms });
    expect(s.p.find((p: any) => p.id === b.id)).toMatchObject({ laps: 0, best: null });
    a.c.send({ t: 'records', board: 'kart' });
    const top = await a.c.next<any>((m) => m.t === 'records' && m.board === 'kart');
    expect(top.best.some((r: any) => r.name === 'kart_lap_a' && r.v === laps[0].ms)).toBe(true);
    expect(top.best.some((r: any) => r.name === 'kart_lap_b')).toBe(false);
    await bye(a, b);
  });

  it('takes the kart back from someone who leaves the floor', { timeout: 20_000 }, async () => {
    const a = await arrive('kart_go_a', ...pits(5));
    const b = await arrive('kart_go_b', ...pits(8));
    await wait(40);
    play(a, { k: 'take', n: 5 });
    await b.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'take' && e.id === a.id));
    await wait(1600);
    // (straight to the elevator's doors, as no client does)
    const to = { x: LIFTS.karts.x - 80, z: LIFTS.karts.z };
    const b5 = bayOf(5);
    for (let i = 1; i <= 8; i++) {
      a.c.send({ t: 'st', x: Math.round(cm(b5.x) + ((to.x - cm(b5.x)) * i) / 8), z: Math.round(cm(b5.z) + ((to.z - cm(b5.z)) * i) / 8), r: 64 });
      await wait(130);
    }
    a.c.send({ t: 'lift', to: 'casino' });
    await a.c.next<any>((m) => m.t === 'tp');
    const gone = await b.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'out' && e.id === a.id));
    expect(gone.s.p.some((p: any) => p.id === a.id)).toBe(false);
    await wait(60);
    expect(carSeen(b, a.id)).toBeNull();
    await bye(a, b);
  });

  it('frees the kart of someone whose connection is gone, after a while', { timeout: 70_000 }, async () => {
    const a = await arrive('kart_gone_a', ...pits(9));
    const b = await arrive('kart_gone_b', ...pits(7));
    await wait(40);
    play(a, { k: 'take', n: 9 });
    await b.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'take' && e.id === a.id));
    await bye(a);
    // (kept for a moment: the line may come back)
    b.c.send({ t: 'plays' });
    const list = await b.c.next<any>((m) => m.t === 'plays');
    expect(list.list.find((s: any) => s.at === KART_AT).s.p.some((p: any) => p.id === a.id)).toBe(true);
    const out = await b.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'out' && e.id === a.id), 50_000);
    expect(out.s.p.some((p: any) => p.id === a.id)).toBe(false);
    await bye(b);
  });

  it('and if the floor slept through that, as soon as somebody comes by', { timeout: 20_000 }, async () => {
    const ns = env.FLOOR as unknown as DurableObjectNamespace<CasinoFloor>;
    const floor = ns.get(ns.idFromName('main'));
    const gone = { id: 987_654, name: 'gone', n: 10, at: 0, next: -1, s: 0, d: 99, t: Date.now(), last: null, best: null, laps: 0 };
    const late = { ...gone, id: 987_655, n: 3 };
    await runInDurableObject(floor, (_, state) => {
      state.storage.sql.exec(`INSERT OR REPLACE INTO plays (at, s, t) VALUES (?1, ?2, ?3)`, KART_AT, JSON.stringify({ ...freshKarts(), p: [gone, late] }), Date.now() - 60_000);
      for (const p of [gone, late]) state.storage.sql.exec(`INSERT INTO play_in (account_id, at) VALUES (?1, ?2)`, p.id, KART_AT);
    });
    await evictDurableObject(floor);
    const b = await arrive('kart_nap_b', ...pits(8));
    b.c.send({ t: 'plays' });
    const list = await b.c.next<any>((m) => m.t === 'plays');
    expect(list.list.find((s: any) => s.at === KART_AT)?.s.p ?? []).toEqual([]);
    await bye(b);
  });
});
