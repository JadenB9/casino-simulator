#!/usr/bin/env node
// Headless checks for the v3 floor. Usage:
//   node scripts/e2e/world3.mjs [port] [out dir] [checks...]
//   checks: shots calls layout lod (dev floor, Vite only); lock onboard (the game proper, needs
//   the worker too: PORT_BASE=<port> npm run dev). Default: all.
// calls sweeps the busiest camera poses on the floor with the big-win sign and meter up (the
// feed dev page) and fails past CALL_LIMIT (235: room under 250 for the dealers).
// SHOTS=pit,poker limits the fixed views. GPU=1 renders on the machine's GPU (Metal) for real
// frame times; otherwise SwiftShader. Runs Chrome's new headless mode (channel 'chromium'): the
// headless shell refuses Pointer Lock.

import { chromium } from 'playwright';
import './alone.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const [port = '5930', out = '/tmp/world3', ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const all = ['shots', 'calls', 'layout', 'lod', 'lock', 'onboard', 'bloom', 'read'];
const checks = wanted.length ? wanted : all;
const gpu = process.env.GPU === '1';
const args = gpu ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chromium', args });
const floorUrl = `http://localhost:${port}/casino/src/world/dev-floor.html`;
let failed = 0;
const fail = (what) => {
  failed++;
  console.log(`FAIL ${what}`);
};

function watch(page) {
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && !m.location()?.url?.endsWith('/favicon.ico') && errors.push(`${m.text()} ${m.location()?.url ?? ''}`.trim()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(`${r.status()} ${r.url()}`));
  return errors;
}

async function openFloor(query, url = floorUrl) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const errors = watch(page);
  await page.goto(`${url}?${query}`, { timeout: 300000 });
  await page.waitForFunction(() => document.getElementById('boot')?.classList.contains('done'), null, { timeout: 600000 });
  return { page, errors };
}

/**
 * Draw calls over a few frames (the most seen) and the engine's frame time. Polled on a timer, not
 * on animation frames: under a heavy software renderer a frame can take seconds.
 */
async function stats(page) {
  const run = page.evaluate(async () => {
    const c = window.casino;
    const first = c.engine.renderer.info.render.frame;
    let calls = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 60000) {
      await new Promise((r) => setTimeout(r, 250));
      calls = Math.max(calls, c.world.stats().calls);
      if (c.engine.renderer.info.render.frame - first >= 3 && performance.now() - t0 >= 1500) break;
    }
    const s = c.world.stats();
    return { calls: s.calls, maxCalls: calls, triangles: s.triangles, frameMs: +c.engine.frameMs().toFixed(1) };
  });
  return Promise.race([run, new Promise((r) => setTimeout(() => r({ calls: -1, maxCalls: -1, triangles: 0, frameMs: -1, timeout: true }), 180000))]);
}

/** Hold the camera at a pose (the player stands aside). */
function camera(page, pos, at) {
  return page.evaluate(
    ([pos, at]) => {
      const { world, engine } = window.casino;
      world.player.setEnabled(false);
      world.player.character.root.visible = false;
      window.__cam?.();
      window.__cam = engine.onFrame(() => {
        engine.camera.position.set(...pos);
        engine.camera.lookAt(...at);
      });
    },
    [pos, at],
  );
}

// --- fixed views --------------------------------------------------------------------------------
// Named views of the dev floor, plus hand-placed cameras: the poker room from across the floor
// (its tables are stand-ins there), the rows of the pit from the staff side, the bar's stools.
// (v5: the building's rooms; world4.mjs shoots every room from its doorway and inside)
const CAMS = {
  pokerfar: { pos: [11, 2.2, -12.4], at: [20, 0.6, -25] },
  pokernear: { pos: [12.6, 1.9, -21], at: [16, 0.7, -25] },
  staff: { pos: [-8.6, 1.7, -12.5], at: [6, 0.8, -12.5] },
  rows: { pos: [-11, 1.8, -7.4], at: [0, 0.8, -12] },
  stools: { pos: [24.5, 1.4, 1.2], at: [27, 0.7, -6] },
  marble: { pos: [0, 1.7, 14.6], at: [0, 0.2, 9] },
  bigsixside: { pos: [-7.4, 2.2, -0.2], at: [-12.4, 1.5, -1.8] },
  cashierq: { pos: [-9, 1.8, 9.6], at: [-12, 1, 4.5] },
  lounge: { pos: [21, 1.6, 5], at: [26, 0.6, 10] },
};
if (checks.includes('shots')) {
  const only = process.env.SHOTS?.split(',');
  const quality = process.env.QUALITY ?? 'high';
  const views = ['overview', 'pit', 'poker', 'bar', 'slots', 'cashier', 'lounge', 'bigsix', ...Object.keys(CAMS)].filter((v) => !only || only.includes(v));
  for (const view of views) {
    const cam = CAMS[view];
    const { page, errors } = await openFloor(`quality=${quality}&stats=1${cam ? '' : `&view=${view}`}`);
    if (cam) await camera(page, cam.pos, cam.at);
    await page.waitForTimeout(1500);
    const s = await stats(page);
    const file = `${out}/world3-${view}-${quality}.png`;
    await page.screenshot({ path: file });
    console.log(JSON.stringify({ check: 'shot', view, quality, file, ...s, errors: errors.slice(0, 3) }));
    if (s.maxCalls > 250) fail(`${view}/${quality}: ${s.maxCalls} draw calls`);
    if (errors.length) fail(`${view}/${quality}: ${errors[0]}`);
    await page.close();
  }
}

