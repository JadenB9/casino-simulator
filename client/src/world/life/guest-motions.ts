// 2.1: what the guests do with their hands (guests.ts), as poses over time like the staff's
// (motions.ts): telling a story, laughing at it, pressing a machine's button, pointing something
// out, writing a slip, warming their hands, and the pianist's playing. Small and slow: people
// talking hardly ever wave their arms about.

import { beat, type Motion } from './motions.ts';
import { mirror, type Pose, type Turn } from './pose.ts';

const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
/** In over `a`, out over `b`, of a motion `dur` long. */
const env = (t: number, dur: number, a = 0.5, b = 0.6) => smooth(t / a) * (1 - smooth((t - (dur - b)) / b));
const scale = (p: Turn, k: number): Turn => [p[0] * k, p[1] * k, p[2] * k];

/** The right hand up in front, turning over as the words come. */
const talkRight = (dur: number, lift: number, pace: number): Motion => ({
  dur,
  pose: (t) => {
    const k = env(t, dur);
    const a = Math.sin(t * pace) * 0.5 + Math.sin(t * pace * 1.7 + 1) * 0.3;
    return {
      upperR: scale([-0.28 * lift, 0.06, -0.14 - 0.05 * a], k),
      lowerR: scale([-1.02 * lift - 0.16 * a, 0.36 + 0.14 * a, 0], k),
      handR: scale([0.1 * a, 0.3 * a, 0.15], k),
      head: [0.035 * a * k, 0.05 * Math.sin(t * pace * 0.6) * k, 0.03 * a * k],
      torso: [0.02 * a * k, 0.03 * a * k, 0],
    };
  },
});
/** Both hands, holding the size of the thing between them. */
const talkBoth = (dur: number, pace: number): Motion => ({
  dur,
  pose: (t) => {
    const k = env(t, dur);
    const a = Math.sin(t * pace);
    const upper: Turn = [-0.3, 0.05, -0.12 - 0.07 * a];
    const lower: Turn = [-0.98 - 0.1 * a, 0.3 - 0.12 * a, 0];
    return {
      upperR: scale(upper, k),
      lowerR: scale(lower, k),
      upperL: scale(mirror(upper), k),
      lowerL: scale(mirror(lower), k),
      head: [0.05 * a * k, 0.04 * Math.sin(t * 1.3) * k, 0],
      torso: [0.03 * k, 0, 0],
    };
  },
});
const left = (m: Motion): Motion => ({
  dur: m.dur,
  pose: (t) => {
    const p = m.pose(t);
    const out: Pose = { ...(p.head ? { head: mirror(p.head) } : {}), ...(p.torso ? { torso: mirror(p.torso) } : {}) };
    if (p.upperR) out.upperL = mirror(p.upperR);
    if (p.lowerR) out.lowerL = mirror(p.lowerR);
    if (p.handR) out.handL = mirror(p.handR);
    return out;
  },
});

/** Telling it, one way and another. With a drink in the right hand only the left ones do (`TALK_LEFT`). */
export const TALK: readonly Motion[] = [talkRight(3.4, 1, 3.1), talkRight(2.6, 0.8, 3.9), talkBoth(3.2, 2.7), left(talkRight(3, 0.9, 3.4))];
export const TALK_LEFT: readonly Motion[] = [left(talkRight(3.4, 1, 3.1)), left(talkRight(2.6, 0.8, 3.7))];

/** A laugh: the head goes back, the shoulders shake. */
export const LAUGH: Motion = {
  dur: 1.9,
  pose: (t) => {
    const k = env(t, 1.9, 0.3, 0.7);
    const s = Math.sin(t * 19) * 0.022 * k;
    return { head: [-0.2 * k + s, 0, 0.04 * k], neck: [-0.05 * k, 0, 0], torso: [-0.05 * k + s, 0, 0], shoulderR: [0, 0, s], shoulderL: [0, 0, -s] };
  },
};

/** Yes, go on: a nod or two. */
export const NOD: Motion = {
  dur: 1.3,
  pose: (t) => {
    const k = beat(t, 0.05, 0.6) + 0.7 * beat(t, 0.6, 1.2);
    return { head: [0.15 * k, 0, 0], neck: [0.04 * k, 0, 0] };
  },
};

