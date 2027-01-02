// The car models: made from openly licensed ones by scripts/assets-cars.mjs (docs/CREDITS.md says
// whose), each in three weights. The light ones, all in one file, come in with the floor: parked
// cars, traffic, and what a car is until its own file is here (on Low the lightest do, and the
// light ones when you first walk into the garage). The full one of a car you look at
// (the showroom, the curb, your garage, your own on the road) is fetched when it's first wanted:
// loadCar(). A car's size is known from the start (sizes.ts), so nothing that places, parks or
// steers one waits for a file.
//
// A whole car is at most five draws (its paint, painted parts of a fixed colour, glass, lamps, and
// everything else, which share one sheet of pictures), its wheels one each; merged, a car park of
// them is the same few.

import * as THREE from 'three';
import { atOnce, type Making } from '../../render/slices.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_SIZES } from './sizes.ts';
import { CAR_SPECS } from './specs.ts';
import { unpack, type CarPart, type PackedCar } from './pack.ts';
import { boxReach, shadowGeometry } from '../grounding.ts';

/**
 * The materials there are (materials.ts makes them): a car's own parts, and plain ones for what's
 * built in the same materials (the podium, the garage's fittings). `on`: a car's lamps lit; `glow`:
 * a fitting that's a light.
 */
export type CarMat = CarPart | 'on' | 'pool' | 'trim' | 'metal' | 'glow';

/** A car, in pieces: the body's geometries per part, one wheel's, and where the four wheels go. */
export interface CarKit {
  body: ReadonlyMap<CarPart, THREE.BufferGeometry>;
  wheel: ReadonlyMap<CarPart, THREE.BufferGeometry>;
  wheels: THREE.Vector3[];
  /** How the one wheel is scaled for each place: across its width, and round. */
  wheelScale: THREE.Vector3[];
  length: number;
  width: number;
  height: number;
  /** The car as you'd walk round it (else the light one). */
  full: boolean;
}

const NONE: ReadonlyMap<CarPart, THREE.BufferGeometry> = new Map();
/** The weights of a car's model (scripts/assets-cars.mjs). */
export type CarWeight = 'mini' | 'lite' | 'full';
const mini = new Map<string, CarKit>();
const lite = new Map<string, CarKit>();
const full = new Map<string, CarKit>();

function kitOf(id: string, from: PackedCar | null, isFull: boolean): CarKit {
  const s = CAR_SIZES[id];
  if (!s) throw new Error(`no car ${id}`);
  return {
    body: from?.body ?? NONE,
    wheel: from?.wheel ?? NONE,
    wheels: s.wheels.map((w) => new THREE.Vector3(w[0], w[1], w[2])),
    wheelScale: s.wheels.map((w) => new THREE.Vector3(w[4], w[3], w[3])),
    length: s.length,
    width: s.width,
    height: s.height,
    full: isFull,
  };
}

/** Cars out of a file, ready to use (the loaders below; the tests, from disk). */
export function takeCars(cars: readonly PackedCar[], weight: CarWeight): void {
  for (const c of cars) ({ mini, lite, full })[weight].set(c.id, kitOf(c.id, c, weight === 'full'));
}

