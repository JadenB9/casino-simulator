// The emotes as the body acts them out, and a dealer's motions: poses as functions of time, for
// Person (characters.ts) to solve onto the skeleton each frame.
//
// Everything is in the character's own frame (x to its left, y up, z forward) and given for the
// right side; the left mirrors. An arm is placed by where its hand goes (Hand), a leg by where its
// foot goes (Foot: the knee bends to reach it, so the feet stay on the floor as the hips drop), the
// spine by turns, and the whole body can hop, glide, spin and flip about its middle. Seated, each
// emote gets an upper-body version: nothing below the waist moves on a chair.

import type { EmoteId, FREE_EMOTES } from '../../../shared/src/protocol.ts';
import { FALL_S, fallPose, slumpPose } from './falls.ts';

type FreeEmote = (typeof FREE_EMOTES)[number];

export type BoneKey =
  | 'body'
  | 'shoulderR'
  | 'upperR'
  | 'lowerR'
  | 'shoulderL'
  | 'upperL'
  | 'lowerL'
  | 'head'
  | 'neck'
  | 'hips'
  | 'torso'
  | 'chest'
  | 'thighR'
  | 'shinR'
  | 'thighL'
  | 'shinL';

/** Radians about the character's x (left), y (up) and z (forward) axes, applied z, then x, then y. */
export type Turn = [number, number, number];
/** A point or a direction in the character's frame: x to its left, y up, z forward. */
export type Vec = [number, number, number];

/**
 * An arm as an emote holds it, given for the right arm (the left mirrors x: -x is out to the
 * right, +x across the body). Either the wrist goes to `at` (from the middle of the shoulders, in
 * arm lengths: shoulder to wrist, straight) with the elbow bending out toward `elbow`, or to
 * `knee` (metres from the knee on its own side: a hand on the knee), or the upper arm and the
 * forearm lie along `upper` and `fore`. Directions needn't be unit length.
 */
export interface Hand {
  at?: Vec;
  /** v1.10: or the wrist to this very point of the character's frame, metres (a hand on the floor). */
  place?: Vec;
  /** Metres further out than `at` (-x for the right hand): a hand's own thickness, which doesn't grow with the arm. */
  out?: number;
  knee?: Vec;
  elbow?: Vec;
  upper?: Vec;
  fore?: Vec;
  /** Which way the palm faces, and the way the fingers point (on along the forearm if not given). */
  palm: Vec;
  fingers?: Vec;
  /** The fingers curled into a fist, 0 to 1. */
  fist?: number;
  /** The thumb straight up along the index finger's side of the hand; 'tuck' folds it across the front of a fist (v6 law6). */
  thumb?: boolean | 'tuck';
  /** Everything above turns with the chest (a hand kept on the heart through a bow). */
  frame?: 'chest';
}

/** Two arm poses at once, `w` of the way from `a` to `b` (each solved, then blended). */
export interface HandMix {
  a: Hand;
  b: Hand;
  w: number;
}

/**
 * A foot as an emote places it, given for the right foot (the left mirrors x). `at` is where the
 * heel stands, metres from the character's origin on the floor (y lifts it off the floor).
 */
export interface Foot {
  at: Vec;
  /** Toes turned out, radians. */
  toe?: number;
  /** The heel raised about the ball of the foot, radians; below 0 the toes come up off the heel. */
  heel?: number;
  /** Which way the knee bends out toward (default ahead). */
  knee?: Vec;
  /** v1.10: how much `at` is the ankle's own place (1), not that of a foot standing on its ball (a knee or a shin on the floor). */
  free?: number;
}

export type PropId = 'bills' | 'trophy';

export type Pose = Partial<Record<BoneKey, Turn>> & {
  handR?: Hand | HandMix;
  handL?: Hand | HandMix;
  /** The hips (and the legs hung from them) moved, metres. Seated poses leave it out. */
  pelvis?: Vec;
  /** v1.10: or the middle of the hips at this very point (metres, y over the floor): falling, lying, kneeling. */
  bodyAt?: Vec;
  footR?: Foot;
  footL?: Foot;
  /** The whole body: up (a hop), back and forth (a glide), and turned about its middle (a backflip, a spin). */
  hop?: number;
  glide?: number;
  /** Radians about the character's x axis: going over backwards is negative. */
  flip?: number;
  /** Radians about the vertical. */
  spin?: number;
  /** v1.10: how much of the legs and hips is the pose's (default all): a running jump gives them back to the run. */
  legs?: number;
  /** v1.10: with a gun out, how much each hand is on it, how far it's up on the aim and how far the body turns with it (default all, on foot). */
  gun?: { right: number; left: number; up: number; twist: number };
};

/** v1.10: how a gesture goes this time: where from, how fast, what's in the hand. */
export interface How {
  /** A knock: the way the body is thrown, radians from the way it faces (+ to its left; pi is over backwards). */
  way: number;
  /** Which side leads. */
  side: 1 | -1;
  /** The pace it's done at, 0 standing to 1 at a run. */
  run: number;
  /** A gun in hand: 1 for one hand, 2 for two. */
  armed: 0 | 1 | 2;
}
const PLAIN: How = { way: Math.PI, side: 1, run: 0, armed: 0 };

export interface Gesture {
  dur: number;
  pose: (t: number, seated: boolean, how?: How) => Pose;
  /** v1.10: seconds to ease into it from whatever the body was doing, and out of it again. */
  ease?: readonly [number, number];
  /** v1.10: the hips and feet only join in while standing still: a walk goes on under it (an emote of the arms). */
  soft?: boolean;
  /** The dance's beat, seconds (its music keeps it: audio/beat.ts). */
  beat?: number;
  /** Something held while it plays (world/emote-props.ts). */
  prop?: PropId;
}

/** The point the body turns about for a flip or a spin, in the character's frame (metres). */
export const PIVOT: Vec = [0, 0.9, 0.05];

export const DOWN: Vec = [0, -1, 0];

/** The same turn for the left side: x stays, y and z change sign. */
export const mirror = (t: Turn): Turn => [t[0], -t[1], -t[2]];

/** Claps a second, and how long a clap lasts; the hands meet at every 1 / CLAP_RATE s. */
export const CLAP_RATE = 3;
export const CLAP_S = 2;
/** When a clap's hands meet, in seconds from its start (while the arms are fully up): its sound's cues. */
export const CLAP_TIMES: readonly number[] = [1, 2, 3, 4, 5].map((n) => n / CLAP_RATE);
/** How far a wrist is from the middle when the palms touch, in metres (on either body). */
const PALM = 0.054;

export function smooth(x: number): number {
  return x * x * (3 - 2 * x);
}

