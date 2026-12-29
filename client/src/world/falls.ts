// Knocked off your feet (a shot, a car): the body as it goes down and gets up again, a pose at a
// time for Person (characters.ts), through gestures.ts 'knock'.
//
// Two falls are drawn as key poses, backwards (sat down hard, then onto the back) and forwards
// (onto the knees, the hands, then the chest), with the time between them a smooth curve that never
// overshoots a key (so nothing dips through the floor). Which one plays, and how far round the body
// twists as it goes, comes from the way it was thrown; either side can lead. With a gun in the hand
// the one lying there props up with it instead: sat back on one hand or up on the elbows, and the
// gun's own hold (characters.ts gunPose) has the arms until it's time to get up.
//
// Everything is in the character's own frame (x to its left, y up, z forward, metres, the feet at
// 0), feet and hands given for the right side: the left mirrors.

import type { Foot, Hand, Pose, Turn, Vec } from './gestures.ts';

/** How long a knock plays, and when the body is down on the floor and when it starts to get up (seconds). */
export const FALL_S = 2.5;
export const FALL_DOWN = 0.72;
export const FALL_UP = 1.3;
/** With a gun: when it's up and ready to fire from the floor, and until when. */
export const PROP_FROM = 0.95;
export const PROP_TO = 1.75;

/** What a fall is told as it starts. */
export interface Thrown {
  /** The way the body is thrown, radians from the way it faces (+ to its left; 0 forwards, pi backwards). */
  way: number;
  /** Which side leads (the foot that comes up first, the way the head rolls): 1 right, -1 left. */
  side: 1 | -1;
  /** 0 empty hands, 1 a gun for one hand, 2 for two. */
  armed: 0 | 1 | 2;
}

/** A foot: where it stands, its heel's lift and its toes' turn, the way the knee points; `free`: the ankle itself is put there. */
interface FootKey {
  at: Vec;
  heel?: number;
  toe?: number;
  knee?: Vec;
  free?: boolean;
}
interface HandKey {
  at: Vec;
  elbow?: Vec;
  palm?: Vec;
  fingers?: Vec;
}
interface Key {
  t: number;
  /** The middle of the hips: height and how far forward. */
  y: number;
  z: number;
  body: Turn;
  torso?: Turn;
  chest?: Turn;
  neck?: Turn;
  head?: Turn;
  fr: FootKey;
  fl: FootKey;
  hr: HandKey;
  hl: HandKey;
  /** The body turned about the vertical on its way up. */
  spin?: number;
}

const AHEAD: Vec = [-0.05, 0, 1];
/** Lying or sitting, a knee points up; kneeling, down onto the floor. */
const UP: Vec = [0.05, 1, 0.35];
const FLOOR: Vec = [-0.05, -1, 0.5];
const HANG: HandKey = { at: [-0.27, 0.87, 0.03], elbow: [-0.4, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.1] };
/** A palm on the floor. */
const flat = (at: Vec, fingers: Vec = [-0.4, 0, 1], elbow: Vec = [-1, 0.2, -0.4]): HandKey => ({ at, elbow, palm: [0, -1, 0], fingers });
/** A knee on the floor, the toes curled under behind it. */
const knelt = (x: number, z: number): FootKey => ({ at: [x, 0.0, z], heel: 1.05, toe: 0.05, knee: FLOOR, free: true });

const STAND: Key = { t: 0, y: 0.895, z: 0, body: [0, 0, 0], fr: { at: [-0.11, 0, 0.05], toe: 0.14, knee: AHEAD }, fl: { at: [-0.1, 0, 0], toe: 0.14, knee: AHEAD }, hr: HANG, hl: HANG };
/** Back on the feet: one a little ahead of the other. */
const stood = (t: number): Key => ({ ...STAND, t, fr: { ...STAND.fr, at: [-0.11, 0, 0.08] }, fl: { ...STAND.fl, at: [-0.1, 0, -0.03] } });

