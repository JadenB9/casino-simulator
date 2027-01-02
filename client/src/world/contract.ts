// What the rest of the client needs from the world: the scene with the floor in it, the
// stations people walk up to, and characters. The world module (client/src/world/) provides a
// real casino floor; dev-room.ts is the bare stand-in the dev harness uses.

import type * as THREE from 'three';
import type { GameId } from '../../../shared/src/engine.ts';
import type { Look } from '../../../shared/src/look.ts';
import type { EmoteId } from '../../../shared/src/protocol.ts';

export interface Station {
  /** Stable id, sent to the server as "who is sitting where" (e.g. "bj-1", "slots-sevens-3"). */
  id: string;
  game: GameId;
  variant: string;
  /** Where the table or machine stands; its model and table view are children of this. */
  anchor: THREE.Object3D;
}

export interface Character {
  root: THREE.Object3D;
  setLook(look: Look): void;
  /** 0 = idle, 1 = walking, 2 = running (motionOf turns a ground speed into this); blends the animations. */
  setMotion(speed: number): void;
  setName(name: string): void;
  update(dt: number): void;
  dispose(): void;
  /** Act out an emote for a moment (a wave, a hop), if the character can. */
  gesture?(e: EmoteId, from?: number): void;
  /**
   * Sit on a seat this high above the feet (metres), or stand again with null, if the character
   * can; `ease` (v8) sits down or gets up over a moment instead of at once (walked up to a seat).
   */
  sit?(seatTop: number | null, ease?: boolean): void;
  /** v7.4: crouched, or standing (characters.ts). */
  crouch?(on: boolean): void;
  /**
   * v7.2: where a part of the body is as posed now, in the character's own frame (x to its left, y
   * up, z ahead; metres from its feet), written into `out`; null before the model is in. The shop's
   * camera frames what's on show by it, whatever the body's height or pose.
   */
  part?(p: BodyPart, out: THREE.Vector3): THREE.Vector3 | null;
  /** Turn the head (and the eyes) toward a point in world space, if the character can; null looks ahead. */
  lookAt?(p: THREE.Vector3 | null): void;
}

/**
 * The ground speeds setMotion's numbers stand for: 1 is a walk at WALK_CYCLE, 2 a run at RUN_CYCLE,
 * and in between and beyond in proportion (m/s). Callers work their number out from a real speed
 * (motionOf) and the character's gait turns it back (characters.ts), so its feet keep pace.
 */
export const WALK_CYCLE = 1.75;
export const RUN_CYCLE = 3.9;
/** The fastest anything goes on foot or on a ride (player.ts MAX_PACE), as setMotion's number. */
export const MOTION_MAX = 4.5;

/** A ground speed (m/s) as setMotion's number. */
export function motionOf(speed: number): number {
  if (!(speed >= 0.05)) return 0;
  return speed <= WALK_CYCLE ? speed / WALK_CYCLE : Math.min(MOTION_MAX, 1 + (speed - WALK_CYCLE) / (RUN_CYCLE - WALK_CYCLE));
}

/** setMotion's number as the ground speed it means (m/s). */
export function speedOf(motion: number): number {
  return motion <= 1 ? motion * WALK_CYCLE : WALK_CYCLE + (motion - 1) * (RUN_CYCLE - WALK_CYCLE);
}

/** A part of the body a piece is shown on: a watch's wrist, the face (shades, a grill), a chain's chest, a hat's crown, the hand that holds. */
export type BodyPart = 'wrist' | 'face' | 'chest' | 'crown' | 'hand';

export interface CharacterFactory {
  create(look: Look, name: string): Character;
}

// --- added by the world module (additive) ------------------------------------------------------

/** The cashier counter: game-less, so it isn't a Station; using it fires World.onCashier. */
export interface CashierPoint {
  id: 'cashier';
  /** A marker at the middle of the counter's front (floor level, facing the player). */
  anchor: THREE.Object3D;
  /** Where a player stands to use it (floor level). */
  position: THREE.Vector3;
}

export interface CharacterFactoryExt extends CharacterFactory {
  /** Resolves once the model for this look is loaded (create() never waits; it fills in when ready). */
  load(look: Look): Promise<void>;
}

/** What createWorld() returns; see client/src/world/README.md. */
export interface World {
  stations: (Station & { name: string; limits: string; footprint: { width: number; depth: number } })[];
  cashier: CashierPoint;
  characterFactory: CharacterFactoryExt;
  player: {
    character: Character;
    /** Live position (floor level); read it, don't write it. */
    position: THREE.Vector3;
    /** Hand the keyboard and camera to someone else (a panel, a table) and back. */
    setEnabled(on: boolean): void;
    /** For presence, every frame: floor position, facing (Object3D.rotation.y; PI faces -z) and whether walking. */
    state(): { x: number; z: number; yaw: number; moving: boolean };
    /** Put the player somewhere (the server's spawn in the first hello). The camera snaps behind. */
    teleport(x: number, z: number, yaw: number): void;
  };
  /** The player pressed E at a station; the camera is already flying to its play pose. */
  onEnter(cb: (station: Station) => void): () => void;
  /** The player pressed E at the cashier. */
  onCashier(cb: () => void): () => void;
  /** Leave the table: the camera flies back and walking resumes. */
  exitTable(): Promise<void>;
  setQuality(q: 'high' | 'low'): void;
  update(dt: number): void;
  dispose(): void;
}
