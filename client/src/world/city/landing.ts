// 2.2.2: what an elevator shows in the hall, over and beside its doors: the display that counts the car
// in (a dot-matrix one: the numbers roll past as it goes by the floors, between two arrows), the lamp
// over it that lights when the car is there, and the two call buttons, whose rings light when it's
// called. One small mesh to a bank, one material for every bank (only one floor is ever drawn), and
// nothing redrawn as it counts: the numbers are on one strip, and the shader slides it.

import * as THREE from 'three';
import { FLOORS, levelLabel } from '../../../../shared/src/lifts.ts';
import { calmUniform } from '../../app/comfort.ts';
import { STOREY } from './travel.ts';

/** The most cars a bank has (the ground floor's three). */
const MOST = 3;
/** The display's size on the wall (m), its dots' pitch, and a number's place on it. */
export const DISPLAY = { w: 0.62, h: 0.2 } as const;
const PITCH = 0.0068;
const LABEL = { w: 0.24, h: 0.2 } as const;
/** The strip of numbers: one to a cell, this many across, from the lowest level up. */
const CELL = { w: 120, h: 100 } as const;
const ACROSS = 8;
const LOWEST = Math.min(...FLOORS.map((f) => f.level));
const LEVELS = FLOORS[0]!.level - LOWEST + 1;
const DOWN = Math.ceil(LEVELS / ACROSS);

export const landing = {
  /** To a car: the level its display shows, which way it goes, its lamp (0-1), how many floors up it is from here. */
  uCars: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
  /** The call buttons' rings, up and down (0-1). */
  uCall: { value: new THREE.Vector2() },
  /** Which way there are floors to go to from here (up, down). */
  uWays: { value: new THREE.Vector2(1, 1) },
  uStrip: { value: null as THREE.Texture | null },
  uTick: { value: 0 },
  uCalm: calmUniform,
};

/** What a level's called on the display: the floors by their letters, the ones in between by number. */
export function calledLevel(level: number): string {
  return FLOORS.find((f) => f.level === level)?.key ?? levelLabel(level);
}

function strip(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = CELL.w * ACROSS;
  c.height = CELL.h * DOWN;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const draw = () => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 84px "Barlow Condensed", Arial, sans-serif';
    for (let i = 0; i < LEVELS; i++) g.fillText(calledLevel(LOWEST + i), ((i % ACROSS) + 0.5) * CELL.w, (Math.floor(i / ACROSS) + 0.5) * CELL.h + 6);
    tex.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return tex;
}

const f = (n: number) => n.toFixed(4);

