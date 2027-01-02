#!/usr/bin/env node
// Builds the game's people from Microsoft's Rocketbox avatars and mocap (MIT):
//   node scripts/assets-people.mjs <avatars dir> <animations dir> [only these pieces...]
// <avatars dir>/<name>/ holds an avatar's FBX and its TGA textures side by side (from the repo's
// Assets/Avatars/*/<name>/{Export,Textures}); <animations dir> the clips' FBX files.
//
// Writes client/public/assets/models/person-*.glb: two rigs (the men's and the women's skeleton
// and clips), a body per outfit and a set of heads that fit any body of their sex, each in a full
// version and a `-low` one for phones. How the pieces are put together again is world/people/ in
// the client. Each piece is made on its own, so several runs can share the work; the piece called
// `credits` is their lines in models/credits.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readAvatar, partOf, islands } from './people/fbx.mjs';
import { INDEX, gamePose, toLocal } from './people/rig.mjs';
import { readClip } from './people/clips.mjs';
import { BODIES, HEADS } from './people/recipes.mjs';
import { atRest, roundEyes, rounded, thickNeck } from './people/face.mjs';
import { bodyTextures, encode, headTextures } from './people/texture.mjs';
import { badge, bowTie, compact, frontAt, lighter, lining, neckSkirt, solid, weld, writePiece, writeRig } from './people/mesh.mjs';
import { cut, paint } from './people/waistcoat.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const OUT = process.env.OUT ?? join(ROOT, 'client/public/assets/models');
const [avatars, anims, ...only] = process.argv.slice(2);
if (!avatars || !anims) throw new Error('usage: assets-people.mjs <avatars dir> <animations dir> [pieces...]');
mkdirSync(OUT, { recursive: true });
const wanted = (id) => !only.length || only.includes(id);

/** Texture sizes: the sheet, full and low. */
const SIZE = 1024;
const LOW = 512;

const CLIPS = {
  m: [
    ['m_idle_neutral_01', { name: 'Idle' }],
    ['m_idle_neutral_02', { name: 'Idle2' }],
    ['m_idle_look_around_03', { name: 'Idle3' }],
    ['m_walk_neutral', { name: 'Walk', stride: true }],
    ['m_walk_fast_02', { name: 'Brisk', stride: true }],
    ['m_run_neutral', { name: 'Run', stride: true }],
    ['m_run_fast_01', { name: 'Sprint', stride: true }],
    ['m_sit_table_idle_neutral_02', { name: 'Sit', to: 18 }],
  ],
  f: [
    ['f_idle_neutral_02', { name: 'Idle' }],
    ['f_idle_neutral_03', { name: 'Idle2' }],
    ['f_idle_move_leg_01', { name: 'Idle3' }],
    ['f_walk_neutral_01', { name: 'Walk', stride: true }],
    ['f_walk_fast_02', { name: 'Brisk', stride: true }],
    ['f_run_neutral_02', { name: 'Run', stride: true }],
    ['f_run_fast_01', { name: 'Sprint', stride: true }],
    ['f_sit_table_idle_neutral_02', { name: 'Sit', to: 18 }],
  ],
};

/** A part (and its list of islands) without the islands `gone` picks. */
function without(p, isl, gone) {
  const by = (a, w) => a.filter((_, i) => !gone(isl.of[Math.floor(i / w / 3)]));
  const out = { ...p, pos: by(p.pos, 3), nor: by(p.nor, 3), uv: by(p.uv, 2), joint: by(p.joint, 4), weight: by(p.weight, 4) };
  out.n = out.pos.length / 3;
  isl.of = isl.of.filter((k) => !gone(k));
  return out;
}

/** Where on a part the point (u, v) of its map is. */
function placeAt(p, u, v) {
  for (let t = 0; t < p.n; t += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2, 3, 4, 5].map((e) => p.uv[t * 2 + e]);
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-12) continue;
    const a = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / d;
    const b = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / d;
    if (a < 0 || b < 0 || a + b > 1) continue;
    return [0, 1, 2].map((e) => +(a * p.pos[t * 3 + e] + b * p.pos[t * 3 + 3 + e] + (1 - a - b) * p.pos[t * 3 + 6 + e]).toFixed(4));
  }
  throw new Error('nothing on the map there');
}

const sizes = [];
function put(file, bytes) {
  writeFileSync(join(OUT, file), bytes);
  const gz = gzipSync(bytes, { level: 9 }).length;
  sizes.push({ file, bytes: bytes.length, gz });
  return gz;
}
const kb = (n) => `${Math.round(n / 1024)} KB`;

