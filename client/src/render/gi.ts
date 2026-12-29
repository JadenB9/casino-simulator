// Baked light, read by every lit material. three's own light chunks are extended once, at start-up,
// so each fragment inside the casino asks the bake (world/light/) for the light at its own place:
// a floor, wall or ceiling reads the surface map, everything else (tables, chairs, people, cards)
// reads the volume, and what shines mirrors its own room, from a capture of that room corrected
// for where the fragment stands in it. No material needs to know: there is nothing to set per mesh.
//
// It's only ever on while the casino's own scene is drawn (`on`): the dressing rooms, the
// showroom and the other zones keep the lights they bring.
//
// The uniforms are one shared set. three clones a material's uniforms when it first compiles it,
// so its clone is wrapped to hand every material the very same objects for these.

import * as THREE from 'three';
import { LAYERS, PACK_GAIN, PACK_STOPS, PER_M, TEXELS, WALL_PAD, WALL_SKIN } from '../world/light/atlas.ts';
import { CITY_PARS, cityLitUniforms } from './city-light.ts';

/** The reflections' octahedral map: the sharp level's side, and how many levels go beside it. */
export const ENV_SIZE = 256;
export const ENV_LEVELS = 6;

const blank = (data: ArrayLike<number>) => new Uint8Array(data);

