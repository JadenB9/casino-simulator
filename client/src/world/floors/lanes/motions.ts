// How a body bowls (gestures.ts has the format: x to its left, y up, z ahead; hands from between the
// shoulders in arm lengths, given for the right side).

import type { Pose, Vec } from '../../gestures.ts';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

type Key = readonly [number, Vec];
function along(keys: readonly Key[], t: number): Vec {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]![0]) i++;
  const [ta, a] = keys[i]!;
  const [tb, b] = keys[i + 1]!;
  const k = ease(clamp((t - ta) / (tb - ta)));
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
}

/** The right hand through the four steps: out, down, back, through, and up after the ball. */
const SWING: readonly Key[] = [
  [0, [-0.2, -0.5, 0.48]],
  [0.3, [-0.28, -0.42, 0.8]],
  [0.52, [-0.37, -0.98, 0.1]],
  [0.76, [-0.4, -0.62, -0.74]],
  [1, [-0.34, -0.98, 0.16]],
  [1.18, [-0.26, -0.3, 0.92]],
  [1.42, [-0.16, 0.42, 0.78]],
];
/** And the left: under the ball, then out to the side for balance. */
const OFF: readonly Key[] = [
  [0, [0.06, -0.56, 0.46]],
  [0.34, [-0.1, -0.5, 0.7]],
  [0.62, [-0.82, -0.46, 0.2]],
  [1, [-0.88, -0.3, -0.18]],
  [1.4, [-0.86, -0.34, 0.06]],
];

/** Standing with the ball, looking down the lane: breathing, a little weight from foot to foot. */
export function address(t: number): Pose {
  const b = Math.sin(t * 1.7) * 0.012;
  return {
    handR: { at: [-0.2, -0.5 + b, 0.48], elbow: [-0.5, -0.8, -0.5], palm: [0.1, 1, 0.1], fingers: [0.3, 0, 1], fist: 0.25 },
    handL: { at: [0.06, -0.56 + b, 0.46], elbow: [-0.6, -0.8, -0.4], palm: [0.5, 1, 0], fingers: [0.4, 0, 1], fist: 0.2 },
    torso: [0.1 + b, 0, 0],
    head: [0.03, Math.sin(t * 0.6) * 0.04, 0],
    legs: 0,
  };
}

/**
 * The walk up (`p` 0 to 1, the ball leaves the hand at 1) and after it (`p` past 1 goes on in the
 * same time). The steps are the walk's own; the last is a slide on the left foot, the right behind.
 */
export function delivery(p: number): Pose {
  const slide = ease(clamp((p - 0.8) / 0.2));
  const up = ease(clamp((p - 1.75) / 0.5));
  const low = slide * (1 - up);
  const at = along(SWING, p);
  const off = along(OFF, p);
  return {
    handR: { at: [mix(at[0], -0.3, up), mix(at[1], -0.95, up), mix(at[2], 0.08, up)], elbow: [-0.4, 0.1, -1], palm: [0.15, p < 0.3 ? 1 : 0.2, 1], fist: p < 1 ? 0.35 : 0.1 },
    handL: { at: [mix(off[0], -0.3, up), mix(off[1], -0.95, up), mix(off[2], 0.08, up)], elbow: [-1, -0.2, -0.5], palm: [0, -1, 0.2], fist: 0 },
    torso: [mix(0.1, 0.34, clamp(p)) * (1 - up), 0.1 * low, 0],
    hips: [0.22 * low, 0, 0],
    chest: [0.06 * low, -0.12 * low, 0],
    head: [-0.34 * low, 0, 0],
    pelvis: [0, -0.2 * low, 0.04 * low],
    footL: { at: [-0.05, 0, 0.3], toe: 0.05, knee: [0, 0, 1] },
    footR: { at: [0.1, 0.03, -0.66], toe: 0.3, heel: 0.9, knee: [0.1, -0.5, 1] },
    legs: low,
  };
}

/** How far along the approach the body is at `p` (0 to 1): slow, then quick, sliding to a stop. */
export const walked = (p: number): number => {
  const k = clamp(p);
  return k < 0.9 ? 0.25 * k + 0.83 * k * k : 1 - (1 - (0.25 * 0.9 + 0.83 * 0.81)) * ((1 - k) / 0.1) ** 2;
};
