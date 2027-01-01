// v1.1: the apartment's card table is a real Hold'em table: the game's own model, standing where the
// card table does (moved or not). 2.2: every apartment has one, and there is one game at it: whoever
// is over sits down at that (POST tables/home), or starts it. The house's table has the casino's own
// green cloth; the one from Maison Home a midnight blue one and an oxblood rail. Built once and kept; in any other apartment, or out of the apartments,
// it's put far out of reach and hidden (the jail's tables are stations the same way: law/jail.ts).

import * as THREE from 'three';
import { chairSpots, floorFelt } from '../../games/holdem/table.ts';
import { variantOf } from '../../../../shared/src/games/catalog.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { Box, Collider } from '../collision.ts';
import { looseStation, type WorldStation } from '../stations.ts';
import type { SlotPlace } from './plan.ts';

/** The station's id: the floor hears you're sitting at it like any other. */
export const HOME_POKER = 'apt-poker';

/** Where it waits when it isn't in the apartment you're in: nowhere anyone walks. */
const AWAY = 1e5;

/** The better table: its cloth, its rail (over the rail's own dark leather, so well above 1). */
const CLOTH = '#14305c';
const RAIL = new THREE.Color(3.4, 0.62, 0.62);

export class HomePoker {
  readonly station: WorldStation;
  private solid: Box | null = null;
  private readonly high: boolean;
  /** The house's own materials, and the better table's. */
  private readonly looks = new Map<THREE.Mesh, { house: THREE.Material; poker: THREE.Material }>();
  private style = 'house';
  private at: SlotPlace | null = null;

  constructor(
    parent: THREE.Object3D,
    quality: Quality,
    private readonly col: Collider,
  ) {
    this.high = quality === 'high';
    this.station = looseStation({ id: HOME_POKER, game: 'holdem', variant: variantOf('holdem', null), name: 'Poker', limits: 'With whoever is over', x: AWAY, z: AWAY, parent, quality });
    this.station.anchor.visible = false;
    // (its chairs' seats, as the casino's are measured: whoever is at it sits on one)
    this.station.seatTops = chairSpots().map(() => 0.48);
  }

  /** 2.2: the house's table, or the better one. */
  dress(style: string): void {
    if (style === this.style) return;
    this.style = style;
    const fine = style === 'poker';
    if (!this.looks.size)
      this.station.model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.name === 'holdem-felt') this.looks.set(m, { house: m.material as THREE.Material, poker: floorFelt(this.high, CLOTH) });
        if (m.name === 'holdem-rail') {
          const oxblood = (m.material as THREE.MeshStandardMaterial).clone();
          oxblood.color.copy(RAIL);
          this.looks.set(m, { house: m.material as THREE.Material, poker: oxblood });
        }
      });
    for (const [m, l] of this.looks) m.material = fine ? l.poker : l.house;
    // (the cloth the game lays over it once you sit: games/holdem/view.ts)
    if (fine) this.station.anchor.userData.cloth = CLOTH;
    else delete this.station.anchor.userData.cloth;
  }

  /** Stand it at `at` (the card table's place), or take it out of sight and out of reach (null). */
  set(at: SlotPlace | null): void {
    if (at === this.at || (at && this.at && at.x === this.at.x && at.z === this.at.z && at.yaw === this.at.yaw)) return;
    this.at = at;
    if (this.solid) this.col.remove(this.solid);
    this.solid = null;
    const s = this.station;
    s.anchor.visible = !!at;
    if (!at) {
      s.anchor.position.set(AWAY, 0, AWAY);
      return;
    }
    s.anchor.position.set(at.x, 0, at.z);
    s.anchor.rotation.y = at.yaw;
    s.yaw = at.yaw;
    s.anchor.updateMatrixWorld(true);
    this.solid = this.col.box(at.x, at.z, s.footprint.width, s.footprint.depth, at.yaw, 1.0, { cam: false });
  }
}