// Backwards: the chest is knocked back over the hips, the knees fold, the seat hits first, then the
// back with the head held off the floor, the feet flung up by it; everything drops and lies still.
const BACK_DOWN: Key[] = [
  STAND,
  {
    t: 0.1, y: 0.86, z: -0.08, body: [-0.06, 0, 0], torso: [-0.24, 0.1, 0], chest: [-0.16, 0.08, 0], neck: [0.16, 0, 0], head: [0.2, 0, 0],
    fr: { at: [-0.11, 0, 0.05], toe: 0.14, knee: AHEAD }, fl: { at: [-0.1, 0, 0], toe: 0.14, knee: AHEAD },
    hr: { at: [-0.34, 1.04, 0.34], elbow: [-1, -0.6, 0], palm: [0.4, -0.6, 0.5], fingers: [0, 0.2, 1] }, hl: { at: [-0.38, 0.98, 0.3], elbow: [-1, -0.6, 0], palm: [0.4, -0.6, 0.5], fingers: [0, 0.1, 1] },
  },
  {
    t: 0.26, y: 0.6, z: -0.3, body: [-0.1, 0, 0], torso: [0.08, 0.06, 0.06], chest: [0.04, 0, 0], neck: [0.1, 0, 0], head: [0.1, 0, 0],
    fr: { at: [-0.13, 0, 0.09], heel: -0.12, toe: 0.2, knee: AHEAD }, fl: { at: [-0.12, 0.04, 0.17], heel: -0.3, toe: 0.2, knee: AHEAD },
    hr: { at: [-0.6, 1.02, 0.05], elbow: [-0.6, -0.8, -0.6], palm: [0.1, -1, 0.3], fingers: [-0.8, 0.3, 0.4] }, hl: { at: [-0.62, 0.9, -0.08], elbow: [-0.6, -0.8, -0.6], palm: [0.1, -1, 0.3], fingers: [-0.8, 0.2, 0.3] },
  },
  {
    t: 0.42, y: 0.15, z: -0.47, body: [-0.5, 0, 0], torso: [0.14, 0, 0.04], chest: [0.12, 0, 0], neck: [0.18, 0, 0], head: [0.2, 0, 0],
    fr: { at: [-0.15, 0, 0.0], heel: -0.1, toe: 0.25, knee: UP }, fl: { at: [-0.15, 0.06, 0.12], heel: -0.4, toe: 0.25, knee: UP },
    hr: flat([-0.42, 0.1, -0.72], [-0.7, 0, -0.5], [-0.4, 0.4, -1]), hl: flat([-0.46, 0.12, -0.64], [-0.7, 0, -0.5], [-0.4, 0.4, -1]),
  },
  {
    t: 0.58, y: 0.13, z: -0.5, body: [-1.3, 0, 0], torso: [0.1, 0, 0], chest: [0.12, 0, 0], neck: [0.32, 0, 0], head: [0.28, 0, 0],
    fr: { at: [-0.15, 0.12, 0.05], heel: -0.5, toe: 0.25, knee: UP }, fl: { at: [-0.18, 0.24, 0.14], heel: -0.7, toe: 0.25, knee: UP },
    hr: { at: [-0.68, 0.22, -0.98], elbow: [-0.4, 0.2, 1], palm: [0, 0.3, 1], fingers: [-1, 0.2, -0.3] }, hl: { at: [-0.7, 0.3, -0.86], elbow: [-0.4, 0.2, 1], palm: [0, 0.3, 1], fingers: [-1, 0.2, -0.2] },
  },
];

