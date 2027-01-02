// What the apartments' pieces are made of and how they're lit. One wood, one marble, one metal and
// one cloth serve every piece, tinted by the pack's own colours, so a furnished flat is a couple of
// dozen materials however much stands in it.
//
// The flat is lit in the evening: rows of small lamps in the ceiling, whatever lamps and fires its
// owner has, a little of the city through the glass. That light is worked out where it falls, from
// where the lamps are (homeLight below): High a pixel at a time, Low a corner at a time. Nothing of
// it needs three's lights, so the pieces look the same whoever else's lamps are on, and outside the
// home zone (the store's showroom) the same materials take the light that's there. High's polished
// things mirror the flat itself, captured once (`shine`), each reflection followed to the walls.

import * as THREE from 'three';
import { prefilter } from '../../render/prefilter.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { Mats } from '../materials.ts';
import { APT, BATH, TERRACE } from './plan.ts';

const HOME = `${import.meta.env.BASE_URL}assets/textures/home/`;
const FURNITURE = `${import.meta.env.BASE_URL}assets/textures/furniture/`;
/** The pack stores a repeating surface's UVs as metres over this (scripts/furniture/pack.mjs). */
const UV_RANGE = 8;
/** How bright the brightest corner glows, times its colour. */
const GLOW = 16;

// --- the light --------------------------------------------------------------------------------------

/** The ceiling's lamps: the first one's place, the steps between them, how many each way. */
export const DOWNLIGHTS = { x0: -152.5, z0: 59.4, step: 2.65, nx: 9, nz: 10, y: APT.height - 0.03 } as const;
/** How many lamps of the owner's own can be lit at once. */
const LAMPS = 14;

export interface Lamp {
  x: number;
  y: number;
  z: number;
  color: THREE.Color;
  /** A fire's: it flickers (never in calm mode). */
  fire?: boolean;
}

const U = {
  hTime: { value: 0 },
  /** The ceiling lamps' strength, and what's left of it after a bounce or two. */
  hDown: { value: new THREE.Color() },
  hBounce: { value: new THREE.Color() },
  hFloor: { value: new THREE.Color() },
  hLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, -99, 0)) },
  hLampHue: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
};

let lamps: Lamp[] = [];

/** The flat's own light, by its step: warmer paint and more lamps as it's done up. */
export function lightFlat(tier: number, own: readonly Lamp[]): void {
  U.hDown.value.setRGB(1, 0.84, 0.66).multiplyScalar(tier >= 2 ? 15 : 13);
  U.hBounce.value.setRGB(1, 0.89, 0.76).multiplyScalar(tier >= 2 ? 1.42 : 1.3);
  U.hFloor.value.setRGB(1, 0.8, 0.62).multiplyScalar(tier >= 2 ? 0.86 : 0.62);
  lamps = [...own].sort((a, b) => b.color.r + b.color.g + b.color.b - a.color.r - a.color.g - a.color.b).slice(0, LAMPS);
  for (let i = 0; i < LAMPS; i++) {
    const l = lamps[i];
    U.hLampAt.value[i]!.set(l?.x ?? 0, l?.y ?? -99, l?.z ?? 0);
    U.hLampHue.value[i]!.copy(l?.color ?? BLACK);
  }
}
const BLACK = new THREE.Color(0, 0, 0);

/** The water moves, the fires flicker. Calm mode holds both nearly still. */
export function stirFlat(dt: number, calm: boolean): void {
  U.hTime.value = (U.hTime.value + dt * (calm ? 0.08 : 1)) % 3600;
  const t = U.hTime.value;
  lamps.forEach((l, i) => {
    if (l.fire) U.hLampHue.value[i]!.copy(l.color).multiplyScalar(calm ? 1 : 1 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 11.9 + 1) + 0.04 * Math.sin(t * 17.1 + 2));
  });
}

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const D = DOWNLIGHTS;

