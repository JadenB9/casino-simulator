// What the floor will need sooner or later, made ready with it. What people can put on changes the
// shader they're drawn with: hair tucked under a hat, lips parted over a grill, each kind of cloth
// the boutique sells, its stones and metals, a board to ride. Left to the first one who walked in
// wearing it, the whole floor stood still for a third of a second while that shader was made; and
// so it did at the first table you sat down at and the first gun drawn. So one of everything is
// made ready with the floor, and kept, out of sight: as long as a material holds a shader it stays.

import * as THREE from 'three';
import { SHOP_ITEMS, type ItemKind } from '../../../../shared/src/items.ts';
import type { Look } from '../../../../shared/src/look.ts';
import { serverNow } from '../../net/clock.ts';
import type { Characters, Person, Template } from '../characters.ts';
import { Die } from '../../table/dice.ts';
import { Felt } from '../../table/felt.ts';
import { weaveFor } from '../../games/holdem/art.ts';
import { GUNS } from '../../../../shared/src/arms.ts';
import { gunModel } from '../arms/models.ts';
import { sparksFor } from '../consumables/particles.ts';
import { Wearables } from '../wearables.ts';
import { makeTints, personMaterial } from './materials.ts';

export interface Wardrobe {
  /** Everything there is to compile (never drawn: it's taken out of the scene again). */
  readonly group: THREE.Group;
  dispose(): void;
}

const ids = (kind: ItemKind) => SHOP_ITEMS.filter((i) => i.kind === kind).map((i) => i.id);

/** One of everything to wear, on `look`'s own body (its model is loaded), put in the scene to be made ready. */
export function wardrobe(characters: Characters, look: Look, tpl: Template, scene: THREE.Scene): Wardrobe {
  const group = new THREE.Group();
  group.name = 'wardrobe';
  const bare: Look = { ...look, clothes: undefined, hat: undefined, grill: undefined, chain: undefined, watch: undefined, shades: undefined, ride: undefined, held: undefined };
  const wear = new Wearables();
  const tints = makeTints();
  const made = new Map<string, THREE.Material>();
  const shape = new THREE.Skeleton([]);
  const hang = (part: 'body' | 'head', worn: Partial<Look>) => {
    const patches = wear.cut({ ...bare, ...worn }, tpl)[part];
    const key = `${part}|${patches.map((p) => p.key).join('|')}`;
    if (made.has(key)) return;
    const mat = personMaterial(part, tpl[part], characters.level, tints, patches);
    made.set(key, mat);
    const m = new THREE.SkinnedMesh(tpl.geometry, mat);
    m.skeleton = shape;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  const [hat] = ids('hat');
  const [grill] = ids('grill');
  for (const worn of [{}, { hat }, { grill }, { hat, grill }]) hang('head', worn);
  for (const clothes of [undefined, ...ids('clothes')]) hang('body', { clothes });
  // the stones, the metals, the lenses and the boards, on somebody
  const people: Person[] = ids('ride').map((ride, i) => characters.create({ ...bare, ride, ...(i ? {} : { chain: ids('chain').at(-1), watch: 'iced-watch', shades: 'diamond-shades', grill, hat }) }, '', { blob: false, staff: true }));
  // (in somebody's hand: a beer's brown glass and its bubbles, a cake's candles, what's spilled)
  const until = serverNow() + 600_000;
  for (const item of ['beer', 'birthday-cake']) people.push(characters.create({ ...bare, held: { item, order: `wardrobe-${item}`, until } }, '', { blob: false, staff: true }));
  for (const p of people) group.add(p.root);
  // (the cloth you sit down at and the dice on it, a gun)
  const cloth = () => new Felt({ width: 0.02, depth: 0.02, color: '#14563b', resolution: 2000, paint: () => {}, regions: [] }).mesh;
  const woven = cloth();
  (woven.material as THREE.MeshStandardMaterial).bumpMap = weaveFor(1, 1);
  const gun = gunModel(GUNS[0]!, characters.level === 'low');
  group.add(cloth(), woven, new Die(), gun);
  scene.add(group);
  sparksFor(scene);
  return {
    group,
    dispose() {
      for (const p of people) p.dispose();
      for (const m of made.values()) m.dispose();
    },
  };
}
