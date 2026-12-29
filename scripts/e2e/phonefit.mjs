#!/usr/bin/env node
// Does everything fit an iPhone? Sits at one of every table and machine, and opens every sheet, as
// each of a few iPhones (Safari's bars, the notch's insets, and what Safari's canvas can't do), and
// lists what a thumb or an eye would trip over: a control off the screen, under the notch, covered by
// something else or too small to hit; words cut off or spilling out of their button.
// Screenshots go to outDir/<device>-<step>.png.
//
// Usage: node scripts/e2e/phonefit.mjs [port] [outDir] [device] [part] [only,...]
//   device: up (15, Safari) app (15, from the home screen) se (SE, Safari) side (15 on its side) seside
//   part:   games (default), games:0/2 (every other one), sheets, sheets:0/2, first (sign up and the look editor)
//   only:   these games (blackjack,holdem) or sheets, by name

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = '/tmp/casino-phonefit', which = 'up', part = 'games', only = ''] = process.argv.slice(2);
const wanted = only ? only.split(',') : null;
mkdirSync(out, { recursive: true });
const DEVICES = {
  up: { w: 393, h: 659 },
  app: { w: 393, h: 852, insets: { top: 59, bottom: 34 } },
  se: { w: 375, h: 553 },
  side: { w: 852, h: 345, insets: { left: 59, right: 59, bottom: 21 } },
  seside: { w: 667, h: 325 },
};
const d = DEVICES[which];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: d.w, height: d.h }, screen: { width: d.w, height: d.h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA });
await ctx.addInitScript(() => {
  localStorage.setItem('casino.tips', '0');
  // what Safari on an iPhone hasn't got
  for (const k of ['filter', 'letterSpacing', 'wordSpacing', 'fontStretch', 'textRendering']) Object.defineProperty(CanvasRenderingContext2D.prototype, k, { configurable: true, get: () => 'none', set: () => {} });
  delete window.requestIdleCallback;
  delete window.cancelIdleCallback;
  delete Navigator.prototype.vibrate;
  delete Navigator.prototype.deviceMemory;
  delete Navigator.prototype.connection;
  delete Element.prototype.requestFullscreen;
});
// a page that dies says why (memory, or a fault of the page's own)
const whole = await browser.newBrowserCDPSession();
await whole.send('Target.setDiscoverTargets', { discover: true });
whole.on('Target.targetCrashed', (e) => console.log(`   the browser's reason: ${e.status} ${e.errorCode}`));
/** The site's own way back, which it puts over the page's bottom-left corner (not part of the game). */
const BACK_CSS = `.j4-back{position:fixed;bottom:14px;left:14px;z-index:2147483000;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 11px 0 9px;border-radius:15px;border:1px solid rgba(140,150,160,.34);background:rgba(18,20,22,.82);color:#e6e3db;font:11.5px ui-monospace,monospace;letter-spacing:.7px;text-transform:uppercase;text-decoration:none;opacity:.62}
.j4-back svg{width:13px;height:13px}
@media (max-width:640px){.j4-back{gap:0;padding:0;width:30px;justify-content:center}.j4-back span{display:none}}`;
await ctx.addInitScript((css) => {
  addEventListener('DOMContentLoaded', () => {
    if (location.pathname.indexOf('/casino') !== 0) return;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const a = document.createElement('a');
    a.className = 'j4-back';
    a.href = '/';
    a.setAttribute('aria-label', 'J4den');
    a.innerHTML = '<svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>J4den</span>';
    document.body.append(a);
  });
}, BACK_CSS);
const page = await ctx.newPage();
page.setDefaultTimeout(20_000);
const cdp = await ctx.newCDPSession(page);
if (d.insets) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: d.insets });
let found = 0;
const say = (s) => console.log(s);
page.on('pageerror', (e) => (found++, say(`PAGE ERROR ${e.message.slice(0, 200)}`)));
page.on('crash', () => (say('PAGE CRASHED'), setTimeout(() => browser.close().finally(() => process.exit(2)), 400)));

