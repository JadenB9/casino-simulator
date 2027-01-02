// Long work cut up so the game keeps moving: a floor of the building takes a quarter of a second to
// put together and a hundred shaders take as long to look through, and done in one go either is a
// freeze anyone notices. Here it's done a few milliseconds a frame.

import type * as THREE from 'three';

/** How much of a frame such work may take before the next one is drawn (ms). */
export const SLICE_MS = 7;

/** Something put together step by step: it yields where it may be left for a frame. */
export type Making<T> = Generator<void, T, void>;

/** All of it, now. */
export function atOnce<T>(making: Making<T>): T {
  for (;;) {
    const s = making.next();
    if (s.done) return s.value;
  }
}

/** The next frame (or soon, in a tab nobody is looking at: it isn't drawn). */
export function breath(): Promise<void> {
  return new Promise((done) => {
    const late = setTimeout(done, 120);
    requestAnimationFrame(() => {
      clearTimeout(late);
      done();
    });
  });
}

interface Program {
  getUniforms(): unknown;
  isReady(): boolean;
}

const seen = new WeakSet<object>();

/**
 * A linked shader is looked through the first time something is drawn with it (its uniforms, its
 * attributes: a few ms each, the graphics process waited for every time). This does it beforehand
 * for every one that's been made, `gentle`: a slice a frame, or else as fast as the page allows. One
 * that's still being made is left to whoever asked for it: looking would wait for it.
 */
export async function firstUse(renderer: THREE.WebGLRenderer, gentle: boolean): Promise<void> {
  const list = (renderer.info.programs ?? []).filter((p) => !seen.has(p)) as unknown as (Program & object)[];
  let t = performance.now();
  for (const p of list) {
    if (!p.isReady()) continue;
    seen.add(p);
    p.getUniforms();
    if (performance.now() - t < (gentle ? SLICE_MS : 40)) continue;
    await (gentle ? breath() : new Promise((r) => setTimeout(r)));
    t = performance.now();
  }
}