const BACK: Key[] = [
  ...BACK_DOWN,
  {
    t: 0.76, y: 0.12, z: -0.5, body: [-1.5, 0, 0], neck: [0.02, 0, 0], head: [0.04, 0, 0.1],
    fr: { at: [-0.12, 0, -0.02], heel: -0.1, toe: 0.2, knee: UP }, fl: { at: [-0.13, -0.02, 0.24], heel: -1.15, toe: 0.35, knee: UP },
    hr: { at: [-0.66, 0.06, -0.86], elbow: [-0.3, 0.2, 1], palm: [0.1, 1, 0.1], fingers: [-1, 0, -0.2] }, hl: flat([-0.52, 0.06, -0.62], [-1, 0, 0.3], [-0.8, 0.4, 0]),
  },
  {
    t: 1.08, y: 0.118, z: -0.5, body: [-1.5, 0, 0], torso: [0.03, 0, 0], neck: [0.03, 0, 0.1], head: [0.02, 0, 0.42],
    fr: { at: [-0.12, 0, 0.0], heel: -0.1, toe: 0.2, knee: [0.2, 1, 0.35] }, fl: { at: [-0.12, -0.02, 0.25], heel: -1.15, toe: 0.4, knee: UP },
    hr: { at: [-0.62, 0.06, -0.8], elbow: [-0.3, 0.2, 1], palm: [0.1, 1, 0.1], fingers: [-1, 0, 0] }, hl: flat([-0.48, 0.06, -0.56], [-1, 0, 0.4], [-0.8, 0.4, 0]),
  },
  {
    t: 1.36, y: 0.15, z: -0.42, body: [-0.62, 0, 0.1], torso: [0.24, 0.05, 0], chest: [0.16, 0, 0], neck: [0.12, 0, 0], head: [0.1, 0, 0], spin: 0.35,
    fr: { at: [-0.15, 0, 0.0], toe: 0.3, knee: UP }, fl: { at: [-0.16, 0, -0.02], heel: -0.1, toe: 0.2, knee: [0.3, 1, 0.4] },
    hr: { at: [-0.3, 0.5, -0.2], elbow: [-1, 0, -0.4], palm: [0.4, -1, 0], fingers: [0.1, -0.2, 1] }, hl: flat([-0.4, 0.08, -0.62], [-0.8, 0, -0.3], [-0.6, 0.3, -1]),
  },
  {
    t: 1.6, y: 0.43, z: -0.2, body: [1.12, 0, 0], torso: [0.08, 0, 0], chest: [0.05, 0, 0], neck: [-0.25, 0, 0], head: [-0.2, 0, 0], spin: 1.15,
    fr: knelt(-0.12, -0.52), fl: knelt(-0.12, -0.56), hr: flat([-0.2, 0.07, 0.24], [-0.1, 0, 1]), hl: flat([-0.21, 0.07, 0.2], [-0.1, 0, 1]),
  },
  {
    t: 1.84, y: 0.5, z: -0.1, body: [0.72, 0, 0], torso: [0.12, 0, 0], chest: [0.05, 0, 0], neck: [-0.2, 0, 0], head: [-0.2, 0, 0], spin: 0.8,
    fr: { at: [-0.14, 0, 0.14], toe: 0.15, knee: [-0.15, 0.4, 1] }, fl: knelt(-0.11, -0.46),
    hr: { at: [-0.15, 0.56, 0.2], elbow: [-1, 0.3, 0], palm: [0, -1, 0], fingers: [0.2, -0.3, 1] }, hl: flat([-0.26, 0.07, 0.24], [-0.2, 0, 1]),
  },
  {
    t: 2.12, y: 0.76, z: -0.02, body: [0.4, 0, 0], torso: [0.1, 0, 0], chest: [0.04, 0, 0], neck: [-0.15, 0, 0], head: [-0.12, 0, 0], spin: 0.25,
    fr: { at: [-0.12, 0, 0.12], toe: 0.15, knee: AHEAD }, fl: { at: [-0.1, 0, -0.17], heel: 0.55, toe: 0.12, knee: AHEAD },
    hr: { at: [-0.18, 0.66, 0.24], elbow: [-1, 0, -0.3], palm: [0.3, -1, 0], fingers: [0.1, -0.7, 0.7] }, hl: { at: [-0.32, 0.72, 0.1], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.3] },
  },
  stood(2.42),
];

