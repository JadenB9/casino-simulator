// The boutique, the valet's showroom and the dressing room made ready while you walk about, so the
// first time one of them opens is like every other (render/apart.ts has why it wasn't).

import * as THREE from 'three';
import type { Look } from '../../../shared/src/look.ts';
import { CARS } from '../../../shared/src/items.ts';
import { warmApart } from '../render/apart.ts';
import { breath } from '../render/slices.ts';
import type { CharacterFactory } from '../world/contract.ts';
import type { CarMaterials } from '../world/cars/materials.ts';
import { loadCar } from '../world/cars/models.ts';
import { studioSample } from '../world/cars/studio.ts';
import { carPicture } from './cars/art.ts';
import { dressingRoom } from './editor/stage.ts';
import { showroomSample } from './shop/showroom.ts';

export interface RoomsDeps {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  characters: CharacterFactory;
  /** One of everything to wear (world.wardrobe). */
  wardrobe: THREE.Group | null;
  cars: CarMaterials;
  look: Look;
}

/** A page told to spare the network fetches nothing ahead. */
export const sparing = (): boolean => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

export async function warmRooms(d: RoomsDeps): Promise<void> {
  // the boutique first: you, in everything there is, have the most shaders by far, and the dressing
  // room has the same
  const you = d.characters.create(d.look, '');
  const shop = showroomSample(you.root);
  if (d.wardrobe) shop.group.add(d.wardrobe);
  await warmApart(shop.group);
  d.wardrobe?.removeFromParent();
  shop.dispose();
  you.dispose();
  await breath();

  const dressing = dressingRoom(new THREE.Vector3());
  await warmApart(dressing.group);
  dressing.dispose();
  await breath();

  // (the car the valet shows first, whole, and everybody's pictures)
  const first = CARS[0]!.id;
  if (!sparing()) await loadCar(first);
  const studio = studioSample(first, d.cars, d.renderer, d.scene.environment);
  await warmApart(studio.group);
  studio.dispose();
  if (sparing()) return;
  for (const c of CARS) {
    const img = carPicture(c.id);
    img.loading = 'eager';
    await img.decode().catch(() => {});
  }
}