/** Up, then down again, between two moments of a gesture (0 outside them). */
export const beat = (t: number, t0: number, t1: number) => (t <= t0 || t >= t1 ? 0 : Math.sin((Math.PI * (t - t0)) / (t1 - t0)));
/** 0 before t0, 1 after t1, eased between. */
const ramp = (t: number, t0: number, t1: number) => smooth(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const mixV = (a: Vec, b: Vec, w: number): Vec => [mix(a[0], b[0], w), mix(a[1], b[1], w), mix(a[2], b[2], w)];
const mixT = mixV as (a: Turn, b: Turn, w: number) => Turn;
/** A triangle wave: -1 at 0, 1 at half a period, -1 again at a whole one. */
const tri = (x: number) => 1 - 4 * Math.abs(x - Math.floor(x) - 0.5);
/** A beat that snaps: 1 on it, falling away fast. */
const snap = (x: number) => Math.abs(Math.sin(Math.PI * x)) ** 0.6;
/** Both arms the same way (the left mirrors itself). */
const both = (h: Hand | HandMix) => ({ handR: h, handL: h });
const blend = (a: Hand, b: Hand, w: number): Hand | HandMix => (w <= 0 ? a : w >= 1 ? b : { a, b, w });

/** Feet under the hips, toes a little out, knees soft. */
const STANCE: Foot = { at: [-0.1, 0, 0.05], toe: 0.14 };
const stance = (x = 0.1, z = 0.05, toe = 0.14): Foot => ({ at: [-x, 0, z], toe });

// --- the free six --------------------------------------------------------------------------------

// v1.10: none of them holds a pose dead still: the weight goes onto one leg, the shoulders and the head
// go with the arms, a hand lags behind its wrist. The hips' share is `soft`: only while standing.

/** Swings of a hop off both feet, from `t0` for `dur` seconds, 0 to 1 to 0. */
const leapt = (t: number, t0: number, dur: number) => {
  const u = (t - t0) / dur;
  return u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
};

const FREE: Record<FreeEmote, Gesture> = {
  // the right hand up by the head, palm out, the forearm swinging from the elbow and the hand
  // trailing it, wide at first and then smaller
  wave: {
    dur: 2.4,
    ease: [0.32, 0.42],
    soft: true,
    pose: (t, seated) => {
      const w = Math.sin(t * 10.2 - 0.9);
      const late = Math.sin(t * 10.2 - 1.9);
      const big = 1 - 0.4 * ramp(t, 1.1, 2.1);
      const pose: Pose = {
        shoulderR: [0, 0, -0.14],
        handR: { upper: [-0.85, -0.3 + 0.05 * w * big, 0.42], fore: [-0.18 - 0.42 * w * big, 1, 0.24], palm: [-0.12 * late * big, 0.05, 1], fingers: [-0.16 - 0.4 * late * big, 1, 0.06], fist: 0.1 },
        torso: [0, -0.05, 0.045 + 0.014 * w * big],
        chest: [-0.02, 0.05, 0.02],
        neck: [0, 0.04, -0.03],
        head: [0.02, 0.05, -0.07 - 0.02 * late],
      };
      return seated ? pose : { ...pose, pelvis: [0.034, -0.008, 0], body: [0, 0, -0.03] };
    },
  },
  // two hops off bent knees with both fists thrown up, then the fists pumped one after the other
  cheer: {
    dur: 1.7,
    ease: [0.16, 0.36],
    soft: true,
    pose: (t, seated) => {
      const up = leapt(t, 0.14, 0.36) + leapt(t, 0.62, 0.34);
      const dip = beat(t, 0, 0.17) + beat(t, 0.46, 0.66) + 0.8 * beat(t, 0.93, 1.16);
      const pump = Math.sin((t - 0.95) * 15) * ramp(t, 0.9, 1.05);
      const fist = (p: number): Hand => ({ upper: [-0.55 - 0.12 * dip, 0.62 + 0.38 * up + 0.22 * p, 0.3], fore: [-0.12 + 0.12 * dip, 1, 0.1 + 0.24 * dip], palm: [0.4, 0, 1], fist: 1 });
      const pose: Pose = {
        handR: fist(pump),
        handL: fist(-pump),
        shoulderR: [0, 0, -0.16 - 0.06 * pump],
        shoulderL: mirror([0, 0, -0.16 + 0.06 * pump]),
        torso: [0.1 * dip - 0.07 * up, 0.05 * pump, 0.05 * pump],
        chest: [-0.09 - 0.05 * up, 0.05 * pump, 0],
        head: [-0.13 + 0.08 * dip, 0, -0.05 * pump],
      };
      return seated ? pose : { ...pose, pelvis: [0.014 * pump, -0.085 * dip - 0.01, -0.02 * dip], body: [0.08 * dip, 0, 0], hop: 0.17 * up };
    },
  },
  // palm to palm in front of the chest, elbows out, three claps a second: the hands snap shut
  // and ease apart, one held a little higher than the other, the shoulders going with them
  clap: {
    dur: CLAP_S,
    ease: [0.24, 0.36],
    soft: true,
    pose: (t, seated) => {
      const open = Math.abs(Math.sin(Math.PI * CLAP_RATE * t)) ** 0.75;
      const hand = (high: number): Hand => ({ at: [-0.25 * open, -0.42, 0.62], out: PALM, elbow: [-1, -0.3, -0.15], palm: [1, 0, 0], fingers: [-0.1 * open, 0.6 + high, 1] });
      const slow = Math.sin(t * Math.PI * 1.5);
      const pose: Pose = {
        handR: hand(0.22),
        handL: hand(-0.18),
        torso: [0.03, 0.05 * slow, 0.02 * slow],
        chest: [0.05 - 0.05 * open, 0, 0],
        shoulderR: [0, 0, -0.05 * open],
        shoulderL: mirror([0, 0, -0.05 * open]),
        head: [0.05 - 0.05 * open, -0.03 * slow, 0.04 * slow],
      };
      return seated ? pose : { ...pose, pelvis: [0.018 * slow, -0.012 * (1 - open), 0] };
    },
  },
  // a fist brought up and pushed out in front of the chest, thumb up, shaken once more, with a nod each time
  thumbs: {
    dur: 1.9,
    ease: [0.26, 0.4],
    soft: true,
    pose: (t, seated) => {
      const push = beat(t, 0.12, 0.6) + 0.55 * beat(t, 0.72, 1.12);
      const out = ramp(t, 0, 0.35);
      const pose: Pose = {
        handR: { upper: [-0.34, -0.8 + 0.16 * push, 0.2 + 0.42 * out + 0.2 * push], fore: [0.12 - 0.08 * push, 0.42 - 0.14 * push, 1], palm: [1, 0, 0.1], fingers: [0.05, 0, 1], fist: 1, thumb: true },
        shoulderR: [0, 0.08 * push, -0.05],
        torso: [0.03 + 0.04 * push, 0.1 * out, 0],
        chest: [0.02 * push, 0.04, 0],
        neck: [0.02, -0.06 * out, 0],
        head: [0.05 + 0.1 * push, -0.05, 0.06],
      };
      return seated ? pose : { ...pose, pelvis: [0.026 * out, -0.008, 0.012 * push], body: [0, 0, -0.022 * out] };
    },
  },
  // shoulders up, elbows in at the sides, forearms out with the palms up, the head going to one side
  // and then the other, and it all drops again
  shrug: {
    dur: 1.7,
    ease: [0.2, 0.45],
    soft: true,
    pose: (t, seated) => {
      const up = ramp(t, 0.02, 0.3) * (1 - 0.35 * ramp(t, 0.55, 0.8) + 0.3 * beat(t, 0.75, 1.15));
      const side = 1 - 1.7 * ramp(t, 0.6, 0.95);
      const shoulder: Turn = [0, 0, -0.3 * up];
      const hand = (m: number): Hand => ({ upper: [-0.2 - 0.05 * up, -1, 0.06], fore: [-0.72, 0.02 + 0.2 * up + 0.07 * m * side, 0.74], palm: [-0.12, 1, 0.12], fingers: [-0.75, 0.05, 0.7], fist: 0.14 });
      const pose: Pose = {
        shoulderR: shoulder,
        shoulderL: mirror(shoulder),
        handR: hand(1),
        handL: hand(-1),
        torso: [0.05 * up, 0, 0.035 * side],
        chest: [0.05 * up, 0, 0],
        neck: [-0.05 * up, 0, 0.06 * side],
        head: [0.04, 0.05 * side, 0.15 * side],
      };
      return seated ? pose : { ...pose, pelvis: [-0.022 * side, -0.014 * up, 0] };
    },
  },
  // "six, seven": both hands out in front, palms up, weighed one against the other, the shoulders,
  // the hips and the head going with them
  sixseven: {
    dur: 2.1,
    ease: [0.24, 0.36],
    soft: true,
    pose: (t, seated) => {
      const w = Math.sin(t * Math.PI * 2 * 1.6);
      const lift = seated ? 0.3 : 0.08;
      const hand = (up: number): Hand => ({ upper: [-0.14, -1, (seated ? 0.45 : 0.28) + 0.1 * up], fore: [-0.12, lift + 0.42 * up, 1], palm: [0, 1, -0.1 * up], fingers: [-0.12, 0.12 * up, 1], fist: 0.12 });
      const pose: Pose = {
        handR: hand(w),
        handL: hand(-w),
        shoulderR: [0, 0, -0.08 * w],
        shoulderL: mirror([0, 0, 0.08 * w]),
        torso: [0.04, 0.05 * w, 0.07 * w],
        chest: [0.02, 0.03 * w, 0.03 * w],
        head: [0.03 + 0.06 * Math.abs(w), 0, -0.05 * w],
      };
      return seated ? pose : { ...pose, pelvis: [0.034 * w, -0.012 - 0.02 * Math.abs(w), 0], body: [0, 0, -0.045 * w] };
    },
  },
};

// --- the boutique's and the rewards ----------------------------------------------------------

/** The dances keep time at 120 beats a minute. */
const BEAT = 0.5;

// Robot: a pose a beat, snapped to in a tenth of a second and held dead still, a little
// overshoot as it stops. Arms: forearms out level, forearms up, goalposts, straight ahead.
const LEVEL: Hand = { frame: 'chest', upper: [-0.12, -1, 0.02], fore: [0, -0.02, 1], palm: [0, -1, 0], fingers: [0, 0, 1] };
const RAISED: Hand = { frame: 'chest', upper: [-0.12, -1, 0.05], fore: [0, 1, 0.12], palm: [0.15, 0, 1], fingers: [0, 1, 0] };
const POST: Hand = { frame: 'chest', upper: [-1, 0.02, 0.1], fore: [0, 1, 0.05], palm: [0, 0, 1], fingers: [0, 1, 0] };
const POST_DOWN: Hand = { frame: 'chest', upper: [-1, 0.02, 0.1], fore: [0, -1, 0.1], palm: [0, 0, 1], fingers: [0, -1, 0] };
const AHEAD: Hand = { frame: 'chest', upper: [-0.1, 0.02, 1], fore: [-0.05, 0, 1], palm: [0, -1, 0], fingers: [0, 0, 1] };
interface RobotKey {
  r: Hand;
  l: Hand;
  torso: Turn;
  head: Turn;
  dip: number;
}
const ROBOT: RobotKey[] = [
  { r: LEVEL, l: LEVEL, torso: [0, 0, 0], head: [0, 0, 0], dip: 0 },
  { r: RAISED, l: LEVEL, torso: [0, 0, 0], head: [0, 0.5, 0], dip: 0 },
  { r: RAISED, l: RAISED, torso: [0, 0, 0], head: [0, 0, 0], dip: 0.07 },
  { r: POST, l: POST, torso: [0, 0.4, 0], head: [0, -0.4, 0], dip: 0 },
  { r: AHEAD, l: LEVEL, torso: [0, -0.4, 0], head: [0.3, 0, 0], dip: 0 },
  { r: POST_DOWN, l: POST, torso: [0, 0, 0], head: [0, 0, 0.3], dip: 0.07 },
  { r: LEVEL, l: RAISED, torso: [0, 0.2, 0], head: [0, 0.5, 0], dip: 0 },
  { r: LEVEL, l: LEVEL, torso: [0, 0, 0], head: [0, 0, 0], dip: 0 },
];

// The backflip's moments (seconds): down into the crouch, off the floor, landed, stood up.
const FLIP_CROUCH = 0.36;
const FLIP_OFF = 0.46;
const FLIP_LAND = 1.14;
const FLIP_UP = 1.75;
/** How high the flip goes (metres) and, over the time in the air, how hard it falls. */
const FLIP_HIGH = 0.62;

// The moonwalk: gliding back until GLIDE_END, a spin that carries back to the start, a toe stand.
const GLIDE_START = 0.2;
const GLIDE_END = 2.7;
const SPIN_END = 3.35;
/** How far each foot swings either side in a step (metres); the glide is four times that a second. */
const STRIDE = 0.075;

const SHOP: Record<Exclude<EmoteId, FreeEmote>, Gesture> = {
  // Throw It Back (v7.4, told apart from the twerk): standing, turned a quarter away and bent at
  // the hips with the hands on the knees, looking back over the shoulder, and the whole body
  // rocking back into it on the beat: the hips pushed back and the chest dipping with them, twice
  // a second, big and slow next to the twerk's shake. Seated: the shoulders rock back.
  throwback: {
    dur: 4,
    beat: BEAT,
    pose: (t, seated) => {
      // back on the beat, easing forward again between
      const p = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / BEAT);
      const head: Turn = [0, 0.18 * Math.sin((Math.PI * t) / BEAT), 0];
      if (seated) {
        const s: Turn = [0, 0, -0.16 * p];
        return { torso: [0.14 + 0.12 * p, 0, 0], chest: [0.06 * p, 0, 0], shoulderR: s, shoulderL: mirror(s), head: [-0.1, head[1], 0] };
      }
      const foot: Foot = { at: [-0.19, 0, 0.06], toe: 0.35, knee: [-0.6, 0, 1] };
      return {
        pelvis: [0, -0.13 + 0.03 * p, -0.04 - 0.2 * p],
        body: [0.62 + 0.24 * p, 0, 0],
        hips: [0.3 - 0.3 * p, 0, 0],
        chest: [0.1 + 0.06 * p, 0, 0],
        neck: [-0.4, -0.25, 0],
        head: [-0.5, -0.5 + head[1] * 0.5, 0],
        footR: foot,
        footL: foot,
        ...both({ knee: [0.01, 0.09, -0.05], elbow: [-1, 0.1, -0.1], palm: [0.2, -1, -0.2], fingers: [0.3, -0.45, 1] }),
        spin: 0.85 * ramp(t, 0, 0.35),
      };
    },
  },
  // Twerk (v7.4): down in a deep, wide squat, turned a quarter away, the hands braced on the
  // thighs and the back flat; the chest holds dead still while only the hips shake, up and down
  // and quick, eight times a second, the rest of the body barely moving. Seated: the hips bounce.
  twerk: {
    dur: 4,
    beat: BEAT,
    pose: (t, seated) => {
      const shake = Math.sin(2 * Math.PI * 8 * t * 0.5);
      const w = ramp(t, 0, 0.3) * (1 - ramp(t, 3.7, 4));
      if (seated) return { torso: [0.1, 0, 0], hips: [0.12 * shake * w, 0, 0], head: [-0.05, 0, 0] };
      const foot: Foot = { at: [-0.32, 0, 0.02], toe: 0.6, knee: [-1, 0, 0.8] };
      return {
        pelvis: [0, (-0.3 + 0.025 * shake) * w, (-0.14 + 0.02 * shake) * w],
        body: [0.82 * w, 0, 0],
        hips: [(0.26 + 0.2 * shake) * w, 0, 0.05 * shake * w],
        // (what the hips tip, the waist gives back: the back and the head stay where they are)
        torso: [-0.2 * shake * w, 0, -0.05 * shake * w],
        chest: [0.08 * w, 0, 0],
        neck: [-0.55 * w, -0.3 * w, 0],
        head: [-0.5 * w, -0.5 * w, 0],
        footR: foot,
        footL: foot,
        ...both({ knee: [0.05, 0.16, 0.02], elbow: [-1, 0.2, -0.2], palm: [0.1, -1, -0.1], fingers: [0.2, -0.5, 1] }),
        spin: 0.85 * ramp(t, 0, 0.35),
      };
    },
  },
  // Heels tapped out in front one after the other, arms pumping against them, then the hands up
  // round the eyes like goggles while the heels keep going.
  griddy: {
    dur: 4.4,
    beat: BEAT,
    pose: (t, seated) => {
      const n = Math.floor(t / BEAT);
      const u = t / BEAT - n;
      const right = n % 2 === 0;
      const tap = Math.sin(Math.PI * u);
      // + is the right arm forward: it swings with the left heel
      const w = (right ? -1 : 1) * tap;
      const goggles = ramp(t, 2.25, 2.5);
      const swing = (w: number): Hand => ({ upper: [-0.18, -1, 0.75 * w], fore: [-0.05, -0.35 + 0.75 * Math.max(0, w), 0.9], palm: [1, 0, 0], fist: 0.45 });
      const eye: Hand = { at: [-0.1, 0.4, 0.3], elbow: [-1, 0.35, 0.1], palm: [0, 0, -1], fingers: [0.35, 1, 0], fist: 0.5 };
      const pose: Pose = {
        handR: blend(swing(w), eye, goggles),
        handL: blend(swing(-w), eye, goggles),
        chest: [0, 0.14 * w * (1 - goggles), 0],
        head: [0.07 * tap - 0.1 * goggles, 0, 0],
      };
      if (seated) return pose;
      const kick = (on: boolean): Foot => (on ? { at: [-0.11, 0.01 * tap, 0.02 + 0.36 * tap], heel: -0.75 * tap, toe: 0.1 } : stance(0.11, -0.02));
      // (back over the standing leg as the heel goes out, the shoulders rolling against the hips)
      const lean = (right ? 1 : -1) * tap;
      return { ...pose, pelvis: [0.045 * lean, -0.075 + 0.045 * tap, -0.05 * tap], body: [0.05 - 0.1 * tap, -0.1 * lean, -0.04 * lean], hips: [0.16 - 0.06 * tap, 0, 0], torso: [0, 0.12 * lean, 0.05 * lean], footR: kick(right), footL: kick(!right) };
    },
  },
  // Straight arms swung past the hips from side to side, the one crossing the body in front and
  // the other behind, the hips swinging the other way. Seated: the forearms swing over the table.
  floss: {
    dur: 3.5,
    beat: BEAT,
    pose: (t, seated) => {
      const x = Math.sin((Math.PI * t) / BEAT);
      // + is swung to the character's left
      const s = Math.sign(x) * Math.abs(x) ** 0.45;
      if (seated) {
        const r: Hand = { upper: [0.05, -1, 0.35], fore: [0.7 * s, 0.1, 1], palm: [0, 0, 1], fist: 0.4 };
        const l: Hand = { upper: [0.05, -1, 0.35], fore: [-0.7 * s, 0.1, 1], palm: [0, 0, 1], fist: 0.4 };
        return { handR: r, handL: l, torso: [0.05, 0.12 * s, 0], head: [0, 0, 0.1 * s] };
      }
      // each hand swings on its own path round the front of the hips: across them to the far side,
      // out past them to its own (a little behind), never through them
      const path = (s: number): Hand => {
        const over = Math.max(0, s);
        const out = Math.max(0, -s);
        return { at: [-0.3 + 0.62 * over - 0.42 * out, -0.96 + 0.05 * over + 0.13 * out, 0.36 + 0.04 * over - 0.62 * out], elbow: [-0.6, 0, -1], palm: [0.9, 0, -0.3 * s], fingers: [0.2 * s, -1, 0.2], fist: 0.5 };
      };
      const pass = 1 - Math.abs(s);
      return {
        handR: path(s),
        handL: path(-s),
        pelvis: [-0.11 * s, -0.045 - 0.035 * pass, 0],
        body: [0.04, 0, 0.05 * s],
        hips: [0, 0.14 * s, -0.12 * s],
        torso: [0.03, -0.1 * s, -0.02 * s],
        chest: [0, 0.08 * s, 0],
        head: [0.02, -0.1 * s, 0.08 * s],
        footR: stance(0.13, 0.04, 0.2),
        footL: stance(0.13, 0.04, 0.2),
      };
    },
  },
  // Snapped into: the face down into the crook of the left elbow, the right arm flung out and
  // up the same way, held.
  dab: {
    dur: 1.8,
    ease: [0.1, 0.38],
    soft: true,
    pose: (t, seated) => {
      // the arms drawn down the other way first, then snapped up past it and settled
      const wind = beat(t, 0, 0.26);
      const hit = ramp(t, 0.16, 0.3);
      const ring = Math.exp(-Math.max(0, t - 0.3) * 6) * Math.sin(Math.max(0, t - 0.3) * 20) * 0.09 + 0.012 * Math.sin(t * 5);
      const low: Hand = { upper: [0.1, -1, 0.35], fore: [0.5, -0.4, 0.8], palm: [0.3, -1, 0], fist: 0.4 };
      const pose: Pose = {
        handR: blend(low, { upper: [-1, 0.72 + ring, 0.12], fore: [-1, 0.76 + ring * 2, 0.12], palm: [0, -0.3, 1] }, hit),
        handL: blend({ ...low, upper: [-0.3, -1, 0.2] }, { upper: [0.78, 0.42 + ring, 0.58], fore: [0.6, 0.62, -0.1], palm: [0, -1, 0], fist: 0.5 }, hit),
        torso: [0.12 * hit + 0.1 * wind, -0.22 * hit + 0.12 * wind, 0.07 * hit + ring * 0.4],
        chest: [0.05 * hit, -0.06 * hit, 0.04 * hit],
        neck: [0.2 * hit, -0.2 * hit, 0],
        head: [(0.42 + ring) * hit, -0.5 * hit, 0.1 * hit],
      };
      if (seated) return pose;
      return { ...pose, pelvis: [0.045 * hit - 0.03 * wind, -0.075 * hit - 0.06 * wind - 0.2 * ring, 0], body: [0, 0, -0.05 * hit] };
    },
  },
  robot: {
    dur: 4,
    beat: BEAT,
    pose: (t, seated) => {
      const n = Math.min(ROBOT.length - 1, Math.floor(t / BEAT));
      const u = t - n * BEAT;
      const from = ROBOT[(n + ROBOT.length - 1) % ROBOT.length]!;
      const to = ROBOT[n]!;
      const w = ramp(u, 0, 0.1);
      // the stop is a little too hard, and rings
      const ring = 0.04 * Math.exp(-u * 18) * Math.sin(u * 70);
      const pose: Pose = {
        handR: n === 0 && u < 0.1 ? to.r : blend(from.r, to.r, w),
        handL: n === 0 && u < 0.1 ? to.l : blend(from.l, to.l, w),
        torso: mixT(from.torso, to.torso, w),
        head: mixT(from.head, to.head, w).map((v, i) => (i === 0 ? v + ring : v)) as Turn,
        chest: [0, ring, 0],
      };
      if (seated) return pose;
      return { ...pose, pelvis: [0, -mix(from.dip, to.dip, w), 0], footR: stance(0.12), footL: stance(0.12) };
    },
  },
  // Down into a crouch with the arms swung back, thrown up off the floor, tucked, over once
  // backwards about the middle, and landed with the knees taking it.
  backflip: {
    dur: 2.1,
    ease: [0.12, 0.35],
    pose: (t, seated) => {
      if (seated) {
        // leaning back with the arms thrown up and over, a flip mimed from the chair
        const u = ramp(t, 0.1, 0.55) * (1 - ramp(t, 1.1, 1.6));
        const over: Hand = { upper: [-0.3, 1, -0.35], fore: [-0.15, 0.6, -1], palm: [0, 0, -1], fist: 0.5 };
        return { ...both(over), torso: [-0.28 * u, 0, 0], head: [-0.35 * u, 0, 0] };
      }
      const crouch = ramp(t, 0, FLIP_CROUCH) * (1 - ramp(t, FLIP_CROUCH, FLIP_OFF));
      const land = ramp(t, FLIP_LAND - 0.02, FLIP_LAND + 0.1) * (1 - ramp(t, FLIP_LAND + 0.15, FLIP_UP));
      const air = t > FLIP_OFF && t < FLIP_LAND;
      const u = air ? (t - FLIP_OFF) / (FLIP_LAND - FLIP_OFF) : 0;
      const tuck = air ? ramp(u, 0.08, 0.3) * (1 - ramp(u, 0.68, 0.92)) : 0;
      // arms: back in the crouch, up as it leaves, round the shins in the tuck, out ahead to land
      const back: Hand = { upper: [-0.15, -0.55, -0.85], fore: [-0.1, -0.5, -0.85], palm: [0, 0, -1] };
      const up: Hand = { upper: [-0.25, 1, 0.15], fore: [-0.2, 1, 0.25], palm: [0.2, 0, 1] };
      const shins: Hand = { knee: [0.02, -0.1, 0.07], elbow: [-1, 0, 0], palm: [0.2, 0, -1], fist: 0.7 };
      const ahead: Hand = { upper: [-0.3, -0.25, 1], fore: [-0.2, 0, 1], palm: [0, -1, 0] };
      let arms: Hand | HandMix;
      if (t < FLIP_CROUCH) arms = back;
      else if (!air && t < FLIP_LAND) arms = blend(back, up, ramp(t, FLIP_CROUCH, FLIP_OFF));
      else if (air) arms = u < 0.5 ? blend(up, shins, ramp(u, 0.05, 0.25)) : blend(shins, ahead, ramp(u, 0.75, 1));
      else arms = ahead;
      const foot: Foot = { at: [-0.1, 0.52 * tuck, 0.05 + 0.2 * tuck], toe: 0.1, heel: -0.4 * tuck };
      return {
        ...both(arms),
        pelvis: [0, -0.26 * crouch - 0.24 * land, -0.07 * crouch - 0.06 * land],
        body: [0.3 * crouch + 0.3 * land, 0, 0],
        hips: [0.3 * crouch + 0.15 * land + 0.6 * tuck, 0, 0],
        head: [0.2 * tuck - 0.25 * (air ? 1 - tuck : 0), 0, 0],
        footR: foot,
        footL: foot,
        hop: air ? 4 * FLIP_HIGH * u * (1 - u) : 0,
        flip: air ? -2 * Math.PI * smooth(u) : 0,
      };
    },
  },
  // A fan of hundreds held out to show, then fanned at the face, chin up; the other fist on the hip.
  moneyfan: {
    dur: 3.4,
    prop: 'bills',
    ease: [0.28, 0.4],
    soft: true,
    pose: (t, seated) => {
      const fan = Math.sin(t * Math.PI * 2 * 2.4);
      const cool = ramp(t, 0.95, 1.25);
      const show: Hand = { at: [-0.22, -0.28, 0.85], elbow: [-0.6, -1, 0], palm: [0, 0.15, 1], fingers: [-0.1, 1, 0.1] };
      const face: Hand = { at: [-0.3, 0.22, 0.46], elbow: [-0.7, -1, 0], palm: [0.75, 0, -0.65], fingers: [0.4 * fan, 1, 0.1] };
      // (the weight from one hip to the other, and a slow look over the fan)
      const sway = Math.sin(t * Math.PI * 1.15);
      const pose: Pose = {
        handR: blend(show, face, cool),
        handL: { at: [-0.44, -0.92, -0.02], elbow: [-1, 0, -0.5], palm: [1, 0, 0], fingers: [0, -1, 0.3], fist: 0.85 },
        shoulderR: [0, 0, -0.05 - 0.03 * fan * cool],
        torso: [-0.02, 0.06 * sway, 0.05 * sway],
        chest: [-0.05 * cool, 0.04 * sway, 0.02 * sway],
        neck: [0, 0, -0.03 * sway],
        head: [-0.14 * cool + 0.03 * sway, 0.18 * cool - 0.12 * sway * cool, -0.06 * cool - 0.04 * sway],
      };
      return seated ? pose : { ...pose, pelvis: [0.035 * sway, -0.014, 0], body: [0, 0, -0.05 * sway] };
    },
  },
  // One hand to the heart, the other swept out, and a deep bow from the hips with the right foot
  // drawn back.
  bow: {
    dur: 2.6,
    ease: [0.3, 0.4],
    pose: (t, seated) => {
      const b = ramp(t, 0.25, 0.8) * (1 - ramp(t, 1.65, 2.25));
      const pose: Pose = {
        handR: { frame: 'chest', at: [0.1, -0.42, 0.3], elbow: [-1, -0.6, 0], palm: [0, 0, -1], fingers: [1, 0.2, 0] },
        handL: { upper: [-0.6, -0.75, -0.35], fore: [-0.7, -0.45, -0.3], palm: [0, 0, 1] },
        hips: [(seated ? 0.35 : 0.85) * b, 0, 0],
        neck: [0.15 * b, 0, 0],
        head: [0.15 * b, 0, 0],
      };
      if (seated) return pose;
      return {
        ...pose,
        pelvis: [0, -0.02 * b, -0.07 * b],
        footR: { at: [-0.11, 0, 0.05 - 0.2 * b], toe: 0.25, heel: 0.45 * b },
        footL: stance(0.1, 0.07),
      };
    },
  },
  // A gold cup brought up from the chest and held over the head, pumped three times.
  trophy: {
    dur: 3.4,
    prop: 'trophy',
    ease: [0.24, 0.4],
    soft: true,
    pose: (t, seated) => {
      const lift = ramp(t, 0.16, 0.66);
      const pump = beat(t, 1.0, 1.35) + beat(t, 1.6, 1.95) + beat(t, 2.2, 2.55);
      const dip = 0.8 * beat(t, 0.05, 0.4) + beat(t, 0.86, 1.08) + beat(t, 1.42, 1.66) + beat(t, 2.02, 2.26) + 0.6 * beat(t, 2.55, 2.85);
      // shown to one side of the room and then the other
      const show = Math.sin((t - 0.7) * 1.9) * ramp(t, 0.7, 1.1) * (1 - ramp(t, 2.8, 3.2));
      const chest: Hand = { at: [-0.29, -0.46, 0.62], elbow: [-1, -0.8, 0], palm: [1, 0, 0.1], fingers: [0, 1, 0.3], fist: 0.55 };
      const over: Hand = { frame: 'chest', at: [-0.29, 0.92 + 0.05 * pump - 0.05 * dip, 0.2], elbow: [-1, 0, 0.2], palm: [1, 0, 0], fingers: [0, 1, 0], fist: 0.55 };
      const pose: Pose = {
        ...both(blend(chest, over, lift)),
        torso: [-0.05 * lift + 0.06 * dip, 0.14 * show, 0],
        chest: [-0.07 * lift, 0.12 * show, 0],
        head: [-0.32 * lift, 0.06 * show, 0],
      };
      if (seated) return pose;
      return { ...pose, hop: 0.07 * pump, pelvis: [0.02 * show, -0.07 * dip, -0.015 * dip], body: [0.05 * dip, 0, 0] };
    },
  },
  // Back across the floor with the feet sliding under, one flat and sliding back while the other
  // stands on its toes, then switching; then a spin that carries back to the start, and up on the
  // toes. Seated: a hand to the hat brim and the head keeping time.
  moonwalk: {
    dur: 4.2,
    beat: BEAT,
    pose: (t, seated) => {
      const bob = Math.sin((Math.PI * 2 * t) / BEAT);
      const brim: Hand = { at: [-0.14, 0.62, 0.32], elbow: [-1, 0.25, 0], palm: [0, -0.4, 1], fingers: [0.5, 0, 0.6], fist: 0.3 };
      if (seated) {
        return { handR: brim, head: [0.08 * bob, 0.15 * Math.sin((Math.PI * t) / BEAT), 0], shoulderR: [0, 0, -0.08 * Math.max(0, bob)], shoulderL: [0, 0, 0.08 * Math.max(0, -bob)] };
      }
      const spinning = ramp(t, GLIDE_END, SPIN_END);
      const stand = ramp(t, SPIN_END - 0.15, SPIN_END + 0.1);
      const slide = Math.min(GLIDE_END - GLIDE_START, Math.max(0, t - GLIDE_START));
      // each foot runs forward and back under the body; the one going back is flat, the other on its toes
      const a = tri((t - GLIDE_START) / (2 * BEAT));
      const x = (t - GLIDE_START) / (2 * BEAT);
      // the right foot comes forward (on its toes) over the first half of each pair of steps
      const going = x - Math.floor(x) < 0.5 ? 1 : -1;
      const gliding = t < GLIDE_END ? 1 - spinning : 0;
      const walk = (s: number, toes: boolean): Foot => ({
        at: [-0.08, 0, 0.04 + STRIDE * s * gliding],
        toe: 0.05,
        heel: mix(toes ? 0.45 : 0, 0.8, stand) * (t < GLIDE_START ? t / GLIDE_START : 1),
        knee: [0.1, 0, 1],
      });
      const arms: Hand = { upper: [-0.22, -1, 0.1 * a], fore: [-0.1, -0.35, 1], palm: [1, 0, 0], fist: 0.45 };
      const tuck: Hand = { upper: [0.1, -1, 0.3], fore: [0.9, 0.2, 0.3], palm: [0, 0, -1], fist: 0.6 };
      const out: Hand = { upper: [-0.6, -0.8, 0.2], fore: [-0.7, -0.6, 0.3], palm: [0, 0, 1] };
      return {
        handR: spinning < 1 ? blend(arms, tuck, spinning) : blend(tuck, brim, stand),
        handL: spinning < 1 ? blend(arms, tuck, spinning) : blend(tuck, out, stand),
        footR: walk(a, going > 0),
        footL: walk(-a, going < 0),
        pelvis: [0, -0.03 + 0.06 * stand, 0],
        hips: [0.1 * (1 - stand), 0, 0],
        head: [0.08 * bob * gliding, 0, 0],
        // the flat foot slides back as fast as the other one comes forward, so that one stands still
        glide: -((2 * STRIDE) / BEAT) * slide * (1 - spinning),
        spin: t > GLIDE_END && t < SPIN_END ? 2 * Math.PI * spinning : 0,
      };
    },
  },
};

