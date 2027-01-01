// Lucky Links on the local worker: two players play the first hole side by side and see each other's
// balls, then one plays by touch on a phone. With `full`, one goes all the way round to the board.
//   node scripts/e2e/golf22.mjs [port] [full] [pictures folder]

import { mkdirSync } from 'node:fs';
import { launch, enterAs, where, travelTo, rideTo } from './play-lib.mjs';
import { HOLES, MAX_STROKES, SWING_MS, holeToWorld, rollPutt } from '../../shared/src/play/golf.ts';

const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 5173);
const full = args.includes('full');
const only = args.find((a) => /^(two|phone|wide)$/.test(a));
const out = args.find((a) => !/^(\d+|full|two|phone|wide)$/.test(a));
if (out) mkdirSync(out, { recursive: true });

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
};
const shot = async (p, name) => {
  if (out) await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 85 });
};

/** The game itself, in the page. */
const GAME = `window.casino.world.city.play.games.get('golf')[0]`;
const mine = (p) =>
  p.evaluate((g) => {
    const s = eval(g).mine?.s;
    return s ? JSON.parse(JSON.stringify(s)) : null;
  }, GAME);
const colours = (p) => p.evaluate((g) => [...eval(g).plays.values()].filter((q) => q.shown).length, GAME);

/** Somewhere on the way to the cup that a putt can be meant for: how much is left from there. */
function left(h, x, y) {
  const [cx, cy] = HOLES[h].cup;
  const d = Math.hypot(cx - x, cy - y);
  // (short of the cup's end of the hole, what counts is how far down it is)
  return y < cy - 1.6 ? 3 + (cy - y) * 2 : d;
}

/** A putt that gets close even when it's hit a little off: its way, its speed, and when. */
function choose(h, x, y, from) {
  let best = null;
  const [cx, cy] = HOLES[h].cup;
  const cup = Math.atan2(cy - y, cx - x);
  for (let k = 0; k < 2600; k++) {
    const a = k % 2 ? cup + (Math.random() - 0.5) * 0.7 : Math.PI / 2 + (Math.random() - 0.5) * 1.3;
    const v = Math.round(50 + Math.random() * 520);
    const t = from + Math.floor(Math.random() * 4000);
    let cost = 0;
    for (const [dv, dt] of [[0, 0], [-7, -30], [7, 30]]) {
      const o = rollPutt(h, x, y, { dx: Math.round(Math.cos(a) * 1000), dy: Math.round(Math.sin(a) * 1000), v: v + dv, t: t + dt });
      cost += o.end === 'cup' ? 0 : o.end === 'water' ? 30 : 2 + left(h, o.x, o.y);
    }
    if (!best || cost < best.cost) best = { a, v, t, cost };
  }
  return best;
}

/** One putt, aimed with the slider and held as long as it takes. */
async function putt(p, touch = false) {
  await p.waitForSelector('.play-power:not([disabled])', { timeout: 25_000 });
  const s = await mine(p);
  const now = await p.evaluate((g) => eval(g).host.now(), GAME);
  const c = choose(s.h, s.x, s.y, Math.round(now) + 4000);
  // how full the meter has to be for that speed (Golf.speed the other way round)
  const k = ((c.v - 15) / 585) ** (1 / 1.3);
  const turn = await p.evaluate(([g, x, y]) => {
    const b = eval(g).base;
    // clockwise from the way the slider counts from
    return (Math.atan2(x * b.y - y * b.x, x * b.x + y * b.y) * 180) / Math.PI;
  }, [GAME, Math.cos(c.a), Math.sin(c.a)]);
  await p.evaluate((v) => {
    const i = document.querySelector('.play-slider input');
    i.value = String(v);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, turn);
  await p.evaluate(([g, at, k2, finger]) => new Promise((done, lost) => {
    const game = eval(g);
    const b = document.querySelector('.play-power');
    const box = b.getBoundingClientRect();
    const say = (down) => {
      if (finger) b.dispatchEvent(new PointerEvent(down ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: box.x + 20, clientY: box.y + 20 }));
      else document.querySelector('.play-stage').dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ', bubbles: true }));
    };
    if (finger) b.setPointerCapture = () => {};
    let held = false;
    const late = game.host.now() + 15_000;
    const look = () => {
      // (they may still be stepping round the ball to the new aim: the button waits for that)
      if (!held && !b.disabled && game.host.now() >= at - k2 * 1500) say((held = true));
      if (game.host.now() > late) return lost(new Error(`the putt never went (pose ${game.mine?.pose}, button ${b.disabled ? 'off' : 'on'}, held ${game.power?.charging})`));
      if (held && game.power.k >= k2) {
        say(false);
        return done();
      }
      requestAnimationFrame(look);
    };
    look();
  }), [GAME, c.t - SWING_MS, k, touch]);
  return s;
}

