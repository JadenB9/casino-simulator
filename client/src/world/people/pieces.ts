// Loading people: the rig files (a skeleton in its bind pose, and the mocap clips) and the pieces
// (a body or a head: a mesh skinned to that skeleton by bone number, and its images), and putting a
// body and a head together into the one mesh a character is cloned from.
//
// A piece's file holds its vertices once and two lists of triangles over them: the full one, and a
// third as many for further off. Joined, a person is one skinned mesh of two groups (the body's
// material, the head's), so two draw calls near or far. On Low the `-low` files are fetched
// instead: a quarter of the triangles, half-size images, no normals.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelBytes } from '../../render/model-bytes.ts';
import type { Body } from '../../../../shared/src/look.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { Cast } from './cast.ts';

export const MODEL_BASE = `${import.meta.env.BASE_URL}assets/models/`;

/** What a vertex is made of (the pieces' _KIND, scripts/people/texture.mjs): hair is painted on the scalp, locks stand off it. */
export const KIND = { fixed: 0, top: 1, bottom: 2, shoes: 3, skin: 4, hair: 5, eye: 6, lash: 7, locks: 8 } as const;

/** A piece's images: colour (in tinted regions its detail alone), which tint goes where, and relief with roughness in blue (High). */
export interface PieceMaps {
  color: THREE.Texture;
  mask: THREE.Texture;
  relief: THREE.Texture | null;
}

interface Mesh {
  pos: Float32Array;
  nor: Int8Array;
  uv: Uint16Array;
  joint: Uint8Array;
  weight: Uint8Array;
  /** Four to a vertex: its KIND, and how far it goes with an opening mouth (0-255). */
  kind: Uint8Array;
  count: number;
}

interface Piece {
  mesh: Mesh;
  /** The triangles, near first. */
  lods: Uint32Array[];
  badge: { mesh: Mesh; index: Uint32Array } | null;
  maps: PieceMaps;
  mouth: THREE.Vector3 | null;
}

interface Rig {
  root: THREE.Object3D;
  /** Bone names in the order the pieces number them (dots dropped, as the loader spells them). */
  bones: string[];
  clips: THREE.AnimationClip[];
}

/** A person ready to clone: see Characters.template(). */
export interface Built {
  root: THREE.Object3D;
  /** The mesh near, and the same vertices with fewer triangles further off. Group 0 is the body's, 1 the head's. */
  geometry: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** Per vertex, what it is made of (KIND). */
  kind: Uint8Array;
  clips: THREE.AnimationClip[];
  height: number;
  body: PieceMaps;
  head: PieceMaps;
  /** The middle of the lips, at rest. */
  mouth: THREE.Vector3;
}

/** Copy an accessor's numbers, whatever they were packed as, into `out` through `f`. */
function read(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number, f: (x: number, i: number) => void): void {
  for (let i = 0; i < a.count; i++) for (let e = 0; e < size; e++) f(a.getComponent(i, e), i * size + e);
}

function meshOf(g: THREE.BufferGeometry, scale: number): Mesh {
  const count = g.getAttribute('position').count;
  const m: Mesh = {
    count,
    pos: new Float32Array(count * 3),
    nor: new Int8Array(count * 4),
    uv: new Uint16Array(count * 2),
    joint: new Uint8Array(count * 4),
    weight: new Uint8Array(count * 4),
    kind: new Uint8Array(count * 4),
  };
  read(g.getAttribute('position'), 3, (x, i) => (m.pos[i] = x * scale));
  const n = g.getAttribute('normal');
  for (let i = 0; i < count; i++) for (let e = 0; e < 3; e++) m.nor[i * 4 + e] = Math.round(n.getComponent(i, e) * 127);
  read(g.getAttribute('uv'), 2, (x, i) => (m.uv[i] = Math.round(x * 65535)));
  read(g.getAttribute('skinIndex'), 4, (x, i) => (m.joint[i] = x));
  read(g.getAttribute('skinWeight'), 4, (x, i) => (m.weight[i] = Math.round(x * 255)));
  const k = g.getAttribute('_kind');
  if (k) for (let i = 0; i < count; i++) for (let e = 0; e < 2; e++) m.kind[i * 4 + e] = k.getComponent(i, e);
  return m;
}

/** Files fetched and parsed once each, per quality. */
export class Pieces {
  private readonly loader = new GLTFLoader();
  private readonly pieces = new Map<string, Promise<Piece>>();
  private readonly rigs = new Map<Body, Promise<Rig>>();

  rig(body: Body): Promise<Rig> {
    let r = this.rigs.get(body);
    if (!r) {
      r = this.parse(`person-rig-${body}.glb`).then((gltf) => {
        const json = (gltf.parser as unknown as { json: { nodes: { name?: string }[] } }).json;
        return { root: gltf.scene, bones: json.nodes.map((n) => THREE.PropertyBinding.sanitizeNodeName(n.name ?? '')), clips: gltf.animations };
      });
      r.catch(() => this.rigs.delete(body));
      this.rigs.set(body, r);
    }
    return r;
  }

