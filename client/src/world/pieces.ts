// The furniture packs (furniture-high.glb, furniture-low.glb: every chair, stool, sofa, lamp, plant
// and bottle, built by scripts/assets-furniture.mjs) and what their pieces are made of. One file a
// quality, loaded before anything is stood on the floor; furniture.ts, props.ts and the Hold'em
// tables take their pieces from here by name, a geometry and a material a part.
//
// A piece's own shade (under its seat, in its seams) is baked in its vertex colours, which every
// material here multiplies in. High: Standard and Physical materials with a colour, a normal and a
// roughness map a surface; Low: the same colours on Lambert.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Quality } from '../render/engine3d.ts';
import { modelBytes } from '../render/model-bytes.ts';
import type { Mats } from './materials.ts';

/** A part of a piece: its shape, the name of its material, and the scale its quantized shape is stored at. */
export interface PiecePart {
  geo: THREE.BufferGeometry;
  mat: string;
  matrix: THREE.Matrix4;
}

const MODELS = `${import.meta.env.BASE_URL}assets/models/`;
const TEXTURES = `${import.meta.env.BASE_URL}assets/textures/furniture/`;
/** The pack stores a repeating surface's UVs as metres over this (scripts/furniture/pack.mjs). */
const UV_RANGE = 8;

// --- surfaces ---------------------------------------------------------------------------------------

/** The maps of a surface: `tile` metres a repeat, or 0 for a picture laid once over its own UVs. */
interface Surface {
  tile: number;
  c?: string;
  n?: string;
  r?: string;
  /** How strongly its normal map reads. */
  bump?: number;
}

const SURFACES = {
  leather: { tile: 0.5, c: 'leather-c', n: 'leather-n', r: 'leather-r', bump: 1 },
  velvet: { tile: 0.3, c: 'velvet-c', n: 'velvet-n', bump: 0.8 },
  wood: { tile: 1.1, c: 'wood-c', n: 'wood-n', r: 'wood-r', bump: 0.5 },
} satisfies Record<string, Surface>;

type SurfaceName = keyof typeof SURFACES;

/** What a material is on High and on Low: a surface under a colour, and how it takes the light. */
interface Finish {
  surface?: SurfaceName;
  color: string;
  rough?: number;
  metal?: number;
  /** A clear coat (polish, wax, glaze) over it, and how rough that is. */
  coat?: [number, number];
  /** The bright edge cloth has at a low angle. */
  sheen?: [string, number];
  /** Light of its own. */
  glow?: [string, number];
  double?: boolean;
  /** Leaves and nets: holes where the picture's alpha is under a half. */
  cut?: boolean;
  /** See-through, this solid. */
  clear?: number;
  /** Its colour on Low, when High's (a metal's, mostly) would read wrong without reflections. */
  low?: string;
}

const FINISHES: Record<string, Finish> = {
  'leather-red': { surface: 'leather', color: '#6a1015', rough: 0.95 },
  'leather-black': { surface: 'leather', color: '#1f1b19', rough: 0.95 },
  'leather-brown': { surface: 'leather', color: '#54290f', rough: 0.95 },
  'velvet-green': { surface: 'velvet', color: '#0c4a30', rough: 0.9, sheen: ['#2c7a58', 0.5] },
  'velvet-red': { surface: 'velvet', color: '#6f0d1a', rough: 0.9, sheen: ['#93303c', 0.5] },
  wood: { surface: 'wood', color: '#8a6656', rough: 0.9, coat: [0.4, 0.2] },
  brass: { color: '#d0a558', metal: 1, rough: 0.28, low: '#a07c38' },
  chrome: { color: '#d6d8dc', metal: 1, rough: 0.14, low: '#94969c' },
};

const maps = new Map<string, THREE.Texture>();
const waiting: Promise<unknown>[] = [];
let anisotropy = 8;

/** A map by its file name, fetched once and shared. */
function map(file: string, colour: boolean, tile: number): THREE.Texture {
  let t = maps.get(file);
  if (t) return t;
  let done: () => void;
  waiting.push(new Promise<void>((r) => (done = r)));
  // a map that doesn't come leaves its material plain
  t = new THREE.TextureLoader().load(`${TEXTURES}${file}.webp`, () => done(), undefined, () => done());
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (tile) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(UV_RANGE / tile);
  } else t.flipY = false;
  t.anisotropy = anisotropy;
  maps.set(file, t);
  return t;
}