/** Putts until the hole is done with; how many it took. */
async function hole(p, name, touch = false) {
  const h = (await mine(p)).h;
  for (let n = 0; n < MAX_STROKES; n++) {
    await putt(p, touch);
    if (n === 0) {
      await p.waitForTimeout(1100);
      await shot(p, `${name}-rolling`);
    }
    await p.waitForFunction(([g, at]) => { const q = eval(g).mine; return q && q.s.until <= eval(g).host.now() && at !== undefined; }, [GAME, h], { timeout: 30_000 });
    const s = await mine(p);
    if (s.card[h]) {
      await p.waitForTimeout(350);
      await shot(p, `${name}-in`);
      return s.card[h];
    }
  }
  return 0;
}

async function teeOff(p, h, touch = false) {
  const t = holeToWorld(h, -0.3, -0.5);
  await travelTo(p, t.x, t.z);
  if (touch) {
    // (the touch controls come with the first finger)
    await p.touchscreen.tap(150, 200);
    await p.waitForSelector('.touch-act:not([hidden])', { timeout: 6000 });
    await p.waitForTimeout(300);
    await p.tap('.touch-act');
  } else {
    await p.waitForSelector('.world-prompt:not([hidden])', { timeout: 6000 });
    await p.keyboard.press('e');
  }
  await p.waitForSelector('.play-power:not([disabled])', { timeout: 10_000 });
}

