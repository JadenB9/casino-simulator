// The furniture packs (furniture-high.bin, furniture-low.bin: every chair, stool, sofa, lamp, plant
// and bottle, built by scripts/assets-furniture.mjs) and what their pieces are made of. One file a
// quality, loaded before anything is stood on the floor; furniture.ts, props.ts and the Hold'em
// tables take their pieces from here by name, a geometry and a material a part.
//
// A piece's own shade (under its seat, in its seams) is baked in its vertex colours, which every
// material here multiplies in. High: Standard and Physical materials with a colour, a normal and a
// roughness map a surface; Low: the same colours on Lambert.

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import { modelBytes } from '../render/model-bytes.ts';
import { partGeometry, readShapes } from '../render/shape-pack.ts';
import type { Mats } from './materials.ts';

/** A part of a piece: its shape, the name of its material, and where in the piece it stands. */
export interface PiecePart {
  geo: THREE.BufferGeometry;
  mat: string;
  matrix: THREE.Matrix4;
}

/** The pack's version, in its address: a new one is never read from an old one's cache. */
const VERSION = '1';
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
  /** Where it gives light of its own (a lamp's shade). */
  e?: string;
  /** How strongly its normal map reads. */
  bump?: number;
}

export const SURFACES = {
  leather: { tile: 0.5, c: 'leather-c', n: 'leather-n', r: 'leather-r', bump: 1 },
  velvet: { tile: 0.3, c: 'velvet-c', n: 'velvet-n', bump: 0.8 },
  wood: { tile: 1.1, c: 'wood-c', n: 'wood-n', r: 'wood-r', bump: 0.5 },
  // the floor's own black marble, the same file
  marble: { tile: 1.4, c: '../marble-black' },
  bark: { tile: 0.4, c: 'bark-c', n: 'bark-n', bump: 1 },
  sofa: { tile: 0, c: 'sofa-c', n: 'sofa-n', r: 'sofa-r', bump: 1 },
  timber: { tile: 0.55, c: 'timber-c', n: 'timber-n', bump: 1 },
  rust: { tile: 1.2, c: 'rust-c', n: 'rust-n', bump: 1 },
  soil: { tile: 0.7, c: 'soil-c', n: 'soil-n', bump: 1.5 },
  shade: { tile: 0, c: 'shade-c', e: 'shade-c' },
  chandelier: { tile: 0, c: 'chandelier-c', n: 'chandelier-n', r: 'chandelier-r', e: 'chandelier-c', bump: 1 },
  label: { tile: 0, c: 'label-c' },
  flame: { tile: 0, c: 'flame-c', e: 'flame-c' },
  barrel: { tile: 0, c: 'barrel-c', n: 'barrel-n', bump: 1 },
  tyre: { tile: 0, c: 'tyre-c', n: 'tyre-n', bump: 1 },
  vice: { tile: 0, c: 'vice-c' },
  vase: { tile: 0, c: 'vase-c' },
  'leaf-a': { tile: 0, c: 'leaf-a-c', n: 'leaf-a-n', bump: 1 },
  'leaf-b': { tile: 0, c: 'leaf-b-c', n: 'leaf-b-n', bump: 1 },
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
  /** Coloured glass, full: dark where it's seen edge on, and this much light coming through its middle. */
  through?: number;
  /** Clear glass: next to nothing seen square on, the light gathered along its edges. */
  rim?: boolean;
  /** Paper on glass: drawn pulled a little toward the eye, so the two never fight across a room. */
  decal?: boolean;
  double?: boolean;
  /** Leaves and nets: holes where the picture's alpha is under a half. */
  cut?: boolean;
  /** See-through, this solid. */
  clear?: number;
  /** Its colour on Low, when High's (a metal's, mostly) would read wrong without reflections. */
  low?: string;
}

