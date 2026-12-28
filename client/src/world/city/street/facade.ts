// Every building's walls, near and far, in one draw. A face carries only its size, its windows'
// rhythm and a seed; the shader does the rest: brick, stone, stucco, concrete, a loft's big paned
// windows or a curtain wall, each window set back in its reveal with its frame and sill, and behind
// the glass a room with depth (interior mapping: the eye's ray followed into a box a bay wide and a
// storey high to the wall, floor or ceiling it meets), lit or dark, its curtains drawn, half drawn
// or open. No two windows are the same and nothing repeats. What is too far off to see is left out
// as it shrinks, so nothing shimmers. Low draws the same buildings with flat windows.
//
// front.ts puts real sills, balconies and shops on the ones by the street; `gridOf` tells it where
// the shader's windows are.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { BARE, LAYER, NOISE, surfaceUniforms, TILE_COUNT, type SurfaceName } from './surfaces.ts';

export type Style = 'brick' | 'pale' | 'stone' | 'stucco' | 'glass' | 'ribbon' | 'loft' | 'blank';
const STYLES: readonly Style[] = ['brick', 'pale', 'stone', 'stucco', 'glass', 'ribbon', 'loft', 'blank'];

/** A style's wall, its bay and storey (m), its window's share of each, and how deep it is set. */
export const LOOKS: Record<Style, { wall: SurfaceName; bay: number; floor: number; w: number; h: number; deep: number; tints: string[] }> = {
  brick: { wall: 'brick', bay: 2.7, floor: 3.5, w: 0.46, h: 0.56, deep: 0.24, tints: ['#c9b0a4', '#b99a88', '#d8c8bc', '#a89088', '#8f7a72'] },
  pale: { wall: 'pale-brick', bay: 2.9, floor: 3.4, w: 0.48, h: 0.55, deep: 0.24, tints: ['#d6cdbc', '#b8b0a4', '#c8bca8', '#9c9890'] },
  stone: { wall: 'stone', bay: 3.0, floor: 3.9, w: 0.5, h: 0.62, deep: 0.34, tints: ['#d8d0c2', '#c8c4bc', '#d6cab4', '#b4b2ae'] },
  stucco: { wall: 'plaster', bay: 3.1, floor: 3.2, w: 0.5, h: 0.6, deep: 0.2, tints: ['#c98f6a', '#d8b27a', '#9fae9c', '#c9a49a', '#d8cdb8', '#8f9fae'] },
  glass: { wall: 'plain', bay: 1.6, floor: 3.9, w: 0.95, h: 0.76, deep: 0.07, tints: ['#8a929c', '#6e7a80', '#9a8f80', '#5a626c'] },
  ribbon: { wall: 'concrete', bay: 3.4, floor: 3.7, w: 0.94, h: 0.5, deep: 0.3, tints: ['#b8b4ac', '#a8a49c', '#c4b8a6', '#9aa0a4'] },
  loft: { wall: 'brick', bay: 4.2, floor: 4.3, w: 0.76, h: 0.68, deep: 0.3, tints: ['#a88470', '#b8a090', '#94705e'] },
  blank: { wall: 'concrete', bay: 3, floor: 3, w: 0, h: 0, deep: 0, tints: ['#8a8680'] },
};

/** Kept clear at a face's two ends (m). */
export const MARGIN = 0.5;

export interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Its foot and its top (m). */
  y0: number;
  y1: number;
  style: Style;
  tint: THREE.Color;
  seed: number;
  /** The share of its rooms with a light on. */
  lit: number;
  /** Faces left out (front.ts builds them, or another building hides them). */
  skip?: string;
  /** No windows on this face (a party wall): 'x', 'X', 'z', 'Z'. */
  bare?: string;
  /** Without a roof (another tier stands on it). */
  open?: boolean;
}

export interface Grid {
  bays: number;
  bay: number;
  floors: number;
  floor: number;
  w: number;
  h: number;
}

/** A face's windows: how many bays and storeys fit it, their size, and a window's own. */
export function gridOf(style: Style, wide: number, high: number): Grid {
  const L = LOOKS[style];
  const bays = Math.max(1, Math.round((wide - MARGIN * 2) / L.bay));
  const floors = Math.max(1, Math.floor((high - 0.5) / L.floor));
  const bay = (wide - MARGIN * 2) / bays;
  return { bays, bay, floors, floor: L.floor, w: bay * L.w, h: L.floor * L.h };
}

