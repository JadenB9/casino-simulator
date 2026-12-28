// The baked light, fetched and handed to the shaders (render/gi.ts). Two files, made by
// scripts/bake-light.mjs: the volume (light.bin, delta-coded bytes, gzipped in the published build)
// and the surface map (surface.webp). Without them the floor falls back to its plain lights.

import * as THREE from 'three';
import { giUniforms } from '../../render/gi.ts';
import { modelBytes } from '../../render/model-bytes.ts';
import type { FloorPlan } from '../layout.ts';
import { lightAtlas, roomTable, unpackLight, type LightAtlas } from './atlas.ts';

const BASE = `${import.meta.env.BASE_URL}assets/light/`;

/** A file's version, so a new bake is never read with an old one's cache (scripts/bake-light.mjs writes it). */
import { LIGHT_VERSION } from './version.ts';

/** The volume's bytes for the file: each row as differences, which pack to half the size. */
export function packVolume(v: Uint8Array, nx: number): Uint8Array {
  const out = new Uint8Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = i % nx === 0 ? v[i]! : (v[i]! - v[i - 1]!) & 255;
  return out;
}

export function unpackVolume(v: Uint8Array, nx: number): Uint8Array {
  const out = new Uint8Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = i % nx === 0 ? v[i]! : (v[i]! + out[i - 1]!) & 255;
  return out;
}

/** The volume as the shaders read it: red, green and blue stacked up the texture's height. */
export function volumeTexture(bytes: Uint8Array, a: LightAtlas): THREE.Data3DTexture {
  const { nx, ny, nz } = a;
  const N = nx * ny * nz;
  const half = new Uint16Array(N * 3 * 4);
  const means = new Float32Array(256).map((_, i) => unpackLight(i / 255));
  for (let c = 0; c < 3; c++)
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const from = i + nx * (j + ny * k);
          const to = (i + nx * (j + ny * c + ny * 3 * k)) * 4;
          const m = means[bytes[from + N * c * 4]!]!;
          if (m === 0) continue;
          half[to] = THREE.DataUtils.toHalfFloat(m);
          for (let q = 1; q < 4; q++) half[to + q] = THREE.DataUtils.toHalfFloat((m * (bytes[from + N * (c * 4 + q)]! - 128)) / 42);
        }
  const t = new THREE.Data3DTexture(half, nx, ny * 3, nz);
  t.format = THREE.RGBAFormat;
  t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export interface BakedLight {
  atlas: LightAtlas;
  dispose(): void;
}

/** The surface map from an image or a canvas. */
function surfaceTexture(img: TexImageSource): THREE.Texture {
  const t = new THREE.Texture(img as HTMLImageElement);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Hand a bake to the shaders. */
export function useLight(plan: FloorPlan, volume: Uint8Array, surface: TexImageSource & { width: number; height: number }): BakedLight {
  const a = lightAtlas(plan);
  if (volume.length !== a.nx * a.ny * a.nz * 12 || surface.width !== a.width || surface.height !== a.height) {
    throw new Error('the baked light is for another floor plan: run scripts/bake-light.mjs');
  }
  const table = new THREE.DataTexture(roomTable(a), a.w, a.d * 3, THREE.RGBAFormat, THREE.FloatType);
  table.minFilter = table.magFilter = THREE.NearestFilter;
  table.needsUpdate = true;
  const vol = volumeTexture(volume, a);
  const map = surfaceTexture(surface);
  giUniforms.giSite.value.set(a.x0, a.z0, a.w, a.d);
  giUniforms.giRooms.value = table;
  giUniforms.giVolume.value = vol;
  giUniforms.giSurface.value = map;
  giUniforms.giSurfaceSize.value.set(a.width, a.height);
  return {
    atlas: a,
    dispose() {
      table.dispose();
      vol.dispose();
      map.dispose();
    },
  };
}

export async function loadLight(plan: FloorPlan): Promise<BakedLight | null> {
  try {
    const img = new Image();
    img.src = `${BASE}surface.webp?v=${LIGHT_VERSION}`;
    const [bytes] = await Promise.all([modelBytes(`${BASE}light.bin`, LIGHT_VERSION), img.decode()]);
    const a = lightAtlas(plan);
    return useLight(plan, unpackVolume(new Uint8Array(bytes), a.nx), img);
  } catch (err) {
    console.warn('no baked light: the floor keeps its plain lights', err);
    return null;
  }
}