export const FINISHES: Record<string, Finish> = {
  'leather-red': { surface: 'leather', color: '#6a1015', rough: 0.95, double: true },
  'leather-black': { surface: 'leather', color: '#1f1b19', rough: 0.95 },
  'leather-brown': { surface: 'leather', color: '#54290f', rough: 0.95 },
  'velvet-green': { surface: 'velvet', color: '#0c4a30', rough: 0.9, sheen: ['#2c7a58', 0.5] },
  'velvet-red': { surface: 'velvet', color: '#6f0d1a', rough: 0.9, sheen: ['#93303c', 0.5] },
  wood: { surface: 'wood', color: '#8a6656', rough: 0.9, coat: [0.4, 0.2] },
  // the gaming tables: polished mahogany, the hide round their edge
  mahogany: { surface: 'wood', color: '#e08a5c', rough: 0.72, coat: [0.7, 0.12] },
  // (brass low under a table's edge, where there's little for it to mirror)
  gilt: { color: '#e3b768', metal: 0.85, rough: 0.3, glow: ['#a8742c', 0.16], low: '#b08a42' },
  'leather-rail': { surface: 'leather', color: '#3b2c22', rough: 0.85, coat: [0.25, 0.35] },
  // carved limestone, waxed
  stone: { color: '#e4d9c6', rough: 0.42, coat: [0.25, 0.25] },
  // prizes and bottles, their colour given an instance at a time (props.ts)
  dyed: { color: '#ffffff', rough: 0.55, coat: [0.25, 0.35] },
  // the bingo hall's table tops; a pachinko machine's trays; the online lounge's desks
  laminate: { color: '#e4dac5', rough: 0.36, coat: [0.3, 0.2] },
  pearl: { color: '#f3e9ef', rough: 0.28, coat: [0.7, 0.08] },
  graphite: { color: '#24262c', rough: 0.5, coat: [0.25, 0.3] },
  bark: { surface: 'bark', color: '#ffffff', rough: 0.9 },
  sofa: { surface: 'sofa', color: '#ffffff', rough: 0.95 },
  // the leaves are the plants' own green, taken down for a room with no sun in it
  'leaf-a': { surface: 'leaf-a', color: '#b9c9ae', rough: 0.42, double: true },
  'leaf-b': { surface: 'leaf-b', color: '#e6f0dc', rough: 0.4, double: true },
  frond: { color: '#ffffff', rough: 0.45, double: true },
  // planters, plinths and cabinets
  glaze: { color: '#15120f', rough: 0.32, coat: [0.6, 0.12] },
  soil: { surface: 'soil', color: '#8d857c', rough: 1 },
  marble: { surface: 'marble', color: '#9a9a9a', rough: 0.14 },
  lacquer: { color: '#110e0d', rough: 0.2, coat: [0.7, 0.08] },
  'lacquer-red': { color: '#6a0f14', rough: 0.3, coat: [0.8, 0.1] },
  enamel: { color: '#ddd8cd', rough: 0.35, coat: [0.5, 0.15] },
  jade: { color: '#5d957c', rough: 0.25, coat: [0.6, 0.1] },
  vase: { surface: 'vase', color: '#ffffff', rough: 0.3, coat: [0.8, 0.08] },
  page: { color: '#e9e2d0', rough: 0.9 },
  shade: { surface: 'shade', color: '#ffffff', rough: 0.95, glow: ['#ffffff', 0.62], double: false },
  // the chandelier's brass; its linen and its bowl with the lamps behind them; bulbs and frosted glass
  chandelier: { surface: 'chandelier', color: '#f0d2a6', metal: 0.6, rough: 0.6, low: '#c79f63' },
  'chandelier-lit': { surface: 'chandelier', color: '#8a7a66', rough: 0.9, glow: ['#ffb468', 0.7] },
  bulb: { color: '#000000', glow: ['#ffdcae', 3.2] },
  'bulb-soft': { color: '#000000', glow: ['#ffc98a', 1.25], double: true },
  'bulb-red': { color: '#1a0300', glow: ['#ff3417', 1.1] },
  // the gaming chair's bands (its desk's colour, an instance at a time) and its moulded parts
  trim: { surface: 'leather', color: '#c9c9c9', rough: 0.95 },
  plastic: { color: '#17181b', rough: 0.5 },
  // the bar: wine and spirits in their glass, the see-through ones, their labels
  bottle: { color: '#ffffff', rough: 0.07, through: 0.3 },
  cap: { color: '#ffffff', rough: 0.35 },
  'bottle-clear': { color: '#ffffff', rough: 0.04, clear: 0.42, rim: true },
  label: { surface: 'label', color: '#ffffff', rough: 0.7, decal: true },
  'glass-clear': { color: '#ffffff', rough: 0.03, clear: 0.3, rim: true, double: true },
  drink: { color: '#ffffff', rough: 0.08 },
  // the yard
  timber: { surface: 'timber', color: '#d8c2a4', rough: 0.85 },
  rust: { surface: 'rust', color: '#ffffff', rough: 0.75, metal: 0.3 },
  steel: { color: '#6a6d72', metal: 0.75, rough: 0.45, low: '#45474c' },
  barrel: { surface: 'barrel', color: '#ffffff', rough: 0.55, metal: 0.25 },
  tyre: { surface: 'tyre', color: '#ffffff', rough: 0.85 },
  vice: { surface: 'vice', color: '#ffffff', rough: 0.5, metal: 0.5 },
  flame: { surface: 'flame', color: '#000000', glow: ['#ffffff', 2.2], double: true, cut: true },
  brass: { color: '#d0a558', metal: 1, rough: 0.28, low: '#a07c38' },
  chrome: { color: '#d6d8dc', metal: 1, rough: 0.14, low: '#94969c' },
  // the rooms' dressing (scripts/furniture/decor.mjs): their colour is their corners' own
  'plain-metal': { color: '#ffffff', metal: 1, rough: 0.2, low: '#c0b8ac' },
  'plain-satin': { color: '#ffffff', metal: 1, rough: 0.32, low: '#c0b8ac' },
  'plain-paint': { color: '#ffffff', rough: 0.3, coat: [0.7, 0.08] },
  // (sheets and shades one layer thick are among these three: seen from either side)
  'plain-matte': { color: '#ffffff', rough: 0.85, double: true },
  'plain-leather': { surface: 'leather', color: '#ffffff', rough: 0.9, double: true },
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
    ...(f.decal ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } : {}),
    ...(f.clear !== undefined ? { transparent: true, opacity: f.clear, depthWrite: false } : {}),
    ...(f.glow ? { emissive: new THREE.Color(f.glow[0]), emissiveIntensity: f.glow[1], emissiveMap: s?.e ? map(s.e, true, s.tile) : null } : {}),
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
    if (f.rim) {
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float facing = abs(dot(normalize(vViewPosition), normal));
          diffuseColor.a *= mix(1.8, 0.3, smoothstep(0.1, 0.85, facing));`,
        );
      };
      m.customProgramCacheKey = () => 'rim';
    }
    if (f.through !== undefined) {
      const through = f.through.toFixed(2);
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float facing = abs(dot(normalize(vViewPosition), normal));
          diffuseColor.rgb *= mix(0.1, 1.0, facing * facing);
          totalEmissiveRadiance += diffuseColor.rgb * facing * facing * ${through};`,
        );
      };
      m.customProgramCacheKey = () => `through-${through}`;
    }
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
  mats.define1(`furniture:${name}`, (q) => pieceMaterial(name, q));
  return `furniture:${name}`;
}