// Forwards: the back arches as it's pushed out from under the head, the knees go down first, the
// hands come out and take some of it, then the chest and a cheek.
const FRONT_DOWN: Key[] = [
  STAND,
  {
    t: 0.1, y: 0.87, z: 0.09, body: [0.08, 0, 0], torso: [-0.24, 0, 0.04], chest: [-0.2, 0, 0], neck: [-0.24, 0, 0], head: [-0.3, 0, 0],
    fr: { at: [-0.11, 0, 0.05], toe: 0.14, knee: AHEAD }, fl: { at: [-0.1, 0, 0], heel: 0.2, toe: 0.14, knee: AHEAD },
    hr: { at: [-0.5, 1.1, -0.22], elbow: [-0.7, -0.5, -0.6], palm: [0.2, 0, 1], fingers: [-0.7, 0.2, -0.3] }, hl: { at: [-0.54, 1.0, -0.26], elbow: [-0.7, -0.5, -0.6], palm: [0.2, 0, 1], fingers: [-0.7, 0.1, -0.4] },
  },
  {
    t: 0.27, y: 0.68, z: 0.24, body: [0.2, 0, 0], torso: [0.02, 0, 0.05], chest: [-0.02, 0, 0], neck: [-0.05, 0, 0], head: [-0.1, 0, 0],
    fr: { at: [-0.12, 0, 0.03], heel: 0.65, toe: 0.1, knee: AHEAD }, fl: { at: [-0.11, 0, -0.03], heel: 0.8, toe: 0.1, knee: AHEAD },
    hr: { at: [-0.42, 0.95, 0.55], elbow: [-1, -0.5, -0.3], palm: [0.1, -0.7, 0.8], fingers: [0, 0.6, 1] }, hl: { at: [-0.46, 0.86, 0.48], elbow: [-1, -0.5, -0.3], palm: [0.1, -0.7, 0.8], fingers: [0, 0.6, 1] },
  },
  {
    t: 0.42, y: 0.44, z: 0.3, body: [0.5, 0, 0], torso: [0.08, 0, 0], chest: [0.02, 0, 0], neck: [-0.2, 0, 0], head: [-0.2, 0, 0],
    fr: knelt(-0.13, -0.04), fl: knelt(-0.12, -0.08),
    hr: { at: [-0.28, 0.42, 0.88], elbow: [-1, -0.2, -0.3], palm: [0, -0.9, 0.5], fingers: [0, 0.4, 1] }, hl: { at: [-0.3, 0.36, 0.84], elbow: [-1, -0.2, -0.3], palm: [0, -0.9, 0.5], fingers: [0, 0.4, 1] },
  },
  {
    t: 0.58, y: 0.29, z: 0.3, body: [1.22, 0, 0], torso: [0.04, 0, 0], chest: [-0.04, 0, 0], neck: [-0.35, 0, 0], head: [-0.25, 0, 0],
    fr: { at: [-0.14, 0.0, -0.36], heel: 2.2, toe: 0.1, knee: FLOOR, free: true }, fl: { at: [-0.13, 0.0, -0.39], heel: 2.2, toe: 0.1, knee: FLOOR, free: true },
    hr: flat([-0.3, 0.07, 0.86], [-0.1, 0, 1], [-1, 0.6, -0.3]), hl: flat([-0.32, 0.07, 0.8], [-0.1, 0, 1], [-1, 0.6, -0.3]),
  },
];

