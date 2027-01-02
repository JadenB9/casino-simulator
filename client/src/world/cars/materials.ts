// The cars' materials: one of each for every car there is (colours are in the vertices, pictures in
// one sheet they all share), so the car park, the curb and the garage share them and a car costs no
// new shaders. Paint has a clear coat on High; everything shiny reflects surroundings of its own
// (env.ts: the street at night, or a showroom), which is what makes paint and chrome read.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { CarMat } from './models.ts';
import { shadowMaterial, shadowTexture } from '../grounding.ts';

/** Every picture the models use, in one sheet, and how rough and metal each bit of it is (scripts/assets-cars.mjs). */
interface Sheet {
  map: THREE.Texture;
  pbr: THREE.Texture;
}
let sheet: Sheet | null = null;
let sheetComing: Promise<void> | null = null;
/** Told when the sheet is in: the materials made before it. */
const waiting = new Set<CarMaterials>();

/** The cars' pictures (once; the floor waits for them, as for its other textures). */
export function loadCarSheet(quality: Quality, anisotropy: number): Promise<void> {
  return (sheetComing ??= (async () => {
    const base = `${import.meta.env.BASE_URL}assets/models/cars/`;
    const low = quality === 'high' ? '' : '-low';
    const loader = new THREE.TextureLoader();
    const [map, pbr] = await Promise.all([loader.loadAsync(`${base}sheet${low}.webp`), loader.loadAsync(`${base}sheet-pbr${low}.webp`)]);
    for (const t of [map, pbr]) {
      // (the models' uvs count down from the top, as glTF's do)
      t.flipY = false;
      t.anisotropy = anisotropy;
    }
    map.colorSpace = THREE.SRGBColorSpace;
    sheet = { map, pbr };
    for (const m of waiting) m.setSheet(sheet);
    waiting.clear();
  })().catch((err) => {
    sheetComing = null;
    throw err;
  }));
}

export class CarMaterials {
  private readonly mats = new Map<CarMat, THREE.Material>();
  private readonly shadowTex = shadowTexture();
  /** v8: every car's contact shadow on the ground (models.ts carShadow, MatBatch.shadows). */
  readonly shadow = shadowMaterial(this.shadowTex);

  constructor(
    public quality: Quality,
    private env: THREE.Texture | null,
  ) {
    this.build();
    if (sheet) this.setSheet(sheet);
    else waiting.add(this);
  }

  get(m: CarMat): THREE.Material {
    return this.mats.get(m)!;
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    // the paint changes kind (clear coat or not); the meshes that use it are told by their owners
    const old = this.mats.get('paint')!;
    this.setPaint();
    old.dispose();
  }

  /** Painted parts that keep their colour are the same paint (a stripe is under the same lacquer). */
  private setPaint(): void {
    const p = this.paint();
    this.mats.set('paint', p);
    this.mats.set('accent', p);
  }

  private paint(): THREE.Material {
    // (both sides, as everywhere on a car: the sources' panels are single sheets, some inside out)
    const common = { color: '#ffffff', vertexColors: true, roughness: 0.32, metalness: 0.55, envMap: this.env, envMapIntensity: 1.4, side: THREE.DoubleSide };
    if (this.quality !== 'high') return new THREE.MeshStandardMaterial(common);
    const m = new THREE.MeshPhysicalMaterial({ ...common, clearcoat: 1, clearcoatRoughness: 0.06 });
    // (on High only: Low leaves every pixel of paint its plain cost)
    flake(m);
    return m;
  }

