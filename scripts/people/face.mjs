// A face at rest, and its eyes.
//
// The avatars were scanned blank: lips pressed flat, lids wide open, brows still. Looked at by one,
// that reads as a stare. Each face has the bones it was animated with (28 of them, weighted vertex
// by vertex), so it is posed here the way a person in good company stands about: the corners of the
// mouth up and out, the cheeks with them, the lower lids following, the brows eased, the upper lids
// a little down. The pose is baked into the mesh: the game's rig has no bones in the face but the
// eyes and the upper lids.

import { toLinear } from './raster.mjs';

/** How far each of the face's bones goes, in millimetres: [out (away from the middle), up, forward]. */
const REST = {
  MouthCorner: [2.5, 3.3, -1.2],
  Caninus: [1.1, 1.6, 0.2],
  Cheek: [0.8, 2.5, 1.2],
  Masseter: [0.3, 0.5, 0.2],
  Upperlip: [0.7, 0.35, -0.2],
  MUpperLip: [0, -0.1, -0.1],
  MouthBottom: [0.9, 1.15, -0.1],
  MBottomLip: [0, 0.5, 0],
  MNose: [0, 0.15, 0],
  InnerEyebrow: [0.2, 0.9, 0],
  MMiddleEyebrow: [0, 0.5, 0],
  OuterEyebrow: [0.1, 0.35, 0],
  EyeBlinkBottom: [0, 0.75, 0.1],
  EyeBlinkTop: [0, -0.55, 0],
};

/**
 * The part (a head, or its hair cards: lashes go with their lids) with its face at rest. `how` turns
 * the whole pose up or down, or single bones of it: { smile: 1.2, EyeBlinkTop: 2 }.
 */
export function atRest(p, how = {}) {
  const moves = p.bones.map((b) => {
    const name = b.replace('Bip01_', '');
    const side = /^[LR](?=[A-Z])/.test(name) ? (name[0] === 'L' ? 1 : -1) : 0;
    const key = name in REST ? name : name.slice(1);
    const m = REST[key];
    if (!m) return null;
    const k = ((how[key] ?? 1) * (/Lid|Blink|brow/.test(key) ? 1 : (how.smile ?? 1))) / 1000;
    return [m[0] * k * side, m[1] * k, m[2] * k];
  });
  const pos = p.pos.slice();
  for (let i = 0; i < p.n; i++) {
    for (let e = 0; e < 4; e++) {
      const m = moves[p.joint[i * 4 + e]];
      const w = p.weight[i * 4 + e];
      if (m && w > 0) for (let x = 0; x < 3; x++) pos[i * 3 + x] += m[x] * w;
    }
  }
  // the normals turn by as much as the surface did
  const was = smooth(p.pos, p.n);
  const is = smooth(pos, p.n, p.pos);
  const nor = p.nor.slice();
  for (let i = 0; i < p.n; i++) {
    const v = [0, 1, 2].map((x) => nor[i * 3 + x] + is[i * 3 + x] - was[i * 3 + x]);
    const l = Math.hypot(...v) || 1;
    for (let x = 0; x < 3; x++) nor[i * 3 + x] = v[x] / l;
  }
  return { ...p, pos, nor };
}

/** Smooth normals of a triangle soup, corners at the same place (in `at`) sharing one. */
function smooth(pos, n, at = pos) {
  const sum = new Map();
  const key = (i) => `${Math.round(at[i * 3] * 2e4)},${Math.round(at[i * 3 + 1] * 2e4)},${Math.round(at[i * 3 + 2] * 2e4)}`;
  const keys = Array.from({ length: n }, (_, i) => key(i));
  for (let t = 0; t < n; t += 3) {
    const [a, b, c] = [t, t + 1, t + 2].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
    const u = b.map((x, e) => x - a[e]);
    const v = c.map((x, e) => x - a[e]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let i = t; i < t + 3; i++) {
      const s = sum.get(keys[i]) ?? [0, 0, 0];
      for (let e = 0; e < 3; e++) s[e] += f[e];
      sum.set(keys[i], s);
    }
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = sum.get(keys[i]);
    const l = Math.hypot(...s) || 1;
    for (let e = 0; e < 3; e++) out[i * 3 + e] = s[e] / l;
  }
  return out;
}

/**
 * Hair cards lit as the one head of hair they stand for: each lock's own normal mostly given up for
 * the way out from the middle of the skull (and of the neck, for hair that hangs). Flat cards that
 * each keep their own read as tiles.
 */
export function rounded(p, eye, isLash, share = 0.78) {
  const nor = p.nor.slice();
  const top = eye[1] + 0.045;
  const back = eye[2] - 0.085;
  for (let i = 0; i < p.n; i++) {
    if (isLash(Math.floor(i / 3))) continue;
    const y = p.pos[i * 3 + 1];
    const c = [0, Math.min(top, y + 0.02), back];
    const d = c.map((x, e) => p.pos[i * 3 + e] - x);
    const l = Math.hypot(...d) || 1;
    const v = d.map((x, e) => (x / l) * share + nor[i * 3 + e] * (1 - share));
    const m = Math.hypot(...v) || 1;
    for (let e = 0; e < 3; e++) nor[i * 3 + e] = v[e] / m;
  }
  return { ...p, nor };
}

/**
 * An eyeball's normals straight out from its middle: the scans' are uneven, and a glint shows it. The
 * middle is the centre of the ball that fits it best (its bone sits up to two millimetres off).
 */
