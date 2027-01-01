import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { letGo } from '../src/world/city/letgo.ts';

const mesh = (g: THREE.BufferGeometry, map: THREE.Texture) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map }));
const heard = (x: THREE.BufferGeometry | THREE.Texture) => {
  let n = 0;
  (x as THREE.Texture).addEventListener('dispose', () => n++);
  return () => n;
};

describe('a floor you have left, on a phone', () => {
  it('gives back its own things once, and keeps what is still in use', () => {
    const scene = new THREE.Scene();
    const [left, now, before] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    const [own, shared, old] = [new THREE.BufferGeometry(), new THREE.BufferGeometry(), new THREE.BufferGeometry()];
    const [ownMap, sharedMap, oldMap] = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture()];
    const mirror = new THREE.WebGLRenderTarget(4, 4).texture;
    left.add(mesh(own, ownMap), mesh(own, ownMap), mesh(shared, sharedMap), mesh(old, oldMap), mesh(own, mirror));
    now.add(mesh(shared, sharedMap));
    before.add(mesh(old, oldMap));
    scene.add(left, now, before);
    const n = [own, shared, old, ownMap, sharedMap, oldMap, mirror].map(heard);
    expect(letGo(left, scene, new Set([before]))).toEqual({ geometries: 2, pictures: 2 });
    expect(n.map((f) => f())).toEqual([1, 0, 1, 1, 0, 1, 0]);
  });
});
