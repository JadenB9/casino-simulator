// A folding café chair: teak slats on two crossed frames of flat steel. Built here because the scan
// the pack has of one lost its legs when it was thinned, and its back stood on the table's side.
// It faces +z, its seat at 0.45 m (roof-garden.ts CHAIR, shops.ts).

import * as THREE from 'three';

/** UVs as the pack keeps them: metres over this (pack.ts). */
const UV_RANGE = 8;
/** The deck's picture: twelve boards to its 1.8 m; a slat is cut from the middle of one. */
const BOARD = 0.15;

type Part = [THREE.BufferGeometry, string];

/** Boxes gathered into one shape: where, how big, its colour, and which board it is cut from. */
class Boxes {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];

  add(w: number, h: number, d: number, at: THREE.Matrix4, color: readonly [number, number, number], board = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const from = this.pos.length / 3;
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    const turn = new THREE.Matrix3().getNormalMatrix(at);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      q.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
      // the grain runs along the box, whichever face
      this.uv.push((v.x + board * 0.43) / UV_RANGE, ((board + 0.5) * BOARD + v.z + v.y) / UV_RANGE);
      v.applyMatrix4(at);
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(q.x, q.y, q.z);
      // (what faces the floor is in the chair's own shade)
      const k = q.y < -0.5 ? 0.45 : 1;
      this.col.push(color[0] * k, color[1] * k, color[2] * k);
    }
    for (let i = 0; i < g.index!.count; i++) this.idx.push(g.index!.getX(i) + from);
    g.dispose();
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, a, k] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
    g.setIndex(this.idx);
    g.userData.matrix = new THREE.Matrix4();
    return g;
  }
}

const IRON = [0.05, 0.05, 0.055] as const;

/** The chair's parts by their surface (pack.ts MADE). */
export function cafeChair(): Part[] {
  const wood = new Boxes();
  const iron = new Boxes();
  const turned = (x: number, y: number, z: number, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z);
  // a flat bar from (y0, z0) to (y1, z1) at either side
  const bar = (x: number, y0: number, z0: number, y1: number, z1: number) => {
    const len = Math.hypot(y1 - y0, z1 - z0);
    for (const s of [-1, 1]) iron.add(0.008, len, 0.022, turned(s * x, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0)), IRON);
  };
  const rung = (x: number, y: number, z: number) => iron.add(x * 2, 0.014, 0.014, turned(0, y, z), IRON);
  // the long frame: from the front feet up through the seat's back edge to the top of the back
  const lean = (y: number) => 0.235 - (y / 0.86) * 0.52;
  bar(0.205, 0.005, lean(0.005), 0.86, lean(0.86));
  // the short one: from the back feet up to under the seat's front edge
  bar(0.188, 0.005, -0.25, 0.428, 0.17);
  rung(0.205, 0.06, lean(0.06));
  rung(0.188, 0.06, -0.196);
  rung(0.188, 0.428, 0.17);
  rung(0.205, 0.428, lean(0.428));
  // the seat: rails under nine slats
  for (const s of [-1, 1]) iron.add(0.008, 0.02, 0.4, turned(s * 0.172, 0.426, 0.005), IRON);
  for (let i = 0; i < 9; i++) wood.add(0.43, 0.014, 0.036, turned(0, 0.443, -0.18 + i * 0.0465), [0.72, 0.68, 0.64], i);
  // the back: four slats let into the long frame, leaning with it
  const tilt = Math.atan2(-0.52, 0.86);
  for (let i = 0; i < 4; i++) {
    const y = 0.6 + i * 0.075;
    wood.add(0.402, 0.05, 0.013, turned(0, y, lean(y) + 0.004, tilt), [0.72, 0.68, 0.64], 9 + (i % 3));
  }
  return [[wood.done(), 'slat'], [iron.done(), 'iron']];
}
