// Loose props (palms, plants and their planters, bar stools, couches, coffee tables, bottles,
// glasses, lamps, chandeliers), scaled to a real size and drawn instanced: one draw call per part
// of each prop, however many stand on the floor. All but the chandeliers are pieces of the
// furniture packs (pieces.ts). Chandeliers are the Quaternius piece on Low and a Poly
// Haven hero chandelier on High (loaded only when High is on), where their crystal and brass
// catch the light now and then: brief glints, all of them one point cloud and one draw call.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Quality } from '../render/engine3d.ts';
import type { PropKind, PropPlace } from './decor.ts';
import type { Chandelier } from './room.ts';
import { hdr } from './materials.ts';
import { MODEL_BASE } from './characters.ts';
import { BAR_STOOL, FURNITURE } from './furniture-spec.ts';
import { PALM_PLANTER, PLANTER } from './layout.ts';
import { loadPieces, piece, pieceMaterial } from './pieces.ts';
import { modelBytes } from '../render/model-bytes.ts';
import { calmUniform } from '../app/comfort.ts';

/** Each prop's piece in the furniture packs (pieces.ts), and the size it's built at: what `size` measures. */
const PIECES: Record<Exclude<PropKind, 'chandelier'>, { piece: string; built: number }> = {
  stool: { piece: 'bar-stool', built: BAR_STOOL.h },
  couch: { piece: 'sofa', built: FURNITURE.sofa.w },
  coffee: { piece: 'coffee', built: FURNITURE.coffee.w },
  palm: { piece: 'palm', built: 1 },
  'plant-a': { piece: 'plant-a', built: 1 },
  'plant-b': { piece: 'plant-b', built: 1 },
  planter: { piece: 'planter', built: PLANTER.r },
  'planter-palm': { piece: 'planter-palm', built: PALM_PLANTER.r },
  'lamp-floor': { piece: 'lamp-floor', built: FURNITURE.lamp.h },
  'bottle-tall': { piece: 'bottle-tall', built: 0.34 },
  'bottle-red': { piece: 'bottle-red', built: 0.3 },
  'bottle-white': { piece: 'bottle-white', built: 0.3 },
  'bottle-whisky': { piece: 'bottle-whisky', built: 0.236 },
  'bottle-cognac': { piece: 'bottle-cognac', built: 0.216 },
  'bottle-gin': { piece: 'bottle-gin', built: 0.248 },
  'bottle-liqueur': { piece: 'bottle-liqueur', built: 0.312 },
  'bottle-rum': { piece: 'bottle-rum', built: 0.275 },
  'glass-cocktail': { piece: 'glass-cocktail', built: 0.17 },
  'glass-rocks': { piece: 'glass-rocks', built: 0.09 },
  'glass-wine': { piece: 'glass-wine', built: 0.195 },
};

/** Materials that should glow: lamp shades and bulbs. */
const GLOWS: Record<string, THREE.Color> = {
  Light: hdr('#ffe2b0', 2.4),
  Chandelier_02_bulb: hdr('#ffe6c0', 3.2),
};

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
}

/** One kind's instanced meshes (a mesh per part), where each piece stands and in which room. */
interface Set {
  meshes: THREE.InstancedMesh[];
  parts: Part[];
  at: THREE.Matrix4[];
  rooms: string[];
}

export class Props {
  readonly group = new THREE.Group();
  private loader = new GLTFLoader();
  private highChandeliers: THREE.Object3D | null = null;
  private sparkle: THREE.Points | null = null;
  private readonly sparkleUniforms = { uTime: { value: 0 }, uScale: { value: 400 }, uColor: { value: hdr('#fff1d6', 3.4) }, uCalm: calmUniform };
  private lowChandeliers: THREE.Object3D | null = null;
  private lambert = new Map<THREE.Material, THREE.Material>();
  private standard = new Map<THREE.Material, THREE.Material>();
  private quality: Quality;
  private readonly sets: Set[] = [];
  private visible: globalThis.Set<string> | null = null;

  constructor(quality: Quality) {
    this.group.name = 'props';
    this.quality = quality;
  }

  async build(places: PropPlace[], chandeliers: Chandelier[]): Promise<void> {
    const byKind = new Map<PropKind, PropPlace[]>();
    for (const p of places) byKind.set(p.kind, [...(byKind.get(p.kind) ?? []), p]);
    this.places = byKind;
    await this.pieces();
    this.chandelierSpots = chandeliers;
    await this.chandeliers(this.quality);
  }

  private places = new Map<PropKind, PropPlace[]>();
  /** The pieces' meshes, by kind (made again when the quality changes). */
  private readonly drawn = new Map<PropKind, { group: THREE.Group; set: Set }>();

