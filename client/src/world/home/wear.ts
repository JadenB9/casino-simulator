// 2.2: the games from the floors (world/play/: the billiard table, the arcade's machines) in an
// apartment's own materials. They're built in code for the city's one material; here each face goes
// to the flat's paint, metal, felt or wood by what it's said to be made of, so a pool table is lit by
// the same lamps and mirrors the same room as the sofa next to it.

import * as THREE from 'three';
import type { Mats } from '../materials.ts';
import type { Look } from '../city/street/skin.ts';
import { homeMat } from './look.ts';

/** UVs are kept as metres over this (look.ts UV_RANGE), a corner's glow as the root of it over 16 (GLOW). */
const UV_RANGE = 8;
const GLOW = 16;

interface Faces {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
}

/** What a look is made of here, if nothing says otherwise. */
export function finishOf(l: Look): string {
  if ((l.metal ?? 0) > 0.5) return (l.rough ?? 0.5) < 0.24 ? 'metal' : 'satin';
  const rough = l.rough ?? 0.7;
  return rough > 0.94 ? 'felt' : rough <= 0.5 ? 'paint' : 'matte';
}

const _c = new THREE.Color();

export class Wear {
  private readonly by = new Map<string, Faces>();
  constructor(private readonly of: (l: Look) => string = finishOf) {}

  private faces(finish: string): Faces {
    let f = this.by.get(finish);
    if (!f) this.by.set(finish, (f = { pos: [], nor: [], uv: [], col: [] }));
    return f;
  }

  /** Any geometry made of `l`, moved by `m` (buildTable's and buildMachines' `add`). */
  readonly add = (geo: THREE.BufferGeometry, l: Look, m?: THREE.Matrix4): void => {
    const f = this.faces(this.of(l));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    _c.set(l.tint ?? '#ffffff');
    const lit = l.lit ? Math.max(...l.lit) : 0;
    const col = [Math.sqrt(_c.r), Math.sqrt(_c.g), Math.sqrt(_c.b), Math.min(1, Math.sqrt(lit / Math.PI / GLOW))];
    for (let i = 0; i < pos.count; i += 3) {
      const n = [0, 1, 2].map((k) => Math.abs([nor.getX(i), nor.getY(i), nor.getZ(i)][k]!));
      const plane = n[1]! >= Math.max(n[0]!, n[2]!) ? 1 : n[0]! >= n[2]! ? 0 : 2;
      for (let j = i; j < i + 3; j++) {
        const [x, y, z] = [pos.getX(j), pos.getY(j), pos.getZ(j)];
        f.pos.push(x, y, z);
        f.nor.push(nor.getX(j), nor.getY(j), nor.getZ(j));
        f.uv.push((plane === 0 ? z : x) / UV_RANGE, (plane === 1 ? z : y) / UV_RANGE);
        f.col.push(...col);
      }
    }
    g.dispose();
  };

  /** The dark under something standing over x0..x1, z0..z1 of `m`, soft at its edge. */
  shadow(m: THREE.Matrix4, x0: number, x1: number, z0: number, z1: number, dark = 0.62, soft = 0.22): void {
    const f = this.faces('shadow');
    const v = new THREE.Vector3();
    const inner = [[x0 + soft, z0 + soft], [x1 - soft, z0 + soft], [x1 - soft, z1 - soft], [x0 + soft, z1 - soft]] as const;
    const outer = [[x0 - soft, z0 - soft], [x1 + soft, z0 - soft], [x1 + soft, z1 + soft], [x0 - soft, z1 + soft]] as const;
    const corner = ([x, z]: readonly [number, number], a: number) => {
      v.set(x, 0.004, z).applyMatrix4(m);
      f.pos.push(v.x, v.y, v.z);
      f.nor.push(0, 1, 0);
      f.uv.push(0, 0);
      f.col.push(0, 0, 0, a);
    };
    const quad = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number], ka: number, kb: number) => {
      for (const [p, k] of [[a, ka], [d, kb], [c, kb], [a, ka], [c, kb], [b, ka]] as const) corner(p, k);
    };
    quad(inner[0], inner[1], inner[2], inner[3], dark, dark);
    for (let i = 0; i < 4; i++) quad(outer[i]!, outer[(i + 1) % 4]!, inner[(i + 1) % 4]!, inner[i]!, 0, dark);
  }

  /** One mesh a material; the geometry is the caller's to let go. */
  build(mats: Mats): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [finish, f] of this.by) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(f.pos), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(f.nor.map((v) => Math.round(v * 127))), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(f.uv), 2));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(f.col.map((v) => Math.round(v * 255))), 4, true));
      const mesh = new THREE.Mesh(g, homeMat(mats, finish));
      mesh.name = `home:worn-${finish}`;
      if (finish === 'shadow') mesh.renderOrder = -3;
      out.push(mesh);
    }
    return out;
  }
}