  piece(name: string, quality: Quality): Promise<Piece> {
    const file = `person-${name}${quality === 'high' ? '' : '-low'}.glb`;
    let p = this.pieces.get(file);
    if (!p) {
      p = this.parse(file).then((gltf) => this.read(gltf.scene, file));
      p.catch(() => this.pieces.delete(file));
      this.pieces.set(file, p);
    }
    return p;
  }

  private async parse(file: string) {
    return this.loader.parseAsync(await modelBytes(MODEL_BASE + file), MODEL_BASE);
  }

  private read(scene: THREE.Object3D, file: string): Piece {
    scene.updateMatrixWorld(true);
    const lods: Uint32Array[] = [];
    let mesh: Mesh | null = null;
    let badge: Piece['badge'] = null;
    let mat: THREE.MeshStandardMaterial | null = null;
    let mouth: THREE.Vector3 | null = null;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry;
      const scale = m.matrixWorld.elements[0]!;
      const index = Uint32Array.from(g.getIndex()!.array);
      if (g.userData.part === 'badge') badge = { mesh: meshOf(g, scale), index };
      else {
        mesh ??= meshOf(g, scale);
        lods.push(index);
      }
      mat = m.material as THREE.MeshStandardMaterial;
      const lips = (m.userData.mouth ?? m.parent?.userData.mouth) as number[] | undefined;
      if (lips) mouth = new THREE.Vector3().fromArray(lips);
    });
    const m = mat as THREE.MeshStandardMaterial | null;
    if (!mesh || !m?.map || !m.aoMap) throw new Error(`${file}: not a person's piece`);
    for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 4;
    const maps: PieceMaps = { color: m.map, mask: m.aoMap, relief: m.normalMap };
    m.dispose();
    return { mesh, lods, badge, maps, mouth };
  }

  /** A body and a head on their rig. */
  async build(sex: Body, cast: Cast, quality: Quality): Promise<Built> {
    const [rig, body, head] = await Promise.all([this.rig(sex), this.piece(cast.body, quality), this.piece(`head-${cast.head}`, quality)]);
    const badge = cast.badge ? body.badge : null;
    const parts = [body.mesh, ...(badge ? [badge.mesh] : []), head.mesh];
    const count = parts.reduce((s, p) => s + p.count, 0);
    const join = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(out: T, of: (m: Mesh) => ArrayLike<number>): T => {
      let at = 0;
      for (const p of parts) {
        out.set(of(p), at);
        at += of(p).length;
      }
      return out;
    };
    const kinds = join(new Uint8Array(count * 4), (m) => m.kind);
    const kind = Uint8Array.from({ length: count }, (_, i) => kinds[i * 4]!);
    const shared: [string, THREE.BufferAttribute][] = [
      ['position', new THREE.BufferAttribute(join(new Float32Array(count * 3), (m) => m.pos), 3)],
      ['normal', new THREE.BufferAttribute(join(new Int8Array(count * 4), (m) => m.nor), 4, true)],
      ['uv', new THREE.BufferAttribute(join(new Uint16Array(count * 2), (m) => m.uv), 2, true)],
      ['skinIndex', new THREE.BufferAttribute(join(new Uint8Array(count * 4), (m) => m.joint), 4)],
      ['skinWeight', new THREE.BufferAttribute(join(new Uint8Array(count * 4), (m) => m.weight), 4, true)],
      ['kind', new THREE.BufferAttribute(kinds, 4)],
    ];
    const headAt = count - head.mesh.count;
    const geometry = (lod: number): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of shared) g.setAttribute(name, a);
      const b = body.lods[Math.min(lod, body.lods.length - 1)]!;
      const h = head.lods[Math.min(lod, head.lods.length - 1)]!;
      const pin = badge ? badge.index : new Uint32Array(0);
      const index = new (count < 65536 ? Uint16Array : Uint32Array)(b.length + pin.length + h.length);
      index.set(b);
      pin.forEach((x, i) => (index[b.length + i] = x + body.mesh.count));
      h.forEach((x, i) => (index[b.length + pin.length + i] = x + headAt));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.addGroup(0, b.length + pin.length, 0);
      g.addGroup(b.length + pin.length, h.length, 1);
      // (the animation moves the skin: a sphere round anything a standing or sitting body does)
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3);
      return g;
    };
    const near = geometry(0);
    const root = rig.root.clone(true);
    root.updateMatrixWorld(true);
    const bones = rig.bones.map((n) => root.getObjectByName(n) as THREE.Bone);
    const mesh = new THREE.SkinnedMesh(near, []);
    mesh.name = 'body';
    root.add(mesh);
    mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
    let height = 0;
    for (let i = 1; i < count * 3; i += 3) height = Math.max(height, shared[0]![1].array[i]!);
    return { root, geometry: near, far: body.lods.length > 1 ? geometry(1) : near, kind, clips: rig.clips, height, body: body.maps, head: head.maps, mouth: head.mouth ?? new THREE.Vector3(0, 1.55, 0.12) };
  }
}