const VERTEX_PARS = /* glsl */ `
#include <common>
attribute vec2 aWall;
attribute vec4 aFace;
attribute vec4 aLook;
attribute vec3 aTint;
varying vec2 vWall;
flat varying vec4 vFace;
flat varying vec4 vLook;
flat varying vec3 vTone;
flat varying vec3 vN;
varying vec3 vWp;
`;
const VERTEX = /* glsl */ `
#include <project_vertex>
vWall = aWall;
vFace = aFace;
vLook = aLook;
vTone = aTint;
vN = normal;
vWp = position;
`;

const PARS = /* glsl */ `
#include <common>
uniform mediump sampler2DArray uTiles;
uniform float uBare;
#ifdef RICH
uniform mediump sampler2DArray uRelief;
#endif
uniform float uMetres[ ${TILE_COUNT} ];
uniform vec3 uHaze;
uniform vec3 uHazeSun;
uniform vec3 uSunward;
uniform vec4 uHazeAt;
uniform float uGlow;
varying vec2 vWall;
flat varying vec4 vFace;
flat varying vec4 vLook;
flat varying vec3 vTone;
flat varying vec3 vN;
varying vec3 vWp;
${NOISE}
vec3 fNormal;
float fRough = 0.8;
float fMetal = 0.0;
vec3 fEmit = vec3( 0.0 );

float wallLayer( int s ) {
  if ( s == 0 || s == 6 ) return ${LAYER.brick}.0;
  if ( s == 1 ) return ${LAYER['pale-brick']}.0;
  if ( s == 2 ) return ${LAYER.stone}.0;
  if ( s == 3 ) return ${LAYER.plaster}.0;
  return ${LAYER.concrete}.0;
}

// how much of a soft-edged box a point is in: b its half size, w the edge's width
float inBox( vec2 p, vec2 b, vec2 w ) {
  vec2 e = smoothstep( - w, w, b - abs( p ) );
  return e.x * e.y;
}

// the colour of a room's own light
vec3 lampTone( float h, bool office ) {
  if ( office ) return h < 0.4 ? vec3( 0.82, 0.92, 1.0 ) : h < 0.75 ? vec3( 1.0, 0.93, 0.82 ) : vec3( 0.9, 1.0, 0.94 );
  return h < 0.5 ? vec3( 1.0, 0.6, 0.28 ) : h < 0.78 ? vec3( 1.0, 0.74, 0.46 ) : h < 0.92 ? vec3( 1.0, 0.48, 0.18 ) : vec3( 0.42, 0.6, 1.0 );
}

#ifdef RICH
// what the eye meets inside: h where its ray goes through the glass (from the bay's middle), d the ray
vec3 roomAt( vec2 h, vec3 d, vec2 cell, vec4 r, bool office, vec3 lamp, float on ) {
  float deep = office ? 7.0 : 3.6 + 1.6 * r.x;
  vec2 b = vec2( office ? cell.x * 3.0 : cell.x * 0.5, cell.y * 0.5 - 0.12 );
  // (an office is one floor open from side to side: its ray never meets a side wall near)
  vec2 at = h;
  vec3 inv = 1.0 / vec3( abs( d.x ) < 1e-4 ? 1e-4 : d.x, abs( d.y ) < 1e-4 ? 1e-4 : d.y, d.z );
  float tx = ( sign( d.x ) * b.x - at.x ) * inv.x;
  float ty = ( sign( d.y ) * b.y - at.y ) * inv.y;
  float tz = deep * inv.z;
  float t = min( tz, min( tx, ty ) );
  vec3 p = vec3( at, 0.0 ) + d * t;
  float into = p.z / deep;
  vec3 wall = mix( vec3( 0.74, 0.68, 0.6 ), vec3( 0.5 + 0.4 * r.y, 0.5 + 0.35 * r.z, 0.5 + 0.35 * r.w ), office ? 0.12 : 0.6 );
  vec3 c;
  float light;
  if ( t == ty ) {
    if ( d.y > 0.0 ) {
      // the ceiling: a fitting in a home, rows of panels over desks
      c = vec3( 0.82 );
      light = 0.75;
      vec2 g = office ? abs( fract( vec2( p.x / 2.4, p.z / 1.8 ) ) - 0.5 ) - vec2( 0.3, 0.1 ) : vec2( length( vec2( p.x, p.z - deep * 0.5 ) ) - 0.24 );
      light += 5.0 * ( 1.0 - smoothstep( 0.0, 0.05, max( g.x, g.y ) ) );
    } else {
      c = office ? vec3( 0.2, 0.21, 0.23 ) : mix( vec3( 0.32, 0.2, 0.12 ), vec3( 0.42, 0.36, 0.3 ), r.y );
      light = 0.6;
    }
  } else if ( t == tz ) {
    c = wall;
    light = 0.95 - 0.25 * abs( p.y / b.y );
    // a picture, a doorway or shelves on the back wall
    vec2 q = p.xy - vec2( ( r.z - 0.5 ) * b.x, 0.1 );
    float pic = inBox( q, vec2( 0.42 + 0.3 * r.w, 0.34 ), vec2( 0.02 ) );
    c = mix( c, vec3( 0.2 + 0.5 * r.w, 0.18 + 0.3 * r.x, 0.2 + 0.3 * r.y ), pic * step( 0.35, r.y ) );
    float door = inBox( p.xy - vec2( ( r.w - 0.5 ) * b.x * 1.2, - b.y + 1.0 ), vec2( 0.45, 1.05 ), vec2( 0.02 ) );
    c = mix( c, c * 0.25, door * step( r.y, 0.55 ) );
  } else {
    c = wall * 0.92;
    light = 0.72 - 0.2 * into;
    float shelf = step( 0.55, r.z ) * step( 0.35, into ) * step( into, 0.8 );
    c = mix( c, vec3( 0.28, 0.17, 0.1 ) * ( 0.6 + 0.8 * step( 0.12, fract( p.y / 0.42 ) ) * ( 0.4 + cHash( floor( vec2( p.z * 9.0, p.y / 0.42 ) ) ) ) ), shelf );
  }
  // what stands in it, against the light: a sofa or a table, a floor lamp; desks and screens
  float zf = deep * 0.45;
  vec2 f = at + d.xy * ( zf * inv.z );
  if ( zf * inv.z < t ) {
    if ( office ) {
      float n = floor( f.x / 1.5 );
      vec2 k = vec2( fract( f.x / 1.5 ) - 0.5, f.y + b.y );
      if ( k.y < 0.78 ) { c = vec3( 0.16 ); light = 0.3; }
      else if ( k.y < 1.25 && abs( k.x ) < 0.24 && k.y > 0.86 ) { c = cHash( vec2( n, r.x * 91.0 ) ) < 0.4 ? vec3( 0.35, 0.5, 0.75 ) : vec3( 0.05 ); light = 0.8; }
    } else {
      float x = f.x - ( r.x - 0.5 ) * b.x;
      float y = f.y + b.y;
      if ( y < 0.8 && abs( x ) < 0.75 ) { c = vec3( 0.2 + 0.25 * r.z, 0.16 + 0.14 * r.y, 0.14 + 0.16 * r.w ) * ( 0.6 + 0.4 * y ); light = 0.55; }
      vec2 l = vec2( x - ( r.w < 0.5 ? 1.0 : -1.0 ), y - 1.45 );
      if ( abs( l.x ) < 0.17 + 0.05 * ( 0.17 - l.y ) && abs( l.y ) < 0.16 ) { c = vec3( 1.0, 0.86, 0.66 ); light = 2.6; }
      else if ( abs( l.x ) < 0.012 && l.y < 0.0 ) { c = vec3( 0.05 ); light = 0.4; }
      light += 0.7 * exp( - dot( l, l ) * 1.6 );
    }
  }
  light *= 1.0 - 0.35 * into;
  return c * ( lamp * light * on );
}
#endif

void facade( inout vec3 color ) {
  int style = int( vLook.x + 0.5 );
  float seed = vLook.y;
  vec3 N = vN;
  fNormal = N;
  vec3 T = vec3( N.z, 0.0, - N.x );
  vec2 p = vWall;
  vec2 px = max( fwidth( p ), vec2( 1e-4 ) );
  float layer = wallLayer( style );
  if ( N.y > 0.5 ) {
    // a flat roof: gravel and tar
    color = vec3( 0.05, 0.048, 0.046 ) * ( 0.7 + 0.6 * cNoise( vWp.xz * 0.7 ) );
    fRough = 0.95;
    return;
  }
  // --- the wall
  float m = uMetres[ int( layer ) ];
  vec2 wuv = vec2( p.x, - p.y ) / m + seed * 7.0;
  vec3 wall = texture( uTiles, vec3( wuv, layer ) ).rgb + ${BARE.color};
  wall *= vTone;
  float rough = 0.86;
  // weather: long streaks down it, a darker foot, soot under the cornice
  float streak = cNoise( vec2( p.x * 1.3 + seed * 90.0, p.y * 0.06 ) ) * 0.6 + cNoise( vec2( p.x * 5.0, p.y * 0.2 + seed * 40.0 ) ) * 0.4;
  wall *= 0.74 + 0.46 * streak;
  wall *= 1.0 - 0.35 * smoothstep( 1.8, 0.0, vFace.y - p.y );
  #ifdef RICH
    vec3 rel = texture( uRelief, vec3( wuv, layer ) ).rgb + ${BARE.relief};
    vec2 bump = ( rel.xy * 2.0 - 1.0 ) * smoothstep( 0.09, 0.02, max( px.x, px.y ) );
    vec3 wn = normalize( T * bump.x + vec3( 0.0, bump.y, 0.0 ) + N );
    rough = clamp( rel.b, 0.35, 1.0 );
  #else
    vec3 wn = N;
  #endif

  // --- the windows' grid
  vec2 cell = vFace.zw;
  vec2 g = vec2( p.x - ${MARGIN.toFixed(1)}, p.y );
  vec2 id = floor( g / cell );
  vec2 count = floor( vec2( vFace.x - ${(MARGIN * 2).toFixed(1)}, vFace.y - 0.45 ) / cell + 0.02 );
  bool grid = vLook.z > 0.0 && id.x >= 0.0 && id.y >= 0.0 && id.x < count.x && id.y < count.y;
  vec2 q = g - ( id + 0.5 ) * cell;
  if ( style == 2 || style == 5 ) {
    // a course of stone at each storey, drawn by its shadow
    float c = abs( g.y - floor( g.y / cell.y + 0.5 ) * cell.y );
    if ( g.y > 0.0 ) wall *= 1.0 - 0.3 * ( 1.0 - smoothstep( 0.03, 0.05 + px.y, c ) );
  }
  color = wall;
  fNormal = wn;
  fRough = rough;
  if ( ! grid ) return;

  bool office = style == 4 || style == 5;
  vec2 hw = cell * vLook.zw * 0.5;
  q.y -= cell.y * ( office ? 0.03 : 0.02 );
  vec4 r = vec4( cHash( id + seed * 311.0 ), cHash( id * 1.7 + seed * 173.0 + 5.0 ), cHash( id * 2.3 + seed * 97.0 + 11.0 ), cHash( id * 3.1 + seed * 61.0 + 23.0 ) );
  float floorHash = cHash( vec2( id.y, seed * 517.0 ) );
  float on;
  if ( office ) {
    float runAt = floor( floorHash * 53.0 );
    on = floorHash < 0.42 ? 0.0 : floorHash > 0.86 ? step( r.x, 0.95 ) : step( mod( id.x + runAt, 13.0 ), 2.0 + floor( 7.0 * fract( floorHash * 91.0 ) ) );
    // (at dusk most of them have gone home)
    on *= step( cHash( vec2( id.y + 3.0, seed * 77.0 ) ), uHazeAt.w * 2.6 );
  } else on = step( r.x, uHazeAt.w );
  vec3 lamp = lampTone( office ? fract( floorHash * 37.0 ) : r.w, office );
  on *= 0.3 + 0.6 * r.y * r.y;

  // the surround: a pale sill and lintel drawn round a punched window
  if ( style <= 3 || style == 6 ) {
    vec3 trim = style == 2 ? wall * 1.12 : mix( vec3( 0.42, 0.39, 0.34 ), vTone * 0.5, 0.25 ) * ( 0.75 + 0.4 * streak );
    vec2 s = q - vec2( 0.0, - hw.y - 0.07 );
    float sill = inBox( s, vec2( hw.x + 0.1, 0.07 ), px * 0.7 );
    float lint = inBox( q - vec2( 0.0, hw.y + 0.11 ), vec2( hw.x + ( style == 6 ? 0.05 : 0.13 ), 0.11 ), px * 0.7 );
    color = mix( color, trim, max( sill, lint ) );
    // and the shadow and the streaks under the sill
    float under = inBox( q - vec2( 0.0, - hw.y - 0.32 ), vec2( hw.x + 0.06, 0.18 ), vec2( 0.05, 0.16 ) + px );
    color *= 1.0 - 0.4 * under * ( 1.0 - sill );
  } else if ( style == 4 ) {
    // a curtain wall between its panes: aluminium mullions over dark spandrel glass
    float mull = 1.0 - smoothstep( 0.035, 0.035 + px.x, cell.x * 0.5 - abs( q.x ) );
    color = mix( vTone * vec3( 0.05, 0.055, 0.065 ), vTone * 0.42, mull );
    fRough = mix( 0.16, 0.36, mull );
    fMetal = 0.65 * mull;
    fNormal = N;
  }
  float win = inBox( q, hw, px * 0.6 );
  if ( win <= 0.001 ) return;

  // --- through the opening
  vec3 c = vec3( 0.0 );
  vec3 n = N;
  vec3 e = vec3( 0.0 );
  float ro = 0.05;
  float me = 0.0;
  vec3 frameTone = office ? vec3( 0.05 ) : ( fract( seed * 13.0 ) < 0.55 ? vec3( 0.34, 0.33, 0.3 ) : vec3( 0.035, 0.04, 0.045 ) );
  #ifdef RICH
  vec3 view = normalize( vWp - cameraPosition );
  vec3 d = vec3( dot( view, T ), view.y, max( - dot( view, N ), 0.02 ) );
  float deep = style == 4 ? 0.07 : style == 2 ? 0.34 : 0.24;
  vec2 h = q + d.xy * ( deep / d.z );
  vec2 out2 = abs( h ) - hw;
  if ( max( out2.x, out2.y ) > 0.0 ) {
    // the side of the opening
    float tx = ( sign( d.x ) * hw.x - q.x ) / ( abs( d.x ) < 1e-4 ? 1e-4 : d.x );
    float ty = ( sign( d.y ) * hw.y - q.y ) / ( abs( d.y ) < 1e-4 ? 1e-4 : d.y );
    bool side = tx < ty;
    n = side ? ( d.x > 0.0 ? - T : T ) : vec3( 0.0, d.y > 0.0 ? - 1.0 : 1.0, 0.0 );
    float z = clamp( min( tx, ty ) * d.z / deep, 0.0, 1.0 );
    c = ( style == 4 ? vTone * 0.3 : side ? wall * 0.8 : mix( wall, vec3( 0.4, 0.37, 0.33 ), 0.6 ) ) * ( 1.0 - 0.5 * z );
    ro = 0.8;
  } else {
    float px1 = max( px.x, px.y );
    // the frame: its rim, a bar between the sashes, a loft's small panes
    float rim = 1.0 - inBox( h, hw - 0.05, px * 0.7 );
    float bars;
    if ( style == 6 ) {
      vec2 pane = vec2( hw.x * 2.0 / 4.0, hw.y * 2.0 / 4.0 );
      vec2 k = abs( fract( ( h + hw ) / pane ) - 0.5 ) * pane;
      bars = max( smoothstep( pane.x * 0.5 - 0.022 - px.x, pane.x * 0.5 - 0.022, k.x ), smoothstep( pane.y * 0.5 - 0.022 - px.y, pane.y * 0.5 - 0.022, k.y ) );
    } else if ( office ) {
      bars = style == 5 ? 1.0 - smoothstep( 0.03, 0.03 + px.x, abs( abs( h.x ) - hw.x * 0.5 ) ) : 0.0;
    } else if ( fract( seed * 7.0 ) < 0.5 ) {
      // sash: one bar across
      bars = 1.0 - smoothstep( 0.035, 0.035 + px.y, abs( h.y ) );
    } else bars = max( 1.0 - smoothstep( 0.04, 0.04 + px.x, abs( h.x ) ), 1.0 - smoothstep( 0.03, 0.03 + px.y, abs( h.y - hw.y * 0.45 ) ) );
    float frame = max( rim, bars );
    vec3 inside;
    if ( px1 < 0.09 ) inside = roomAt( h, d, cell, r, office, lamp, on );
    else inside = lamp * on * ( 0.42 + 0.4 * h.y / hw.y );
    // curtains and blinds, just behind the glass
    if ( ! office ) {
      vec2 k = h + d.xy * ( 0.1 / d.z );
      float folds = 0.7 + 0.3 * sin( k.x * 46.0 + 3.0 * sin( k.x * 9.0 + r.x * 6.0 ) );
      folds = mix( folds, 0.72, smoothstep( 0.02, 0.06, px.x ) );
      vec3 cloth = mix( vec3( 0.78, 0.7, 0.58 ), vec3( 0.35 + 0.5 * r.x, 0.3 + 0.35 * r.z, 0.3 + 0.35 * r.w ), 0.5 );
      float edge = r.z < 0.38 ? hw.x * ( 0.45 + 0.4 * r.y ) : r.z < 0.52 ? - 0.02 : 99.0;
      float drawn = smoothstep( - 0.01, 0.01 + px.x, abs( k.x ) - edge );
      if ( r.z > 0.72 ) {
        // a roller blind part way down
        drawn = smoothstep( - 0.01, 0.01 + px.y, k.y - hw.y * ( 1.0 - 1.7 * r.y ) );
        folds = 0.86;
      }
      vec3 lit = cloth * folds * lamp * on * ( 0.42 + 0.2 * clamp( k.y / hw.y, - 1.0, 1.0 ) );
      inside = mix( inside, lit, drawn );
      c = mix( c, cloth * folds * 0.16, drawn * 0.8 );
    } else if ( r.w < 0.3 ) {
      float slats = 0.6 + 0.4 * smoothstep( 0.35, 0.5, abs( fract( h.y / 0.06 ) - 0.5 ) * 2.0 );
      float drawn = smoothstep( 0.0, 0.01 + px.y, h.y - hw.y * ( 1.0 - 1.4 * r.x ) );
      inside = mix( inside, lamp * on * 0.5 * mix( slats, 0.7, smoothstep( 0.01, 0.03, px.y ) ), drawn );
    }
    c = mix( c + vec3( 0.006, 0.008, 0.01 ), frameTone * vec3( 0.9 ), frame );
    e = inside * ( 1.0 - frame ) * uGlow;
    ro = mix( 0.05, 0.5, frame );
    // old panes aren't quite flat, nor quite in line with each other
    vec2 tilt = ( vec2( cHash( id + seed ), cHash( id + seed + 9.0 ) ) - 0.5 ) * ( office ? 0.012 : 0.05 );
    n = normalize( N + T * tilt.x + vec3( 0.0, tilt.y, 0.0 ) );
  }
  #else
    // flat, with the reveal's shadow down one side and along the head
    float shade = max( smoothstep( hw.y - 0.26, hw.y - 0.06, q.y ), smoothstep( hw.x - 0.16, hw.x - 0.03, abs( q.x ) ) );
    float bars = office ? 0.0 : 1.0 - smoothstep( 0.04, 0.04 + px.y, abs( q.y ) );
    if ( style == 6 ) bars = max( bars, 1.0 - smoothstep( 0.03, 0.03 + px.x, abs( abs( q.x ) - hw.x * 0.4 ) ) );
    vec3 sky = mix( uHaze * 0.4, uHaze * 1.1, clamp( 0.5 + q.y / hw.y * 0.5, 0.0, 1.0 ) );
    float curtain = r.z < 0.4 ? smoothstep( hw.x * 0.5, hw.x * 0.56, abs( q.x ) ) : 0.0;
    vec3 inside = lamp * on * ( 0.4 + 0.3 * q.y / hw.y ) * mix( 1.0, 0.55, curtain );
    c = mix( vec3( 0.02 ), wall * 0.3, max( shade * 0.8, bars ) );
    e = ( inside * uGlow + sky * 0.25 ) * ( 1.0 - max( shade * 0.7, bars ) );
  #endif
  color = clamp( mix( color, c, win ), 0.0, 1.0 );
  fEmit = clamp( e * win, 0.0, 6.0 );
  vec3 nn = mix( fNormal, n, win );
  fNormal = dot( nn, nn ) > 0.01 ? normalize( nn ) : N;
  fRough = mix( fRough, ro, win );
  fMetal *= 1.0 - win;
}
`;