// --- draw calls at the busiest poses, the features' sign and meter up ------------------------------
const CALL_LIMIT = Number(process.env.CALL_LIMIT ?? 235);
if (checks.includes('calls')) {
  const quality = process.env.QUALITY ?? 'high';
  const { page, errors } = await openFloor(`quality=${quality}&stats=1&slots=sevens,neon,wild,diamonds,cherries,goldrush`, `http://localhost:${port}/casino/src/ui/feed/dev.html`);
  const poses = await page.evaluate(() => {
    const p = window.casino.world.plan;
    const m = window.casino.marqueeAt ?? { x: 0, z: (p.staff.z0 + p.staff.z1) / 2 };
    const t = window.casino.tallyAt ?? { x: p.pit.x0 - 3, z: (p.aisles[0].z0 + p.aisles[0].z1) / 2 };
    const mz = (p.staff.z0 + p.staff.z1) / 2;
    const out = [];
    // the north row's players looking south across the pit, and the south row's looking north
    for (const x of [-9, -6, -3, 0, 3, 6, 9]) out.push([`north${x}`, [m.x + x - 1.2, 1.7, p.staff.z0 - 3.4], [m.x + x, 3.3, mz]]);
    for (const x of [-9, -5, 0, 5, 9]) out.push([`south${x}`, [x + 1.2, 1.7, p.pit.z1 + 0.6], [x, 1.2, mz]]);
    out.push(['marquee', [m.x + 1.6, 1.7, p.staff.z1 + 3.6], [m.x, 3.3, m.z]]);
    out.push(['staffE', [p.staff.x0 + 0.5, 1.7, mz], [p.staff.x1, 0.8, mz]]);
    out.push(['staffW', [p.staff.x1 - 0.5, 1.7, mz], [p.staff.x0, 0.8, mz]]);
    // standing on the cross aisle, turning round
    const cz = (p.aisles[0].z0 + p.aisles[0].z1) / 2;
    for (const x of [-12, -6, 0, 6]) for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      out.push([`cross${x}@${k * 45}`, [x, 1.7, cz], [x + Math.sin(a) * 10, 1.1, cz - Math.cos(a) * 10]]);
    }
    out.push(['tally', [t.x + 2.2, 1.7, t.z + 6.2], [t.x, 2.85, t.z]]);
    out.push(['tallyback', [t.x - 1.4, 1.7, t.z - 5.0], [t.x, 2.85, t.z]]);
    out.push(['front', [0.6, 1.75, p.entrance.z0 - 1.6], [-1.6, 2.6, m.z]]);
    out.push(['slotsSE', [p.slotsZone.x1 - 3.1, 2.5, p.slotsZone.z1 - 0.7], [p.slotsZone.x0 + 3, 0.8, p.slotsZone.z0 + 2]]);
    out.push(['slotsN', [-22, 1.7, p.slotsZone.z0 + 1], [-22, 0.9, p.slotsZone.z1]]);
    out.push(['entrance', [0, 1.7, p.entrance.z0 + 1], [0, 1.2, p.pit.z0]]);
    out.push(['barN', [p.bar.front - 5, 1.7, p.bar.z0 + 1], [p.bar.front, 1, p.bar.z1]]);
    out.push(['poker', [p.pokerRoom.x0 + 0.5, 1.8, p.pokerRoom.z1 - 0.4], [p.pokerRoom.x1 - 1.5, 0.8, p.pokerRoom.z0 + 2.5]]);
    return out;
  });
  const results = [];
  for (const [name, pos, at] of poses) {
    const calls = await page.evaluate(async ([pos, at]) => {
      const { world, engine } = window.casino;
      world.player.setEnabled(false);
      world.player.character.root.visible = false;
      window.__cam?.();
      window.__cam = engine.onFrame(() => {
        engine.camera.position.set(...pos);
        engine.camera.lookAt(...at);
      });
      for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
      let max = 0;
      for (let i = 0; i < 4; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        max = Math.max(max, world.stats().calls);
      }
      return max;
    }, [pos, at]);
    results.push([name, calls]);
  }
  results.sort((a, b) => b[1] - a[1]);
  const worst = results[0];
  await page.evaluate(([pos, at]) => {
    const { engine } = window.casino;
    window.__cam?.();
    window.__cam = engine.onFrame(() => {
      engine.camera.position.set(...pos);
      engine.camera.lookAt(...at);
    });
  }, poses.find((p) => p[0] === worst[0]).slice(1));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/world3-calls-worst-${quality}.png` });
  // what the worst view's calls are made of: each group of the scene switched off in turn
  const parts = await page.evaluate(async () => {
    const { world, engine } = window.casino;
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const calls = async () => {
      for (let i = 0; i < 3; i++) await frame();
      return world.stats().calls;
    };
    const all = await calls();
    const out = { all };
    const floor = engine.scene.getObjectByName('floor');
    const groups = [...floor.children, ...engine.scene.children.filter((c) => c !== floor)];
    for (const g of groups) {
      if (!g.visible) continue;
      g.visible = false;
      const saved = all - (await calls());
      g.visible = true;
      if (saved > 0) out[g.name || g.type] = (out[g.name || g.type] ?? 0) + saved;
    }
    out.realStations = world.stations.filter((s) => s.model.visible).map((s) => s.id).join(',');
    return out;
  });
  console.log(JSON.stringify({ check: 'calls-worst', pose: worst[0], ...parts }));
  console.log(JSON.stringify({ check: 'calls', quality, worst, top: results.slice(0, 8).map(([n, c]) => `${n}:${c}`), all: results.length, errors: errors.slice(0, 3) }));
  const over = results.filter(([, c]) => c > CALL_LIMIT);
  if (over.length) fail(`calls over ${CALL_LIMIT}: ${over.map(([n, c]) => `${n} ${c}`).join(', ')}`);
  if (errors.length) fail(`calls: ${errors[0]}`);
  await page.close();
}

// --- clipping: the plan's own check, then the real geometry against the plan -----------------------
// Every prop's vertices must lie inside the solids the plan gives it (so checkLayout's answer is
// about the real models), and every station's model inside its footprint.
if (checks.includes('layout')) {
  const { page, errors } = await openFloor('quality=high&view=overview');
  const result = await page.evaluate(async () => {
    const L = await import('/casino/src/world/layout.ts');
    const { THREE, world, engine } = window.casino;
    const plan = world.plan;
    const TOL = 0.03;
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const inside = (s, x, y, z) => {
      let out = Math.max(0, s.y0 - y, y - s.y1);
      if (s.round) out = Math.max(out, Math.hypot(x - s.x, z - s.z) - s.w / 2);
      else {
        const c = Math.cos(s.yaw);
        const sn = Math.sin(s.yaw);
        const lx = (x - s.x) * c - (z - s.z) * sn;
        const lz = (x - s.x) * sn + (z - s.z) * c;
        out = Math.max(out, Math.abs(lx) - s.w / 2, Math.abs(lz) - s.d / 2);
      }
      return out;
    };
    const props = [];
    const kinds = { stool: /^stool-|-hightop-/, couch: /-couch-|-sofa-/, 'lamp-floor': /-lamp-/, palm: /^palm-|-banquette-/, 'plant-a': /^plant-/, 'plant-b': /^plant-/ };
    // every room drawn, so every prop is there to measure
    world.rooms?.showAll(true);
    engine.scene.updateMatrixWorld(true);
    engine.scene.traverse((o) => {
      const kind = o.name?.startsWith('prop:') ? o.name.slice(5) : null;
      if (!kind || !kinds[kind]) return;
      const meshes = o.children.filter((c) => c.isInstancedMesh);
      const n = meshes[0]?.count ?? 0;
      for (let i = 0; i < n; i++) {
        const pts = [];
        for (const mesh of meshes) {
          mesh.getMatrixAt(i, m);
          const pos = mesh.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 4000));
          for (let k = 0; k < pos.count; k += step) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m).applyMatrix4(mesh.matrixWorld);
            pts.push([v.x, v.y, v.z]);
          }
        }
        const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
        const cz = pts.reduce((a, p) => a + p[2], 0) / pts.length;
        // the solids of the thing this prop is: the group whose nearest member stands closest
        const cands = plan.solids.filter((s) => kinds[kind].test(s.id));
        let best = null;
        for (const s of cands) {
          const d = Math.hypot(s.x - cx, s.z - cz);
          if (!best || d < best.d) best = { s, d };
        }
        if (!best) {
          props.push(`${kind} #${i} has no solid in the plan`);
          continue;
        }
        const group = kind === 'couch' ? [best.s] : plan.solids.filter((s) => s.group === best.s.group);
        let worst = 0;
        let at = null;
        for (const [x, y, z] of pts) {
          const e = Math.min(...group.map((s) => inside(s, x, y, z)));
          if (e > worst) {
            worst = e;
            at = [x, y, z];
          }
        }
        if (worst > TOL) props.push(`${kind} #${i} (${best.s.group}) sticks out of its solid by ${worst.toFixed(2)} m at ${at.map((q) => q.toFixed(2)).join(',')}`);
      }
    });
    // stations: the model inside its footprint (in the station's own frame) and under its height
    const stations = [];
    for (const st of world.stations) {
      const inv = new THREE.Matrix4().copy(st.anchor.matrixWorld).invert();
      let ex = 0;
      let ez = 0;
      let top = 0;
      st.model.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        const pos = o.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 2000));
        const inst = o.isInstancedMesh ? o.count : 1;
        for (let i = 0; i < inst; i++) {
          if (o.isInstancedMesh) o.getMatrixAt(i, m);
          for (let k = 0; k < pos.count; k += step) {
            v.fromBufferAttribute(pos, k);
            if (o.isInstancedMesh) v.applyMatrix4(m);
            v.applyMatrix4(o.matrixWorld).applyMatrix4(inv);
            ex = Math.max(ex, Math.abs(v.x) - st.footprint.width / 2);
            ez = Math.max(ez, Math.abs(v.z) - st.footprint.depth / 2);
            top = Math.max(top, v.y + st.anchor.position.y);
          }
        }
      });
      const h = L.STATION_H[st.zone];
      if (ex > 0.05 || ez > 0.05 || top > h) stations.push(`${st.id}: model past its footprint by ${ex.toFixed(2)} (width) ${ez.toFixed(2)} (depth), top ${top.toFixed(2)} m (allowed ${h})`);
    }
    // the staff (npcs.ts): each a body on the floor, clear of every solid, every other station and each other
    const staff = [];
    const posts = world.staff?.posts ?? [];
    const BODY = 0.25;
    const inStation = (st, x, z, r) => {
      const c = Math.cos(st.yaw);
      const sn = Math.sin(st.yaw);
      const lx = (x - st.anchor.position.x) * c - (z - st.anchor.position.z) * sn;
      const lz = (x - st.anchor.position.x) * sn + (z - st.anchor.position.z) * c;
      return Math.abs(lx) < st.footprint.width / 2 + r && Math.abs(lz) < st.footprint.depth / 2 + r;
    };
    posts.forEach((p, i) => {
      const who = `${p.role}${p.station ? ` of ${p.station}` : ''}`;
      for (const sol of plan.solids) {
        if (p.role === 'cashier' && sol.group === 'cashier') continue; // inside the cage, by design
        if (sol.y0 >= 1.9) continue; // hangs over a standing body
        if (p.station && sol.of === p.station) continue; // their own table's chairs
        // how far the body's centre is from the solid's footprint (0 inside it)
        const flat = inside({ ...sol, y0: 0, y1: 2 }, p.x, 1, p.z);
        if (flat < BODY - 0.01) staff.push(`${who} stands in ${sol.id}`);
      }
      for (const st of world.stations) if (st.id !== p.station && inStation(st, p.x, p.z, BODY - 0.02)) staff.push(`${who} stands in ${st.id}`);
      posts.forEach((q, j) => {
        if (j > i && Math.hypot(p.x - q.x, p.z - q.z) < 2 * BODY) staff.push(`${who} and ${q.role} of ${q.station} stand in each other`);
      });
    });
    return { plan: L.checkLayout(plan), props, stations, staff, staffCount: posts.length, plants: plan.plants.length, palms: plan.palms.map((p) => p.size) };
  });
  console.log(JSON.stringify({ check: 'layout', ...result, errors: errors.slice(0, 3) }));
  for (const k of ['plan', 'props', 'stations', 'staff']) if (result[k].length) fail(`layout ${k}: ${result[k].join('; ')}`);
  await page.close();
}

