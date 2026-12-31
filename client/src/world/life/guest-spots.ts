// 2.1: who's out tonight: the casino's guests, where each of them is and what they're doing there.
// They sit at the bar and in its booths, by the lounge's fire, on benches; a few play the machines;
// some stand about in twos and threes, talking, or looking at the fountain and the car; four are on
// their way somewhere. Data and geometry only (guests.ts brings them to life), all of it from the
// floor plan, so when a room moves they move with it.
//
// They are part of the room, like the staff: no names, no accounts, nothing they do reaches a table.
// They give way: a seat or a machine a player takes is simply free (guests.ts), and nobody stands
// where the waiters or the celebrities walk (guests.test.ts).

import { SKIN_TONES, type Body, type Look } from '../../../../shared/src/look.ts';
import type { FloorPlan } from '../layout.ts';
import type { LifePoints, Seatable } from '../life-points.ts';
import { withHead } from '../people/cast.ts';

/** What someone does where they are (guests.ts plays it). */
export type Doing =
  /** Talking with the others of their group. */
  | 'talk'
  /** Playing the machine they sit at. */
  | 'play'
  /** Looking at something: the way they face. */
  | 'look'
  /** On their own with their thoughts, or a drink. */
  | 'rest'
  /** Filling in a slip at the cashier's desk. */
  | 'write';

export interface GuestSpot {
  id: string;
  room: string;
  /** Those with the same group talk to each other. */
  group: string;
  doing: Doing;
  look: Look;
  /** On a seat of the floor's own (life-points.ts), at a machine's stool, or standing. */
  at: { seat: Seatable } | { station: string } | { x: number; z: number; yaw: number };
  /** The bar order in their hand. */
  drink?: string;
  /** The first to come: these are out on every device, the rest on High only. */
  core: boolean;
}

/** A walk through the building and back (guests.ts), its stops in world metres: x, z, facing, seconds. */
export interface Stroll {
  id: string;
  look: Look;
  stops: readonly (readonly [x: number, z: number, face: number, secs: number])[];
  core: boolean;
}

// --- looks ----------------------------------------------------------------------------------------

type Dress = 'suit' | 'casual' | 'hoodie' | 'beach' | 'dress' | 'smart';
const BODY: Record<Dress, Body> = { suit: 'm', casual: 'm', hoodie: 'm', beach: 'm', dress: 'f', smart: 'f' };
/** Only heads the staff wear already, so a guest costs no new face to fetch. */
const FACES: Record<Body, readonly string[]> = { m: ['wave', 'beard', 'crop', 'casual', 'fade', 'suit', 'bald'], f: ['long', 'tail', 'updo', 'smart', 'bun'] };
const HAIR: Record<'fair' | 'dark', readonly string[]> = {
  fair: ['#2b1d14', '#6b4226', '#8f6a3e', '#1b1512', '#b89660', '#7a3b22', '#8c8a86'],
  dark: ['#0e0c0b', '#1b1512', '#2b1d14', '#6f6c68'],
};
const CLOTH: Record<Dress, readonly (readonly [top: string, bottom: string])[]> = {
  suit: [['#22283a', '#22283a'], ['#3b3f46', '#3b3f46'], ['#5b4632', '#3a2d22'], ['#17181c', '#17181c'], ['#4a2430', '#1c1b20']],
  casual: [['#34546e', '#23262e'], ['#d9d3c4', '#39404e'], ['#6a2f2c', '#24262c'], ['#3f5a45', '#2c2a28'], ['#8b8f96', '#1f2126']],
  hoodie: [['#2c3e57', '#22252c'], ['#6d7076', '#1f2229'], ['#7b2e33', '#25272e']],
  beach: [['#2b8a86', '#d8c9a6'], ['#c8643a', '#3d4a58']],
  dress: [['#7a1430', '#7a1430'], ['#16181d', '#16181d'], ['#1f4f46', '#1f4f46'], ['#2a3570', '#2a3570'], ['#b08a3e', '#b08a3e'], ['#5a2a5e', '#5a2a5e']],
  smart: [['#e4dfd3', '#1d1f26'], ['#46606f', '#17191e'], ['#6b2338', '#1a1b20'], ['#2c2e36', '#2c2e36'], ['#b9764a', '#22242a']],
};

let dealt: Record<string, number> = {};
const next = (key: string, of: number) => (dealt[key] = ((dealt[key] ?? -1) + 1) % of);

