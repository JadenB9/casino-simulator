// Dev page for the cars, served by Vite in development only:
//   /casino/src/world/cars/dev.html?view=lineup            every car in a row
//   /casino/src/world/cars/dev.html?car=<id>&yaw=<rad>     one car close up (&paint=%23hex)
//   /casino/src/world/cars/dev.html?view=ground&at=stand|lot|garage|street&owned=a,b,c
//                                                          the whole floor, walked on the ground
//                                                          floor (no server): window.dev.call(id)
//                                                          brings a car round, dev.back() sends it
//   /casino/src/world/cars/dev.html?view=picture&car=<id>&bg=%23000000   its picture for the valet's card
// &quality=low|high, &lite (the light models), &on (lamps lit). A plain evening light, so the cars can be judged on their own.

import * as THREE from 'three';
import { Engine3D, type Quality } from '../../render/engine3d.ts';
import { CARS } from '../../../../shared/src/items.ts';
import { CarMaterials, loadCarSheet } from './materials.ts';
import { MatBatch, carKit, loadCar, loadLiteCars, type mergeCars } from './models.ts';
import { shadowMesh } from './lot.ts';
import { showroomEnv } from './env.ts';

const q = new URLSearchParams(location.search);
if (q.get('view') === 'ground') void import('./dev-ground.ts').then((m) => m.runGround(q));
else if (q.get('view') === 'picture') void picture(q.get('car')!, q.get('bg') ?? '#000000');
else void lineup();

async function lineup(): Promise<void> {
const quality: Quality = q.get('quality') === 'low' ? 'low' : 'high';
const engine = new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, quality);
const scene = engine.scene;
scene.background = new THREE.Color('#1c2230');
scene.add(new THREE.HemisphereLight('#c9d6ea', '#3a3128', 0.5));
const sun = new THREE.DirectionalLight('#ffe2c0', 1.4);
sun.position.set(-6, 9, 7);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3b3d41', roughness: 0.9 }));
scene.add(ground);

const light = q.has('lite');
await Promise.all([loadLiteCars(q.get('lite') === 'mini' ? 'mini' : 'lite'), loadCarSheet(quality, 8), ...(light ? [] : (q.get('car') ? [q.get('car')!] : CARS.map((c) => c.id)).map(loadCar))]);
const mats = new CarMaterials(quality, scene.environment);
const show = (placed: Parameters<typeof mergeCars>[0]) => {
  const b = new MatBatch();
  for (const c of placed) b.car({ ...c, lite: light, on: q.has('on') });
  for (const [m, g] of b.build()) scene.add(new THREE.Mesh(g, mats.get(m)));
  // v8: their shadows on the ground, as the game draws them
  const shadow = b.shadows();
  if (shadow) scene.add(shadowMesh(shadow, mats.shadow, 'dev-shadows'));
};

const cam = engine.camera;
const one = q.get('car');
if (one) {
  const yaw = Number(q.get('yaw') ?? 0.7);
  show([{ id: one, paint: q.get('paint') ?? undefined, matrix: new THREE.Matrix4().makeRotationY(yaw) }]);
  const k = carKit(one);
  const d = k.length * Number(q.get('d') ?? 1.15);
  cam.position.set(0, Number(q.get('h') ?? 1.5), d);
  cam.lookAt(Number(q.get('lx') ?? 0), Number(q.get('ly') ?? k.height * 0.45), Number(q.get('lz') ?? 0));
} else {
  const gap = 2.6;
  show(CARS.map((c, i) => ({ id: c.id, matrix: new THREE.Matrix4().makeRotationY(-Math.PI / 2 + 0.5).setPosition(((i % 6) - 2.5) * gap, 0, Math.floor(i / 6) * 6.5 - 3) })));
  cam.position.set(0, 6.5, 13);
  cam.lookAt(0, 0.5, 0);
}
(window as unknown as { dev: unknown }).dev = { engine, carKit, ready: true };
}

/**
 * A car's picture for the valet's cards (scripts/car-pictures.mjs photographs it twice, on black and
 * on white, and what differs is the background): three-quarters on, facing right, from far off with
 * a long lens, under a studio's soft light.
 */
async function picture(id: string, bg: string): Promise<void> {
  const engine = new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, 'high');
  const scene = engine.scene;
  scene.background = new THREE.Color(bg);
  const key = new THREE.DirectionalLight('#fff6ea', 1.3);
  key.position.set(3, 7, 9);
  const rim = new THREE.DirectionalLight('#dfe8ff', 1.2);
  rim.position.set(-7, 5, -5);
  scene.add(key, rim);
  await Promise.all([loadCarSheet('high', 8), loadCar(id)]);
  const mats = new CarMaterials('high', showroomEnv(engine.renderer));
  const b = new MatBatch().car({ id, matrix: new THREE.Matrix4().makeRotationY(Math.PI / 2 - 0.62), on: false });
  const car = new THREE.Group();
  for (const [m, g] of b.build()) car.add(new THREE.Mesh(g, mats.get(m)));
  const shadow = b.shadows();
  if (shadow) scene.add(shadowMesh(shadow, mats.shadow, 'picture-shadow'));
  scene.add(car);
  // the camera backed off until the whole car, wherever its corners fall, fills the frame
  const cam = engine.camera;
  cam.fov = 14;
  cam.updateProjectionMatrix();
  const box = new THREE.Box3().setFromObject(car, true);
  const at = box.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(0, 0.2, 1).normalize();
  const fit = Math.max(box.max.x - box.min.x + 0.5, (box.max.y - box.min.y + 0.75) * cam.aspect) / 2;
  cam.position.copy(at).addScaledVector(dir, fit / (Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect) + (box.max.z - box.min.z) / 2);
  cam.lookAt(at);
  (window as unknown as { dev: unknown }).dev = { engine, ready: true };
}