/** The air between: what a building fades into with distance, and how fast. */
export interface Air {
  haze: THREE.ColorRepresentation;
  /** Toward the sun the haze glows this colour. */
  sunHaze?: THREE.ColorRepresentation;
  sun?: THREE.Vector3;
  /** Where the haze starts and where it has half hidden a building (m); how low it lies. */
  from: number;
  half: number;
  /** How bright lit rooms are. */
  glow: number;
  /** The share of homes with a light on. */
  lit: number;
}

function material(q: Quality, air: Air): THREE.Material {
  const high = q === 'high';
  const m = high ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }) : new THREE.MeshLambertMaterial();
  m.name = 'city:facades';
  m.defines = { ...m.defines, ...(high ? { RICH: '' } : {}) };
  const uniforms = {
    ...surfaceUniforms(q),
    uHaze: { value: new THREE.Color(air.haze) },
    uHazeSun: { value: new THREE.Color(air.sunHaze ?? air.haze) },
    uSunward: { value: (air.sun ?? new THREE.Vector3(0, 1, 0)).clone().normalize() },
    uHazeAt: { value: new THREE.Vector4(air.from, air.half, 0, air.lit) },
    uGlow: { value: air.glow },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_PARS).replace('#include <project_vertex>', VERTEX);
    let f = shader.fragmentShader
      .replace('#include <common>', PARS)
      .replace('#include <map_fragment>', 'vec3 fColor; facade( fColor ); diffuseColor.rgb = fColor;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEmit;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( fNormal, 0.0 ) ).xyz );')
      // the air: thicker the further off, and a little lighter high up
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          // (along an edge seen nearly side on one pixel can come out wild, and the bloom would make a flare of it)
          outgoingLight = clamp( outgoingLight, 0.0, 6.0 );
          vec3 away = vWp - cameraPosition;
          float dist = length( away );
          float air = 1.0 - exp2( - max( 0.0, dist - uHazeAt.x ) / uHazeAt.y );
          float s = max( 0.0, dot( away / dist, uSunward ) );
          outgoingLight = mix( outgoingLight, mix( uHaze, uHazeSun, s * s * s ), air );
        }
        #include <opaque_fragment>`,
      );
    // the moon or the low sun in a pane is a bright patch, not a flare across half the screen
    if (high) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.5 ) );');
    if (high) f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;');
    shader.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `facades|${q}`;
  return m;
}