/** The tees nobody could walk to from the elevators along ways `wide` metres clear of everything solid and of the greens. */
function cutOff(p, wide) {
  const greens = HOLES.map((h, i) => h.edge.map(([x, y]) => holeToWorld(i, x, y)));
  const tees = HOLES.map((_, i) => holeToWorld(i, 0, -1.55));
  return p.evaluate(([g, greens, tees, r]) => {
    const col = eval(g).col;
    const from = (x, z, a, b) => {
      const [ex, ez] = [b.x - a.x, b.z - a.z];
      const k = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
      return Math.hypot(x - a.x - ex * k, z - a.z - ez * k);
    };
    const free = (x, z) => {
      const at = { x, z };
      col.resolve(at, r);
      // (a curb is a hand wide; coming from outside, its line is never crossed)
      return Math.hypot(at.x - x, at.z - z) < 0.02 && !greens.some((o) => o.some((a, i) => from(x, z, a, o[(i + 1) % o.length]) < r + 0.1));
    };
    const seen = new Set();
    const todo = [[-1860, 0]];
    while (todo.length) {
      const [i, j] = todo.pop();
      const key = `${i},${j}`;
      if (seen.has(key) || Math.abs(i + 2030) > 230 || Math.abs(j) > 220 || !free(i / 10, j / 10)) continue;
      seen.add(key);
      todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    const spots = [...seen].map((k) => k.split(',').map((v) => Number(v) / 10));
    return tees.flatMap((t, i) => (spots.some(([x, z]) => Math.hypot(x - t.x, z - t.z) < 0.3) ? [] : [i + 1]));
  }, [GAME, greens, tees, wide / 2]);
}

const browser = await launch();
const clean = (who) => check(who.errors.length === 0, `no errors in ${who.name}'s console${who.errors.length ? `: ${who.errors.slice(0, 3).join(' | ')}` : ''}`);
try {
  if (!only || only === 'two') {
    const a = await enterAs(browser, port, 'f22_golf_a');
    await rideTo(a.p, 'golf');
    const off = await cutOff(a.p, 1.3);
    check(!off.length, `every tee can be walked to on ways 1.3 m wide${off.length ? ` (not ${off.join(', ')})` : ''}`);
    const b = full ? null : await enterAs(browser, port, 'f22_golf_b', { quality: 'low', view: { width: 900, height: 600 } });
    if (b) await rideTo(b.p, 'golf');
    await teeOff(a.p, 0);
    check(/Hole 1/.test(await a.p.textContent('.play-title')), 'the card says which hole it is');
    if (b) {
      await teeOff(b.p, 0);
      await a.p.waitForTimeout(600);
      check((await colours(a.p)) === 2 && (await colours(b.p)) === 2, 'both see two balls');
      await shot(b.p, 'two-b');
      const apart = await b.p.evaluate((g) => { const [q, r] = [...eval(g).plays.values()]; return Math.hypot(q.bx - r.bx, q.bz - r.bz); }, GAME);
      check(apart > 0.6, `they don't stand in each other (${apart.toFixed(2)} m apart)`);
      // one putts, the other watches the ball go
      const ball = () => b.p.evaluate((g) => { const q = [...eval(g).plays.values()].find((r) => r !== eval(g).mine); return [q.ball.x, q.ball.z]; }, GAME);
      const before = await ball();
      await putt(a.p);
      await b.p.waitForTimeout(1500);
      await shot(b.p, 'two-b-watching');
      const after = await ball();
      check(Math.hypot(after[0] - before[0], after[1] - before[1]) > 0.5, 'the other sees the ball roll');
      await a.p.waitForFunction((g) => { const q = eval(g).mine; return !q.cur && q.s.until < eval(g).host.now(); }, GAME, { timeout: 25_000 });
      await b.p.waitForTimeout(1500);
      const [sa, sb] = [await mine(a.p), await b.p.evaluate((g) => { const q = [...eval(g).plays.values()].find((r) => r !== eval(g).mine); return { x: q.x, y: q.y, n: q.n, h: q.h }; }, GAME)];
      check(sa.x === sb.x && sa.y === sb.y && sa.h === sb.h, 'it lies in the same place for both, to the last bit');
      if (sa.h === 0) check((await hole(a.p, 'one-a')) > 0, 'one finishes the first hole');
      check((await hole(b.p, 'one-b')) > 0, 'so does the other');
      await a.p.waitForFunction(() => /Hole 2/.test(document.querySelector('.play-title')?.textContent ?? ''), null, { timeout: 12_000 });
      await a.p.waitForSelector('.play-power:not([disabled])', { timeout: 20_000 });
      await shot(a.p, 'next-a');
      check(true, 'then on to the second tee by themselves');
      await b.p.keyboard.press('Escape');
      await a.p.waitForTimeout(700);
      check((await colours(a.p)) === 1 && !(await b.p.$('.play-stage')), 'Esc leaves the course, and the ball goes too');
      clean(b);
    } else {
      const took = [];
      for (let h = 0; h < 9; h++) {
        took.push(await hole(a.p, `h${h + 1}`));
        if (h < 8) await a.p.waitForFunction((n) => new RegExp(`Hole ${n}`).test(document.querySelector('.play-title')?.textContent ?? ''), h + 2, { timeout: 15_000 });
      }
      await a.p.waitForFunction(() => /finished/.test(document.querySelector('.play-title')?.textContent ?? ''), null, { timeout: 15_000 });
      await a.p.waitForTimeout(500);
      await shot(a.p, 'finished');
      const sum = took.reduce((x, y) => x + y, 0);
      check(new RegExp(`^${sum} strokes`).test(await a.p.textContent('.play-tip')), `nine holes in ${sum} (${took.join(' ')})`);
      await a.p.click('.play-row .btn.primary');
      await a.p.waitForSelector('.play-power:not([disabled])', { timeout: 40_000 });
      check(/Hole 1 /.test(await a.p.textContent('.play-title')), 'play again starts at the first tee');
      await a.p.keyboard.press('Escape');
    }
    clean(a);
    console.log('stats', JSON.stringify((await where(a.p)).stats));
    await a.ctx.close();
    await b?.ctx.close();
  }
  if (!full && only !== 'two')
    for (const [name, width, height] of [['phone', 390, 844], ['wide', 844, 390]]) {
      if (only && only !== name) continue;
      const c = await enterAs(browser, port, 'f22_golf_c', { quality: 'low', view: { width, height }, mobile: true });
      await rideTo(c.p, 'golf');
      await shot(c.p, `${name}-arrive`);
      await teeOff(c.p, 0, true);
      await c.p.waitForTimeout(700);
      await shot(c.p, `${name}-aim`);
      const fits = await c.p.evaluate(() => [...document.querySelectorAll('.play-card, .play-sheet, .play-power, .play-out')].map((e) => e.getBoundingClientRect()).every((r) => r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 0));
      check(fits, `${name}: the card and the controls fit the screen`);
      const over = await c.p.evaluate(() => {
        const s = document.querySelector('.play-sheet').getBoundingClientRect();
        return [...document.querySelectorAll('.hud button')].some((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top; }) || [...document.querySelectorAll('.touch-layer, .touch-act, .law-punch, .arms-touch')].some((b) => b.getBoundingClientRect().width > 0);
      });
      check(!over, `${name}: the score covers no buttons, and the walk's controls are away`);
      check((await hole(c.p, name, true)) > 0, `${name}: a hole by touch`);
      await c.p.tap('.play-out');
      await c.p.waitForTimeout(400);
      check(!(await c.p.$('.play-stage')), `${name}: Leave gives the walk back`);
      clean(c);
      await c.ctx.close();
    }
} catch (e) {
  failed++;
  console.log('FAIL', e.stack ?? e);
} finally {
  await browser.close();
}
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
