#!/usr/bin/env node
// The tables' looks: sits down at tables of the real casino (npm run dev first), bets, plays a
// round and shoots it as it happens, on the machine's own GPU. Usage:
//   node scripts/e2e/play-look.mjs [port] [out dir] [station...]
//   NAMES=a,b,c  accounts to play as (one a station; the dev stack makes ten new ones an hour)
//   QUALITY=high|low (high), SIZE=1600x900, DPR=1, AT=300,700,1500,4000 (ms after the deal)

import { chromium } from 'playwright';
import './alone.mjs';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = 'dist/play-look', ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const STATIONS = {
  'bj-1': { bet: [{ type: 'bet', amount: 3500 }, { type: 'bet', amount: 10000 }], go: { type: 'deal' } },
  'rl-us': { bet: [{ type: 'bet', bets: [{ kind: 'red', amount: 5000 }, { kind: 'straight', numbers: [17], amount: 1000 }, { kind: 'dozen2', amount: 2500 }] }], go: { type: 'spin' } },
  'cr-1': { bet: [{ type: 'bet', bets: [{ kind: 'field', amount: 5000 }] }], go: { type: 'roll' } },
  'bc-1': { bet: [{ type: 'bet', player: 10000 }], go: { type: 'deal' } },
  'tc-1': { bet: [{ type: 'bet', ante: 5000, pairPlus: 2500, spot: 0 }], go: { type: 'deal' } },
  'sb-1': { bet: [{ type: 'bet', bets: [{ spot: 'small', amount: 2500 }] }], go: { type: 'roll' } },
  'he-1': { bet: [], go: null },
  'vp-1': { bet: [], go: null },
  'slots-sevens-1': { bet: [], go: { type: 'spin', coins: 1, denom: 100 } },
  'b6-1': { bet: [{ type: 'bet', bets: [{ spot: 'one', amount: 2500 }] }], go: { type: 'spin' } },
};
const ids = wanted.length ? wanted : ['bj-1', 'rl-us', 'cr-1', 'bc-1'];
const names = (process.env.NAMES ?? ids.map((_, i) => `look_table_${i}`).join(',')).split(',');
const at = (process.env.AT ?? '500,1400,5000').split(',').map(Number);
const quality = process.env.QUALITY ?? 'high';
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
const angle = process.env.ANGLE ?? { win32: 'd3d11', darwin: 'metal' }[process.platform] ?? 'gl';
const channel = process.env.CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const browser = await chromium.launch({ channel, headless: true, args: [`--use-angle=${angle}`, '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.PERF ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });

/** What a frame costs the graphics card (ms), with Contact shading on or off. */
const frame = (page, shade = true) =>
  page.evaluate(async (shade) => {
    const { setGraphicsPref } = await import('/casino/src/render/graphics.ts');
    setGraphicsPref('shade', shade);
    const gl = window.casino.app.engine.renderer.getContext();
    const px = new Uint8Array(4);
    const next = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 30; i++) await next();
    const t = performance.now();
    let n = 0;
    while (performance.now() - t < 1500) {
      await next();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait for the GPU, not just the queue
      n++;
    }
    setGraphicsPref('shade', true);
    return (performance.now() - t) / n;
  }, shade);

async function sit(id, name) {
  const spec = STATIONS[id];
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
  await ctx.addInitScript((q) => {
    localStorage.setItem('casino.quality', q);
    localStorage.setItem('casino.tips', '0');
  }, quality);
  const page = await ctx.newPage();
  page.setDefaultTimeout(45_000);
  const errors = [];
  page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /THREE|shader|WebGL/i.test(m.text()))) && errors.push(m.text().slice(0, 300)));
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 500)));
  const shot = (tag) => page.screenshot({ path: `${out}/${id}-${tag}.jpg`, type: 'jpeg', quality: 88 });
  try {
    await page.goto(`http://localhost:${port}/casino/`);
    await page.waitForSelector('.front:not(.closing) .name-input, .menu-item, .hud');
    if (await page.$('.front:not(.closing) .name-input')) {
      await page.fill('.name-input', name);
      await page.fill('.pass-input', 'casino-dev');
      await page.click('.enter-btn');
      await page.waitForSelector('.menu-item, .editor-panel.guided');
    }
    if (await page.$('.editor-panel.guided')) for (let i = 0; i < 3; i++) await page.click('.editor-panel .ed-buttons .btn.primary');
    else if (!(await page.$('.hud'))) await page.click('.menu-item >> nth=0');
    await page.waitForSelector('.hud');
    await page.evaluate((id) => {
      const w = window.casino.world;
      w.enter(w.stations.find((s) => s.id === id));
    }, id);
    // the limits, then the buy-in, unless the seat is still held from the last run
    await page.waitForFunction(() => document.querySelector('.lim-opt, .modal input[type=number]') || window.casino.app.table?.session.snapshot?.you?.status === 'seated');
    if (await page.$('.lim-opt')) await page.keyboard.press('s');
    await page.waitForFunction(() => document.querySelector('.modal input[type=number]') || window.casino.app.table?.session.snapshot?.you?.status === 'seated');
    if (await page.$('.modal input[type=number]')) await page.click('.modal .btn.primary');
    await page.waitForFunction(() => window.casino.app.table?.session.snapshot?.you?.status === 'seated');
    await page.waitForTimeout(3500);
    await shot('0-seated');
    if (process.env.PERF) console.log(id, `${(await frame(page)).toFixed(2)} ms a frame, ${(await frame(page, false)).toFixed(2)} without Contact shading`);
    if (spec.go) {
      for (const a of spec.bet) {
        await page.evaluate((a) => window.casino.app.table.session.link.act(a), a);
        await page.waitForTimeout(350);
      }
      await page.waitForTimeout(500);
      const t0 = Date.now();
      await page.evaluate((a) => window.casino.app.table.session.link.act(a), spec.go);
      for (const [i, ms] of at.entries()) {
        await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
        await shot(`${i + 1}-${ms}`);
      }
    }
    console.log(id, errors.length ? [...new Set(errors)].slice(0, 3).join(' | ') : 'ok');
  } catch (e) {
    console.log(id, 'FAILED', String(e).split('\n')[0], errors.slice(0, 2).join(' | '));
    await shot('failed').catch(() => {});
  }
  await ctx.close();
}

await Promise.all(ids.map((id, i) => sit(id, names[i % names.length])));
await browser.close();
