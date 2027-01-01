import { describe, it, expect } from 'vitest';
import { connect, login, type Client } from './helpers.ts';
import { LIFTS } from '../../shared/src/lifts.ts';
import { HOLES, MAX_STROKES, SWING_MS, holeToWorld, rollPutt } from '../../shared/src/play/golf.ts';

// Mini golf through the real floor object: everyone's own round, heard by everyone on the floor.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cm = (m: number) => Math.round(m * 100);

async function arrive(name: string, x: number, z: number): Promise<{ id: number; c: Client }> {
  const { token } = await login(name);
  const { client } = await connect('floor', token);
  const hello = await client!.next<any>((m) => m.t === 'hello');
  client!.send({ t: 'st', x, z, r: 0 });
  return { id: hello.you.id, c: client! };
}
/** Beside a hole's tee. */
const tee = (h: number) => {
  const w = holeToWorld(h, -0.5, 0);
  return [cm(w.x), cm(w.z)] as const;
};
const bye = async (...cs: { c: Client }[]) => {
  for (const { c } of cs) if (!c.closed) c.ws.close(1000, 'bye');
  await wait(40);
};

describe('mini golf', () => {
  it('two play the same hole at once, and each hears the other’s putt', async () => {
    const a = await arrive('golf_two_a', ...tee(0));
    const b = await arrive('golf_two_b', ...tee(0));
    const far = await arrive('golf_two_c', 0, 1300);
    await wait(40);
    a.c.send({ t: 'play', at: `golf:${a.id}`, m: { k: 'tee', h: 0, c: 1 } });
    b.c.send({ t: 'play', at: `golf:${b.id}`, m: { k: 'tee', h: 0, c: 4 } });
    const began = await b.c.next<any>((m) => m.t === 'play' && m.at === `golf:${a.id}`);
    expect(began.s).toMatchObject({ id: a.id, name: 'golf_two_a', h: 0, c: 1, n: 0 });
    a.c.send({ t: 'play', at: `golf:${a.id}`, m: { k: 'putt', x: 0, y: 1000, v: 300, t: Date.now() + SWING_MS } });
    b.c.send({ t: 'play', at: `golf:${b.id}`, m: { k: 'putt', x: 60, y: 998, v: 280, t: Date.now() + SWING_MS } });
    const heard = await b.c.next<any>((m) => m.t === 'play' && m.at === `golf:${a.id}` && m.ev.length > 0);
    const back = await a.c.next<any>((m) => m.t === 'play' && m.at === `golf:${b.id}` && m.ev.length > 0);
    const e = heard.ev[0];
    expect(e).toMatchObject({ k: 'putt', h: 0, x: 0, y: 0, n: 1, p: { dx: 0, dy: 1000, v: 300 } });
    expect(back.ev[0].p).toMatchObject({ dx: 60, dy: 998, v: 280 });
    // whoever hears it rolls the same ball to the same place
    const o = rollPutt(e.h, e.x, e.y, e.p);
    expect([o.end, o.secs]).toEqual([e.end, e.secs]);
    if (o.end === 'rest') expect([o.x, o.y]).toEqual([heard.s.x, heard.s.y]);
    await wait(60);
    expect(far.c.msgs.some((m: any) => m.t === 'play')).toBe(false);
    b.c.send({ t: 'plays' });
    const plays = await b.c.next<any>((m) => m.t === 'plays');
    expect(plays.list.filter((p: any) => p.at.startsWith('golf:')).map((p: any) => p.s.id).sort()).toEqual([a.id, b.id].sort());
    await bye(a, b, far);
  });

  it('nobody plays another’s ball, nor from another floor', async () => {
    const a = await arrive('golf_own_a', ...tee(2));
    const b = await arrive('golf_own_b', ...tee(2));
    const far = await arrive('golf_own_c', 0, 1300);
    await wait(40);
    b.c.send({ t: 'play', at: `golf:${a.id}`, m: { k: 'tee', h: 2, c: 0 } });
    expect((await b.c.next<any>((m) => m.t === 'play.no')).msg).toMatch(/someone else/);
    far.c.send({ t: 'play', at: `golf:${far.id}`, m: { k: 'tee', h: 2, c: 0 } });
    expect((await far.c.next<any>((m) => m.t === 'play.no')).msg).toBe('Walk up to it first.');
    b.c.send({ t: 'plays' });
    expect((await b.c.next<any>((m) => m.t === 'plays')).list.some((p: any) => p.at === `golf:${a.id}`)).toBe(false);
    await bye(a, b, far);
  });

  it('a round is over once its player takes the elevator', async () => {
    const a = await arrive('golf_go_a', LIFTS.golf.x - 400, LIFTS.golf.z);
    const b = await arrive('golf_go_b', ...tee(0));
    await wait(40);
    a.c.send({ t: 'play', at: `golf:${a.id}`, m: { k: 'tee', h: 0, c: 0 } });
    await b.c.next<any>((m) => m.t === 'play' && m.at === `golf:${a.id}` && m.s.id === a.id);
    a.c.send({ t: 'st', x: LIFTS.golf.x - 240, z: LIFTS.golf.z, r: 64 });
    await wait(130);
    a.c.send({ t: 'st', x: LIFTS.golf.x - 80, z: LIFTS.golf.z, r: 64 });
    await wait(60);
    a.c.send({ t: 'lift', to: 'casino' });
    await a.c.next<any>((m) => m.t === 'tp');
    const gone = await b.c.next<any>((m) => m.t === 'play' && m.at === `golf:${a.id}` && m.s.id === 0);
    expect(gone.id).toBe(a.id);
    await bye(a, b);
  });

  it('nine holes reach the board', async () => {
    const a = await arrive('golf_nine_a', ...tee(0));
    await wait(40);
    const at = `golf:${a.id}`;
    a.c.send({ t: 'play', at, m: { k: 'tee', h: 0, c: 0 } });
    let s = (await a.c.next<any>((m) => m.t === 'play' && m.at === at)).s;
    // (the softest putt there is into the curb beside the tee: the ball is at rest again at once)
    for (let n = 0; n < 9 * MAX_STROKES && !s.over; n++) {
      // (the floor hears four messages a second from anyone)
      await wait(Math.max(270, s.until - Date.now()));
      a.c.send({ t: 'play', at, m: { k: 'putt', x: 1000, y: 0, v: 15, t: Date.now() } });
      s = (await a.c.next<any>((m) => m.t === 'play' && m.at === at && m.ev.length > 0)).s;
    }
    expect(s).toMatchObject({ over: true, done: HOLES.length });
    a.c.send({ t: 'records', board: 'golf' });
    const r = await a.c.next<any>((m) => m.t === 'records');
    expect(r).toMatchObject({ board: 'golf', you: 9 * MAX_STROKES });
    await bye(a);
  }, 120_000);
});
