#!/usr/bin/env node
// The picture coming back (client/src/app/picture.ts): the graphics are taken away on the floor, at
// a table with chips behind you, and then over and over. Each time the page has to load itself, put
// the player back where they were, seat and chips and all, and at last stop and say so.
//
// Usage: node scripts/e2e/picture.mjs [port] [outDir]

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = '/tmp/casino-picture'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 393, height: 659 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => localStorage.setItem('casino.tips', '0'));
const page = await ctx.newPage();
page.setDefaultTimeout(14_000);
let failed = 0;
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failed++);
page.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 200)}`));
let loads = 0;
page.on('load', () => loads++);

const onFloor = () => page.waitForFunction(() => window.casino?.world?.stations?.length > 10 && document.querySelector('.hud')?.checkVisibility() && document.getElementById('boot').classList.contains('done'));
const lose = async () => {
  const n = loads;
  await page.evaluate(() => {
    window.gone = true;
    setTimeout(() => window.casino.engine.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(), 50);
  });
  await page.waitForFunction(() => !window.gone || document.querySelector('.modal'));
  return loads > n || page.evaluate(() => !window.gone);
};
const where = () => page.evaluate(() => { const s = window.casino.world.player.state(); return [s.x, s.z, s.yaw]; });
const lit = async () => {
  // the middle of the picture is not one flat colour
  const b = (await page.screenshot({ clip: { x: 60, y: 200, width: 240, height: 200 } })).length;
  return b > 20_000;
};

await page.goto(`http://localhost:${port}/casino/`);
await page.waitForSelector('.name-input');
await page.fill('.name-input', `pic${String(Date.now()).slice(-7)}`);
await page.fill('input[type=password]', 'casino-dev');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.menu-item, .editor-panel'));
for (let i = 0; i < 8 && (await page.locator('.editor-panel').count()); i++) {
  await page.locator('.editor-panel .ed-buttons .btn.primary').first().tap().catch(() => {});
  await page.waitForTimeout(400);
}
if (await page.locator('.menu-item').count()) await page.locator('.menu-item').first().tap();
await onFloor();

// on the floor, somewhere of our own
await page.evaluate(() => {
  const s = window.casino.world.stations.find((x) => x.game === 'blackjack');
  const at = s.anchor.getWorldPosition(s.anchor.position.clone());
  window.casino.world.player.teleport(at.x + 2.5, at.z + 2.5, 0.7);
});
await page.waitForTimeout(700);
const before = await where();
check(await lose(), 'the page loads itself when the graphics go');
await onFloor();
await page.waitForTimeout(1200);
const after = await where();
check(Math.hypot(after[0] - before[0], after[1] - before[1]) < 0.3, `back where we stood (${before.map((v) => v.toFixed(1))} -> ${after.map((v) => v.toFixed(1))})`);
check(await lit(), 'with a picture');
await page.screenshot({ path: `${out}/floor.png` });

// at a table, with chips
await page.evaluate(() => window.casino.world.enter(window.casino.world.stations.find((x) => x.game === 'blackjack')));
await page.waitForFunction(() => document.querySelector('.lobby-choice, .modal input[type=number]'));
if (await page.locator('.lobby-choice').count()) await page.locator('.lobby-choice').first().tap();
await page.locator('.modal .btn.primary').first().tap();
await page.waitForFunction(() => window.casino.app.table?.seated);
await page.waitForTimeout(900);
const table = () => page.evaluate(() => { const t = window.casino.app.table; return t && { station: t.station.id, seated: t.seated, chips: document.querySelector('.hud')?.innerText.replace(/\s+/g, ' ') }; });
const had = await table();
check(had?.seated, `seated at ${had?.station}: ${had?.chips}`);
check(await lose(), 'the page loads itself at a table');
await onFloor();
await page.waitForFunction(() => window.casino.app.table?.seated, null, { timeout: 15_000 }).catch(() => {});
await page.waitForTimeout(2500);
const got = await table();
check(got?.seated && got.station === had?.station, `back in the seat at ${got?.station}: ${got?.chips}`);
check(await lit(), 'with a picture');
await page.screenshot({ path: `${out}/table.png` });

// over and over: a third time is fine, the fourth waits to be asked
check(await lose(), 'a third loss still comes back');
await onFloor();
check(!(await lose()), 'a fourth in a row stops');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/stopped.png` });
check((await page.locator('.modal').innerText()).includes('The picture keeps stopping'), 'and says why');
await browser.close();
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