const LIGHT = /* glsl */ `
uniform vec3 hDown;
uniform vec3 hBounce;
uniform vec3 hFloor;
uniform vec3 hLampAt[ ${LAMPS} ];
uniform vec3 hLampHue[ ${LAMPS} ];
/** 1 in the home zone, 0 anywhere else these materials are seen. */
float homeIn( vec3 p ) {
  return step( -165.0, p.x ) * step( p.x, -115.0 ) * step( 45.0, p.z ) * step( p.z, 95.0 );
}
vec3 homeLight( vec3 p, vec3 n ) {
  vec3 E;
  float up = n.y * 0.5 + 0.5;
  if ( p.x > ${f(APT.x1 + 0.09)} || p.z < ${f(APT.z0 - 0.09)} || p.z > ${f(APT.z1 + 0.09)} ) {
    // out on the terrace: the city's glow from below and round, the sky, and the flat's own windows
    E = mix( vec3( 0.5, 0.38, 0.33 ), vec3( 0.62, 0.64, 0.84 ), up );
    float off = max( p.x - ${f(APT.x1)}, 0.0 );
    E += vec3( 1.5, 1.12, 0.76 ) * ( 0.45 - 0.55 * n.x + 0.2 * n.y ) * exp( - off * 0.32 );
    // the string of lamps along its middle
    vec2 s = vec2( ${f((TERRACE.x0 + TERRACE.x1) / 2 + 0.1)} - p.x, 2.85 - p.y );
    E += vec3( 3.2, 2.2, 1.3 ) * max( 0.0, ( dot( s, n.xy ) * 0.8 + 0.35 ) / ( dot( s, s ) + 0.4 ) );
  } else {
    // what the ceiling and the walls send on, and the floor; a little less by the dark glass
    float glass = min( p.z - ${f(APT.z0)}, ${f(APT.x1)} - p.x );
    float open = mix( 0.78, 1.0, smoothstep( 0.0, 3.5, glass ) );
    E = mix( hFloor, hBounce, up * up * ( 3.0 - 2.0 * up ) ) * open;
    // the nine nearest of the ceiling's lamps
    vec2 g = floor( ( p.xz - vec2( ${f(D.x0)}, ${f(D.z0)} ) ) / ${f(D.step)} + 0.5 );
    for ( int i = -1; i <= 1; i ++ ) {
      for ( int j = -1; j <= 1; j ++ ) {
        vec2 c = g + vec2( float( i ), float( j ) );
        if ( c.x < 0.0 || c.y < 0.0 || c.x > ${f(D.nx - 1)} || c.y > ${f(D.nz - 1)} ) continue;
        vec3 l = vec3( ${f(D.x0)} + c.x * ${f(D.step)}, ${f(D.y)}, ${f(D.z0)} + c.y * ${f(D.step)} ) - p;
        float d2 = dot( l, l ) + 0.06;
        float d = inversesqrt( d2 );
        float down = max( l.y * d, 0.0 );
        // (their beams' edges are soft: a wall by one shows its scallop, the floor only a gentle rise)
        E += hDown * down * down * smoothstep( 0.42, 0.95, down ) * max( dot( n, l ) * d, 0.0 ) / d2;
      }
    }
  }
  for ( int i = 0; i < ${LAMPS}; i ++ ) {
    vec3 l = hLampAt[ i ] - p;
    float d2 = dot( l, l );
    // a shade or a flame is a big soft source close to: it reaches a little round the side
    E += hLampHue[ i ] * max( 0.0, ( dot( n, l ) * inversesqrt( d2 + 0.0001 ) + 0.25 ) * 0.8 ) / ( d2 + 0.12 );
  }
  return E;
}
`;

const VERTEX_PARS = /* glsl */ `
varying vec3 vHome;
#ifdef HOME_LOW
varying vec3 vHomeE;
#endif
#include <common>`;
const VERTEX = /* glsl */ `#include <project_vertex>
{
  vec4 hw = vec4( transformed, 1.0 );
  vec3 hn = objectNormal;
  #ifdef USE_BATCHING
    hw = batchingMatrix * hw;
    hn = mat3( batchingMatrix ) * hn;
  #endif
  vHome = ( modelMatrix * hw ).xyz;
  #ifdef HOME_LOW
    vHomeE = homeLight( vHome, normalize( mat3( modelMatrix ) * hn ) );
  #endif
}`;
const FRAGMENT_PARS = /* glsl */ `
uniform float hTime;
varying vec3 vHome;
#ifdef HOME_LOW
varying vec3 vHomeE;
#endif
#include <common>`;

