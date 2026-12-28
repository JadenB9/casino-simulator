// Soft shadows from the lamp over the table you're at: percentage-closer soft shadows, so a card
// lying on the felt has an edge as crisp as its own and the shadow of a hand above it spreads and
// fades the way a real lamp's does. three's shader for BasicShadowMap (one hard tap) gives way to
// this one: a few taps find what stands between the pixel and the lamp and how far off it is, and
// that sizes the blur of the rest. One light in the game casts shadows (world/lighting.ts, the
// focus spot, High only), so the lamp's lens is written into the shader.
//
// The light's own settings mean what they do here: `shadow.radius` is the lamp's radius and
// `shadow.bias` the gap a surface allows before it shades itself, both in metres, and
// `shadow.intensity` 0 costs nothing past the test.

import * as THREE from 'three';

/** The lamp: half its cone (radians), the share of it its shadow camera sees, and how near and far (m). */
export const LAMP = { angle: 0.62, sees: 0.8, near: 0.5, far: 9 } as const;

const TAPS = 28;
const FIND = 10;

const HARD = /float getShadow\( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord \) \{(?:(?!float getShadow)[\s\S])*?step\( shadowCoord\.z, depth \);[\s\S]*?return mix\( 1\.0, shadow, shadowIntensity \);\s*\}/;

const SOFT = /* glsl */ `
vec2 lampTap( int i, int n, float phi ) {
  float r = sqrt( ( float( i ) + 0.5 ) / float( n ) );
  float a = float( i ) * 2.399963229728653 + phi;
  return vec2( cos( a ), sin( a ) ) * r;
}
// a depth in the lamp's map as metres from the lamp
float lampDepth( float z ) {
  return ${(LAMP.near * LAMP.far).toFixed(4)} / ( ${LAMP.far.toFixed(4)} - z * ${(LAMP.far - LAMP.near).toFixed(4)} );
}
float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
  float lit = 1.0;
  vec3 p = shadowCoord.xyz / shadowCoord.w;
  if ( shadowIntensity > 0.0 && p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 && p.z < 1.0 && shadowCoord.w > 0.0 ) {
    float d = lampDepth( p.z );
    float across = 1.0 / ( ${(2 * Math.tan(LAMP.angle * LAMP.sees)).toFixed(5)} * d );
    float texel = 1.0 / shadowMapSize.x;
    float phi = 6.28318530718 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    // what's in the way, and how far off
    float reach = max( shadowRadius * 0.55 * across, 2.0 * texel );
    float sum = 0.0;
    float found = 0.0;
    for ( int i = 0; i < ${FIND}; i ++ ) {
      float z = lampDepth( textureLod( shadowMap, p.xy + lampTap( i, ${FIND}, phi ) * reach, 0.0 ).r );
      float hit = step( z, d - shadowBias );
      sum += z * hit;
      found += hit;
    }
    if ( found > 0.0 ) {
      float off = sum / found;
      float blur = clamp( shadowRadius * ( d - off ) / off * across, 1.25 * texel, reach * 1.6 );
      float open = 0.0;
      for ( int i = 0; i < ${TAPS}; i ++ ) {
        float z = lampDepth( textureLod( shadowMap, p.xy + lampTap( i, ${TAPS}, phi ) * blur, 0.0 ).r );
        open += step( d - shadowBias, z );
      }
      lit = open / ${TAPS.toFixed(1)};
    }
  }
  return mix( 1.0, lit, shadowIntensity );
}`;

let installed = false;

/** Put the soft lamp in three's shaders: once, before any material compiles. False if three's own has changed shape. */
export function installSoftShadows(): boolean {
  if (installed) return true;
  const src = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (!HARD.test(src)) return false;
  THREE.ShaderChunk.shadowmap_pars_fragment = src.replace(HARD, SOFT);
  installed = true;
  return true;
}
