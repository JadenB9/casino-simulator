// The car models' files, as scripts/assets-cars.mjs packs them: gzip of a header (JSON, its length
// first) and the parts' numbers. Positions are 14-bit steps of the part's own box, normals and
// colours a byte each, uvs 16-bit; each array is stored as differences, its bytes sorted by place,
// which is what lets a car travel in a couple of hundred kilobytes. Opened with the browser's own
// gzip, into geometries.

import * as THREE from 'three';

/** What a car is drawn with: its own paint, painted parts that keep their colour, glass, dark glass, lamps, the rest. */
export type CarPart = 'paint' | 'accent' | 'window' | 'tint' | 'lens' | 'skin';

export interface PackedCar {
  id: string;
  body: Map<CarPart, THREE.BufferGeometry>;
  /** One wheel: its middle at 0, the axle along x, its face towards +x. */
  wheel: Map<CarPart, THREE.BufferGeometry>;
}

type At = readonly [from: number, count: number];
interface Part {
  min: readonly number[];
  size: readonly number[];
  p: At;
  n: At;
  c?: At;
  flat?: readonly number[];
  t?: At;
  i: At;
  big?: boolean;
}
interface Head {
  kits: { id: string; body: Record<string, Part>; wheel: Record<string, Part> }[];
}

/** An array back from its bytes sorted by place (all the low ones first). */
function gather<T extends Int16Array | Uint16Array | Uint32Array | Int8Array | Uint8Array>(bytes: Uint8Array, [from, count]: At, make: { new (n: number): T; BYTES_PER_ELEMENT: number }): T {
  const out = new make(count);
  const to = new Uint8Array(out.buffer);
  const s = make.BYTES_PER_ELEMENT;
  for (let b = 0, at = from; b < s; b++) for (let i = 0, o = b; i < count; i++, o += s) to[o] = bytes[at++]!;
  return out;
}
/** Differences back into values (each against the same component of the corner before). */
function sum<T extends Int16Array | Uint16Array | Int8Array | Uint8Array>(a: T, stride: number): T {
  for (let i = stride; i < a.length; i++) a[i] = a[i]! + a[i - stride]!;
  return a;
}

/** sRGB bytes as 16-bit linear light (a black tyre's colour is under one step of 8 bits). */
const LINEAR = Uint16Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return Math.round(65535 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
});

function geometry(bytes: Uint8Array, part: Part): THREE.BufferGeometry {
  const q = sum(gather(bytes, part.p, Int16Array), 3);
  const n = q.length / 3;
  const pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = part.min[i % 3]! + (q[i]! / 16383) * part.size[i % 3]!;
  const qn = sum(gather(bytes, part.n, Int8Array), 3);
  const nor = new Int8Array(n * 4);
  const c = part.c ? sum(gather(bytes, part.c, Uint8Array), 3) : null;
  const col = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      nor[i * 4 + k] = qn[i * 3 + k]!;
      col[i * 4 + k] = LINEAR[c ? c[i * 3 + k]! : part.flat![k]!]!;
    }
    col[i * 4 + 3] = 65535;
  }
  const z = part.big ? gather(bytes, part.i, Uint32Array) : gather(bytes, part.i, Uint16Array);
  const idx = n > 65535 ? new Uint32Array(z.length) : new Uint16Array(z.length);
  for (let i = 0, last = 0; i < z.length; i++) idx[i] = last += z[i]! & 1 ? -((z[i]! + 1) / 2) : z[i]! / 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (part.t) g.setAttribute('uv', new THREE.BufferAttribute(sum(gather(bytes, part.t, Uint16Array), 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** The cars in a file (its bytes as they came: gzip). */
export async function unpack(file: ArrayBuffer): Promise<PackedCar[]> {
  const open = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'));
  const raw = await new Response(open).arrayBuffer();
  const len = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))) as Head;
  const bytes = new Uint8Array(raw, 4 + len);
  const parts = (from: Record<string, Part>) => new Map(Object.entries(from).map(([k, p]) => [k as CarPart, geometry(bytes, p)]));
  return head.kits.map((k) => ({ id: k.id, body: parts(k.body), wheel: parts(k.wheel) }));
}