/** The place of a capture and the box its reflections are followed to. */
interface Mirror {
  hEye: { value: THREE.Vector3 };
  hMin: { value: THREE.Vector3 };
  hMax: { value: THREE.Vector3 };
}
const FLAT: Mirror = {
  hEye: { value: new THREE.Vector3(-139.2, 1.7, 74.2) },
  hMin: { value: new THREE.Vector3(APT.x0, 0, APT.z0) },
  hMax: { value: new THREE.Vector3(APT.x1, APT.height, APT.z1) },
};
const BATHROOM: Mirror = {
  hEye: { value: new THREE.Vector3((BATH.x0 + BATH.x1) / 2 + 0.3, 1.6, (BATH.z0 + BATH.z1) / 2 - 0.2) },
  hMin: { value: new THREE.Vector3(BATH.x0, 0, BATH.z0) },
  hMax: { value: new THREE.Vector3(BATH.x1, APT.height, BATH.z1) },
};

const REFLECT = /* glsl */ `
uniform vec3 hEye;
uniform vec3 hMin;
uniform vec3 hMax;
/** Where a reflection from here meets the room's walls, seen from where the room was captured. */
vec3 homeFollow( vec3 r ) {
  if ( any( lessThan( vHome, hMin ) ) || any( greaterThan( vHome, hMax ) ) ) return r;
  vec3 a = ( hMax - vHome ) / r;
  vec3 b = ( hMin - vHome ) / r;
  vec3 m = max( a, b );
  return vHome + r * min( min( m.x, m.y ), m.z ) - hEye;
}
`;

interface Shade {
  /** More of the fragment shader: after the colour is known (`diffuseColor`, `normal`, `hGlow` in reach). */
  paint?: string;
  /** Its colour's fourth number is how solid it is, not its glow. */
  solid?: boolean;
  mirror?: Mirror;
  /** The bright edge of cloth, this much of its own colour. */
  sheen?: number;
  /** Metal: what it mirrors is drawn with more contrast and less colour, or among so much warm wood and plaster steel is only beige. */
  metal?: number;
  key: string;
}

