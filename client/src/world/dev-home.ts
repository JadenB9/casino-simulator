// Dev page for an apartment on its own (home/), under the light it has in the game, with no floor to
// build and no server:
//   /casino/src/world/dev-home.html?quality=high|low&tier=1|2|3&items=sofa-velvet,bed-round
// `items`: what its owner has (shared/src/estate.ts ids; `all`, the default, is everything: each
// slot then stands its best piece); `cam=x,y,z,tx,ty,tz` places the camera, in world metres.
// `window.home` has the engine, the apartment, `set(tier, items, picks, places)`, `cam(pos, at,
// fov)` and `count()` (what a frame draws of the home alone).

import * as THREE from 'three';
import { Engine3D, type Quality } from '../render/engine3d.ts';
import { HOME_ITEMS, type HomePlace, type HomeSlot } from '../../../shared/src/estate.ts';
import { Bloom } from './bloom.ts';
import { Collider } from './collision.ts';
import { Mats, loadTextures } from './materials.ts';
import { defineCityMats } from './city/kit.ts';
import { atOnce } from '../render/slices.ts';
import { buildHome } from './home/zone.ts';

const q = new URLSearchParams(location.search);
const quality: Quality = q.get('quality') === 'low' ? 'low' : 'high';
const engine = new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, quality, { antialias: false });
const { scene, renderer, camera } = engine;
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const tex = await loadTextures(aniso, quality === 'high');
const mats = new Mats(quality, tex, aniso);
defineCityMats(mats);
mats.define1('water-pool', () => new THREE.MeshStandardMaterial({ color: '#2a8ab0', roughness: 0.1 }));
const bloom = new Bloom(engine);
bloom.setEnabled(quality === 'high');
bloom.setRoom('home');
camera.far = 700;
camera.updateProjectionMatrix();

// the light city/index.ts gives this floor, inside and out on the terrace
const high = quality === 'high';
const hemi = new THREE.HemisphereLight('#ffe8cc', '#8a6448', 1.25 * (high ? 1 : 1.3));
const sun = new THREE.DirectionalLight('#ffdcb4', 0.7 * (high ? 1 : 1.25));
scene.add(hemi, sun, sun.target);

const col = new Collider();
const zone = atOnce(buildHome(mats, col, quality));
scene.add(zone.group);

let pos = new THREE.Vector3(-133, 1.65, 74);
let at = new THREE.Vector3(-142, 1.1, 80);
const set = (tier: number, items: string[] | 'all' = 'all', picks: Partial<Record<HomeSlot, string>> = {}, places: Partial<Record<HomeSlot, HomePlace>> = {}) =>
  zone.home.set(tier, new Set(items === 'all' ? HOME_ITEMS.map((i) => i.id) : items), picks, places);
const cam = (p: number[], t: number[], fov = 55) => {
  pos = new THREE.Vector3(...p);
  at = new THREE.Vector3(...t);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  const out = zone.light(p[0]!, p[2]!) === 'outside';
  hemi.color.set(out ? '#4a5a88' : '#ffe8cc');
  hemi.groundColor.set(out ? '#2a2030' : '#8a6448');
  hemi.intensity = (out ? 1.1 : 1.25) * (high ? 1 : 1.3);
  sun.color.set(out ? '#9fb0e0' : '#ffdcb4');
  sun.intensity = (out ? 0.35 : 0.7) * (high ? 1 : 1.25);
  sun.position.copy(out ? new THREE.Vector3(0.4, 0.7, 0.5) : new THREE.Vector3(-0.3, 0.8, 0.4)).multiplyScalar(50);
  sun.target.position.set(0, 0, 0);
};
set(Number(q.get('tier') ?? 3), q.get('items')?.split(',').filter((s) => s !== 'none') ?? 'all');
const c = q.get('cam')?.split(',').map(Number);
if (c?.length === 6) cam(c.slice(0, 3), c.slice(3));
else cam(pos.toArray(), at.toArray());

let fixed: number | null = null;
const calm = q.get('calm') === '1';
engine.onFrame((dt) => {
  camera.position.copy(pos);
  camera.lookAt(at);
  zone.update(fixed ?? dt, [], calm);
  zone.shine?.(renderer);
});
await zone.ready;

/** Draw calls and triangles of the home itself in one frame from where the camera is, without the picture's own passes. */
const count = () => {
  const auto = renderer.info.autoReset;
  renderer.info.autoReset = false;
  const rt = new THREE.WebGLRenderTarget(64, 64);
  renderer.info.reset();
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const { calls, triangles } = renderer.info.render;
  rt.dispose();
  renderer.info.autoReset = auto;
  return { calls, triangles };
};
(window as unknown as { home: unknown }).home = {
  engine, scene, camera, renderer, mats, zone, col, bloom, THREE, set, cam, count,
  hold: (dt: number | null) => (fixed = dt),
};
