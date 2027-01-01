// How a body plays billiards (gestures.ts has the format).

import type { Pose } from '../../gestures.ts';

/** Bent over the shot, the bridge hand on the cloth; `draw` (0 to 1) is how far the cue is drawn back, `t` the breath. */
export function cueing(draw: number, t: number): Pose {
  const b = Math.sin(t * 1.6) * 0.006;
  return {
    handL: { at: [0.02, -0.52 + b, 0.94], elbow: [0.5, -0.7, -0.2], palm: [0, -1, 0.1], fingers: [-0.2, 0, 1], fist: 0.25 },
    handR: { at: [-0.3, -0.5 + b, 0.06 - 0.42 * draw], elbow: [-0.4, 0.85, -0.5], palm: [0.9, -0.2, 0], fingers: [0.1, -1, 0.1], fist: 0.9 },
    hips: [0.3, 0, 0],
    torso: [0.34, -0.14, 0],
    chest: [0.2, -0.12, 0],
    neck: [-0.3, 0.1, 0],
    head: [-0.42, 0.12, 0],
    pelvis: [0.03, -0.05, -0.2],
    footL: { at: [0.1, 0, 0.16], toe: 0.1, knee: [0, 0, 1] },
    footR: { at: [-0.12, 0, -0.34], toe: -0.35, knee: [-0.1, 0, 1] },
    legs: 1,
  };
}

/** Waiting, the cue upright at the side with both hands on it. */
export function leaning(t: number): Pose {
  const b = Math.sin(t * 1.3) * 0.01;
  return {
    handR: { at: [-0.06, -0.5 + b, 0.44], elbow: [-0.8, -0.6, -0.2], palm: [1, 0, 0], fingers: [0.2, 0, 1], fist: 0.85 },
    handL: { at: [0.02, -0.66 + b, 0.42], elbow: [0.8, -0.6, -0.2], palm: [1, 0, 0], fingers: [-0.2, 0, 1], fist: 0.85 },
    torso: [0.03, Math.sin(t * 0.5) * 0.04, 0],
    head: [0.1, Math.sin(t * 0.37) * 0.14, 0],
    legs: 0,
  };
}
