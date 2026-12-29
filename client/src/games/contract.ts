// What each game's client module provides. The floor builds every station's model from
// createModel(); walking up and pressing E mounts the view on that station.
//
// A game's folder can hand over its view as code to fetch (GameClientDef's `view`) instead of a
// `mount`: the floor needs every table's model from the first frame but no table's view until
// someone sits down, so views kept out of the page's first download let the casino open sooner.
// games/index.ts turns either kind into a GameClientModule, so everything that mounts a view
// sees only that.

import type { SkipDone, SkipPlan } from '../../../shared/src/games/skip.ts';
import type * as THREE from 'three';
import type { GameId } from '../../../shared/src/engine.ts';
import type { GameEvent } from '../../../shared/src/engine.ts';
import type { TableServerMsg } from '../../../shared/src/protocol.ts';
import type { Quality } from '../render/engine3d.ts';
import type { TableStage, Pose } from '../table/stage.ts';
import type { UiKit } from '../ui/kit.ts';
import type { Sfx } from '../audio/sfx.ts';
import type { TipsLike } from '../app/tips.ts';

export type TableSnapshot = Extract<TableServerMsg, { t: 'table' }>;
export type SeatMsg = Extract<TableServerMsg, { t: 'seat' }>;
export type MembersMsg = Extract<TableServerMsg, { t: 'members' }>;

/** Sends to this table. Actions get a fresh aid automatically. */
export interface TableLink {
  act(action: unknown): void;
  /**
   * 2.0: play the rest of an auto-bet run at once (shared/src/games/skip.ts). The table as it then
   * stands arrives first (onTable), then what the run came to; null if it wasn't played (the
   * reason has been shown, and told to onError).
   */
  skip(plan: SkipPlan): Promise<SkipDone | null>;
  buyIn(amount: number): void;
  topUp(amount: number): void;
  cashOut(): void;
  ready(on: boolean): void;
  /** Stand up and go back to the floor, as Esc does (a view's own Leave button). */
  leave(): void;
}

export interface TableViewCtx {
  stage: TableStage;
  /** A container over the canvas for this game's DOM controls. */
  ui: HTMLElement;
  link: TableLink;
  kit: UiKit;
  sfx: Sfx;
  me: { accountId: number; name: string };
  variant: string;
  /**
   * The player's Tips setting. While it's on, show the best play (or the better bets) with
   * `kit.tip(text)` and mark the recommended control with the `tip-pick` class; clear both when
   * it goes off or the decision has passed.
   */
  tips: TipsLike;
}

export interface TableView {
  /** Full state: on joining and after any reconnect. Draw everything from `snap.view`. */
  onTable(snap: TableSnapshot): void;
  /** Animate these events (the server already decided them), then settle on `view`. */
  onEvents(events: GameEvent[], view: unknown): Promise<void> | void;
  onSeat(msg: SeatMsg): void;
  onMembers?(msg: MembersMsg): void;
  onError?(code: string, msg: string): void;
  /** The table's socket dropped (false) or is open again (true); a reconnect's onTable follows. */
  onConnection?(open: boolean): void;
  /**
   * 2.0: who sits on which of the module's `seats()` as this view shows the table, for a view that
   * turns it round so your own seat is always the near one (Hold'em). Without it the table's
   * members sit where their seat numbers say.
   */
  company?(): { seat: number; name: string; bot: boolean; chair: number }[];
  /** Keyboard shortcuts at the table; return true when handled. */
  keydown?(e: KeyboardEvent): boolean;
  /**
   * Resolves once what the view shows has caught up with the events it was given, for a view
   * that keeps animating after onEvents returns (a Plinko ball still falling). The HUD's chips
   * wait for it, so they never tell a result before the table does. A view whose onEvents
   * already awaits its animations leaves it out.
   */
  settled?(): Promise<void>;
  update(dt: number): void;
  dispose(): void;
}

export interface GameClientModule {
  game: GameId;
  /** The table or machine as it stands on the floor, in local coordinates (centre at origin, dealer at -z). */
  createModel(opts: { variant: string; quality: Quality }): THREE.Object3D;
  /** Footprint for floor layout and collision, metres. */
  footprint: { width: number; depth: number };
  /** Where seated players sit or stand, local coordinates; yaw faces the table. */
  seats(variant: string): { position: [number, number, number]; yaw: number }[];
  /** Where the camera goes to play. */
  playPose(variant: string, seat: number | null): Pose;
  mount(ctx: TableViewCtx): TableView;
  /** Loaded once behind the loading screen (textures, sounds). */
  preload?(): Promise<void>;
}

/** Puts a game's view on its table. */
export type MountView = (ctx: TableViewCtx) => TableView;

/**
 * What a game's folder exports: a GameClientModule, or the same with `view` where `mount` would
 * be. `view` fetches the view's code with a dynamic import of the game's view file and gives back
 * its mount, for example
 *
 *   view: () => import('./view.ts').then((m) => (ctx) => new m.BlackjackTable(ctx)),
 *
 * Anything the floor needs (the model, seats, poses, preload) must not come from that file, or
 * the whole view comes along with it again.
 */
export type GameClientDef = Omit<GameClientModule, 'mount'> & ({ mount: MountView; view?: undefined } | { view(): Promise<MountView>; mount?: undefined });
