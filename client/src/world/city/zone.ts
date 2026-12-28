// What building a zone (ground.ts, roof.ts) hands back to the city (index.ts).

import type * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import type { Seatable } from '../life-points.ts';
import type { Bank } from './bank.ts';
import type { RoadCar, Traffic } from './parking.ts';
import type { StreetLamps } from './lamps.ts';

export interface ZoneBuild {
  id: ZoneId;
  group: THREE.Group;
  bank: Bank;
  /** Places to sit (sit-anywhere). */
  seats: Seatable[];
  /** Resolves when the props (palms, sofas, chandeliers) have loaded. */
  ready: Promise<unknown>;
  /** Fetch what only this zone wears (street/: pictures, pieces); the city waits for it behind the dark. */
  load?(renderer: THREE.WebGLRenderer): Promise<void>;
  /** You came into this zone: its lamps are the ones that light (street/lamplight.ts). */
  enter?(): void;
  /** Take what its wet ground and windows mirror, with `take` (from a point, how far it sees). */
  mirror?(take: (at: THREE.Vector3, far: number) => THREE.WebGLRenderTarget): void;
  /** Which light a point is in: under a roof ('inside') or the sky's ('outside'). */
  light(x: number, z: number): 'inside' | 'outside';
  /** The ceiling over a point, if something hangs over it (m), else null. */
  ceilingAt(x: number, z: number): number | null;
  /**
   * Every frame while you're in this zone: the people in it, and whether to keep things calm; v7:
   * the walker a car can knock down (null: driving, riding, held) and the driven cars on the road.
   */
  update(dt: number, people: { x: number; z: number }[], calm: boolean, me?: { x: number; z: number } | null, cars?: readonly RoadCar[], eye?: { x: number; z: number }): void;
  /** v7: the ground floor's traffic (loop.ts), for the driving and the knocks. */
  traffic?: Traffic;
  /** 1.3: the ground floor's street lamps (lamps.ts), for the look scripts. */
  lamps?: StreetLamps;
  /** The apartment (High): capture what its polished things mirror, if that has changed. Between frames. */
  shine?(renderer: THREE.WebGLRenderer): void;
  setQuality(q: Quality): void;
  dispose(): void;
}
