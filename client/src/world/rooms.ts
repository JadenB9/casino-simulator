// The casino as data: its rooms, the doors between them, and what stands in each. Everything the
// floor builds is placed from here (layout.ts turns it into world space, checks it and fits the
// plants round it; room.ts, decor.ts and furniture.ts draw it). Adding a table, a machine, a sofa
// or a whole room is an edit to this file; README.md ("How to add a station / a room") walks
// through it, and client/test/world-layout.test.ts checks that nothing overlaps and everything can
// be walked to.
//
// Coordinates: metres, +x east, +z south (the entrance is on the south wall), y up. A room's
// bounds are the centre lines of its walls; everything inside a room is placed in room-local
// coordinates, measured from the middle of its bounds (world = local + centre). A yaw is
// Object3D.rotation.y: a station's players stand on its local +z side, so yaw 0 puts them south
// of it and PI north of it; a seat's yaw is the way its sitter faces.

import type { GameId } from '../../../shared/src/engine.ts';
import type { ItemKind } from '../../../shared/src/items.ts';
import type { DressingItem } from './dressing-spec.ts';

export type RoomId = 'lobby' | 'pit' | 'slots' | 'bar' | 'lounge' | 'poker' | 'salon' | 'online' | 'yard' | 'bank' | 'boutique' | 'parlour' | 'cardroom' | 'bingo';

export interface RoomStyle {
  /** Floor material (materials.ts) and the metres one texture repeat covers. */
  floor: string;
  floorUv: number;
  /** The wall above the wainscot, the wainscot (null: the wall runs to the floor), the chair rail and crown. */
  wall: string;
  wainscot: string | null;
  rail: string;
  /** Ceiling height and material; a tray is a raised middle washed by a hidden cove. */
  ceiling: number;
  ceilingMat: string;
  kind: 'panels' | 'tray' | 'coffer' | 'truss' | 'troffer';
  /** Recessed downlights on this pitch (0: none), and the cove's glow (lighting.ts GLOW), if any. */
  downlights: number;
  cove: 'warm' | 'cool' | 'neon' | 'amber' | null;
  /** The hemisphere light while you're in this room: its sky and ground colours and strength. */
  ambient: { sky: string; ground: string; k: number };
}

/** A station placed on its own. */
export interface StationItem {
  kind: 'station';
  id: string;
  game: GameId;
  variant?: string;
  x: number;
  z: number;
  yaw: number;
  /** High-limit tables open at a higher tier of limits by default. */
  tier?: 'high';
}

/**
 * Tables in a row, spaced by their real size (the table and the chairs round it) with `gap`
 * between neighbours, centred on (x, z), players on the side `yaw` faces.
 */
export interface RowItem {
  kind: 'row';
  x: number;
  z: number;
  yaw: number;
  gap: number;
  tier?: 'high';
  items: { id: string; game: GameId; variant?: string }[];
}

/**
 * Slot islands on a grid: `cols` x `rows` centres, one island per variant in the list (the floor's
 * own list when this is `'catalogue'`), machines back to back facing north and south.
 */
export interface IslandsItem {
  kind: 'islands';
  cols: number[];
  rows: number[];
}

/**
 * Online desks: islands of desks back to back (monitors meeting in the middle, chairs outside),
 * `per` desks a row. Each game gets two desks side by side.
 */
export interface DesksItem {
  kind: 'desks';
  islands: { x: number; z: number }[];
  per: number;
  pitch: number;
  games: GameId[];
}

/**
 * Machines back to back in islands (the pachinko parlour's): `per` machines a side along each
 * island's long axis (local x, turned by `yaw`), a thin spine between the two rows, players on the
 * outside. yaw 0 runs an island east-west, its machines facing north and south.
 */
export interface MachinesItem {
  kind: 'machines';
  game: GameId;
  islands: { x: number; z: number; yaw: number }[];
  per: number;
}

export type StationSpec = StationItem | RowItem | IslandsItem | DesksItem | MachinesItem;

/** Loose furniture: every one of them is also solid, and those with seats are in the life points. */
export type FurnitureKind =
  | 'sofa'
  | 'armchair'
  | 'tub'
  | 'bench'
  | 'banquette'
  | 'hightop'
  | 'coffee'
  | 'side'
  | 'case'
  | 'mannequin'
  | 'crate'
  | 'barrel'
  | 'pallets'
  | 'scrap'
  | 'workbench'
  | 'drum-fire'
  | 'plank-bench'
  | 'directory'
  | 'bulletin'
  | 'podium'
  | 'lamp'
  | 'palm'
  | 'vending'
  | 'cabinet'
  | 'concierge'
  | 'luggage-cart'
  | 'flower-table'
  | 'booth'
  | 'bookcase'
  | 'longcase'
  | 'pool'
  | 'slip-desk'
  | 'trophy-case'
  | 'prize-stand'
  | 'lucky-cat'
  | 'capsules'
  | 'stall'
  | 'tyres';

export interface FurnitureItem {
  kind: FurnitureKind;
  x: number;
  z: number;
  yaw: number;
  /** A mannequin's look: the shop items it wears, by kind (a ride it stands on); `item` is the piece the boutique opens at. */
  wears?: { body: 'm' | 'f'; outfit: string; item: string } & Partial<Record<ItemKind, string>>;
  /** A palm's height (fitted to the ceiling when left out). */
  size?: number;
}

/** A built-in fixture with its own builder in decor.ts. */
export type FixtureItem =
  /** The bar along a wall: counter, back bar, video poker set into the counter's north end. */
  | { kind: 'bar'; z0: number; z1: number; vp: number }
  /** The cashier's cage along the north wall with its teller windows (x of each). */
  | { kind: 'cage'; depth: number; windows: number[] }
  /** The boutique's counter (a rect) and the wall of shelves behind it. */
  | { kind: 'counter'; x0: number; x1: number; z0: number; z1: number }
  /** Two sofas facing each other across a coffee table, a floor lamp at each end. */
  | { kind: 'sofas'; x: number; z: number }
  /** A fireplace set into the east wall. */
  | { kind: 'fireplace'; z: number }
  /** The pit's podium in the middle of the staff area. */
  | { kind: 'pit-podium' }
  /** A big neon sign on a wall (room-local point on the wall face, facing into the room). */
  | { kind: 'neon'; text: string; color: string; x: number; y: number; z: number; ry: number; w: number; h: number; font?: 'Tilt Neon' | 'Limelight' | 'Cinzel' }
  /** The vault door in the bank's back wall. */
  | { kind: 'vault'; x: number }
  /** Lamps hanging low over each poker table. */
  | { kind: 'table-lamps' }
  /** Work lamps and a string of bulbs over the yard. */
  | { kind: 'festoon'; from: [number, number]; to: [number, number] }
  /** A prize counter (a rect of glass case) with the prize shelves on the wall behind it (side: which wall). */
  | { kind: 'prizes'; x0: number; x1: number; z0: number; z1: number }
  /** A snack bar's counter (a rect) along a wall, the cooler and menu behind it. */
  | { kind: 'snack'; x0: number; x1: number; z0: number; z1: number }
  /** Paper lanterns on a cord from one point to another, `n` of them, in a colour. */
  | { kind: 'lanterns'; from: [number, number]; to: [number, number]; n: number; color: string }
  /** A big red lantern low over each table in the room. */
  | { kind: 'table-lanterns' }
  /** A moon gate on a wall: a round opening in a carved frame, a painted landscape in it (room-local point on the wall face). */
  | { kind: 'moongate'; x: number; z: number; ry: number }
  /** Lattice screens on a wall face, each `w` wide (room-local middles on the face). */
  | { kind: 'lattice'; at: [number, number][]; ry: number; w: number }
  /** Bingo pattern boards on a wall: lit 5 x 5 grids of the patterns that pay (room-local middles on the face). */
  | { kind: 'patterns'; at: [number, number][]; ry: number }
  /** Stage drapes on a wall: velvet curtains either side of a stage `w` wide, a pelmet across (room-local middle on the face). */
  | { kind: 'drapes'; x: number; z: number; ry: number; w: number }
  /** A tiered fountain on the floor (room-local middle). */
  | { kind: 'fountain'; x: number; z: number }
  /** LED lines across the ceiling on a grid, `pitch` apart, in two colours (along x, along z). */
  | { kind: 'ledgrid'; pitch: number; colors: [string, string] }
  /** A video wall (room-local middle on the wall face, its height above the floor, facing into the room). */
  | { kind: 'screenwall'; x: number; y: number; z: number; ry: number; w: number; h: number }
  /** A four-sided screen hung from the ceiling (room-local middle), each face `w` by `h`. */
  | { kind: 'hungscreen'; x: number; y: number; z: number; w: number; h: number }
  /** Pictures, lamps, clocks and the rest of what dresses a room (dressing.ts). */
  | DressingItem;