/** Sat at a machine: the right hand goes out to the button, presses and comes back; the head comes up to the reels. */
export const SPIN: Motion = {
  dur: 1.7,
  pose: (t) => {
    const k = env(t, 1.7, 0.4, 0.7);
    const press = beat(t, 0.5, 0.85);
    return { torso: [0.05 * k, 0, 0], upperR: scale([-0.34 - 0.05 * press, 0.04, 0.06], k), lowerR: scale([0.22 + 0.1 * press, 0, 0], k), head: [0.1 * beat(t, 0.1, 1) - 0.05 * beat(t, 1, 1.7), 0, 0] };
  },
};

/** A small win: the fist comes up. */
export const WIN: Motion = {
  dur: 1.8,
  pose: (t) => {
    const k = env(t, 1.8, 0.25, 0.7);
    const shake = Math.sin(t * 13) * 0.1 * k;
    return { upperR: scale([-0.7 + shake, 0, -0.2], k), lowerR: scale([-1.0, 0.1, 0], k), head: [-0.1 * k, 0, 0], torso: [-0.05 * k, 0, 0] };
  },
};

/** Pointing something out, straight ahead. */
export const POINT: Motion = {
  dur: 2.3,
  pose: (t) => {
    const k = env(t, 2.3, 0.45, 0.7);
    return { upperR: scale([-1.05, 0.05, -0.06], k), lowerR: scale([-0.3, 0.1, 0], k), torso: [0.03 * k, 0.05 * k, 0] };
  },
};

/** Bent over the desk with a pen. */
export const WRITE: Motion = {
  dur: 6.5,
  pose: (t) => {
    const k = env(t, 6.5, 0.8, 0.9);
    const w = Math.sin(t * 11) * 0.03 + Math.sin(t * 2.1) * 0.06;
    return {
      torso: [0.24 * k, 0, 0],
      head: [0.32 * k, 0.05 * k, 0],
      upperR: scale([-0.62, 0.05 + w, 0.1], k),
      lowerR: scale([-0.72, 0.35 + w, 0], k),
      upperL: scale(mirror([-0.55, 0.05, 0.05]), k),
      lowerL: scale(mirror([-0.75, 0.55, 0]), k),
    };
  },
};

/** Both hands out to the fire, rubbed now and then. */
export const WARM: Motion = {
  dur: 5.5,
  pose: (t) => {
    const k = env(t, 5.5, 0.8, 0.9);
    const rub = Math.sin(t * 9) * 0.07 * beat(t, 2.4, 4.2);
    const upper: Turn = [-0.52 + rub, 0.05, 0.1];
    const lower: Turn = [-0.95, 0.42, 0];
    return { torso: [0.08 * k, 0, 0], upperR: scale(upper, k), lowerR: scale(lower, k), upperL: scale(mirror([-0.52 - rub, 0.05, 0.1]), k), lowerL: scale(mirror(lower), k) };
  },
};

/** The pianist: the hands along the keys and into them, the shoulders going with the music (`t` runs on for ever). */
export function playing(t: number): Pose {
  const drift = Math.sin(t * 0.42) * 0.14 + Math.sin(t * 0.97 + 1) * 0.07;
  const r = Math.sin(t * 5.2) * 0.5 + Math.sin(t * 7.8) * 0.5;
  const l = Math.sin(t * 2.6 + 0.6);
  const sway = Math.sin(t * 0.65);
  return {
    torso: [0.1 + 0.03 * Math.sin(t * 1.3), 0.04 * sway, 0.03 * sway],
    head: [0.16 + 0.05 * Math.sin(t * 1.3 + 0.4), 0.1 * sway, 0.04 * sway],
    upperR: [-0.18, drift, -0.06 - 0.1 * drift],
    lowerR: [0.05 + 0.05 * r, -0.12, 0],
    handR: [0.12 * r, 0, 0],
    upperL: mirror([-0.18, -drift * 0.6, -0.08]),
    lowerL: mirror([0.05 + 0.05 * l, -0.12, 0]),
    handL: mirror([0.1 * l, 0, 0]),
  };
}
