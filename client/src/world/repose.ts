// 2.2: how somebody is on a seat that isn't a chair: laid back on a lounger, sunk in a floating ring,
// up to the chest in the hot tub. Shared by your own sitting (life/sitting.ts) and the others'
// (remote-players.ts).

import type { Person } from './characters.ts';
import type { Pose } from './gestures.ts';

export type Repose = 'lounge' | 'float' | 'soak';

const FAR: [number, number, number] = [0, 1, 0.25];

/** On your back on a lounger whose cushion is `top` high, the feet ahead: a hand behind the head. */
const lounge = (top: number): Pose => ({
  bodyAt: [0, top + 0.12, -0.02],
  body: [-0.95, 0, 0],
  torso: [0.1, 0, 0],
  chest: [0.08, 0, 0],
  neck: [0.2, 0, 0],
  head: [0.14, 0.12, 0],
  footR: { at: [-0.1, top + 0.03, 0.86], heel: -1.25, toe: 0.3, knee: FAR, free: 1 },
  footL: { at: [-0.13, top + 0.03, 0.6], heel: -0.5, toe: 0.15, knee: FAR, free: 1 },
  handR: { at: [-0.3, 0.42, -0.06], elbow: [-1, 0.2, 0.1], palm: [0.4, 0, 1], fingers: [1, 0.5, 0], fist: 0.1 },
  handL: { at: [0.02, -0.62, 0.3], elbow: [-1, -0.3, -0.2], palm: [0, 0, -1], fingers: [0.8, -0.3, 0], fist: 0.1 },
});

/** Sat through a floating ring, the legs over its edge and the arms along it. */
const float = (top: number): Pose => ({
  bodyAt: [0, top - 0.02, -0.12],
  body: [-0.8, 0, 0],
  torso: [0.16, 0, 0],
  chest: [0.1, 0, 0],
  neck: [0.15, 0, 0],
  head: [0.15, 0, 0],
  footR: { at: [-0.17, top + 0.02, 0.78], heel: -0.6, toe: 0.3, knee: FAR, free: 1 },
  footL: { at: [-0.13, top - 0.02, 0.84], heel: -0.75, toe: 0.2, knee: FAR, free: 1 },
  handR: { at: [-0.78, -0.4, 0.2], elbow: [-0.6, -0.5, -0.8], palm: [0, -0.6, -1], fist: 0.15 },
  handL: { at: [-0.78, -0.4, 0.2], elbow: [-0.6, -0.5, -0.8], palm: [0, -0.6, -1], fist: 0.15 },
});

/** On the tub's bench, both arms out along its rim. */
const soak: Pose = {
  torso: [-0.14, 0, 0],
  neck: [-0.12, 0, 0],
  head: [-0.1, 0, 0],
  handR: { at: [-0.88, -0.14, -0.2], elbow: [-0.4, -1, -0.4], palm: [0, -1, 0], fist: 0.1 },
  handL: { at: [-0.88, -0.14, -0.2], elbow: [-0.4, -1, -0.4], palm: [0, -1, 0], fist: 0.1 },
};

/** Put somebody on such a seat (every frame is fine), or off it again. */
export function settle(p: { hold?: Person['hold']; sit?(top: number | null, ease?: boolean): void }, how: Repose | null, top = 0): void {
  if (how === 'soak') {
    p.sit?.(top, true);
    p.hold?.(soak, 0.4);
  } else if (how) {
    p.sit?.(null, true);
    p.hold?.(how === 'lounge' ? lounge(top) : float(top), 0.4);
  } else p.hold?.(null, 0.3);
}