/** A sign box hung from the ceiling: its text (or wayfinding segments), both faces. */
export interface HangItem {
  id: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  w: number;
  h: number;
  kind: 'lit' | 'neon' | 'way';
  text?: string;
  color?: string;
  front?: { text: string; arrow: 'left' | 'right' | 'up' | 'down'; before?: boolean }[];
  back?: { text: string; arrow: 'left' | 'right' | 'up' | 'down'; before?: boolean }[];
}

/** A spot on High, room-local: where it hangs and what it lights. */
export interface SpotItem {
  x: number;
  z: number;
  tx: number;
  tz: number;
  k: number;
  angle: number;
  /** The light's colour (default: the warm incandescent the other rooms share). */
  color?: string;
}

export interface RoomSpec {
  id: RoomId;
  /** What the map and the directory call it, and the words over its doors. */
  name: string;
  sign: string;
  /** What else is there, for the map and the directory (its games are listed from its stations). */
  about?: string;
  /** The centre lines of its walls. */
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  style: RoomStyle;
  stations: StationSpec[];
  furniture: FurnitureItem[];
  fixtures: FixtureItem[];
  hanging: HangItem[];
  spots: SpotItem[];
  /** Walkways kept clear (room-local): nothing standing on the floor may be put in them. */
  aisles: { x0: number; z0: number; x1: number; z1: number }[];
  /** Plants for the corners, where they fit (room-local points, pushed against the walls). */
  plants: [number, number][];
  /** Floor kept clear of everything the plan places, but not drawn as a runner (room-local). */
  keep?: { x0: number; z0: number; x1: number; z1: number }[];
  /** Places for statues on plinths (room-local x, z and the way each faces), best first. */
  statues?: [number, number, number][];
}

export type DoorKind = 'entrance' | 'grand' | 'portal' | 'arch' | 'shopfront' | 'industrial' | 'lacquer';

export interface DoorSpec {
  id: string;
  /** The rooms either side ('outside' for the street). */
  a: RoomId;
  b: RoomId | 'outside';
  /** Where along the shared wall its middle is (world x for a wall running east-west, world z otherwise). */
  at: number;
  width: number;
  height: number;
  kind: DoorKind;
}

// --- styles --------------------------------------------------------------------------------------

const WARM = { sky: '#ffd6a6', ground: '#3a1810', k: 1.35 };

const PIT: RoomStyle = { floor: 'carpet', floorUv: 3.2, wall: 'wall', wainscot: 'wainscot-dark', rail: 'brass', ceiling: 4.4, ceilingMat: 'ceiling', kind: 'coffer', downlights: 2.4, cove: 'warm', ambient: WARM };

