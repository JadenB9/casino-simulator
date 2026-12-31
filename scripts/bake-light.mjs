// Bake the casino's light (client/src/world/light/bake.ts) on this machine's graphics card:
//
//   npm run dev                       (in another terminal)
//   node scripts/bake-light.mjs [port] [passes]
//
// It opens the dev floor in a headless browser, traces the light and writes
// client/public/assets/light/ and the version in client/src/world/light/version.ts. Run it after
// anything on the floor moves: rooms, furniture, tables, lamps, or the colour of a big surface.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const port = process.argv[2] ?? '5173';
const passes = Number(process.argv[3] ?? 1024);
const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'msedge', headless: true, args: [`--use-angle=${process.env.ANGLE ?? 'd3d11'}`, '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
  page.on('console', (m) => (m.type() === 'log' || m.type() === 'error') && console.log(m.text().slice(0, 1500)));
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://localhost:${port}/casino/src/world/dev-floor.html?quality=high&view=overview&bake=1`);
  await page.waitForFunction(() => window.casino?.bake, null, { timeout: 60_000 });
  const out = await page.evaluate((n) => window.casino.bake(n), passes);
  const volume = Buffer.from(out.volume, 'base64');
  const surface = Buffer.from(out.surface, 'base64');
  mkdirSync('client/public/assets/light', { recursive: true });
  writeFileSync('client/public/assets/light/light.bin', volume);
  writeFileSync('client/public/assets/light/surface.webp', surface);
  const version = createHash('sha256').update(volume).update(surface).digest('hex').slice(0, 10);
  writeFileSync('client/src/world/light/version.ts', `/** The bake's version, in its files' addresses (written by scripts/bake-light.mjs). */\nexport const LIGHT_VERSION = '${version}';\n`);
  console.log(`light.bin ${Math.round(volume.length / 1024)} KB, surface.webp ${Math.round(surface.length / 1024)} KB, version ${version}`);
  for (const [room, mean, p95] of out.levels) console.log(`  ${room.padEnd(10)} floor light: mean ${mean.toFixed(2)}, brightest ${p95.toFixed(2)}`);
} finally {
  await browser.close();
}
