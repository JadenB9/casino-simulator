// What the cars reflect. On show (the garage, the valet's showroom): a dark room with long soft
// boxes overhead and a low band of light round the walls. A car's shape is read in its reflections,
// so they're few, bright and sharp, with black between them; an evenly lit room would lie over the
// paint like dust. Out on the street: the Strip at night, a dark sky, the lamps in rows overhead and
// the signs' colours along the horizon.

import * as THREE from 'three';
import { prefilter } from '../../render/prefilter.ts';

type Add = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: [number, number, number], turn?: [number, number, number], side?: THREE.Side) => void;

const made = new WeakMap<THREE.WebGLRenderer, Map<string, THREE.Texture>>();

/** A room built, prefiltered once per renderer, and kept: everything on show shares one, the street another. */
function env(renderer: THREE.WebGLRenderer, name: string, blur: number, build: (add: Add) => void): THREE.Texture {
  let mine = made.get(renderer);
  if (!mine) made.set(renderer, (mine = new Map()));
  const had = mine.get(name);
  if (had) return had;
  const scene = new THREE.Scene();
  const mats: THREE.Material[] = [];
  build((geo, color, at, turn = [0, 0, 0], side = THREE.FrontSide) => {
    const mat = new THREE.MeshBasicMaterial({ color, side });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...at);
    m.rotation.set(...turn);
    mats.push(mat);
    scene.add(m);
  });
  const pmrem = prefilter(renderer);
  const tex = pmrem.fromScene(scene, blur).texture;
  scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  for (const m of mats) m.dispose();
  mine.set(name, tex);
  return tex;
}

const light = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

export function showroomEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  return env(renderer, 'showroom', 0.012, (add) => {
    add(new THREE.BoxGeometry(30, 12, 30), '#08090b', [0, 5, 0], [0, 0, 0], THREE.BackSide);
    // the soft boxes
    for (const x of [-6, 0, 6]) add(new THREE.PlaneGeometry(1.5, 17), light(9, 8.9, 8.6), [x, 10.8, 0], [Math.PI / 2, 0, 0]);
    // the walls' band, cool, and a taller panel at either end for the nose and the tail to catch
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      add(new THREE.PlaneGeometry(30, 0.5), light(1.5, 1.65, 1.9), [Math.sin(a) * -14.9, 5.6, Math.cos(a) * -14.9], [0, a, 0]);
    }
    for (const f of [1, -1]) add(new THREE.PlaneGeometry(5, 2.6), light(2.4, 2.4, 2.4), [f * 7, 4.2, f * 14.7], [0, f > 0 ? Math.PI : 0, 0]);
    add(new THREE.PlaneGeometry(30, 30), '#17181b', [0, 0, 0], [-Math.PI / 2, 0, 0]);
  });
}

export function streetEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  return env(renderer, 'street', 0.008, (add) => {
    add(new THREE.SphereGeometry(60, 24, 12), light(0.012, 0.018, 0.04), [0, 0, 0], [0, 0, 0], THREE.BackSide);
    // the haze of the city low in the sky
    add(new THREE.CylinderGeometry(58, 58, 16, 24, 1, true), light(0.09, 0.075, 0.11), [0, 8, 0], [0, 0, 0], THREE.BackSide);
    add(new THREE.CylinderGeometry(57, 57, 6, 24, 1, true), light(0.2, 0.16, 0.17), [0, 3, 0], [0, 0, 0], THREE.BackSide);
    // the road
    add(new THREE.CircleGeometry(60, 24), light(0.03, 0.03, 0.034), [0, -0.4, 0], [-Math.PI / 2, 0, 0]);
    // street lamps, two rows running off both ways
    for (const x of [-8, 8]) for (let k = -3; k <= 3; k++) add(new THREE.SphereGeometry(0.55, 10, 8), light(24, 18.5, 12), [x, 8, k * 13 + (x > 0 ? 6 : 0)]);
    // lit fronts and signs down both sides, slim ones: a flat window mirroring a big one would be
    // all that colour
    const signs = [light(2.2, 1.5, 0.8), light(3.2, 0.35, 1.2), light(0.3, 1.1, 3.4), light(2, 1.7, 1.2), light(1.7, 0.4, 3), light(0.4, 2.6, 2.2)];
    for (const side of [1, -1])
      for (let k = 0; k < 6; k++) {
        const c = signs[(k + (side > 0 ? 0 : 3)) % signs.length]!;
        add(new THREE.PlaneGeometry(k % 2 ? 1.1 : 9, k % 2 ? 5 : 1.1), c, [side * 34, k % 2 ? 8 : 3.4, (k - 2.5) * 15], [0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0]);
      }
  });
}
