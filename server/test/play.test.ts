import { describe, it, expect } from 'vitest';
import { connect, login, type Client } from './helpers.ts';
import { LIFTS } from '../../shared/src/lifts.ts';
import { LANES, laneZ } from '../../shared/src/play/places.ts';
import { BOARD } from '../../shared/src/play/deck.ts';

// The things to play on the new floors, through the real floor object: who may play where, what the
// others on that floor hear of it, and the records.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cm = (m: number) => Math.round(m * 100);

async function arrive(name: string, x: number, z: number): Promise<{ id: number; c: Client }> {
  const { token } = await login(name);
  const { client } = await connect('floor', token);
  const hello = await client!.next<any>((m) => m.t === 'hello');
  client!.send({ t: 'st', x, z, r: 0 });
  return { id: hello.you.id, c: client! };
}
const at = (lane: number) => [cm(LANES.foul + 3.5), cm(laneZ(lane - 1))] as const;
const bye = async (...cs: { c: Client }[]) => {
  for (const { c } of cs) if (!c.closed) c.ws.close(1000, 'bye');
  await wait(40);
};

describe('the things to play', () => {
  it('a ball thrown is heard by everyone on that floor, and nobody elsewhere', async () => {
    const a = await arrive('play_bowl_a', ...at(1));
    const b = await arrive('play_bowl_b', ...at(5));
    const far = await arrive('play_bowl_c', 0, 1300);
    await wait(40);
    a.c.send({ t: 'play', at: 'lane:1', m: { k: 'join', h: 1 } });
    const joined = await b.c.next<any>((m) => m.t === 'play' && m.at === 'lane:1');
    expect(joined.s.p[0]).toMatchObject({ id: a.id, name: 'play_bowl_a', card: [] });
    expect(joined.s.p.length).toBe(2);
    a.c.send({ t: 'play', at: 'lane:1', m: { k: 'throw', x: 0, a: 0, v: 820, s: 0 } });
    const thrown = await b.c.next<any>((m) => m.t === 'play' && m.ev.length > 0);
    expect(thrown.ev[0]).toMatchObject({ k: 'roll', by: a.id, b: { x: 0, a: 0, v: 820, s: 0 } });
    expect(thrown.s.until).toBeGreaterThan(Date.now());
    await wait(60);
    expect(far.c.msgs.some((m: any) => m.t === 'play')).toBe(false);
    // whoever comes later is told how it stands
    b.c.send({ t: 'plays' });
    const plays = await b.c.next<any>((m) => m.t === 'plays');
    expect(plays.list.find((p: any) => p.at === 'lane:1').s.p[0].id).toBe(a.id);
    await bye(a, b, far);
  });

  it('is only played where it stands', async () => {
    const a = await arrive('play_far_a', 0, 1300);
    await wait(40);
    a.c.send({ t: 'play', at: 'lane:2', m: { k: 'join' } });
    expect((await a.c.next<any>((m) => m.t === 'play.no')).msg).toBe('Walk up to it first.');
    a.c.send({ t: 'play', at: 'moon:2', m: { k: 'join' } });
    await wait(60);
    expect(a.c.closed).toBeNull();
    await bye(a);
  });

  it('the lane is free again once its bowler takes the elevator', async () => {
    const a = await arrive('play_go_a', ...at(3));
    const b = await arrive('play_go_b', ...at(6));
    await wait(40);
    a.c.send({ t: 'play', at: 'lane:3', m: { k: 'join' } });
    await b.c.next<any>((m) => m.t === 'play' && m.at === 'lane:3' && m.s.p.length === 1);
    // (walked over to the doors)
    for (let x = LANES.foul + 3.5; x < LIFTS.lanes.x / 100 - 1; x += 3) {
      a.c.send({ t: 'st', x: cm(x), z: LIFTS.lanes.z, r: 64 });
      await wait(130);
    }
    a.c.send({ t: 'st', x: LIFTS.lanes.x - 80, z: LIFTS.lanes.z, r: 64 });
    await wait(60);
    a.c.send({ t: 'lift', to: 'casino' });
    await a.c.next<any>((m) => m.t === 'tp');
    const gone = await b.c.next<any>((m) => m.t === 'play' && m.at === 'lane:3' && m.s.p.length === 0);
    expect(gone.id).toBe(a.id);
    await bye(a, b);
  });

  it('a dive, a ride down the slide and a knock of the ball are seen by the others at the pool', async () => {
    const a = await arrive('play_pool_a', cm(BOARD.x), cm(BOARD.stand.z1));
    const b = await arrive('play_pool_b', cm(BOARD.x + 3), cm(BOARD.stand.z0));
    await wait(40);
    a.c.send({ t: 'play', at: 'board:1', m: { k: 'up' } });
    await b.c.next<any>((m) => m.t === 'play' && m.at === 'board:1' && m.s.p?.id === a.id);
    b.c.send({ t: 'play', at: 'board:1', m: { k: 'up' } });
    expect((await b.c.next<any>((m) => m.t === 'play.no')).msg).toContain('play_pool_a');
    a.c.send({ t: 'play', at: 'board:1', m: { k: 'dive', p: 800, d: 0, a: 300, b: 700 } });
    const dive = await b.c.next<any>((m) => m.t === 'play' && m.ev.some((e: any) => e.k === 'dive'));
    expect(dive.ev.find((e: any) => e.k === 'dive')).toMatchObject({ way: 'front', tucks: [300, 700], name: 'play_pool_a' });
    expect(dive.s).toMatchObject({ p: null, last: { name: 'play_pool_a' } });
    a.c.send({ t: 'records', board: 'dive' });
    expect((await a.c.next<any>((m) => m.t === 'records' && m.board === 'dive' && m.you !== null)).you).toBe(dive.s.last.points);
    b.c.send({ t: 'play', at: 'slide:1', m: { k: 'go' } });
    const go = await a.c.next<any>((m) => m.t === 'play' && m.at === 'slide:1');
    expect(go).toMatchObject({ id: b.id, ev: [{ k: 'go' }] });
    a.c.send({ t: 'play', at: 'ball:1', m: { k: 'hit', x: -20600, z: 6600, y: 40, vx: 100, vz: 200, vy: 300 } });
    expect((await b.c.next<any>((m) => m.t === 'play' && m.at === 'ball:1')).s).toMatchObject({ x: -20600, vz: 200 });
    await bye(a, b);
  });

  it('shows a board’s best and today’s', async () => {
    const a = await arrive('play_rec_a', ...at(7));
    await wait(30);
    a.c.send({ t: 'records', board: 'bowl' });
    const r = await a.c.next<any>((m) => m.t === 'records');
    expect(r).toMatchObject({ board: 'bowl', you: null });
    expect(Array.isArray(r.best) && Array.isArray(r.today)).toBe(true);
    await bye(a);
  });
});