for (const [sex, from] of [['m', 'Business_Male_03'], ['f', 'Female_Party_02']]) {
  if (!wanted(`rig-${sex}`)) continue;
  const local = toLocal(gamePose(readAvatar(avatars, from).root));
  const clips = CLIPS[sex].map(([file, o]) => readClip(anims, file, o));
  const gz = put(`person-rig-${sex}.glb`, await writeRig(local, clips));
  console.log(`rig-${sex}`.padEnd(12), kb(gz), clips.map((c) => `${c.name} ${c.duration.toFixed(1)}s ${c.tracks.reduce((s, t) => s + t.times.length, 0)}k${c.stride ? ` ${c.stride.toFixed(2)}m` : ''}`).join(', '));
}

for (const [id, r] of Object.entries(BODIES)) {
  if (!wanted(id)) continue;
  const f = id.startsWith('f');
  const av = readAvatar(avatars, r.from);
  let p = partOf(av, 'body');
  const isl = islands(p);
  if (r.drop) p = without(p, isl, (k) => r.drop.includes(k));
  const over = r.waistcoat === undefined ? null : paint(p, isl, r.waistcoat);
  const t = await bodyTextures(r, p, isl, av, SIZE, over);
  if (over) p = cut(p, isl, r.waistcoat);
  const parts = [p];
  // the staff's bow tie at the collar, and the badge on the wearer's left breast
  const neckY = f ? 1.405 : 1.462;
  if (r.bow) {
    const z = Math.max(frontAt([p], 0, neckY), frontAt([p], 0.02, neckY), frontAt([p], -0.02, neckY));
    for (const g of bowTie([0, neckY, z + 0.006])) parts.push(solid(g, 'Chest', t.silk));
  }
  const by = f ? 1.262 : 1.315;
  const bx = f ? 0.088 : 0.098;
  const z = [[0, 0], [0.02, 0], [0, 0.02]].map(([dx, dy]) => frontAt([p], bx + dx, by + dy));
  const bar = solid(badge([bx, by, Math.max(...z.slice(0, 2)) + 0.0015], [Math.atan2(z[0] - z[2], 0.02), Math.atan2(z[0] - z[1], 0.02)]), 'Chest', t.brass);
  if (r.bow) parts.push(bar);
  const m = weld(parts, t.kindAt);
  const far = lighter(m, 0.36);
  const full = compact(m, m.index, [far]);
  const extra = r.bow ? null : weld([bar], () => 0);
  const gz = put(`person-${id}.glb`, await writePiece(full, [full.index, full.others[0]], await encode(t), extra));
  // (the neckline whole: thinned, a collar goes ragged, right under the face)
  const small = compact(m, lighter(m, 0.3, 0.04, undefined, (x, y, z) => y > neckY - 0.075 && Math.abs(x) < 0.115 && z > -0.02));
  const lowGz = put(`person-${id}-low.glb`, await writePiece(small, [small.index], await encode(t, { size: LOW, relief: 0, color: 72 }), extra));
  console.log(id.padEnd(12), r.from.padEnd(20), kb(gz), 'low', kb(lowGz), `${full.index.length / 3} / ${far.length / 3} tris, ${full.count} verts, low ${small.index.length / 3}`);
}