const FRONT: Key[] = [
  ...FRONT_DOWN,
  {
    t: 0.76, y: 0.125, z: 0.26, body: [1.5, 0, 0], neck: [-0.12, 0, 0.1], head: [-0.05, 0, 0.55],
    fr: { at: [-0.15, -0.03, -0.5], heel: 2.55, toe: 0.2, knee: FLOOR, free: true }, fl: { at: [-0.16, -0.03, -0.5], heel: 2.55, toe: 0.3, knee: FLOOR, free: true },
    hr: flat([-0.4, 0.05, 0.86], [0.1, 0, 1], [-1, 0.2, -0.8]), hl: flat([-0.44, 0.05, 0.72], [0.1, 0, 1], [-1, 0.2, -0.8]),
  },
  {
    t: 1.08, y: 0.12, z: 0.26, body: [1.51, 0, 0], neck: [-0.1, 0, 0.2], head: [-0.03, 0, 0.75],
    fr: { at: [-0.16, -0.03, -0.5], heel: 2.6, toe: 0.25, knee: FLOOR, free: true }, fl: { at: [-0.18, -0.03, -0.46], heel: 2.5, toe: 0.35, knee: [-0.6, -1, 0.5], free: true },
    hr: flat([-0.38, 0.05, 0.82], [0.1, 0, 1], [-1, 0.3, -0.8]), hl: flat([-0.42, 0.05, 0.68], [0.1, 0, 1], [-1, 0.3, -0.8]),
  },
  {
    t: 1.34, y: 0.3, z: 0.16, body: [1.2, 0, 0], torso: [-0.05, 0, 0], neck: [-0.2, 0, 0], head: [-0.15, 0, 0.1],
    fr: { at: [-0.14, 0.0, -0.46], heel: 2.2, toe: 0.1, knee: FLOOR, free: true }, fl: { at: [-0.13, 0.0, -0.48], heel: 2.2, toe: 0.1, knee: FLOOR, free: true },
    hr: flat([-0.28, 0.07, 0.64], [0, 0, 1], [-1, 0.4, -0.5]), hl: flat([-0.3, 0.07, 0.6], [0, 0, 1], [-1, 0.4, -0.5]),
  },
  {
    t: 1.6, y: 0.44, z: 0.0, body: [1.12, 0, 0], torso: [0.06, 0, 0], chest: [0.04, 0, 0], neck: [-0.25, 0, 0], head: [-0.2, 0, 0],
    fr: knelt(-0.12, -0.33), fl: knelt(-0.12, -0.36), hr: flat([-0.2, 0.07, 0.46], [-0.1, 0, 1]), hl: flat([-0.21, 0.07, 0.42], [-0.1, 0, 1]),
  },
  {
    t: 1.84, y: 0.5, z: 0.02, body: [0.72, 0, 0], torso: [0.12, 0, 0], chest: [0.05, 0, 0], neck: [-0.2, 0, 0], head: [-0.2, 0, 0],
    fr: { at: [-0.14, 0, 0.27], toe: 0.15, knee: [-0.15, 0.4, 1] }, fl: knelt(-0.11, -0.34),
    hr: { at: [-0.15, 0.56, 0.34], elbow: [-1, 0.3, 0], palm: [0, -1, 0], fingers: [0.2, -0.3, 1] }, hl: flat([-0.26, 0.07, 0.38], [-0.2, 0, 1]),
  },
  {
    t: 2.12, y: 0.76, z: 0.02, body: [0.4, 0, 0], torso: [0.1, 0, 0], chest: [0.04, 0, 0], neck: [-0.15, 0, 0], head: [-0.12, 0, 0],
    fr: { at: [-0.12, 0, 0.17], toe: 0.15, knee: AHEAD }, fl: { at: [-0.1, 0, -0.14], heel: 0.55, toe: 0.12, knee: AHEAD },
    hr: { at: [-0.18, 0.66, 0.28], elbow: [-1, 0, -0.3], palm: [0.3, -1, 0], fingers: [0.1, -0.7, 0.7] }, hl: { at: [-0.32, 0.72, 0.12], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.3] },
  },
  stood(2.42),
];

