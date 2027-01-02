// v7: the apartment's plan, in world metres inside the home zone (shared/src/zones.ts ZONES.home:
// x -160..-120, z 50..90). One plan for everyone; each owner is alone in theirs.
//
//   The elevator opens from the west wall into an entry hall. North of the hall the bedroom
//   (behind a partition with a door by the hall), north-east the kitchen along the glass and the
//   dining table under its light; south-west a games corner, south-east the living room facing a
//   wall for the television, the piano by the east glass. Past the east glass, the terrace (the
//   Penthouse step opens its door). Glass on three sides: the city at night, 31 floors down.
//
// Every piece of furniture has its place (SLOTS, by shared/src/estate.ts HomeSlot), where you walk
// up to it and E offers that slot's pieces.

import type { HomePlace, HomeSlot } from '../../../../shared/src/estate.ts';
import { LIFTS } from '../../../../shared/src/lifts.ts';
import { byteToYaw } from '../../net/presence.ts';
import { bankSpan } from '../city/bank.ts';
import { corners, overlaps } from '../layout.ts';

/** The flat inside its walls, the ceiling's height, the walls' thickness. */
export const APT = { x0: LIFTS.home.x / 100, x1: -130, z0: 58, z1: 84, height: 3.8, wall: 0.24 } as const;

/**
 * 1.3: the west wall's opening for the elevator, exactly the bank's width (it was 2.8 m for a 2.7 m
 * bank, and the 5 cm either side looked straight out at the city).
 */
export const LIFT_OPENING = { z0: LIFTS.home.z / 100 - bankSpan(LIFTS.home.cars) / 2, z1: LIFTS.home.z / 100 + bankSpan(LIFTS.home.cars) / 2 } as const;

/** The entry hall by the elevator. */
export const HALL = { x0: APT.x0, x1: -150, z0: 66, z1: 74 } as const;

/** The bedroom's partitions: along z (its south side, a door by the hall) and along x (its east side). */
export const BEDROOM = { x1: -143, z1: 65.8, door: { x0: -153.5, x1: -152 } } as const;

/**
 * v7.4: the en-suite bathroom in the bedroom's south-east corner, inside the bedroom's two
 * partitions (east and south) and two walls of its own (west, and north with the door toward the
 * bed): the room inside its walls, and the door's x range.
 */
export const BATH = { x0: -147.3, x1: -143, z0: 61.2, z1: 65.68, door: { x0: -146.9, x1: -146 }, wall: 0.1 } as const;

/** The south wall is solid this far east (the television's wall), glass the rest of the way. */
export const SOUTH_SOLID_TO = -137.6;

/** The terrace past the east glass, and its door (open from the Penthouse step). */
export const TERRACE = { x0: APT.x1, x1: -121.4, z0: 60, z1: 82, door: { z0: 70.2, z1: 73.8 } } as const;

/** How far below the flat the street is (the city's lights down there). */
export const DEPTH = 104;

export interface SlotPlace {
  x: number;
  z: number;
  /** The way the piece faces (rotation.y: 0 faces +z). */
  yaw: number;
  /** Stand within this of it for E (m). */
  reach: number;
  /** Where the prompt points (the piece's middle, or its front). */
  label?: string;
}

