// The floor's life: sitting anywhere, the cocktail waiters, the bartender, the bankers at the cage
// and the boutique's shopkeeper. createWorld builds one (world.life) from the building's life points
// (life-points.ts); the app hands it its side of things once you're logged in: the floor socket (for
// seats), the bar (for orders) and its menus.
//
//   sitting.ts     Sit / Stand up, the seat book the floor arbitrates
//   waiters.ts     rounds on the shared clock, orders taken and brought (routes.ts, rounds.ts, nav.ts, tray.ts)
//   bartender.ts   the counter's Order, every order made, handed across or passed to a waiter
//   bankers.ts     a banker at each teller window: greeting, the sheet beside them, reactions
//   shopkeeper.ts  the boutique's counter and its chores
//   guests.ts      2.1: the casino's guests, the concierge and the pianist (guest-spots.ts: who is where)
//   crew.ts        the staff's characters (motions.ts, pose.ts) and speech.ts their words

import * as THREE from 'three';
import type { BarOrder } from '../../../../shared/src/items.ts';
import { serverNow } from '../../net/clock.ts';
import type { Characters } from '../characters.ts';
import { Collider } from '../collision.ts';
import { overhead } from '../collide.ts';
import type { Interact } from '../interact.ts';
import { roomAt, type FloorPlan } from '../layout.ts';
import type { LifePoints } from '../life-points.ts';
import type { Player } from '../player.ts';
import { walkGrid } from '../reach.ts';
import type { SeatPose } from '../remote-players.ts';
import { Bankers, type BankEvent } from './bankers.ts';
import { Bartender } from './bartender.ts';
import { Crew, type CrewRole } from './crew.ts';
import type { LifeApp, LifeCtx } from './ctx.ts';
import { NAV_CELL, NAV_RADIUS, NavGrid } from './nav.ts';
import { waiterRounds } from './routes.ts';
import { Seating, type SeatLink } from './sitting.ts';
import { Shopkeeper, type Boutique } from './shopkeeper.ts';
import { Speech } from './speech.ts';
import { Trays } from './tray.ts';
import { Waiters } from './waiters.ts';
// v6 celebs6: celebrity visits and the gift box (world/celebs/)
import { Celebs, type CelebLink } from '../celebs/index.ts';
import { Guests } from './guests.ts';
import { guestPosts } from './guest-spots.ts';
import type { Quality } from '../../render/engine3d.ts';
import './life.css';

export type { LifeApp } from './ctx.ts';
export type { SeatLink } from './sitting.ts';
export type { BankEvent } from './bankers.ts';

/** How many waiters work the floor. */
const WAITERS = 4;

/** What the bar's orders need (ui/shop/bar.ts's Bar fits). */
export interface OrderDesk {
  deliverWith(fn: ((o: BarOrder) => void) | null): void;
  /** Orders paid for and not in your hand yet. */
  readonly pending?: readonly BarOrder[];
}

export interface LifeDeps {
  root: THREE.Object3D;
  camera: THREE.Camera;
  characters: Characters;
  plan: FloorPlan;
  points: LifePoints;
  player: Player;
  interact: Interact;
  collider: Collider;
  /** The dealers and the rest of the staff standing on the floor (the waiters keep clear). */
  staff: { x: number; z: number }[];
  /** 2.1: a machine's stool as measured (stations.ts seatWorld), and the floor's map, for the guests and the concierge. */
  stool(station: string): { x: number; z: number; yaw: number; sit: number | null } | null;
  openMap(): void;
}

export class FloorLife {
  readonly crew: Crew;
  readonly seating: Seating;
  readonly waiters: Waiters;
  readonly bartender: Bartender;
  readonly bankers: Bankers;
  shopkeeper: Shopkeeper | null = null;
  /** v6 celebs6: celebrities who drop in, and the gift box (world/celebs/); the app gives it its side with celebs.useApp. */
  readonly celebs: Celebs;
  /** 2.1: the guests; they come once the floor is up (`invite`). */
  readonly guests: Guests;
  readonly grid: NavGrid;
  readonly speech: Speech;
  private readonly trays = new Trays();
  /** The app's side, once it's on (the floors to play on order from the same menu). */
  app: LifeApp | null = null;
  /** 2.2: an order paid for away from the casino: true when somebody there makes it. */
  elsewhere: ((o: BarOrder) => boolean) | null = null;
  private desk: OrderDesk | null = null;
  private link: SeatLink | null = null;
  private readonly offs: (() => void)[] = [];
  private readonly ctx: LifeCtx;
  private readonly peopleNow: { x: number; z: number }[] = [];