/** Everything wrong with what's on the screen now. */
const look = () =>
  page.evaluate((insets) => {
    const W = innerWidth;
    const H = innerHeight;
    const out = [];
    const name = (e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
    const shown = (e) => {
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const r = e.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    /** The nearest box that scrolls or clips it. */
    const clip = (e) => {
      let r = { left: -1e4, top: -1e4, right: 1e4, bottom: 1e4 };
      let scrolls = false;
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) {
          const b = p.getBoundingClientRect();
          r = { left: Math.max(r.left, b.left), top: Math.max(r.top, b.top), right: Math.min(r.right, b.right), bottom: Math.min(r.bottom, b.bottom) };
          if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) scrolls = true;
        }
        if (s.position === 'fixed') break;
      }
      return { ...r, scrolls };
    };
    const scrims = [...document.querySelectorAll('.scrim, .sheet-scrim, .hud-more-scrim, .palette-scrim, .emo-scrim, .editor, .boutique')].filter(shown);
    const top = scrims.at(-1);
    const roots = top ? [top] : [document.body];
    const seen = new Set();
    for (const root of roots) {
      for (const e of root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=radio], [role=tab], [role=switch]')) {
        if (seen.has(e) || !shown(e) || getComputedStyle(e).pointerEvents === 'none') continue;
        seen.add(e);
        const r = e.getBoundingClientRect();
        const c = clip(e);
        const box = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) };
        const seenShare = Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top) / (r.width * r.height);
        if (seenShare < 0.98) {
          if (!c.scrolls) out.push(`CLIPPED ${name(e)} ${Math.round(seenShare * 100)}% shows`);
          if (seenShare < 0.6) continue;
        }
        if (e.classList.contains('j4-back')) continue; // the site's
        if (box.left < -1 || box.top < -1 || box.right > W + 1 || box.bottom > H + 1) {
          out.push(`OFF SCREEN ${name(e)} at ${[box.left, box.top, box.right, box.bottom].map(Math.round)}`);
          continue;
        }
        const notch = [box.left < (insets.left ?? 0) - 1, box.top < (insets.top ?? 0) - 1, box.right > W - (insets.right ?? 0) + 1, box.bottom > H - (insets.bottom ?? 0) + 1];
        if (notch.some(Boolean)) out.push(`UNDER THE NOTCH ${name(e)} at ${[box.left, box.top, box.right, box.bottom].map(Math.round)}`);
        const pts = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]];
        const hits = pts.map(([x, y]) => document.elementFromPoint(box.left + (box.right - box.left) * x, box.top + (box.bottom - box.top) * y));
        const label = e.closest('label') ?? (e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : null);
        const wrong = hits.filter((h) => !(h && (h === e || e.contains(h) || h.contains(e) && h.closest('button, a, label, .fixed') === e.closest('button, a, label, .fixed') || label?.contains(h))));
        if (wrong.length) out.push(`COVERED ${name(e)} (${wrong.length} of 5) by ${wrong[0] ? name(wrong[0]) : 'nothing'}`);
        // Safari zooms the whole page in on a field whose letters are under 16 px, and leaves it there
        if (e.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select') && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(`ZOOMS THE PAGE ${name(e)} ${getComputedStyle(e).fontSize}`);
        if (Math.min(r.width, r.height) < 30 && !/range|checkbox|radio/.test(e.type ?? '') && getComputedStyle(e).display !== 'inline') out.push(`SMALL ${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      // words: past their button or card, past the edge of the screen, or cut
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const said = new Set();
      while (walk.nextNode()) {
        const t = walk.currentNode;
        const e = t.parentElement;
        if (!t.data.trim() || !e || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(e.tagName) || !shown(e)) continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        const r = range.getBoundingClientRect();
        if (r.width < 2) continue;
        const style = getComputedStyle(e);
        if (style.clipPath !== 'none' || r.width <= 1) continue;
        const holder = e.closest('button, [role=radio], [role=tab], a, .plate, .he-plate, td, th') ?? e;
        const h = holder.getBoundingClientRect();
        const c = clip(e);
        if (c.bottom - c.top < 2 || r.bottom < c.top || r.top > c.bottom || r.left >= c.right || r.right <= c.left) continue;
        const key = name(holder) + t.data.trim().slice(0, 16);
        if (said.has(key)) continue;
        if (r.left < h.left - 1.5 || r.right > h.right + 1.5) {
          const ell = style.textOverflow === 'ellipsis' && style.overflowX !== 'visible';
          said.add(key);
          out.push(`${ell ? 'SHORTENED' : 'SPILLS'} ${name(holder)}: "${t.data.trim().slice(0, 40)}"`);
        } else if ((r.left < -1 || r.right > W + 1) && !c.scrolls) {
          said.add(key);
          out.push(`WORDS OFF SCREEN ${name(holder)}: "${t.data.trim().slice(0, 40)}"`);
        }
      }
    }
    // the page itself must never scroll sideways
    if (document.documentElement.scrollWidth > W + 1) out.push(`PAGE WIDER THAN THE SCREEN ${document.documentElement.scrollWidth}`);
    return out;
  }, d.insets ?? {});

let n = 0;
async function check(step) {
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${which}-${part.replace(/[:/]/g, '')}-${String(++n).padStart(2, '0')}-${step.replace(/[^\w-]+/g, '-').slice(0, 30)}.png` }).catch(() => {});
  // forty tiles all too small are one thing to fix: the first of each kind, and how many
  const kinds = new Map();
  for (const b of await look()) {
    const k = b.replace(/".*?"/g, '').replace(/[\d.,×$%]+/g, '#');
    kinds.set(k, [kinds.get(k)?.[0] ?? b, (kinds.get(k)?.[1] ?? 0) + 1]);
  }
  const bad = [...kinds.values()].map(([b, n]) => (n > 1 ? `${b}  (and ${n - 1} more like it)` : b));
  found += bad.length;
  say(`${bad.length ? '--' : 'ok'} ${which} ${step}`);
  for (const b of bad) say(`     ${b}`);
}