/** The next person in those clothes: faces, colours and skin each walk their own list, so no two are alike. */
function someone(dress: Dress): Look {
  const body = BODY[dress];
  const tone = (next('skin', SKIN_TONES.length) * 3 + 1) % SKIN_TONES.length;
  // (bare legs in the two palest tones look like stockings under the rooms' lamps)
  const skin = dress === 'dress' ? Math.max(2, tone) : tone;
  const hairs = skin >= 5 ? HAIR.dark : HAIR.fair;
  const [top, bottom] = CLOTH[dress][next(dress, CLOTH[dress].length)]!;
  const k = next('size', 11);
  return {
    v: 1,
    body,
    outfit: withHead(dress, FACES[body][next(`face-${body}`, FACES[body].length)]!),
    skin,
    hair: hairs[next(skin >= 5 ? 'dark' : 'fair', hairs.length)]!,
    top,
    bottom,
    shoes: dress === 'beach' ? '#5a4630' : dress === 'hoodie' ? '#d8d6d0' : '#131214',
    height: (body === 'f' ? 0.955 : 0.99) + ((k * 4) % 11) * 0.008,
    build: 0.94 + ((k * 7) % 11) * 0.018,
  };
}

// --- who's where ----------------------------------------------------------------------------------

type Who = [dress: Dress, drink?: string];
type Row =
  | { seats: [id: string, ...Who][]; doing?: Doing; core?: boolean }
  | { plays: [station: string, dress: Dress][]; core?: boolean }
  /** Room-local x, z and the way they face; talkers are turned to the middle of their group. */
  | { stands: [x: number, z: number, yaw: number | null, ...Who][]; room: string; doing?: Doing; core?: boolean };

const E = Math.PI / 2;
const ROWS: Row[] = [
  // the bar: a couple on the stools, someone alone with a whiskey further down, the booths, a table by the stage
  { seats: [['bar.stool.5', 'dress', 'cocktail'], ['bar.stool.6', 'suit', 'whiskey']], doing: 'talk', core: true },
  { seats: [['bar.stool.9', 'casual', 'beer']], doing: 'rest' },
  { seats: [['bar.booth.1.1', 'smart'], ['bar.booth.1.3', 'casual']], doing: 'talk', core: true },
  { seats: [['bar.booth.3.2', 'suit'], ['bar.booth.3.3', 'dress'], ['bar.booth.3.4', 'smart']], doing: 'talk' },
  { seats: [['bar.hightop.5.2', 'dress', 'champagne'], ['bar.hightop.5.3', 'suit', 'red-wine']], doing: 'look' },
  // the lounge: across a coffee table, by the fire, round the pool table
  { seats: [['lounge.sofa.2a.2', 'suit'], ['lounge.sofa.2b.1', 'smart']], doing: 'talk', core: true },
  { seats: [['lounge.armchair.2', 'casual']], doing: 'rest' },
  { stands: [[-2.35, 3.0, null, 'casual', 'beer'], [-2.25, 4.1, null, 'smart']], room: 'lounge', doing: 'talk' },
  // the lobby
  { seats: [['lobby.bench.2.2', 'smart']], doing: 'rest', core: true },
  { stands: [[-4.5, -2.7, null, 'suit'], [-4.65, -3.55, null, 'dress']], room: 'lobby', doing: 'talk' },
  // the pit: by the fountain, at the car's ropes, watching the wheel and the dice
  { stands: [[3.0, 9.15, null, 'dress'], [3.9, 9.65, null, 'suit']], room: 'pit', doing: 'talk', core: true },
  { stands: [[9.25, 6.2, E, 'hoodie'], [9.2, 7.25, E - 0.15, 'smart']], room: 'pit', doing: 'look' },
  { seats: [['pit.banquette.1.2', 'dress']], doing: 'rest' },
  { stands: [[-4.75, -7.0, -E, 'suit', 'whiskey'], [1.15, -6.2, -E - 0.1, 'casual']], room: 'pit', doing: 'look' },
  { stands: [[-8.8, 5.5, -E + 0.1, 'beach', 'margarita']], room: 'pit', doing: 'look' },
  // the machines
  { plays: [['slots-cherries-6', 'smart'], ['slots-wild-6', 'casual'], ['pa-9', 'suit']], core: true },
  { plays: [['slots-pigs-2', 'beach'], ['slots-goldrush-4', 'dress'], ['slots-diamonds-7', 'suit'], ['slots-neon-4', 'hoodie'], ['slots-sevens-6', 'casual'], ['pa-11', 'smart']] },
  // the poker room and the salon
  { stands: [[-0.15, -1.5, null, 'suit'], [0.6, -1.8, null, 'casual', 'beer']], room: 'poker', doing: 'talk', core: true },
  { stands: [[5.2, 3.9, null, 'dress', 'champagne'], [5.9, 3.1, null, 'suit', 'champagne']], room: 'salon', doing: 'talk' },
  // the cashier: one writing out a slip, one waiting
  { stands: [[-1.5, 2.4, Math.PI, 'smart']], room: 'bank', doing: 'write' },
  { seats: [['bank.bench.1.2', 'suit']], doing: 'rest' },
  // the yard: warming their hands at the drum
  { stands: [[-4.45, -1.6, null, 'hoodie'], [-4.35, -2.75, null, 'casual']], room: 'yard', doing: 'talk' },
  // and one with a beer at a barrel, by the wheel
  { stands: [[3.85, -0.5, null, 'casual', 'beer'], [3.5, -1.8, null, 'suit']], room: 'yard', doing: 'talk' },
  // the parlour's cat, and the bingo hall
  { stands: [[4.9, -3.45, Math.PI, 'casual']], room: 'parlour', doing: 'look' },
  { seats: [['bingo.hightop.3.1', 'smart'], ['bingo.hightop.3.2', 'casual']], doing: 'talk' },
  { seats: [['online.sofa.1.2', 'hoodie']], doing: 'rest' },
];