// On the back with a gun: up onto the seat at once, the knees up, leaning back on the left hand (or
// on the stomach's own strength, both hands on a long gun), then a foot under and up off that hand.
const sat = (t: number, two: boolean, breath = 0): Key => ({
  t, y: 0.13, z: -0.44, body: [(two ? -0.42 : -0.52) + breath, 0, 0], torso: [two ? 0.16 : 0.1, 0, 0], chest: [0.14, 0, 0], neck: [0.1, 0, 0], head: [0.06, 0, 0],
  fr: { at: [-0.13, 0, 0.02], toe: 0.2, knee: [0.05, 1, 0.3] }, fl: { at: [-0.12, 0, 0.12], toe: 0.2, knee: [0.05, 1, 0.3] },
  hr: { at: [-0.2, 0.55, -0.05], elbow: [-1, -0.5, 0], palm: [1, 0, 0], fingers: [0, 0, 1] }, hl: flat([-0.36, 0.07, -0.82], [-0.7, 0, -0.6], [-0.5, 0.2, -1]),
});
const backArmed = (two: boolean): Key[] => [
  ...BACK_DOWN,
  {
    t: 0.74, y: 0.125, z: -0.49, body: [-1.22, 0, 0], torso: [0.12, 0, 0], chest: [0.14, 0, 0], neck: [0.34, 0, 0], head: [0.2, 0, 0],
    fr: { at: [-0.16, 0, -0.02], toe: 0.3, knee: UP }, fl: { at: [-0.18, 0.03, 0.1], heel: -0.2, toe: 0.3, knee: UP },
    hr: { at: [-0.44, 0.42, -0.62], elbow: [-1, -0.3, 0.2], palm: [1, 0, 0], fingers: [-0.1, 0.4, 1] }, hl: flat([-0.48, 0.07, -0.86], [-0.8, 0, -0.5], [-0.4, 0.3, -1]),
  },
  sat(0.96, two),
  sat(1.35, two, 0.03),
  sat(1.68, two),
  {
    t: 1.92, y: 0.36, z: -0.3, body: [0.22, 0, 0], torso: [0.12, 0, 0], chest: [0.08, 0, 0], neck: [-0.05, 0, 0], head: [-0.1, 0, 0], spin: -0.25,
    fr: { at: [-0.16, 0, 0.06], toe: 0.2, knee: [-0.2, 0.7, 1] }, fl: { at: [-0.1, 0.0, -0.52], heel: 1.0, toe: 0.05, knee: [-0.5, -0.4, 1], free: true },
    hr: { at: [-0.24, 0.6, 0.12], elbow: [-1, -0.5, 0], palm: [1, 0, 0], fingers: [0, 0, 1] }, hl: flat([-0.4, 0.07, -0.34], [-0.6, 0, 0.4], [-0.8, 0.2, -0.6]),
  },
  {
    t: 2.16, y: 0.74, z: -0.05, body: [0.34, 0, 0], torso: [0.08, 0, 0], chest: [0.04, 0, 0], neck: [-0.12, 0, 0], head: [-0.1, 0, 0], spin: -0.08,
    fr: { at: [-0.12, 0, 0.12], toe: 0.15, knee: AHEAD }, fl: { at: [-0.1, 0, -0.2], heel: 0.55, toe: 0.12, knee: AHEAD },
    hr: HANG, hl: { at: [-0.32, 0.72, 0.1], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.3] },
  },
  stood(2.42),
];
const BACK_ONE = backArmed(false);
const BACK_TWO = backArmed(true);

// On the front with a gun: up on the elbows, the legs apart, the gun out ahead; then a push off the
// left hand onto the knees.
const prone = (t: number, breath = 0): Key => ({
  t, y: 0.125, z: 0.1, body: [1.42, 0, 0], torso: [-0.3 - breath, 0, 0], chest: [-0.26, 0, 0], neck: [-0.3, 0, 0], head: [-0.32, 0, 0],
  fr: { at: [-0.24, -0.03, -0.67], heel: 2.5, toe: 0.5, knee: FLOOR, free: true }, fl: { at: [-0.24, -0.03, -0.67], heel: 2.5, toe: 0.45, knee: FLOOR, free: true },
  hr: { at: [-0.16, 0.24, 0.95], elbow: [-0.6, -1, 0], palm: [1, 0, 0], fingers: [0, 0, 1] }, hl: { at: [-0.16, 0.2, 0.9], elbow: [-0.6, -1, 0], palm: [1, 0, 0], fingers: [0, 0, 1] },
});
const FRONT_ARMED: Key[] = [
  ...FRONT_DOWN,
  { ...prone(0.74), torso: [-0.05, 0, 0], chest: [-0.05, 0, 0], neck: [-0.2, 0, 0], head: [-0.1, 0, 0], z: 0.18 },
  prone(0.96),
  prone(1.32, 0.02),
  prone(1.62),
  {
    t: 1.86, y: 0.44, z: 0.02, body: [0.86, 0, 0], torso: [0, 0, 0], chest: [0, 0, 0], neck: [-0.25, 0, 0], head: [-0.2, 0, 0],
    fr: { at: [-0.15, 0.02, 0.12], heel: 0.2, toe: 0.15, knee: [-0.4, 0.3, 1] }, fl: knelt(-0.12, -0.36),
    hr: { at: [-0.24, 0.55, 0.5], elbow: [-1, -0.5, 0], palm: [1, 0, 0], fingers: [0, 0, 1] }, hl: flat([-0.24, 0.07, 0.42], [-0.1, 0, 1]),
  },
  {
    t: 2.14, y: 0.74, z: 0.02, body: [0.4, 0, 0], torso: [0.08, 0, 0], chest: [0.04, 0, 0], neck: [-0.15, 0, 0], head: [-0.12, 0, 0],
    fr: { at: [-0.12, 0, 0.16], toe: 0.15, knee: AHEAD }, fl: { at: [-0.1, 0, -0.14], heel: 0.55, toe: 0.12, knee: AHEAD },
    hr: HANG, hl: { at: [-0.32, 0.72, 0.12], elbow: [-0.6, 0, -1], palm: [1, 0, 0], fingers: [0, -1, 0.3] },
  },
  stood(2.42),
];