// --- far stand-ins: each station's baked copy against its real model, same camera, same lights ------
// Renders both on their own, compares the mean colour of the pixels they cover, and saves a contact
// sheet (near left, far right) for a look.
if (checks.includes('lod')) {
  const { page, errors } = await openFloor('quality=high&view=overview');
  const result = await page.evaluate(async () => {
    const { THREE, world, engine } = window.casino;
    const renderer = engine.renderer;
    const W = 200;
    const H = 150;
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 0 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 100);
    const scene = engine.scene;
    const floor = scene.getObjectByName('floor');
    const hidden = [];
    // everything but the stations and the lights goes dark for this
    floor.children.forEach((c) => {
      if (c.name !== 'stations' && c.name !== 'lights' && c.visible) {
        c.visible = false;
        hidden.push(c);
      }
    });
    const bg = scene.background;
    scene.background = new THREE.Color('#808080');
    const buf = new Uint8Array(W * H * 4);
    const sheet = document.createElement('canvas');
    const games = [...new Set(world.stations.map((s) => s.id.replace(/-\d+$/, '')))];
    const picks = world.stations.filter((s, i, all) => all.findIndex((t) => t.game === s.game && t.variant === s.variant) === i);
    sheet.width = W * 2;
    sheet.height = H * picks.length;
    const ctx = sheet.getContext('2d');
    const img = ctx.createImageData(W, H);
    const out = [];
    // every station on its real model (under a hidden anchor, so drawn by none), the one being
    // looked at on whichever the shot wants: the stand-ins' batched parts follow the pins
    for (const s of world.stations) world.lod.pin(s.id, 'real');
    const shot = (st, far, row, col) => {
      for (const s of world.stations) s.anchor.visible = s === st;
      world.lod.pin(st.id, far ? 'far' : 'real');
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      renderer.setRenderTarget(null);
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = ((H - 1 - y) * W + x) * 4;
          const o = (y * W + x) * 4;
          img.data[o] = buf[i];
          img.data[o + 1] = buf[i + 1];
          img.data[o + 2] = buf[i + 2];
          img.data[o + 3] = 255;
          // background grey is 128 (or its tone-mapped neighbour): skip it
          if (Math.abs(buf[i] - buf[i + 1]) < 3 && Math.abs(buf[i + 1] - buf[i + 2]) < 3 && Math.abs(buf[i] - 128) < 14) continue;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
          n++;
        }
      }
      ctx.putImageData(img, col * W, row * H);
      return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n), n] : [0, 0, 0, 0];
    };
    const reset = (st) => world.lod.pin(st.id, 'real');
    picks.forEach((st, row) => {
      const a = st.anchor;
      const size = Math.max(st.footprint.width, st.footprint.depth);
      const dist = size * 1.35 + 1.2;
      // from the players' side, a little above
      const fx = Math.sin(st.yaw);
      const fz = Math.cos(st.yaw);
      cam.position.set(a.position.x + fx * dist * 0.8 + fz * dist * 0.35, a.position.y + 1.3 + size * 0.35, a.position.z + fz * dist * 0.8 - fx * dist * 0.35);
      const box = new THREE.Box3().setFromObject(st.model);
      cam.lookAt(box.getCenter(new THREE.Vector3()));
      const near = shot(st, false, row, 0);
      const far = shot(st, true, row, 1);
      const d = Math.hypot(near[0] - far[0], near[1] - far[1], near[2] - far[2]);
      const entry = { id: st.id, near, far, diff: +d.toFixed(1) };
      // tables: straight down on the playing surface too, near and far (the felt's own colour)
      if (st.zone === 'pit' || st.zone === 'poker') {
        cam.position.set(a.position.x, box.max.y + size * 1.1, a.position.z + 0.001);
        cam.lookAt(a.position.x, box.max.y - 0.2, a.position.z);
        const top = [shot(st, false, row, 0), shot(st, true, row, 1)];
        entry.topNear = top[0];
        entry.topFar = top[1];
        entry.topDiff = +Math.hypot(top[0][0] - top[1][0], top[0][1] - top[1][1], top[0][2] - top[1][2]).toFixed(1);
        // redo the side view for the contact sheet
        cam.position.set(a.position.x + fx * dist * 0.8 + fz * dist * 0.35, a.position.y + 1.3 + size * 0.35, a.position.z + fz * dist * 0.8 - fx * dist * 0.35);
        cam.lookAt(box.getCenter(new THREE.Vector3()));
        shot(st, false, row, 0);
        shot(st, true, row, 1);
      }
      out.push(entry);
      reset(st);
    });
    for (const s of world.stations) {
      s.anchor.visible = true;
      world.lod.pin(s.id, null);
    }
    for (const c of hidden) c.visible = true;
    scene.background = bg;
    rt.dispose();
    void games;
    return { stations: out, sheet: sheet.toDataURL('image/png') };
  });
  const { writeFileSync } = await import('node:fs');
  const file = `${out}/world3-lod-sheet.png`;
  writeFileSync(file, Buffer.from(result.sheet.split(',')[1], 'base64'));
  for (const s of result.stations) console.log(JSON.stringify({ check: 'lod', ...s }));
  console.log(JSON.stringify({ check: 'lod', file, errors: errors.slice(0, 3) }));
  const bad = result.stations.filter((s) => s.diff > 20 || s.topDiff > 20);
  if (bad.length) fail(`far stand-ins off colour: ${bad.map((s) => `${s.id} ${s.diff}/${s.topDiff ?? '-'}`).join(', ')}`);
  // poker tables read green on the floor, near and far
  const green = ([r, g, b]) => g > r * 1.15 && g > b;
  for (const s of result.stations.filter((x) => /^he-/.test(x.id))) {
    if (!green(s.topFar)) fail(`${s.id}: the far stand-in's felt is not green (${s.topFar.slice(0, 3)}); the near model's is ${green(s.topNear) ? 'green' : 'not green either (holdem/table.ts: the top cap of the apron covers the felt)'}`);
  }
  await page.close();
}

// --- the game proper: log in (fixed names; the local dev database only), then the floor ----------
const gameUrl = `http://localhost:${port}/casino/`;
const PASSWORD = 'casino-dev'; // DEV_PASSWORD in client/src/net/api.ts

