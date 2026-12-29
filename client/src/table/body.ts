// What a gaming table stands on: the furniture pack's own table under each game's felt (world/pieces.ts,
// modelled in scripts/furniture/gaming.mjs), its armrest, cup holders, apron and base in one. Where the
// pack isn't there (a game's dev page, a unit test) a plain wooden block of the same outline stands in.

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import { pieceGroup } from '../world/pieces.ts';
import { wood } from './surfaces.ts';

export interface PlainBody {
  /** The top's outline, seen from above (x across, z toward the players). */
  outline: readonly (readonly [number, number])[];
  /** The top's height, and how deep the block goes down from it. */
  top: number;
  depth: number;
  /** An opening through it (the craps tub's). */
  hole?: readonly (readonly [number, number])[];
}

/** The pack's table by name, or the plain block. */
export function tableBody(name: string, quality: Quality, plain: () => PlainBody): THREE.Group {
  const made = pieceGroup(name, quality);
  if (made) return made;
  const { outline, top, depth, hole } = plain();
  const flat = (o: PlainBody['outline']) => o.map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(flat(outline));
  if (hole) shape.holes.push(new THREE.Path(flat(hole)));
  const g = new THREE.Group();
  g.name = name;
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), wood('#4a2815'));
  body.rotation.x = -Math.PI / 2;
  // (its top 3 mm under the felt, clear of it: world/zfight.ts)
  body.position.y = top - depth - 0.003;
  g.add(body);
  return g;
}

/** A half-moon's outline: an arc about (0, cz), rx by rz, cut straight at z = back. */
export function moonOutline(rx: number, rz: number, cz: number, back: number): [number, number][] {
  const half = Math.acos(THREE.MathUtils.clamp((back - cz) / rz, -1, 1));
  return Array.from({ length: 49 }, (_, i) => {
    const a = -half + (2 * half * i) / 48;
    return [Math.sin(a) * rx, cz + Math.cos(a) * rz];
  });
}

/** A rectangle's outline, w by d about the middle. */
export function boxOutline(w: number, d: number): [number, number][] {
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
}
