// Where the pack's pieces stand. Everything of one material is one BatchedMesh: all its shapes in one
// buffer on the graphics card from the start, and a piece standing in the flat is only a few more
// instances of them. So a furnished flat is a draw call a material, what's out of sight isn't
// drawn, and buying, moving or picking up a piece touches a handful of matrices.

import * as THREE from 'three';
import type { Mats } from '../materials.ts';
import { homeMat } from './look.ts';
import { partGeometry, type HomePack } from './pack.ts';

/** In what order what you can see through is drawn: the shadows on the floor, water, then glass. */
const ORDER: Record<string, number> = { shadow: -3, water: 1, smoke: 2, crystal: 3, glass: 4, flame: 5 };
const WHITE = new THREE.Color(1, 1, 1);

interface Batch {
  mesh: THREE.BatchedMesh;
  /** The batch's own number for a shape's part in its material. */
  geo: Map<number, number>;
  room: number;
}

/** Pieces taken from a stage again: what `put` gave. */
export type Standing = [mat: string, instance: number][];

export class Stage {
  readonly group = new THREE.Group();
  private readonly batches = new Map<string, Batch>();

  constructor(
    readonly pack: HomePack,
    mats: Mats,
  ) {
    this.group.name = 'home:stage';
    const size = new Map<string, { parts: [number, number][]; verts: number; idx: number }>();
    pack.meshes.forEach((parts, i) =>
      parts.forEach((p, j) => {
        const s = size.get(p.mat) ?? { parts: [], verts: 0, idx: 0 };
        s.parts.push([i, j]);
        s.verts += p.pos.length / 3;
        s.idx += p.idx.length;
        size.set(p.mat, s);
      }),
    );
    for (const [name, s] of size) {
      const mesh = new THREE.BatchedMesh(64, s.verts, s.idx, homeMat(mats, name));
      mesh.name = `home:${name}`;
      mesh.frustumCulled = false;
      mesh.sortObjects = name in ORDER && name !== 'shadow';
      mesh.renderOrder = ORDER[name] ?? 0;
      mesh.matrixAutoUpdate = false;
      const geo = new Map<number, number>();
      for (const [i, j] of s.parts) {
        const g = partGeometry(pack.meshes[i]![j]!);
        g.computeBoundingSphere();
        geo.set(i, mesh.addGeometry(g));
        g.dispose();
      }
      mesh.visible = false;
      this.group.add(mesh);
      this.batches.set(name, { mesh, geo, room: 64 });
    }
  }

  /** Stand a piece of the pack at `at`; its instances, for `take`. */
  put(name: string, at: THREE.Matrix4, tint: THREE.Color | null = null): Standing {
    const puts = this.pack.pieces.get(name);
    if (!puts) {
      // (one piece amiss shouldn't empty the flat; home-pack.test.ts sees that none is)
      console.warn(`no home piece "${name}"`);
      return [];
    }
    const out: Standing = [];
    const m = new THREE.Matrix4();
    for (const p of puts) {
      m.multiplyMatrices(at, p.m);
      for (const part of this.pack.meshes[p.mesh]!) {
        const b = this.batches.get(part.mat)!;
        if (b.mesh.instanceCount >= b.room) b.mesh.setInstanceCount((b.room *= 2));
        const id = b.mesh.addInstance(b.geo.get(p.mesh)!);
        b.mesh.setMatrixAt(id, m);
        b.mesh.setColorAt(id, tint ?? p.tint ?? WHITE);
        b.mesh.visible = true;
        out.push([part.mat, id]);
      }
    }
    return out;
  }

  take(standing: Standing): void {
    for (const [mat, id] of standing) {
      const b = this.batches.get(mat)!;
      b.mesh.deleteInstance(id);
      b.mesh.visible = b.mesh.instanceCount > 0;
    }
  }

  dispose(): void {
    for (const b of this.batches.values()) b.mesh.dispose();
    this.group.removeFromParent();
  }
}

/** Pieces standing on their own, away from a flat (a store's set, a sofa being carried): merged, a mesh a material. */
export function standAlone(pack: HomePack, mats: Mats, list: readonly { name: string; at: THREE.Matrix4 }[]): THREE.Mesh[] {
  const by = new Map<string, { mesh: number; part: number; m: THREE.Matrix4; tint: THREE.Color | null }[]>();
  for (const { name, at } of list) {
    for (const p of pack.pieces.get(name) ?? []) {
      const m = new THREE.Matrix4().multiplyMatrices(at, p.m);
      pack.meshes[p.mesh]!.forEach((part, i) => {
        const l = by.get(part.mat) ?? [];
        l.push({ mesh: p.mesh, part: i, m, tint: p.tint });
        by.set(part.mat, l);
      });
    }
  }
  const out: THREE.Mesh[] = [];
  const v = new THREE.Vector3();
  const n3 = new THREE.Matrix3();
  for (const [mat, puts] of by) {
    const parts = puts.map((p) => pack.meshes[p.mesh]![p.part]!);
    const verts = parts.reduce((n, p) => n + p.pos.length / 3, 0);
    const pos = new Float32Array(verts * 3);
    const nrm = new Int8Array(verts * 4);
    const uv = parts[0]!.uv ? new (parts[0]!.uv.constructor as Int16ArrayConstructor)(verts * 2) : null;
    const col = new Uint8Array(verts * 4);
    const idx = new Uint32Array(parts.reduce((n, p) => n + p.idx.length, 0));
    let [o, e] = [0, 0];
    puts.forEach(({ m, tint }, k) => {
      const p = parts[k]!;
      const n = p.pos.length / 3;
      n3.getNormalMatrix(m);
      for (let i = 0; i < n; i++) {
        v.fromArray(p.pos, i * 3).applyMatrix4(m).toArray(pos, (o + i) * 3);
        v.set(p.nrm[i * 4]!, p.nrm[i * 4 + 1]!, p.nrm[i * 4 + 2]!).applyMatrix3(n3).normalize().multiplyScalar(127);
        nrm.set([Math.round(v.x), Math.round(v.y), Math.round(v.z)], (o + i) * 4);
      }
      uv?.set(p.uv!, o * 2);
      col.set(p.col, o * 4);
      // (the corners' colours are square roots: look.ts)
      if (tint) for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) col[(o + i) * 4 + c]! *= Math.sqrt([tint.r, tint.g, tint.b][c]!);
      for (let i = 0; i < p.idx.length; i++) idx[e + i] = p.idx[i]! + o;
      o += n;
      e += p.idx.length;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(g, homeMat(mats, mat));
    mesh.name = `home:${mat}`;
    mesh.renderOrder = ORDER[mat] ?? 0;
    out.push(mesh);
  }
  return out;
}
