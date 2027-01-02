#!/usr/bin/env node
// Every face up close, looking at you: in the look editor's dressing room and out on the floor,
// drawn on the machine's own GPU, so two builds of the people can be laid side by side. Usage:
//   node scripts/e2e/faces-look.mjs [port] [out dir] [heads, e.g. m-suit f-dress; all without any]
//   QUALITY=high|low (high), PLACE=room,lobby,pit, TURN=0 (degrees the person is turned), AIM=0 (metres up from the nose),
//   DIST=0.62 (metres from the camera), SKIN=2, HAIR=#2b1d14, SIZE=400x480, MOTION=0

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [port = '5173', out = 'dist/faces', ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ALL = ['m-suit', 'm-casual', 'm-hoodie', 'm-punk', 'm-beach', 'm-bald', 'm-fade', 'm-crop', 'm-wave', 'm-beard', 'f-dress', 'f-smart', 'f-punk', 'f-tail', 'f-long', 'f-updo', 'f-bob'];
const heads = only.length ? only : ALL;
const [width, height] = (process.env.SIZE ?? '400x480').split('x').map(Number);
const places = (process.env.PLACE ?? 'room,lobby').split(',');
const turn = (Number(process.env.TURN ?? 0) * Math.PI) / 180;
const angle = { win32: 'd3d11', darwin: 'metal' }[process.platform] ?? 'gl';
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome', headless: true, args: [`--use-angle=${angle}`, '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const errors = new Set();
page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.add(m.text().slice(0, 400)));
page.on('pageerror', (e) => errors.add(String(e.stack ?? e).slice(0, 600)));
await page.goto(`http://localhost:${port}/casino/src/world/dev-floor.html?quality=${process.env.QUALITY ?? 'high'}&view=overview`, { timeout: 120_000 });
await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 120_000 });
await page.evaluate(async () => {
  const { dressingRoom } = await import('/casino/src/ui/editor/stage.ts');
  const { world, engine } = window.casino;
  const room = dressingRoom(engine.camera.position.clone().set(0, -60, 0));
  engine.scene.add(room.group);
  document.getElementById('ui').style.display = 'none';
  document.getElementById('labels').style.display = 'none';
  const V = engine.camera.position.constructor;
  const f = { room, who: null, pos: new V(), at: new V(), factory: world.player.character.factory };
  window.__faces = f;
  engine.onFrame((dt) => {
    if (!f.who) return;
    f.factory.eye = f.pos.clone(); // (the floor writes its own camera's place into it)
    f.who.lookAt(f.pos);
    f.who.update(dt, engine.camera);
    engine.camera.position.copy(f.pos);
    engine.camera.lookAt(f.at);
    engine.camera.fov = 30;
    engine.camera.updateProjectionMatrix();
  });
});
const spots = { lobby: [0, 0, 24], pit: [0, 0, 6] };
for (const place of places) {
  for (const h of heads) {
    const [body, head] = h.split('-');
    await page.evaluate(
      async ({ place, body, head, spot, turn, dist, skin, hair, aim }) => {
        const f = window.__faces;
        const { engine, world, views } = window.casino;
        if (f.who) { f.who.root.removeFromParent(); f.who.dispose?.(); f.who = null; }
        const outfit = ['suit', 'casual', 'hoodie', 'punk', 'beach', 'dress', 'smart'].includes(head) && !(body === 'f' && !['dress', 'smart', 'punk'].includes(head)) ? head : `${body === 'f' ? 'smart' : 'suit'}@${head}`;
        const look = { v: 1, body, outfit, skin, hair, top: '#2b3a55', bottom: '#1f2430', shoes: '#111111' };
        await f.factory.load(look);
        const p = f.factory.create(look, '');
        p.setName('');
        p.setMotion(0);
        let base;
        if (place === 'room') {
          f.room.pivot.add(p.root);
          base = f.room.group.position.clone();
          base.y += 0.07;
        } else {
          engine.scene.add(p.root);
          base = new f.pos.constructor(...(views[place] ? [views[place].at[0], 0, views[place].at[2]] : spot));
          if (place === 'lobby') base.set(views.lobby.pos[0], 0, views.lobby.pos[2] - 3);
          p.root.position.copy(base);
        }
        p.root.rotation.y = turn;
        const y = base.y + (body === 'f' ? 1.57 : 1.645) + aim;
        f.at.set(base.x, y - 0.01, base.z + 0.02);
        f.pos.set(base.x, y + 0.02, base.z + 0.1 + dist);
        f.who = p;
      },
      { place, body, head, spot: spots[place] ?? [0, 0, 0], turn, dist: Number(process.env.DIST ?? 0.62), skin: Number(process.env.SKIN ?? 2), hair: process.env.HAIR ?? '#2b1d14', aim: Number(process.env.AIM ?? 0) },
    );
    await page.waitForTimeout(Number(process.env.SETTLE ?? 900));
    await page.screenshot({ path: `${out}/${place}-${h}.png` });
  }
}
if (errors.size) console.log([...errors].join('\n---\n'));
await browser.close();
console.log(`${heads.length * places.length} faces in ${out}`);
