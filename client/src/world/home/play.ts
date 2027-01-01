// 2.2: what there is to play in an apartment, for its owner and whoever is over: the billiard table and
// the arcade's machines are the floors' own (world/play/), stood where the flat's pieces are and made
// again when those change; the rest is in things.ts. Each is a station of the apartment's
// (`apt:12:table`), so two apartments' games never meet.

import type * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { PlayEvent } from '../../../../shared/src/play/protocol.ts';
import type { Machine } from '../../../../shared/src/play/arcade.ts';
import type { Spot } from '../interact.ts';
import { Arcade, buildMachines, type Cab } from '../play/arcade/index.ts';
import { Billiards } from '../play/billiards/index.ts';
import type { Game, Placed, PlayHost } from '../play/index.ts';
import type { Furnished } from './furnish.ts';
import { HomeThings } from './things.ts';

const ID: Record<Machine, string> = { runner: 'cab', pinball: 'pin', hoops: 'hoop', air: 'air' };

export class HomePlay implements Game {
  private readonly things: HomeThings;
  private pool: { key: string; game: Game } | null = null;
  private arcade: { key: string; game: Game } | null = null;

  constructor(
    private readonly host: PlayHost,
    private readonly parent: THREE.Object3D,
  ) {
    this.things = new HomeThings(host);
  }

  private *all(): Iterable<Game> {
    yield this.things;
    if (this.pool) yield this.pool.game;
    if (this.arcade) yield this.arcade.game;
  }

  /** The flat as it stands now: what changed of its games is made again, and how they stand asked for. */
  furnish(apt: number, flat: Furnished, quality: Quality): void {
    this.things.furnish(apt, flat);
    const t = flat.stands.get('games')?.at;
    const cabs: Cab[] = flat.cabs().map(([, c]) => ({ ...c, at: `apt:${apt}:${ID[c.g]}` }));
    const pool = this.remake(this.pool, t ? `${apt}|${quality}|${t.x}|${t.z}|${t.yaw}` : '', () => new Billiards(this.host, this.parent, [{ at: `apt:${apt}:table`, x: t!.x, z: t!.z, long: Math.abs(Math.sin(t!.yaw)) > 0.7 ? 'z' : 'x' }], quality));
    // (the machines themselves are the flat's: here only their faces are needed)
    const arcade = this.remake(this.arcade, cabs.length ? `${quality}|${JSON.stringify(cabs)}` : '', () => new Arcade(this.host, this.parent, cabs, buildMachines(() => {}, cabs, quality === 'high'), quality));
    const fresh = pool !== this.pool || arcade !== this.arcade;
    this.pool = pool;
    this.arcade = arcade;
    if (fresh) this.host.again();
  }

  private remake(was: { key: string; game: Game } | null, key: string, make: () => Game): { key: string; game: Game } | null {
    if ((was?.key ?? '') === key) return was;
    this.drop(was);
    return key ? { key, game: make() } : null;
  }
  private drop(g: { game: Game } | null): void {
    if (!g) return;
    if (this.host.busy === g.game) g.game.quit?.();
    g.game.dispose?.();
  }

  fits(at: string): boolean {
    return at.startsWith('apt:');
  }
  on(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    for (const g of this.all()) if (g.fits(at)) g.on(at, id, ev, s);
  }
  set(at: string, s: unknown | null): void {
    for (const g of this.all()) if (g.fits(at)) g.set(at, s);
  }
  spots(p: THREE.Vector3): Spot[] {
    return [...this.all()].flatMap((g) => g.spots?.(p) ?? []);
  }
  update(dt: number, now: number): void {
    for (const g of this.all()) g.update(dt, now);
  }
  placed(id: number): Placed | null {
    for (const g of this.all()) {
      const p = g.placed?.(id);
      if (p) return p;
    }
    return null;
  }
  left(): void {
    for (const g of this.all()) g.left?.();
    this.drop(this.pool);
    this.drop(this.arcade);
    this.pool = this.arcade = null;
  }
  dispose(): void {
    this.left();
    this.things.dispose();
  }
}
