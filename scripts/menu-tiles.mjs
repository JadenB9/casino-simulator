#!/usr/bin/env node
// The main menu's game tiles (client/src/ui/menu/games.ts): photographs of the floor's own tables
// and machines, taken on this machine's graphics card:
//
//   npm run dev                              (in another terminal)
//   node scripts/menu-tiles.mjs [port] [only these...]
//
// Writes client/public/assets/menu/<name>.webp. Run it again when a table's or a machine's look
// changes. The camera is given from the station itself: x to its right, z out to its players' side.

import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import sharp from 'sharp';

const [port = '5173', ...only] = process.argv.slice(2);
const OUT = process.env.OUT ?? 'client/public/assets/menu';
const W = 360;
const H = 460;
mkdirSync(OUT, { recursive: true });

/** name: station, the camera's place and what it looks at (metres from the station), its lens. */
const TILES = {
  blackjack: { at: 'bj-1', pos: [-0.62, 1.72, 1.28], to: [0.08, 0.86, 0.02], fov: 42, play: [{ type: 'bet', amount: 10000 }], go: { type: 'deal' } },
  roulette: { at: 'rl-us', pos: [-1.55, 1.75, 1.05], to: [-0.98, 0.93, -0.02], fov: 42 },
  baccarat: { at: 'bc-1', pos: [0.7, 1.75, 1.3], to: [0, 0.86, 0], fov: 44, play: [{ type: 'bet', player: 10000 }], go: { type: 'deal' } },
  craps: { at: 'cr-1', pos: [1.9, 1.95, 1.0], to: [0.5, 0.8, 0], fov: 46 },
  holdem: { at: 'he-1', pos: [-0.75, 1.5, 0.75], to: [0.1, 0.82, -0.62], fov: 46 },
  slots: { at: 'slots-neon-1', pos: [-0.62, 1.5, 1.75], to: [0.02, 1.2, 0], fov: 46 },
  videopoker: { at: 'vp-1', pos: [0.55, 1.6, 1.1], to: [0, 1.12, 0], fov: 44 },
  crash: { at: 'cs-2', pos: [0.4, 1.47, 1.12], to: [0.0, 1.23, 0], fov: 46 },
};

const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'msedge', headless: true, args: [`--use-angle=${process.env.ANGLE ?? 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist'] });
const names = Object.keys(TILES).filter((n) => !only.length || only.includes(n));

/** Hold the camera where the tile wants it, from here on. */
const aim = (page, t) =>
  page.evaluate((t) => {
    const { world } = window.casino;
    const engine = window.casino.engine ?? window.casino.app.engine;
    const s = world.plan.stations.find((q) => q.id === t.at);
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    const place = ([x, y, z]) => [s.x + x * c + z * n, y, s.z - x * n + z * c];
    if (!window.tile) engine.onFrame(() => {
      const w = window.tile;
      engine.camera.fov = w.fov;
      engine.camera.position.set(...w.pos);
      engine.camera.lookAt(...w.to);
      engine.camera.updateProjectionMatrix();
    });
    window.tile = { fov: t.fov, pos: place(t.pos), to: place(t.to) };
  }, t);

async function shoot(page, name) {
  const png = await page.screenshot({ type: 'png' });
  await sharp(png).resize(W, H, { fit: 'cover' }).webp({ quality: 80, effort: 6 }).toFile(`${OUT}/${name}.webp`);
  console.log(name);
}

const BARE = '#ui, #labels, .boot { display: none !important; }';

/** The ones that stand by themselves: one visit to the dev floor. */
async function still(list) {
  if (!list.length) return;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:${port}/casino/src/world/dev-floor.html?quality=high&view=overview`);
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done') && window.casino, null, { timeout: 80_000 });
  await page.addStyleTag({ content: BARE });
  await page.evaluate(() => {
    window.casino.world.player.setEnabled(false);
    window.casino.world.player.character.root.visible = false;
  });
  for (const n of list) {
    await aim(page, TILES[n]);
    await page.waitForTimeout(1500);
    await shoot(page, n);
  }
  await page.close();
}

/** The card tables: sat down at in the real game, a round dealt. */
async function dealt(n) {
  const t = TILES[n];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => localStorage.setItem('casino.quality', 'high'));
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(`http://localhost:${port}/casino/`);
  await page.waitForSelector('.front:not(.closing) .name-input');
  await page.fill('.name-input', process.env.NAME ?? 'dev_6drqka');
  await page.fill('.pass-input', 'casino-dev');
  await page.click('.enter-btn');
  await page.click('.menu-item >> nth=0');
  await page.waitForSelector('.hud');
  await page.evaluate((id) => {
    const w = window.casino.world;
    w.enter(w.stations.find((s) => s.id === id));
  }, t.at);
  const seated = () => window.casino.app.table?.session.snapshot?.you?.status === 'seated';
  await page.waitForFunction(`document.querySelector('.lim-opt, .modal input[type=number]') || (${seated})()`);
  if (await page.$('.lim-opt')) await page.keyboard.press('s');
  await page.waitForFunction(`document.querySelector('.modal input[type=number]') || (${seated})()`);
  if (await page.$('.modal input[type=number]')) await page.click('.modal .btn.primary');
  await page.waitForFunction(seated);
  await page.waitForTimeout(3000);
  for (const a of [...t.play, t.go]) {
    await page.evaluate((a) => window.casino.app.table.session.link.act(a), a);
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(3600);
  await page.setViewportSize({ width: W, height: H });
  await page.addStyleTag({ content: BARE });
  await aim(page, t);
  await page.waitForTimeout(900);
  await shoot(page, n);
  await ctx.close();
}

try {
  await still(names.filter((n) => !TILES[n].play));
  for (const n of names.filter((q) => TILES[q].play)) await dealt(n);
} finally {
  await browser.close();
}