/** Light a material as the flat is lit, whatever kind it is. */
function homeLit<M extends THREE.Material>(m: M, high: boolean, s: Shade): M {
  const mirror = s.mirror ?? FLAT;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, mirror);
    if (!high) shader.defines = { ...shader.defines, HOME_LOW: '' };
    // (the corners' colours are kept as their square roots, or the dark ones would come out in steps)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS + (high ? '' : LIGHT))
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor *= color;', 'vColor *= vec4( color.rgb * color.rgb, color.a );'))
      .replace('#include <project_vertex>', VERTEX);
    let fs = shader.fragmentShader;
    fs = fs.replace('#include <common>', FRAGMENT_PARS + (high ? LIGHT : LIGHT.slice(LIGHT.indexOf('/** 1 in'), LIGHT.indexOf('vec3 homeLight'))));
    fs = fs.replace(
      '#include <envmap_physical_pars_fragment>',
      REFLECT + THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = homeFollow( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ) );'),
    );
    // (held in range: at the very edge of a sliver of a face, the graphics card carries a colour on past it)
    fs = fs.replace('#include <color_fragment>', `vec4 hColor = clamp( vColor, 0.0, 1.0 );\n${s.solid ? 'diffuseColor *= hColor;\nfloat hGlow = 0.0;' : 'float hGlow = hColor.a;\ndiffuseColor.rgb *= hColor.rgb;'}`);
    fs = fs.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${s.paint ?? ''}\ntotalEmissiveRadiance += diffuseColor.rgb * hGlow * hGlow * ${f(GLOW)};`);
    // (nor may a stray corner come out darker than black)
    fs = fs.replace('#include <opaque_fragment>', 'outgoingLight = max( outgoingLight, vec3( 0.0 ) );\n#include <opaque_fragment>');
    if (s.sheen && high) fs = fs.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.sheenColor = diffuseColor.rgb * ${f(s.sheen)} + 0.015;`);
    fs = fs.replace(
      '#include <lights_fragment_maps>',
      /* glsl */ `#include <lights_fragment_maps>
${s.metal ? `{
        float l = dot( radiance, vec3( 0.2126, 0.7152, 0.0722 ) );
        radiance = mix( vec3( l ), radiance, 0.6 ) * clamp( pow( l / 0.5, ${f(s.metal)} ), 0.3, 2.4 );
      }` : ''}
      if ( homeIn( vHome ) > 0.5 ) {
        #ifdef HOME_LOW
          iblIrradiance = max( vHomeE, vec3( 0.0 ) );
        #else
          iblIrradiance = homeLight( vHome, transformNormalByInverseViewMatrix( normal, viewMatrix ) );
        #endif
        irradiance = vec3( 0.0 );
        reflectedLight.directDiffuse = vec3( 0.0 );
        reflectedLight.directSpecular = vec3( 0.0 );
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect = vec3( 0.0 );
        #endif
        #ifdef USE_SHEEN
          sheenSpecularDirect = vec3( 0.0 );
        #endif
      }`,
    );
    shader.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => `home:${s.key}:${high ? 1 : 0}`;
  return m;
}

// --- the materials ------------------------------------------------------------------------------------

interface Surface {
  /** Metres a repeat, or 0 for a picture laid once. */
  tile: number;
  c?: string;
  n?: string;
  r?: string;
  bump?: number;
}
/** `~name`: the casino's own furniture has it already (textures/furniture/). */
const SURFACES: Record<string, Surface> = {
  oak: { tile: 1.1, c: 'oak-c' },
  walnut: { tile: 1.2, c: 'walnut-c' },
  linen: { tile: 0.3, c: 'linen-c', n: 'linen-n', bump: 0.9 },
  waffle: { tile: 0.26, c: 'waffle-c', n: 'waffle-n', bump: 1.1 },
  pile: { tile: 0.3, c: 'pile-c', n: 'pile-n', bump: 1.2 },
  felt: { tile: 0.16, c: 'pile-c', n: 'pile-n', bump: 0.35 },
  velvet: { tile: 0.3, c: '~velvet-c', n: '~velvet-n', bump: 0.8 },
  leather: { tile: 0.42, c: '~leather-c', n: '~leather-n', r: '~leather-r', bump: 0.9 },
  marble: { tile: 2.6, c: 'calacatta-c' },
  nero: { tile: 1.8, c: '~../marble-black' },
  stone: { tile: 1.5, c: 'stone-c', n: 'stone-n', bump: 1.3 },
  bark: { tile: 0.4, c: '~bark-c', n: '~bark-n', bump: 1 },
  soil: { tile: 0.5, c: '~soil-c', n: '~soil-n', bump: 1.4 },
  'leaf-a': { tile: 0, c: '~leaf-a-c', n: '~leaf-a-n', bump: 1 },
  'leaf-b': { tile: 0, c: '~leaf-b-c', n: '~leaf-b-n', bump: 1 },
  label: { tile: 0, c: '~label-c' },
  sheet: { tile: 0, c: 'sheet-c' },
  statue: { tile: 0, c: 'statue-c', n: 'statue-n', bump: 1 },
  master: { tile: 0, c: 'master-c' },
  abstract: { tile: 0, c: 'abstract-c' },
  print: { tile: 0, c: 'print-c' },
  wool: { tile: 0, c: 'wool-c' },
  persian: { tile: 0, c: 'persian-c' },
  silkrug: { tile: 0, c: 'silk-c' },
  // (the scanned chesterfield, in the casino's own pictures of it)
  'furniture:sofa': { tile: 0, c: '~sofa-c', n: '~sofa-n', r: '~sofa-r', bump: 1 },
};