export const ROOMS: RoomSpec[] = [
  // --- the lobby: the doors, marble, the directory, and the grand opening to the pit ---------------
  {
    id: 'lobby',
    name: 'Lobby',
    sign: 'LOBBY',
    about: 'The doors, the directory, the way to everything',
    x0: -7,
    z0: 3,
    x1: 7,
    z1: 15,
    style: { floor: 'marble-floor', floorUv: 2.4, wall: 'wall-lobby', wainscot: 'wainscot-ivory', rail: 'brass', ceiling: 5.0, ceilingMat: 'ceiling', kind: 'tray', downlights: 0, cove: 'warm', ambient: { sky: '#ffe2b8', ground: '#3a2016', k: 1.45 } },
    stations: [],
    furniture: [
      // the directory and the notice board (what's new, bulletin.ts) stand against the piers either
      // side of the way on to the pit, facing the doors: in view as you come in, and off the floor
      // people cross to the cashier and the boutique
      { kind: 'directory', x: -5.98, z: -5.5, yaw: 0 },
      { kind: 'bulletin', x: 5.98, z: -5.5, yaw: 0 },
      { kind: 'bench', x: -6.2, z: -3.3, yaw: Math.PI / 2 },
      { kind: 'bench', x: 6.2, z: -3.3, yaw: -Math.PI / 2 },
      // two palms flank the way on to the pit
      { kind: 'palm', x: -3.0, z: -3.6, yaw: 0 },
      { kind: 'palm', x: 3.0, z: -3.6, yaw: 0 },
      // 2.1: the flowers on the compass rose; the concierge by the way to the cashier, the keys on the
      // wall behind; a guest's luggage waiting by the wall across from it
      { kind: 'flower-table', x: 0, z: 0, yaw: 0 },
      { kind: 'concierge', x: -4.75, z: 3.7, yaw: Math.PI / 2 },
      { kind: 'luggage-cart', x: 6.3, z: 3.5, yaw: Math.PI / 2 },
    ],
    fixtures: [
      { kind: 'thing', thing: 'key-rack', x: -6.85, y: 1.3, z: 3.7, ry: Math.PI / 2, solid: [1.7, 0.18, 1.06] },
      // 2.2.1: round the elevator's doors, the floors it goes to (the games' posters hang in their own rooms)
      { kind: 'art', pic: 'floor-lanes', x: -3.3, z: 5.85, ry: Math.PI, y: 2.3, h: 1.65, lamp: true },
      { kind: 'art', pic: 'floor-pool', x: 3.3, z: 5.85, ry: Math.PI, y: 2.3, h: 1.65, lamp: true },
      { kind: 'art', pic: 'floor-golf', x: 5.0, z: 5.85, ry: Math.PI, y: 2.3, h: 1.65, lamp: true },
      { kind: 'art', pic: 'floor-karts', x: -5.0, z: 5.85, ry: Math.PI, y: 2.3, h: 1.65, lamp: true },
      { kind: 'sconces', at: [[-2.35, 5.85], [2.35, 5.85], [-4.15, 5.85], [4.15, 5.85], [-5.9, 5.85], [5.9, 5.85]], ry: Math.PI, y: 2.3 },
      { kind: 'mirror', x: -6.85, z: -3.3, ry: Math.PI / 2, y: 2.35, w: 1.1, h: 1.7 },
      { kind: 'sconces', at: [[-6.85, -4.35], [-6.85, -2.25]], ry: Math.PI / 2, y: 2.3 },
    ],
    hanging: [],
    spots: [],
    // the runner from the doors to the compass rose (the floor in front of the doors, where players
    // arrive, stays clear), and on from it to the pit
    aisles: [
      { x0: -2.2, z0: -5.85, x1: 2.2, z1: -1.7 },
      { x0: -2.2, z0: 1.7, x1: 2.2, z1: 5.85 },
    ],
    // where the lobby's statues stand (the shop's, fx6): each plinth with a clear walk round it,
    // clear of the doors' approaches, the directory, the palms and the lift bank; best first, each
    // facing the lobby's middle three metres toward the doors
    statues: [
      [3.4, -1.4, -0.85],
      [-3.4, -1.4, 0.85],
      [4.0, 3.6, -0.93],
    ],
    // (v6 city6: the south-east corner has its plant back, the freestanding lift bank gone)
    plants: [
      [-6.4, 5.4],
      [6.4, 5.4],
    ],
  },

  // --- the pit: table games in two rows round the staff area, under the coffered ceiling ------------
  {
    id: 'pit',
    name: 'The Pit',
    sign: 'TABLE GAMES',
    about: 'Table games under the chandeliers',
    x0: -13,
    z0: -19,
    x1: 13,
    z1: 3,
    style: PIT,
    stations: [
      {
        kind: 'row',
        x: 0,
        z: -6.6,
        yaw: Math.PI,
        gap: 1.5,
        // the dice games share the middle of the north row, the roulettes its ends
        items: [
          { id: 'rl-us', game: 'roulette', variant: 'american' },
          { id: 'cr-1', game: 'craps' },
          { id: 'sb-1', game: 'sicbo' },
          { id: 'rl-eu', game: 'roulette', variant: 'european' },
        ],
      },
      {
        kind: 'row',
        x: 0,
        z: -2.55,
        yaw: 0,
        gap: 1.1,
        // Casino War mid-row, facing the lobby
        items: [
          { id: 'bj-1', game: 'blackjack' },
          { id: 'bc-1', game: 'baccarat' },
          { id: 'wr-1', game: 'war' },
          { id: 'tc-1', game: 'threecard' },
          { id: 'bj-2', game: 'blackjack' },
        ],
      },
      // the Big Six stands about 3 m tall against the west wall, facing the main aisle
      { kind: 'station', id: 'b6-1', game: 'bigsix', x: -11.55, z: 6.2, yaw: Math.PI / 2 },
    ],
    // the round banquette under its palm west of the main aisle, the fountain in the open floor east
    // of it, between the cross aisle and the lobby's wall, two metres and more clear all round, and
    // past it the car on show
    furniture: [{ kind: 'banquette', x: -6.3, z: 7.3, yaw: 0 }],
    fixtures: [
      { kind: 'pit-podium' },
      { kind: 'fountain', x: 4.75, z: 7.0 },
      // the car on show by the bar's arch (its name on the sign over it is the Garage's own)
      { kind: 'showcar', x: 11.4, z: 7.1, ry: 0, car: 'ombra-oro' },
      { kind: 'art', pic: 'roulette', x: -3.9, z: -10.85, ry: 0, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'baccarat', x: -7.6, z: -10.85, ry: 0, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'craps', x: 3.9, z: -10.85, ry: 0, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'blackjack', x: 7.6, z: -10.85, ry: 0, y: 2.05, h: 1.5, lamp: true },
      { kind: 'sconces', at: [[-2.35, -10.85], [-5.75, -10.85], [-9.4, -10.85], [2.35, -10.85], [5.75, -10.85], [9.4, -10.85]], ry: 0 },
      { kind: 'art', pic: 'slots', x: -12.85, z: -3.2, ry: Math.PI / 2, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'bigsix', x: -12.85, z: -7.6, ry: Math.PI / 2, y: 2.05, h: 1.5, lamp: true },
      { kind: 'sconces', at: [[-12.85, -1.5], [-12.85, -5.4], [-12.85, -9.7]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'piano', x: 12.85, z: -3.2, ry: -Math.PI / 2, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'holdem', x: 12.85, z: -7.6, ry: -Math.PI / 2, y: 2.05, h: 1.5, lamp: true },
      { kind: 'sconces', at: [[12.85, -1.5], [12.85, -5.4], [12.85, -9.7]], ry: -Math.PI / 2 },
      { kind: 'art', pic: 'pachinko', x: -7.0, z: 10.85, ry: Math.PI, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'bingo', x: -9.9, z: 10.85, ry: Math.PI, y: 2.05, h: 1.5, lamp: true },
      { kind: 'art', pic: 'riviera', x: 7.0, z: 10.85, ry: Math.PI, y: 2.05, h: 1.5, lamp: true },
      { kind: 'sconces', at: [[-5.5, 10.85], [-8.45, 10.85], [-11.4, 10.85], [5.5, 10.85], [8.45, 10.85]], ry: Math.PI },
    ],
    hanging: [
      { id: 'table-games', x: 0, y: 3.5, z: -0.15, ry: 0, w: 4.6, h: 0.6, kind: 'lit', text: 'TABLE GAMES', color: '#ffe0a0' },
      // over the north aisle, either side of the salon's door (clear of the signs over the doors):
      // the north wing's rooms lie one room beyond the doors along it
      {
        id: 'north-wing-w',
        x: -6.3,
        y: 3.1,
        z: -9.3,
        ry: 0,
        w: 4.2,
        h: 0.4,
        kind: 'way',
        front: [
          { text: 'PACHINKO', arrow: 'left', before: true },
          { text: 'JADE ROOM', arrow: 'right' },
        ],
        back: [{ text: 'LOBBY', arrow: 'up' }],
      },
      {
        id: 'north-wing-e',
        x: 6.3,
        y: 3.1,
        z: -9.3,
        ry: 0,
        w: 4.2,
        h: 0.4,
        kind: 'way',
        front: [
          { text: 'JADE ROOM', arrow: 'left', before: true },
          { text: 'BINGO', arrow: 'right' },
        ],
        back: [{ text: 'LOBBY', arrow: 'up' }],
      },
    ],
    spots: [],
    aisles: [
      // the cross aisle between the side arches, and the main aisle from the lobby
      { x0: -12.85, z0: 0.1, x1: 12.85, z1: 2.8 },
      { x0: -2.1, z0: 2.8, x1: 2.1, z1: 10.85 },
      // the north aisle behind the north row's players, to the salon, poker room and lounge doors
      { x0: -12.85, z0: -10.85, x1: 12.85, z1: -9.9 },
    ],
    plants: [
      [-12.3, 10.3],
    ],
  },

  // --- the slots hall: twelve islands, two for each machine, round a main aisle ------------------------
  {
    id: 'slots',
    name: 'Slots Hall',
    sign: 'SLOTS',
    about: 'Twelve islands of machines',
    x0: -31,
    z0: -19,
    x1: -13,
    z1: 3,
    style: { floor: 'carpet-slots', floorUv: 3.2, wall: 'wall-slots', wainscot: 'wainscot-plum', rail: 'brass', ceiling: 3.4, ceilingMat: 'ceiling', kind: 'panels', downlights: 2.4, cove: 'neon', ambient: { sky: '#ffd0b4', ground: '#2a1024', k: 1.3 } },
    stations: [{ kind: 'islands', cols: [-6.1, -2.3, 1.5, 5.3], rows: [-7.3, -2.1, 5.6] }],
    furniture: [],
    fixtures: [
      { kind: 'art', pic: 'lucky', x: -8.85, z: -7.3, ry: Math.PI / 2, y: 2.05, h: 0.8, frame: 'black' },
      { kind: 'art', pic: 'slots', x: -8.85, z: -2.1, ry: Math.PI / 2, y: 2.0, h: 1.3, lamp: true },
      { kind: 'art', pic: 'lucky', x: -8.85, z: 5.6, ry: Math.PI / 2, y: 2.05, h: 0.8, frame: 'black' },
      { kind: 'art', pic: 'slots', x: -4.6, z: -10.85, ry: 0, y: 2.0, h: 1.3, lamp: true },
      { kind: 'art', pic: 'lucky', x: 4.6, z: -10.85, ry: 0, y: 2.05, h: 0.8, frame: 'black' },
      { kind: 'art', pic: 'lucky', x: -5.2, z: 10.85, ry: Math.PI, y: 2.05, h: 0.8, frame: 'black' },
      { kind: 'art', pic: 'bigsix', x: 5.2, z: 10.85, ry: Math.PI, y: 2.0, h: 1.3, lamp: true },
      { kind: 'sconces', at: [[-8.85, -4.7], [-8.85, 1.6], [-8.85, 8.6]], ry: Math.PI / 2 },
    ],
    hanging: [],
    spots: [],
    aisles: [
      // the main aisle from the pit's arch, and the lane between the door to the online lounge and the yard's
      { x0: -8.85, z0: 0.05, x1: 8.85, z1: 3.5 },
      { x0: -1.0, z0: -10.85, x1: 0.2, z1: 10.85 },
    ],
    plants: [
      [-8.4, -10.4],
      [8.4, -10.4],
      [-8.4, 10.4],
      [8.4, 10.4],
    ],
  },

  // --- the bar: the counter along the east wall with video poker in it, high-tops across the room ------
  {
    id: 'bar',
    name: 'Bar',
    sign: 'BAR & LOUNGE',
    about: 'Cocktails, food and high-tops; video poker at the counter',
    x0: 13,
    z0: -19,
    x1: 31,
    z1: 3,
    style: { floor: 'floor-wood', floorUv: 2.2, wall: 'wall-bar', wainscot: 'wainscot-dark', rail: 'brass', ceiling: 3.8, ceilingMat: 'ceiling', kind: 'panels', downlights: 2.6, cove: 'amber', ambient: { sky: '#ffcf9a', ground: '#2c140c', k: 1.3 } },
    stations: [],
    furniture: [
      { kind: 'hightop', x: -5.6, z: -7.6, yaw: 0 },
      { kind: 'hightop', x: -2.0, z: -7.6, yaw: 0.5 },
      { kind: 'hightop', x: -5.6, z: -3.5, yaw: 0.3 },
      { kind: 'hightop', x: -2.0, z: -3.5, yaw: 0.9 },
      { kind: 'hightop', x: -2.2, z: 6.0, yaw: 0.1 },
      { kind: 'hightop', x: -5.8, z: 5.0, yaw: 0.6 },
      // 2.1: booths along the west wall, each with its lamp and its picture
      { kind: 'booth', x: -8.13, z: -8.55, yaw: Math.PI / 2 },
      { kind: 'booth', x: -8.13, z: -6.55, yaw: Math.PI / 2 },
      { kind: 'booth', x: -8.13, z: -4.55, yaw: Math.PI / 2 },
      { kind: 'booth', x: -8.13, z: -2.55, yaw: Math.PI / 2 },
    ],
    fixtures: [
      { kind: 'bar', z0: -9.4, z1: 7.4, vp: 4 },
      // the stage in the south-west corner, curtains behind it: a pianist plays there in the evening
      { kind: 'stage', x: -6.3, z: 8.92, w: 4.9, d: 3.1 },
      { kind: 'drapes', x: -6.35, z: 10.85, ry: Math.PI, w: 0.6 },
      { kind: 'art', pic: 'martini', x: -8.85, z: -8.55, ry: Math.PI / 2, y: 2.1, h: 1.15, lamp: true },
      { kind: 'art', pic: 'jazz', x: -8.85, z: -6.55, ry: Math.PI / 2, y: 2.1, h: 1.15, lamp: true },
      { kind: 'art', pic: 'whiskey', x: -8.85, z: -4.55, ry: Math.PI / 2, y: 2.1, h: 1.15, lamp: true },
      { kind: 'art', pic: 'champagne', x: -8.85, z: -2.55, ry: Math.PI / 2, y: 2.1, h: 1.15, lamp: true },
      { kind: 'sconces', at: [[-8.85, -7.55], [-8.85, -5.55], [-8.85, -3.55]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'riviera', x: -5.2, z: -10.85, ry: 0, y: 2.05, h: 1.4, lamp: true },
      { kind: 'art', pic: 'cocktails', x: -2.7, z: -10.85, ry: 0, y: 2.1, h: 0.9, frame: 'black', lamp: true },
      { kind: 'sconces', at: [[-6.5, -10.85], [-3.9, -10.85], [-1.35, -10.85], [2.4, -10.85]], ry: 0 },
      { kind: 'sconces', at: [[-8.85, 4.6], [-8.85, 6.6]], ry: Math.PI / 2 },
    ],
    hanging: [],
    spots: [],
    aisles: [
      // from the pit's arch to the counter, on to the lounge, and from the poker room's door
      { x0: -8.85, z0: -0.4, x1: 4.2, z1: 3.4 },
      { x0: -0.5, z0: 3.4, x1: 3.8, z1: 10.85 },
      { x0: -0.7, z0: -10.85, x1: 1.7, z1: -8.8 },
    ],
    plants: [
      [-8.4, -10.4],
      [7.9, 10.4],
    ],
  },

  // --- the lounge: sofas round coffee tables, armchairs by the fire ----------------------------------
  {
    id: 'lounge',
    name: 'Lounge',
    sign: 'LOUNGE',
    about: 'Sofas and armchairs by the fire',
    x0: 17,
    z0: 3,
    x1: 31,
    z1: 15,
    style: { floor: 'carpet-lounge', floorUv: 2.8, wall: 'wall-library', wainscot: 'wainscot-dark', rail: 'brass', ceiling: 3.4, ceilingMat: 'ceiling', kind: 'tray', downlights: 0, cove: 'amber', ambient: { sky: '#ffc890', ground: '#2a120a', k: 1.25 } },
    stations: [],
    furniture: [
      { kind: 'armchair', x: -6.0, z: -0.6, yaw: Math.PI / 2 },
      { kind: 'armchair', x: 4.2, z: -2.8, yaw: Math.PI / 2 },
      { kind: 'armchair', x: 4.2, z: -0.4, yaw: Math.PI / 2 },
      { kind: 'side', x: 4.3, z: -1.6, yaw: 0 },
      { kind: 'armchair', x: -1.2, z: 4.9, yaw: Math.PI },
      { kind: 'armchair', x: 0.6, z: 4.9, yaw: Math.PI },
      { kind: 'side', x: -0.3, z: 5.1, yaw: 0 },
      // 2.1: books either side of the fire, a clock that tells the time, the pool table
      { kind: 'bookcase', x: 6.575, z: -3.95, yaw: -Math.PI / 2 },
      { kind: 'bookcase', x: 6.575, z: 0.75, yaw: -Math.PI / 2 },
      { kind: 'longcase', x: -4.4, z: -5.6, yaw: 0 },
      { kind: 'pool', x: -4.3, z: 3.35, yaw: 0 },
    ],
    fixtures: [
      { kind: 'sofas', x: -3.3, z: -0.6 },
      { kind: 'sofas', x: 3.0, z: 2.6 },
      { kind: 'fireplace', z: -1.6 },
      { kind: 'art', pic: 'desert', x: 6.51, z: -1.6, ry: -Math.PI / 2, y: 2.14, h: 0.96, frame: 'gilt', lamp: true },
      { kind: 'thing', thing: 'mantel-clock', x: 6.36, y: 1.38, z: -1.6, ry: -Math.PI / 2 },
      { kind: 'thing', thing: 'bust', x: 6.34, y: 1.38, z: -2.45, ry: -Math.PI / 2 },
      { kind: 'thing', thing: 'bouquet', x: 6.34, y: 1.38, z: -0.75, ry: 0 },
      { kind: 'thing', thing: 'cue-rack', x: -4.3, y: 0.2, z: 5.85, ry: Math.PI, solid: [0.76, 0.1, 1.8] },
      { kind: 'billiard-lamp', x: -4.3, z: 3.35, ry: 0 },
      { kind: 'art', pic: 'hills', x: -6.85, z: -0.6, ry: Math.PI / 2, y: 2.05, h: 1.05, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[-6.85, -2.1], [-6.85, 0.9]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'palm', x: -6.85, z: 3.35, ry: Math.PI / 2, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
      { kind: 'art', pic: 'fern', x: 4.4, z: -5.85, ry: 0, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[3.3, -5.85], [5.5, -5.85], [-5.6, -5.85], [-3.2, -5.85]], ry: 0 },
      { kind: 'art', pic: 'riviera', x: 2.2, z: 5.85, ry: Math.PI, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
      { kind: 'art', pic: 'jazz', x: 4.0, z: 5.85, ry: Math.PI, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[-2.9, 5.85], [-0.3, 5.85], [3.1, 5.85], [5.0, 5.85]], ry: Math.PI },
    ],
    hanging: [],
    spots: [],
    aisles: [{ x0: -2.2, z0: -5.85, x1: 2.2, z1: -4.8 }],
    plants: [
      [-6.4, 5.4],
      [6.4, 5.4],
      [6.4, -5.4],
    ],
  },

  // --- the poker room: four Hold'em tables, lamps low over each -------------------------------------
  {
    id: 'poker',
    name: 'Poker Room',
    sign: 'POKER ROOM',
    about: "Four Hold'em tables",
    x0: 9,
    z0: -31,
    x1: 31,
    z1: -19,
    style: { floor: 'carpet-poker', floorUv: 2.4, wall: 'wall-navy', wainscot: 'wainscot-navy', rail: 'brass', ceiling: 3.6, ceilingMat: 'ceiling', kind: 'tray', downlights: 2.8, cove: 'warm', ambient: { sky: '#ffd8b0', ground: '#101830', k: 1.2 } },
    stations: [
      { kind: 'station', id: 'he-1', game: 'holdem', x: -5.2, z: -2.4, yaw: 0 },
      { kind: 'station', id: 'he-2', game: 'holdem', x: 5.2, z: -2.4, yaw: 0 },
      { kind: 'station', id: 'he-3', game: 'holdem', x: -5.2, z: 2.3, yaw: 0 },
      { kind: 'station', id: 'he-4', game: 'holdem', x: 5.2, z: 2.3, yaw: 0 },
    ],
    furniture: [
      { kind: 'podium', x: -10.3, z: 0.1, yaw: Math.PI / 2 },
      { kind: 'armchair', x: 10.0, z: -1.1, yaw: -Math.PI / 2 },
      { kind: 'armchair', x: 10.0, z: 1.1, yaw: -Math.PI / 2 },
      { kind: 'side', x: 10.1, z: 0, yaw: 0 },
      // 2.1: the cups won here, in their case
      { kind: 'trophy-case', x: -4.6, z: 5.48, yaw: Math.PI },
    ],
    fixtures: [
      { kind: 'table-lamps' },
      // the cup on its plinth between the tables; what beats what, big enough to read from a seat
      { kind: 'cup', x: 0, z: 0 },
      { kind: 'art', pic: 'hands', x: -10.85, z: 0.1, ry: Math.PI / 2, y: 2.1, h: 1.5, lamp: true },
      { kind: 'sconces', at: [[-10.85, -1.5], [-10.85, 1.7]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'royal', x: -5.2, z: -5.85, ry: 0, y: 2.1, h: 0.92, frame: 'walnut', lamp: true },
      { kind: 'art', pic: 'holdem', x: 5.2, z: -5.85, ry: 0, y: 2.05, h: 1.35, lamp: true },
      { kind: 'sconces', at: [[-7.2, -5.85], [-3.2, -5.85], [-1.9, -5.85], [1.9, -5.85], [3.6, -5.85], [6.8, -5.85]], ry: 0 },
      { kind: 'art', pic: 'forms', x: 10.85, z: 0, ry: -Math.PI / 2, y: 2.05, h: 1.1, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[10.85, -1.6], [10.85, 1.6]], ry: -Math.PI / 2 },
      { kind: 'art', pic: 'royal', x: 6.6, z: 5.85, ry: Math.PI, y: 2.1, h: 0.92, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[-6.3, 5.85], [-2.9, 5.85], [4.6, 5.85], [8.6, 5.85]], ry: Math.PI },
    ],
    hanging: [],
    spots: [{ x: 0, z: 0, tx: 0, tz: 0, k: 31, angle: 1.05 }],
    aisles: [],
    plants: [
      [-10.4, -5.4],
      [10.4, -5.4],
    ],
  },

  // --- the high limit salon: three premium tables, plush chairs, chandeliers ------------------------
  {
    id: 'salon',
    name: 'High Limit Salon',
    sign: 'HIGH LIMIT SALON',
    about: 'Premium tables at high limits',
    x0: -9,
    z0: -31,
    x1: 9,
    z1: -19,
    style: { floor: 'carpet-salon', floorUv: 2.6, wall: 'wall-salon', wainscot: 'wainscot-green', rail: 'brass', ceiling: 4.2, ceilingMat: 'ceiling', kind: 'tray', downlights: 0, cove: 'warm', ambient: { sky: '#ffe2b8', ground: '#0e1c12', k: 1.3 } },
    stations: [
      {
        kind: 'row',
        x: 0,
        z: -2.3,
        yaw: 0,
        gap: 2.0,
        tier: 'high',
        items: [
          { id: 'vip-bj-1', game: 'blackjack' },
          { id: 'vip-bc-1', game: 'baccarat' },
          { id: 'vip-rl-1', game: 'roulette', variant: 'european' },
        ],
      },
      // v7.4: nosebleed Hold'em where the west chairs were, $25K/$50K blinds by default (a $1M to
      // $12.5M buy-in; $100K/$200K takes $50M)
      { kind: 'station', id: 'vip-pk-1', game: 'holdem', x: -5.0, z: 3.3, yaw: 0, tier: 'high' },
    ],
    furniture: [
      { kind: 'tub', x: 7.8, z: 3.5, yaw: -Math.PI / 2 },
      { kind: 'tub', x: 6.4, z: 4.9, yaw: Math.PI },
      { kind: 'side', x: 7.7, z: 4.8, yaw: 0 },
    ],
    fixtures: [
      { kind: 'neon', text: 'HIGH LIMIT', color: '#ffb52e', x: 0, y: 2.75, z: -5.85, ry: 0, w: 4, h: 0.62, font: 'Tilt Neon' },
      { kind: 'mirror', x: -8.85, z: -1.6, ry: Math.PI / 2, y: 2.1, w: 1.0, h: 1.5 },
      { kind: 'art', pic: 'forms', x: -8.85, z: 3.0, ry: Math.PI / 2, y: 2.1, h: 1.15, frame: 'gilt', lamp: true },
      { kind: 'sconces', at: [[-8.85, -2.7], [-8.85, -0.5], [-8.85, 1.5], [-8.85, 4.5]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'riviera', x: -5.4, z: -5.85, ry: 0, y: 2.1, h: 1.4, frame: 'gilt', lamp: true },
      { kind: 'art', pic: 'palm', x: 4.4, z: -5.85, ry: 0, y: 2.1, h: 1.4, frame: 'gilt', lamp: true },
      { kind: 'sconces', at: [[-6.7, -5.85], [-4.1, -5.85], [3.2, -5.85], [5.5, -5.85]], ry: 0 },
      { kind: 'art', pic: 'hills', x: 8.85, z: 1.2, ry: -Math.PI / 2, y: 2.1, h: 1.15, frame: 'gilt', lamp: true },
      { kind: 'sconces', at: [[8.85, -0.3], [8.85, 2.7]], ry: -Math.PI / 2 },
      { kind: 'mirror', x: 5.0, z: 5.85, ry: Math.PI, y: 2.1, w: 1.0, h: 1.5 },
      { kind: 'sconces', at: [[3.9, 5.85], [6.1, 5.85], [-3.2, 5.85], [-6.8, 5.85]], ry: Math.PI },
      { kind: 'art', pic: 'fern', x: -5.0, z: 5.85, ry: Math.PI, y: 2.1, h: 1.4, frame: 'gilt', lamp: true },
    ],
    hanging: [],
    spots: [{ x: 0, z: -1.0, tx: 0, tz: -1.5, k: 28, angle: 1.1 }],
    aisles: [{ x0: -1.9, z0: 3.4, x1: 1.9, z1: 5.85 }],
    plants: [[-8.4, -5.4]],
  },

  // --- the online lounge: thirty-two desks, two for each House Original ---------------------------
  {
    id: 'online',
    name: 'Online Lounge',
    sign: 'ONLINE LOUNGE',
    about: 'Sixteen House Originals on thirty-two computers',
    x0: -31,
    z0: -31,
    x1: -9,
    z1: -19,
    // A gaming cafe: the neon and the screens set the mood, but the floor between the desks and
    // the walls must still read (a cool fill, lifted off black, and a cool spot over each island).
    style: { floor: 'carpet-online', floorUv: 2.0, wall: 'wall-dark', wainscot: null, rail: 'chrome', ceiling: 3.2, ceilingMat: 'ceiling-dark', kind: 'panels', downlights: 0, cove: 'cool', ambient: { sky: '#b8c2ff', ground: '#2e2250', k: 1.6 } },
    stations: [
      {
        kind: 'desks',
        // 2.0: four islands round an open middle, each of one sort of game: the ones people come
        // for by the pit's door, the ones you climb behind them, the quick ones by the slots, and
        // the ones with something to look at beyond
        islands: [
          { x: 5.7, z: 2.75 },
          { x: 5.7, z: -2.75 },
          { x: -5.7, z: 2.75 },
          { x: -5.7, z: -2.75 },
        ],
        per: 4,
        pitch: 1.3,
        games: ['plinko', 'crossing', 'crash', 'mines', 'pump', 'hilo', 'tower', 'coinflip', 'dice', 'keno', 'limbo', 'wheel', 'snakes', 'cases', 'rps', 'diamonds'],
      },
    ],
    furniture: [
      // against the ends of the islands, looking at the screens
      { kind: 'sofa', x: 2.6, z: -2.75, yaw: -Math.PI / 2 },
      { kind: 'sofa', x: 2.6, z: 2.75, yaw: -Math.PI / 2 },
      { kind: 'sofa', x: -2.6, z: -2.75, yaw: Math.PI / 2 },
      { kind: 'vending', x: 10.3, z: -1.1, yaw: -Math.PI / 2 },
      { kind: 'vending', x: 10.3, z: 0, yaw: -Math.PI / 2 },
    ],
    // the video wall down the west side, the room's name in neon over it, and the screen hung over
    // the middle (the north wall has the parlour's door)
    fixtures: [
      { kind: 'neon', text: 'HOUSE ORIGINALS', color: '#1fe07e', x: -10.85, y: 2.68, z: 0, ry: Math.PI / 2, w: 5.4, h: 0.5, font: 'Tilt Neon' },
      { kind: 'screenwall', x: -10.9, y: 1.52, z: 0, ry: Math.PI / 2, w: 7.6, h: 1.62 },
      { kind: 'hungscreen', x: 0, y: 2.72, z: 0, w: 2.2, h: 0.65 },
    ],
    hanging: [],
    spots: [
      { x: -5.7, z: 0, tx: -5.7, tz: 0, k: 26, angle: 1.15, color: '#cfdcff' },
      { x: 5.7, z: 0, tx: 5.7, tz: 0, k: 26, angle: 1.15, color: '#cfdcff' },
    ],
    aisles: [],
    plants: [
      [-10.4, 5.4],
      [10.4, -5.4],
    ],
  },

  // --- the Tin Yard: the Yard Wheel in a yard of scrap and timber ---------------------------------
  {
    id: 'yard',
    name: 'Tin Yard',
    sign: 'TIN YARD',
    about: 'The Yard Wheel, among tin and timber',
    x0: -31,
    z0: 3,
    x1: -17,
    z1: 15,
    style: { floor: 'concrete', floorUv: 3.0, wall: 'corrugated', wainscot: null, rail: 'steel', ceiling: 5.0, ceilingMat: 'ceiling-dark', kind: 'truss', downlights: 0, cove: null, ambient: { sky: '#ffbe84', ground: '#1c120c', k: 1.15 } },
    stations: [{ kind: 'station', id: 'bw-1', game: 'banditwheel', x: 0.6, z: 3.85, yaw: Math.PI }],
    furniture: [
      { kind: 'pallets', x: -6.0, z: 2.6, yaw: 0.1 },
      { kind: 'barrel', x: -6.2, z: 4.9, yaw: 0 },
      { kind: 'barrel', x: -5.5, z: 5.2, yaw: 1 },
      { kind: 'drum-fire', x: -5.4, z: -2.2, yaw: 0 },
      { kind: 'crate', x: -4.5, z: -3.6, yaw: 0.3 },
      { kind: 'crate', x: -3.4, z: -2.2, yaw: -0.4 },
      { kind: 'workbench', x: -6.1, z: -0.2, yaw: Math.PI / 2 },
      { kind: 'scrap', x: 5.4, z: -4.5, yaw: 0.4 },
      { kind: 'plank-bench', x: 6.2, z: -1.4, yaw: -Math.PI / 2 },
      { kind: 'crate', x: 5.9, z: 1.7, yaw: 0.2 },
      { kind: 'barrel', x: 6.1, z: 5.2, yaw: 0 },
      // 2.1: a stall under a striped sheet, old tyres, a crate or two more to sit on by the wheel
      { kind: 'stall', x: -2.6, z: -5.15, yaw: 0 },
      { kind: 'tyres', x: 4.6, z: 5.2, yaw: 0.2 },
      { kind: 'crate', x: -4.4, z: 4.0, yaw: -0.25 },
      { kind: 'crate', x: 5.2, z: 2.9, yaw: 0.7 },
      // out in the middle, barrels to stand a drink on
      { kind: 'barrel', x: 3.2, z: -1.0, yaw: 0.4 },
      { kind: 'barrel', x: -1.7, z: 0.9, yaw: 2.1 },
    ],
    fixtures: [
      { kind: 'festoon', from: [-6.4, -4.4], to: [6.4, 1.6] },
      // a second string the other way, so the light's in the middle of the yard too
      { kind: 'festoon', from: [-6.4, 3.4], to: [6.4, -4.8] },
      { kind: 'art', pic: 'tin-wheel', x: 6.85, z: -1.4, ry: -Math.PI / 2, y: 2.3, h: 0.9, frame: 'tin' },
      { kind: 'art', pic: 'tin-scrap', x: -6.85, z: -0.2, ry: Math.PI / 2, y: 2.35, h: 0.75, frame: 'tin' },
      { kind: 'art', pic: 'chalk', x: -5.2, z: -5.85, ry: 0, y: 1.75, h: 0.72, frame: 'walnut' },
    ],
    hanging: [],
    spots: [],
    aisles: [],
    plants: [],
  },

  // --- the cashier and the bank: the cage along the north wall, three teller windows ------------------
  {
    id: 'bank',
    name: 'Cashier & Bank',
    sign: 'CASHIER',
    about: 'Three teller windows: your balance and loans',
    x0: -17,
    z0: 3,
    x1: -7,
    z1: 15,
    style: { floor: 'marble-floor', floorUv: 2.4, wall: 'wall-bank', wainscot: 'wainscot-dark', rail: 'brass', ceiling: 3.4, ceilingMat: 'ceiling', kind: 'panels', downlights: 2.2, cove: null, ambient: { sky: '#ffe0b4', ground: '#34180e', k: 1.4 } },
    stations: [],
    furniture: [
      { kind: 'bench', x: -2.3, z: 5.35, yaw: Math.PI },
      { kind: 'bench', x: 2.3, z: 5.35, yaw: Math.PI },
      // 2.1: somewhere to fill in a slip
      { kind: 'slip-desk', x: -1.5, z: 1.5, yaw: 0 },
    ],
    fixtures: [
      { kind: 'cage', depth: 2.4, windows: [-2.6, 0, 2.6] },
      { kind: 'vault', x: 0 },
      // 2.1: the time in four cities, on the band over the windows
      { kind: 'clock', x: -3.65, z: -3.67, ry: 0, y: 3.09, r: 0.19, zone: 'America/Los_Angeles', name: 'Las Vegas' },
      { kind: 'clock', x: -2.4, z: -3.67, ry: 0, y: 3.09, r: 0.19, zone: 'America/New_York', name: 'New York' },
      { kind: 'clock', x: 2.4, z: -3.67, ry: 0, y: 3.09, r: 0.19, zone: 'Europe/London', name: 'London' },
      { kind: 'clock', x: 3.65, z: -3.67, ry: 0, y: 3.09, r: 0.19, zone: 'Asia/Tokyo', name: 'Tokyo' },
      { kind: 'art', pic: 'hills', x: -4.85, z: 1.0, ry: Math.PI / 2, y: 2.0, h: 1.05, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[-4.85, -0.6], [-4.85, 2.6]], ry: Math.PI / 2 },
      { kind: 'art', pic: 'riviera', x: -2.3, z: 5.85, ry: Math.PI, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
      { kind: 'art', pic: 'desert', x: 2.3, z: 5.85, ry: Math.PI, y: 2.0, h: 0.95, frame: 'walnut', lamp: true },
      { kind: 'sconces', at: [[-3.6, 5.85], [-1.0, 5.85], [1.0, 5.85], [3.6, 5.85]], ry: Math.PI },
      { kind: 'art', pic: 'fern', x: 4.85, z: 3.7, ry: -Math.PI / 2, y: 2.0, h: 1.2, frame: 'walnut', lamp: true },
    ],
    hanging: [],
    spots: [],
    aisles: [],
    plants: [
      [-4.4, 5.4],
      [4.4, 5.4],
    ],
  },

  // --- the boutique: a storefront on the lobby, cases, mannequins, the counter ------------------------
  {
    id: 'boutique',
    name: 'Boutique',
    sign: 'THE BOUTIQUE',
    about: 'Chains, grills, watches and clothes',
    x0: 7,
    z0: 3,
    x1: 17,
    z1: 15,
    style: { floor: 'marble-light', floorUv: 2.0, wall: 'wall-cream', wainscot: null, rail: 'brass', ceiling: 3.6, ceilingMat: 'ceiling-light', kind: 'tray', downlights: 1.8, cove: 'warm', ambient: { sky: '#fff0dc', ground: '#4a3426', k: 1.7 } },
    stations: [],
    furniture: [
      { kind: 'mannequin', x: -3.8, z: -3.1, yaw: -Math.PI / 2, wears: { body: 'm', outfit: 'suit', clothes: 'white-tuxedo', chain: 'cuban-link', grill: 'full-gold', item: 'white-tuxedo' } },
      { kind: 'mannequin', x: -3.8, z: 4.1, yaw: -Math.PI / 2, wears: { body: 'f', outfit: 'smart', clothes: 'leather-jacket', chain: 'tennis-chain', shades: 'round-shades', hat: 'cowboy-hat', item: 'leather-jacket' } },
      { kind: 'mannequin', x: 0.9, z: -5.05, yaw: 0, wears: { body: 'm', outfit: 'suit', chain: 'dice-pendant', grill: 'diamond-set', watch: 'iced-watch', shades: 'gold-aviators', item: 'dice-pendant' } },
      { kind: 'mannequin', x: 0.9, z: 5.05, yaw: Math.PI, wears: { body: 'm', outfit: 'suit', clothes: 'sequin-suit', chain: 'tennis-chain', watch: 'rose-watch', hat: 'top-hat', item: 'sequin-suit' } },
      // in the corner by the counter, on a hoverboard, facing along the east wall
      { kind: 'mannequin', x: 3.7, z: -4.7, yaw: 0, wears: { body: 'm', outfit: 'suit', ride: 'hoverboard', shades: 'diamond-shades', hat: 'gold-crown', item: 'hoverboard' } },
      { kind: 'case', x: -0.9, z: -2.4, yaw: 0 },
      { kind: 'case', x: -0.9, z: 3.4, yaw: 0 },
      { kind: 'armchair', x: -2.4, z: 5.0, yaw: Math.PI },
    ],
    fixtures: [
      { kind: 'counter', x0: 2.55, x1: 3.25, z0: -2.0, z1: 3.0 },
      { kind: 'art', pic: 'watch', x: -1.2, z: -5.85, ry: 0, y: 1.95, h: 1.5, lamp: true },
      { kind: 'art', pic: 'diamond', x: -2.6, z: -5.85, ry: 0, y: 1.95, h: 1.5, lamp: true },
      { kind: 'mirror', x: -0.7, z: 5.85, ry: Math.PI, y: 1.4, w: 0.9, h: 2.1 },
      { kind: 'sconces', at: [[-1.45, 5.85], [0.05, 5.85]], ry: Math.PI },
      { kind: 'art', pic: 'watch', x: -2.4, z: 5.85, ry: Math.PI, y: 2.0, h: 1.3, lamp: true },
    ],
    // over the counter, so the way to buy is plain from the door
    hanging: [{ id: 'boutique-counter', x: 2.05, y: 2.62, z: 0.5, ry: -Math.PI / 2, w: 2.6, h: 0.42, kind: 'lit', text: 'PURCHASES & FITTINGS', color: '#ffe6b8' }],
    spots: [],
    aisles: [{ x0: -4.85, z0: -0.7, x1: 2.4, z1: 1.7 }],
    plants: [],
  },

  // --- the pachinko parlour: two islands of Sakura Storm machines, the prize counter, lanterns ------
  {
    id: 'parlour',
    name: 'Pachinko Parlour',
    sign: 'PACHINKO',
    about: 'Twelve machines in two islands, the prize counter and a rest corner',
    x0: -31,
    z0: -43,
    x1: -9,
    z1: -31,
    // bright, loud and mirrored: a white ceiling thick with downlights, pink neon along the walls
    style: { floor: 'carpet-parlour', floorUv: 2.4, wall: 'wall-parlour', wainscot: null, rail: 'chrome', ceiling: 3.4, ceilingMat: 'ceiling-dark', kind: 'panels', downlights: 1.5, cove: 'neon', ambient: { sky: '#ffe6f2', ground: '#3a1426', k: 1.55 } },
    stations: [
      {
        kind: 'machines',
        game: 'pachinko',
        // running north-south either side of the way in from the online lounge
        islands: [
          { x: -2.9, z: -0.5, yaw: Math.PI / 2 },
          { x: 2.9, z: -0.5, yaw: Math.PI / 2 },
        ],
        per: 3,
      },
    ],
    furniture: [
      { kind: 'vending', x: 6.9, z: -5.3, yaw: 0 },
      { kind: 'vending', x: 8.1, z: -5.3, yaw: 0 },
      { kind: 'bench', x: 10.2, z: -3.2, yaw: -Math.PI / 2 },
      { kind: 'bench', x: 10.2, z: 3.3, yaw: -Math.PI / 2 },
      // 2.1: the beckoning cat, and capsule machines along the south wall
      { kind: 'lucky-cat', x: 4.9, z: -5.0, yaw: 0 },
      { kind: 'capsules', x: 6.4, z: 5.5, yaw: Math.PI },
      { kind: 'capsules', x: 6.94, z: 5.5, yaw: Math.PI },
      { kind: 'capsules', x: 7.48, z: 5.5, yaw: Math.PI },
      { kind: 'capsules', x: 8.02, z: 5.5, yaw: Math.PI },
    ],
    fixtures: [
      { kind: 'prizes', x0: -9.75, x1: -9.05, z0: -3.4, z1: 1.8 },
      { kind: 'neon', text: 'SAKURA STORM', color: '#ff3f9f', x: 0, y: 2.5, z: -5.85, ry: 0, w: 5.4, h: 0.74, font: 'Tilt Neon' },
      // a loud ceiling, as a parlour's is: black, ruled in pink and ice-blue light
      { kind: 'ledgrid', pitch: 3.0, colors: ['#ff4fa8', '#7fe0ff'] },
      // strung across the room, over the islands and the aisles between them
      { kind: 'lanterns', from: [-8.2, -3.6], to: [8.2, -3.6], n: 9, color: '#e8352c' },
      { kind: 'lanterns', from: [-8.2, 0.4], to: [8.2, 0.4], n: 9, color: '#e8352c' },
      { kind: 'lanterns', from: [-8.2, 4.2], to: [8.2, 4.2], n: 9, color: '#e8352c' },
      { kind: 'art', pic: 'wave', x: -3.6, z: 5.85, ry: Math.PI, y: 1.9, h: 1.4, lamp: true },
      { kind: 'art', pic: 'mountain', x: -5.4, z: 5.85, ry: Math.PI, y: 1.9, h: 1.4, lamp: true },
      { kind: 'art', pic: 'pachinko', x: 3.6, z: 5.85, ry: Math.PI, y: 1.9, h: 1.4, lamp: true },
      { kind: 'art', pic: 'mountain', x: 10.85, z: -3.2, ry: -Math.PI / 2, y: 1.95, h: 1.3, lamp: true },
      { kind: 'art', pic: 'wave', x: 10.85, z: 3.3, ry: -Math.PI / 2, y: 1.95, h: 1.3, lamp: true },
    ],
    hanging: [],
    spots: [
      { x: -2.9, z: 1.6, tx: -2.9, tz: -0.5, k: 24, angle: 1.0, color: '#ffe8f4' },
      { x: 2.9, z: 1.6, tx: 2.9, tz: -0.5, k: 24, angle: 1.0, color: '#ffe8f4' },
      { x: -7.6, z: -0.8, tx: -9.4, tz: -0.8, k: 16, angle: 0.9 },
    ],
    aisles: [{ x0: -1.1, z0: -4.4, x1: 1.1, z1: 5.85 }],
    plants: [
      [-10.4, 5.4],
      [10.4, 5.4],
      [-10.4, -5.4],
    ],
  },

  // --- the Jade Room: a Macau card salon, Let It Ride and Pai Gow Poker under red lanterns --------
  {
    id: 'cardroom',
    name: 'Jade Room',
    sign: 'JADE ROOM',
    about: 'A Macau card salon: Let It Ride and Pai Gow Poker under the lanterns',
    x0: -9,
    z0: -43,
    x1: 9,
    z1: -31,
    style: { floor: 'carpet-jade', floorUv: 2.6, wall: 'wall-crimson', wainscot: 'wainscot-black', rail: 'brass', ceiling: 3.8, ceilingMat: 'ceiling-jade', kind: 'tray', downlights: 0, cove: 'warm', ambient: { sky: '#ffd6a0', ground: '#2e0c0a', k: 1.3 } },
    stations: [
      { kind: 'station', id: 'lr-1', game: 'letitride', x: -4.3, z: -2.2, yaw: 0 },
      { kind: 'station', id: 'pg-1', game: 'paigow', x: 4.3, z: -2.2, yaw: 0 },
      { kind: 'station', id: 'pg-2', game: 'paigow', x: -4.3, z: 2.5, yaw: 0 },
      { kind: 'station', id: 'lr-2', game: 'letitride', x: 4.3, z: 2.5, yaw: 0 },
    ],
    furniture: [
      { kind: 'cabinet', x: -5.4, z: -5.5, yaw: 0 },
      { kind: 'cabinet', x: 5.4, z: -5.5, yaw: 0 },
      { kind: 'armchair', x: -6.9, z: 5.2, yaw: Math.PI },
      { kind: 'armchair', x: -4.9, z: 5.2, yaw: Math.PI },
      { kind: 'side', x: -5.9, z: 5.3, yaw: 0 },
    ],
    fixtures: [
      { kind: 'table-lanterns' },
      { kind: 'moongate', x: 0, z: -5.85, ry: 0 },
      { kind: 'lattice', at: [[-8.85, -3.5], [-8.85, 3.4]], ry: Math.PI / 2, w: 2.2 },
      { kind: 'lattice', at: [[-2.55, -5.85], [2.55, -5.85]], ry: 0, w: 1.3 },
      { kind: 'lattice', at: [[8.85, -3.5], [8.85, 3.0]], ry: -Math.PI / 2, w: 2.2 },
    ],
    hanging: [],
    spots: [
      { x: 0, z: -1.2, tx: 0, tz: -2.2, k: 30, angle: 1.15 },
      { x: 0, z: 3.4, tx: 0, tz: 2.5, k: 30, angle: 1.15 },
    ],
    // the cross aisle from the parlour's door to the bingo hall's, between the rows
    aisles: [{ x0: -8.85, z0: -0.45, x1: 8.85, z1: 0.8 }],
    plants: [
      [-8.4, -5.4],
      [8.4, -5.4],
      [-8.4, 5.4],
    ],
  },

  // --- the bingo hall: the caller's stage and forty places, a snack bar, the pattern boards ---------
  {
    id: 'bingo',
    name: 'Bingo Hall',
    sign: 'BINGO',
    about: 'The caller, the flashboard and forty places; a snack bar',
    x0: 9,
    z0: -43,
    x1: 31,
    z1: -31,
    style: { floor: 'carpet-bingo', floorUv: 2.4, wall: 'wall-bingo', wainscot: 'wainscot-mint', rail: 'brass', ceiling: 4.0, ceilingMat: 'ceiling-bingo', kind: 'troffer', downlights: 0, cove: null, ambient: { sky: '#fff0d8', ground: '#2c1c12', k: 1.5 } },
    // the stage's own wall stands a hand's width off the room's north wall
    stations: [{ kind: 'station', id: 'bg-1', game: 'bingo', x: 0, z: -2.3, yaw: 0 }],
    furniture: [
      { kind: 'hightop', x: 5.4, z: -3.2, yaw: 0.2 },
      { kind: 'hightop', x: 5.4, z: 0.4, yaw: 0.7 },
      { kind: 'hightop', x: 7.6, z: 3.4, yaw: 0.4 },
      { kind: 'hightop', x: -7.4, z: -3.4, yaw: 0.3 },
      // 2.1: tonight's prizes on their steps, under the hall's name
      { kind: 'prize-stand', x: -10.1, z: 3.3, yaw: Math.PI / 2 },
      { kind: 'bench', x: -6.6, z: 5.3, yaw: Math.PI },
      { kind: 'bench', x: -4.3, z: 5.3, yaw: Math.PI },
      { kind: 'bench', x: 4.3, z: 5.3, yaw: Math.PI },
      { kind: 'bench', x: 6.6, z: 5.3, yaw: Math.PI },
    ],
    fixtures: [
      { kind: 'snack', x0: 8.15, x1: 8.85, z0: -3.6, z1: 1.4 },
      // velvet either side of the stage's wall, a pelmet across the top: the hall's proscenium
      { kind: 'drapes', x: 0, z: -5.85, ry: 0, w: 4.9 },
      { kind: 'patterns', at: [[-10.85, -4.6], [-10.85, -3.3], [-10.85, -2.0]], ry: Math.PI / 2 },
      { kind: 'neon', text: 'BINGO', color: '#ffc61a', x: -10.85, y: 2.5, z: 3.4, ry: Math.PI / 2, w: 3.4, h: 0.9, font: 'Tilt Neon' },
      { kind: 'thing', thing: 'teddy', x: -10.45, y: 0.9, z: 2.45, ry: 1.5, size: 0.5, color: '#c98a4a' },
      { kind: 'thing', thing: 'teddy', x: -10.45, y: 0.9, z: 3.3, ry: 1.7, size: 0.62, color: '#e8dcc8' },
      { kind: 'thing', thing: 'teddy', x: -10.45, y: 0.9, z: 4.15, ry: 1.4, size: 0.5, color: '#c2556a' },
      { kind: 'thing', thing: 'gift', x: -10.05, y: 0.62, z: 2.35, ry: 1.4, size: 0.26, color: '#3f6fb8' },
      { kind: 'thing', thing: 'gift', x: -10.05, y: 0.62, z: 2.95, ry: 1.9, size: 0.32, color: '#c0392f' },
      { kind: 'thing', thing: 'gift', x: -10.05, y: 0.62, z: 3.65, ry: 1.2, size: 0.28, color: '#3f8a5c' },
      { kind: 'thing', thing: 'gift', x: -10.05, y: 0.62, z: 4.25, ry: 1.6, size: 0.24, color: '#d8a02c' },
      { kind: 'thing', thing: 'sweet-tin', x: -9.68, y: 0.34, z: 2.3, ry: 1.5, size: 0.24, color: '#7a3fa0' },
      { kind: 'thing', thing: 'sweet-tin', x: -9.68, y: 0.34, z: 2.85, ry: 1.5, size: 0.24, color: '#2f8f9a' },
      { kind: 'thing', thing: 'teddy', x: -9.68, y: 0.34, z: 3.4, ry: 1.5, size: 0.3, color: '#8a5a34' },
      { kind: 'thing', thing: 'sweet-tin', x: -9.68, y: 0.34, z: 3.9, ry: 1.5, size: 0.24, color: '#c0392f' },
      { kind: 'thing', thing: 'gift', x: -9.68, y: 0.34, z: 4.35, ry: 1.3, size: 0.22, color: '#d86a9a' },
      { kind: 'art', pic: 'bingo', x: -5.4, z: 5.85, ry: Math.PI, y: 2.0, h: 1.3, lamp: true },
      { kind: 'art', pic: 'bingo', x: 5.4, z: 5.85, ry: Math.PI, y: 2.0, h: 1.3, lamp: true },
      { kind: 'sconces', at: [[-3.6, 5.85], [-7.2, 5.85], [3.6, 5.85], [7.2, 5.85]], ry: Math.PI },
      { kind: 'bunting', from: [-10.6, -1.2], to: [10.6, -1.2] },
      { kind: 'bunting', from: [-10.6, 2.6], to: [10.6, 2.6] },
    ],
    hanging: [],
    spots: [
      { x: 0, z: 0.2, tx: 0, tz: -4.4, k: 26, angle: 0.95 },
      { x: 0, z: 3.0, tx: 0, tz: -0.8, k: 24, angle: 1.1 },
      { x: 6.4, z: -1.0, tx: 8.4, tz: -1.0, k: 14, angle: 0.9 },
    ],
    aisles: [{ x0: -1.2, z0: 1.9, x1: 1.2, z1: 5.85 }],
    plants: [
      [-10.4, 5.4],
      [10.4, 5.4],
    ],
  },
];

export const DOORS: DoorSpec[] = [
  { id: 'entrance', a: 'lobby', b: 'outside', at: 0, width: 2.6, height: 2.9, kind: 'entrance' },
  { id: 'lobby-pit', a: 'lobby', b: 'pit', at: 0, width: 8, height: 3.7, kind: 'grand' },
  { id: 'lobby-bank', a: 'lobby', b: 'bank', at: 9.5, width: 2.4, height: 2.8, kind: 'portal' },
  { id: 'lobby-boutique', a: 'lobby', b: 'boutique', at: 9.5, width: 2.2, height: 2.7, kind: 'shopfront' },
  { id: 'pit-slots', a: 'pit', b: 'slots', at: -6.4, width: 4.2, height: 3.1, kind: 'arch' },
  { id: 'pit-bar', a: 'pit', b: 'bar', at: -6.4, width: 4.2, height: 3.1, kind: 'arch' },
  { id: 'pit-salon', a: 'pit', b: 'salon', at: 0, width: 3.2, height: 3.0, kind: 'portal' },
  { id: 'pit-online', a: 'pit', b: 'online', at: -11, width: 2.0, height: 2.7, kind: 'portal' },
  { id: 'pit-poker', a: 'pit', b: 'poker', at: 11, width: 2.0, height: 2.8, kind: 'portal' },
  { id: 'slots-online', a: 'slots', b: 'online', at: -22.4, width: 2.4, height: 2.7, kind: 'portal' },
  { id: 'slots-yard', a: 'slots', b: 'yard', at: -22.4, width: 3.4, height: 3.0, kind: 'industrial' },
  { id: 'bar-poker', a: 'bar', b: 'poker', at: 22.5, width: 2.4, height: 2.8, kind: 'portal' },
  { id: 'bar-lounge', a: 'bar', b: 'lounge', at: 24, width: 5.0, height: 3.0, kind: 'arch' },
  // the north wing: the parlour off the online lounge, the Jade Room off the salon, bingo off poker
  { id: 'online-parlour', a: 'online', b: 'parlour', at: -20, width: 2.4, height: 2.7, kind: 'lacquer' },
  { id: 'salon-cardroom', a: 'salon', b: 'cardroom', at: 7.3, width: 2.2, height: 3.0, kind: 'lacquer' },
  { id: 'poker-bingo', a: 'poker', b: 'bingo', at: 20, width: 2.4, height: 2.8, kind: 'portal' },
  { id: 'parlour-cardroom', a: 'parlour', b: 'cardroom', at: -37, width: 2.0, height: 2.7, kind: 'lacquer' },
  { id: 'cardroom-bingo', a: 'cardroom', b: 'bingo', at: -37, width: 2.0, height: 2.8, kind: 'portal' },
];

/** The ceiling heights doors must clear: the lower of the two rooms', less a lintel. */
export const LINTEL = 0.2;

/**
 * The waiters' loops, closed (the last point walks back to the first): each point a room and a
 * room-local spot, with an optional pause in seconds; 'pickup' is the bar's pickup at the counter.
 */
export const ROUTES: [RoomId | 'pickup', number, number, number?][][] = [
  // the bar and the lounge: from the pickup into the lounge between its couch groups, back out,
  // then between the high-tops and round to the counter again
  [
    ['pickup', 0, 0],
    ['bar', 2.4, 8.6],
    ['lounge', 0, -4.8],
    ['lounge', 0.9, -0.4, 3],
    ['lounge', -0.1, 2.3, 3],
    ['lounge', 0, -4.6],
    ['bar', 1.4, 7.8],
    ['bar', 0.2, 4.4],
    ['bar', -3.8, 4.2, 2],
    ['bar', -3.8, -5.5, 2],
    ['bar', -0.2, -5.5],
    ['bar', 1.0, -1.6],
    ['bar', 2.6, 6.4],
  ],
  // the pit: in through the bar's arch, along the cross aisle, up the west side, along behind the
  // north row's players and back down the east side
  [
    ['bar', -7.5, 1.6],
    ['pit', 11.6, 1.2],
    ['pit', 0, 1.2, 2],
    ['pit', -11.6, 1.2],
    ['pit', -11.6, -9.4],
    ['pit', 0, -9.4, 2],
    ['pit', 11.6, -9.4],
    ['pit', 11.8, 0.9],
  ],
  // the salon, from the pit's north aisle, and on up its east side into the Jade Room
  [
    ['pit', 0, -9.6],
    ['salon', 0, 4.6],
    // (v7.4: round the poker table's east end)
    ['salon', -1.4, 1.0],
    ['salon', -5.6, 1.0, 3],
    ['salon', 5.6, 1.2, 3],
    ['salon', 7.6, 1.2],
    ['salon', 7.6, -4.9],
    ['cardroom', 7.3, 4.6],
    ['cardroom', 7.3, 0.2],
    ['cardroom', 0, 0.2, 3],
    ['cardroom', 7.1, 0.4],
    ['cardroom', 7.3, 4.4],
    ['salon', 7.6, -4.8],
    ['salon', 7.5, 1.5],
    ['salon', 0.6, 4.6],
  ],
  // the poker room, from the bar's north door, round between its two rows of tables, with a
  // turn through the bingo hall to its snack bar
  [
    ['bar', 0.5, -9.4],
    ['poker', 2.5, 4.9],
    ['poker', 1.9, 0.2, 2],
    ['poker', 0.6, -4.9],
    ['bingo', 0, 4.6],
    ['bingo', 4.2, 2.4, 3],
    ['bingo', 0.3, 4.4],
    ['poker', 0.3, -4.8],
    ['poker', -1.7, -0.2],
    ['poker', -8.4, 0, 2],
    // (2.1: clear of the trophy case)
    ['poker', -8.4, 4.6],
    ['poker', 2.3, 4.6],
  ],
  // the slots hall: along the main aisle and up and down the lane between the islands
  [
    ['slots', 8.0, 1.6],
    ['slots', -0.4, 1.6],
    ['slots', -0.4, -9.9, 2],
    ['slots', -0.4, 9.7, 2],
    ['slots', -0.4, 2.2],
    ['slots', 8.0, 2.2],
  ],
];
