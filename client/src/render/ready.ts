import type * as THREE from 'three';
import { SLICE_MS, breath, firstUse } from './slices.ts';
import { uploadPictures } from './upload.ts';

export let card: { renderer: THREE.WebGLRenderer; camera: THREE.Camera; scene: THREE.Scene } | null = null;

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

/** The thing by itself, without what hangs from it. */
export function alone<T>(o: THREE.Object3D, fn: () => T): T {
  const own = o.children;
  o.children = [];
  try {
    return fn();
  } finally {
    o.children = own;
  }
}

/**
 * The shaders of all these things, made beforehand while the game runs: one new one at a time. The
 * graphics card's own thread has the frames to draw as well, and asked for a room's worth at once it
 * kept the page waiting for most of a second. Once somebody is waiting (`hurry`), all at once.
 */
export async function shadersAhead(r: THREE.WebGLRenderer, all: readonly THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene, hurry = (): boolean => false): Promise<void> {
  const rest: Promise<unknown>[] = [];
  let t = performance.now();
  for (const o of all) {
    const had = r.info.programs?.length;
    const made = alone(o, () => r.compileAsync(o, camera, scene));
    const fresh = r.info.programs?.length !== had;
    if (fresh && hurry()) rest.push(made);
    else if (fresh) {
      await made;
      await firstUse(r, true);
    }
    if ((!fresh || hurry()) && performance.now() - t < SLICE_MS) continue;
    await breath();
    t = performance.now();
  }
  await Promise.all(rest);
  await firstUse(r, true);
}
