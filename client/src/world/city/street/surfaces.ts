// What the city outside is made of: scanned walls and ground (asphalt, sidewalk, brick, stone,
// stucco ...) and the pictures the scanned street furniture wears, each family in one texture
// array, so everything that stands still out there is drawn by one material whatever it is made
// of. A vertex says which layer it wears, how rough and how much of a metal it is, its colour over
// the picture, and how much light it stands in that no lamp of the engine's gives it (a shop's
// own, baked in shops.ts).
//
// High reads a second array too, the relief: normals in red and green, roughness in blue. The
// ground is damp: where a slow noise says a puddle lies the asphalt darkens and goes smooth, and
// the nearest lamps, signs and shop windows (lamplight.ts) draw their long streaks on it.
//
// Fetched the first time somebody goes to the ground floor or the roof (loadSurfaces), never at
// login. An array is black until its pictures are in, so a plain tone is added until then (BARE):
// if they never come, the city stands there in plain colours.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { cityUniforms } from '../../../render/city-light.ts';
import { calmUniform } from '../../../app/comfort.ts';

/** The repeating surfaces, in scripts/street/sources.mjs's order, and how many metres each repeats over. */
const TILES = [
  ['asphalt', 2.4],
  ['cracked', 3.4],
  ['sidewalk', 2.4],
  ['pavers', 1.8],
  ['brick', 1.4],
  ['pale-brick', 1.05],
  ['stone', 2.8],
  ['plaster', 2.6],
  ['concrete', 3.2],
  ['granite', 1.8],
  ['deck', 1.8],
  ['shutter', 1.7],
] as const;
const PICTURES = ['aircon', 'hydrant', 'util-a', 'util-b', 'manhole', 'cafe-chair', 'cafe-table', 'timber', 'leaf', 'bark'] as const;

export type SurfaceName = (typeof TILES)[number][0] | (typeof PICTURES)[number] | 'plain' | 'paint';

/** The layers past this are the pictures'; PLAIN has no picture at all, PAINT is a road marking. */
const PICTURE = 32;
export const PLAIN = 30;
export const PAINT = 31;

export const LAYER = Object.fromEntries([...TILES.map(([n], i) => [n, i]), ...PICTURES.map((n, i) => [n, PICTURE + i]), ['plain', PLAIN], ['paint', PAINT]]) as Record<SurfaceName, number>;
/** Metres a repeat, by layer (a picture's and a plain's UVs are taken as they are). */
export const metres = (layer: number): number => TILES[layer]?.[1] ?? (layer === PAINT ? TILES[0][1] : 1);

const FOLDER = `${import.meta.env.BASE_URL}assets/textures/street/`;

/** One family's pictures as one array texture: made at once at its full size, filled as they arrive. */
class Pictures {
  readonly texture: THREE.DataArrayTexture;
  constructor(
    private readonly files: readonly string[],
    readonly size: number,
    srgb: boolean,
  ) {
    const t = new THREE.DataArrayTexture(null, size, size, files.length);
    t.format = THREE.RGBAFormat;
    t.type = THREE.UnsignedByteType;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    // (its layers come one by one, straight from the decoded pictures: nothing to upload by itself)
    t.source.dataReady = false;
    t.needsUpdate = true;
    this.texture = t;
  }

