import type * as THREE from 'three';
import { breath, SLICE_MS } from './slices.ts';

/** How long a stretch of it may hold up the page (ms): the loading bar goes on moving in between. */
const STRETCH_MS = 24;

/**
 * Put every picture under `root` on the graphics card now, rather than all at once in the first
 * frame: behind the loading screen in long stretches, `gentle`ly (the game running) a few a frame.
 */
export async function uploadPictures(renderer: THREE.WebGLRenderer, root: THREE.Object3D, gentle = false): Promise<void> {
  const all = new Set<THREE.Texture>();
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) mats.add(x);
  });
  const take = (v: unknown) => {
    const t = v as THREE.Texture | null | undefined;
    // (a picture still on its way has nothing to send; what was drawn here is there already)
    if (t?.isTexture && !t.isRenderTargetTexture && t.version > 0 && t.image) all.add(t);
  };
  for (const m of mats) {
    for (const v of Object.values(m)) take(v);
    for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) take(u?.value);
  }
  let t = performance.now();
  for (const x of all) {
    renderer.initTexture(x);
    if (performance.now() - t < (gentle ? SLICE_MS : STRETCH_MS)) continue;
    await (gentle ? breath() : new Promise((r) => setTimeout(r)));
    t = performance.now();
  }
}
