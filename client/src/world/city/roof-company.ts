// 2.2.1: who's up on the sky terrace, so it's never empty: a couple at a café table, one by the fire
// with a glass, one at the rail watching the sun go (Low has the couple); and the coin telescope on
// the prow, which shows you the city. They keep places of their own and never take one of yours.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { Look } from '../../../../shared/src/look.ts';
import type { Person } from '../characters.ts';
import type { Spot } from '../interact.ts';
import type { Game, PlayHost } from '../play/index.ts';
import { Scope } from '../play/scope.ts';
import { ROOF } from './plan.ts';
import { SCOPE, TABLES, chairAt } from './roof-garden.ts';

interface Guest {
  look: Look;
  at: { x: number; z: number; yaw: number; top?: number };
  /** Who they turn to now and then (their place in the list). */
  to?: number;
}

const drink = (item: string, k: number) => ({ item, order: `roof-${k}`, until: Number.MAX_SAFE_INTEGER });

/** The couple's table: the first. */
const PAIR = 0;
const GUESTS: readonly Guest[] = [
  { look: { v: 1, body: 'f', outfit: 'dress', skin: 2, hair: '#3a2014', top: '#8a1f3a', bottom: '#8a1f3a', shoes: '#1c1418', height: 1.0 }, at: chairAt(TABLES[PAIR]!, 0), to: 1 },
  { look: { v: 1, body: 'm', outfit: 'smart', skin: 4, hair: '#17110d', top: '#e6e2d8', bottom: '#27344a', shoes: '#3a2618', height: 1.02 }, at: chairAt(TABLES[PAIR]!, 1), to: 0 },
  { look: { v: 1, body: 'f', outfit: 'smart', skin: 5, hair: '#120d0b', top: '#2f6f78', bottom: '#1d2330', shoes: '#d8cdb8', height: 0.98, held: drink('red-wine', 2) }, at: { x: -133.88, z: 6.65, yaw: Math.PI, top: 0.375 } },
  { look: { v: 1, body: 'm', outfit: 'suit', skin: 1, hair: '#6a4a30', top: '#3c4a5e', bottom: '#3c4a5e', shoes: '#2a1c12', held: drink('whiskey', 3) }, at: { x: ROOF.deck.x0 + 0.85, z: 2.0, yaw: -Math.PI / 2 - 0.25 } },
];

/** The seats they have. */
export const TAKEN: ReadonlySet<string> = new Set([`roof.cafe.${PAIR + 1}.1`, `roof.cafe.${PAIR + 1}.2`, 'roof.sofa.2b.1']);

export class RoofGuests implements Game {
  private readonly people: { g: Guest; p: Person; turn: number }[];
  private readonly head = new THREE.Vector3();

  constructor(host: PlayHost, group: THREE.Group, quality: Quality) {
    this.people = GUESTS.slice(0, quality === 'high' ? 4 : 2).map((g, i) => {
      const p = host.characters.create(g.look, '') as Person;
      p.showTag?.(false);
      p.root.position.set(g.at.x, 0, g.at.z);
      p.root.rotation.y = g.at.yaw;
      group.add(p.root);
      return { g, p, turn: 2 + i * 1.7 };
    });
  }

  fits(): boolean {
    return false;
  }
  on(): void {}
  set(): void {}

  update(dt: number): void {
    for (const s of this.people) {
      const { g, p } = s;
      if (g.at.top !== undefined) p.sit(g.at.top);
      p.setMotion(0);
      // they look at each other, and out over the city between times
      const to = g.to === undefined ? undefined : this.people[g.to];
      if (to) {
        s.turn -= dt;
        if (s.turn < -3.2) s.turn = 4 + Math.random() * 5;
        p.lookAt(s.turn > 0 ? this.head.copy(to.p.root.position).setY(1.18) : null);
      }
      p.update(dt);
    }
  }

  dispose(): void {
    for (const { p } of this.people) {
      p.root.removeFromParent();
      p.dispose();
    }
  }
}

/** The coin telescope (no coin needed). */
export class RoofScope implements Game {
  private scope: Scope | null = null;
  constructor(private readonly host: PlayHost) {}

  fits(): boolean {
    return false;
  }
  on(): void {}
  set(): void {}

  spots(p: THREE.Vector3): Spot[] {
    const d = Math.hypot(p.x - SCOPE.stand, p.z - SCOPE.z);
    return d > 1.3 ? [] : [{ key: 'roof:scope', x: SCOPE.x, z: SCOPE.z, d: d * 0.5, label: 'Look through the telescope', use: () => this.look() }];
  }

  private look(): void {
    if (this.scope) return;
    this.host.stand({ x: SCOPE.stand, y: 0, z: SCOPE.z, yaw: -Math.PI / 2 });
    // (past the rail, so neither it nor the glass is in the way; it starts on the skyline north of the
    // sun and doesn't turn back onto the deck)
    const west = -Math.PI / 2;
    this.scope = new Scope(this.host, this, new THREE.Vector3(ROOF.deck.x0 - 0.2, SCOPE.eye, SCOPE.z), west - 1.0, () => this.quit(), [west - 1.35, west + 1.35], -0.6, -0.04);
  }

  update(dt: number): void {
    this.scope?.update(dt);
  }
  quit(): void {
    this.scope?.close();
    this.scope = null;
  }
  left(): void {
    this.quit();
  }
  dispose(): void {
    this.quit();
  }
}