export function roundEyes(p, isEye) {
  const nor = p.nor.slice();
  for (const side of [1, -1]) {
    const on = [];
    for (let i = 0; i < p.n; i++) if (isEye(Math.floor(i / 3)) && p.pos[i * 3] * side > 0) on.push(i);
    if (!on.length) continue;
    const c = centreOf(on.map((i) => p.pos.slice(i * 3, i * 3 + 3)));
    for (const i of on) {
      const d = c.map((x, e) => p.pos[i * 3 + e] - x);
      const l = Math.hypot(...d) || 1;
      for (let e = 0; e < 3; e++) nor[i * 3 + e] = d[e] / l;
    }
  }
  return { ...p, nor };
}

/** A neck this much wider, from under the jaw down: a thin one leaves a gap in another's collar. */
export function thickNeck(p, eye, by) {
  const pos = p.pos.slice();
  for (let i = 0; i < p.n; i++) {
    const t = Math.min(1, Math.max(0, (eye[1] - 0.1 - pos[i * 3 + 1]) / 0.05));
    // (the jaw and chin in front of it stay as they are)
    const jaw = pos[i * 3 + 1] > eye[1] - 0.15 ? Math.min(1, Math.max(0, (pos[i * 3 + 2] - eye[2] + 0.025) / 0.03)) : 0;
    pos[i * 3] *= 1 + (by - 1) * t * t * (3 - 2 * t) * (1 - jaw);
  }
  return { ...p, pos };
}

/** The centre of the sphere nearest to all the points (least squares: |q|^2 = 2 c.q + k). */
function centreOf(points) {
  const m = [0, 1, 2].map((e) => points.reduce((a, q) => a + q[e], 0) / points.length);
  const A = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]);
  for (const q of points) {
    const d = m.map((x, e) => (q[e] - x) * 100);
    const row = [2 * d[0], 2 * d[1], 2 * d[2], 1];
    const s = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) A[i][j] += row[i] * row[j];
      A[i][4] += row[i] * s;
    }
  }
  for (let i = 0; i < 4; i++) {
    let best = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(A[r][i]) > Math.abs(A[best][i])) best = r;
    [A[i], A[best]] = [A[best], A[i]];
    for (let r = 0; r < 4; r++) if (r !== i) {
      const f = A[r][i] / A[i][i];
      for (let j = i; j < 5; j++) A[r][j] -= f * A[i][j];
    }
  }
  return m.map((x, e) => x + A[e][4] / A[e][e] / 100);
}

// --- eyes --------------------------------------------------------------------------------------------

/** Where the eye's middle is on every avatar's map, and how far its iris reaches. */
export const EYE = { x: 0.2632, y: 0.9326, r: 0.0172 };
const PUPIL = 0.43;

/** Iris colours: the ring round the pupil, and the rest. */
export const IRIS = {
  brown: ['#6c4c2e', '#372416'],
  dark: ['#49331f', '#241811'],
  hazel: ['#855e2c', '#4b4627'],
  green: ['#7c6c3c', '#445541'],
  blue: ['#7c7a66', '#3b566b'],
  grey: ['#77705e', '#47575f'],
};

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth noise round a circle, `n` cells to the turn. */
function ring(a, n, seed) {
  const x = (a / (Math.PI * 2) + 1) * n;
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash((i % n) + seed) * (1 - u) + hash(((i + 1) % n) + seed) * u;
}
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hex = (h) => [1, 3, 5].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16)));

/**
 * An eye's colour (linear) at a point of the avatar's map, and how much of it is iris. The scans'
 * own have a studio's windows and the shade of lashes photographed into them: reflections that stay
 * put while the eye moves. These have none; the client puts a lamp's glint on them.
 */
export function eyeAt(x, y, colours, out) {
  const dx = (x - EYE.x) / EYE.r;
  const dy = (y - EYE.y) / EYE.r;
  const r = Math.hypot(dx, dy);
  const a = Math.atan2(dy, dx);
  const [inner, outer] = colours.map(hex);
  // the white: warm, pinker and darker toward the lids and the corners, in the upper lid's shade
  const rim = step(1.05, 2.5, r);
  const shade = (1 - 0.3 * step(0.1, 1.5, -dy)) * (1 - 0.42 * rim);
  const vein = 0.05 * rim * step(0.72, 0.95, ring(a + r * 0.22, 34, 5));
  const white = [0.64 - vein * 0.2, 0.575 - 0.06 * rim - vein, 0.53 - 0.08 * rim - vein].map((c) => c * shade);
  // the iris: fibres from the pupil out, lighter round it, a dark ring at the edge, and the light
  // that comes in from above gathered at the bottom
  const t = Math.min(1, Math.max(0, (r - PUPIL) / (1 - PUPIL)));
  const fibre = 0.62 + 0.5 * ring(a + 0.05 * Math.sin(r * 9), 62, 1) * (1 - 0.3 * t) + 0.34 * ring(a, 23, 2) + 0.16 * (ring(a, 140, 3) - 0.5);
  const ringed = step(0.1, 0.62, t + 0.16 * (ring(a, 19, 4) - 0.5));
  const lit = (1 - 0.45 * step(-0.1, 0.9, -dy)) * (1 + 0.5 * step(0.1, 0.85, dy) * step(0.25, 0.7, t));
  const edge = 1 - 0.85 * step(0.68, 1.0, r);
  const near = 0.55 + 0.45 * step(0, 0.16, t);
  const iris = inner.map((c, e) => (c * (1 - ringed) + outer[e] * ringed) * fibre * lit * edge * near);
  const hole = 1 - step(PUPIL - 0.035, PUPIL + 0.035, r + 0.012 * (ring(a, 30, 6) - 0.5));
  const on = 1 - step(0.95, 1.1, r);
  for (let e = 0; e < 3; e++) out[e] = (iris[e] * (1 - hole) + 0.004 * hole) * on + white[e] * (1 - on);
  return on;
}