// --- the time between the keys --------------------------------------------------------------------

const ZERO: Turn = [0, 0, 0];
const footOf = (f: FootKey) => [...f.at, f.heel ?? 0, f.toe ?? 0, ...(f.knee ?? AHEAD), f.free ? 1 : 0];
const handOf = (h: HandKey) => [...h.at, ...(h.elbow ?? [-1, 0, 0]), ...(h.palm ?? [1, 0, 0]), ...(h.fingers ?? [0, 0, 1])];
const flatten = (k: Key): number[] => [
  k.y, k.z, k.spin ?? 0, ...k.body, ...(k.torso ?? ZERO), ...(k.chest ?? ZERO), ...(k.neck ?? ZERO), ...(k.head ?? ZERO),
  ...footOf(k.fr), ...footOf(k.fl), ...handOf(k.hr), ...handOf(k.hl),
];

/**
 * Key poses as smooth curves through every one of their numbers: cubic between each two keys, with
 * slopes that keep it inside them (Fritsch and Carlson's), so a value that stops at the floor stops there.
 */
export class Track {
  private readonly t: number[];
  private readonly v: number[][];
  private readonly m: number[][];

  constructor(keys: readonly { t: number; v: number[] }[]) {
    this.t = keys.map((k) => k.t);
    this.v = keys.map((k) => k.v);
    const n = keys.length;
    const width = this.v[0]!.length;
    this.m = this.v.map(() => new Array<number>(width).fill(0));
    for (let c = 0; c < width; c++) {
      for (let i = 1; i < n - 1; i++) {
        const h0 = this.t[i]! - this.t[i - 1]!;
        const h1 = this.t[i + 1]! - this.t[i]!;
        const d0 = (this.v[i]![c]! - this.v[i - 1]![c]!) / h0;
        const d1 = (this.v[i + 1]![c]! - this.v[i]![c]!) / h1;
        // (a turning point is flat; otherwise the harmonic mean of the slopes either side)
        this.m[i]![c] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
      }
    }
  }

  at(t: number, out: number[]): number[] {
    const { t: ts, v, m } = this;
    const last = ts.length - 1;
    let i = 0;
    while (i < last - 1 && t >= ts[i + 1]!) i++;
    const h = ts[i + 1]! - ts[i]!;
    const u = Math.min(1, Math.max(0, (t - ts[i]!) / h));
    const u2 = u * u;
    const u3 = u2 * u;
    const a = 2 * u3 - 3 * u2 + 1;
    const b = (u3 - 2 * u2 + u) * h;
    const c = 3 * u2 - 2 * u3;
    const d = (u3 - u2) * h;
    const v0 = v[i]!;
    const v1 = v[i + 1]!;
    const m0 = m[i]!;
    const m1 = m[i + 1]!;
    for (let k = 0; k < v0.length; k++) out[k] = a * v0[k]! + b * m0[k]! + c * v1[k]! + d * m1[k]!;
    return out;
  }
}

const track = (keys: Key[]) => new Track(keys.map((k) => ({ t: k.t, v: flatten(k) })));
/** Built the first time each is needed. */
const TRACKS = new Map<Key[], Track>();
const trackOf = (keys: Key[]): Track => {
  let t = TRACKS.get(keys);
  if (!t) TRACKS.set(keys, (t = track(keys)));
  return t;
};

const ramp = (t: number, t0: number, t1: number) => {
  const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  return u * u * (3 - 2 * u);
};
/** -pi to pi. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const _n: number[] = [];

/**
 * The fall and the getting up at `t` seconds. The body goes over backwards or forwards, whichever
 * is nearer the way it was thrown, and twists the rest of the way round as it falls; it comes back
 * to the way it faced on its way up (or as it props itself up with a gun).
 */