/** Local dev database only: run one statement against it. */
function sql(command) {
  execFileSync('node_modules/.bin/wrangler', ['d1', 'execute', 'DB', '--local', '-c', 'server/wrangler.toml', '--command', command], { env: { ...process.env, CI: '1' }, stdio: 'ignore' });
}

async function openGame(name, init = () => {}, arg) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(init, arg);
  const page = await ctx.newPage();
  const errors = watch(page);
  await page.goto(gameUrl, { timeout: 300000 });
  await page.waitForSelector('.name-input, .menu-item', { timeout: 600000 });
  if (await page.$('.name-input')) {
    await page.fill('.name-input', name);
    await page.fill('.pass-input', PASSWORD);
    await page.click('.enter-btn');
  }
  await page.waitForSelector('.menu-item, .editor-panel.guided', { timeout: 60000 });
  return { ctx, page, errors };
}

const lockState = (page) => page.evaluate(() => ({ lock: document.pointerLockElement?.id ?? null, world: window.casino.world.mouseCaptured }));
const camYaw = (page) =>
  page.evaluate(() => {
    const d = new window.casino.engine.camera.position.constructor();
    window.casino.engine.camera.getWorldDirection(d);
    return +Math.atan2(d.x, -d.z).toFixed(3);
  });
/** Wait up to `ms` for the lock to be (or not be) held. */
async function waitLock(page, want, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await lockState(page)).world === want) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

// --- mouse always held on the floor -----------------------------------------------------------------
if (checks.includes('lock')) {
  const { ctx, page, errors } = await openGame('world3_e2e', () => {
    localStorage.setItem('casino.quality', 'low');
    localStorage.removeItem('casino.mouse.capture');
  });
  const r = {};
  // a first visit for this name walks through the look first; either way end on the floor
  if (await page.$('.editor-panel.guided')) {
    for (let i = 0; i < 3; i++) await page.click('.editor-panel .ed-buttons .btn.primary');
  } else {
    await page.click('.menu-item >> nth=0');
  }
  await page.waitForSelector('.hud', { timeout: 30000 });
  r.onEntry = await waitLock(page, true, 3000);
  // moving the mouse, no button held, turns the camera
  const y0 = await camYaw(page);
  for (let i = 1; i <= 12; i++) await page.mouse.move(640 + i * 14, 400);
  await page.waitForTimeout(300);
  r.turned = +Math.abs((await camYaw(page)) - y0).toFixed(3);
  await page.screenshot({ path: `${out}/world3-lock-floor.png` });
  // Esc frees the cursor; a click on the view takes it back
  await page.keyboard.press('Escape');
  r.escFrees = await waitLock(page, false);
  await page.waitForTimeout(1300); // Chrome refuses a lock straight after an Esc
  r.hintShown = await page.evaluate(() => !!document.querySelector('.world-hint:not([hidden])'));
  await page.screenshot({ path: `${out}/world3-lock-hint.png` });
  await page.mouse.click(640, 420);
  r.clickTakes = await waitLock(page, true);
  // an overlay takes the cursor and gives it back when it closes
  await page.evaluate(async () => {
    const k = await import('/casino/src/ui/keyboard.ts');
    const panel = document.createElement('div');
    document.body.append(panel);
    window.__release = k.holdKeyboard(panel, () => {});
  });
  r.overlayFrees = await waitLock(page, false);
  await page.evaluate(() => window.__release());
  r.overlayGivesBack = await waitLock(page, true);
  if (!r.overlayGivesBack) {
    await page.mouse.click(640, 420);
    r.overlayThenClick = await waitLock(page, true);
  }
  // typing (a text field with focus, as the chat line) frees it; done typing gives it back
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'w3-typing';
    document.getElementById('ui').append(input);
    input.focus();
  });
  r.typingFrees = await waitLock(page, false);
  await page.evaluate(() => {
    const input = document.getElementById('w3-typing');
    input.blur();
    input.remove();
  });
  r.typingGivesBack = await waitLock(page, true);
  if (!r.typingGivesBack) {
    await page.mouse.click(640, 420);
    await waitLock(page, true);
  }
  // sitting down frees it (tables need the cursor); standing up takes it again
  await page.evaluate(() => {
    const w = window.casino.world;
    w.enter(w.stations.find((s) => s.id === 'bj-1'));
  });
  r.seatedFrees = await waitLock(page, false);
  await page.waitForTimeout(1500);
  r.seatedClickRefused = await (async () => {
    await page.mouse.click(640, 300);
    await page.waitForTimeout(400);
    return !(await lockState(page)).world;
  })();
  await page.keyboard.press('Escape'); // closes the table choice, which stands you up
  await page.waitForTimeout(400);
  if (await page.evaluate(() => window.casino.world.seated !== null)) await page.evaluate(() => window.casino.world.exitTable());
  r.standTakes = await waitLock(page, true, 6000);
  if (!r.standTakes) {
    await page.mouse.click(640, 420);
    r.standThenClick = await waitLock(page, true);
  }
  // Settings: Drag turns the lock off at once, and clicks no longer take the mouse
  await page.evaluate(async () => (await import('/casino/src/world/mouse.ts')).setMouseSettings({ capture: false }));
  r.dragFrees = await waitLock(page, false);
  await page.mouse.click(640, 420);
  await page.waitForTimeout(400);
  r.dragNoLock = !(await lockState(page)).world;
  const d0 = await camYaw(page);
  await page.mouse.move(640, 420);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * 12, 420);
  await page.mouse.up();
  r.dragTurns = +Math.abs((await camYaw(page)) - d0).toFixed(3);
  await page.evaluate(async () => (await import('/casino/src/world/mouse.ts')).setMouseSettings({ capture: true }));
  console.log(JSON.stringify({ check: 'lock', ...r, errors: errors.slice(0, 3) }));
  for (const k of ['onEntry', 'escFrees', 'clickTakes', 'overlayFrees', 'typingFrees', 'seatedFrees', 'seatedClickRefused', 'dragFrees', 'dragNoLock']) if (!r[k]) fail(`lock: ${k}`);
  if (r.turned < 0.2) fail(`lock: moving the mouse turned the camera only ${r.turned}`);
  if (r.dragTurns < 0.2) fail(`lock: dragging with the lock off turned the camera only ${r.dragTurns}`);
  if (!r.hintShown) fail('lock: no "click to look" hint after Esc');
  if (!(r.overlayGivesBack || r.overlayThenClick)) fail('lock: not held again after an overlay closed');
  if (!(r.standTakes || r.standThenClick)) fail('lock: not held again after standing up');
  if (errors.length) fail(`lock: ${errors[0]}`);
  await ctx.close();
}

