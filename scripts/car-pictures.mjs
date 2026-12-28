#!/usr/bin/env node
// The valet's pictures of the cars, photographed from the game's own models (world/cars/dev.ts,
// view=picture): each twice, on black and on white. Where the two differ is what shows through, so
// the cut-out keeps soft shadows and see-through glass. Needs the dev server (npm run dev).
//
//   node scripts/car-pictures.mjs [port] [car...]     writes client/public/assets/cars/<id>.webp

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { CARS } from './cars/sources.mjs';

const [port = '5173', ...only] = process.argv.slice(2);
const OUT = fileURLToPath(new URL('../client/public/assets/cars/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const [W, H] = [560, 280];
const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const jobs = Object.keys(CARS).filter((id) => only.length === 0 || only.includes(id));
await Promise.all(
  [0, 1].map(async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
    for (let id = jobs.shift(); id; id = jobs.shift()) {
      const shots = [];
      for (const bg of ['#000000', '#ffffff']) {
        await page.goto(`http://localhost:${port}/casino/src/world/cars/dev.html?view=picture&car=${id}&bg=${encodeURIComponent(bg)}`);
        await page.waitForFunction(() => window.dev?.ready, null, { timeout: 30_000 });
        await page.waitForTimeout(700);
        shots.push(await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
      }
      const [k, w] = shots;
      const { width, height } = k.info;
      // (tone mapping leaves the backgrounds near black and near white: measured in the corners)
      const bk = k.data[0];
      const bw = w.data[0];
      const out = Buffer.alloc(width * height * 4);
      for (let i = 0; i < width * height; i++) {
        const through = Math.max(0, Math.min(1, [0, 1, 2].reduce((s, c) => s + w.data[i * 3 + c] - k.data[i * 3 + c], 0) / 3 / (bw - bk)));
        const a = 1 - through;
        for (let c = 0; c < 3; c++) out[i * 4 + c] = a > 0.004 ? Math.max(0, Math.min(255, Math.round((k.data[i * 3 + c] - bk * through) / a))) : 0;
        out[i * 4 + 3] = Math.round(a * 255);
      }
      const info = await sharp(out, { raw: { width, height, channels: 4 } }).resize(W, H).webp({ quality: 84, effort: 6 }).toFile(`${OUT}/${id}.webp`);
      console.log(`${id.padEnd(20)} ${(info.size / 1024).toFixed(1)} KB`);
    }
    await page.close();
  }),
);
await browser.close();
