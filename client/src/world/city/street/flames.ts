// Gas flames for the roof's fire tables: a row of soft tongues that turn to face you, each a noise
// climbing through a flame's outline. One small mesh for all of them. In calm mode they stand still.

import * as THREE from 'three';
import { calmUniform } from '../../../app/comfort.ts';
import { NOISE } from './surfaces.ts';

const VERTEX = /* glsl */ `
attribute vec4 aAt; // where a tongue stands (its foot), and its own beat
attribute vec2 aSize;
varying vec2 vP;
varying float vBeat;
void main() {
  vP = uv;
  vBeat = aAt.w;
  vec3 at = ( modelMatrix * vec4( aAt.xyz, 1.0 ) ).xyz;
  vec3 to = cameraPosition - at;
  vec3 side = normalize( vec3( to.z, 0.0, - to.x ) + vec3( 1e-4, 0.0, 0.0 ) );
  at += side * ( uv.x - 0.5 ) * aSize.x + vec3( 0.0, uv.y * aSize.y, 0.0 );
  gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
}`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCalm;
varying vec2 vP;
varying float vBeat;
${NOISE}
void main() {
  float t = uTime * ( 1.0 - uCalm ) + vBeat * 40.0;
  float y = vP.y;
  float sway = ( cNoise( vec2( y * 2.4 - t * 2.2, vBeat * 91.0 ) ) - 0.5 ) * 0.75 * y;
  float x = ( vP.x - 0.5 ) * 2.0 + sway;
  float tall = 0.62 + 0.36 * cNoise( vec2( t * 1.3, vBeat * 57.0 ) );
  float wide = 0.5 * sqrt( max( 0.0, 1.0 - y / tall ) ) * smoothstep( -0.15, 0.22, y );
  float lick = cNoise( vec2( vP.x * 5.0 + vBeat * 13.0, y * 4.0 - t * 3.4 ) );
  float body = smoothstep( wide, wide * 0.25, abs( x ) + ( lick - 0.5 ) * 0.28 * y );
  if ( wide <= 0.0 ) body = 0.0;
  // blue at the burner, gold in the heart, orange where it thins
  vec3 c = mix( vec3( 1.0, 0.22, 0.03 ), vec3( 1.0, 0.55, 0.16 ), body * body ) * 1.15;
  c = mix( vec3( 0.12, 0.25, 0.9 ) * 0.7, c, smoothstep( 0.0, 0.2, y ) );
  gl_FragColor = vec4( c * body * ( 1.0 - 0.45 * y ) * 0.5, 1.0 );
  #include <colorspace_fragment>
}`;

/** Flames standing along lines: from (x0, z) to (x1, z) at height y. */
export function flames(lines: readonly { x0: number; x1: number; y: number; z: number }[], time: { value: number }): THREE.Mesh {
  const at: number[] = [];
  const size: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let n = 0;
  for (const l of lines) {
    const count = Math.round((l.x1 - l.x0) / 0.085);
    for (let i = 0; i <= count; i++) {
      const k = Math.abs(Math.sin(n * 12.9898 + l.z) * 43758.5453) % 1;
      const o = at.length / 4;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        at.push(l.x0 + ((l.x1 - l.x0) * i) / count, l.y, l.z + (k - 0.5) * 0.05, k);
        size.push(0.21 + 0.09 * k, 0.2 + 0.16 * ((k * 7.3) % 1));
        uv.push(u, v);
      }
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
      n++;
    }
  }
  const g = new THREE.BufferGeometry();
  // (the shader places them; three wants a position to count by)
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 2));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new THREE.ShaderMaterial({ uniforms: { uTime: time, uCalm: calmUniform }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.name = 'sky-flames';
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'flames';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
