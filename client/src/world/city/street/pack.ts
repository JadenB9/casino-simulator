// The street's and the terrace's furniture (scripts/street/pieces.mjs): one GLB a quality, fetched
// the first time somebody goes to the ground floor or the roof. A zone says where its pieces stand
// (Pieces.put) while it is built; once the pack is in, every one of them becomes an instance in two
// meshes, the leaves' and everything else's, each culled piece by piece.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelBytes } from '../../../render/model-bytes.ts';
import type { Quality } from '../../../render/engine3d.ts';
import { cafeChair } from './cafe.ts';
import { LAYER, metres, surfaceMaterial, type SurfaceName } from './surfaces.ts';

const MODELS = `${import.meta.env.BASE_URL}assets/models/`;
/** UVs in the pack are metres over this (scripts/furniture/pack.mjs). */
const UV_RANGE = 8;

/** A part's surface by its name in the pack: a picture of its own, or one of these. */
const MADE: Record<string, { of: SurfaceName; rough: number; metal?: number; lit?: number }> = {
  iron: { of: 'plain', rough: 0.55, metal: 0.35 },
  steel: { of: 'plain', rough: 0.36, metal: 0.8 },
  metal: { of: 'plain', rough: 0.3, metal: 0.95 },
  paint: { of: 'plain', rough: 0.42 },
  screen: { of: 'plain', rough: 0.12 },
  wood: { of: 'plain', rough: 0.5 },
  /** A café chair's (cafe.ts): a strip of one of the deck's boards. */
  slat: { of: 'deck', rough: 0.5 },
  cloth: { of: 'plain', rough: 0.95 },
  stone: { of: 'granite', rough: 0.55 },
  soil: { of: 'plain', rough: 1 },
  'lamp-glass': { of: 'plain', rough: 0.2, lit: 5 },
};
/** Pictures' roughness is their own; these are metal. */
const METAL: Record<string, number> = { manhole: 0.6, 'cafe-chair': 0.5, 'cafe-table': 0.4 };

interface Piece {
  /** Leaves apart from the rest. */
  solid: THREE.BufferGeometry | null;
  leaves: THREE.BufferGeometry | null;
}

const packs = new Map<Quality, Promise<Map<string, Piece>>>();

export function loadPack(q: Quality): Promise<Map<string, Piece>> {
  let p = packs.get(q);
  if (!p) {
    p = read(`street-${q}.glb`);
    p.catch(() => packs.delete(q));
    packs.set(q, p);
  }
  return p;
}

async function read(file: string): Promise<Map<string, Piece>> {
  const gltf = await new GLTFLoader().parseAsync(await modelBytes(MODELS + file), MODELS);
  gltf.scene.updateMatrixWorld(true);
  const parts = new Map<string, { solid: [THREE.BufferGeometry, string][]; leaves: [THREE.BufferGeometry, string][] }>();
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const owner = mesh.parent && mesh.parent !== gltf.scene && mesh.parent.name ? mesh.parent : mesh;
    const name: string = owner.userData.name ?? owner.name;
    const part = (mesh.material as THREE.Material).name;
    let had = parts.get(name);
    if (!had) parts.set(name, (had = { solid: [], leaves: [] }));
    mesh.geometry.userData.matrix = mesh.matrixWorld.clone();
    (part === 'leaf' ? had.leaves : had.solid).push([mesh.geometry, part]);
  });
  const out = new Map<string, Piece>();
  for (const [name, p] of parts) out.set(name, { solid: joined(name === 'cafe-chair' ? cafeChair() : p.solid), leaves: joined(p.leaves) });
  return out;
}