/** Every emote as the body acts it out. */
export const GESTURES: Record<EmoteId, Gesture> = { ...FREE, ...SHOP };

/** A dealer's motions at the table, for the table views to call through the world. */
export type StaffGesture = 'deal' | 'sweep' | 'pay';

// Reaching down over the felt: from the idle arm (upper 14 degrees back and 27 out, forearm 24
// forward) the upper arm swings forward and in and the elbow opens, so the hand comes down to a
// hand's height over a table 0.78 m high, 30-40 cm out.
const STAFF_GESTURES: Record<StaffGesture, { dur: number; pose: (t: number) => Pose }> = {
  // the deck held at the waist in the left hand; the right takes a card and flicks it out
  deal: {
    dur: 1.0,
    pose: (t) => {
      const flick = beat(t, 0.35, 0.7);
      return {
        torso: [0.06, 0, 0],
        upperL: [-0.34, 0, -0.26],
        lowerL: [-0.81, -0.5, 0],
        upperR: [-0.88 - 0.2 * flick, 0.1, 0.26],
        lowerR: [0.67 + 0.15 * flick, 0.15, 0],
      };
    },
  },
  // the right arm reaches across the layout and draws the chips in toward the rack
  sweep: {
    dur: 1.35,
    pose: (t) => {
      const u = smooth(Math.min(1, Math.max(0, (t - 0.2) / 0.85)));
      return {
        torso: [0.14, 0.15 - 0.3 * u, 0],
        upperR: [-1.0 + 0.45 * u, 0.55 - 0.75 * u, 0.26],
        lowerR: [0.55 - 0.45 * u, 0.2, 0],
      };
    },
  },
  // both hands forward, setting a payout down beside a bet
  pay: {
    dur: 1.1,
    pose: (t) => {
      const push = beat(t, 0.3, 0.8);
      const upper: Turn = [-0.8 - 0.15 * push, 0.1, 0.26];
      const lower: Turn = [0.5 + 0.15 * push, 0.2, 0];
      return { torso: [0.1 + 0.04 * push, 0, 0], upperR: upper, lowerR: lower, upperL: mirror(upper), lowerL: mirror(lower) };
    },
  },
};

