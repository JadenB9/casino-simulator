// The staff seen from across the floor: still copies, one instanced mesh per body and one per
// head, whoever wears them. Each copy has its wearer's own colours (an instance attribute each,
// people/materials.ts), so a dozen dealers with a dozen faces cost a handful of draw calls and
// nobody changes when they turn from a copy into themselves on the way over.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { Characters, Person } from '../characters.ts';
import { castOf } from './cast.ts';
import { TINTS, makeTints, personMaterial, setTints } from './materials.ts';

/** Everyone who wears one piece. */
interface Copies {
  mesh: THREE.InstancedMesh;
  people: Person[];
  dirty: boolean;
}

export class StandIns {
  private copies: Copies[] = [];
  private readonly out = new Map<Person, { on: boolean; copies: Copies[] }>();
  private built: Quality | null = null;

  constructor(
    private readonly characters: Characters,
    private readonly group: THREE.Group,
    /** The meshes' name (`<name>`, and `<name>-head`). */
    private readonly name: string,
  ) {}

  /** Copies of these people, in the pose they stand in now. Anyone whose model hasn't come has none. */
  build(people: Person[]): void {
    this.clear();
    this.built = this.characters.level;
    for (const p of people) this.out.set(p, { on: this.out.get(p)?.on ?? false, copies: [] });
    const wearers = new Map<string, Person[]>();
    for (const p of people) {
      if (!p.model3d) continue;
      const { body, head } = castOf(p.currentLook.body, p.currentLook.outfit);
      for (const key of [`body/${body}`, `head/${head}`]) wearers.set(key, [...(wearers.get(key) ?? []), p]);
    }
    for (const [key, ps] of wearers) {
      const first = ps[0]!;
      const baked = first.bake();
      const tpl = first.model3d;
      if (!baked || !tpl) continue;
      const part = key.startsWith('body') ? 'body' : 'head';
      const range = baked.groups[part === 'body' ? 0 : 1]!;
      // (the group alone, over the copy's own attributes)
      baked.clearGroups();
      baked.setDrawRange(range.start, range.count);
      const tints = TINTS.map(([, , attribute]) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(ps.length * 3), 3);
        baked.setAttribute(attribute, a);
        return a;
      });
      const mesh = new THREE.InstancedMesh(baked, personMaterial(part, tpl[part], this.built, null), ps.length);
      mesh.name = part === 'body' ? this.name : `${this.name}-head`;
      mesh.count = 0;
      mesh.visible = false;
      mesh.userData.tints = tints;
      this.group.add(mesh);
      const c: Copies = { mesh, people: ps, dirty: true };
      for (const p of ps) this.out.get(p)!.copies.push(c);
      this.copies.push(c);
    }
  }

  /** Whether a copy of this person can stand in for them. */
  has(p: Person): boolean {
    return (this.out.get(p)?.copies.length ?? 0) > 0;
  }

  /** Put this person's copy out where they are, or take it away; `moved` places it again. */
  show(p: Person, on: boolean, moved = false): void {
    const o = this.out.get(p);
    if (!o || (o.on === on && !(on && moved))) return;
    o.on = on;
    for (const c of o.copies) c.dirty = true;
  }

  /** Once a frame: places what changed; after a quality change, copies of the new models once everyone has theirs. */
  update(): void {
    if (this.built && this.built !== this.characters.level && [...this.out.keys()].every((p) => p.model3d?.quality === this.characters.level)) this.build([...this.out.keys()]);
    for (const c of this.copies) if (c.dirty) this.place(c);
  }

  dispose(): void {
    this.clear();
    this.out.clear();
  }

  private clear(): void {
    for (const { mesh } of this.copies) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.copies = [];
  }

  private place(c: Copies): void {
    c.dirty = false;
    let n = 0;
    const colours = makeTints();
    const tints = c.mesh.userData.tints as THREE.InstancedBufferAttribute[];
    for (const p of c.people) {
      if (!this.out.get(p)?.on) continue;
      p.root.updateMatrix();
      c.mesh.setMatrixAt(n, p.root.matrix);
      setTints(colours, p.currentLook);
      TINTS.forEach(([k], t) => colours[k].toArray(tints[t]!.array, n * 3));
      n++;
    }
    c.mesh.count = n;
    c.mesh.visible = n > 0;
    c.mesh.instanceMatrix.needsUpdate = true;
    for (const t of tints) t.needsUpdate = true;
    if (n > 0) c.mesh.computeBoundingSphere();
  }
}