const seen = (sel, timeout) => page.locator(sel).first().waitFor({ state: 'visible', timeout }).then(() => true, () => false);
const count = (sel) => page.locator(sel).count();

await page.goto(`http://localhost:${port}/casino/`);
await page.waitForSelector('.name-input', { timeout: 60_000 });
await page.waitForTimeout(1200);
if (part === 'first') await check('login');
await page.fill('.name-input', (process.env.WHO ?? "") + `fit_${which}_${part.replace(/\W/g, '').slice(0, 6)}`);
await page.fill('.pass-input', 'casino-dev');
await page.tap('.enter-btn');
await page.waitForSelector('.menu-item, .editor-panel', { timeout: 60_000 });
await page.waitForTimeout(1500);
if (await count('.editor-panel')) {
  for (let k = 0; k < 12 && !(await count('.hud, .menu-item')); k++) {
    if (part === 'first' && k < 3) await check(`look-${k + 1}`);
    await page.locator('.editor-panel .ed-buttons .btn.primary').first().tap().catch(() => {});
    await page.waitForTimeout(700);
  }
}
if (await count('.menu-item')) {
  if (part === 'first') await check('menu');
  await page.locator('.menu-item').first().tap();
}
await page.waitForSelector('.hud', { timeout: 60_000 });
await page.waitForTimeout(2500);
await page.evaluate(() => window.casino.app.escape());
await page.waitForTimeout(600);
if (await count('.menu-item')) await page.locator('.menu-item').first().tap();
if (part === 'first') await check('floor');