interface Finish {
  surface?: string;
  rough: number;
  metal?: number;
  coat?: [number, number];
  /** Cloth's bright edge: its strength, of its own colour. */
  sheen?: [number, number];
  double?: boolean;
  kind?: 'glass' | 'crystal' | 'smoke' | 'bottle' | 'water' | 'shadow' | 'mirror' | 'tile' | 'decal' | 'polish' | 'flame';
  tint?: string;
}

export const FINISHES: Record<string, Finish> = {
  oak: { surface: 'oak', rough: 0.52 },
  walnut: { surface: 'walnut', rough: 0.42, coat: [0.35, 0.22] },
  linen: { surface: 'linen', rough: 0.92 },
  waffle: { surface: 'waffle', rough: 0.95 },
  pile: { surface: 'pile', rough: 1 },
  felt: { surface: 'felt', rough: 1, sheen: [0.8, 0.7] },
  velvet: { surface: 'velvet', rough: 0.9, sheen: [2.6, 0.45] },
  leather: { surface: 'leather', rough: 0.85 },
  'furniture:sofa': { surface: 'furniture:sofa', rough: 0.95 },
  marble: { surface: 'marble', rough: 0.07, kind: 'polish' },
  nero: { surface: 'nero', rough: 0.07, kind: 'polish', tint: '#9a9a9a' },
  stone: { surface: 'stone', rough: 0.85 },
  bark: { surface: 'bark', rough: 0.9 },
  soil: { surface: 'soil', rough: 1 },
  'leaf-a': { surface: 'leaf-a', rough: 0.42, double: true },
  'leaf-b': { surface: 'leaf-b', rough: 0.42, double: true },
  leaf: { rough: 0.48, double: true },
  label: { surface: 'label', rough: 0.7, kind: 'decal' },
  sheet: { surface: 'sheet', rough: 0.42 },
  statue: { surface: 'statue', rough: 0.34, metal: 0.85 },
  master: { surface: 'master', rough: 0.36 },
  abstract: { surface: 'abstract', rough: 0.45 },
  print: { surface: 'print', rough: 0.3 },
  wool: { surface: 'wool', rough: 1 },
  persian: { surface: 'persian', rough: 1 },
  silkrug: { surface: 'silkrug', rough: 0.55, sheen: [1.2, 0.35] },
  shade: { surface: 'linen', rough: 0.95, double: true },
  metal: { rough: 0.17, metal: 1 },
  satin: { rough: 0.3, metal: 1 },
  paint: { rough: 0.3, coat: [0.7, 0.08] },
  lacquer: { rough: 0.45, coat: [1, 0.025] },
  matte: { rough: 0.78 },
  plaster: { rough: 0.96 },
  silk: { rough: 0.33, sheen: [0.45, 0.3] },
  tile: { rough: 0.16, kind: 'tile' },
  mirror: { rough: 0.02, metal: 1, kind: 'mirror' },
  glass: { rough: 0.03, kind: 'glass', double: true },
  crystal: { rough: 0.02, kind: 'crystal' },
  smoke: { rough: 0.05, kind: 'smoke' },
  bottle: { rough: 0.07, kind: 'bottle' },
  water: { rough: 0.04, kind: 'water' },
  flame: { rough: 1, kind: 'flame' },
  shadow: { rough: 1, kind: 'shadow' },
};

const maps = new Map<string, THREE.Texture>();
const waiting: Promise<unknown>[] = [];
let anisotropy = 8;