/** Where each slot's piece stands. */
export const SLOTS: Record<HomeSlot, SlotPlace> = {
  bed: { x: -151.9, z: 61.8, yaw: Math.PI / 2, reach: 2.6 },
  safe: { x: -144.1, z: 58.7, yaw: 0, reach: 1.6 },
  kitchen: { x: -136.4, z: 60.2, yaw: 0, reach: 2.8 },
  dining: { x: -137.2, z: 66.4, yaw: 0, reach: 2.4 },
  chandelier: { x: -137.2, z: 66.4, yaw: 0, reach: 0 },
  bar: { x: -147.4, z: 66.35, yaw: 0, reach: 1.9 },
  // (2.2: a little further from the glass: the big tank stood in the fridge's corner)
  aquarium: { x: -142.72, z: 62.3, yaw: Math.PI / 2, reach: 2.2 },
  tv: { x: -141.6, z: 83.7, yaw: Math.PI, reach: 2.4 },
  sofa: { x: -141.6, z: 78.8, yaw: 0, reach: 2 },
  rug: { x: -141.6, z: 80.4, yaw: 0, reach: 0 },
  art: { x: -153.86, z: 80.5, yaw: Math.PI / 2, reach: 2.2 },
  // 2.2: the games' corner: the billiard table with room for a cue all round, the machines in a row
  // on the west wall, the air hockey between; the card table in the middle of the hall, under its lamp
  games: { x: -149.5, z: 80.7, yaw: 0, reach: 2.2 },
  arcade: { x: -153.52, z: 74.72, yaw: Math.PI / 2, reach: 1.4 },
  pinball: { x: -153.2, z: 75.9, yaw: Math.PI / 2, reach: 1.4 },
  hoops: { x: -152.74, z: 77.28, yaw: Math.PI / 2, reach: 1.8 },
  air: { x: -148.1, z: 77.1, yaw: Math.PI / 2, reach: 2 },
  cards: { x: -144.4, z: 72.6, yaw: 0, reach: 2.6 },
  jukebox: { x: -146.4, z: 83.45, yaw: Math.PI, reach: 1.4 },
  piano: { x: -134.2, z: 79.4, yaw: -Math.PI / 2, reach: 2.2 },
  plant: { x: -131.3, z: 82.6, yaw: 0, reach: 1.2 },
  trophy: { x: -153.62, z: 73.1, yaw: Math.PI / 2, reach: 1.4 },
  sculpture: { x: -138.4, z: 71.8, yaw: 0, reach: 1.6 },
  neon: { x: -147.4, z: BEDROOM.z1 + 0.002, yaw: 0, reach: 0 },
  telescope: { x: -131.3, z: 60.4, yaw: Math.PI / 2, reach: 1.4 },
  // v7.4: the bathroom (E inside it, or at its door)
  bath: { x: -145.15, z: 63.44, yaw: 0, reach: 2.2 },
  // v1.1: a lamp by the sofa, a bookcase on the bathroom's outside wall, a desk at the bedroom's
  // window, and a grill out on the balcony
  lamp: { x: -144.6, z: 78.4, yaw: 0, reach: 1.4 },
  books: { x: -147.62, z: 63.6, yaw: -Math.PI / 2, reach: 1.8 },
  desk: { x: -148.7, z: 58.8, yaw: 0, reach: 1.8 },
  grill: { x: -122.75, z: 61.5, yaw: -Math.PI / 2, reach: 1.6 },
};

/**
 * 2.2.2: pieces that belong somewhere else than the rest of their slot. The vault's door is let into
 * the bedroom's east wall (it hung in the air where the steel safe stands, by the window).
 */
const ELSEWHERE: Partial<Record<HomeSlot, Partial<Record<string, SlotPlace>>>> = {
  safe: { vault: { x: BEDROOM.x1 - 0.04, z: 59.82, yaw: -Math.PI / 2, reach: 1.9 } },
};
/** A piece's own place, for its style. */
export const ownPlace = (slot: HomeSlot, style?: string): SlotPlace => ELSEWHERE[slot]?.[style ?? ''] ?? SLOTS[slot];

/**
 * v1.1: where a slot's piece stands in this apartment: where its owner moved it, or its own place.
 * The chandelier hangs over the dining table and the rug lies in front of the sofa wherever they go.
 */
export function placeOf(slot: HomeSlot, places: Partial<Record<HomeSlot, HomePlace>> | undefined, style?: string): SlotPlace {
  const own = ownPlace(slot, style);
  const follow: HomeSlot | null = slot === 'chandelier' ? 'dining' : slot === 'rug' ? 'sofa' : null;
  const at = places?.[follow ?? slot];
  if (!at) return own;
  const x = at.x / 100;
  const z = at.z / 100;
  // (the billiard table stands square to the walls: its game is played along them)
  const yaw = slot === 'games' ? Math.round(byteToYaw(at.r) / (Math.PI / 2)) * (Math.PI / 2) : byteToYaw(at.r);
  if (!follow) return { ...own, x, z, yaw };
  // the follower's offset from its leader's own place, turned with it
  const lead = SLOTS[follow];
  const dx = own.x - lead.x;
  const dz = own.z - lead.z;
  const t = yaw - lead.yaw;
  return { ...own, x: x + dx * Math.cos(t) + dz * Math.sin(t), z: z - dx * Math.sin(t) + dz * Math.cos(t), yaw: own.yaw + t };
}