async function fetchCars(file: string): Promise<PackedCar[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}assets/models/cars/${file}.bin`);
  if (!res.ok) throw new Error(`${file}.bin: ${res.status}`);
  return unpack(await res.arrayBuffer());
}

const packs = new Map<CarWeight, Promise<void>>();
/** Every car's light model, or its lightest (each once; the floor waits for the one it uses). */
export function loadLiteCars(weight: 'lite' | 'mini' = 'lite'): Promise<void> {
  let p = packs.get(weight);
  if (!p) {
    p = fetchCars(weight).then((cars) => takeCars(cars, weight));
    packs.set(weight, p);
    p.catch(() => packs.delete(weight));
  }
  return p;
}

const coming = new Map<string, Promise<boolean>>();
/** A car's full model, fetched once: true when it's in (false: it couldn't be had; the light one stays). */
export function loadCar(id: string): Promise<boolean> {
  if (full.has(id)) return Promise.resolve(true);
  if (!CAR_SIZES[id]) return Promise.resolve(false);
  let p = coming.get(id);
  if (!p) {
    p = fetchCars(id).then(
      (cars) => {
        takeCars(cars, 'full');
        return true;
      },
      (err) => {
        console.warn('a car failed to load', err);
        coming.delete(id);
        return false;
      },
    );
    coming.set(id, p);
  }
  return p;
}

const bare = new Map<string, CarKit>();
/**
 * The car's pieces: the best model that's here, or with `light` the one the floor came with (one
 * of many, seen from a distance); before any is in, only its sizes.
 */
export function carKit(id: string, light = false): CarKit {
  const kit = (light ? mini.get(id) : full.get(id)) ?? lite.get(id) ?? mini.get(id) ?? bare.get(id);
  if (kit) return kit;
  const b = kitOf(id, null, false);
  bare.set(id, b);
  return b;
}

const flipY = new THREE.Matrix4().makeRotationY(Math.PI);
const tmpM = new THREE.Matrix4();

/** Where each wheel sits and faces: the right ones turned round so their faces look out. */
export function wheelMatrix(kit: CarKit, i: number, spin = 0): THREE.Matrix4 {
  const p = kit.wheels[i]!;
  const m = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z);
  if (p.x < 0) m.multiply(flipY);
  if (spin) m.multiply(tmpM.makeRotationX(p.x < 0 ? -spin : spin));
  return m.scale(kit.wheelScale[i]!);
}

const shadows = new Map<string, THREE.BufferGeometry>();

/**
 * v8: a car's contact shadow on the ground under it, in its own frame: dark between the wheels,
 * soft out past the body (world/grounding.ts draws the floor's the same way). Built once per car
 * and shared.
 */
export function carShadow(id: string): THREE.BufferGeometry {
  let g = shadows.get(id);
  if (!g) {
    const kit = carKit(id);
    g = shadowGeometry({ x: 0, z: 0, yaw: 0, reach: boxReach(kit.width * 0.94, kit.length * 0.95, 16), k: 0.62, spread: 0.34, core: 0.82, room: '' });
    shadows.set(id, g);
  }
  return g;
}

/** The pool of light a car's neon throws on the ground round it (the shadow's soft shape, lit), or null. */
function neonPool(id: string): THREE.BufferGeometry | null {
  const colour = CAR_SPECS[id]?.underglow;
  if (!colour) return null;
  const kit = carKit(id);
  const g = shadowGeometry({ x: 0, z: 0, yaw: 0, reach: boxReach(kit.width * 1.02, kit.length * 0.98, 16), k: 1, spread: 1.1, core: 0.7, room: '' }).translate(0, 0.004, 0);
  const c = new THREE.Color(colour);
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  return g;
}

/** One placed car in a merged set: which car, its paint, and where it stands. */
export interface Placed {
  id: string;
  paint?: string;
  matrix: THREE.Matrix4;
  /** The light build (parked cars, traffic). */
  lite?: boolean;
  /** Its lamps lit (driven), and its neon with them. */
  on?: boolean;
}

interface Piece {
  geo: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  tint: THREE.Color | null;
}

const _v = new THREE.Vector3();
const _n = new THREE.Matrix3();

/** Pieces as one geometry: positions as they are, normals in bytes, colours in 16 bits. */
function merge(list: readonly Piece[]): THREE.BufferGeometry {
  let verts = 0;
  let corners = 0;
  const uvs = list.some((p) => p.geo.getAttribute('uv'));
  for (const { geo } of list) {
    verts += geo.getAttribute('position').count;
    corners += geo.index ? geo.index.count : geo.getAttribute('position').count;
  }
  const pos = new Float32Array(verts * 3);
  const nor = new Int8Array(verts * 4);
  const col = new Uint16Array(verts * 4).fill(65535);
  const uv = uvs ? new Uint16Array(verts * 2) : null;
  const idx = verts > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let v = 0;
  let c = 0;
  for (const { geo, matrix, tint } of list) {
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const k = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
    const t = uv && geo.getAttribute('uv');
    _n.getNormalMatrix(matrix);
    const turned = matrix.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      const o = v + i;
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(pos, o * 3);
      if (n) _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize();
      else _v.set(0, 1, 0);
      nor[o * 4] = Math.round(_v.x * 127);
      nor[o * 4 + 1] = Math.round(_v.y * 127);
      nor[o * 4 + 2] = Math.round(_v.z * 127);
      if (k) {
        col[o * 4] = Math.round(k.getX(i) * 65535);
        col[o * 4 + 1] = Math.round(k.getY(i) * 65535);
        col[o * 4 + 2] = Math.round(k.getZ(i) * 65535);
      }
      if (tint) {
        col[o * 4] = Math.round(col[o * 4]! * tint.r);
        col[o * 4 + 1] = Math.round(col[o * 4 + 1]! * tint.g);
        col[o * 4 + 2] = Math.round(col[o * 4 + 2]! * tint.b);
      }
      if (t) {
        uv[o * 2] = Math.round(t.getX(i) * 65535);
        uv[o * 2 + 1] = Math.round(t.getY(i) * 65535);
      }
    }
    const from = geo.index;
    const m = from ? from.count : p.count;
    for (let i = 0; i < m; i++) {
      // (a mirrored piece's triangles go round the other way)
      const at = turned ? i + (i % 3 === 1 ? 1 : i % 3 === 2 ? -1 : 0) : i;
      idx[c + i] = v + (from ? from.getX(at) : at);
    }
    v += p.count;
    c += m;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

/**
 * Pieces merged into one geometry per material: cars (a car park, a showroom) and anything else
 * built in the cars' materials (lamp posts, the valet's podium, the garage's fittings), so however
 * many there are, it's one draw call per material.
 */
export class MatBatch {
  private readonly lists = new Map<CarMat, Piece[]>();
  /** Each car's shadow on the ground, placed (shadows() merges them). */
  private readonly shadowList: THREE.BufferGeometry[] = [];
  private readonly own: THREE.BufferGeometry[] = [];

  /** A piece in a plain material, its colour in the vertices. */
  add(mat: 'trim' | 'metal' | 'glow', geo: THREE.BufferGeometry, color = '#ffffff', matrix = new THREE.Matrix4()): this {
    this.put(mat, { geo, matrix, tint: new THREE.Color(color) });
    this.own.push(geo);
    return this;
  }

  /** A car's body (in the paint given, or its own), without its wheels. */
  body(c: Placed): this {
    const kit = carKit(c.id, c.lite);
    const paint = new THREE.Color(c.paint ?? CAR_SPECS[c.id]!.paint);
    for (const [part, geo] of kit.body) this.put(part === 'lens' && c.on ? 'on' : part, { geo, matrix: c.matrix, tint: part === 'paint' ? paint : null });
    const pool = c.on ? neonPool(c.id) : null;
    if (pool) {
      this.put('pool', { geo: pool, matrix: c.matrix, tint: null });
      this.own.push(pool);
    }
    return this;
  }

  /** One of its wheels, as it would stand at the middle of its axle's end. */
  wheel(id: string, matrix: THREE.Matrix4, light = false): this {
    for (const [part, geo] of carKit(id, light).wheel) this.put(part, { geo, matrix, tint: null });
    return this;
  }

  car(c: Placed): this {
    this.body(c);
    const kit = carKit(c.id, c.lite);
    for (let i = 0; i < 4; i++) this.wheel(c.id, new THREE.Matrix4().multiplyMatrices(c.matrix, wheelMatrix(kit, i)), c.lite);
    this.shadowList.push(carShadow(c.id).clone().applyMatrix4(c.matrix));
    return this;
  }

  /** The cars' shadows so far as one geometry (draw it in CarMaterials.shadow), or null for none. */
  shadows(): THREE.BufferGeometry | null {
    if (this.shadowList.length === 0) return null;
    const g = mergeGeometries(this.shadowList, false);
    for (const x of this.shadowList) x.dispose();
    this.shadowList.length = 0;
    g?.computeBoundingSphere();
    return g;
  }

  build(): Map<CarMat, THREE.BufferGeometry> {
    return atOnce(this.buildSteps());
  }

  /** The same, a material at a time. */
  *buildSteps(): Making<Map<CarMat, THREE.BufferGeometry>> {
    const out = new Map<CarMat, THREE.BufferGeometry>();
    for (const [m, list] of this.lists) {
      out.set(m, merge(list));
      yield;
    }
    for (const g of this.own) g.dispose();
    this.own.length = 0;
    this.lists.clear();
    return out;
  }

  private put(m: CarMat, p: Piece): void {
    const l = this.lists.get(m) ?? [];
    l.push(p);
    this.lists.set(m, l);
  }
}

/** Many cars merged: one geometry per material. */
export function mergeCars(cars: readonly Placed[]): Map<CarMat, THREE.BufferGeometry> {
  const b = new MatBatch();
  for (const c of cars) b.car(c);
  return b.build();
}