/** A map by its file name (Low's colours have half the size), fetched once and shared. */
function map(file: string, colour: boolean, tile: number, high: boolean): THREE.Texture {
  const theirs = file.startsWith('~');
  const url = theirs ? `${FURNITURE}${file.slice(1)}.webp` : `${HOME}${high ? '' : 'low/'}${file}.webp`;
  const key = `${url}|${tile}`;
  let t = maps.get(key);
  if (t) return t;
  let done: () => void;
  waiting.push(new Promise<void>((r) => (done = r)));
  // a map that doesn't come leaves its material plain
  t = new THREE.TextureLoader().load(url, () => done(), undefined, () => done());
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  if (tile) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(UV_RANGE / tile);
  }
  t.anisotropy = anisotropy;
  maps.set(key, t);
  return t;
}

/** Glass gathers light along its edges and is next to nothing square on; the water's skin moves. */
const PAINT: Record<string, string> = {
  glass: `float facing = abs( dot( normalize( vViewPosition ), normal ) );
    diffuseColor.rgb *= 0.35;
    diffuseColor.a = opacity * mix( 1.7, 0.42, smoothstep( 0.1, 0.8, facing ) );`,
  // cut crystal throws back the lamps in it a facet at a time, as you move
  crystal: `{
      vec3 look = normalize( vViewPosition );
      float facing = abs( dot( look, normal ) );
      vec3 r = reflect( - look, normal );
      float spark = pow( abs( sin( dot( r, vec3( 23.1, 31.7, 17.3 ) ) ) ), 24.0 );
      float fire = pow( abs( sin( dot( r, vec3( 11.3, 19.9, 29.1 ) ) ) ), 10.0 );
      totalEmissiveRadiance += vec3( 1.0, 0.86, 0.66 ) * ( 0.03 + 0.2 * fire + 1.9 * spark );
      diffuseColor.rgb *= 0.6;
      diffuseColor.a = mix( 0.8, 0.34, facing );
    }`,
  smoke: `float facing = abs( dot( normalize( vViewPosition ), normal ) );
    diffuseColor.a = mix( 0.96, 0.66, smoothstep( 0.05, 0.7, facing ) );`,
  bottle: `float facing = abs( dot( normalize( vViewPosition ), normal ) );
    totalEmissiveRadiance += diffuseColor.rgb * facing * facing * 0.3;
    diffuseColor.rgb *= mix( 0.1, 1.0, facing * facing );`,
  // what a polished stone sends straight back at a shallow look never gets into it to colour it
  polish: `{
      float skim = pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 5.0 );
      diffuseColor.rgb *= 1.0 - 0.85 * skim;
    }`,
  tile: `{
      // tenths of a metre, each its own shade, a groove between them
      vec2 c = vTile * 10.0;
      vec2 q = abs( fract( c ) - 0.5 );
      float w = max( fwidth( c.x ), fwidth( c.y ) );
      float far = smoothstep( 0.9, 0.3, w );
      float groove = smoothstep( 0.47 - w, 0.475 + w, max( q.x, q.y ) ) * far;
      float own = fract( sin( dot( floor( c ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      diffuseColor.rgb *= ( 0.9 + 0.18 * own * far ) * mix( 1.0, 0.55, groove );
      roughnessFactor = mix( roughnessFactor, 0.9, groove );
    }`,
  water: `{
      vec2 p = vHome.xz * 2.6;
      float t = hTime * 0.7;
      vec3 w = vec3( 0.0 );
      w.xz += vec2( cos( p.x * 1.7 + p.y * 0.6 + t ), cos( p.y * 1.9 - p.x * 0.5 + t * 1.2 ) ) * 0.030;
      w.xz += vec2( cos( p.x * 3.9 - p.y * 2.3 - t * 1.7 ), cos( p.y * 4.3 + p.x * 2.9 + t * 1.5 ) ) * 0.022;
      w.xz += vec2( cos( p.x * 8.7 + p.y * 5.1 + t * 2.6 ), cos( p.y * 9.1 - p.x * 6.3 - t * 2.4 ) ) * 0.010;
      normal = normalize( normal + ( viewMatrix * vec4( w, 0.0 ) ).xyz );
      float facing = abs( dot( normalize( vViewPosition ), normal ) );
      // light through the ripples, drawn on the floor of the pool
      vec2 c = p * 1.3 + w.xz * 14.0;
      float net = pow( 1.0 - abs( sin( c.x * 1.1 + sin( c.y * 0.9 + t ) ) * sin( c.y * 1.2 + sin( c.x * 0.8 - t ) ) ), 5.0 );
      totalEmissiveRadiance += diffuseColor.rgb * ( 0.55 + net * 0.8 ) * facing;
      diffuseColor.a = mix( 0.9, 0.34, facing );
    }`,
};

