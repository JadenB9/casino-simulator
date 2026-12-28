import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// The dice's tumble (table/dice.ts): it comes to rest flat, on the cloth, without going through it,
// and whichever side ends up, the face the server rolled is the one dealt there.

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { tumble, upAxis, dealFaces } = await import('../src/table/dice.ts');

const HALF = 0.0095;
const NORMAL_OF: Record<number, THREE.Vector3> = {
  3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0), 1: new THREE.Vector3(0, 1, 0),
  6: new THREE.Vector3(0, -1, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1),
};

describe('a thrown die', () => {
  const throws = Array.from({ length: 24 }, (_, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.7, i * 1.3, i * 2.1));
    return tumble(0.6 + (i % 6) * 0.35, 0.04 + (i % 4) * 0.03, new THREE.Vector3(6, 4, -40 - i * 5), q);
  });

  it('comes to rest flat on the cloth in a couple of seconds', () => {
    for (const t of throws) {
      const last = t.steps - 1;
      const q = new THREE.Quaternion().fromArray(t.turn, last * 4);
      // any side: one of the six must point straight up
      const up = Math.max(...Object.values(NORMAL_OF).map((v) => v.clone().applyQuaternion(q).y));
      expect(up).toBeGreaterThan(0.9999);
      expect(t.at[last * 3 + 1]).toBeCloseTo(HALF, 5);
      expect(t.steps * (5 / 600)).toBeLessThan(2.3);
      // it was already lying nearly flat when it was called still: nothing snaps
      const before = new THREE.Quaternion().fromArray(t.turn, (last - 1) * 4);
      expect(before.angleTo(q)).toBeLessThan(0.12);
    }
  });

  it('travels forward and never sinks into the cloth', () => {
    for (const t of throws) {
      expect(t.at[(t.steps - 1) * 3]).toBeGreaterThan(0.02);
      for (let i = 0; i < t.steps; i++) expect(t.at[i * 3 + 1]).toBeGreaterThan(HALF * 0.9);
    }
  });

  it('shows the face the server rolled, whichever side it lands on', () => {
    for (const t of throws) {
      const end = new THREE.Quaternion().fromArray(t.turn, (t.steps - 1) * 4);
      for (let face = 1; face <= 6; face++) {
        const q = end.clone().multiply(dealFaces(face, upAxis(end)));
        expect(NORMAL_OF[face]!.clone().applyQuaternion(q).y).toBeGreaterThan(0.9999);
      }
    }
  });
});
