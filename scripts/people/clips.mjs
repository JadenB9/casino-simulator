// The mocap clips, carried onto the game's rig: each bone's turn in its parent's frame, plus where
// Body and the two feet are (the feet hang from Root, planted where the mocap planted them).

import { join } from 'node:path';
import { THREE, loadFbx } from './fbx.mjs';
import { BONES, INDEX, gamePose, toLocal } from './rig.mjs';

const FPS = 30;
// (the spine's root shifts a little against the pelvis as the hips sway)
const MOVES = new Set(['Body', 'Foot.L', 'Foot.R', 'Abdomen']);
const FINGER = /^(Index|Middle|Ring|Pinky|Thumb)/;
const FACE = /^(Eye|Lid)/;

/**
 * One clip as tracks. `stride` takes the walk's or run's own progress out (the game moves the
 * body); `to` cuts it short, its end blended back into its start so it still loops.
 */
export function readClip(dir, file, { name, stride = false, to = 0 }) {
  const root = loadFbx(join(dir, `${file}.fbx`));
  const anim = root.animations[0];
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(anim).setLoop(THREE.LoopOnce, 1).play();
  const full = Math.round(anim.duration * FPS);
  const n = to ? Math.round(to * FPS) : full;
  const at = (f) => {
    mixer.setTime(Math.min(f / FPS, anim.duration - 1e-5));
    root.updateMatrixWorld(true);
    return gamePose(root);
  };
  const first = at(0);
  const last = at(full);
  const body = INDEX.get('Body');
  const dz = stride ? last[body].p.z - first[body].p.z : 0;
  const frames = [];
  for (let f = 0; f <= n; f++) {
    const w = at(f);
    if (dz) for (const b of w) b.p.z -= (dz * f) / full;
    frames.push(toLocal(w));
  }
  // back to the start: a clip cut short over its last second, a cycle over its last few frames
  const tail = to ? FPS : stride ? 4 : 6;
  for (let f = n - tail; f <= n; f++) {
    const k = (f - (n - tail)) / tail;
    const s = k * k * (3 - 2 * k);
    frames[f].forEach((b, i) => {
      if (stride) return;
      b.p.lerp(frames[0][i].p, s);
      b.q.slerp(frames[0][i].q, s);
    });
  }
  if (stride) {
    // a cycle closes exactly: spread what little it misses by over the whole of it
    const end = frames[n].map((b, i) => ({ p: frames[0][i].p.clone().sub(b.p), q: frames[0][i].q.clone().multiply(b.q.clone().invert()) }));
    const one = new THREE.Quaternion();
    frames.forEach((fr, f) =>
      fr.forEach((b, i) => {
        b.p.addScaledVector(end[i].p, f / n);
        b.q.premultiply(one.clone().slerp(end[i].q, f / n));
      }),
    );
  }
  const tracks = [];
  BONES.forEach((b, i) => {
    if (!b.from || b.name === 'Hips' || FACE.test(b.name)) return;
    const q = frames.map((fr) => fr[i].q);
    for (let f = 1; f < q.length; f++) if (q[f].dot(q[f - 1]) < 0) q[f].set(-q[f].x, -q[f].y, -q[f].z, -q[f].w);
    const tol = FINGER.test(b.name) ? 0.02 : /Toe/.test(b.name) ? 0.015 : 0.0045;
    tracks.push({ bone: b.name, path: 'rotation', ...thin(q.map((x) => x.toArray()), tol, slerpGap) });
    if (MOVES.has(b.name)) tracks.push({ bone: b.name, path: 'translation', ...thin(frames.map((fr) => fr[i].p.toArray()), 0.0008, lerpGap) });
  });
  return { name, duration: n / FPS, stride: dz, tracks, frames };
}

const _a = new THREE.Quaternion();
const _b = new THREE.Quaternion();
const _c = new THREE.Quaternion();
/** How far (radians) a frame is from the slerp between two others. */
function slerpGap(v, a, b, i) {
  _a.fromArray(v[a]);
  _b.fromArray(v[b]);
  _c.fromArray(v[i]);
  return _a.slerp(_b, Math.min(1, (i - a) / (b - a))).angleTo(_c);
}
function lerpGap(v, a, b, i) {
  const k = Math.min(1, (i - a) / (b - a));
  return Math.hypot(...v[i].map((x, e) => x - (v[a][e] + (v[b][e] - v[a][e]) * k)));
}

/** Drop the keys the ones either side already give, within `tol` (Douglas-Peucker). */
function thin(v, tol, gap) {
  const keep = new Set([0, v.length - 1]);
  const work = [[0, v.length - 1]];
  while (work.length) {
    const [a, b] = work.pop();
    let worst = tol;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const g = gap(v, a, b, i);
      if (g > worst) {
        worst = g;
        at = i;
      }
    }
    if (at < 0) continue;
    keep.add(at);
    work.push([a, at], [at, b]);
  }
  let keys = [...keep].sort((a, b) => a - b);
  // a bone that never moves is one key
  if (keys.length === 2 && gap([v[0], v[0], v[v.length - 1]], 0, 1, 2) < tol) keys = [0];
  return { times: keys.map((k) => k / FPS), values: keys.map((k) => v[k]) };
}