const made = new Map<string, THREE.Material>();

/** A furniture material by its name in the pack, at a quality; one of each for the whole page. */
export function pieceMaterial(name: string, q: Quality): THREE.Material {
  const key = `${name}:${q}`;
  let m = made.get(key);
  if (m) return m;
  const f = FINISHES[name];
  if (!f) throw new Error(`no furniture material "${name}"`);
  const s: Surface | undefined = f.surface && SURFACES[f.surface];
  const high = q === 'high';
  const base = {
    color: high ? f.color : (f.low ?? f.color),
    map: s?.c ? map(s.c, true, s.tile) : null,
    vertexColors: true,
    side: f.double ? THREE.DoubleSide : THREE.FrontSide,
    alphaTest: f.cut ? 0.5 : 0,
    ...(f.clear !== undefined ? { transparent: true, opacity: f.clear, depthWrite: false } : {}),
    ...(f.glow ? { emissive: new THREE.Color(f.glow[0]), emissiveIntensity: f.glow[1] } : {}),
  };
  if (!high) m = new THREE.MeshLambertMaterial(base);
  else {
    const std = {
      ...base,
      roughness: f.rough ?? 0.6,
      metalness: f.metal ?? 0,
      normalMap: s?.n ? map(s.n, false, s.tile) : null,
      normalScale: new THREE.Vector2(s?.bump ?? 1, s?.bump ?? 1),
      roughnessMap: s?.r ? map(s.r, false, s.tile) : null,
    };
    if (f.coat || f.sheen) {
      m = new THREE.MeshPhysicalMaterial({
        ...std,
        ...(f.coat ? { clearcoat: f.coat[0], clearcoatRoughness: f.coat[1] } : {}),
        ...(f.sheen ? { sheen: 1, sheenColor: new THREE.Color(f.sheen[0]), sheenRoughness: f.sheen[1] } : {}),
      });
    } else m = new THREE.MeshStandardMaterial(std);
  }
  m.name = `furniture:${name}`;
  made.set(key, m);
  return m;
}

/**
 * The name a part's material goes by among the floor's (so a quality change swaps it like the
 * rest). `@name` in the pack is one of the floor's own (materials.ts).
 */
export function pieceMat(mats: Mats, name: string): string {
  if (name.startsWith('@')) return name.slice(1);
  if (!FINISHES[name]) return name;
  mats.define1(`furniture:${name}`, (q) => pieceMaterial(name, q));
  return `furniture:${name}`;
}

// --- the packs ---------------------------------------------------------------------------------------

const packs = new Map<Quality, Promise<Map<string, PiecePart[]>>>();
const ready = new Map<Quality, Map<string, PiecePart[]>>();

/** Fetch a quality's pieces and every map they wear. Resolves with them (and at once the next time). */
export function loadPieces(q: Quality, aniso = anisotropy, file = `furniture-${q}.glb`): Promise<Map<string, PiecePart[]>> {
  anisotropy = aniso;
  let p = packs.get(q);
  if (!p) {
    p = read(file).then(async (pieces) => {
      for (const parts of pieces.values()) for (const part of parts) if (!part.mat.startsWith('@')) pieceMaterial(part.mat, q);
      await Promise.all(waiting.splice(0));
      ready.set(q, pieces);
      return pieces;
    });
    // a pack that failed can be asked for again
    p.catch(() => packs.delete(q));
    packs.set(q, p);
  }
  return p;
}

async function read(file: string): Promise<Map<string, PiecePart[]>> {
  const gltf = await new GLTFLoader().parseAsync(await modelBytes(MODELS + file), MODELS);
  const out = new Map<string, PiecePart[]>();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // a piece of one part is a mesh, one of several a group of them: the piece's name is on either
    const owner = mesh.parent && mesh.parent !== gltf.scene && mesh.parent.name ? mesh.parent : mesh;
    const name = owner.userData.name ?? owner.name;
    out.set(name, [...(out.get(name) ?? []), { geo: mesh.geometry, mat: (mesh.material as THREE.Material).name, matrix: mesh.matrixWorld.clone() }]);
  });
  return out;
}

/** A piece's parts at a quality, once loadPieces has them; the other quality's while only that is here. */
export function piece(name: string, q: Quality): PiecePart[] | null {
  return ready.get(q)?.get(name) ?? ready.get(q === 'high' ? 'low' : 'high')?.get(name) ?? null;
}
