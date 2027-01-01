// How a body putts (gestures.ts has the format: x to its left, y up, z ahead; hands from between the
// shoulders in arm lengths, given for the right side). Right-handed the ball goes off to the body's
// left; `side` -1 is the same the other way round, for a ball that lies against a wall.

import type { Pose } from '../../gestures.ts';

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (k: number) => {
  const t = clamp(k);
  return t * t * (3 - 2 * t);
};

/** How far the putter's head swings for a putt of `v` cm/s (m). */
export const reach = (v: number): number => 0.1 + 0.36 * clamp(v / 600);

/** Where the putter's head is along the line, in swings: back to -1, through the ball (0) at p = 1, on to 0.8. */
export function swing(p: number): number {
  if (p <= 0) return 0;
  if (p < 0.56) return -ease(p / 0.56);
  if (p < 1) return -1 + ((p - 0.56) / 0.44) ** 1.8;
  if (p < 2.4) return 0.8 * Math.sin(clamp((p - 1) / 0.5) * (Math.PI / 2));
  return 0.8 * (1 - ease((p - 2.4) / 0.8));
}

/** Over the ball with the putter down behind it; `off`: the head's way along the line (m). */
function over(off: number, up: number, side: number, look: number): Pose {
  // (the hands go less than half as far as the head, the shoulders turn with them)
  const x = (off * 0.42 * side) / 0.55;
  const y = mix(-0.84, -0.9, up) + Math.abs(x) * 0.08;
  const z = mix(0.43, 0.3, up);
  const low = side > 0 ? 0.06 : -0.02;
  return {
    handR: { at: [x - 0.015, y - low, z], elbow: [-0.55, -0.5, -0.7], palm: [1, 0.1, -0.15], fingers: [0.15, -0.75, 0.65], fist: 0.82, thumb: 'tuck' },
    handL: { at: [-x - 0.015, y - 0.04 + low, z], elbow: [-0.55, -0.5, -0.7], palm: [1, 0.1, -0.15], fingers: [0.15, -0.75, 0.65], fist: 0.82, thumb: 'tuck' },
    hips: [mix(0.2, 0.05, up), 0, 0],
    torso: [mix(0.2, 0.05, up), 0, -x * 0.1],
    chest: [mix(0.08, 0.02, up), x * 0.22, -x * 0.16],
    head: [mix(0.3, 0.06, up), look * side, 0],
    pelvis: [0, -0.03 * (1 - up), -0.07 * (1 - up)],
    footR: { at: [-0.15, 0, 0.02], toe: 0.16, knee: [0, 0, 1] },
    footL: { at: [-0.15, 0, 0.02], toe: 0.2, knee: [0, 0, 1] },
    legs: 1,
  };
}

/** Waiting over the ball: a breath, a look down the line now and then. */
export function address(t: number, side: number): Pose {
  const glance = ease((Math.sin(t * 0.55) - 0.82) / 0.12);
  return over(Math.sin(t * 1.6) * 0.006, 0.02 * Math.sin(t * 1.9), side, glance * 0.9);
}

/** The stroke: `p` 0 to 1 back and through to the ball, past 1 after it; `v` how hard (cm/s). */
export function stroke(p: number, v: number, side: number): Pose {
  const follow = ease((p - 1.25) / 0.9);
  return over(swing(p) * reach(v), follow * 0.55, side, follow * 1.05);
}