/** The blocks' walls and roofs as one mesh. */
export function facades(blocks: readonly Block[], q: Quality, air: Air): { mesh: THREE.Mesh; setQuality(q: Quality): void; setEnv(env: THREE.Texture | null, k: number): void; dispose(): void } {
  const pos: number[] = [];
  const nor: number[] = [];
  const wall: number[] = [];
  const face: number[] = [];
  const look: number[] = [];
  const tint: number[] = [];
  const index: number[] = [];
  for (const b of blocks) {
    const L = LOOKS[b.style];
    const s = STYLES.indexOf(b.style);
    const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
    const H = b.y1 - b.y0;
    const side = (key: string, n: number[], wide: number, at: (u: number) => [number, number]) => {
      if (b.skip?.includes(key)) return;
      const i = pos.length / 3;
      const g = gridOf(b.style, wide, H);
      const bare = b.style === 'blank' || b.bare?.includes(key);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const [x, z] = at(u);
        pos.push(x, v ? b.y1 : b.y0, z);
        nor.push(...n);
        wall.push(u * wide, v * H);
        face.push(wide, H, g.bay, g.floor);
        look.push(s, b.seed, bare ? 0 : L.w, L.h);
        tint.push(b.tint.r, b.tint.g, b.tint.b);
      }
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    // each along its own left to right, as seen from outside
    side('Z', [0, 0, 1], b.w, (u) => [x0 + u * b.w, z1]);
    side('z', [0, 0, -1], b.w, (u) => [x1 - u * b.w, z0]);
    side('X', [1, 0, 0], b.d, (u) => [x1, z1 - u * b.d]);
    side('x', [-1, 0, 0], b.d, (u) => [x0, z0 + u * b.d]);
    if (b.open) continue;
    const i = pos.length / 3;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const) {
      pos.push(x, b.y1, z);
      nor.push(0, 1, 0);
      wall.push(x, z);
      face.push(b.w, b.d, 3, 3);
      look.push(7, b.seed, 0, 0);
      tint.push(b.tint.r, b.tint.g, b.tint.b);
    }
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 2));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 4));
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 4));
  g.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  let mat = material(q, air);
  let env: [THREE.Texture | null, number] = [null, 1];
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'facades';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const setEnv = (t: THREE.Texture | null, k: number) => {
    env = [t, k];
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.envMap = t;
      mat.envMapIntensity = k;
    }
  };
  return {
    mesh,
    setEnv,
    setQuality(to) {
      const old = mat;
      mat = material(to, air);
      setEnv(...env);
      mesh.material = mat;
      old.dispose();
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}