// --- a new player picks a look before anything else ------------------------------------------------
if (checks.includes('onboard')) {
  // the fixed name, made new again: no rounds, just created, the default look (local database only)
  const NAME = 'world3_new';
  try {
    sql(`UPDATE casino_accounts SET look = '{}', created_at = ${Date.now()} WHERE name = '${NAME}'`);
  } catch {
    /* first run: login creates it */
  }
  const { ctx, page, errors } = await openGame(NAME, () => localStorage.setItem('casino.quality', 'high'));
  const r = {};
  r.guided = !!(await page.$('.editor-panel.guided'));
  if (r.guided) {
    await page.waitForTimeout(2500); // the model and the framing
    r.title = await page.textContent('.editor-panel .sheet-title');
    const steps = [];
    for (let i = 0; i < 3; i++) {
      steps.push(await page.textContent('.ed-step-name'));
      await page.screenshot({ path: `${out}/world3-onboard-${i + 1}.png` });
      if (i === 2) {
        // Surprise me deals a whole new look: the clothes' chosen swatches change
        const picked = () => page.$$eval('.editor-panel [role=radiogroup] [aria-checked=true]', (els) => els.map((e) => e.getAttribute('aria-label')).join('|'));
        const before = await picked();
        await page.click('.ed-buttons .btn.ed-reset');
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${out}/world3-onboard-surprise.png` });
        r.surpriseChanged = before !== (await picked());
      }
      await page.click('.editor-panel .ed-buttons .btn.primary');
      await page.waitForTimeout(600);
    }
    r.steps = steps;
    await page.waitForSelector('.hud', { timeout: 30000 });
    r.lockedOnEntry = await waitLock(page, true, 3000);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/world3-onboard-floor.png` });
    const me = await page.evaluate(async () => {
      const api = await import('/casino/src/net/api.ts');
      return (await api.me()).look;
    });
    r.saved = me;
    r.notDefault = !(me.body === 'm' && me.outfit === 'suit' && me.top === '#1f2430' && me.bottom === '#1f2430');
  }
  await ctx.close();
  // back again: not new any more, so the menu as usual
  const again = await openGame(NAME);
  r.secondVisitMenu = !!(await again.page.$('.menu-item')) && !(await again.page.$('.editor-panel.guided'));
  await again.ctx.close();
  // an older account still in the default suit gets its own look on entering (and keeps it)
  const OLD = 'world3_old';
  const first = await openGame(OLD);
  if (await first.page.$('.editor-panel.guided')) {
    for (let i = 0; i < 3; i++) await first.page.click('.editor-panel .ed-buttons .btn.primary');
    await first.page.waitForSelector('.hud', { timeout: 30000 });
  }
  await first.ctx.close();
  sql(`UPDATE casino_accounts SET look = '{}', created_at = ${Date.now() - 86400000} WHERE name = '${OLD}'`);
  const old = await openGame(OLD);
  await old.page.click('.menu-item >> nth=0');
  await old.page.waitForSelector('.hud', { timeout: 30000 });
  await old.page.waitForTimeout(1500);
  const oldLook = await old.page.evaluate(async () => (await (await import('/casino/src/net/api.ts')).me()).look);
  r.oldGotLook = !(oldLook.body === 'm' && oldLook.outfit === 'suit' && oldLook.top === '#1f2430' && oldLook.bottom === '#1f2430');
  await old.ctx.close();
  console.log(JSON.stringify({ check: 'onboard', ...r, errors: errors.slice(0, 3) }));
  if (!r.guided) fail('onboard: a new player went past the look');
  if (r.guided && r.title !== 'Pick your look') fail(`onboard: title ${r.title}`);
  if (r.guided && !r.surpriseChanged) fail('onboard: Surprise me did not change the look');
  if (r.guided && !r.lockedOnEntry) fail('onboard: the mouse was not held on entering the floor');
  if (r.guided && !r.notDefault) fail('onboard: the saved look is the default suit');
  if (!r.secondVisitMenu) fail('onboard: a returning player did not get the menu');
  if (!r.oldGotLook) fail('onboard: an account in the default suit kept it on entering');
  if (errors.length) fail(`onboard: ${errors[0]}`);
}

// --- bloom you can see through: seated at baccarat with the cards out, on High ----------------------
// A round of baccarat (a banker bet), then the table and its cards as the player sees them. The
// numbers are the brightest card pixels and how much the glow lifts the felt beside them.
if (checks.includes('bloom')) {
  const { ctx, page, errors } = await openGame('world3_e2e', () => localStorage.setItem('casino.quality', 'high'));
  if (await page.$('.editor-panel.guided')) {
    for (let i = 0; i < 3; i++) await page.click('.editor-panel .ed-buttons .btn.primary');
  } else {
    await page.click('.menu-item >> nth=0');
  }
  await page.waitForSelector('.hud', { timeout: 30000 });
  const station = process.env.BLOOM_STATION ?? 'bc-1';
  await page.evaluate((id) => {
    const w = window.casino.world;
    w.enter(w.stations.find((s) => s.id === id));
  }, station);
  if (!/^(slots|vp)-/.test(station)) {
    await page.waitForSelector('.lobby-choice', { timeout: 20000 });
    await page.keyboard.press('s');
  }
  // a seat left from an earlier run comes back as it was; otherwise buy in
  await page.waitForFunction(() => window.casino.app.table?.seated === true || !!document.querySelector('.modal input[type=number]'), null, { timeout: 60000 });
  if (await page.$('.modal input[type=number]')) {
    await page.fill('.modal input[type=number]', '1000');
    await page.click('.modal .btn.primary');
  }
  await page.waitForFunction(() => window.casino.app.table?.seated === true, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  if (station !== 'bc-1') {
    // any other table: the seated view before any round (the felt's own printing under the lights)
    await page.waitForTimeout(6000);
    const file = `${out}/world3-bloom-${station}.png`;
    await page.screenshot({ path: file });
    console.log(JSON.stringify({ check: 'bloom', station, file, errors: errors.slice(0, 3) }));
    if (errors.length) fail(`bloom: ${errors[0]}`);
    await ctx.close();
  }
  if (station === 'bc-1') {
  await page.evaluate(() => {
    const s = window.casino.app.table.session;
    s.__done = false;
    s.__log = [];
    const orig = s.onMessage.bind(s);
    s.onMessage = (m) => {
      orig(m);
      if (m.t === 'ev') s.__log.push(...m.events.map((e) => e.type));
      if (m.t === 'ev' && m.events.some((e) => ['result', 'outcome'].includes(e.type))) s.__done = true;
    };
    // the view's own buttons, as a player would: a chip on Banker, then Deal
    s.link.act({ type: 'clear' });
    setTimeout(() => s.link.act({ type: 'bet', banker: 2500 }), 600);
    setTimeout(() => s.link.act({ type: 'deal' }), 1800);
  });
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !(await page.evaluate(() => window.casino.app.table?.session.__done))) await page.waitForTimeout(1000);
  // the cards play out on the view's own clock (slow on a software renderer): wait for the
  // session's queue of event animations to drain
  await page.evaluate(async () => {
    const s = window.casino.app.table?.session;
    for (let i = 0; i < 3 && s; i++) await Promise.race([s.queue, new Promise((r) => setTimeout(r, 90000))]);
  });
  await page.waitForTimeout(4000);
  const file = `${out}/world3-bloom-${station}.png`;
  await page.screenshot({ path: file });
  const events = await page.evaluate(() => window.casino.app.table?.session.__log ?? []);
  console.log(JSON.stringify({ check: 'bloom', station, file, dealt: events.includes('card'), events: events.slice(0, 30), errors: errors.slice(0, 3) }));
  if (!events.includes('card')) fail('bloom: no cards were dealt');
  if (errors.length) fail(`bloom: ${errors[0]}`);
  await ctx.close();
  }
}