  /** Every piece where it stands, at this quality's shapes. */
  private async pieces(): Promise<void> {
    const q = this.quality;
    try {
      await loadPieces(q);
    } catch (err) {
      console.warn('props failed to load', err);
    }
    // (another change of quality came while this one loaded)
    if (q !== this.quality) return;
    for (const { group, set } of this.drawn.values()) {
      group.removeFromParent();
      for (const m of set.meshes) m.dispose();
      this.sets.splice(this.sets.indexOf(set), 1);
    }
    this.drawn.clear();
    for (const [kind, list] of this.places) {
      if (kind === 'chandelier') continue;
      const spec = PIECES[kind];
      const parts = piece(spec.piece, q)?.map((p) => ({ geometry: p.geo, material: pieceMaterial(p.mat, q), matrix: p.matrix }));
      if (!parts) continue;
      const at = list.map((p) => {
        const s = p.size / spec.built;
        return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(_up, p.ry), new THREE.Vector3(s, s, s));
      });
      const group = this.instance(kind, parts, at, list.map((p) => p.room), false);
      this.drawn.set(kind, { group, set: this.sets[this.sets.length - 1]! });
      this.group.add(group);
    }
  }

  private chandelierSpots: Chandelier[] = [];

  /** Hang chandeliers (top at each spot) for this quality, loading the High piece on first use. */
  private async chandeliers(q: Quality): Promise<void> {
    const spots = this.chandelierSpots;
    if (spots.length === 0) return;
    const make = async (file: string, scale: number) => {
      const { parts, size, min } = await this.load(file);
      const mats = spots.map((p) => {
        const s = (p.size * scale) / size.y;
        return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-(min.x + size.x / 2), -(min.y + size.y), -(min.z + size.z / 2)));
      });
      return this.instance(`chandelier:${file}`, parts, mats, spots.map((p) => p.room));
    };
    try {
      if (q === 'high' && !this.highChandeliers) {
        this.highChandeliers = await make('chandelier-high.glb', 1);
        this.group.add(this.highChandeliers);
        this.sparkle = this.glints(this.highChandeliers);
        if (this.sparkle) this.group.add(this.sparkle);
      }
      if (q === 'low' && !this.lowChandeliers) {
        this.lowChandeliers = await make('chandelier-low.glb', 0.95 / 1.5);
        this.group.add(this.lowChandeliers);
      }
    } catch (err) {
      console.warn('chandelier failed to load', err);
    }
    if (this.highChandeliers) this.highChandeliers.visible = q === 'high';
    if (this.sparkle) this.sparkle.visible = q === 'high';
    if (this.lowChandeliers) this.lowChandeliers.visible = q === 'low' || !this.highChandeliers;
  }

  /** Per frame: the glints' clock. */
  update(dt: number): void {
    this.sparkleUniforms.uTime.value += dt;
  }

  /** Hide or show the glints (they'd be stray dots in the floor's reflection capture). */
  set glinting(on: boolean) {
    if (this.sparkle) this.sparkle.visible = on && this.quality === 'high';
  }

  /**
   * Glints on the chandeliers: points scattered over each one's arms and drops (a seeded pick of
   * its own vertices), each flashing briefly at its own moment and rate. Additive and past the
   * bloom threshold at their peak, so a flash blooms a little and is gone.
   */
  private glints(chandeliers: THREE.Object3D): THREE.Points | null {
    const bodies = chandeliers.children.filter((c): c is THREE.InstancedMesh => (c as THREE.InstancedMesh).isInstancedMesh && !(c.userData.source as THREE.Material | undefined)?.name?.endsWith('bulb'));
    const body = bodies[0];
    if (!body) return null;
    const pos = body.geometry.attributes.position!;
    const PER = 40;
    let seed = 20260923;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const points: number[] = [];
    const phase: number[] = [];
    const speed: number[] = [];
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (let i = 0; i < body.count; i++) {
      body.getMatrixAt(i, m);
      for (let k = 0; k < PER; k++) {
        v.fromBufferAttribute(pos, Math.floor(rnd() * pos.count)).applyMatrix4(m);
        points.push(v.x, v.y, v.z);
        phase.push(rnd() * Math.PI * 2);
        speed.push(0.7 + rnd() * 1.6);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    g.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speed, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: this.sparkleUniforms,
      vertexShader: GLINT_VERTEX,
      fragmentShader: GLINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cloud = new THREE.Points(g, material);
    cloud.name = 'chandelier-glints';
    cloud.frustumCulled = false;
    // points are sized in pixels: the viewport's height over the view's height at one metre
    const size = new THREE.Vector2();
    cloud.onBeforeRender = (renderer, _scene, camera) => {
      renderer.getDrawingBufferSize(size);
      const fov = (camera as THREE.PerspectiveCamera).fov ?? 55;
      this.sparkleUniforms.uScale.value = size.y / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    };
    return cloud;
  }

  async setQuality(q: Quality): Promise<void> {
    if (q === this.quality) return;
    this.quality = q;
    await Promise.all([this.pieces(), this.chandeliers(q)]);
  }

  private instance(name: string, parts: Part[], at: THREE.Matrix4[], rooms: string[], loose = true): THREE.Group {
    const g = new THREE.Group();
    g.name = `prop:${name}`;
    const meshes: THREE.InstancedMesh[] = [];
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, loose ? this.materialFor(part.material, this.quality) : part.material, at.length);
      mesh.userData.source = part.material;
      // glass throws no shadow worth its draw
      mesh.castShadow = !part.material.transparent;
      mesh.receiveShadow = true;
      g.add(mesh);
      meshes.push(mesh);
    }
    const set: Set = { meshes, parts, at, rooms };
    this.sets.push(set);
    this.fill(set);
    return g;
  }

  /** Draw only the props standing in these rooms (null: all of them). */
  setRooms(rooms: globalThis.Set<string> | null): void {
    this.visible = rooms;
    for (const set of this.sets) this.fill(set);
  }

  /** Write the instances of the rooms on show, packed at the front. */
  private fill(set: Set): void {
    const m = new THREE.Matrix4();
    set.meshes.forEach((mesh, k) => {
      const part = set.parts[k]!;
      let n = 0;
      set.at.forEach((a, i) => {
        if (this.visible && !this.visible.has(set.rooms[i]!)) return;
        mesh.setMatrixAt(n++, m.multiplyMatrices(a, part.matrix));
      });
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }

  private cache = new Map<string, Promise<{ parts: Part[]; size: THREE.Vector3; min: THREE.Vector3 }>>();

  private load(file: string): Promise<{ parts: Part[]; size: THREE.Vector3; min: THREE.Vector3 }> {
    let p = this.cache.get(file);
    if (!p) {
      p = modelBytes(MODEL_BASE + file).then((bytes) => this.loader.parseAsync(bytes, MODEL_BASE)).then((gltf) => {
        const parts: Part[] = [];
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const src = mesh.material as THREE.MeshStandardMaterial;
          const glow = GLOWS[src.name];
          const material = glow ? new THREE.MeshBasicMaterial({ color: glow, map: src.map }) : src;
          // a bulb sits in its cup: drawn pulled toward the eye, so where their edges touch the cup
          // never shows through
          if (glow) Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
          material.name = src.name;
          parts.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone() });
        });
        const box = new THREE.Box3().setFromObject(gltf.scene);
        return { parts, size: box.getSize(new THREE.Vector3()), min: box.min.clone() };
      });
      this.cache.set(file, p);
    }
    return p;
  }

  /** Standard materials on High; the same colours and maps in Lambert on Low. */
  private materialFor(src: THREE.Material, q: Quality): THREE.Material {
    const std = src as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) return src;
    if (q === 'high') {
      let m = this.standard.get(src);
      if (!m) {
        // the model comes in shiny; its brass and cloth want a softer finish
        const c = std.clone();
        c.metalness = Math.min(c.metalness, 0.2);
        c.roughness = Math.max(c.roughness, 0.55);
        m = c;
        this.standard.set(src, m);
      }
      return m;
    }
    let m = this.lambert.get(src);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: std.color, map: std.map, transparent: std.transparent, opacity: std.opacity, alphaTest: std.alphaTest, side: std.side });
      m.name = src.name;
      this.lambert.set(src, m);
    }
    return m;
  }
}

const _up = new THREE.Vector3(0, 1, 0);

const GLINT_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uCalm;
attribute float aPhase;
attribute float aSpeed;
varying float vGlint;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // mostly dark, now and then a sharp flash; calm (app/comfort.ts): a slow, soft shimmer instead
  float at = uTime * aSpeed + aPhase;
  vGlint = mix(pow(max(sin(at), 0.0), 28.0), 0.35 * pow(max(sin(at / 3.0), 0.0), 6.0), uCalm);
  gl_PointSize = max(1.0, 0.075 * uScale / -mv.z) * (0.35 + 0.65 * vGlint);
  gl_Position = projectionMatrix * mv;
}`;

const GLINT_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vGlint;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float core = smoothstep(0.5, 0.0, length(p));
  // a four-pointed star: two thin crossed streaks through a soft core
  float star = max(0.0, 1.0 - abs(p.x) * 10.0) * max(0.0, 1.0 - abs(p.y) * 2.1) + max(0.0, 1.0 - abs(p.y) * 10.0) * max(0.0, 1.0 - abs(p.x) * 2.1);
  float a = (core * core * 0.8 + star * 0.7) * vGlint;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
