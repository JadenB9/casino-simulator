// What the tests of the floors to play on (floors22.mjs) share: signing a test player in on the local
// worker, riding the elevator to a floor, walking there, looking and measuring.

import { chromium } from 'playwright';

export async function launch() {
  return chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
}

/** A player in the game on the local worker (the dev password; a new one is made the first time). */
export async function enterAs(browser, port, name, { quality = 'high', view = { width: 1280, height: 760 }, mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, ...(mobile ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript((q) => {
    localStorage.setItem('casino.quality', q);
    localStorage.setItem('casino.camera.view', 'third');
  }, quality);
  const p = await ctx.newPage();
  const errors = [];
  p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  await p.goto(`http://localhost:${port}/casino/`, { timeout: 60_000 });
  await p.waitForSelector('.name-input, .menu-item', { timeout: 60_000 });
  if (await p.$('.name-input')) {
    await p.fill('.name-input', name);
    if (await p.$('.pass-input')) await p.fill('.pass-input', 'casino-dev');
    await p.click('.enter-btn');
  }
  await p.waitForSelector('.menu-item, .editor-panel.guided', { timeout: 40_000 });
  if (await p.$('.editor-panel.guided')) {
    await p.waitForFunction(() => window.casino.app.link?.you, null, { timeout: 20_000 });
    await p.waitForTimeout(1200);
    for (let i = 0; i < 3; i++) {
      await p.click('.editor-panel .ed-buttons .btn.primary');
      await p.waitForTimeout(400);
    }
  } else await p.click('.menu-item >> nth=0');
  await p.waitForSelector('.hud', { timeout: 30_000 });
  await p.waitForFunction(() => window.casino.app.link?.you, null, { timeout: 20_000 });
  await p.waitForTimeout(900);
  for (let i = 0; i < 3 && (await p.$('.sheet-scrim, .modal')); i++) {
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
  }
  return { p, ctx, errors, name };
}

export const where = (p) =>
  p.evaluate(() => {
    const w = window.casino.world;
    return { x: w.player.position.x, y: w.player.position.y, z: w.player.position.z, zone: w.zone, last: w.city.lastRide, prompt: document.querySelector('.world-prompt:not([hidden])')?.textContent ?? '', stats: w.stats() };
  });

/** Walk to (x, z) a few metres at a time, as fast as the floor lets anyone go. */
export async function travelTo(p, x, z, yaw = 0) {
  const from = await where(p);
  const n = Math.max(1, Math.ceil(Math.hypot(x - from.x, z - from.z) / 6));
  for (let i = 1; i <= n; i++) {
    await p.evaluate(([a, b, c]) => window.casino.world.teleport(a, b, c), [from.x + ((x - from.x) * i) / n, from.z + ((z - from.z) * i) / n, yaw]);
    await p.waitForTimeout(n > 1 ? 750 : 250);
  }
}

/** The elevator from wherever you are to another floor. */
export async function rideTo(p, zone) {
  const at = await p.evaluate(() => {
    const b = window.casino.world.city.bank;
    return b.centre(0);
  });
  await travelTo(p, at.x, at.z);
  await p.evaluate((z) => window.casino.world.city.go(z), zone);
  await p.waitForFunction((z) => window.casino.world.zone === z && !window.casino.world.city.riding, zone, { timeout: 30_000 });
}
