// Loose props (palms, plants and their planters, bar stools, couches, coffee tables, bottles,
// glasses, lamps, chandeliers), pieces of the furniture packs (pieces.ts) scaled to a real size and
// drawn instanced: one draw call per part of each prop, however many stand on the floor. On High
// the chandeliers' brass and beads catch the light now and then: brief glints, all of them one
// point cloud and one draw call.

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import type { PropKind, PropPlace } from './decor.ts';
import type { Chandelier } from './room.ts';
import { hdr } from './materials.ts';
import { BAY_H } from './counters.ts';
import { BAR_STOOL, FURNITURE } from './furniture-spec.ts';
import { FOUNTAIN, PALM_PLANTER, PLANTER, PODIUM } from './layout.ts';
import { loadPieces, piece, pieceMaterial } from './pieces.ts';
import { calmUniform } from '../app/comfort.ts';

/** Each prop's piece in the furniture packs (pieces.ts), and the size it's built at: what `size` measures. */
export const PIECES: Record<PropKind, { piece: string; built: number }> = {
  stool: { piece: 'bar-stool', built: BAR_STOOL.h },
  couch: { piece: 'sofa', built: FURNITURE.sofa.w },
  coffee: { piece: 'coffee', built: FURNITURE.coffee.w },
  palm: { piece: 'palm', built: 1 },
  'plant-a': { piece: 'plant-a', built: 1 },
  'plant-b': { piece: 'plant-b', built: 1 },
  planter: { piece: 'planter', built: PLANTER.r },
  'planter-palm': { piece: 'planter-palm', built: PALM_PLANTER.r },
  'lamp-floor': { piece: 'lamp-floor', built: FURNITURE.lamp.h },
  // (hung from its spot, which is where it meets the ceiling)
  chandelier: { piece: 'chandelier', built: 1 },
  pendant: { piece: 'pendant', built: 0.26 },
  'counter-bar': { piece: 'counter-bar', built: BAY_H['counter-bar'] },
  'counter-bank': { piece: 'counter-bank', built: BAY_H['counter-bank'] },
  'counter-diner': { piece: 'counter-diner', built: BAY_H['counter-diner'] },
  'counter-arcade': { piece: 'counter-arcade', built: BAY_H['counter-arcade'] },
  teddy: { piece: 'teddy', built: 0.28 },
  gift: { piece: 'gift', built: 0.2 },
  'sweet-tin': { piece: 'sweet-tin', built: 0.187 },
  popcorn: { piece: 'popcorn', built: 0.83 },
  urn: { piece: 'urn', built: 0.435 },
  squeeze: { piece: 'squeeze', built: 0.2 },
  napkins: { piece: 'napkins', built: 0.14 },
  fountain: { piece: 'fountain', built: FOUNTAIN.r },
  'slot-end': { piece: 'slot-end', built: 1.86 },
  'podium-pit': { piece: 'podium-pit', built: PODIUM.w },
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
  // 2.1, the rooms' dressing: a size is a scale
  sconce: { piece: 'sconce', built: 1 },
  'picture-light': { piece: 'picture-light', built: 1 },
  stanchion: { piece: 'stanchion', built: 1 },
  rope: { piece: 'rope', built: 1 },
  trophy: { piece: 'trophy', built: 1 },
  piano: { piece: 'piano', built: 1 },
  'mic-stand': { piece: 'mic-stand', built: 1 },
  bunting: { piece: 'bunting', built: 1 },
  'key-rack': { piece: 'key-rack', built: 1 },
  'cue-rack': { piece: 'cue-rack', built: 1 },
  globe: { piece: 'globe', built: 1 },
  bust: { piece: 'bust', built: 1 },
  horse: { piece: 'horse', built: 1 },
  'mantel-clock': { piece: 'mantel-clock', built: 1 },
  bouquet: { piece: 'bouquet', built: 1 },
};

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
  /** It takes each instance's own colour (the pack's `dyed` material). */
  dyed?: boolean;
}

/** One kind's instanced meshes (a mesh per part), where each piece stands and in which room. */
interface Set {
  meshes: THREE.InstancedMesh[];
  parts: Part[];
  at: THREE.Matrix4[];
  rooms: string[];
  colors: (THREE.Color | null)[];
}

const WHITE = new THREE.Color(1, 1, 1);
/** Lamps on the wall: the baked light has theirs. */
const WALL_LAMPS = new Set<string>(['sconce', 'picture-light']);

export class Props {
  readonly group = new THREE.Group();
  private sparkle: THREE.Points | null = null;
  private readonly sparkleUniforms = { uTime: { value: 0 }, uScale: { value: 400 }, uColor: { value: hdr('#fff1d6', 3.4) }, uCalm: calmUniform };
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
    if (chandeliers.length > 0) byKind.set('chandelier', chandeliers.map((c) => ({ kind: 'chandelier', x: c.x, y: c.y, z: c.z, ry: 0, size: c.size, room: c.room })));
    this.places = byKind;
    await this.pieces();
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
      const spec = PIECES[kind];
      const parts = piece(spec.piece, q)?.map((p) => ({ geometry: p.geo, material: pieceMaterial(p.mat, q), matrix: p.matrix, dyed: p.mat === 'dyed' }));
      if (!parts) continue;
      const at = list.map((p) => {
        const s = p.size / spec.built;
        return new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(_up, p.ry), new THREE.Vector3(s * (p.wide ?? 1), s, s));
      });
      const group = this.instance(kind, parts, at, list.map((p) => p.room), list.map((p) => (p.color ? new THREE.Color(p.color) : null)));
      this.drawn.set(kind, { group, set: this.sets[this.sets.length - 1]! });
      this.group.add(group);
    }
    const hung = this.drawn.get('chandelier');
    if (q === 'high' && hung && !this.sparkle) {
      this.sparkle = this.glints(hung.set);
      this.group.add(this.sparkle);
    }
    if (this.sparkle) this.sparkle.visible = q === 'high';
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
  private glints(hung: Set): THREE.Points {
    // (its brass comes first in the pack)
    const body = hung.parts[0]!;
    const pos = body.geometry.attributes.position!;
    const PER = 40;
    let seed = 20260923;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const points: number[] = [];
    const phase: number[] = [];
    const speed: number[] = [];
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (const at of hung.at) {
      m.multiplyMatrices(at, body.matrix);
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
    await this.pieces();
  }

  private instance(name: string, parts: Part[], at: THREE.Matrix4[], rooms: string[], colors: (THREE.Color | null)[]): THREE.Group {
    const g = new THREE.Group();
    g.name = `prop:${name}`;
    const meshes: THREE.InstancedMesh[] = [];
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, at.length);
      // glass throws no shadow worth its draw, and a lit lamp on a wall none at all
      mesh.castShadow = !part.material.transparent && !WALL_LAMPS.has(name);
      mesh.receiveShadow = true;
      g.add(mesh);
      meshes.push(mesh);
    }
    const set: Set = { meshes, parts, at, rooms, colors };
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
        if (part.dyed) mesh.setColorAt(n, set.colors[i] ?? WHITE);
        mesh.setMatrixAt(n++, m.multiplyMatrices(a, part.matrix));
      });
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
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