// The jump's moments (seconds): down in the knees, off the floor, back on it. The time in the air and
// the height go together, as anything thrown up falls.
const JUMP_DIP = 0.13;
const JUMP_OFF = 0.2;
export const JUMP_LAND = 0.8;
const JUMP_HIGH = 0.5;

function jumpPose(t: number, deck: boolean, how: How): Pose {
  const u = (t - JUMP_OFF) / (JUMP_LAND - JUMP_OFF);
  const air = u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
  const run = Math.min(1, how.run);
  // down, then a stretch as it leaves; the knees up; the legs out for the floor; down as it lands
  const dip = ramp(t, 0, JUMP_DIP) * (1 - ramp(t, JUMP_DIP, JUMP_OFF)) * (1 - 0.75 * run);
  const push = ramp(t, JUMP_DIP, JUMP_OFF) * (1 - ramp(u, 0, 0.3));
  const tuck = ramp(u, 0.08, 0.45) * (1 - ramp(u, 0.52, 0.96));
  const reach = ramp(u, 0.6, 0.95) * (1 - ramp(t, JUMP_LAND, JUMP_LAND + 0.08));
  const land = ramp(t, JUMP_LAND - 0.02, JUMP_LAND + 0.1) * (1 - ramp(t, JUMP_LAND + 0.12, JUMP_LAND + 0.38)) * (1 - 0.8 * run);
  const s = how.side;
  // v7.4: the arms swing no higher than the chest (the owner found a hand over the head odd):
  // drawn back with the dip, forward and out with the spring, down and out to steady the landing
  const back = Math.max(dip, 0.35 * land);
  const arm = (m: number): Hand => ({
    upper: [-0.22 - 0.3 * tuck - 0.22 * land, -1, 0.05 - 0.75 * back + 0.5 * push + 0.42 * tuck + 0.3 * land + run * m * 0.35 * Math.max(push, tuck)],
    fore: [-0.12 - 0.15 * tuck, -0.62 + 0.42 * Math.max(push, tuck) + 0.2 * land, 0.35 + 0.35 * push + 0.4 * tuck + 0.3 * land - 0.3 * dip],
    palm: [0.8, -0.35 * tuck, 0.15],
    fist: 0.32,
  });
  const pose: Pose = {
    hop: JUMP_HIGH * air,
    // (never quite 0: a jump while walking plays through rather than fading)
    flip: 1e-5,
    pelvis: [0, -0.17 * dip - 0.19 * land, -0.07 * dip - 0.06 * land],
    body: [0.3 * dip + 0.26 * land + 0.1 * tuck - 0.05 * push + 0.06 * run * air, 0, 0],
    torso: [0.08 * dip + 0.12 * tuck + 0.12 * land, 0, 0],
    chest: [0.06 * tuck + 0.04 * land, 0, 0],
    // (the eyes stay on where it's going as the body folds)
    neck: [-0.12 * dip - 0.12 * land - 0.05 * tuck, 0, 0],
    head: [-0.2 * dip - 0.2 * land - 0.1 * tuck, 0, 0],
    handR: arm(-s),
    handL: arm(s),
  };
  if (deck) return pose;
  const both = (z: number, up: number, heel: number, x = 0.11): Foot => ({ at: [-x, up, z], toe: 0.14, heel, knee: [-0.08, 0, 1] });
  const stand = (lead: boolean): Foot => {
    const more = lead ? 1 : 0.72;
    return both(0.05 + 0.02 * tuck * more + 0.07 * reach * more, 0.2 * tuck * more + 0.03 * reach, 0.62 * push + 0.6 * tuck - 0.22 * reach, 0.11 + 0.02 * land);
  };
  // (leaping: the leading knee up in front and its foot out for the floor, the other trailing)
  const leap = (lead: boolean): Foot =>
    lead ? both(0.12 + 0.2 * Math.max(push, tuck) + 0.24 * reach, 0.08 * push + 0.34 * tuck, 0.25 * push - 0.15 * reach, 0.09) : both(-0.1 - 0.4 * Math.max(push, tuck, reach), 0.05 * push + 0.26 * Math.max(tuck, 0.7 * reach), 0.75 * Math.max(push, tuck, reach), 0.09);
  const mixed = (lead: boolean): Foot => {
    const a = stand(lead);
    const b = leap(lead);
    return { at: mixV(a.at, b.at, run), toe: 0.14, heel: mix(a.heel!, b.heel!, run), knee: a.knee! };
  };
  pose.footR = mixed(s > 0);
  pose.footL = mixed(s < 0);
  // running, the legs are the jump's only from the push until the feet are down again
  pose.legs = mix(1, ramp(t, 0.05, JUMP_OFF) * (1 - ramp(t, JUMP_LAND - 0.05, JUMP_LAND + 0.1)), run);
  return pose;
}

