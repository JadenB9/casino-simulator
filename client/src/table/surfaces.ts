// What the tables are built of: real walnut veneer and real hide, scanned (docs/CREDITS.md), laid
// over a model by where each point of it is rather than by its texture coordinates, so a rail
// swept round a half-moon, a turned leg and a plain box all show grain and pebble at their true
// size with nothing stretched. Each table keeps its own colours: the scan only brings its figure.
//
// High quality's. On Low these are plain materials in the same colours, as the tables always were
// there. The stand-ins the floor shows from afar (world/lod.ts) take the colour, which is the
// scan's average, so a table looks the same as its real model comes and goes.

import * as THREE from 'three';
import { savedQuality } from '../render/engine3d.ts';

const base = import.meta.env.BASE_URL;
const high = savedQuality() === 'high';

type Look = { roughness?: number; clearcoat?: number; clearcoatRoughness?: number; sheen?: number; sheenColor?: string; map?: THREE.Texture };

const textures = new Map<string, THREE.Texture>();
function scan(name: string, colour: boolean): THREE.Texture {
  let t = textures.get(name);
  if (!t) {
    // (no pictures without a page: the unit tests build tables too)
    t = typeof Image === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load(`${base}assets/textures/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    // every table's: one leaving (table/stage.ts dispose) keeps them
    t.userData.shared = true;
    textures.set(name, t);
  }
  return t;
}

/** The veneer's average colour (linear), divided out so a table's own colour is what you see. */
const VENEER = 'vec3( 0.1483, 0.0587, 0.0274 )';

/**
 * Lays a scan over `m` by position: three flat projections blended where they meet. `shade`
 * multiplies the colour by the figure, `bump` leans the normal.
 */
function project(m: THREE.MeshStandardMaterial, key: string, o: { scan: THREE.Texture; tile: number; colour?: boolean; bump?: number; rough?: number }): void {
  const uniforms = { tableScan: { value: o.scan } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTableP;\nvarying vec3 vTableN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vTableP = position * vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) ) * ${(1 / o.tile).toFixed(4)};
  vTableN = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D tableScan;
uniform mat3 normalMatrix;
varying vec3 vTableP;
varying vec3 vTableN;
vec3 tableBlend() {
  vec3 w = pow( abs( normalize( vTableN ) ), vec3( 5.0 ) );
  return w / ( w.x + w.y + w.z );
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  vec3 tableW = tableBlend();
  vec3 tableX = texture2D( tableScan, vTableP.zy ).rgb;
  vec3 tableY = texture2D( tableScan, vTableP.xz ).rgb;
  vec3 tableZ = texture2D( tableScan, vTableP.xy ).rgb;
  ${o.colour ? `vec3 tableFigure = ( tableX * tableW.x + tableY * tableW.y + tableZ * tableW.z ) / ${VENEER};
  diffuseColor.rgb *= tableFigure;` : ''}`,
      );
    if (o.rough) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = clamp( roughnessFactor + ( 1.0 - dot( tableFigure, vec3( 0.333 ) ) ) * ${o.rough.toFixed(3)}, 0.05, 1.0 );`,
      );
    }
    if (o.bump) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  {
    vec2 tx = tableX.xy * 2.0 - 1.0;
    vec2 ty = tableY.xy * 2.0 - 1.0;
    vec2 tz = tableZ.xy * 2.0 - 1.0;
    vec3 lean = vec3( 0.0, tx.y, tx.x ) * tableW.x + vec3( ty.x, 0.0, ty.y ) * tableW.y + vec3( tz.x, tz.y, 0.0 ) * tableW.z;
    normal = normalize( normal + normalMatrix * lean * ${o.bump.toFixed(3)} );
  }`,
      );
    }
  };
  m.customProgramCacheKey = () => `table-${key}`;
}

/** Lacquered walnut in `colour`: a table's top, its legs and skirt. Grain runs along the model's x. */
export function wood(colour: THREE.ColorRepresentation, look: Look = {}): THREE.MeshStandardMaterial {
  const roughness = look.roughness ?? 0.42;
  if (!high) return new THREE.MeshStandardMaterial({ color: colour, roughness });
  const m = new THREE.MeshPhysicalMaterial({ color: colour, roughness, clearcoat: look.clearcoat ?? 0.65, clearcoatRoughness: look.clearcoatRoughness ?? 0.18 });
  project(m, 'wood', { scan: scan('wood-dark', true), tile: 0.85, colour: true, rough: 0.12 });
  return m;
}

/** Padded hide in `colour` (or over a painted `map`, for its seams): the armrest round a table. */
export function leather(colour: THREE.ColorRepresentation, look: Look = {}): THREE.MeshStandardMaterial {
  const roughness = look.roughness ?? 0.5;
  const map = look.map ?? null;
  if (!high) return new THREE.MeshStandardMaterial({ color: colour, roughness, map });
  const m = new THREE.MeshPhysicalMaterial({
    color: colour,
    map,
    roughness,
    clearcoat: look.clearcoat ?? 0.18,
    clearcoatRoughness: look.clearcoatRoughness ?? 0.42,
    sheen: look.sheen ?? 0.2,
    sheenColor: new THREE.Color(look.sheenColor ?? '#4a3a30'),
    sheenRoughness: 0.5,
  });
  project(m, 'leather', { scan: scan('leather-normal', false), tile: 0.24, bump: 0.55 });
  return m;
}

/** Moulded plastic with a fine satin: shoes, racks, machines. */
export function plastic(colour: THREE.ColorRepresentation, roughness = 0.34): THREE.MeshStandardMaterial {
  if (!high) return new THREE.MeshStandardMaterial({ color: colour, roughness });
  return new THREE.MeshPhysicalMaterial({ color: colour, roughness, clearcoat: 0.35, clearcoatRoughness: 0.25 });
}

/**
 * Clear glass or acrylic: nothing of its own colour, only what it reflects, laid over what's
 * behind it (a pane of white at a few percent fogs under a bright lamp). On Low, that pane.
 */
export function glass(low: THREE.MeshStandardMaterialParameters = {}, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
  if (!high) return new THREE.MeshStandardMaterial({ color: '#dfe8ee', roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false, side, ...low });
  return new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.04, ior: 1.5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side });
}