/** Fire on a card: its UVs a metre across and up for every flame, whole metres telling one from the next. */
const FLAME = /* glsl */ `
uniform float hTime;
varying vec2 vFlame;
float hHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float hNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hHash( i ), hHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hHash( i + vec2( 0.0, 1.0 ) ), hHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
vec4 hFire( vec2 at ) {
  float seed = floor( at.x );
  vec2 p = vec2( fract( at.x ) * 2.0 - 1.0, fract( at.y ) );
  float t = hTime * 1.15 + seed * 3.7;
  float n = ( hNoise( vec2( p.x * 1.7 + seed * 7.3, p.y * 2.3 - t * 2.0 ) ) + 0.5 * hNoise( vec2( p.x * 3.9 + seed, p.y * 5.0 - t * 3.3 ) ) ) / 1.5;
  float sway = ( hNoise( vec2( seed * 5.0, p.y * 1.6 - t * 1.3 ) ) - 0.5 ) * 0.9 * p.y;
  float wide = mix( 0.7, 0.05, pow( p.y, 0.75 ) );
  float a = 1.0 - smoothstep( wide * 0.25, wide, abs( p.x + sway + ( n - 0.5 ) * 0.35 * p.y ) );
  a *= smoothstep( 0.0, 0.1, p.y ) * smoothstep( 1.0, 0.4, p.y + ( n - 0.5 ) * 1.2 );
  a = clamp( a * 1.6, 0.0, 1.0 );
  vec3 c = mix( vec3( 1.5, 0.22, 0.02 ), vec3( 3.6, 1.7, 0.42 ), a * a );
  return vec4( c * a, a );
}`;

