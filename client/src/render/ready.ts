import type * as THREE from 'three';
import { breath, firstUse } from './slices.ts';
import { uploadPictures } from './upload.ts';

let card: { renderer: THREE.WebGLRenderer; camera: THREE.Camera; scene: THREE.Scene } | null = null;

/** The renderer that draws the floor, for things that come in while it runs (`makeReady`). */
export function drawnBy(c: typeof card): void {
  card = c;
}

/**
 * Something that arrives while the game runs (a shop's furniture, a gun off the wall): its shaders
 * made and its pictures on the graphics card before it's put in the scene, so the frame it first
 * shows in is no longer than any other. Put straight in, a shop window held the street up for a
 * second and a half as you drove past it.
 */
export async function makeReady(o: THREE.Object3D): Promise<void> {
  if (!card) return;
  const { renderer, camera, scene } = card;
  try {
    await Promise.all([renderer.compileAsync(o, camera, scene), uploadPictures(renderer, o, true)]);
    await firstUse(renderer, true);
  } catch {
    /* when it's first drawn, then */
  }
  await breath();
}