if (part.startsWith('games')) {
  const [i, of] = (part.split(':')[1] ?? '0/1').split('/').map(Number);
  let ids = await page.evaluate(() => {
    const seen = new Set();
    const out = [];
    for (const s of window.casino.world.stations) {
      const key = s.game === 'slots' ? `slots-${s.variant}` : s.game;
      if (!seen.has(key)) out.push([key, s.id]);
      seen.add(key);
    }
    return out;
  });
  ids = wanted ? ids.filter(([k]) => wanted.includes(k) || (wanted.includes("slots") && k.startsWith("slots-"))) : ids.filter((_, k) => k % of === i);
  for (const [key, id] of ids) {
    await page.evaluate((id) => {
      const w = window.casino.world;
      w.teleport(0, 12.8, Math.PI);
      w.enter(w.stations.find((s) => s.id === id));
    }, id);
    await page.waitForFunction(() => !!(document.querySelector('.lobby-choice, .modal input[type=number]') || window.casino.app.table?.session.view)).catch(() => say(`   ${key}: nothing opened`));
    await page.waitForTimeout(500);
    if (await count('.lobby-choice')) {
      await check(`${key}-table-choice`);
      await page.locator('.lobby-choice').first().tap();
    }
    if (await seen('.modal input[type=number]', 6000)) {
      await page.waitForTimeout(350);
      if (key === 'blackjack' || key === 'holdem') await check(`${key}-buy-in`);
      await page.locator('.modal .btn.primary').first().tap();
    }
    await page.waitForFunction(() => !!window.casino.app.table?.session.view).catch(() => say(`   ${key}: not seated`));
    await page.waitForTimeout(key === 'holdem' ? 5000 : 2600);
    await check(key);
    if (key === 'holdem') {
      await page.locator('.he-bar.he-live').waitFor({ state: 'visible', timeout: 30000 }).catch(() => say('   holdem: my turn never came'));
      await page.waitForTimeout(1800);
      await check('holdem-turn');
    }
    await page.evaluate(() => window.casino.app.escape());
    await page.waitForTimeout(400);
    if (await count('.modal .btn.primary')) await page.locator('.modal .btn.primary').first().tap().catch(() => {});
    await page.waitForFunction(() => !window.casino.app.table && !window.casino.world.seated).catch(() => say(`   ${key}: still seated`));
    await page.waitForTimeout(400);
  }
}

if (part.startsWith('sheets')) {
  // every tool in the HUD's More panel, which has them all, each opened as a thumb would
  const VEILS = '.scrim, .sheet-scrim, .hud-more-scrim, .palette-scrim, .emo-scrim';
  const shut = async () => {
    for (let k = 0; k < 5 && ((await page.locator(VEILS).locator('visible=true').count()) || !(await page.locator('.hud-more-btn').isVisible())); k++) {
      const x = page.locator('.x-btn, .map-close, [aria-label="Close"], [aria-label^="Close "], .photo-done').locator('visible=true').last();
      if (await x.count()) await x.tap({ timeout: 2500 }).catch(() => page.evaluate(() => window.casino.app.escape()));
      else await page.evaluate(() => { window.casino.app.escape(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); });
      await page.waitForTimeout(380);
    }
  };
  const more = async () => {
    await page.locator('.hud-more-btn').tap();
    await page.locator('.hud-more').waitFor({ state: 'visible' });
    await page.waitForTimeout(250);
  };
  const [i, of] = (part.split(':')[1] ?? '0/1').split('/').map(Number);
  await more();
  if (i === 0) await check('more');
  const names = await page.$$eval('.hud-more-row', (x) => x.filter((e) => e.checkVisibility() && !e.disabled).map((e) => e.querySelector('.hud-more-name')?.textContent.trim() ?? e.textContent.trim()));
  await shut();
  const list = names.filter((x) => !/^(mute|unmute|leave|log ?out|sign out|full ?screen|tips)/i.test(x) && (!wanted || wanted.some((w) => x.toLowerCase().includes(w.toLowerCase())))).filter((_, k) => k % of === i);
  say(`   ${names.join(' | ')}`);
  for (const name of list) {
    await more();
    const row = page.locator('.hud-more-row').filter({ has: page.locator('.hud-more-name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).first();
    await row.scrollIntoViewIfNeeded();
    await row.tap().catch((e) => (found++, say(`-- can't open ${name}: ${e.message.split('\n')[0]}`)));
    await page.waitForTimeout(1300);
    await check(`sheet ${name}`);
    const tabs = await page.locator('.sheet [role=tab]').locator('visible=true').count();
    for (let k = 1; k < Math.min(tabs, 7); k++) {
      await page.locator('.sheet [role=tab]').locator('visible=true').nth(k).tap({ timeout: 2500 }).catch(() => {});
      await page.waitForTimeout(450);
      await check(`sheet ${name} tab ${k + 1}`);
    }
    await shut();
    if (!(await count('.hud'))) break;
  }
  if (i === 0 && (await count('.chat-dock'))) {
    await page.locator('.chat-dock').first().tap().catch(() => {});
    await page.waitForTimeout(800);
    await check('chat');
  }
}
say(`${which} ${part}: ${found} things to look at`);
await browser.close();
process.exit(found ? 1 : 0);
