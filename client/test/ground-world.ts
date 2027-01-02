// The real ground floor for the tests: everything solid on it as the game builds it (city/ground.ts
// with its streets, stores, lamps and parked cars, the jail's and the garage's walls), and its
// traffic. Node has no canvas, so the pictures drawn on one are blanks: nothing here looks at them.

import * as THREE from 'three';
import { Collider } from '../src/world/collision.ts';
import type { Traffic } from '../src/world/city/parking.ts';
import type { Mats } from '../src/world/materials.ts';

/** A canvas that takes anything drawn on it and shows nothing. */
function blankCanvas(): unknown {
  const canvas: Record<string, unknown> = { width: 1, height: 1, style: {}, addEventListener() {}, toDataURL: () => '' };
  const ctx: unknown = new Proxy({ canvas } as Record<string, unknown>, {
    get: (t, k: string) => {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 5, actualBoundingBoxDescent: 2 });
      if (k === 'getImageData' || k === 'createImageData') return (_x: number, _y: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (/^create.*Gradient$/.test(k)) return () => ({ addColorStop() {} });
      return () => {};
    },
    set: (t, k: string, v) => ((t[k] = v), true),
  });
  canvas['getContext'] = () => ctx;
  return canvas;
}

export interface Ground {
  col: Collider;
  traffic: Traffic;
}

export async function groundWorld(): Promise<Ground> {
  const g = globalThis as Record<string, unknown>;
  g['document'] ??= { createElement: () => blankCanvas(), createElementNS: () => blankCanvas(), fonts: { load: async () => [], ready: Promise.resolve() } };
  // (the build sets it: some of the ground's pictures ask the api module where they're kept)
  g['__API_ORIGIN__'] ??= '';
  // (nor is there a server to fetch the models and pictures from: they never arrive)
  g['fetch'] = () => new Promise(() => {});
  const { buildGround } = await import('../src/world/city/ground.ts');
  const { atOnce } = await import('../src/render/slices.ts');
  const col = new Collider();
  const made = new Map<string, THREE.Material>();
  const mats = {
    quality: 'low',
    get: (name: string) => made.get(name) ?? made.set(name, new THREE.MeshStandardMaterial({ name })).get(name)!,
  } as unknown as Mats;
  const zone = atOnce(buildGround(mats, col, 'low'));
  return { col, traffic: zone.traffic! };
}