// --- readability: every table's cards and printing with the glow on and off -----------------------
// The glow (High's bloom) may only come from light sources. For each table and machine, seated
// and from the floor (6-10 m), idle and with a celebration's light at its peak, the same frame is
// drawn with the glow on and off and the pixels of the cards, the layout's printing and the
// table as a whole compared: `lift` is how much the glow brightened them (mean, and the 95th
// percentile pixel, 0-255). On Low (no glow) the cards' own contrast is checked instead. The
// measured frames are saved; a summary table closes the output.
const READ_HELPERS = () => {
  const { engine, world } = window.casino;
  const r = engine.renderer;
  const V = () => engine.camera.position.clone();
  const c2 = document.createElement('canvas');
  const g2 = c2.getContext('2d', { willReadFrequently: true });
  const grab = () => {
    r.render(engine.scene, engine.camera);
    const W = r.domElement.width;
    const H = r.domElement.height;
    if (c2.width !== W || c2.height !== H) {
      c2.width = W;
      c2.height = H;
    }
    g2.drawImage(r.domElement, 0, 0);
    return g2.getImageData(0, 0, W, H);
  };
  const clampRect = ([x0, y0, x1, y1], shrink) => {
    const W = r.domElement.width;
    const H = r.domElement.height;
    const w = x1 - x0;
    const h = y1 - y0;
    const out = [x0 + w * shrink, y0 + h * shrink, x1 - w * shrink, y1 - h * shrink].map(Math.round);
    return [Math.max(0, out[0]), Math.max(0, out[1]), Math.min(W, out[2]), Math.min(H, out[3])];
  };
  // the screen box of points (world space)
  const rectOfPoints = (pts, shrink) => {
    const W = r.domElement.width;
    const H = r.domElement.height;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of pts) {
      const v = p.clone().project(engine.camera);
      if (v.z > 1) continue;
      const sx = ((v.x + 1) / 2) * W;
      const sy = ((1 - v.y) / 2) * H;
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    return x1 > x0 ? clampRect([x0, y0, x1, y1], shrink) : null;
  };
  // an object's meshes' boxes, in world space
  // (`top`: only the meshes that end below that height, the table's top and not its chair backs)
  const cornersOf = (obj, top = Infinity) => {
    const pts = [];
    obj.updateWorldMatrix(true, true);
    obj.traverse((m) => {
      if (!m.isMesh || m.isInstancedMesh || !m.visible) return;
      const g = m.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox;
      const box = [];
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) box.push(V().set(x, y, z).applyMatrix4(m.matrixWorld));
      if (Math.max(...box.map((p) => p.y)) <= top) pts.push(...box);
    });
    return pts;
  };
  // a card's face: its top face's corners (tables3's way), shrunk to the face's middle
  const cardFace = (m) => {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox;
    const y = m.rotation.x > 1.5 ? b.min.y : b.max.y;
    return rectOfPoints([[b.min.x, y, b.min.z], [b.max.x, y, b.min.z], [b.max.x, y, b.max.z], [b.min.x, y, b.max.z]].map(([x, yy, z]) => m.localToWorld(V().set(x, yy, z))), 0.07);
  };
  const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  const pct = (a, p) => {
    if (!a.length) return 0;
    const s = Float32Array.from(a).sort();
    return s[Math.min(s.length - 1, Math.floor(s.length * p))];
  };
  const stats = (on, off, rect) => {
    const [x0, y0, x1, y1] = rect;
    const W = on.width;
    const lifts = [];
    const lums = [];
    let sum = 0;
    let clip = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * W + x) * 4;
        const a = lum(on.data, i);
        const lift = a - lum(off.data, i);
        lifts.push(lift);
        lums.push(a);
        sum += lift;
        if (Math.max(on.data[i], on.data[i + 1], on.data[i + 2]) >= 250) clip++;
      }
    }
    const n = lifts.length;
    if (n < 16) return null;
    // contrast: the darkest marks (a card's rank and pips, the printing's letters) against the
    // lightest ground, 5th to 95th percentile
    return { n, lift: +(sum / n).toFixed(2), p95: +pct(lifts, 0.95).toFixed(1), clip: +(clip / n).toFixed(3), contrast: Math.round(pct(lums, 0.95) - pct(lums, 0.05)) };
  };
  const png = (img) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  };
  return {
    rectOf: (obj, shrink = 0.15, top = Infinity) => rectOfPoints(cornersOf(obj, top), shrink),
    cardFace,
    screen: (fx0, fy0, fx1, fy1) => clampRect([fx0 * r.domElement.width, fy0 * r.domElement.height, fx1 * r.domElement.width, fy1 * r.domElement.height], 0),
    /** Draw with the glow on and off; stats for each named rect (or list of rects, merged). */
    measure(targets, keep) {
      world.glow(true);
      const on = grab();
      world.glow(false);
      const off = grab();
      world.glow(true);
      const out = {};
      for (const [name, rects] of Object.entries(targets)) {
        const list = (Array.isArray(rects[0]) ? rects : [rects]).filter(Boolean);
        const parts = list.map((rc) => stats(on, off, rc)).filter(Boolean);
        if (!parts.length) continue;
        const n = parts.reduce((s, p) => s + p.n, 0);
        out[name] = {
          n,
          lift: +(parts.reduce((s, p) => s + p.lift * p.n, 0) / n).toFixed(2),
          p95: Math.max(...parts.map((p) => p.p95)),
          clip: +(parts.reduce((s, p) => s + p.clip * p.n, 0) / n).toFixed(3),
          // the typical card or region (a lone ace's face is mostly plain white card)
          contrast: [...parts.map((p) => p.contrast)].sort((a, b) => a - b)[Math.floor(parts.length / 2)],
        };
      }
      return keep ? { out, on: png(on), off: png(off) } : { out };
    },
  };
};

/** Wait until the renderer has drawn `n` more frames (polled: a frame can take seconds here). */
async function frames(page, n = 3) {
  await page.evaluate(async (n) => {
    const r = window.casino.engine.renderer;
    const f0 = r.info.render.frame;
    const t0 = performance.now();
    while (r.info.render.frame - f0 < n && performance.now() - t0 < 90000) await new Promise((res) => setTimeout(res, 100));
  }, n);
}

const readRows = [];
function readRow(where, quality, state, station, name, s, file) {
  if (!s) return;
  readRows.push({ where, quality, state, station, name, ...s, file });
}
/** Glow must not change cards or printing; on Low (and High) cards keep their contrast. */
function readVerdicts() {
  for (const r of readRows) {
    const light = /^(slots|vp|b6|bw)-/.test(r.station);
    const label = `${r.where} ${r.quality} ${r.state} ${r.station} ${r.name}`;
    if (r.name === 'cards') {
      if (r.lift > 2 || r.p95 > 6) fail(`read: glow over the cards (${label}: +${r.lift} mean, +${r.p95} p95)`);
      if (r.n >= 400 && r.contrast < 35) fail(`read: cards washed out (${label}: contrast ${r.contrast})`);
      // white paper blown out to pure white (High's spots did that, fading the ink with it)
      if (r.n >= 400 && r.clip > 0.1) fail(`read: cards blown out (${label}: ${Math.round(r.clip * 100)}% of the face clipped)`);
    } else if (!light) {
      if (r.lift > 2.5 || r.p95 > 10) fail(`read: glow over the layout (${label}: +${r.lift} mean, +${r.p95} p95)`);
    }
  }
}

const saveFrame = async (dataUrl, file) => {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return file;
};

