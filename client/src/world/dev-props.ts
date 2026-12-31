// Dev page for the furniture on its own (pieces.ts), in a plain room under soft daylight, with no
// floor to build:
//   /casino/src/world/dev-props.html?show=chair,plush&quality=high|low&turn=30&zoom=1
// `show`: pieces side by side (default all of them, in rows); `turn`: degrees each is turned; `cam=
// x,y,z,tx,ty,tz` places the camera; `pack=preview` reads the pack `assets-furniture.mjs --only=`
// writes, `pack=decor` the rooms' dressing alone (assets-decor.mjs). `window.props` has the engine and the pieces.

import * as THREE from 'three';
import { Engine3D, type Quality } from '../render/engine3d.ts';
import { loadPieces, pieceMaterial } from './pieces.ts';

const q = new URLSearchParams(location.search);
const quality: Quality = q.get('quality') === 'low' ? 'low' : 'high';
const engine = new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, quality);
const { scene, renderer, camera } = engine;
scene.background = new THREE.Color('#8d8b88');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
scene.add(new THREE.HemisphereLight('#ffffff', '#6a5a4c', 1.1));
const key = new THREE.DirectionalLight('#fff0dc', 2.6);
key.position.set(3, 5, 3.5);
key.castShadow = true;
key.shadow.mapSize.set(4096, 4096);
key.shadow.camera.left = key.shadow.camera.bottom = -5;
key.shadow.camera.right = key.shadow.camera.top = 5;
key.shadow.normalBias = 0.01;
key.shadow.radius = 4;
scene.add(key);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#77736e', roughness: 0.9 }));
floor.receiveShadow = true;
scene.add(floor);

/** Stand-ins for the floor's own materials (materials.ts), which need the floor's textures. */
const floorMat = (name: string): THREE.Material =>
  name === 'glass'
    ? new THREE.MeshStandardMaterial({ color: '#cfe0e4', transparent: true, opacity: 0.18, roughness: 0.05 })
    : new THREE.MeshBasicMaterial({ color: name === 'fire' ? '#ff9a3a' : name === 'case-light' ? '#fff2dc' : '#3a6a8a' });

const pack = q.get('pack');
const pieces = await loadPieces(quality, 16, pack === 'preview' ? `furniture-${quality}.preview.bin` : pack ? `${pack}-${quality}.bin` : undefined);
const show = q.get('show')?.split(',') ?? [...pieces.keys()];
const turn = (Number(q.get('turn') ?? 0) * Math.PI) / 180;
const perRow = Number(q.get('row') ?? Math.ceil(Math.sqrt(show.length * 1.8)));
let x = 0;
let z = 0;
let deep = 0;
let wide = 0;
const root = new THREE.Group();
show.forEach((name, i) => {
  const parts = pieces.get(name);
  if (!parts) return console.warn(`no piece "${name}"`);
  const g = new THREE.Group();
  for (const p of parts) {
    const mesh = new THREE.Mesh(p.geo, p.mat.startsWith('@') ? floorMat(p.mat.slice(1)) : pieceMaterial(p.mat, quality));
    mesh.applyMatrix4(p.matrix);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  g.rotation.y = turn;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  if (i % perRow === 0 && i) {
    z += deep + 0.3;
    x = deep = 0;
  }
  g.position.set(x - box.min.x, 0, z - box.min.z);
  x += box.max.x - box.min.x + 0.18;
  deep = Math.max(deep, box.max.z - box.min.z);
  wide = Math.max(wide, x);
  root.add(g);
});
root.position.set(-wide / 2 + 0.09, 0, -(z + deep) / 2);
scene.add(root);
const cam = q.get('cam')?.split(',').map(Number);
root.updateMatrixWorld(true);
const all = new THREE.Box3().setFromObject(root);
const mid = all.getCenter(new THREE.Vector3());
const r = all.getSize(new THREE.Vector3()).length() / 2 / Number(q.get('zoom') ?? 1);
engine.onFrame(() => {
  if (cam) {
    camera.position.set(cam[0]!, cam[1]!, cam[2]!);
    camera.lookAt(cam[3]!, cam[4]!, cam[5]!);
    return;
  }
  camera.position.set(mid.x + r * 0.35, mid.y + r * 0.75, mid.z + r * 2.05);
  camera.lookAt(mid.x, mid.y, mid.z);
});
const w = window as unknown as { props: unknown };
w.props = { engine, pieces, root, THREE };