/** A piece's parts as one geometry in the skin's own vertex form. */
function joined(list: [THREE.BufferGeometry, string][]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const count = list.reduce((n, [g]) => n + g.getAttribute('position').count, 0);
  const tris = list.reduce((n, [g]) => n + g.index!.count, 0);
  const pos = new Float32Array(count * 3);
  const nor = new Int8Array(count * 4);
  const uv = new Float32Array(count * 2);
  const surf = new Uint8Array(count * 4);
  const tint = new Uint8Array(count * 4);
  const lit = new Uint8Array(count * 4);
  const index = new Uint32Array(tris);
  const v = new THREE.Vector3();
  let at = 0;
  let i = 0;
  for (const [g, part] of list) {
    const made = MADE[part];
    const layer = LAYER[made?.of ?? (part as SurfaceName)];
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const t = g.getAttribute('uv');
    const c = g.getAttribute('color');
    const m = g.userData.matrix as THREE.Matrix4;
    const k = made ? UV_RANGE / metres(layer) : 1;
    const glow = made?.lit ? Math.sqrt(made.lit / 6) : 0;
    for (let j = 0; j < p.count; j++) {
      const o = at + j;
      v.fromBufferAttribute(p, j).applyMatrix4(m).toArray(pos, o * 3);
      nor.set([n.getX(j) * 127, n.getY(j) * 127, n.getZ(j) * 127], o * 4);
      // (a picture's v runs down the page, the shader's up it)
      uv.set(made ? [t.getX(j) * k, t.getY(j) * k] : [t.getX(j), -t.getY(j)], o * 2);
      surf.set([layer, (made?.rough ?? 0.5) * 255, (made?.metal ?? METAL[part] ?? 0) * 255, 0], o * 4);
      tint.set([c.getX(j) * 127.5, c.getY(j) * 127.5, c.getZ(j) * 127.5, 255], o * 4);
      lit.set([glow * 255, glow * 0.86 * 255, glow * 0.62 * 255, 255], o * 4);
    }
    const idx = g.index!;
    for (let j = 0; j < idx.count; j++) index[i++] = idx.getX(j) + at;
    at += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aSurf', new THREE.BufferAttribute(surf, 4));
  out.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true));
  out.setAttribute('aLit', new THREE.BufferAttribute(lit, 4, true));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

export interface Put {
  x: number;
  y?: number;
  z: number;
  ry?: number;
  rx?: number;
  rz?: number;
  /** One scale, or each way's. */
  s?: number | readonly [number, number, number];
  tint?: THREE.ColorRepresentation;
}

/** One of them drawn: where, how far off it is worth drawing, and whether it is now. */
interface Seen {
  id: number;
  x: number;
  z: number;
  far: number;
  on: boolean;
}

/** Where a zone's pieces stand; `build` makes them once their pack is in. */
export class Pieces {
  private turn = 0;
  private readonly list: { name: string; m: THREE.Matrix4; tint: THREE.Color | null }[] = [];
  readonly group = new THREE.Group();
  meshes: { mesh: THREE.BatchedMesh; leaves: boolean; seen: Seen[] }[] = [];

  put(name: string, p: Put): void {
    const s = p.s ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p.x, p.y ?? 0, p.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ')),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    this.list.push({ name, m, tint: p.tint ? new THREE.Color(p.tint) : null });
  }

  async build(q: Quality, name: string): Promise<void> {
    const pack = await loadPack(q);
    this.clear();
    const white = new THREE.Color(1, 1, 1);
    for (const kind of ['solid', 'leaves'] as const) {
      const list = this.list.filter((p) => pack.get(p.name)?.[kind]);
      if (!list.length) continue;
      const names = [...new Set(list.map((p) => p.name))];
      const geos = names.map((n) => pack.get(n)![kind]!);
      const mesh = new THREE.BatchedMesh(
        list.length,
        geos.reduce((n, g) => n + g.getAttribute('position').count, 0),
        geos.reduce((n, g) => n + g.index!.count, 0),
        surfaceMaterial(q, { leaves: kind === 'leaves' }),
      );
      const ids = new Map(names.map((n, i) => [n, mesh.addGeometry(geos[i]!)]));
      const sizes = new Map(names.map((n, i) => [n, (geos[i]!.computeBoundingSphere(), geos[i]!.boundingSphere!.radius)]));
      const seen: Seen[] = [];
      for (const p of list) {
        const id = mesh.addInstance(ids.get(p.name)!);
        mesh.setMatrixAt(id, p.m);
        mesh.setColorAt(id, p.tint ?? white);
        seen.push({ id, x: p.m.elements[12]!, z: p.m.elements[14]!, far: sizes.get(p.name)! * p.m.getMaxScaleOnAxis() * (q === 'high' ? 170 : 85), on: true });
      }
      mesh.name = `${name}:${kind}`;
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.meshes.push({ mesh, leaves: kind === 'leaves', seen });
    }
  }

  /** Every frame: a few of them looked at in turn, and left out while they'd be only a few pixels tall. */
  update(eye: { x: number; z: number }): void {
    for (const { mesh, seen } of this.meshes) {
      const n = Math.min(seen.length, 48);
      for (let i = 0; i < n; i++) {
        const p = seen[(this.turn + i) % seen.length]!;
        const d = Math.hypot(p.x - eye.x, p.z - eye.z);
        // (a little further to go than to come back, so nothing flickers on the line)
        const on = d < (p.on ? p.far * 1.06 : p.far);
        if (on !== p.on) mesh.setVisibleAt(p.id, (p.on = on));
      }
    }
    this.turn += 48;
  }

  clear(): void {
    for (const { mesh } of this.meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.meshes = [];
  }
}
