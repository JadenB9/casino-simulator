// 2.2: the things to play on the floors: who is playing what, as the server tells it (shared/src/play/
// protocol.ts), and you playing it. A zone hands over its games when it's built (world/floors/); each
// draws its own stations and answers for them. While you play something it has you: the walk stops,
// the game moves the camera and your body, and a card with its controls is up (stage.ts).

import * as THREE from 'three';
import type { Sfx } from '../../audio/sfx.ts';
import type { FloorClientMsg, FloorServerMsg } from '../../../../shared/src/protocol.ts';
import type { PlayEvent, PlayMsg, ScoreRow } from '../../../../shared/src/play/protocol.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import type { CharacterFactory } from '../contract.ts';
import type { Person } from '../characters.ts';
import type { Player } from '../player.ts';
import type { Spot } from '../interact.ts';
import type { LifeApp } from '../life/ctx.ts';
import { serverNow } from '../../net/clock.ts';
import { toast } from '../../ui/kit.ts';
import { calm } from '../../app/comfort.ts';
import { PlaySounds } from './sounds.ts';

/** Where someone playing is drawn: metres, rotation.y; `sit` a seat's top over the floor there. */
export interface Placed {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sit?: number;
  /** How fast they walk there (m/s), for the legs. */
  speed?: number;
}

/** One kind of thing to play on a floor. */
export interface Game {
  fits(at: string): boolean;
  /** What E offers from where you stand. */
  spots?(p: THREE.Vector3): Spot[];
  /** Something happened (the server's word), and how the station stands after it. */
  on(at: string, id: number, ev: PlayEvent[], s: unknown): void;
  /** How a station stood when you came; null: nothing going on there. */
  set(at: string, s: unknown | null): void;
  /** Every frame while you're on this floor, `now` server ms. */
  update(dt: number, now: number): void;
  /** Where it has someone (by id) now, or null: they walk about by themselves. */
  placed?(id: number): Placed | null;
  /** A score board came (asked for with host.ask). */
  records?(r: Records): void;
  /** An order paid for on this floor: true when someone here makes it. */
  serve?(o: Order): boolean;
  /** You're being taken off it (the floor changed, a shot refused). */
  quit?(): void;
  /** You left this floor. */
  left?(): void;
  dispose?(): void;
}

/** An order from the bar's menu (ui/shop/bar.ts has all of it). */
export interface Order {
  id: string;
  item: string;
}

/** Another player as the floor's socket knows them: where they are at a server time (cm, yaw byte), what they drive. */
export interface Seen {
  track?: { at(t: number): { x: number; z: number; r: number } | null };
  info?: { car?: string | null; name?: string };
}

/** What a game gets to work with. */
export class PlayHost {
  readonly sounds: PlaySounds;
  /** The game that has you now. */
  busy: Game | null = null;
  constructor(
    private readonly d: {
      player: Player;
      camera: THREE.PerspectiveCamera;
      ui: HTMLElement;
      sfx: Sfx | undefined;
      characters: CharacterFactory;
      send: (msg: FloorClientMsg) => boolean;
      me: () => number;
      character: (id: number) => Person | undefined;
      others: () => ReadonlyMap<number, Seen> | undefined;
      nameOf: (id: number) => string;
      link: () => boolean;
      app: () => LifeApp | null;
      say: (root: THREE.Object3D, text: string, role: string) => void;
    },
  ) {
    this.sounds = new PlaySounds(d.sfx);
  }

  get player(): Player {
    return this.d.player;
  }
  get camera(): THREE.PerspectiveCamera {
    return this.d.camera;
  }
  get ui(): HTMLElement {
    return this.d.ui;
  }
  get characters(): CharacterFactory {
    return this.d.characters;
  }
  get me(): number {
    return this.d.me();
  }
  get calm(): boolean {
    return calm();
  }
  /** Another player, if they're on the floor. */
  other(id: number): Seen | undefined {
    return this.d.others()?.get(id);
  }
  now(): number {
    return serverNow();
  }

  /** Tell the floor; false when it can't hear you. */
  send(at: string, m: PlayMsg): boolean {
    if (this.d.send({ t: 'play', at, m })) return true;
    toast('The floor can’t hear you right now. Try again in a moment.');
    return false;
  }

