// The city's lamps, read by every lit material out of doors. The light rig outside is only a sky
// and a moon, so what a street lamp, a shop window or the canopy gives the ground, a wall, a car or
// somebody walking past is looked up here: a map of the zone seen from above (world/city/street/
// lamplight.ts works it out when the zone is built) holding, for every half metre, how much light
// falls there, what colour, and where it comes from. From that a fragment at any height, facing any
// way, works out its own share: a wall is brightest beside a lamp's head and dark over it, a car's
// roof brighter than its doors.
//
// render/gi.ts puts these functions into three's light chunks beside the casino's baked light, and
// `cityOn` is only 1 in the zones that have a map. One texture, and a branch where it's off.

import * as THREE from 'three';

/** How many lamps the damp ground mirrors at a time (the nearest). */
const SHINING = 14;

function blank(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return t;
}

export const cityUniforms = {
  cityOn: { value: 0 },
  /** The map's corner (x, z) and its size in metres. */
  citySite: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Left half: the light on the ground. Right half: how far off its source is (x, z), how high, how much it comes from one side. */
  cityLamps: { value: blank() as THREE.Texture },
  /** The nearest lamps, for the reflections: where each is, how strong (w), and its colour. */
  cityLampAt: { value: Array.from({ length: SHINING }, () => new THREE.Vector4()) },
  cityLampColor: { value: Array.from({ length: SHINING }, () => new THREE.Color(0, 0, 0)) },
};

/** What every lit material's shader needs to know of it (the lamps' reflections are the city's own materials'). */
export const cityLitUniforms = { cityOn: cityUniforms.cityOn, citySite: cityUniforms.citySite, cityLamps: cityUniforms.cityLamps };

export const CITY_PARS = /* glsl */ `
uniform float cityOn;
uniform vec4 citySite;
uniform highp sampler2D cityLamps;

vec3 cityIrradiance( vec3 p, vec3 n ) {
  // a wall reads the light just in front of it
  vec2 at = ( p.xz + n.xz * 0.5 - citySite.xy ) / citySite.zw;
  if ( at.x <= 0.0 || at.y <= 0.0 || at.x >= 1.0 || at.y >= 1.0 ) return vec3( 0.0 );
  at.x = clamp( at.x, 0.003, 0.997 ) * 0.5;
  vec3 e = textureLod( cityLamps, at, 0.0 ).rgb;
  vec4 s = textureLod( cityLamps, at + vec2( 0.5, 0.0 ), 0.0 );
  vec3 to = vec3( s.x, s.z - p.y, s.y );
  float r2 = max( dot( to, to ), 0.5 );
  vec3 l = to * inversesqrt( r2 );
  // the lamps throw down: next to nothing at their own height, none over them
  float down = smoothstep( -0.04, 0.4, l.y );
  float soft = 0.55 * ( 1.0 - s.w ) + 0.08;
  float facing = max( 0.0, ( dot( n, l ) + soft ) / ( 1.0 + soft ) );
  float near = min( ( s.x * s.x + s.y * s.y + s.z * s.z ) / r2, 4.0 );
  // and what the lit ground gives back, less and less up a wall
  float bounce = 0.13 * exp( - max( p.y, 0.0 ) * 0.13 ) * ( 0.75 - 0.35 * n.y );
  return e * ( near * down * facing + bounce );
}
`;
