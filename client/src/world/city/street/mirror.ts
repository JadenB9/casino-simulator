// What the street's glass, wet asphalt and paintwork mirror: the street itself, captured once from
// the middle of it when it is first built and blurred for each roughness (three's prefilter), in
// place of the studio light the casino's things reflect.

import * as THREE from 'three';
import { prefilter } from '../../../render/prefilter.ts';

export function captureStreet(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, far = 600): THREE.WebGLRenderTarget {
  const pmrem = prefilter(renderer);
  const before = renderer.getRenderTarget();
  const rt = pmrem.fromScene(scene, 0, 0.3, far, { size: 256, position: at });
  renderer.setRenderTarget(before);
  return rt;
}