/** A piece's own room on the floor, in its frame: what stands in it of it, the chairs round a table too. */
export type Room = readonly [x0: number, x1: number, z0: number, z1: number];

const OWN: Record<HomeSlot, Room | null> = {
  // (the kitchen's run and the bathroom are built in: FIXED and the walls say what they take)
  sofa: [-1.42, 1.42, -0.48, 1.58],
  // (the console's back is let into the wall, the tank's against it)
  tv: [-1.22, 1.22, -0.3, 0.02],
  bed: [-1.47, 1.47, -1.22, 1.22],
  rug: null,
  art: [-1.22, 1.22, 0, 0.12],
  plant: [-0.42, 0.42, -0.4, 0.4],
  dining: [-1.32, 1.32, -1.2, 1.2],
  kitchen: null,
  bar: [-0.47, 0.47, 0.03, 0.57],
  aquarium: [-1.69, 1.69, -0.15, 0.56],
  piano: [-0.87, 0.87, -2.03, 1.42],
  games: [-1.43, 1.43, -0.8, 0.8],
  arcade: [-0.38, 0.38, -0.42, 0.48],
  jukebox: [-0.43, 0.43, -0.32, 0.34],
  safe: [-0.36, 0.36, -0.3, 0.34],
  trophy: [-0.73, 0.73, -0.27, 0.29],
  sculpture: [-0.76, 0.76, -0.8, 0.8],
  neon: null,
  telescope: [-0.36, 0.36, -0.39, 0.6],
  chandelier: null,
  bath: null,
  // (the arc reaches over the sofa: only its foot takes floor)
  lamp: [-0.24, 0.24, -0.24, 0.24],
  books: [-1.22, 1.22, -0.2, 0.2],
  desk: [-0.72, 0.72, -0.37, 0.93],
  grill: [-0.36, 0.36, -0.36, 0.36],
  cards: [-1.84, 1.84, -1.22, 1.22],
  air: [-0.65, 0.65, -1.2, 1.2],
  pinball: [-0.38, 0.38, -0.74, 0.7],
  hoops: [-0.52, 0.52, -1.22, 1.2],
};
/** Where a style of a piece takes more, or stands another way, than the rest of its kind. */
const STYLED: Partial<Record<HomeSlot, Partial<Record<string, Room>>>> = {
  sofa: { velvet: [-1.73, 1.73, -0.48, 1.62] },
  tv: { cinema: [-2.59, 2.59, -0.3, 0.02] },
  bed: { canopy: [-1.67, 1.67, -1.22, 1.13], round: [-1.48, 1.48, -1.18, 1.78], platform: [-1.67, 1.67, -1.32, 1.2] },
  plant: { olive: [-0.76, 0.76, -0.75, 0.94], palm: [-1.2, 1.2, -1.16, 1.18] },
  dining: { oak: [-1.14, 1.14, -1.2, 1.21], marble: [-1.72, 1.72, -1.22, 1.21] },
  kitchen: { chef: [-1.72, 1.72, 1.08, 3.0] },
  bar: { wine: [-2.22, 2.22, 0, 0.48] },
  aquarium: { shark: [-3.3, 3.3, -0.15, 0.57] },
  // (its surround's back is let into the wall)
  safe: { vault: [-1.02, 1.02, -0.02, 0.26] },
  books: { library: [-1.83, 1.83, -0.2, 0.39] },
  desk: { exec: [-1.02, 1.02, -0.42, 1.13] },
  grill: { outdoor: [-1.26, 1.26, -0.4, 0.43] },
};
export const roomOf = (slot: HomeSlot, style: string): Room | null => STYLED[slot]?.[style] ?? OWN[slot];

/** What's built in and stands on the floor, from which step on. */
export const FIXED: readonly { tier: number; until?: number; box: Room }[] = [
  { tier: 1, box: [-142.27, -131.56, 58, 58.94] }, // the kitchen's run
  { tier: 2, box: [-132.58, APT.x1, 63.08, 68.52] }, // the wet bar and its stools
  { tier: 2, box: [-136.22, -133.58, 83.13, APT.z1] }, // the fireplace
  { tier: 1, box: [-150.42, -149.98, 73.7, 73.98] }, // the tablet
  { tier: 3, box: [-129.72, -122.58, 63.3, 78.72] }, // the pool and the loungers
  { tier: 3, box: [-126.72, -124.08, 79.28, 81.92] }, // the tub
  { tier: 3, box: [-126.18, -124.62, 60.82, 62.38] }, // the fire pit
];