  constructor(private readonly deps: LifeDeps) {
    // the waiters' walkable floor: the plan's own, a waiter's width from everything, the staff and the standing guests too
    this.grid = NavGrid.fromWalk(walkGrid(deps.plan, { radius: NAV_RADIUS, cell: NAV_CELL, extra: [...deps.staff, ...guestPosts(deps.plan, deps.points)].map((s) => ({ kind: 'round' as const, x: s.x, z: s.z, r: 0.28 })) }));
    const rounds = waiterRounds(deps.points, deps.plan, this.grid, WAITERS);
    const roles: CrewRole[] = [...rounds.map(() => 'waiter' as const), 'bartender', ...deps.points.bank.windows.slice(0, 3).map(() => 'banker' as const), 'shopkeeper'];
    this.crew = new Crew(deps.characters, deps.collider, roles);
    deps.root.add(this.crew.group);
    this.speech = new Speech(deps.camera);
    // v6 celebs6
    this.celebs = new Celebs({
      root: deps.root,
      camera: deps.camera,
      characters: deps.characters,
      grid: this.grid,
      speech: this.speech,
      player: deps.player,
      roomAt: (x, z) => roomAt(deps.plan, x, z),
      // (made below: asked for only once the floor runs)
      staff: () => ({ bartender: this.bartender?.m ?? null, waiters: this.waiters?.list.map((w) => w.m) ?? [] }),
    });
    this.ctx = {
      crew: this.crew,
      speech: this.speech,
      grid: this.grid,
      points: deps.points,
      player: deps.player,
      camera: deps.camera,
      now: () => serverNow() / 1000,
      app: () => this.app,
      people: () => this.peopleNow,
    };
    this.waiters = new Waiters(this.ctx, rounds, this.trays, this.crew.group);
    this.bartender = new Bartender(this.ctx, this.waiters);
    this.bankers = new Bankers(this.ctx, () => deps.interact.useCashier());
    if (deps.points.boutique) this.useBoutique(deps.points.boutique);
    // the seated camera also keeps out of the palms' fronds and the lamps over the tables
    const over = new Collider();
    overhead(deps.plan, over);
    this.seating = new Seating(deps.points.seats, deps.player, deps.player.character, deps.collider, () => this.playing(), over);
    this.guests = new Guests({
      root: deps.root,
      camera: deps.camera,
      characters: deps.characters,
      plan: deps.plan,
      points: deps.points,
      player: deps.player,
      interact: deps.interact,
      collider: deps.collider,
      grid: this.grid,
      speech: this.speech,
      stool: deps.stool,
      holder: (seat) => this.seating.book.holder(seat),
      playing: () => this.playing(),
      app: () => this.app,
      openMap: deps.openMap,
    });
    // where a guest sits, or plays, there's nothing to press E for until they've gone
    this.seating.held = (id) => this.guests.onSeat(id);
    deps.interact.held = (id) => this.guests.atStation(id);
    // the tellers take the cage's customers: its own prompt steps aside
    if (this.bankers.tellers.length) deps.interact.cashierPrompt = false;
    this.offs.push(
      deps.interact.spots((p) => this.seating.spots(p)),
      deps.interact.spots((p) => (this.seating.seated ? [] : [...this.waiters.spots(p), ...this.bartender.spots(p), ...this.bankers.spots(p), ...(this.shopkeeper?.spots(p) ?? []), ...this.guests.spots(p)])),
      // v6 celebs6: "Talk to <name>", "Open the gift box"
      deps.interact.spots((p) => (this.seating.seated ? [] : this.celebs.spots(p))),
    );
  }

  /** The staff's models (behind the loading screen). */
  load(): Promise<void> {
    return this.crew.load();
  }