function make(name: string, q: Quality): THREE.Material {
  const fin = FINISHES[name];
  if (!fin) throw new Error(`no home material "${name}"`);
  const high = q === 'high';
  const s = fin.surface ? SURFACES[fin.surface]! : null;
  if (fin.kind === 'shadow') {
    const m = new THREE.MeshBasicMaterial({ color: '#000000', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -0.4, polygonOffsetUnits: -2, toneMapped: false });
    return m;
  }
  if (fin.kind === 'flame') {
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.hTime = U.hTime;
      shader.vertexShader = `varying vec2 vFlame;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nvFlame = uv * ${f(UV_RANGE)};`);
      shader.fragmentShader = `${FLAME}\n${shader.fragmentShader}`.replace('#include <color_fragment>', 'diffuseColor = hFire( vFlame );');
    };
    return m;
  }
  const clear = fin.kind === 'glass' || fin.kind === 'crystal' || fin.kind === 'smoke' || fin.kind === 'water';
  const base = {
    color: fin.tint ?? '#ffffff',
    map: s?.c ? map(s.c, true, s.tile, high || s.c.startsWith('~')) : null,
    vertexColors: true,
    side: fin.double ? THREE.DoubleSide : THREE.FrontSide,
    ...(clear ? { transparent: true, opacity: fin.kind === 'glass' ? 0.26 : 1, depthWrite: false } : {}),
    ...(fin.kind === 'decal' ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 } : {}),
  };
  const polish = fin.metal && !fin.kind ? (fin.rough < 0.25 ? 0.8 : 0.4) : 0;
  const shade: Shade = { key: `${fin.kind ?? ''}${fin.sheen ? `s${fin.sheen[0]}` : ''}${polish ? `m${polish}` : ''}`, ...(polish ? { metal: polish } : {}), mirror: fin.kind === 'mirror' ? BATHROOM : FLAT, ...(fin.kind && PAINT[fin.kind] ? { paint: PAINT[fin.kind]! } : {}), ...(fin.sheen ? { sheen: fin.sheen[0] } : {}) };
  // (Low keeps the standard material for what's nothing without a reflection: metal, glass, water)
  const shiny = !!fin.metal || clear || fin.kind === 'tile' || fin.kind === 'bottle';
  let m: THREE.Material;
  if (!high && !shiny) m = new THREE.MeshLambertMaterial(base);
  else {
    const std = {
      ...base,
      roughness: fin.rough,
      metalness: fin.metal ?? 0,
      normalMap: high && s?.n ? map(s.n, false, s.tile, true) : null,
      normalScale: new THREE.Vector2(s?.bump ?? 1, s?.bump ?? 1),
      roughnessMap: high && s?.r ? map(s.r, false, s.tile, true) : null,
    };
    m =
      high && (fin.coat || fin.sheen)
        ? new THREE.MeshPhysicalMaterial({ ...std, ...(fin.coat ? { clearcoat: fin.coat[0], clearcoatRoughness: fin.coat[1] } : {}), ...(fin.sheen ? { sheen: 1, sheenRoughness: fin.sheen[1], sheenColor: new THREE.Color('#ffffff') } : {}) })
        : new THREE.MeshStandardMaterial(std);
  }
  homeLit(m, high, shade);
  if (fin.kind === 'tile') {
    // its UVs in metres, for the grooves
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, r) => {
      before.call(m, shader, r);
      shader.vertexShader = `varying vec2 vTile;\n${shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvTile = uv * ${f(UV_RANGE)};`)}`;
      shader.fragmentShader = `varying vec2 vTile;\n${shader.fragmentShader}`;
    };
  }
  if (env && high) setEnv(m, name);
  return m;
}

/** The names of the pack's materials among the world's (materials.ts), so a quality change swaps them. */
export function homeMat(mats: Mats, name: string): THREE.Material {
  const own = name.startsWith('@');
  const key = `home:${own ? name.slice(1) : name}`;
  mats.define1(key, (q) => make(own ? name.slice(1) : name, q));
  const m = mats.get(key);
  all.add(m);
  return m;
}
const all = new Set<THREE.Material>();

/** Every map asked for so far has come (or won't). */
export const homeMaps = (aniso: number, mats: Mats, names: Iterable<string>): Promise<unknown> => {
  anisotropy = aniso;
  for (const n of names) homeMat(mats, n);
  return Promise.all(waiting.splice(0));
};

// --- what polished things mirror -------------------------------------------------------------------------

let env: { flat: THREE.WebGLRenderTarget; bath: THREE.WebGLRenderTarget } | null = null;

function setEnv(m: THREE.Material, name: string): void {
  if (!env || !(m instanceof THREE.MeshStandardMaterial)) return;
  m.envMap = (name.endsWith('mirror') ? env.bath : env.flat).texture;
  m.envMapIntensity = 1;
}

/** Capture the flat as it stands (High), for its marble, brass and glass to mirror; the bathroom for its own glass. */
export function shine(renderer: THREE.WebGLRenderer, group: THREE.Object3D): void {
  const old = env;
  const pmrem = prefilter(renderer);
  const before = renderer.getRenderTarget();
  const was = group.visible;
  group.visible = true;
  // (a tower's red lamp blinks: caught lit, it would burn in every spoon for good)
  const blinking = group.getObjectByName('beacons');
  if (blinking) blinking.visible = false;
  // (with no lights of the scene's: only what the flat gives of its own)
  const take = (m: Mirror, size: number) => pmrem.fromScene(group as THREE.Scene, 0, 0.1, 120, { size, position: m.hEye.value });
  env = { flat: take(FLAT, 256), bath: take(BATHROOM, 256) };
  group.visible = was;
  if (blinking) blinking.visible = true;
  renderer.setRenderTarget(before);
  for (const m of all) if (m instanceof THREE.MeshStandardMaterial) setEnv(m, m.name);
  old?.flat.dispose();
  old?.bath.dispose();
}