// v6 law6: a punch thrown, a punch taken, and a guard brushing one off (world/law/).
// v7: knocked off your feet (a car, a shot) and back up again.
export type LawGesture = 'punch' | 'hit' | 'brush' | 'knock' | 'jump';

const LAW_GESTURES: Record<LawGesture, Gesture> = {
  // the left fist up by the chin, the right drawn back and thrown straight out at head height as
  // the shoulders turn into it, and back. Both hands clenched throughout, the punching fist turned
  // palm-in (a jab's upright fist) so the curled fingers show from behind in first person too.
  punch: {
    dur: 0.62,
    pose: (t) => {
      const out = t < 0.12 ? 0 : t < 0.24 ? smooth((t - 0.12) / 0.12) : Math.max(0, 1 - (t - 0.3) / 0.28);
      return {
        torso: [0.08 + 0.06 * out, 0.1 - 0.42 * out, 0],
        handR: { at: [-0.18 + 0.1 * out, 0.12, 0.3 + 0.68 * out], elbow: [-1, -0.5, -0.4 + 0.3 * out], palm: [1, -0.45, 0], fingers: [0, 0, 1], fist: 1, thumb: 'tuck' },
        handL: { at: [-0.12, 0.2, 0.34], elbow: [-1, -1, 0], palm: [1, 0, 0], fingers: [0, 1, 0.3], fist: 1, thumb: 'tuck' },
        head: [0.08, 0.1 * out, 0],
      };
    },
  },
  // the head snaps back and away, the body rocks back on its heels and the arms come up, then it
  // steadies
  hit: {
    dur: 1.0,
    ease: [0.05, 0.4],
    soft: true,
    pose: (t, seated) => {
      const snap = t < 0.08 ? t / 0.08 : Math.max(0, 1 - (t - 0.08) / 0.7);
      const sway = Math.sin(t * 9) * Math.max(0, 1 - t / 0.9) * 0.12;
      const up = snap * 0.9 + 0.1;
      const hand = (m: number): Hand => ({ upper: [-0.3 - 0.25 * up, -1 + 0.5 * up, 0.1 + 0.25 * up + 0.1 * m], fore: [-0.15, -0.3 + 1.0 * up, 0.55], palm: [0.4, -0.1, 0.9], fist: 0.35 });
      return {
        // (rocked back over the heels, the knees giving, and forward again)
        pelvis: seated ? undefined : [0.02 * snap, -0.045 * snap, -0.1 * snap],
        body: seated ? undefined : [-0.07 * snap, 0.08 * snap, 0],
        hips: [-0.1 * snap, sway, 0],
        torso: [-0.24 * snap, 0.15 * snap, 0.1 * snap],
        neck: [-0.2 * snap, 0.2 * snap, 0],
        head: [-0.42 * snap, 0.38 * snap, 0.12 * snap],
        handR: hand(1),
        handL: hand(-1),
      };
    },
  },
  // v7: knocked off your feet and up again. v1.10: falls.ts has the falls: down through the knees the
  // way you were thrown, flat, up by the hands and knees (or propped up with the gun that's out).
  knock: {
    dur: FALL_S,
    ease: [0.07, 0.3],
    pose: (t, seated, how = PLAIN) => (seated ? slumpPose(t, how) : fallPose(t, how)),
  },
  // v7.1: a jump. v1.10: down into the knees with the arms drawn back, off the balls of the feet,
  // the knees drawn up at the top, the legs reaching for the floor, and the knees and hips taking the
  // landing. On the run it's a leap: a knee driven up in front, the other leg trailing, and straight
  // back into the run.
  jump: {
    dur: JUMP_LAND + 0.4,
    ease: [0.07, 0.25],
    pose: (t, seated, how = PLAIN) => jumpPose(t, seated, how),
  },
  // a look down at the shoulder that was hit and a brush of it with the other hand: nothing
  brush: {
    dur: 1.3,
    ease: [0.25, 0.35],
    pose: (t) => {
      const b = Math.sin(t * 18) * 0.06 * beat(t, 0.25, 1.1);
      return {
        head: [0.25, 0.35, 0],
        handL: { at: [-0.32 + b, -0.02, 0.2], elbow: [0.6, -1, 0.3], palm: [-1, 0, 0], fingers: [-0.4, 0.3, 1] },
      };
    },
  },
};