  /** A score board, asked for; it comes to every game's `records`. */
  ask(board: string): void {
    this.d.send({ t: 'records', board });
  }

  /** What's going on on this floor, asked again (there are new things to play here: home/play.ts). */
  again(): void {
    this.d.send({ t: 'plays' });
  }
  /** The game's sound, or nothing (a page without it). */
  get sfx(): Sfx | undefined {
    return this.d.sfx;
  }

  /** The body drawn for a player, you included, if it is drawn. */
  body(id: number): Person | undefined {
    return id === this.me ? (this.d.player.character as Person) : this.d.character(id);
  }

  /** Everyone connected, you first; `body` says who of them is drawn. */
  *everyone(): Iterable<number> {
    yield this.me;
    yield* this.d.others()?.keys() ?? [];
  }

  /** The app's menus and your hand (null on the dev floor). */
  app(): LifeApp | null {
    return this.d.app();
  }
  /** A line over somebody's head, as the casino's staff say theirs. */
  say(root: THREE.Object3D, text: string, role: string): void {
    this.d.say(root, text, role);
  }

  name(id: number): string {
    return this.d.nameOf(id);
  }

  /** You're playing: the walk stops and the game has the camera. */
  take(g: Game): void {
    this.busy = g;
    this.d.player.setEnabled(false);
  }

  /** You're done: the walk is yours again, from where you stand. */
  free(g: Game): void {
    if (this.busy !== g) return;
    this.busy = null;
    (this.d.player.character as Person).hold?.(null);
    this.d.player.setEnabled(true);
  }

  /** Put your own body somewhere (the floor hears of it as of any stop). */
  stand(p: Placed): void {
    const me = this.d.player;
    me.position.set(p.x, p.y, p.z);
    me.heading = p.yaw;
    const ch = me.character as Person;
    ch.root.position.set(p.x, p.y, p.z);
    ch.root.rotation.y = p.yaw;
    ch.sit?.(p.sit ?? null, p.sit === undefined);
  }
}

export interface Records {
  board: string;
  best: ScoreRow[];
  today: ScoreRow[];
  you: number | null;
}

export class PlayFloor {
  private readonly games = new Map<ZoneId, Game[]>();
  private zone: ZoneId = 'casino';
  constructor(
    readonly host: PlayHost,
    private readonly send: (msg: FloorClientMsg) => boolean,
  ) {}

  add(zone: ZoneId, games: Game[]): void {
    this.games.set(zone, [...(this.games.get(zone) ?? []), ...games]);
  }

  private get here(): Game[] {
    return this.games.get(this.zone) ?? [];
  }

  hear(m: FloorServerMsg): void {
    if (m.t === 'play') this.find(m.at)?.on(m.at, m.id, m.ev, m.s);
    else if (m.t === 'plays') {
      for (const s of m.list) this.find(s.at)?.set(s.at, s.s);
    } else if (m.t === 'play.no') toast(m.msg);
    else if (m.t === 'records') for (const g of this.here) g.records?.(m);
  }

  private find(at: string): Game | undefined {
    return this.here.find((g) => g.fits(at));
  }

  /** You came to a floor (or another apartment): ask what's going on there. */
  arrived(zone: ZoneId): void {
    this.quit();
    for (const g of this.here) g.left?.();
    this.zone = zone;
    if (this.here.length) this.send({ t: 'plays' });
  }

  /** Off whatever you're playing (the elevator, the law, a dropped line). */
  quit(): void {
    this.host.busy?.quit?.();
  }

  get playing(): boolean {
    return this.host.busy !== null;
  }

  spots(p: THREE.Vector3): Spot[] {
    if (this.playing) return [];
    return this.here.flatMap((g) => g.spots?.(p) ?? []);
  }

  /** An order paid for here: whoever serves on this floor makes it. */
  serve(o: Order): boolean {
    return this.here.some((g) => g.serve?.(o) ?? false);
  }

  placed(id: number): Placed | null {
    for (const g of this.here) {
      const p = g.placed?.(id);
      if (p) return p;
    }
    return null;
  }

  update(dt: number): void {
    const now = this.host.now();
    for (const g of this.here) g.update(dt, now);
  }

  dispose(): void {
    this.quit();
    for (const list of this.games.values()) for (const g of list) g.dispose?.();
    this.games.clear();
  }
}