function emptyVolume(): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(blank([0, 0, 0, 0]), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

function emptyArray(): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(blank([0, 0, 0, 0]), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}

function emptyMap(): THREE.DataTexture {
  const t = new THREE.DataTexture(blank([0, 0, 0, 0]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export const giUniforms = {
  /** 1 while the casino's own scene is drawn and its bake is loaded. */
  giOn: { value: 0 },
  /** 1 once the rooms' reflections are captured. */
  giShine: { value: 0 },
  /** The effects' tint on the room's light (Lighting.setTint). */
  giTint: { value: new THREE.Color(1, 1, 1) },
  /**
   * How much of the baked light the rooms themselves show, their floors, walls and ceilings (2.0):
   * a little under all of it, so the tables, the machines, the people and the signs, which keep
   * theirs, stand out of a dimmer room.
   */
  giRoomDim: { value: 0.76 },
  /** The building: x0, z0 and its size in metres. */
  giSite: { value: new THREE.Vector4(0, 0, 1, 1) },
  giRooms: { value: emptyMap() as THREE.Texture },
  giVolume: { value: emptyVolume() },
  giSurface: { value: emptyMap() as THREE.Texture },
  giSurfaceSize: { value: new THREE.Vector2(1, 1) },
  giEnv: { value: emptyArray() as THREE.Texture },
};

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

/** The functions, in the fragment shader of every lit material. */
const PARS = /* glsl */ `
uniform float giOn;
uniform float giShine;
uniform vec3 giTint;
uniform float giRoomDim;
uniform vec4 giSite;
uniform highp sampler2D giRooms;
uniform highp sampler3D giVolume;
uniform sampler2D giSurface;
uniform vec2 giSurfaceSize;
uniform highp sampler2DArray giEnv;

// one colour's light from every side: x its mean, yzw which way it leans (Hazel's reconstruction)
float giSide( vec4 sh, vec3 n ) {
  float r0 = max( sh.x, 1e-5 );
  float len = max( length( sh.yzw ), 1e-5 );
  float r = min( len / r0, 0.98 );
  float q = max( 0.0, 0.5 + 0.5 * dot( sh.yzw / len, n ) );
  float p = 1.0 + 2.0 * r;
  float a = ( 1.0 - r ) / ( 1.0 + r );
  return r0 * ( a + ( 1.0 - a ) * ( p + 1.0 ) * pow( q, p ) );
}

struct GiSample { vec4 r; vec4 g; vec4 b; };

vec3 giLit( GiSample s, vec3 n ) { return vec3( giSide( s.r, n ), giSide( s.g, n ), giSide( s.b, n ) ); }

// the room a point is in: its faces (x0, x1, z0, z1); none where x1 <= x0
vec4 giRoomAt( vec3 p, out ivec2 cell ) {
  cell = ivec2( floor( p.xz - giSite.xy ) );
  bool inside = cell.x >= 0 && cell.y >= 0 && cell.x < int( giSite.z ) && cell.y < int( giSite.w ) && p.y > -0.5 && p.y < 8.0;
  if ( ! inside ) cell = ivec2( 0 );
  return inside ? texelFetch( giRooms, cell, 0 ) : vec4( 0.0 );
}

GiSample giSample( vec3 p, vec4 room, float top ) {
  p.xz = clamp( p.xz, room.xz + 0.16, room.yw - 0.16 );
  // the points beside a wall are at a quarter of a metre from the room's edge: never past them
  p.xz = clamp( p.xz, floor( room.xz ) + 0.25, ceil( room.yw ) - 0.25 );
  float y = clamp( p.y, 0.25, min( top - 0.2, ${f(LAYERS / PER_M - 0.25)} ) ) * ${f(PER_M)};
  vec2 xz = ( p.xz - giSite.xy ) / giSite.zw;
  GiSample s;
  s.r = texture( giVolume, vec3( xz.x, y / ${f(LAYERS * 3)}, xz.y ) );
  s.g = texture( giVolume, vec3( xz.x, ( y + ${f(LAYERS)} ) / ${f(LAYERS * 3)}, xz.y ) );
  s.b = texture( giVolume, vec3( xz.x, ( y + ${f(LAYERS * 2)} ) / ${f(LAYERS * 3)}, xz.y ) );
  return s;
}

// the surface map's texel for a point on a room's floor, ceiling or wall; x < 0 where it's neither
vec2 giSurfaceAt( vec3 p, vec3 n, vec4 room, vec4 info ) {
  const float T = ${f(TEXELS)};
  vec2 flat2 = ( clamp( p.xz, room.xz + 0.05, room.yw - 0.05 ) - giSite.xy ) * T;
  float w = ( room.y - room.x ) * T;
  float d = ( room.w - room.z ) * T;
  float v = clamp( p.y * T, 0.5, info.x * T - 0.5 );
  float along = -1.0;
  if ( n.z > 0.9 && p.z - room.z < ${f(WALL_SKIN)} ) along = clamp( ( p.x - room.x ) * T, 0.5, w - 0.5 );
  else if ( n.z < -0.9 && room.w - p.z < ${f(WALL_SKIN)} ) along = clamp( ( p.x - room.x ) * T, 0.5, w - 0.5 ) + w + ${f(WALL_PAD)};
  else if ( n.x > 0.9 && p.x - room.x < ${f(WALL_SKIN)} ) along = clamp( ( p.z - room.z ) * T, 0.5, d - 0.5 ) + 2.0 * ( w + ${f(WALL_PAD)} );
  else if ( n.x < -0.9 && room.y - p.x < ${f(WALL_SKIN)} ) along = clamp( ( p.z - room.z ) * T, 0.5, d - 0.5 ) + 2.0 * ( w + ${f(WALL_PAD)} ) + d + ${f(WALL_PAD)};
  vec2 at = along < 0.0 || p.y > info.x ? vec2( -1.0 ) : info.zw + vec2( along, v );
  if ( n.y > 0.9 && p.y < 0.14 ) at = flat2;
  if ( n.y < -0.9 && p.y > info.x - 0.12 ) at = flat2 + vec2( giSite.z * T, 0.0 );
  return at;
}

vec3 giUnpack( vec3 c ) { return ( exp2( c * ${f(PACK_STOPS)} ) - 1.0 ) / ${f(PACK_GAIN)}; }

// the light on a surface: n as its normal map bends it, ng as it is
vec3 giIrradiance( vec3 p, vec3 n, vec3 ng, vec4 room, ivec2 cell ) {
  vec4 info = texelFetch( giRooms, cell + ivec2( 0, int( giSite.w ) ), 0 );
  vec2 at = giSurfaceAt( p, ng, room, info );
  GiSample s = giSample( p + ng * 0.18, room, info.y );
  vec3 e = giLit( s, n );
  if ( at.x >= 0.0 ) {
    // the volume says which way the light comes from, so a bump on the wall still catches it
    vec3 bent = clamp( e / max( giLit( s, ng ), vec3( 1e-3 ) ), 0.35, 1.8 );
    e = giUnpack( textureLod( giSurface, at / giSurfaceSize, 0.0 ).rgb ) * bent * giRoomDim;
  }
  return e * giTint;
}

vec2 giOct( vec3 d ) {
  d /= abs( d.x ) + abs( d.y ) + abs( d.z );
  vec2 o = d.y >= 0.0 ? d.xz : ( 1.0 - abs( d.zx ) ) * vec2( d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0 );
  return o * 0.5 + 0.5;
}

vec3 giEnvLevel( vec2 o, float level, float layer ) {
  // the sharp level fills a square; the blurred ones stand in a column beside it, each half as big
  float size = ${f(ENV_SIZE)} * exp2( -level );
  vec2 at = level < 0.5 ? vec2( 0.0 ) : vec2( ${f(ENV_SIZE)}, ${f(ENV_SIZE)} - 2.0 * size );
  vec2 px = at + clamp( o * ( size - 2.0 ) + 1.0, 0.5, size - 0.5 );
  return textureLod( giEnv, vec3( px / vec2( ${f(ENV_SIZE * 1.5)}, ${f(ENV_SIZE)} ), layer ), 0.0 ).rgb;
}

// what a surface mirrors: its room as captured from the room's middle, followed to the wall the
// reflection really meets, and dimmed where the surface itself stands in less light
vec3 giRadiance( vec3 p, vec3 n, vec3 v, float roughness, vec4 room, ivec2 cell ) {
  vec4 info = texelFetch( giRooms, cell + ivec2( 0, int( giSite.w ) ), 0 );
  vec4 eye = texelFetch( giRooms, cell + ivec2( 0, 2 * int( giSite.w ) ), 0 );
  vec3 r = reflect( -v, n );
  r = normalize( mix( r, n, pow4( roughness ) ) );
  vec3 lo = vec3( room.x, 0.0, room.z );
  vec3 hi = vec3( room.y, info.y, room.w );
  vec3 q = clamp( p, lo + 0.02, hi - 0.02 );
  vec3 safe = mix( vec3( 1e-4 ), r, step( vec3( 1e-4 ), abs( r ) ) );
  vec3 far = max( ( hi - q ) / safe, ( lo - q ) / safe );
  vec3 hit = q + r * min( far.x, min( far.y, far.z ) );
  vec3 dir = normalize( mix( hit - eye.xyz, r * length( hit - eye.xyz ), roughness * roughness ) );
  float level = clamp( sqrt( roughness ) * ${f(ENV_LEVELS - 1)} * 1.05, 0.0, ${f(ENV_LEVELS - 1)} );
  float l0 = floor( level );
  vec2 o = giOct( dir );
  vec3 c = mix( giEnvLevel( o, l0, eye.w ), giEnvLevel( o, min( l0 + 1.0, ${f(ENV_LEVELS - 1)} ), eye.w ), level - l0 );
  GiSample here = giSample( p + n * 0.18, room, info.y );
  GiSample there = giSample( eye.xyz, room, info.y );
  float k = ( here.r.x + here.g.x + here.b.x ) / max( there.r.x + there.g.x + there.b.x, 1e-3 );
  return c * giTint * mix( 1.0, clamp( k, 0.0, 1.6 ), smoothstep( 0.05, 0.5, roughness ) );
}
`;

let installed = false;

/** Extend three's light chunks. Once, before anything is drawn. */
export function installGI(): void {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  const patch = (chunk: string, from: string | RegExp, to: string) => {
    const src = C[chunk]!;
    const out = src.replace(from, to);
    if (out === src) throw new Error(`three's ${chunk} no longer has what the baked light extends`);
    C[chunk] = out;
  };
  C.lights_pars_begin += PARS + CITY_PARS;

  // the ambient light: the bake's instead of the hemisphere's, inside the casino
  patch(
    'lights_fragment_begin',
    'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );',
    /* glsl */ `vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	vec3 giPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
	ivec2 giCell = ivec2( 0 );
	vec4 giRoom = vec4( 0.0 );
	if ( giOn > 0.5 ) giRoom = giRoomAt( giPos, giCell );
	bool giIn = giRoom.y > giRoom.x;`,
  );
  const hemi = 'irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );';
  patch('lights_fragment_begin', hemi, `if ( ! giIn ) ${hemi}`);
  patch(
    'lights_fragment_begin',
    '#if NUM_LIGHT_PROBE_GRIDS > 0',
    /* glsl */ `if ( giIn ) irradiance += giIrradiance( giPos, normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ), normalize( ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz ), giRoom, giCell );
	// out in the city: its lamps' (render/city-light.ts)
	if ( cityOn > 0.5 && ! giIn ) irradiance += cityIrradiance( giPos, normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ) );

	#if NUM_LIGHT_PROBE_GRIDS > 0`,
  );
  // what shines: the room's own capture instead of the studio
  patch('lights_fragment_maps', 'iblIrradiance += getIBLIrradiance( geometryNormal );', 'if ( ! giIn ) iblIrradiance += getIBLIrradiance( geometryNormal );');
  patch(
    'lights_fragment_maps',
    'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    /* glsl */ `vec3 giView = normalize( ( vec4( geometryViewDir, 0.0 ) * viewMatrix ).xyz );
		vec3 iblRadiance = giIn && giShine > 0.5 ? giRadiance( giPos, normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz ), giView, material.roughness, giRoom, giCell ) : getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`,
  );
  patch(
    'lights_fragment_maps',
    'clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );',
    /* glsl */ `#ifdef USE_ANISOTROPY
			vec3 giView = normalize( ( vec4( geometryViewDir, 0.0 ) * viewMatrix ).xyz );
		#endif
		clearcoatRadiance += giIn && giShine > 0.5 ? giRadiance( giPos, normalize( ( vec4( geometryClearcoatNormal, 0.0 ) * viewMatrix ).xyz ), giView, material.clearcoatRoughness, giRoom, giCell ) : getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );`,
  );

  const shared: Record<string, THREE.IUniform> = { ...giUniforms, ...cityLitUniforms };
  const lib = THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, THREE.IUniform> }>;
  for (const name of ['lambert', 'phong', 'toon', 'standard', 'physical']) Object.assign(lib[name]!.uniforms, shared);
  const utils = THREE.UniformsUtils as unknown as { clone(src: Record<string, THREE.IUniform>): Record<string, THREE.IUniform> };
  const clone = utils.clone;
  utils.clone = (src) => {
    if (!('giOn' in src)) return clone(src);
    const own: Record<string, THREE.IUniform> = {};
    for (const [k, u] of Object.entries(src)) if (!(k in shared)) own[k] = u;
    return Object.assign(clone(own), shared);
  };
}