  /** 2.1: let the guests in, a few at a time (nothing waits for them). */
  invite(q: Quality, idle: () => Promise<void>): Promise<void> {
    return this.guests.load(q, idle);
  }

  /** The boutique's counter, cases and mannequins, when the building has them (or a stand-in for checks). */
  useBoutique(b: Boutique | null): void {
    if (!b || this.shopkeeper) return;
    this.shopkeeper = new Shopkeeper(this.ctx, b);
  }

  /** The app's side: menus, your name, the hand-over, whether you're at a table (null when you leave the floor). */
  useApp(app: LifeApp | null): void {
    this.app = app;
  }

  /** The floor socket, for seats and the celebrities (null: sitting stays on this screen). */
  useLink(link: (SeatLink & CelebLink) | null): void {
    this.link = link;
    this.seating.useLink(link);
    this.celebs.useLink(link); // v6 celebs6
  }

  /** The bar's orders: every one paid for is made and brought by the staff from now on. */
  useBar(desk: OrderDesk | null): void {
    this.desk?.deliverWith(null);
    this.desk = desk;
    desk?.deliverWith((o) => void (this.elsewhere?.(o) || this.bartender.take(o)));
    // Back on the floor (from away): what was paid for and never reached you is made and brought
    // now, unless a waiter still has it.
    for (const o of desk?.pending ?? []) if (!this.waiters.carrying(o.id)) this.bartender.retake(o);
  }

  /** Something happened in the bank's sheet: the banker at your window answers it. */
  bank(e: BankEvent): void {
    this.bankers.react(e);
  }

  /** The bank's sheet closed. */
  leftBank(): void {
    this.bankers.left();
  }

  /** Where another player is drawn sitting on a floor seat (RemotePlayers' seatFor). */
  seatFor(id: number): SeatPose | null {
    return this.seating.seatPoseOf(id);
  }

  /** Before the walker moves: sitting holds the player on the seat. */
  early(dt: number): void {
    this.seating.update(dt);
  }

  /**
   * After the walker has moved and the camera is placed. `rooms` and `sees` are the doorway
   * culling's (visibility.ts): staff in a room the camera can't see into aren't drawn.
   */
  update(dt: number, rooms: ReadonlySet<string> | null = null, sees: ((room: string, box: THREE.Box3) => boolean) | null = null): void {
    this.gatherPeople();
    this.waiters.update(dt);
    this.bartender.update(dt);
    this.bankers.update(dt);
    this.shopkeeper?.update(dt);
    this.crew.update(dt, this.deps.camera, rooms, sees, this.roomOf);
    this.waiters.place();
    this.guests.update(dt, rooms, sees, this.roomOf);
    this.celebs.update(dt, rooms, sees); // v6 celebs6
    this.speech.update(dt);
  }

  /** At the very end of the frame: a camera the bankers hold at their window. */
  late(dt: number): void {
    this.bankers.late(dt);
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.useBar(null);
    this.seating.dispose();
    this.celebs.dispose(); // v6 celebs6
    this.guests.dispose();
    this.waiters.dispose();
    this.speech.dispose();
    this.crew.dispose();
    this.trays.dispose();
  }

  private readonly roomOf = (x: number, z: number): string | null => roomAt(this.deps.plan, x, z)?.id ?? null;

  /** Stations someone is playing at (a desk chair there isn't free to sit on). */
  private playing(): ReadonlySet<string> {
    const out = new Set<string>();
    for (const p of this.link?.players.values() ?? []) if (p.info.at) out.add(p.info.at.station);
    return out;
  }

  private gatherPeople(): void {
    this.peopleNow.length = 0;
    for (const p of this.deps.characters.people()) {
      const r = p.root;
      let shown = r.parent !== null;
      for (let o: THREE.Object3D | null = r; o && shown; o = o.parent) shown = o.visible || (o === r && r.userData.offscreen === true);
      if (shown) this.peopleNow.push({ x: r.position.x, z: r.position.z });
    }
    for (const g of this.guests.walking()) this.peopleNow.push({ x: g.x, z: g.z });
  }
}