  private build(): void {
    const env = this.env;
    this.setPaint();
    // everything that isn't paint, glass or a lamp: how rough and how metal comes from the sheet
    this.mats.set('skin', new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, metalness: 1, envMap: env, envMapIntensity: 0.85, side: THREE.DoubleSide }));
    this.mats.set('window', windowGlass(env));
    // (glass too dark to see in through; its driver sees out: valet.ts lookOut())
    this.mats.set('tint', new THREE.MeshStandardMaterial({ color: '#05070a', roughness: 0.04, metalness: 0, envMap: env, envMapIntensity: 0.9, side: THREE.DoubleSide }));
    // lamps: parked, the lenses only catch the light; driven, they're on (bright enough to bloom)
    this.mats.set('lens', lampMaterial(env, 0.16));
    this.mats.set('on', lampMaterial(env, 2.4));
    // the light a car's neon throws on the road
    this.mats.set('pool', new THREE.MeshBasicMaterial({ map: this.shadowTex, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 }));
    // and plain ones, for what's built in the cars' materials: the garage's fittings, the lamp posts
    this.mats.set('trim', new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.72, metalness: 0.05, envMap: env, envMapIntensity: 0.5 }));
    this.mats.set('metal', new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.22, metalness: 1, envMap: env, envMapIntensity: 0.75 }));
    this.mats.set('glow', new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), vertexColors: true }));
  }

  /** Nothing to see: a speck in each of them, for their shaders to be made with the street (the first neon, the first lamps). */
  specks(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'car-materials';
    g.visible = false;
    // (laid out as a car's parts are: what a shape carries decides its shader too)
    const speck = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) speck.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n));
    // (the neon's light fades out at its edges: its colours have an alpha, which is another shader)
    const faded = speck.clone().setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12), 4));
    for (const [name, m] of this.mats) g.add(new THREE.Mesh(name === 'pool' ? faded : speck, m));
    return g;
  }

  /** The cars' pictures, once they're in. */
  setSheet(s: Sheet): void {
    const skin = this.mats.get('skin') as THREE.MeshStandardMaterial;
    skin.map = s.map;
    skin.roughnessMap = skin.metalnessMap = s.pbr;
    skin.needsUpdate = true;
    for (const k of ['lens', 'on'] as const) {
      const m = this.mats.get(k) as THREE.MeshStandardMaterial;
      m.map = s.map;
      m.needsUpdate = true;
    }
  }

  /** The surroundings the shiny ones reflect (env.ts). */
  setEnv(env: THREE.Texture | null): void {
    for (const m of this.mats.values()) {
      const s = m as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial || s.envMap === env) continue;
      s.envMap = env;
      s.needsUpdate = true;
    }
    this.env = env;
  }

  dispose(): void {
    waiting.delete(this);
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    this.shadow.dispose();
    this.shadowTex.dispose();
  }
}

/** A lamp: its own picture or colour, giving that much light of its own. */
function lampMaterial(env: THREE.Texture | null, light: number): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.12, metalness: 0, emissive: '#ffffff', emissiveIntensity: light, envMap: env, envMapIntensity: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => 'car-lamp-1';
  return m;
}

/**
 * A window: a little dark, the cabin seen through it, and what it reflects at full strength over
 * that (ordinary see-through drawing would fade the reflections with the glass).
 */
function windowGlass(env: THREE.Texture | null): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: '#0a0e12', roughness: 0.04, metalness: 0, envMap: env, envMapIntensity: 0.9, transparent: true, opacity: 0.42, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(totalDiffuse * diffuseColor.a + totalSpecular, diffuseColor.a);')
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'car-window-1';
  return m;
}

/**
 * v7.2: metallic flake in the paint: the surface's normal nudged a little, a different way in every
 * few millimetres of it (from where on the car the point is, so it holds still as the car moves),
 * so the light glints off the flakes as you walk round; under the clear coat, which keeps its own
 * smooth normal (the lacquer's reflections stay sharp). It fades out with distance, where the
 * flakes would be smaller than a pixel and only shimmer.
 */
function flake(m: THREE.MeshStandardMaterial): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlake;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlake = position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFlake;
vec3 flakeDir(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx) * 2.0 - 1.0;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  float near = clamp(1.0 - length(vViewPosition) / 5.0, 0.0, 1.0);
  normal = normalize(normal + flakeDir(floor(vFlake * 260.0)) * 0.07 * near);
}`,
      );
  };
  m.customProgramCacheKey = () => 'car-paint-flake-2';
}

let shared: CarMaterials | null = null;

/**
 * The one set of car materials the whole game shares: the city's parked cars and traffic (built
 * with the floor), the curb, the garage and the valet's showroom.
 */
export function carMaterials(quality: Quality): CarMaterials {
  return (shared ??= new CarMaterials(quality, null));
}
