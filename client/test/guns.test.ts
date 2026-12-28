// The guns (client/src/world/arms/models.ts): every one builds whole on High and on Low, and says
// where its muzzle, sights and holds are as its model really has them.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GUNS } from '../../shared/src/arms.ts';
import { disposeGun, gunModel, holdOf } from '../src/world/arms/models.ts';
import { animateGun, firedGun, type GunRig } from '../src/world/arms/rig.ts';

const count = (m: THREE.Object3D) => {
  let tris = 0;
  let calls = 0;
  m.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    calls++;
    tris += mesh.geometry.getAttribute('position').count / 3;
  });
  return { tris, calls };
};

describe('the guns', () => {
  for (const g of GUNS)
    for (const light of [false, true])
      it(`${g.name}${light ? ', Low' : ''}`, () => {
        const m = gunModel(g, light);
        m.updateMatrixWorld(true);
        m.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const p = mesh.geometry.getAttribute('position');
          for (let i = 0; i < p.array.length; i++) if (!Number.isFinite(p.array[i])) throw new Error(`a corner of ${g.id} is nowhere`);
        });
        const box = new THREE.Box3().setFromObject(m);
        const u = m.userData as GunRig;
        // the muzzle is where it says, and the sights stand over it, at the top of the gun
        expect(Math.abs(box.max.z - u.length)).toBeLessThan(0.012);
        expect(u.sight).toBeGreaterThan(u.bore);
        expect(u.sight).toBeLessThan(box.max.y + 0.005);
        // a gun for two hands says where the left one goes, on the gun
        expect(u.grip2 !== null).toBe(holdOf(g.model) === 2);
        if (u.grip2) expect(box.containsPoint(new THREE.Vector3(0, u.grip2.y, u.grip2.z))).toBe(true);
        const { tris, calls } = count(m);
        expect(tris).toBeGreaterThan(300);
        expect(tris).toBeLessThan(light ? 6_500 : 13_000);
        expect(calls).toBeLessThan(13);
        disposeGun(m);
      });

  it('what moves when one is fired is back in its place after', () => {
    for (const g of GUNS) {
      const m = gunModel(g, true);
      const u = m.userData as GunRig;
      const parts = Object.values(u.parts) as THREE.Object3D[];
      animateGun(m, 0.016);
      const rest = parts.map((p) => p.position.clone());
      firedGun(m);
      let moved = 0;
      let turned = 0;
      for (let t = 0; t < 1.5; t += 0.016) {
        const r = parts.map((p) => p.rotation.z);
        animateGun(m, 0.016);
        parts.forEach((p, i) => {
          moved = Math.max(moved, p.position.distanceTo(rest[i]!));
          turned = Math.max(turned, Math.abs(p.rotation.z - r[i]!));
        });
      }
      if (parts.length) expect(moved + turned, g.id).toBeGreaterThan(0.01);
      parts.forEach((p, i) => expect(p.position.distanceTo(rest[i]!), g.id).toBeLessThan(1e-6));
    }
  });
});
