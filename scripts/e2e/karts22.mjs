// The Speedway, played on the local worker (npm run dev): two players ride down, each takes a kart,
// one drives a lap with the arrow of its keys alone against a house driver, the lap is timed, the
// other sees the kart come by smoothly; then a phone, upright and on its side, drives by touch.
//
//   node scripts/e2e/karts22.mjs [port of the page, 5173] [folder for pictures]

import { mkdirSync } from 'node:fs';
import { enterAs, launch, rideTo, travelTo, where } from './play-lib.mjs';

const port = process.argv[2] ?? '5173';
const out = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const X = -264;
const Z = -120;
/** Behind kart n's place, on the lobby's side. */
const behind = (n) => [X + 69.3, Z + 21.4 + (n - 1) * 2.3, -Math.PI / 2];
let bad = 0;
const check = (what, ok, more = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${more === '' ? '' : ` (${more})`}`);
};
const shot = async (w, name) => out && (await w.p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 84 }));

/** The track's game on the page, as `window.karts`, and what steers for a player who knows the way. */
const hook = (p) =>
  p.evaluate(async () => {
    window.karts = window.casino.world.city.play.games.get('karts').find((g) => g.state && 'driving' in g);
    // (the modules the page itself has: the shared one by the address Vite gave it)
    const here = '/casino/src/world/floors/karts/';
    const shared = /from "([^"]*karts-house\.ts[^"]*)"/.exec(await (await fetch(`${here}index.ts`)).text())[1];
    const { pilot } = await import(`${here}drive.ts`);
    const { quickWay } = await import(shared);
    window.wish = () => (window.karts.driving ? { ...pilot({ ...window.karts.driving }, quickWay, 15.5, 9.5) } : null);
  });

async function take(w, n) {
  await travelTo(w.p, ...behind(n));
  await w.p.waitForTimeout(400);
  const { prompt } = await where(w.p);
  check(`${w.name} is asked at kart ${n}`, prompt.includes(`Drive kart ${n}`), prompt);
}

/** Drive with real keys until `done()` says so. */
async function byKeys(w, secs, done) {
  const down = new Set();
  const set = async (key, on) => {
    if (on === down.has(key)) return;
    if (on) down.add(key);
    else down.delete(key);
    await w.p.keyboard[on ? 'down' : 'up'](key);
  };
  const until = Date.now() + secs * 1000;
  let fine = false;
  while (Date.now() < until && !(fine = await done())) {
    const i = await w.p.evaluate(() => window.wish());
    if (!i) break;
    await set('KeyW', i.throttle > 0);
    await set('KeyS', i.throttle < 0);
    await set('KeyA', i.steer > 0.07);
    await set('KeyD', i.steer < -0.07);
    await w.p.waitForTimeout(12);
  }
  for (const k of [...down]) await set(k, false);
  return fine;
}

const b = await launch();
try {
  const a = await enterAs(b, port, 'f22_kart_a', { quality: 'low', view: { width: 1100, height: 640 } });
  const c = await enterAs(b, port, 'f22_kart_b', { quality: 'low', view: { width: 700, height: 420 } });
  await Promise.all([rideTo(a.p, 'karts'), rideTo(c.p, 'karts')]);
  await Promise.all([hook(a.p), hook(c.p)]);
  const idA = await a.p.evaluate(() => window.casino.app.link.you.id);

  // each takes a kart
  await take(a, 4);
  await a.p.keyboard.press('KeyE');
  await a.p.waitForSelector('.kart-pick');
  await shot(a, '1-choose');
  await a.p.keyboard.press('KeyF');
  await a.p.waitForSelector('.kart-hud');
  await take(c, 6);
  await c.p.keyboard.press('KeyE');
  await c.p.waitForSelector('.kart-pick');
  await c.p.keyboard.press('KeyF');
  await c.p.waitForSelector('.kart-hud');
  check('each has a kart', (await a.p.evaluate(() => window.karts.state.p.map((p) => p.n).sort().join())) === '4,6');
  check('the other sees it as a kart', (await c.p.evaluate((id) => window.casino.app.link.players.get(id)?.info.car, idA)) === 'kart-4');

  // a race against one driver of the house: a full lap by keys
  await a.p.keyboard.press('KeyR');
  await a.p.waitForSelector('.kart-pick');
  await a.p.click('.kart-pick >> nth=0 >> button >> nth=1');
  await a.p.click('.kart-pick >> nth=1 >> button >> nth=0');
  await a.p.keyboard.press('KeyR');
  await a.p.waitForFunction(() => window.karts.state.race && !window.karts.state.race.over);
  check('the race is set up as chosen', await a.p.evaluate(() => window.karts.state.race.house === 1 && window.karts.state.race.level === 1));
  await a.p.waitForFunction(() => document.querySelector('.kart-big.count')?.textContent === '2', null, { timeout: 20_000 });
  await shot(a, '2-lights');
  const at = await a.p.evaluate(() => ({ ...window.karts.driving }));
  await a.p.keyboard.down('KeyW');
  await a.p.waitForTimeout(600);
  await a.p.keyboard.up('KeyW');
  check('nobody goes before the lights', (await a.p.evaluate(() => window.karts.driving.z)) === at.z);
  // what the other sees of it meanwhile: every frame, where kart 4 is drawn
  await c.p.evaluate(() => {
    window.seen = [];
    const u = window.karts.units[3];
    const tick = () => {
      window.seen.push([performance.now(), u.x, u.z]);
      if (window.seen.length < 20_000) requestAnimationFrame(tick);
    };
    tick();
  });
  let pictured = 0;
  const lapped = await byKeys(a, 45, async () => {
    const s = await a.p.evaluate(() => ({ s: window.karts.driving?.s, last: window.karts.state.p.find((p) => p.n === 4)?.last }));
    if (!pictured && s.s > 60 && s.s < 90) pictured = 1;
    return s.last !== null;
  });
  const last = await a.p.evaluate(() => window.karts.state.p.find((p) => p.n === 4)?.last);
  check('a lap by keys is timed', lapped && last > 17_500 && last < 32_000, `${last} ms`);
  await a.p.waitForTimeout(300);
  const shown = await a.p.evaluate(() => [...document.querySelectorAll('.kart-times b')].map((e) => e.textContent));
  check('and shown', /^\d\d\.\d\d/.test(shown[0]) && shown[0] === shown[1], shown.join(' '));
  check('and the other has heard of it', (await c.p.evaluate(() => window.karts.state.p.find((p) => p.n === 4)?.last)) === last);
  await shot(a, '3-lap');
  const seen = await c.p.evaluate(() => window.seen);
  let way = 0;
  let worst = 0;
  for (let i = 1; i < seen.length; i++) {
    const d = Math.hypot(seen[i][1] - seen[i - 1][1], seen[i][2] - seen[i - 1][2]);
    const dt = (seen[i][0] - seen[i - 1][0]) / 1000;
    way += d;
    // (faster than a kart goes, from one frame to the next: a jump)
    worst = Math.max(worst, d - 24 * Math.max(dt, 1 / 60));
  }
  check('the other sees the kart go round', way > 230 && way < 340, `${way.toFixed(0)} m drawn`);
  check('smoothly', worst < 0.7, `worst jump ${worst.toFixed(2)} m`);

  // out again: the kart is back in its place
  await a.p.keyboard.press('KeyE');
  await a.p.waitForFunction(() => !window.karts.driving && !window.karts.host.busy, null, { timeout: 6000 });
  await a.p.waitForTimeout(600);
  const w = await where(a.p);
  check('out at the pits, on foot', Math.hypot(w.x - behind(4)[0], w.z - behind(4)[1]) < 1.5, `${w.x.toFixed(1)}, ${w.z.toFixed(1)}`);
  check('the other sees it parked', await c.p.evaluate((id) => !window.casino.app.link.players.get(id)?.info.car && window.karts.units[3].who === 0, idA));
  await c.p.keyboard.press('KeyE');
  await c.p.waitForFunction(() => !window.karts.driving && !window.karts.host.busy, null, { timeout: 6000 });
  // on foot nobody gets past the island at either end of the pit lane (its nose is at x -203.2)
  for (const [z, yaw] of [[-98.5, Math.PI * 1.2], [-77.5, -Math.PI * 0.3]]) {
    await travelTo(c.p, -199.7, z, yaw);
    await c.p.keyboard.down('KeyW');
    await c.p.waitForTimeout(4000);
    await c.p.keyboard.up('KeyW');
    const e = await where(c.p);
    check('nobody walks onto the track', e.x > -203.1 && Math.hypot(e.x + 199.7, e.z - z) > 1.5, `${e.x.toFixed(1)}, ${e.z.toFixed(1)}`);
  }
  check('no errors on either page', a.errors.length + c.errors.length === 0, [...a.errors, ...c.errors].join(' | '));
  await a.ctx.close();
  await c.ctx.close();

  // a phone, upright and on its side
  for (const [name, view] of [['upright', { width: 390, height: 844 }], ['on its side', { width: 844, height: 390 }]]) {
    const m = await enterAs(b, port, 'f22_kart_c', { quality: 'low', view, mobile: true });
    await rideTo(m.p, 'karts');
    await hook(m.p);
    await m.p.touchscreen.tap(view.width / 2, view.height * 0.4);
    await travelTo(m.p, ...behind(3));
    await m.p.waitForTimeout(500);
    await m.p.tap('.touch-act');
    await m.p.waitForSelector('.kart-pick');
    await m.p.tap('.kart-go:has-text("Race")');
    await m.p.waitForFunction(() => document.querySelector('.kart-big.go.on'), null, { timeout: 20_000 });
    const cdp = await m.ctx.newCDPSession(m.p);
    const thumb = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const x = view.width * 0.2;
    const y = view.height * 0.72;
    await thumb('touchStart', x, y);
    for (let i = 1; i <= 8; i++) await thumb('touchMove', x, y - i * 7);
    // (the best it gets to: nobody steers yet, so it may brush the wall at the end of the straight)
    const v = await m.p.evaluate(async () => {
      let best = 0;
      for (const end = performance.now() + 2000; performance.now() < end; ) {
        await new Promise(requestAnimationFrame);
        best = Math.max(best, window.karts.driving.v);
      }
      return best;
    });
    check(`phone ${name}: the thumb drives`, v > 8, `${v.toFixed(1)} m/s`);
    await thumb('touchMove', x - 45, y - 45);
    await m.p.waitForTimeout(350);
    check(`phone ${name}: and steers`, (await m.p.evaluate(() => window.karts.driving.steer)) > 0.5);
    await shot(m, `4-phone-${view.width}`);
    await thumb('touchEnd');
    const over = await m.p.evaluate(() => {
      const r = (q) => document.querySelector(q)?.getBoundingClientRect();
      const d = r('.kart-dash');
      const t = r('.kart-board');
      return d.left >= 0 && d.right <= innerWidth && d.bottom <= innerHeight && t.left >= 0 && t.right <= innerWidth && t.bottom < d.top + 400 && document.documentElement.scrollWidth <= innerWidth;
    });
    check(`phone ${name}: everything fits`, over);
    await m.p.tap('.kart-btn:has-text("Get out")');
    await m.p.waitForFunction(() => !window.karts.driving && !window.karts.host.busy, null, { timeout: 6000 });
    check(`phone ${name}: no errors`, m.errors.length === 0, m.errors.join(' | '));
    await m.ctx.close();
  }
} finally {
  await b.close();
}
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
