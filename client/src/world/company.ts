// 2.0: whoever sits at your table with you, bots and players, drawn on their stools while you play.
// The floor's own crowd (remote-players.ts) leaves your table out, since it only knows that someone
// is at it, not in which seat; the table's members say that. A newcomer walks the last steps up to
// their stool and sits down on it, and someone leaving gets up and walks off.

import type * as THREE from 'three';
import type { Look } from '../../../shared/src/look.ts';
import { REGULARS } from '../../../shared/src/bots/who.ts';
import { motionOf, type Character, type CharacterFactory } from './contract.ts';
import type { SeatPose } from './remote-players.ts';

/** How far behind the stool a newcomer starts, and someone leaving is let go of (m). */
const STEPS_M = 2.6;
const WALK_MPS = 1.35;
/** Getting up takes this long before they turn and go (s). */
const RISE_S = 0.55;
/** Anyone whose head is this near the camera (m) would be all you see. */
const TOO_NEAR_M = 0.62;
/** How high a head is over the floor, sitting and standing (m): a table seen from above has people right under it. */
const HEAD_SITTING_M = 1.3;
const HEAD_STANDING_M = 1.62;
/** A body for what it hides: this wide either side (m), from the lap to the top of the head. */
const BODY_M = 0.21;
const LAP_M = 0.75;
/** How often it is worked out who is in the way (s). */
const LOOK_EVERY_S = 0.25;

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Does someone sitting (or standing) at `at` hide any of these points from the eye? */
export function hides(eye: Point, at: Point, headY: number, points: readonly Point[]): boolean {
  for (const p of points) {
    const dx = p.x - eye.x;
    const dz = p.z - eye.z;
    const flat = dx * dx + dz * dz;
    // where the line of sight passes nearest to them, seen from above
    const t = flat > 1e-6 ? Math.min(1, Math.max(0, ((at.x - eye.x) * dx + (at.z - eye.z) * dz) / flat)) : 0;
    if (Math.hypot(eye.x + dx * t - at.x, eye.z + dz * t - at.z) > BODY_M) continue;
    const y = eye.y + (p.y - eye.y) * t;
    if (y > at.y + LAP_M && y < at.y + headY + 0.14) return true;
  }
  return false;
}

/** Hold'em's own five (shared/src/games/holdem/engine.ts BOT_NAMES) have names and no looks: they borrow a regular's. */
const WOMEN = new Set(['Nora', 'Mabel', 'Priya', 'Lu', 'Rosa', 'June', 'Ines', 'Tess', 'Coco']);
export function lookOf(name: string): Look {
  const f = REGULARS.filter((r) => r.look.body === (WOMEN.has(name) ? 'f' : 'm'));
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return f[h % f.length]!.look;
}

export interface Companion {
  id: number;
  name: string;
  look: Look;
  seat: number;
}

interface Sat {
  ch: Character;
  pose: SeatPose;
  /** Metres still to walk to the stool (0: on it). */
  away: number;
  /** Getting up and going: seconds since they started. */
  going: number | null;
  sitting: boolean;
  /** Between you and the board: left out, their chips and name tell they're there. */
  hiding: boolean;
}

export interface CompanyOptions {
  factory: CharacterFactory;
  parent: THREE.Object3D;
  /** Where a seat at the table you're at is, in world space. */
  seatOf(seat: number): SeatPose | null;
  eye(): Point;
  /** What must stay in view: the board's own points (table/fit.ts keyPoints). */
  board?(): readonly Point[];
}

export class TableCompany {
  private readonly here = new Map<string, Sat>();
  private first = true;
  private lookIn = 0;

  constructor(private readonly opts: CompanyOptions) {}

  get size(): number {
    return this.here.size;
  }

  /** Who sits where now (you left out). */
  set(list: readonly Companion[]): void {
    const want = new Map(list.map((c) => [`${c.id}:${c.seat}`, c]));
    for (const [key, s] of this.here) if (!want.has(key) && s.going === null) s.going = 0;
    for (const [key, c] of want) {
      const was = this.here.get(key);
      if (was) {
        was.going = null;
        continue;
      }
      const pose = this.opts.seatOf(c.seat);
      if (!pose) continue;
      // (no name over the head: the table shows it at their place)
      const ch = this.opts.factory.create(c.look, '');
      this.opts.parent.add(ch.root);
      // everyone who was here before you is already sitting
      const s: Sat = { ch, pose, away: this.first ? 0 : STEPS_M, going: null, sitting: false, hiding: false };
      if (this.first) this.sit(s, false);
      this.here.set(key, s);
    }
    this.first = false;
  }

  update(dt: number): void {
    const eye = this.opts.eye();
    const board = this.here.size && (this.lookIn -= dt) <= 0 ? this.opts.board?.() : undefined;
    if (board) this.lookIn = LOOK_EVERY_S;
    for (const [key, s] of this.here) {
      let motion = 0;
      let turn = 0;
      if (s.going !== null) {
        if (s.sitting) {
          s.ch.sit?.(null, true);
          s.sitting = false;
        }
        s.going += dt;
        if (s.going > RISE_S) {
          s.away += dt * WALK_MPS;
          motion = motionOf(WALK_MPS);
          turn = Math.PI;
          if (s.away >= STEPS_M) {
            this.drop(key, s);
            continue;
          }
        }
      } else if (s.away > 0) {
        s.away = Math.max(0, s.away - dt * WALK_MPS);
        motion = s.away > 0 ? motionOf(WALK_MPS) : 0;
        if (s.away === 0) this.sit(s, true);
      } else if (!s.sitting) this.sit(s, true);
      const { x, z, yaw } = s.pose;
      const root = s.ch.root;
      root.position.set(x - Math.sin(yaw) * s.away, s.away > 0 ? 0 : (s.pose.y ?? 0), z - Math.cos(yaw) * s.away);
      root.rotation.y = yaw + turn;
      s.ch.setMotion(motion);
      const head = root.position.y + (s.sitting && s.pose.sit !== null ? HEAD_SITTING_M : HEAD_STANDING_M);
      if (board) s.hiding = hides(eye, root.position, head - root.position.y, board);
      root.visible = !s.hiding && Math.hypot(root.position.x - eye.x, head - eye.y, root.position.z - eye.z) > TOO_NEAR_M;
      if (root.visible) s.ch.update(dt);
    }
  }

  dispose(): void {
    for (const [key, s] of this.here) this.drop(key, s);
  }

  private sit(s: Sat, slowly: boolean): void {
    s.sitting = true;
    s.ch.sit?.(s.pose.sit ?? null, slowly);
  }

  private drop(key: string, s: Sat): void {
    s.ch.root.removeFromParent();
    s.ch.dispose();
    this.here.delete(key);
  }
}