/** Where the home panel is (a wall tablet by the elevator): E opens the whole catalogue and the upgrades. */
export const TABLET = { x: -150.2, z: 73.84, yaw: Math.PI } as const;

/** Floor kept clear for the doors, the elevator and the home tablet (x0, x1, z0, z1). */
export const CLEAR: readonly Room[] = [
  [APT.x0, APT.x0 + 2.6, 68.3, 71.7], // the elevator's doors and a step out of them
  [BEDROOM.door.x0 - 0.2, BEDROOM.door.x1 + 0.2, BEDROOM.z1 - 0.9, BEDROOM.z1 + 0.9],
  [BATH.door.x0 - 0.2, BATH.door.x1 + 0.2, BATH.z0 - 1.0, BATH.z0 + 0.4],
  [APT.x1 - 1.2, APT.x1 + 1.2, TERRACE.door.z0, TERRACE.door.z1],
  [TABLET.x - 0.7, TABLET.x + 0.7, TABLET.z - 1.0, TABLET.z],
];

/** The four corners of a piece's room where it stands. */
export function takes(slot: HomeSlot, style: string, at: { x: number; z: number; yaw: number }): [number, number][] | null {
  const r = roomOf(slot, style);
  if (!r) return null;
  const [cx, cz] = [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2];
  const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)];
  return corners(at.x + cx * c + cz * s, at.z - cx * s + cz * c, r[1] - r[0], r[3] - r[2], at.yaw) as [number, number][];
}

const fixedAt = (tier: number) => FIXED.filter((f) => f.tier <= tier).map(({ box: [x0, x1, z0, z1] }) => corners((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0) as [number, number][]);

/** Whether a piece of `slot` would stand in something at `at`: what's built in, or the other pieces as they stand. */
export function inTheWay(slot: HomeSlot, style: string, at: { x: number; z: number; yaw: number }, others: Iterable<[HomeSlot, { style: string; at: SlotPlace }]>, tier: number): boolean {
  const me = takes(slot, style, at);
  if (!me) return false;
  if (fixedAt(tier).some((f) => overlaps(me, f))) return true;
  for (const [other, o] of others) {
    if (other === slot) continue;
    const it = takes(other, o.style, o.at);
    if (it && overlaps(me, it)) return true;
  }
  return false;
}

/**
 * 2.2: where everything stands: each piece where its owner moved it, unless it would stand in
 * another there (a bigger sofa bought since, a wet bar built, a game with a place of its own now):
 * then it's back in its own place. The same answer on every screen. Their own places are laid out
 * so that none meets another (client/test/home-layout.test.ts).
 */
export function standAt(pieces: ReadonlyMap<HomeSlot, string>, places: Partial<Record<HomeSlot, HomePlace>> | undefined, tier: number): Map<HomeSlot, { style: string; at: SlotPlace }> {
  const moved = { ...places };
  const all = () => new Map([...pieces].map(([slot, style]) => [slot, { style, at: placeOf(slot, moved, style) }]));
  let out = all();
  for (;;) {
    const bad = (Object.keys(moved) as HomeSlot[]).sort().find((slot) => {
      const p = out.get(slot);
      return p && inTheWay(slot, p.style, p.at, out, tier);
    });
    if (!bad) return out;
    delete moved[bad];
    out = all();
  }
}

/** The fireplace (the Grand step) on the living room's wall, beside the television. */
export const FIREPLACE = { x: -134.9, z: 83.7 } as const;


/** Inside the flat (not the terrace)? */
export function inFlat(x: number, z: number): boolean {
  return x >= APT.x0 && x <= APT.x1 && z >= APT.z0 && z <= APT.z1;
}

/** On the terrace? */
export function onTerrace(x: number, z: number): boolean {
  return x > APT.x1 && x <= TERRACE.x1 && z >= TERRACE.z0 && z <= TERRACE.z1;
}
