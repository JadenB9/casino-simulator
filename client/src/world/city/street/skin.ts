// The geometry that wears the city's one material (surfaces.ts): walls, ground, kerbs, shop fronts,
// anything built here in code, whatever it is made of. A vertex carries which surface it wears, its
// roughness and metalness, its tint, and the light baked into it (a shop's own). Everything goes
// into one BatchedMesh, a part for each patch of the block, so it is one draw call and only the
// patches in view are drawn.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { LAYER, PLAIN, metres, surfaceMaterial, type SurfaceName } from './surfaces.ts';

/** What a face is made of. `rough` for a scanned surface is times its own (0.5 leaves it be); for a plain one it is the roughness. */
export interface Look {
  of: SurfaceName;
  tint?: THREE.ColorRepresentation;
  rough?: number;
  metal?: number;
  /** Light it stands in that isn't the zone's (linear, up to 6). */
  lit?: readonly [number, number, number];
}

/** The side of a patch (m). */
const PATCH = 44;
/** Boards to a repeat of the deck's picture. */
const BOARDS = 12;

type V3 = readonly [number, number, number];

/** A growing vertex list. */
class Part {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  surf: number[] = [];
  tint: number[] = [];
  lit: number[] = [];
  index: number[] = [];

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Uint8Array(this.surf), 4));
    g.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(this.tint), 4, true));
    g.setAttribute('aLit', new THREE.BufferAttribute(new Uint8Array(this.lit), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.index), 1));
    return g;
  }
}

/** A look as the bytes its vertices carry. */
export interface Dress {
  layer: number;
  uv: number;
  surf: [number, number, number, number];
  tint: [number, number, number, number];
  lit: [number, number, number, number];
}

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
const color = new THREE.Color();
const dressed = new Map<string, Dress>();

export function dress(l: Look): Dress {
  const key = `${l.of}|${l.tint instanceof THREE.Color ? l.tint.getHexString() : (l.tint ?? '')}|${l.rough ?? ''}|${l.metal ?? ''}|${l.lit?.map((v) => v.toFixed(2)).join() ?? ''}`;
  let d = dressed.get(key);
  if (!d) {
    const layer = LAYER[l.of];
    color.set(l.tint ?? '#ffffff');
    const lit = l.lit ?? [0, 0, 0];
    d = {
      layer,
      uv: metres(layer),
      surf: [layer, byte(l.rough ?? (layer === PLAIN ? 0.7 : 0.5)), byte(l.metal ?? 0), 0],
      tint: [byte(color.r / 2), byte(color.g / 2), byte(color.b / 2), 255],
      lit: [byte(Math.sqrt(lit[0] / 6)), byte(Math.sqrt(lit[1] / 6)), byte(Math.sqrt(lit[2] / 6)), 255],
    };
    dressed.set(key, d);
  }
  return d;
}

export type Sides = 'x' | 'X' | 'y' | 'Y' | 'z' | 'Z';

export class Skin {
  private readonly parts = new Map<string, Part>();
  mesh: THREE.BatchedMesh | null = null;