for (const [id, r] of Object.entries(HEADS)) {
  const key = `head-${id}`;
  if (!wanted(key)) continue;
  const av = readAvatar(avatars, r.from);
  let head = partOf(av, 'head');
  const isl = islands(head);
  const eye = gamePose(av.root)[INDEX.get('Eye.L')].p.toArray();
  head = atRest(head, r.face);
  // the middle of the lips, for what is worn or held there (every face is on the same map)
  const mouth = placeAt(head, 0.5, 0.3985);
  const lips = [0.453, 0.475, 0.5, 0.525, 0.547].map((u) => placeAt(head, u, 0.3985));
  // the inside of the mouth is never seen: the lips stay closed
  const teeth = isl.boxes.map((b) => (b.x0 + b.x1) / 2 < 0.19 && b.y0 > 0.58 && b.tris < 170 && (id.startsWith('f') ? b.y > 1.53 && b.y < 1.565 : b.y > 1.59 && b.y < 1.64));
  if (process.env.ISLANDS) isl.boxes.forEach((b, k) => (b.x0 + b.x1) / 2 < 0.25 && b.y0 > 0.55 && console.log(key, k, teeth[k] ? 'out ' : 'KEPT', b.tris, [b.x0, b.y0, b.x1, b.y1].map((v) => v.toFixed(3)).join(' '), 'y', b.y?.toFixed(3)));
  head = without(head, isl, (k) => teeth[k] || r.drop?.includes(k));
  let cards = av.parts.includes('opacity') ? atRest(partOf(av, 'opacity'), r.face) : null;
  const cardIsl = cards && islands(cards);
  if (r.dropCards) cards = without(cards, cardIsl, (k) => r.dropCards.includes(k));
  const t = await headTextures({ ...r, eye }, head, isl, cards, cardIsl, av, SIZE);
  head = roundEyes(head, (k) => t.ball[k]);
  if (r.neck) head = thickNeck(head, eye, r.neck);
  if (cards) cards = rounded(cards, eye, (k) => t.lash[k]);
  const parts = [head];
  const skirt = neckSkirt(head, eye[1] - 0.13);
  if (skirt.n > 900) console.warn(`${id}: ${skirt.n / 3} triangles under the neck`);
  if (cards) {
    // seen from both sides
    const back = { ...cards, pos: [], nor: [], uv: [], joint: [], weight: [] };
    for (let k = 0; k < cards.n; k += 3) {
      for (const c of [k, k + 2, k + 1]) {
        back.pos.push(...cards.pos.slice(c * 3, c * 3 + 3));
        back.nor.push(...cards.nor.slice(c * 3, c * 3 + 3));
        back.uv.push(...cards.uv.slice(c * 2, c * 2 + 2));
        back.joint.push(...cards.joint.slice(c * 4, c * 4 + 4));
        back.weight.push(...cards.weight.slice(c * 4, c * 4 + 4));
      }
    }
    parts.push(cards, back);
  }
  const m = weld([...parts, skirt, solid(lining(lips, head), 'Head', t.dark)], t.kindAt);
  // further off: the face simplified, the cards' outer sides only
  const lite = (share, error) => Uint32Array.from([...lighter(m, share, error, m.ranges[0]), ...(cards ? lighter(m, share * 1.4, 0.3, m.ranges[1]) : []), ...lighter(m, 1, 0, m.ranges[parts.length])]);
  const full = compact(m, m.index, [lite(0.34, 0.03)]);
  const gz = put(`person-${key}.glb`, await writePiece(full, [full.index, full.others[0]], await encode(t, { color: 82, normal: 76, relief: SIZE / 2 }), null, { mouth }));
  // on a phone, up close: the face whole (thinned, a mouth goes crooked), the rest of the head lighter
  const face = (x, y, z) => y < eye[1] - 0.15 || (Math.abs(x) < 0.068 && y > eye[1] - 0.125 && y < eye[1] + 0.085 && z > eye[2] - 0.05);
  const near = Uint32Array.from([...lighter(m, 0.5, 0.009, m.ranges[0], face), ...(cards ? lighter(m, 0.75, 0.05, m.ranges[1]) : []), ...lighter(m, 1, 0, m.ranges[parts.length]), ...m.index.slice(...m.ranges[parts.length + 1])]);
  const small = compact(m, near, [lite(0.28, 0.05)]);
  const lowGz = put(`person-${key}-low.glb`, await writePiece(small, [small.index, small.others[0]], await encode(t, { size: LOW, relief: 0, color: 74 }), null, { mouth }));
  console.log(key.padEnd(12), r.from.padEnd(20), kb(gz), 'low', kb(lowGz), `${full.index.length / 3} / ${full.others[0].length / 3} tris, ${full.count} verts, low ${small.index.length / 3} / ${small.others[0].length / 3}`);
  if (process.env.PEEK) {
    const sharp = (await import('sharp')).default;
    const img = await encode(t);
    await sharp(img.color).flatten({ background: '#f0f' }).toFile(join(process.env.PEEK, `${key}-color.png`));
    await sharp(img.mask).toFile(join(process.env.PEEK, `${key}-mask.png`));
  }
}

if (wanted('credits')) {
  const list = join(OUT, 'credits.json');
  const rest = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')).filter((c) => !c.file.startsWith('person-')) : [];
  const from = 'https://github.com/microsoft/Microsoft-Rocketbox';
  const line = (file, avatar) => ({ file, from: avatar, author: 'Microsoft (Rocketbox)', license: 'MIT', url: from });
  const people = [
    ...['m', 'f'].map((s) => line(`person-rig-${s}.glb`, `Animations: ${CLIPS[s].map(([f]) => f).join(', ')}`)),
    ...Object.entries(BODIES).map(([id, r]) => line(`person-${id}.glb`, r.from)),
    ...Object.entries(HEADS).map(([id, r]) => line(`person-head-${id}.glb`, r.from)),
  ];
  writeFileSync(list, JSON.stringify([...people, ...rest], null, 1) + '\n');
}

const sum = (l, k) => l.reduce((s, x) => s + x[k], 0);
const low = sizes.filter((s) => s.file.endsWith('-low.glb'));
const high = sizes.filter((s) => !s.file.endsWith('-low.glb'));
console.log(`full ${kb(sum(high, 'gz'))} gzipped, low ${kb(sum(low, 'gz'))}`);
