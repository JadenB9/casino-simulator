import * as THREE from 'three';

const made = new WeakMap<THREE.WebGLRenderer, THREE.PMREMGenerator>();

/**
 * The one maker of blurred reflections (the studio's, the rooms', the street's, a showroom's). Each
 * place had its own, and each of those its own three shaders, among the slowest there are to
 * compile: a tenth of a second's freeze every time one was wanted.
 */
export function prefilter(renderer: THREE.WebGLRenderer): THREE.PMREMGenerator {
  let p = made.get(renderer);
  if (!p) made.set(renderer, (p = new THREE.PMREMGenerator(renderer)));
  return p;
}