export function gestureOf(e: EmoteId | StaffGesture | LawGesture): Gesture | undefined {
  return (GESTURES as Partial<Record<string, Gesture>>)[e] ?? (STAFF_GESTURES as Partial<Record<string, Gesture>>)[e] ?? (LAW_GESTURES as Partial<Record<string, Gesture>>)[e];
}

/** How long an emote plays, seconds. */
export function gestureSeconds(e: EmoteId): number {
  return GESTURES[e].dur;
}

const dancing = new Map<string, boolean>();

/**
 * Whether a gesture moves the legs through it (steps, sways the hips, flips, glides or spins),
 * standing; not one that only holds the feet in a stance while the arms do it (a dab). Sampled
 * every 50 ms: the feet, the hips or the body's turn going more than 5 cm (or 0.05 rad) either way.
 */
export function dances(e: EmoteId | StaffGesture | LawGesture): boolean {
  let v = dancing.get(e);
  if (v !== undefined) return v;
  const g = gestureOf(e);
  if (g?.soft) return false;
  const lo: number[] = [];
  const hi: number[] = [];
  v = false;
  for (let t = 0; g && t <= g.dur && !v; t += 0.05) {
    const p = g.pose(t, false);
    if (p.flip || p.glide || p.spin) v = true;
    const at = [p.pelvis ?? [0, 0, 0], p.footR?.at ?? [0, 0, 0], p.footL?.at ?? [0, 0, 0], p.body ?? [0, 0, 0]].flat();
    at.forEach((x, i) => {
      lo[i] = Math.min(lo[i] ?? x, x);
      hi[i] = Math.max(hi[i] ?? x, x);
    });
  }
  v ||= hi.some((x, i) => x - lo[i]! > 0.05);
  dancing.set(e, v);
  return v;
}

/** Whether a pose moves anything below the waist (a walk stops it). */
export function movesLegs(p: Pose): boolean {
  return !!(p.pelvis || p.bodyAt || p.footR || p.footL || p.body || p.flip || p.glide);
}
