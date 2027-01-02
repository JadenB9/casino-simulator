// What the polished things mirror (High): every room captured once from its middle, blurred for
// each step of roughness by three's prefilter, and kept side by side in one texture, a layer a
// room. The shaders (render/gi.ts, giRadiance) pick the layer of the room a surface is in and
// follow each reflection to that room's own walls, so the lobby's marble mirrors the lobby and a
// brass rail in the salon the salon, whichever room you look from, with nothing to switch as you
// walk.

import * as THREE from 'three';
import { prefilter } from '../../render/prefilter.ts';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ENV_LEVELS, ENV_SIZE, giUniforms } from '../../render/gi.ts';
import type { LightAtlas } from './atlas.ts';

const FRAGMENT = /* glsl */ `
uniform samplerCube tCube;
uniform float uLod;
uniform float uSize;
varying vec2 vUv;
void main() {
  // the inverse of giOct, its border one texel wide
  vec2 o = ( ( vUv * uSize - 1.0 ) / ( uSize - 2.0 ) ) * 2.0 - 1.0;
  // past the edge the map folds back on itself
  if ( abs( o.x ) > 1.0 ) o = vec2( sign( o.x ) * ( 2.0 - abs( o.x ) ), - o.y );
  if ( abs( o.y ) > 1.0 ) o = vec2( - o.x, sign( o.y ) * ( 2.0 - abs( o.y ) ) );
  vec3 d = vec3( o.x, 1.0 - abs( o.x ) - abs( o.y ), o.y );
  if ( d.y < 0.0 ) d.xz = ( 1.0 - abs( d.zx ) ) * vec2( d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0 );
  // the lamps themselves are small and very bright: held down so none sparkles
  gl_FragColor = vec4( min( textureLod( tCube, normalize( d ), uLod ).rgb, vec3( 24.0 ) ), 1.0 );
}`;

const VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

/** Capture every room; the texture to dispose of with the world. */
export function captureRooms(renderer: THREE.WebGLRenderer, scene: THREE.Scene, atlas: LightAtlas): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLArrayRenderTarget(ENV_SIZE * 1.5, ENV_SIZE, atlas.rooms.length, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { tCube: { value: null }, uLod: { value: 0 }, uSize: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new FullScreenQuad(mat);
  const pmrem = prefilter(renderer);
  const before = renderer.getRenderTarget();
  const auto = renderer.autoClear;
  const cam = new THREE.Vector3();
  for (const r of atlas.rooms) {
    const cube = pmrem.fromScene(scene, 0, 0.1, 60, { size: ENV_SIZE, position: cam.set(...r.eye) });
    const lods = cube.texture.mipmaps!.length - 1;
    mat.uniforms.tCube!.value = cube.texture;
    renderer.autoClear = false;
    for (let level = 0; level < ENV_LEVELS; level++) {
      const size = ENV_SIZE / 2 ** level;
      const rough = (level / (ENV_LEVELS - 1)) ** 2;
      mat.uniforms.uLod!.value = lods * rough * (2 - rough);
      mat.uniforms.uSize!.value = size;
      rt.viewport.set(level === 0 ? 0 : ENV_SIZE, level === 0 ? 0 : ENV_SIZE - 2 * size, size, size);
      renderer.setRenderTarget(rt, r.index);
      quad.render(renderer);
    }
    renderer.autoClear = auto;
    cube.dispose();
  }
  renderer.setRenderTarget(before);
  mat.dispose();
  quad.dispose();
  giUniforms.giEnv.value = rt.texture;
  giUniforms.giShine.value = 1;
  return rt;
}