  /** The patch a point is in. */
  private at(x: number, z: number): Part {
    const key = `${Math.floor(x / PATCH)},${Math.floor(z / PATCH)}`;
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = new Part()));
    return p;
  }

  private vertex(p: Part, d: Dress, v: V3, n: V3, u: number, w: number): void {
    p.pos.push(v[0], v[1], v[2]);
    p.nor.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0);
    p.uv.push(u / d.uv, w / d.uv);
    p.surf.push(...d.surf);
    p.tint.push(...d.tint);
    p.lit.push(...d.lit);
  }

  /**
   * A flat four-cornered face, its corners counter-clockwise seen from the front. The picture is
   * laid by the world's own metres along the plane it faces most, unless `uv` gives each corner's.
   */
  quad(l: Look, a: V3, b: V3, c: V3, e: V3, uv?: readonly (readonly [number, number])[], lits?: readonly (readonly [number, number, number])[]): void {
    const d = dress(l);
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // (a and e in one place, as in the middle of a disc: the side across from a will do)
    const w = a[0] === e[0] && a[1] === e[1] && a[2] === e[2] ? c : e;
    const [vx, vy, vz] = [w[0] - a[0], w[1] - a[1], w[2] - a[2]];
    let n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const len = Math.hypot(...n) || 1;
    n = [n[0] / len, n[1] / len, n[2] / len];
    const p = this.at((a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    const i = p.pos.length / 3;
    const plane = Math.abs(n[1]) >= Math.max(Math.abs(n[0]), Math.abs(n[2])) ? 1 : Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : 2;
    for (const [k, v] of [a, b, c, e].entries()) {
      const at = uv?.[k];
      const dd = lits ? { ...d, lit: dress({ ...l, lit: lits[k]! }).lit } : d;
      this.vertex(p, dd, v, n, at ? at[0] : plane === 0 ? v[2] : v[0], at ? at[1] : plane === 1 ? v[2] : v[1]);
    }
    p.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  private timber(l: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip: string): void {
    const lo = [x0, y0, z0];
    const size = [x1 - x0, y1 - y0, z1 - z0];
    const long = size.indexOf(Math.max(...size));
    const board = metres(LAYER.deck) / BOARDS;
    // which board, from where it stands, so no two neighbours match
    const n = Math.abs(Math.floor(x0 * 7.1 + z0 * 13.7 + y0 * 3.3)) % BOARDS;
    const face = (axis: number, corners: [V3, V3, V3, V3]) => {
      const across = [0, 1, 2].find((a) => a !== axis && a !== long) ?? long;
      const wide = size[across]!;
      // (a broad face shows as many boards as it is wide)
      const fit = wide > board * 0.86 ? 1 : 0;
      this.quad(
        l,
        ...corners,
        corners.map((c) => {
          const a = c[across]! - lo[across]!;
          return [(axis === long ? c[(long + 1) % 3]! : c[long]!) + n * 0.37, fit ? a + n * board : (n + 0.5) * board + a - wide / 2] as const;
        }),
      );
    };
    if (!skip.includes('X')) face(0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
    if (!skip.includes('x')) face(0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    if (!skip.includes('Y')) face(1, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]);
    if (!skip.includes('y') && y0 > 0.03) face(1, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    if (!skip.includes('Z')) face(2, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    if (!skip.includes('z')) face(2, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
  }

  /** An axis-aligned box by its corners. `skip`: faces nobody will see (x: the -x side, X: the +x side ...). */
  box(l: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = ''): void {
    // a timber: its grain runs along it, and all of a thin one is cut from one board
    if (l.of === 'deck' && Math.min(x1 - x0, y1 - y0, z1 - z0) < 0.13) return this.timber(l, x0, x1, y0, y1, z0, z1, skip);
    if (!skip.includes('X')) this.quad(l, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes('x')) this.quad(l, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('Y')) this.quad(l, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('y') && y0 > 0.03) this.quad(l, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!skip.includes('Z')) this.quad(l, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (!skip.includes('z')) this.quad(l, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  }

  /** Any geometry, moved by `m`: its picture laid by the world's metres, or by its own UVs (metres) with `own`. */
  add(geo: THREE.BufferGeometry, l: Look, m?: THREE.Matrix4, own = false): void {
    const d = dress(l);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new THREE.Vector3());
    const p = this.at(c.x, c.z);
    for (let i = 0; i < pos.count; i += 3) {
      const base = p.pos.length / 3;
      let [nx, ny, nz] = [0, 0, 0];
      for (let j = 0; j < 3; j++) {
        nx += nor.getX(i + j);
        ny += nor.getY(i + j);
        nz += nor.getZ(i + j);
      }
      [nx, ny, nz] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
      const plane = ny >= Math.max(nx, nz) ? 1 : nx >= nz ? 0 : 2;
      for (let j = i; j < i + 3; j++) {
        const v: V3 = [pos.getX(j), pos.getY(j), pos.getZ(j)];
        const [u, w] = own && uv ? [uv.getX(j), uv.getY(j)] : [plane === 0 ? v[2] : v[0], plane === 1 ? v[2] : v[1]];
        this.vertex(p, d, v, [nor.getX(j), nor.getY(j), nor.getZ(j)], u, w);
      }
      p.index.push(base, base + 1, base + 2);
    }
    if (g !== geo) g.dispose();
  }

  /** Everything so far as one mesh, under `parent`. */
  build(parent: THREE.Object3D, name: string, q: Quality): THREE.BatchedMesh | null {
    const list = [...this.parts.values()].filter((p) => p.index.length);
    this.parts.clear();
    if (!list.length) return null;
    const mesh = new THREE.BatchedMesh(
      list.length,
      list.reduce((n, p) => n + p.pos.length / 3, 0),
      list.reduce((n, p) => n + p.index.length, 0),
      surfaceMaterial(q),
    );
    mesh.name = `${name}:skin`;
    const id = new THREE.Matrix4();
    for (const p of list) {
      const g = p.geometry();
      mesh.setMatrixAt(mesh.addInstance(mesh.addGeometry(g)), id);
      g.dispose();
    }
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
    this.mesh = mesh;
    return mesh;
  }
}