// --- the packs ---------------------------------------------------------------------------------------

const packs = new Map<Quality, Promise<Map<string, PiecePart[]>>>();
const ready = new Map<Quality, Map<string, PiecePart[]>>();

/** Fetch a quality's pieces and every map they wear. Resolves with them (and at once the next time). */
export function loadPieces(q: Quality, aniso = anisotropy, file?: string): Promise<Map<string, PiecePart[]>> {
  anisotropy = aniso;
  let p = packs.get(q);
  if (!p) {
    // the furniture, and the rooms' dressing (scripts/assets-decor.mjs): a floor without the second is only barer
    const both = file ? read(file) : Promise.all([read(`furniture-${q}.bin`), read(`decor-${q}.bin`).catch(() => new Map<string, PiecePart[]>())]).then(([a, b]) => new Map([...a, ...b]));
    p = both.then(async (pieces) => {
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
  const pack = readShapes(await modelBytes(MODELS + file, VERSION));
  const shapes = pack.meshes.map((parts) => parts.map((p) => ({ mat: p.mat, geo: partGeometry(p) })));
  const out = new Map<string, PiecePart[]>();
  for (const [name, puts] of pack.pieces) out.set(name, puts.flatMap((put) => shapes[put.mesh]!.map(({ geo, mat }) => ({ geo, mat, matrix: put.m }))));
  return out;
}

/** A piece's parts at a quality, once loadPieces has them; the other quality's while only that is here. */
export function piece(name: string, q: Quality): PiecePart[] | null {
  return ready.get(q)?.get(name) ?? ready.get(q === 'high' ? 'low' : 'high')?.get(name) ?? null;
}

/** What the High pack calls a big piece's lighter shape, for its table's far stand-in (lod.ts). */
export const FAR = '~far';

/**
 * A piece as something to put in a model of its own (a card table's body, a counter): a mesh a
 * material, each carrying its lighter shape for the far stand-ins where the pack has one. Null
 * when the pack isn't there (a game's own dev page, a unit test): the caller has something plainer.
 */
export function pieceGroup(name: string, q: Quality): THREE.Group | null {
  const parts = piece(name, q);
  if (!parts) return null;
  const far = piece(name + FAR, q);
  const g = new THREE.Group();
  g.name = name;
  for (const part of parts) {
    const mat = pieceMaterial(part.mat, q);
    // shared with every other table that wears them: one leaving keeps them (table/stage.ts dispose)
    part.geo.userData.shared = mat.userData.shared = true;
    const mesh = new THREE.Mesh(part.geo, mat);
    mesh.name = `${name}:${part.mat}`;
    part.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = mesh.receiveShadow = true;
    const light = far?.find((f) => f.mat === part.mat);
    if (light) mesh.userData.far = { geo: light.geo, matrix: part.matrix.clone().invert().multiply(light.matrix) };
    g.add(mesh);
  }
  return g;
}
