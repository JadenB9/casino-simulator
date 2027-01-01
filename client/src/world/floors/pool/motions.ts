// How a body swims, slides and dives (gestures.ts has the format: x to its left, y up, z ahead;
// hands from between the shoulders in arm lengths, given for the right side). A swimmer is posed
// standing and then tipped over as a whole (`flip`), so "up" in these poses is ahead in the water.

import type { Hand, Pose, Vec } from '../../gestures.ts';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const mixV = (a: Vec, b: Vec, k: number): Vec => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

/** One arm of the crawl at `a` radians round: reaching ahead, pulling down under the body, out and over. */
function crawlArm(a: number): Hand {
  const pull = Math.max(0, Math.sin(a));
  const over = Math.max(0, -Math.sin(a));
  return {
    at: [-0.16 - 0.34 * over, 0.94 * Math.cos(a), 0.62 * pull - 0.3 * over],
    elbow: [-1, 0.25, -0.5 * over + 0.1],
    palm: [0, -0.35, 1],
    fist: 0.06,
  };
}

const scull = (a: number): Hand => ({ at: [-0.66 + 0.12 * Math.cos(a), -0.5, 0.42 + 0.14 * Math.sin(a)], elbow: [-0.7, -0.6, -0.6], palm: [0.25 * Math.sin(a), -1, 0], fingers: [-0.6, 0, 1], fist: 0.05 });

const blendHand = (a: Hand, b: Hand, w: number) => (w <= 0 ? a : w >= 1 ? b : { a, b, w });

/** In the water: `k` 0 treading, 1 swimming; `t` its own clock (s); `stroke` how far round the arms are. */
export function swim(t: number, k: number, stroke: number): Pose {
  const w = ease(clamp(k));
  const kick = Math.sin(t * 13) * 0.14;
  const pedal = t * 4.4;
  const foot = (s: number) => {
    const a = pedal + (s > 0 ? 0 : Math.PI);
    return { at: mixV([-0.13, 0.16 + 0.09 * Math.sin(a), 0.03 + 0.15 * Math.cos(a)], [-0.09, 0.03, kick * s], w), heel: mix(0.8, 1.3, w), toe: 0.05, knee: [0, 0, 1] as Vec };
  };
  return {
    handR: blendHand(scull(t * 3.6), crawlArm(stroke), w),
    handL: blendHand(scull(t * 3.6 + 0.4), crawlArm(stroke + Math.PI), w),
    torso: [mix(0.06, -0.04, w), 0.24 * Math.sin(stroke) * w, 0],
    chest: [0, 0.14 * Math.sin(stroke) * w, 0],
    neck: [-0.34 * w, 0, 0],
    head: [mix(-0.06, -0.5, w), 0.2 * Math.sin(stroke) * w, 0],
    footR: foot(1),
    footL: foot(-1),
    flip: Math.max(1e-5, 1.36 * w),
    hop: mix(0.035 * Math.sin(t * 2.1), 0.36 + 0.02 * Math.sin(stroke * 2), w),
  };
}

/** Sat back in the slide, feet first, the hands in the air over the drop. */
export function sliding(t: number, up: number): Pose {
  const w = ease(clamp(up));
  const shake = Math.sin(t * 11) * 0.03;
  return {
    bodyAt: [0, 0.17, 0],
    body: [-0.62, 0, 0],
    torso: [0.2, Math.sin(t * 3) * 0.05, 0],
    neck: [0.18, 0, 0],
    head: [0.16, 0, 0],
    footR: { at: [-0.1, 0.12, 0.86], heel: -0.7, toe: 0.1, knee: [0, 1, 0.3], free: 1 },
    footL: { at: [-0.1, 0.14, 0.82], heel: -0.7, toe: 0.1, knee: [0, 1, 0.3], free: 1 },
    handR: blendHand({ at: [-0.4, -0.72, 0.2], elbow: [-1, 0, -0.4], palm: [0, -1, 0], fist: 0.2 }, { at: [-0.42, 0.86 + shake, 0.1], elbow: [-1, 0, -0.2], palm: [0, 0, 1], fist: 0 }, w),
    handL: blendHand({ at: [-0.4, -0.72, 0.2], elbow: [-1, 0, -0.4], palm: [0, -1, 0], fist: 0.2 }, { at: [-0.42, 0.86 - shake, 0.1], elbow: [-1, 0, -0.2], palm: [0, 0, 1], fist: 0 }, w),
  };
}

/** On the board's end, the spring going down and up under you (`dip` 0-1). */
export function spring(t: number, dip: number): Pose {
  const b = Math.sin(t * 1.6) * 0.01;
  const d = ease(clamp(dip));
  return {
    handR: { at: [mix(-0.28, -0.3, d), mix(-0.94 + b, -0.5, d), mix(0.06, -0.55, d)], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fist: 0.08 },
    handL: { at: [mix(-0.28, -0.3, d), mix(-0.94 + b, -0.5, d), mix(0.06, -0.55, d)], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fist: 0.08 },
    torso: [0.3 * d, 0, 0],
    head: [-0.16 * d, 0, 0],
    pelvis: [0, -0.24 * d, -0.06 * d],
    footR: { at: [-0.08, 0, 0.05], toe: 0.1, knee: [0, 0, 1] },
    footL: { at: [-0.08, 0, 0.05], toe: 0.1, knee: [0, 0, 1] },
  };
}

/** In the air: `tuck` 0 stretched out, 1 rolled up small. */
export function flying(tuck: number, rise: number): Pose {
  const k = ease(clamp(tuck));
  const up = ease(clamp(rise));
  const arm: Hand = { at: [mix(-0.3, -0.07, up), mix(-0.6, 0.99, up), mix(0.5, 0.06, up)], elbow: [-1, 0, 0.1], palm: [0, 0, 1], fingers: [0, 1, 0], fist: 0 };
  const hug: Hand = { at: [-0.2, -0.56, 0.5], elbow: [-1, -0.3, 0], palm: [0.6, 0, -1], fingers: [0.3, -1, 0], fist: 0.3 };
  const h = blendHand(arm, hug, k);
  return {
    handR: h,
    handL: h,
    torso: [0.72 * k, 0, 0],
    chest: [0.3 * k, 0, 0],
    neck: [0.3 * k, 0, 0],
    head: [0.3 * k, 0, 0],
    footR: { at: [-0.08, 0.02 + 0.5 * k, 0.02 + 0.26 * k], heel: mix(1.35, 0.5, k), toe: 0.02, knee: [0, 0.4 * k, 1] },
    footL: { at: [-0.08, 0.02 + 0.5 * k, 0.02 + 0.26 * k], heel: mix(1.35, 0.5, k), toe: 0.02, knee: [0, 0.4 * k, 1] },
  };
}