export function fallPose(t: number, how: Thrown): Pose {
  const way = wrap(how.way);
  const back = Math.abs(way) > Math.PI / 2;
  const keys = back ? (how.armed === 1 ? BACK_ONE : how.armed ? BACK_TWO : BACK) : how.armed ? FRONT_ARMED : FRONT;
  const v = trackOf(keys).at(t, _n);
  const round = back ? wrap(way - Math.PI) : way;
  const twist = round * ramp(t, 0.02, 0.5) * (1 - (how.armed ? ramp(t, 0.7, 1) : ramp(t, FALL_UP, 2.1)));
  // the side that leads: everything mirrored for the other
  const s = how.side;
  const turn = (i: number): Turn => [v[i]!, v[i + 1]! * s, v[i + 2]! * s];
  const vec = (i: number): Vec => [v[i]!, v[i + 1]!, v[i + 2]!];
  const foot = (i: number): Foot => ({ at: vec(i), heel: v[i + 3]!, toe: v[i + 4]!, knee: vec(i + 5), free: v[i + 8]! });
  const hand = (i: number): Hand => ({ place: vec(i), elbow: vec(i + 3), palm: vec(i + 6), fingers: vec(i + 9), fist: 0.22 });
  const fr = foot(18);
  const fl = foot(27);
  const hr = hand(36);
  const hl = hand(48);
  const right = s > 0;
  const pose: Pose = {
    bodyAt: [0, v[0]!, v[1]!],
    body: turn(3),
    torso: turn(6),
    chest: turn(9),
    neck: turn(12),
    head: turn(15),
    footR: right ? fr : fl,
    footL: right ? fl : fr,
    handR: right ? hr : hl,
    handL: right ? hl : hr,
    // (never quite 0, so a walker still sliding from the knock doesn't cut it short)
    flip: 1e-5,
    spin: twist + v[2]! * s,
  };
  if (how.armed) {
    // the right hand keeps the gun all through (whichever side leads, it's the left that pushes off)
    pose.handR = hr;
    pose.handL = hl;
    pose.footR = fr;
    pose.footL = fl;
    for (const [k, i] of [['body', 3], ['torso', 6], ['chest', 9], ['neck', 12], ['head', 15]] as const) pose[k] = vec(i);
    pose.spin = twist + v[2]!;
    const up = ramp(t, FALL_DOWN, PROP_FROM);
    const off = ramp(t, PROP_TO - 0.08, PROP_TO + 0.12) * (1 - ramp(t, 2.05, 2.35));
    pose.gun = { right: up, left: up * (1 - off) * (back && how.armed === 1 ? ramp(t, 2.05, 2.35) : 1), up: 1 - ramp(t, PROP_TO - 0.05, PROP_TO + 0.2), twist: back ? 0.45 : 0.15 };
  }
  return pose;
}

/** Knocked at speed on a throne, or anywhere the legs can't follow: thrown back in it, folded forward, and up again. */
export function slumpPose(t: number, how: Thrown): Pose {
  const s = Math.abs(wrap(how.way)) > Math.PI / 2 ? 1 : -1;
  const jolt = ramp(t, 0, 0.12) * (1 - ramp(t, 0.16, 0.5));
  const slump = ramp(t, 0.3, 0.75) * (1 - ramp(t, 1.35, 2.2));
  const arm: Hand = { upper: [-0.35, -1, 0.35 + 0.5 * jolt], fore: [-0.05, -0.8 + 0.7 * jolt, 0.75], palm: [0.6, -0.6, 0], fist: 0.25 };
  return {
    torso: [-0.3 * s * jolt + 0.42 * slump, 0.1 * how.side * slump, 0.08 * how.side * slump],
    chest: [-0.2 * s * jolt + 0.22 * slump, 0, 0],
    neck: [0.25 * s * jolt + 0.2 * slump, 0, 0],
    head: [0.3 * s * jolt + 0.3 * slump, 0, 0.12 * how.side * slump],
    handR: arm,
    handL: arm,
  };
}
