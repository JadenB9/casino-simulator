#!/usr/bin/env node
// The floor's looks, on the machine's own GPU: each view shot at a fixed camera, with its frame
// time, draw calls and triangles, so two builds can be compared picture by picture. Usage:
//   node scripts/e2e/look.mjs [port] [out dir] [views...]
//   QUALITY=low|high (high), SIZE=1600x900, ANGLE=d3d11|metal|gl (by platform), DPR=1,
//   BAKE=64 (trace the light again first, that many passes, in this page only)
// A view is one of dev-floor.ts's names, or name=x,y,z,tx,ty,tz for a camera placed by hand.

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = 'dist/look', ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ALL = ['overview', 'lobby', 'pit', 'slots', 'bar', 'lounge', 'poker', 'salon', 'online', 'yard', 'cashier', 'boutique', 'parlour', 'cardroom', 'bingo', 'bigsix'];
const views = wanted.length ? wanted : ALL;
const angle = process.env.ANGLE ?? { win32: 'd3d11', darwin: 'metal' }[process.platform] ?? 'gl';
const [width, height] = (process.env.SIZE ?? '1600x900').split('x').map(Number);
const quality = process.env.QUALITY ?? 'high';
const channel = process.env.CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');
const browser = await chromium.launch({ channel, headless: true, args: [`--use-angle=${angle}`, '--enable-gpu', '--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
const errors = [];
page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /THREE|shader|WebGL/i.test(m.text()))) && errors.push(m.text().slice(0, 600)));
page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 800)));
const t0 = Date.now();
await page.goto(`http://localhost:${port}/casino/src/world/dev-floor.html?quality=${quality}&view=overview${process.env.QUERY ? `&${process.env.QUERY}` : ''}`, { timeout: 120000 });
await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 240000 });
const gpu = await page.evaluate(() => {
  const gl = window.casino.engine.renderer.getContext();
  const x = gl.getExtension('WEBGL_debug_renderer_info');
  return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?';
});
console.log(`${gpu}, loaded in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (process.env.BAKE) {
  // trace the light again in this page (nothing is written: scripts/bake-light.mjs does that)
  const { levels } = await page.evaluate((n) => window.casino.bake(n, true), Number(process.env.BAKE));
  console.log(levels.map(([room, mean, p95]) => `${room} ${mean.toFixed(2)}/${p95.toFixed(1)}`).join('  '));
}
for (const v of views) {
  const [name, hand] = v.split('=');
  await page.evaluate(
    ([name, hand]) => {
      const { world, engine, views } = window.casino;
      const view = hand ? { pos: hand.slice(0, 3), at: hand.slice(3) } : views[name];
      if (!view) throw new Error(`no view ${name}`);
      world.player.setEnabled(false);
      world.player.character.root.visible = false;
      window.__cam?.();
      window.__cam = engine.onFrame(() => {
        engine.camera.position.set(...view.pos);
        engine.camera.lookAt(...view.at);
      });
    },
    [name, hand ? hand.split(',').map(Number) : null],
  );
  await page.waitForTimeout(Number(process.env.SETTLE ?? 1000));
  const s = await page.evaluate(async () => {
    const { world, engine } = window.casino;
    const gl = engine.renderer.getContext();
    const px = new Uint8Array(4);
    const t = performance.now();
    let n = 0;
    while (performance.now() - t < 500) {
      await new Promise((r) => requestAnimationFrame(r));
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // wait for the GPU, not just the queue
      n++;
    }
    return { ms: (performance.now() - t) / n, ...world.stats() };
  });
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
  console.log(`${name.padEnd(12)} ${s.ms.toFixed(2)} ms  ${s.calls} calls  ${Math.round(s.triangles / 1000)}k tris  pr ${s.pixelRatio}`);
}
if (errors.length) console.log(`\n${errors.length} problems:\n${[...new Set(errors)].slice(0, 12).join('\n---\n')}`);
await browser.close();
