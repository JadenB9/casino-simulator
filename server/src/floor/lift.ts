// The elevator (shared/src/lifts.ts): a ride starts only from beside the doors of the zone you're
// in, and never while the law holds you (presence's `confine`), and it moves
// you in front of the other zone's doors at once (presence.teleport, which the client hears as
// `tp`). A refusal is told as `lift.no` in words, and the car's doors open again.

import { LIFTS, liftRefusal, type LiftRefusal } from '../../../shared/src/lifts.ts';
import type { ZoneId } from '../../../shared/src/zones.ts';
import type { FloorAtt, Presence } from './presence.ts';

const SAY: Record<LiftRefusal, string> = {
  here: 'You’re already on this floor.',
  held: 'Security has you. Not now.',
  far: 'Walk up to the elevator first.',
  nohome: 'There is no apartment there. They’re sold at the Residences desk in the hotel lobby (G), and anyone can visit the ones there are.',
};

/** Take `att`'s player to `to`: null when they went, or what to tell them when they didn't. */
export function ride(presence: Presence, att: FloorAtt, to: ZoneId, aptExists = false, apt: number | null = null): string | null {
  // where the floor sees them now (a walker's attachment is only saved at rest)
  const at = presence.positionOf(att.accountId);
  if (!at) return SAY.far;
  const no = liftRefusal({ x: at.x, z: at.z, confine: att.confine, home: aptExists ? 1 : 0, apt: att.apt, want: apt }, to);
  if (no) return SAY[no];
  // 2.2: the elevator is only ever offered to someone on their feet, so a seat the floor still has
  // for them is one a table is keeping for a dropped connection (two minutes: table/host.ts). They
  // came back and walked off: they're up, and the chips come home when the table lets the seat go.
  if (att.at) presence.setStation(att.accountId, null);
  const a = LIFTS[to].arrive;
  if (!presence.teleport(att.accountId, a.x, a.z, a.r)) return SAY.far;
  // v7.4: a car you're still in (or the floor thinks you are: a get-in the client gave up on)
  // doesn't hold you up: the valet takes it back to your garage once you've gone
  if (att.car) presence.setCar(att.accountId, null, null);
  return null;
}