let mat: THREE.MeshBasicMaterial | null = null;
export function landingMaterial(): THREE.MeshBasicMaterial {
  if (mat) return mat;
  const m = new THREE.MeshBasicMaterial();
  m.name = 'lift-landing';
  m.onBeforeCompile = (s) => {
    landing.uStrip.value ??= strip();
    Object.assign(s.uniforms, landing);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aPart;\nuniform vec4 uCars[${MOST}];\nvarying vec2 vAt;\nvarying vec2 vPart;\nvarying vec4 vCar;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = uv;\nvPart = aPart.xz;\nvCar = uCars[ int( aPart.y + 0.5 ) ];');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vAt;
        varying vec2 vPart;
        varying vec4 vCar;
        uniform vec2 uCall;
        uniform vec2 uWays;
        uniform sampler2D uStrip;
        uniform float uTick;
        uniform float uCalm;
        // an arrow's head, up (s 1) or down (-1), a metre from its middle to its point
        float arrowAt( vec2 p, float s, float soft ) {
          p.y *= s;
          float a = min( p.y + 0.62, ( 0.86 - p.y ) * 0.56 - abs( p.x ) * 0.83 );
          return smoothstep( -soft, soft, a );
        }
        // the number at p (m from the display's middle), with the levels rolling by
        float numberAt( vec2 p, float level, float lod ) {
          if ( abs( p.x ) > ${f(LABEL.w / 2)} ) return 0.0;
          float y = level - ${f(LOWEST)} + p.y / ${f(LABEL.h)};
          float n = clamp( floor( y + 0.5 ), 0.0, ${f(LEVELS - 1)} );
          vec2 in1 = vec2( p.x / ${f(LABEL.w)} + 0.5, 0.5 - ( y - n ) );
          if ( in1.y < 0.0 || in1.y > 1.0 ) return 0.0;
          vec2 cell = vec2( mod( n, ${f(ACROSS)} ), floor( n / ${f(ACROSS)} + 0.001 ) );
          vec2 at = ( cell + in1 ) / vec2( ${f(ACROSS)}, ${f(DOWN)} );
          return textureLod( uStrip, vec2( at.x, 1.0 - at.y ), lod ).r;
        }
        // what's drawn on the display at p: the number, the up arrow, the down arrow (shapes, 0-1)
        vec3 shownAt( vec2 p, float lod, float soft ) {
          float num = numberAt( p, vCar.x, lod );
          vec2 up = ( p + vec2( 0.225, 0.0 ) ) / 0.042;
          vec2 dn = ( p - vec2( 0.225, 0.0 ) ) / 0.042;
          float going = abs( vCar.y );
          // on its way, the arrow it goes by runs along; standing, they say where you can go from here
          float run = mix( fract( uTick * 1.4 ) * 2.8 - 1.4, 0.0, max( uCalm, 1.0 - going ) );
          return vec3( num, arrowAt( up - vec2( 0.0, run ), 1.0, soft ) * step( abs( up.y ), 1.5 ), arrowAt( dn + vec2( 0.0, run ), -1.0, soft ) * step( abs( dn.y ), 1.5 ) );
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `{
          float part = vPart.x;
          if ( part < 0.5 ) {
            vec2 size = vec2( ${f(DISPLAY.w)}, ${f(DISPLAY.h)} );
            vec2 p = ( vAt - 0.5 ) * size;
            float px = max( fwidth( p.x ), fwidth( p.y ) );
            float far = smoothstep( 0.3, 0.62, px / ${f(PITCH)} );
            vec2 cell = ( floor( p / ${f(PITCH)} ) + 0.5 ) * ${f(PITCH)};
            float dotd = length( p - cell ) / ${f(PITCH)};
            float aa = px / ${f(PITCH)};
            float bead = 1.0 - smoothstep( 0.40 - aa * 0.5, 0.44 + aa * 0.5, dotd );
            float lod = max( 0.0, log2( px * ${f(CELL.w / LABEL.w)} ) );
            vec3 near = smoothstep( 0.3, 0.6, shownAt( cell, 0.0, 0.1 ) ) * bead;
            vec3 wide = shownAt( p, lod, 0.06 + px * 12.0 ) * 0.62;
            vec3 on = mix( near, wide, far );
            float going = abs( vCar.y );
            vec2 way = mix( uWays * mix( 0.14, 1.0, vCar.z ), step( vec2( 0.5 ), vec2( vCar.y, - vCar.y ) ), going );
            vec3 glassy = vec3( 0.0022, 0.0028, 0.0045 ) + vec3( 0.0035, 0.0045, 0.007 ) * bead * ( 1.0 - far );
            vec3 col = glassy + vec3( 0.86, 0.95, 1.0 ) * 1.5 * on.x + vec3( 0.16, 0.48, 1.0 ) * 1.9 * dot( on.yz, way );
            vec2 e = min( vAt, 1.0 - vAt ) * size;
            diffuseColor.rgb = mix( vec3( 0.17, 0.18, 0.2 ), col, smoothstep( 0.005, 0.005 + px, min( e.x, e.y ) ) );
          } else if ( part < 1.5 ) {
            // the lamp: a glow while it waits, bright when the car is there
            float soft = smoothstep( 0.0, 0.12, vAt.x ) * smoothstep( 0.0, 0.12, 1.0 - vAt.x );
            diffuseColor.rgb = mix( vec3( 0.30, 0.22, 0.14 ), vec3( 3.0, 2.6, 2.0 ), vCar.z ) * mix( 0.55, 1.0, soft );
          } else {
            // a call button: a steel cap with its arrow cut in it, in a ring of light
            vec2 p = ( vAt - 0.5 ) * 2.0;
            float r = length( p );
            float px = fwidth( r );
            if ( r > 1.0 ) discard;
            bool down = vPart.y > 0.5;
            float lit = down ? uCall.y : uCall.x;
            float is = down ? uWays.y : uWays.x;
            vec3 cap = mix( vec3( 0.34, 0.35, 0.37 ), vec3( 0.6, 0.61, 0.63 ), 0.5 + 0.5 * p.y );
            float a = arrowAt( p * 1.9, down ? -1.0 : 1.0, 0.06 + px * 2.0 );
            cap = mix( cap, mix( vec3( 0.05, 0.06, 0.08 ), vec3( 0.55, 1.15, 2.2 ), lit ), a );
            vec3 ring = mix( vec3( 0.55, 0.5, 0.42 ) * ( 0.35 + 0.65 * is ), vec3( 0.45, 1.05, 2.3 ), lit );
            vec3 col = mix( cap, vec3( 0.03 ), smoothstep( 0.70 - px, 0.70, r ) );
            col = mix( col, ring, smoothstep( 0.76 - px, 0.76, r ) );
            diffuseColor.rgb = mix( col, vec3( 0.04 ), smoothstep( 0.95 - px, 0.95, r ) );
          }
        }`,
      );
  };
  return (mat = m);
}

/** A flat piece of the landing, facing +z, its middle at (x, y, z): which part it is, whose car, which of two. */
export function landingPart(part: 'display' | 'lamp' | 'button', car: number, second: boolean, w: number, h: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h).translate(x, y, z);
  const n = g.getAttribute('position').count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([part === 'display' ? 0 : part === 'lamp' ? 1 : 2, car, second ? 1 : 0], i * 3);
  g.setAttribute('aPart', new THREE.BufferAttribute(a, 3));
  return g;
}

/** How far up the shaft (m) a car `floors` up is, for the light that goes by behind the doors' glass. */
export const shaftAt = (floors: number): number => Math.max(-3, Math.min(3, floors)) * STOREY;
