// A guard or an inmate knocked off their feet. Their rounds are clockwork (a function of the time,
// the same for everyone), and they used to slide on along them flat on their backs: here they stay
// where they fell until they're up, then walk a little quicker until they've caught their round up.

import { FALL_S } from '../falls.ts';

/** How much faster than the round they go to catch it up (m/s). */
const CATCH_UP = 1.5;

export interface Drawn {
  x: number;
  z: number;
  yaw: number;
  /** Down, or still on the way back onto the round. */
  off: boolean;
}

export class Downed {
  private left = 0;
  private dx = 0;
  private dz = 0;
  private yaw = 0;
  private x = 0;
  private z = 0;

  /** Down, here, facing this way. */
  knock(x: number, z: number, yaw: number): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.left = FALL_S;
  }

  /** Where to draw them this frame, given where their round has them. */
  place(dt: number, x: number, z: number, yaw: number): Drawn {
    if (this.left > 0) {
      this.left -= dt;
      this.dx = this.x - x;
      this.dz = this.z - z;
      return { x: this.x, z: this.z, yaw: this.yaw, off: true };
    }
    const far = Math.hypot(this.dx, this.dz);
    if (far === 0) return { x, z, yaw, off: false };
    const k = Math.max(0, 1 - (CATCH_UP * dt) / far);
    // (a round that has gone right away from them, to another part of the building: just go)
    if (k < 0.001 || far > 12) this.dx = this.dz = 0;
    else {
      this.dx *= k;
      this.dz *= k;
    }
    return { x: x + this.dx, z: z + this.dz, yaw: far > 0.35 ? Math.atan2(-this.dx, -this.dz) : yaw, off: true };
  }
}