const STROLLS: { id: string; dress: Dress; room: string; stops: [room: string, x: number, z: number, face: number, secs: number][]; core?: boolean }[] = [
  // in from the doors to look at the fountain, a word at the bar, and back
  { id: 'doors', dress: 'suit', room: 'lobby', core: true, stops: [['lobby', -1.7, 3.6, 0.4, 9], ['pit', 4.6, 5.0, 0, 14], ['bar', 2.7, -0.4, E, 16], ['pit', -2.6, 0.6, Math.PI, 12]] },
  // round the slots and out to the yard's wheel
  { id: 'slots', dress: 'casual', room: 'slots', core: true, stops: [['slots', 3.7, -0.6, Math.PI, 11], ['slots', -3.75, -1.2, 0, 10], ['yard', 1.0, -2.3, 0, 15], ['slots', -1.9, 3.1, -E, 9]] },
  // the salon and the poker room
  { id: 'tables', dress: 'dress', room: 'salon', stops: [['salon', 1.8, 0.1, Math.PI, 13], ['pit', 9.9, -5.0, Math.PI, 12], ['poker', -8.6, 1.4, E, 14]] },
  // the north wing
  { id: 'wing', dress: 'smart', room: 'parlour', stops: [['parlour', 0.3, -1.2, E, 12], ['cardroom', 0, 1.1, 0, 12], ['bingo', 1.6, 3.4, Math.PI, 15], ['cardroom', 1.5, -0.6, Math.PI, 8]] },
];

/** Everyone who's out, on this plan. A row that names a seat or a machine the building hasn't got is left out. */
export function guestSpots(plan: FloorPlan, points: LifePoints): GuestSpot[] {
  dealt = {};
  const out: GuestSpot[] = [];
  const seats = new Map(points.seats.map((s) => [s.id, s]));
  ROWS.forEach((row, n) => {
    const group = `g${n}`;
    const core = row.core ?? false;
    if ('plays' in row) {
      for (const [station, dress] of row.plays) {
        const s = plan.stations.find((p) => p.id === station);
        const look = someone(dress);
        if (s) out.push({ id: `${group}.${station}`, room: s.room, group: station, doing: 'play', look, at: { station }, core });
      }
    } else if ('seats' in row) {
      for (const [id, dress, drink] of row.seats) {
        const seat = seats.get(id);
        const look = someone(dress);
        if (seat) out.push({ id: `${group}.${id}`, room: seat.room, group, doing: row.doing ?? 'rest', look, at: { seat }, ...(drink ? { drink } : {}), core });
      }
    } else {
      const room = plan.rooms.find((r) => r.id === row.room);
      if (!room) return;
      const mx = row.stands.reduce((t, s) => t + s[0], 0) / row.stands.length;
      const mz = row.stands.reduce((t, s) => t + s[1], 0) / row.stands.length;
      row.stands.forEach(([x, z, yaw, dress, drink], i) => {
        out.push({
          id: `${group}.${i}`,
          room: row.room,
          group,
          doing: row.doing ?? 'rest',
          look: someone(dress),
          at: { x: room.cx + x, z: room.cz + z, yaw: yaw ?? Math.atan2(mx - x, mz - z) + (i % 2 ? 0.22 : -0.22) },
          ...(drink ? { drink } : {}),
          core,
        });
      });
    }
  });
  return out;
}

/**
 * Where the ones standing about stand, for the floor's paths (life/index.ts): the waiters, the
 * celebrities' crowd and the map's way go round them. All of them, whatever the quality: the paths
 * have to be the same on every device.
 */
export function guestPosts(plan: FloorPlan, points: LifePoints): { x: number; z: number }[] {
  return guestSpots(plan, points).flatMap((s) => ('x' in s.at ? [{ x: s.at.x, z: s.at.z }] : []));
}

/** The ones on their feet, going round. */
export function guestStrolls(plan: FloorPlan): Stroll[] {
  dealt = { skin: 3, 'face-m': 2, 'face-f': 1, size: 4, suit: 2, casual: 1, dress: 3, smart: 2 };
  return STROLLS.map((s) => ({
    id: s.id,
    look: someone(s.dress),
    core: s.core ?? false,
    stops: s.stops.map(([id, x, z, face, secs]) => {
      const r = plan.rooms.find((q) => q.id === id)!;
      return [r.cx + x, r.cz + z, face, secs] as const;
    }),
  }));
}