  async load(renderer: THREE.WebGLRenderer, aniso: number): Promise<void> {
    const bitmaps = await Promise.all(
      this.files.map(async (f) => {
        const r = await fetch(FOLDER + f);
        if (!r.ok) throw new Error(`${f}: ${r.status}`);
        return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      }),
    );
    this.texture.anisotropy = aniso;
    const at = new THREE.Vector3();
    for (const [i, b] of bitmaps.entries()) {
      const src = new THREE.Texture(b);
      // the smaller sizes once, after the last
      this.texture.generateMipmaps = i === bitmaps.length - 1 || i === 0;
      renderer.copyTextureToTexture(src, this.texture, null, at.set(0, 0, i));
      b.close();
      // a breath between pictures, so none of this is one long frame
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
  }
}

interface Set {
  color: Pictures;
  relief: Pictures | null;
  pictures: Pictures;
  pictureRelief: Pictures | null;
  loaded: Promise<void> | null;
  /** 1 until its pictures are in. */
  bare: THREE.IUniform<number>;
}

const sets = new Map<Quality, Set>();

function set(q: Quality): Set {
  let s = sets.get(q);
  if (!s) {
    const tiles = TILES.map(([n]) => n);
    s =
      q === 'high'
        ? {
            color: new Pictures(tiles.map((n) => `${n}-c.webp`), 1024, true),
            relief: new Pictures(tiles.map((n) => `${n}-n.webp`), 1024, false),
            pictures: new Pictures(PICTURES.map((n) => `${n}-c.webp`), 512, true),
            // (the leaves have no relief of their own: the bark's stands in, never read)
            pictureRelief: new Pictures(PICTURES.map((n) => `${n === 'leaf' ? 'bark' : n}-n.webp`), 512, false),
            loaded: null,
            bare: { value: 1 },
          }
        : { color: new Pictures(tiles.map((n) => `${n}-l.webp`), 512, true), relief: null, pictures: new Pictures(PICTURES.map((n) => `${n}-l.webp`), 256, true), pictureRelief: null, loaded: null, bare: { value: 1 } };
    sets.set(q, s);
  }
  return s;
}

/** Fetch a quality's pictures into their arrays (once). */
export function loadSurfaces(q: Quality, renderer: THREE.WebGLRenderer): Promise<void> {
  const s = set(q);
  s.loaded ??= (async () => {
    const aniso = Math.min(q === 'high' ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
    await Promise.all([s.color, s.relief, s.pictures, s.pictureRelief].map((p) => p?.load(renderer, aniso)));
    s.bare.value = 0;
  })().catch((err) => {
    // a failed fetch can be asked for again
    s.loaded = null;
    throw err;
  });
  return s.loaded;
}

/** The arrays' uniforms, for the towers' own shader (facade.ts). */
export function surfaceUniforms(q: Quality): Record<string, THREE.IUniform> {
  const s = set(q);
  return {
    uTiles: { value: s.color.texture },
    ...(s.relief ? { uRelief: { value: s.relief.texture } } : {}),
    uMetres: { value: TILES.map(([, m]) => m) },
    uBare: s.bare,
  };
}
export const TILE_COUNT = TILES.length;

/** What stands in for a colour and for a relief while their arrays are empty. */
export const BARE = { color: 'uBare * vec3( 0.2 )', relief: 'uBare * vec3( 0.5, 0.5, 0.4 )' };

/** Value noise, without the sines that go coarse on phones. */
export const NOISE = /* glsl */ `
float cHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float cNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( cHash( i ), cHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( cHash( i + vec2( 0.0, 1.0 ) ), cHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}`;

const VERTEX_PARS = /* glsl */ `
#include <common>
#ifndef FIXED_LAYER
attribute vec4 aSurf;
attribute vec3 aLit;
attribute vec3 aTint;
#endif
#ifdef SWAY
uniform float uTime;
uniform float uCalm;
#endif
flat varying vec3 vSurf;
varying vec3 vLit;
varying vec3 vTint;
varying vec2 vMap;
varying vec3 vWp;
`;

const VERTEX_BODY = /* glsl */ `
#include <project_vertex>
#ifdef FIXED_LAYER
vSurf = uFixed;
vLit = vec3( 0.0 );
vTint = uTint;
#else
vSurf = vec3( floor( aSurf.x + 0.5 ), aSurf.y / 255.0, aSurf.z / 255.0 );
vLit = aLit * aLit * 6.0;
vTint = aTint * 2.0;
#endif
vMap = uv;
vWp = ( ( mvPosition - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
`;

const FRAGMENT_PARS = /* glsl */ `
#include <common>
uniform mediump sampler2DArray uTiles;
uniform mediump sampler2DArray uPictures;
uniform float uBare;
#ifdef RICH
uniform mediump sampler2DArray uRelief;
uniform mediump sampler2DArray uPictureRelief;
uniform vec4 cityLampAt[ CITY_LAMPS ];
uniform vec3 cityLampColor[ CITY_LAMPS ];
#endif
flat varying vec3 vSurf;
varying vec3 vLit;
varying vec3 vTint;
varying vec2 vMap;
varying vec3 vWp;
${NOISE}
vec3 surfRelief = vec3( 0.5, 0.5, 0.7 );
float surfFlat = 0.0;
float surfWet = 0.0;
`;

const FRAGMENT_COLOR = /* glsl */ `
{
  int layer = int( vSurf.x );
  vec2 at = vec2( vMap.x, - vMap.y );
  vec3 c = vec3( 1.0 );
  if ( layer >= ${PICTURE} ) {
    vec4 t = texture( uPictures, vec3( at, float( layer - ${PICTURE} ) ) );
    c = t.rgb + ${BARE.color};
    #ifdef USE_ALPHATEST
      // a leaf far off keeps its cover as its picture shrinks
      diffuseColor.a = t.a * ( 1.0 + max( 0.0, 0.25 * log2( max( length( dFdx( at ) ), length( dFdy( at ) ) ) * 512.0 ) ) );
    #endif
    #ifdef RICH
      surfRelief = texture( uPictureRelief, vec3( at, float( layer - ${PICTURE} ) ) ).rgb + ${BARE.relief};
    #endif
  } else if ( layer == 0 || layer == ${PAINT} ) {
    // the road: two lots of asphalt laid over each other by a slow noise, one of them cracked, so
    // nothing in it comes round again; squares cut in and filled; the damp
    vec2 g = vWp.xz;
    float slow = cNoise( g * 0.13 ) * 0.65 + cNoise( g * 0.41 + 3.7 ) * 0.35;
    float worn = smoothstep( 0.5, 0.6, slow );
    vec2 at2 = vec2( at.y, - at.x ) * 0.72 + 0.37;
    c = mix( texture( uTiles, vec3( at, 0.0 ) ).rgb, texture( uTiles, vec3( at2, 1.0 ) ).rgb, worn ) + ${BARE.color};
    #ifdef RICH
      surfRelief = mix( texture( uRelief, vec3( at, 0.0 ) ).rgb, texture( uRelief, vec3( at2, 1.0 ) ).rgb, worn ) + ${BARE.relief};
    #endif
    vec2 k = g / vec2( 7.3, 9.1 );
    vec2 kc = floor( k );
    float kh = cHash( kc + 17.0 );
    if ( kh < 0.2 ) {
      vec2 half2 = vec2( 0.16 + 0.2 * cHash( kc + 3.0 ), 0.1 + 0.26 * cHash( kc + 5.0 ) );
      vec2 e = ( abs( fract( k ) - vec2( 0.45, 0.5 ) ) - half2 ) * vec2( 7.3, 9.1 );
      float s = max( e.x, e.y );
      float w = fwidth( s ) + 0.004;
      c *= mix( 1.0, 0.72, 1.0 - smoothstep( - w, w, s ) );
      c *= mix( 1.0, 0.45, 1.0 - smoothstep( 0.012, 0.022 + w, abs( s ) ) );
    }
    c *= 0.8 + 0.42 * cNoise( g * 0.9 + 9.0 );
    float pool = smoothstep( 0.58, 0.7, cNoise( g * 0.23 + 7.0 ) * 0.68 + cNoise( g * 1.1 ) * 0.32 );
    surfWet = 0.3 + 0.7 * pool;
    surfFlat = pool * 0.94;
    if ( layer == ${PAINT} ) {
      // a marking, worn through where the wheels run and in the asphalt's own low spots
      float lum = dot( c, vec3( 0.33 ) );
      float wear = cNoise( g * 1.7 + 4.0 ) * 0.5 + cNoise( g * 9.0 ) * 0.28 + cNoise( g * 31.0 ) * 0.22;
      float keep = smoothstep( 0.23, 0.42, wear + lum * 0.7 );
      c = mix( c / max( vTint, vec3( 0.05 ) ), vec3( 0.86 + 0.2 * cNoise( g * 5.0 ) ), keep * 0.93 );
      surfWet *= 0.8;
    }
    c *= mix( 1.0, 0.52, pool );
  } else if ( layer < ${PLAIN} ) {
    c = texture( uTiles, vec3( at, vSurf.x ) ).rgb + ${BARE.color};
    #ifdef RICH
      surfRelief = texture( uRelief, vec3( at, vSurf.x ) ).rgb + ${BARE.relief};
    #endif
    if ( layer == 2 || layer == 3 ) {
      // the sidewalk and the plazas: darker where people walk and things were spilled, spots of
      // old gum, a damp corner here and there
      vec2 g = vWp.xz;
      float stain = cNoise( g * 0.35 ) * 0.6 + cNoise( g * 1.3 + 5.0 ) * 0.4;
      c *= 0.72 + 0.5 * stain;
      vec2 gc = floor( g * 2.7 );
      float gh = cHash( gc );
      float gd = length( fract( g * 2.7 ) - 0.2 - 0.6 * vec2( cHash( gc + 1.3 ), cHash( gc + 2.9 ) ) );
      if ( layer == 2 && gh < 0.22 ) c *= mix( 0.62, 1.0, smoothstep( 0.03, 0.055 + fwidth( gd ), gd ) );
      float damp = smoothstep( 0.56, 0.74, cNoise( g * 0.31 + 21.0 ) * 0.7 + cNoise( g * 1.9 ) * 0.3 );
      surfWet = 0.12 + 0.6 * damp;
      surfFlat = damp * 0.6;
      c *= mix( 1.0, 0.62, damp );
    }
  }
  diffuseColor.rgb *= c * vTint;
}
`;

const ROUGHNESS = /* glsl */ `
float roughnessFactor = int( vSurf.x ) == ${PLAIN} ? vSurf.y : clamp( surfRelief.b * vSurf.y * 2.0, 0.05, 1.0 );
roughnessFactor = mix( roughnessFactor, 0.055, surfFlat );
roughnessFactor *= 1.0 - 0.42 * surfWet;
`;

const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
if ( int( vSurf.x ) != ${PLAIN} ) {
  vec3 n1 = vec3( surfRelief.xy * 2.0 - 1.0, 0.0 );
  n1.xy *= 1.0 - surfFlat;
  n1.z = sqrt( max( 0.05, 1.0 - dot( n1.xy, n1.xy ) ) );
  // the frame the picture lies in, from how it runs across the screen
  vec3 e0 = dFdx( vViewPosition );
  vec3 e1 = dFdy( vViewPosition );
  vec2 s0 = dFdx( vMap );
  vec2 s1 = dFdy( vMap );
  vec3 p1 = cross( e1, normal );
  vec3 p0 = cross( normal, e0 );
  vec3 tu = p1 * s0.x + p0 * s1.x;
  vec3 tv = p1 * s0.y + p0 * s1.y;
  float det = max( dot( tu, tu ), dot( tv, tv ) );
  float k = det == 0.0 ? 0.0 : inversesqrt( det );
  normal = normalize( - tu * n1.x * k - tv * n1.y * k + normal * n1.z );
}
`;

/** The nearest lamps' own reflections, which no light of the engine's stands for. */
export const LAMP_SHINE = /* glsl */ `
#include <lights_fragment_end>
#if CITY_LAMPS > 0
{
  vec3 wn = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz );
  PhysicalMaterial lampMat = material;
  vec3 shine = vec3( 0.0 );
  for ( int i = 0; i < CITY_LAMPS; i ++ ) {
    vec3 to = cityLampAt[ i ].xyz - vWp;
    float r2 = dot( to, to );
    to *= inversesqrt( r2 );
    float nl = dot( wn, to );
    if ( nl > 0.0 && cityLampAt[ i ].w > 0.0 ) {
      vec3 l = ( viewMatrix * vec4( to, 0.0 ) ).xyz;
      // a lamp has a size: seen in something smooth it is a soft patch, not a point
      lampMat.roughness = min( 1.0, material.roughness + 0.09 + 0.12 * inversesqrt( r2 ) );
      shine += cityLampColor[ i ] * ( cityLampAt[ i ].w * nl / max( r2, 0.5 ) ) * BRDF_GGX( l, geometryViewDir, geometryNormal, lampMat );
    }
  }
  // (the moon in a puddle is held down too: a mirror this smooth would flare across the screen)
  reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.6 ) ) + min( shine, vec3( 3.0 ) );
}
#endif
`;

export interface SurfaceOptions {
  /** Leaves: cut out of their picture, drawn from both sides, moving a little in the air. */
  leaves?: boolean;
  /** One layer for the whole mesh (its geometry carries none of the skin's own attributes). */
  fixed?: { layer: number; rough: number; metal: number; tint: THREE.ColorRepresentation };
}

/** Seconds the leaves have been moving for (the ground floor counts them). */
export const swayTime = { value: 0 };

const made = new Map<string, THREE.Material>();

/** The city's one material at a quality (skin.ts builds the geometry that wears it). */
export function surfaceMaterial(q: Quality, o: SurfaceOptions = {}): THREE.Material {
  const f = o.fixed;
  const key = `${q}|${o.leaves ? 'leaves' : ''}|${f ? `${f.layer},${f.rough},${f.metal},${new THREE.Color(f.tint).getHexString()}` : ''}`;
  const had = made.get(key);
  if (had) return had;
  const high = q === 'high';
  const s = set(q);
  const m = high ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }) : new THREE.MeshLambertMaterial();
  if (o.leaves) {
    m.alphaTest = 0.42;
    m.side = THREE.DoubleSide;
  }
  m.name = `city:${o.leaves ? 'leaves' : f ? 'one' : 'skin'}`;
  m.defines = { ...m.defines, CITY_LAMPS: high ? cityUniforms.cityLampAt.value.length : 0, ...(high ? { RICH: '' } : {}), ...(o.leaves ? { SWAY: '' } : {}), ...(f ? { FIXED_LAYER: '' } : {}) };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTiles: { value: s.color.texture },
      uPictures: { value: s.pictures.texture },
      uBare: s.bare,
      uTime: swayTime,
      uCalm: calmUniform,
    });
    if (high) Object.assign(shader.uniforms, { uRelief: { value: s.relief!.texture }, uPictureRelief: { value: s.pictureRelief!.texture }, cityLampAt: cityUniforms.cityLampAt, cityLampColor: cityUniforms.cityLampColor });
    if (f) Object.assign(shader.uniforms, { uFixed: { value: new THREE.Vector3(f.layer, f.rough, f.metal) }, uTint: { value: new THREE.Color(f.tint) } });
    let v = shader.vertexShader.replace('#include <common>', (f ? 'uniform vec3 uFixed;\nuniform vec3 uTint;\n' : '') + VERTEX_PARS).replace('#include <project_vertex>', VERTEX_BODY);
    if (o.leaves)
      v = v.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        {
          float t = uTime * ( 1.0 - uCalm );
          float k = smoothstep( 1.5, 6.0, transformed.y );
          transformed.x += k * 0.05 * sin( t * 0.9 + transformed.z * 0.7 + transformed.x * 0.3 ) + k * 0.018 * sin( t * 3.1 + transformed.y * 4.0 + transformed.x * 5.0 );
          transformed.z += k * 0.04 * sin( t * 0.7 + transformed.x * 0.6 ) + k * 0.016 * sin( t * 2.7 + transformed.y * 5.0 + transformed.z * 4.0 );
        }`,
      );
    shader.vertexShader = v;
    let g = shader.fragmentShader.replace('#include <common>', FRAGMENT_PARS).replace('#include <map_fragment>', FRAGMENT_COLOR);
    g = g.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLit;');
    if (high) {
      g = g
        .replace('#include <roughnessmap_fragment>', o.leaves ? 'float roughnessFactor = 0.62;' : ROUGHNESS)
        .replace('#include <metalnessmap_fragment>', o.leaves ? 'float metalnessFactor = 0.0;' : 'float metalnessFactor = vSurf.z;')
        .replace('#include <normal_fragment_maps>', o.leaves ? '#include <normal_fragment_maps>' : NORMAL)
        .replace('#include <lights_fragment_end>', LAMP_SHINE);
    }
    // a leaf is lit by the round of its crown, not by which side of its card you see
    if (o.leaves) g = g.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );');
    shader.fragmentShader = g;
  };
  m.customProgramCacheKey = () => `city|${o.leaves ? 1 : 0}|${f ? 1 : 0}|${q}`;
  made.set(key, m);
  return m;
}

/** What the street mirrors: the street itself, once it has been captured (street/mirror.ts). */
export function setSurfaceEnv(env: THREE.Texture | null, k = 1): void {
  for (const m of made.values()) {
    if (!(m instanceof THREE.MeshStandardMaterial)) continue;
    m.envMap = env;
    m.envMapIntensity = k;
  }
}
