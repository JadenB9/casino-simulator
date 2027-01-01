// 2.2: on the Low tier (phones) a floor you've left gives back what it holds on the graphics card.
// Nothing of it is lost: three.js sends a geometry or a picture up again the next time it's drawn,
// and that's behind the elevator's doors, as on the first visit. What the casino, the people or the
// floor you're on now still use stays where it is.

import type * as THREE from 'three';

const pictures = (o: THREE.Object3D, out: (t: THREE.Texture) => void): void => {
  for (const mat of [(o as THREE.Mesh).material].flat()) {
    if (!mat) continue;
    for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) out(v as THREE.Texture);
    for (const u of Object.values((mat as THREE.ShaderMaterial).uniforms ?? {})) if ((u.value as THREE.Texture | null)?.isTexture) out(u.value as THREE.Texture);
  }
};

/** Give back what only `group` uses; `elsewhere` are the other floors' groups you aren't on (theirs is given back already). */
export function letGo(group: THREE.Object3D, scene: THREE.Object3D, elsewhere: ReadonlySet<THREE.Object3D>): { geometries: number; pictures: number } {
  const used = new Set<unknown>();
  const walk = (o: THREE.Object3D): void => {
    if (o === group || elsewhere.has(o)) return;
    const g = (o as THREE.Mesh).geometry;
    if (g) used.add(g);
    pictures(o, (t) => used.add(t));
    for (const c of o.children) walk(c);
  };
  walk(scene);
  const done = { geometries: 0, pictures: 0 };
  group.traverse((o) => {
    const g = (o as THREE.Mesh).geometry;
    if (g && !used.has(g)) {
      used.add(g);
      g.dispose();
      done.geometries++;
    }
    pictures(o, (t) => {
      // (what was drawn into can't be sent up again)
      if (used.has(t) || t.isRenderTargetTexture) return;
      used.add(t);
      t.dispose();
      done.pictures++;
    });
  });
  return done;
}
