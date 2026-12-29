#!/usr/bin/env node
// Private messages with two players in two browser contexts, through the game proper: A on a
// computer, B on a phone. From the list of who's online and from a name's menu in the chat; the
// peek, the count and the conversation on the other side; Enter, Esc and what is half typed
// staying with its conversation; do not disturb; a block both ways; and what waits for someone
// who is out. Screenshots of each step go to <outDir>.
// Usage: node scripts/e2e/dm.mjs [port] [outDir]   (PORT_BASE=<port> npm run dev first)
// On a busy machine: BOOT_MS (loading the floor, default 5 min) and STEP_MS (the least any wait allows).

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = '/tmp/casino-dm'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// Fixed names so reruns log back in: the API allows only a few new accounts per hour from one address.
const tag = process.env.TAG ?? 'e2e';
/** This run's words, told apart from what earlier runs of the same two players left behind. */
const run = Date.now().toString(36).slice(-4);
const errors = [];
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);
const check = (ok, what) => {
  if (!ok) errors.push(`check failed: ${what}`);
  log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (ms) => ({ timeout: Math.max(ms, Number(process.env.STEP_MS ?? 0)) });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function enter(page, name) {
  await page.waitForSelector('.name-input, .menu-item', { timeout: Number(process.env.BOOT_MS ?? 300_000) });
  if (name && (await page.$('.name-input'))) {
    await page.fill('.name-input', name);
    if (await page.$('.pass-input')) await page.fill('.pass-input', 'casino-dev');
    await page.click('.enter-btn');
  }
  await page.waitForSelector('.menu-item, .editor-panel.guided', T(20_000));
  if (await page.$('.editor-panel.guided')) {
    // a new name picks a look first, step by step, and walks straight in
    for (let i = 0; i < 3; i++) {
      await page.click('.editor-panel .ed-buttons .btn.primary');
      await wait(500);
    }
  } else await page.click('.menu-item >> nth=0');
  await page.waitForSelector('.hud', T(20_000));
  await page.waitForSelector('.chat-dock', T(10_000));
  // Drag to look: a floor holding the mouse would take every click meant for the chat.
  await page.evaluate(() => window.casino.world.setMouse({ capture: false }));
  // the day's first visit opens the bonus over the floor
  if (await page.waitForSelector('.daily-sheet', { timeout: 2_500 }).catch(() => null)) {
    await wait(400);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.sheet-scrim', { state: 'detached', timeout: 5_000 }).catch(() => {});
  }
}

async function player(name, options) {
  const ctx = await browser.newContext(options);
  await ctx.addInitScript((q) => {
    if (!location.host) return; // the blank page A leaves for
    localStorage.setItem('casino.quality', q);
    localStorage.setItem('casino.invites.dnd', '0');
    localStorage.removeItem('casino.chat.open');
    localStorage.removeItem('casino.chat.muted');
  }, process.env.QUALITY ?? 'low');
  const page = await ctx.newPage();
  page.setDefaultTimeout(Math.max(8_000, Number(process.env.STEP_MS ?? 0)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  await page.goto(`http://localhost:${port}/casino/`);
  await enter(page, name);
  const id = await page.evaluate(() => window.casino.session.profile.id);
  return { page, name, id, touch: !!options.hasTouch };
}

const shot = (p, file) => p.page.screenshot({ path: `${out}/${file}.png` });
const texts = (p, sel) => p.page.$$eval(sel, (els) => els.map((e) => e.textContent));
const press = (p, sel) => (p.touch ? p.page.tap(sel) : p.page.click(sel));
const thread = (p) => texts(p, '.dm-thread .dm-line .chat-text');
const heard = (p, text) => p.page.waitForFunction((t) => [...document.querySelectorAll('.dm-thread .dm-line .chat-text')].some((e) => e.textContent === t), text, T(6_000)).then(() => true, () => false);
const pose = (p) => p.page.evaluate(() => window.casino.world.player.state());
const hasFocus = (p, sel) => p.page.evaluate((s) => !!document.activeElement?.matches(s), sel);
/** What of the panel's controls sticks out of the screen or of its own box, and any two that overlap in its head. */
const misfits = (p) =>
  p.page.evaluate(() => {
    const bad = [];
    const box = document.querySelector('.chat-box').getBoundingClientRect();
    if (box.top < 0 || box.left < 0 || box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) bad.push(`box ${JSON.stringify(box)}`);
    const seen = [...document.querySelectorAll('.chat-head button, .chat-head a, .dm-head button')].filter((e) => e.getClientRects().length);
    const rects = seen.map((e) => [e.className, e.getBoundingClientRect()]);
    for (const [c, r] of rects) if (r.left < box.left - 0.5 || r.right > box.right + 0.5) bad.push(`${c} out of the box`);
    rects.forEach(([c, r], i) => rects.slice(i + 1).forEach(([d, q]) => r.left < q.right - 0.5 && q.left < r.right - 0.5 && r.top < q.bottom - 0.5 && q.top < r.bottom - 0.5 && bad.push(`${c} over ${d}`)));
    return bad;
  });

try {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  const [a, b] = await Promise.all([player(`dm_al_${tag}`, { viewport: { width: 1280, height: 800 } }), player(`dm_bo_${tag}`, phone)]);
  log(`logged in ${a.name} (${a.id}) and ${b.name} (${b.id})`);
  await a.page.waitForFunction((id) => window.casino.app.link?.players.has(id), b.id, T(15_000));
  // (an earlier run may have stopped with the block still on)
  await a.page.evaluate((id) => window.casino.app.chat.panel.block(id, false), b.id);

  // --- from the list of who's online ----------------------------------------------------------------
  await a.page.click('.hud-online');
  const row = a.page.locator('.online-row', { hasText: b.name });
  await row.waitFor();
  await row.locator('.online-more').click();
  check((await texts(a, '.chat-menu .chat-menu-item')).join() === 'Block,Report', 'the online list has a menu with block and report');
  await wait(250);
  await shot(a, '1-online-list');
  await a.page.keyboard.press('Escape');
  check(!(await a.page.$('.chat-menu')) && (await a.page.isVisible('.online-sheet')), 'Esc puts away the menu and not the list');
  await row.locator('.online-act', { hasText: 'Message' }).click();
  await a.page.waitForSelector('.dm-head:not([hidden])');
  check((await a.page.textContent('.dm-head .dm-who')) === b.name && (await hasFocus(a, '.chat-input')), 'Message opens the conversation, ready to type');
  const first = `are you up for blackjack? ${run}`;
  let p0 = await pose(a);
  await a.page.keyboard.type(first);
  await a.page.keyboard.press('Enter');
  check(await heard(a, first), 'the line shows on your own side');
  let p1 = await pose(a);
  check(Math.hypot(p0.x - p1.x, p0.z - p1.z) < 0.02 && (await hasFocus(a, '.chat-input')), 'typing walks nowhere, and the line stays up for the next one');

  // --- the other side, on a phone -----------------------------------------------------------------------
  await b.page.waitForSelector('.chat-peek.dm', T(5_000));
  const peek = await b.page.textContent('.chat-peek.dm');
  await shot(b, '2-peek-phone');
  check(peek === `Private${a.name}${first}` && (await b.page.isVisible('.chat-dock .chat-badge')), 'it peeks in on the phone, with a count');
  check(!(await texts(b, '#chat-list-floor')).join().includes(first) && !(await texts(a, '#chat-list-floor')).join().includes(first), 'nothing of it is in the public chat');
  await b.page.tap('.chat-peek.dm');
  check(await heard(b, first), 'a tap on it opens the conversation');
  await b.page.fill('.chat-input', `yes, two minutes ${run}`);
  await wait(300);
  await shot(b, '3-thread-phone');
  check((await misfits(b)).length === 0, `it fits a phone upright ${await misfits(b)}`);
  await b.page.tap('.chat-send');
  check(await heard(a, `yes, two minutes ${run}`), 'the answer arrives in the open conversation');
  check(await a.page.isHidden('#chat-tab-dm .chat-badge'), 'and is read as it comes');
  await wait(300);
  await shot(a, '4-thread');

  // --- Esc, and what is half typed ------------------------------------------------------------------------
  await a.page.keyboard.type('only for you');
  await a.page.keyboard.press('Escape');
  check((await a.page.isVisible('.dm-list .dm-row')) && (await a.page.isHidden('.chat-line-in')) && (await hasFocus(a, `.dm-row[data-id="${b.id}"]`)), 'Esc goes back to the list, on that row');
  await wait(200);
  await shot(a, '5-list');
  await a.page.click('#chat-tab-floor');
  check((await a.page.inputValue('.chat-input')) === '', 'what was typed to one player does not follow into the room');
  await a.page.click('#chat-tab-dm');
  await a.page.click(`.dm-row[data-id="${b.id}"]`);
  check((await a.page.inputValue('.chat-input')) === 'only for you', 'and is still there in the conversation');
  await a.page.fill('.chat-input', '');
  await a.page.keyboard.press('Escape');
  await a.page.keyboard.press('Escape');
  await wait(200);
  check((await a.page.isHidden('.chat-box')) && !(await a.page.$('.hud-more-scrim, .sheet-scrim')), 'Esc again closes the panel and nothing else');
  p0 = await pose(a);
  await a.page.keyboard.down('KeyW');
  await wait(500);
  await a.page.keyboard.up('KeyW');
  p1 = await pose(a);
  check(Math.hypot(p0.x - p1.x, p0.z - p1.z) > 0.2, 'and W walks again');

  // --- a name in the chat ---------------------------------------------------------------------------------
  await b.page.tap('.dm-back');
  await b.page.waitForSelector('.dm-list .dm-row');
  await wait(250);
  await shot(b, '6-list-phone');
  await b.page.tap('#chat-tab-floor');
  await b.page.fill('.chat-input', `evening all ${run}`);
  await b.page.tap('.chat-send');
  await a.page.keyboard.press('t');
  // T types to the conversation that was open last or, from the list, to the room
  check((await a.page.getAttribute('#chat-tab-floor', 'aria-selected')) === 'true', 'T from the list of messages types to the room');
  const said = a.page.locator('#chat-list-floor .chat-line', { hasText: `evening all ${run}` });
  await said.waitFor(T(5_000));
  await said.locator('xpath=self::*').locator('.chat-name').evaluate((n) => {
    // (run on under one name, only the first of a run shows it)
    let p = n.closest('.chat-line');
    while (p.classList.contains('cont')) p = p.previousElementSibling;
    p.querySelector('.chat-name').id = 'the-name';
  });
  await a.page.click('#the-name');
  check((await texts(a, '.chat-menu .chat-menu-item')).join() === 'Reply,Message privately,Block,Report', 'a name in the chat opens its menu');
  await wait(200);
  await shot(a, '7-name-menu');
  await a.page.keyboard.press('Enter');
  check((await a.page.inputValue('.chat-input')) === `@${b.name} ` && (await hasFocus(a, '.chat-input')), 'Reply puts the name in the line, as a click did');
  await a.page.fill('.chat-input', '');
  await a.page.click('#the-name');
  await a.page.click('.chat-menu-item:has-text("Message privately")');
  check((await a.page.textContent('.dm-head .dm-who')) === b.name && (await a.page.getAttribute('.chat-input', 'placeholder')) === `Message ${b.name}`, 'and Message privately the conversation');

  await b.page.tap('.hud-online');
  await b.page.waitForSelector('.online-row .online-more');
  await wait(400);
  await shot(b, '7-online-list-phone');
  check(
    await b.page.$$eval('.online-row', (rows) => rows.every((r) => [...r.querySelectorAll('.online-name, .online-act, .online-more')].every((e) => e.getBoundingClientRect().right <= r.getBoundingClientRect().right + 1 && e.scrollWidth <= e.clientWidth + 1))),
    'the list of who’s online fits a phone with its buttons',
  );
  await b.page.keyboard.press('Escape');
  await b.page.waitForSelector('.online-sheet', { state: 'detached' });

  // --- a phone on its side ----------------------------------------------------------------------------------
  await b.page.setViewportSize({ width: 844, height: 390 });
  await wait(300);
  // (a line said to the room put its box away)
  await b.page.tap('.chat-dock');
  await b.page.tap('#chat-tab-dm');
  await wait(500);
  await shot(b, '8-list-sideways');
  await b.page.tap(`.dm-row[data-id="${a.id}"]`);
  await wait(500);
  await shot(b, '9-thread-sideways');
  check((await misfits(b)).length === 0, `it fits a phone on its side ${await misfits(b)}`);
  await b.page.setViewportSize({ width: 390, height: 844 });

  // --- a block ------------------------------------------------------------------------------------------------
  await a.page.click('.dm-more');
  await a.page.click('.chat-menu-item:has-text("Block")');
  await a.page.waitForFunction(() => document.querySelector('.dm-state').textContent === 'Blocked');
  check((await a.page.isDisabled('.chat-input')) && (await said.isHidden()), 'a block shuts the line and hides what they say in the room');
  await wait(200);
  await shot(a, '10-blocked');
  const unheard = `are you there? ${run}`;
  await b.page.fill('.chat-input', unheard);
  await b.page.tap('.chat-send');
  await b.page.waitForSelector('.dm-thread .chat-sys');
  check((await b.page.textContent('.dm-thread .chat-sys')) === "That message can't be delivered." && (await b.page.inputValue('.chat-input')) === unheard, 'the other side hears only that it can’t be delivered, and keeps the words');
  await wait(200);
  await shot(b, '11-undelivered-phone');
  check(!(await thread(a)).includes(unheard) && !(await thread(b)).includes(unheard), 'and nothing went through');
  await a.page.click('.dm-back');
  await a.page.click('.dm-unblock');
  await a.page.waitForSelector(`.dm-row[data-id="${b.id}"]`);
  check(await said.evaluate((e) => !e.hidden), 'Unblock in the list brings both back');

  // --- do not disturb, then out altogether ---------------------------------------------------------------------
  await a.page.evaluate(() => window.casino.app.chat.setVisible(false));
  await a.page.evaluate(() => window.casino.app.chat.setVisible(true));
  await a.page.click('.chat-close');
  p0 = await pose(a);
  await a.page.keyboard.down('KeyS');
  await wait(500);
  await a.page.keyboard.up('KeyS');
  p1 = await pose(a);
  check(Math.hypot(p0.x - p1.x, p0.z - p1.z) > 0.2, 'closed from the list, the keys walk again');
  await a.page.evaluate(() => localStorage.setItem('casino.invites.dnd', '1'));
  await b.page.tap('.chat-send');
  await a.page.waitForFunction(() => !document.querySelector('.chat-dock .chat-badge').hidden, null, T(5_000));
  check(!(await a.page.$('.chat-peek.dm')), 'with do not disturb on, a message only counts');
  await a.page.goto('about:blank');
  await b.page.waitForFunction(() => document.querySelector('.dm-state').textContent === 'Not here now', null, T(10_000));
  await b.page.fill('.chat-input', `see you tomorrow ${run}`);
  await b.page.tap('.chat-send');
  await heard(b, `see you tomorrow ${run}`);
  await a.page.goto(`http://localhost:${port}/casino/`);
  await enter(a.page, a.name);
  await a.page.waitForFunction(() => !document.querySelector('.chat-dock .chat-badge').hidden, null, T(8_000)).catch(() => {});
  await a.page.click('.chat-dock');
  check((await a.page.textContent('#chat-tab-dm .chat-badge')) === '2', 'what came while away is counted');
  await a.page.click('#chat-tab-dm');
  check((await a.page.textContent(`.dm-row[data-id="${b.id}"]`)).includes(`see you tomorrow ${run}`), 'with its last line in the list');
  await a.page.click(`.dm-row[data-id="${b.id}"]`);
  check((await heard(a, first)) && (await heard(a, `see you tomorrow ${run}`)), 'and the whole conversation when opened');
  check(await a.page.isHidden('#chat-tab-dm .chat-badge'), 'which reads it');
  await wait(300);
  await shot(a, '12-after-away');
} catch (err) {
  errors.push(String(err?.stack ?? err));
  for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${out}/failed-${i}.png` }).catch(() => {});
}
await browser.close();
console.log(JSON.stringify({ errors }, null, 1));
process.exit(errors.length ? 1 : 0);