const readParts = (process.env.READ_PARTS ?? 'floor,seated').split(',');
if (checks.includes('read')) {
  // (1) from the floor: tables and machines from 6-10 m, idle and with a celebration's light
  // (v5: the building's rooms, world coordinates; the pit's rows at z -14.6 and -10.55)
  const FLOOR = [
    // the pit's north row from across the pit (the owner's view), its south row from the cross aisle;
    // each table against a plain stretch of wall, not the lit doorways (the Online Lounge's neon, the
    // salon's sign), whose halos are light sources' own
    { name: 'north-west', pos: [-7.0, 1.75, -7.8], at: [-7.04, 0.8, -14.6], ids: ['rl-us'] },
    { name: 'north-dice', pos: [0.3, 1.75, -7.8], at: [0.3, 0.8, -14.6], ids: ['cr-1', 'sb-1'] },
    { name: 'north-east', pos: [7.5, 1.75, -7.8], at: [7.55, 0.8, -14.6], ids: ['rl-eu'] },
    { name: 'south-west', pos: [-4.2, 1.75, -4.6], at: [-6.2, 0.8, -10.55], ids: ['bj-1', 'bc-1'] },
    { name: 'south-east', pos: [3.6, 1.75, -4.6], at: [4.2, 0.8, -10.55], ids: ['wr-1', 'tc-1', 'bj-2'] },
    // the high limit salon from its door, the poker room from the pit's door
    { name: 'salon', pos: [0, 1.75, -20.2], at: [0, 0.8, -27.3], ids: ['vip-bj-1', 'vip-bc-1', 'vip-rl-1'] },
    // (each poker table within 10 m: its lamp hangs over it, and from further its halo covers it)
    { name: 'poker', pos: [10.2, 1.75, -19.8], at: [16, 0.7, -24.5], ids: ['he-3', 'he-1'] },
    { name: 'poker-east', pos: [30.0, 1.75, -19.8], at: [23, 0.7, -25], ids: ['he-4', 'he-2'] },
    { name: 'bigsix', pos: [-5.05, 1.75, -0.8], at: [-11.55, 1.5, -1.8], ids: ['b6-1'] },
    // (the page stands one island of each machine: the south pair of islands, then the lane north)
    { name: 'slots', pos: [-24.0, 1.75, -3.6], at: [-26.2, 1.1, -9.55], ids: ['slots-cherries-1', 'slots-cherries-2', 'slots-goldrush-1', 'slots-goldrush-2'] },
    { name: 'slots-mid', pos: [-22.4, 1.75, -8.4], at: [-22.4, 1.1, -14.75], ids: ['slots-neon-1', 'slots-neon-2', 'slots-wild-1', 'slots-wild-2'] },
    { name: 'videopoker', pos: [21.5, 1.75, -10.5], at: [27.83, 1.1, -14.0], ids: ['vp-1', 'vp-2', 'vp-3', 'vp-4'] },
    { name: 'bandit', pos: [-23.4, 1.75, 6.3], at: [-23.4, 1.5, 12.85], ids: ['bw-1'] },
  ];
  for (const quality of readParts.includes('floor') ? ['high', 'low'] : []) {
    const { page, errors } = await openFloor(`quality=${quality}&slots=sevens,neon,wild,diamonds,cherries,goldrush`, `http://localhost:${port}/casino/src/ui/feed/dev.html`);
    await page.evaluate(`window.__read = (${READ_HELPERS.toString()})()`);
    await page.evaluate(async () => {
      const { world } = window.casino;
      world.player.setEnabled(false);
      world.player.character.root.visible = false;
      window.__stageMod = await import('/casino/src/table/stage.ts');
      window.__kit = await import('/casino/src/table/celebrate.ts');
    });
    for (const pose of FLOOR) {
      await page.evaluate(([pos, at]) => {
        const { engine } = window.casino;
        window.__cam?.();
        window.__cam = engine.onFrame(() => {
          engine.camera.position.set(...pos);
          engine.camera.lookAt(...at);
        });
      }, [pose.pos, pose.at]);
      await frames(page, 4);
      for (const state of ['idle', 'celebration']) {
        const res = await page.evaluate(([ids, state]) => {
          const { world, engine } = window.casino;
          const read = window.__read;
          const objs = ids.map((id) => world.stations.find((s) => s.id === id));
          const stops = [];
          const stages = [];
          if (state === 'celebration') {
            // a win's light on each table as its view would ring a spot, at the light's peak
            for (const s of objs) {
              const stage = new window.__stageMod.TableStage(engine, s.anchor);
              stages.push(stage);
              const top = (() => {
                let y = 0.8;
                s.model.updateWorldMatrix(true, true);
                const inv = s.anchor.matrixWorld.clone().invert();
                s.model.traverse((m) => {
                  if (!m.isMesh || m.isInstancedMesh) return;
                  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                  const c = m.geometry.boundingBox.max.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv);
                  if (c.y < 1.3) y = Math.max(y, c.y);
                });
                return y;
              })();
              stops.push(window.__kit.celebrate({ stage, ui: document.getElementById('ui'), sfx: { play() {}, audio: { state: 'suspended' } } }, { title: 'Big win', tier: 'big', spots: [{ x: 0, y: top + 0.002, z: 0.2, w: 0.5, d: 0.32 }] }));
              for (const o of stage.root.children) if (o.isMesh && o.material?.blending === 2) o.material.opacity = 0.34;
            }
          }
          const targets = {};
          // a table's playing surface (its layout): what lies behind its chairs' backs and dealer
          // (a lit sign, a lamp) is not the table; a machine or a wheel is all of itself
          for (const s of objs) targets[s.id] = read.rectOf(s.model, 0.12, /^(slots|vp|b6|bw)-/.test(s.id) ? Infinity : 1.05);
          const res = read.measure(targets, true);
          for (const stop of stops) stop();
          for (const st of stages) st.dispose();
          document.querySelectorAll('.celebrate').forEach((e) => e.remove());
          return res;
        }, [pose.ids, state]);
        const file = await saveFrame(res.on, `${out}/world3-read-floor-${pose.name}-${quality}-${state}.png`);
        if (quality === 'high' && state === 'idle') await saveFrame(res.off, `${out}/world3-read-floor-${pose.name}-${quality}-${state}-noglow.png`);
        for (const [id, s] of Object.entries(res.out)) readRow('floor', quality, state, id, 'table', s, file);
      }
    }
    console.log(JSON.stringify({ check: 'read-floor', quality, rows: readRows.filter((r) => r.where === 'floor' && r.quality === quality).length, errors: errors.slice(0, 3) }));
    if (errors.length) fail(`read floor ${quality}: ${errors[0]}`);
    await page.close();
  }

  // (2) seated, in the game proper: a round at each table and machine, then a celebration's light
  // every table of the building (the pit, both wheels, the salon at its high limits, the poker
  // room, the Tin Yard) and one of each machine
  const SEATED = [
    ['bj-1', 'blackjack'], ['bc-1', 'baccarat'], ['tc-1', 'threecard'], ['wr-1', 'war'], ['he-1', 'holdem'],
    ['rl-us', 'roulette'], ['rl-eu', 'roulette'], ['cr-1', 'craps'], ['sb-1', 'sicbo'], ['b6-1', 'bigsix'],
    ['vip-bj-1', 'blackjack'], ['vip-bc-1', 'baccarat'], ['vip-rl-1', 'roulette'], ['bw-1', 'banditwheel'],
    ['slots-sevens-1', 'slots'], ['slots-neon-1', 'slots'], ['slots-wild-1', 'slots'], ['slots-diamonds-1', 'slots'], ['slots-cherries-1', 'slots'], ['slots-goldrush-1', 'slots'],
    ['vp-1', 'videopoker'],
  ].filter(([id]) => !process.env.READ_ONLY || process.env.READ_ONLY.split(',').includes(id));
  // Bets are raised to the table's minimum where it is higher (the salon's tables open at High
  // limit); 'space' is the view's own primary key (a machine spins at its own coin value).
  const FIRST = {
    blackjack: [{ type: 'bet', amount: 2500 }, { type: 'deal' }],
    baccarat: [{ type: 'bet', banker: 2500 }, { type: 'deal' }],
    threecard: [{ type: 'bet', ante: 1000, pairPlus: 0 }, { type: 'deal' }],
    war: [{ type: 'bet', bet: 1000, tie: 0 }, { type: 'deal' }],
    holdem: [],
    roulette: [{ type: 'bet', bets: [{ kind: 'red', amount: 500 }] }, { type: 'spin' }],
    craps: [{ type: 'bet', bets: [{ kind: 'field', amount: 1000 }] }, { type: 'roll' }],
    sicbo: [{ type: 'bet', bets: [{ spot: 'small', amount: 500 }] }, { type: 'roll' }],
    bigsix: [{ type: 'bet', bets: [{ spot: 'one', amount: 500 }] }, { type: 'spin' }],
    banditwheel: [{ type: 'bet', bets: [{ spot: 1, amount: 500 }] }, { type: 'spin' }],
    slots: ['space'],
    videopoker: [{ type: 'deal', coins: 5, denom: 100 }],
  };
  for (const quality of readParts.includes('seated') ? ['high', 'low'] : []) {
    const { ctx, page, errors } = await openGame('world3_read', (q) => localStorage.setItem('casino.quality', q), quality);
    // onto the floor, and again if the page ever reloads under us (a new build, a lost socket)
    const onFloor = async () => {
      if (await page.evaluate(() => !!window.casino?.app && !!document.querySelector('.hud') && !!window.__read).catch(() => false)) return;
      await page.waitForSelector('.front:not(.closing) .name-input, .menu-item, .editor-panel.guided, .hud', { timeout: 600000 });
      // (a login that is closing still has its field for a moment: only a live one wants filling)
      if (await page.$('.front:not(.closing) .name-input')) {
        await page.fill('.name-input', 'world3_read');
        await page.fill('.pass-input', PASSWORD);
        await page.click('.enter-btn');
        await page.waitForSelector('.menu-item, .editor-panel.guided', { timeout: 60000 });
      }
      if (await page.$('.editor-panel.guided')) {
        for (let i = 0; i < 3; i++) await page.click('.editor-panel .ed-buttons .btn.primary');
      } else if (!(await page.$('.hud'))) {
        await page.click('.menu-item >> nth=0');
      }
      await page.waitForSelector('.hud', { timeout: 60000 });
      await page.evaluate(`window.__read = (${READ_HELPERS.toString()})()`);
      await page.evaluate(async () => {
        window.__kit = await import('/casino/src/table/celebrate.ts');
      });
    };
    for (const [id, game] of SEATED) {
      try {
        await onFloor();
        await page.evaluate((id) => {
          const w = window.casino.world;
          w.enter(w.stations.find((s) => s.id === id));
        }, id);
        if (!/^(slots|vp)-/.test(id)) {
          await page.waitForSelector('.lobby-choice', { timeout: 30000 });
          await page.keyboard.press('s');
        }
        await page.waitForFunction(() => window.casino.app.table?.seated === true || !!document.querySelector('.modal input[type=number]'), null, { timeout: 90000 });
        if (await page.$('.modal input[type=number]')) {
          // $1,000, or the table's minimum buy-in where that is more (the salon's)
          const least = await page.evaluate(() => (window.casino.app.table?.session.snapshot?.meta.config.buyIn.min ?? 0) / 100);
          await page.fill('.modal input[type=number]', String(Math.max(1000, least)));
          await page.click('.modal .btn.primary');
        }
        await page.waitForFunction(() => window.casino.app.table?.seated === true, null, { timeout: 60000 });
        await page.waitForTimeout(1500);
        // one round, acting as a player would
        await page.evaluate(([game, first]) => {
          const s = window.casino.app.table.session;
          const act = (a) => s.link.act(a);
          s.__done = false;
          const seat = () => s.snapshot?.you?.seat;
          const orig = s.onMessage.bind(s);
          s.onMessage = (m) => {
            orig(m);
            if (m.t !== 'ev') return;
            for (const e of m.events) {
              if (['result', 'settle', 'win', 'done', 'outcome'].includes(e.type) && (e.seat === undefined || e.seat === seat())) s.__done = true;
              if (game === 'blackjack' && e.type === 'turn' && e.seat === seat()) act({ type: 'stand' });
              if (game === 'blackjack' && e.type === 'insurance') act({ type: 'insurance', take: false });
              if (game === 'threecard' && e.type === 'decide') act({ type: 'play' });
              if (game === 'holdem' && m.view?.turn?.seat === seat()) {
                act({ type: 'check' });
                setTimeout(() => act({ type: 'call' }), 700);
              }
              if (game === 'videopoker' && e.type === 'deal') setTimeout(() => act({ type: 'draw', hold: [true, true, false, false, false] }), 400);
              if (game === 'war' && e.type === 'decide' && e.seats?.includes(seat())) act({ type: 'war' });
              if (game === 'slots' && e.type === 'spin') s.__done = true;
              if (game === 'videopoker' && (e.type === 'result' || e.type === 'draw')) s.__done = true;
              if (game === 'craps' && e.type === 'roll') s.__done = true;
            }
          };
          // every amount at least the table's minimum
          const lim = s.snapshot.meta.config.limits;
          const least = Math.max(lim.default.min, lim.outside?.min ?? 0);
          const raise = (a) =>
            Array.isArray(a) ? a.map(raise) : a && typeof a === 'object' ? Object.fromEntries(Object.entries(a).map(([k, v]) => [k, ['amount', 'banker', 'ante', 'bet'].includes(k) && v > 0 ? Math.max(v, least) : raise(v)])) : a;
          const space = () => s.view.keydown?.(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
          first.forEach((a, i) => setTimeout(() => (a === 'space' ? space() : act(raise(a))), 300 + i * 900));
        }, [game, FIRST[game]]);
        const t0 = Date.now();
        while (Date.now() - t0 < 150000 && !(await page.evaluate(() => window.casino.app.table?.session.__done))) await page.waitForTimeout(1000);
        await page.evaluate(async () => {
          const s = window.casino.app.table?.session;
          for (let i = 0; i < 3 && s; i++) await Promise.race([s.queue, new Promise((r) => setTimeout(r, 90000))]);
        });
        await page.waitForTimeout(3000);
        for (const state of ['idle', 'celebration']) {
          const res = await page.evaluate(([state, id]) => {
            const session = window.casino.app.table.session;
            const stage = session.stage;
            const read = window.__read;
            const cards = [];
            stage.root.traverse((o) => 'card' in o && o.card && o.visible && Math.abs(o.rotation.x) < 1.2 && cards.push(o));
            let stop = null;
            if (state === 'celebration') {
              const spot = /^(slots|vp)-/.test(id) ? [] : [{ x: 0, y: 0.8, z: 0.25, w: 0.5, d: 0.32 }];
              stop = window.__kit.celebrate({ stage, ui: session.ui, sfx: { play() {}, audio: { state: 'suspended' } } }, { title: 'Big win', tier: 'big', glow: cards.length ? [cards] : [], spots: cards.length ? [] : spot });
              for (const o of stage.root.children) if (o.isMesh && o.material?.blending === 2) o.material.opacity = 0.34;
            }
            const targets = { layout: read.screen(0.18, 0.22, 0.82, 0.8) };
            if (cards.length) targets.cards = cards.map((c) => read.cardFace(c)).filter(Boolean);
            const res = read.measure(targets, true);
            stop?.();
            document.querySelectorAll('.celebrate').forEach((e) => e.remove());
            return { ...res, cards: cards.length };
          }, [state, id]);
          const file = await saveFrame(res.on, `${out}/world3-read-seated-${id}-${quality}-${state}.png`);
          if (quality === 'high' && state === 'idle') await saveFrame(res.off, `${out}/world3-read-seated-${id}-${quality}-${state}-noglow.png`);
          for (const [name, s] of Object.entries(res.out)) readRow('seated', quality, state, id, name, s, file);
        }
      } catch (err) {
        fail(`read seated ${quality} ${id}: ${String(err).split('\n')[0]}`);
      }
      // stand up (after a word if chips are down); a reloaded page is already standing
      try {
        if (await page.evaluate(() => !!window.casino?.world?.seated)) {
          await page.evaluate(() => window.casino.app.escape());
          const leave = await page.waitForSelector('.modal .btn.primary', { timeout: 4000 }).catch(() => null);
          if (leave) await leave.click();
          await page.waitForFunction(() => window.casino.world.seated === null, null, { timeout: 30000 }).catch(() => {});
        }
      } catch (err) {
        console.log(JSON.stringify({ check: 'read', note: `standing up at ${id}: ${String(err).split('\n')[0]}` }));
      }
      await page.waitForTimeout(800);
    }
    console.log(JSON.stringify({ check: 'read-seated', quality, rows: readRows.filter((r) => r.where === 'seated' && r.quality === quality).length, errors: errors.slice(0, 3) }));
    if (errors.length) fail(`read seated ${quality}: ${errors[0]}`);
    await ctx.close();
  }
  readVerdicts();
  // the table: where, quality, state, station, what, mean and p95 lift, clipped share, contrast
  console.log('READ where | quality | state | station | what | lift mean | lift p95 | clipped | contrast');
  for (const r of readRows) console.log(`READ ${r.where} | ${r.quality} | ${r.state} | ${r.station} | ${r.name} | ${r.lift} | ${r.p95} | ${r.clip} | ${r.contrast}`);
}

// --- the big-win sign and the day's meter (features' floor life) on High and Low -----------------
if (checks.includes('signs')) {
  for (const quality of ['high', 'low']) {
    for (const view of ['front', 'marquee', 'tally']) {
      const { page, errors } = await openFloor(`quality=${quality}&view=${view}&win=1`, `http://localhost:${port}/casino/src/ui/feed/dev.html`);
      await frames(page, 6);
      await page.waitForTimeout(2500);
      const file = `${out}/world3-signs-${view}-${quality}.png`;
      await page.screenshot({ path: file });
      console.log(JSON.stringify({ check: 'signs', view, quality, file, errors: errors.slice(0, 3) }));
      if (errors.length) fail(`signs ${view} ${quality}: ${errors[0]}`);
      await page.close();
    }
  }
}

await browser.close();
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
