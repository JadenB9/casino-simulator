// The boutique's mannequins: the floor's own characters dressed in the shop's pieces, posed once
// and left standing on their plinths. One in bare gloss (no special clothes) shows the jewellery
// on a black form; the others wear the clothes with their chains, grills, watches and hats, their
// faces and hands pale as a form's; one given a ride stands on it. Each is a character like any
// other (two draw calls for the figure, one or two for what it wears) with a finish over the skin
// (people/materials.ts patches): the face keeps its shape but none of its colouring. They are
// hidden with the boutique when nobody can see it.

import * as THREE from 'three';
import type { Look } from '../../../shared/src/look.ts';
import { ITEM_KINDS, type ItemKind } from '../../../shared/src/items.ts';
import { withHead, type Characters, type Person } from './characters.ts';
import type { Patch } from './people/materials.ts';
import type { FloorPlan } from './layout.ts';

/** The plinth's top (furniture.ts). */
const PLINTH = 0.12;

/** Off-white fibreglass, over whatever would be skin or hair: the clothes stay cloth. */
const FORM = 'vec3( 0.74, 0.70, 0.64 )';
const pale = (share: string): Patch => ({
  key: `form-${share}`,
  patch(s) {
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n\tfloat form = ${share};\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, ${FORM}, form );\n\tpSkin *= 1.0 - form; pHair *= 1.0 - form;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix( roughnessFactor, 0.36, form );');
  },
});
const PALE = { body: pale('pSkin'), head: pale('1.0') };

/** Black gloss all over, for the form that shows only jewellery. */
const gloss: Patch = {
  key: 'gloss',
  standard: true,
  patch(s) {
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = vec3( 0.008, 0.008, 0.0103 );\n\tpSkin = 0.0; pHair = 0.0; pTop = 0.0; pBottom = 0.0;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = 0.22;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = 0.15;');
  },
};
const GLOSS = { body: gloss, head: gloss };

/** The heads that read as a form's: no hair, or hair close enough to be moulded on. */
const HEAD = { m: 'bald', f: 'tail' } as const;

export class Mannequins {
  readonly group = new THREE.Group();
  private readonly people: { p: Person; room: string }[] = [];

  constructor(
    private readonly characters: Characters,
    plan: FloorPlan,
  ) {
    this.group.name = 'mannequins';
    for (const f of plan.furniture) {
      if (f.kind !== 'mannequin' || !f.wears) continue;
      const w = f.wears;
      const look: Look = {
        v: 1,
        body: w.body,
        outfit: withHead(w.outfit, HEAD[w.body]),
        skin: 0,
        hair: '#efe0cc',
        top: '#1c1c20',
        bottom: '#1c1c20',
        shoes: '#0c0c0e',
      };
      // whatever of each kind the layout puts on it: a ride too (the form stands on it, posed)
      const pieces = w as Partial<Record<ItemKind, string>>;
      for (const kind of ITEM_KINDS) if (pieces[kind]) look[kind] = pieces[kind];
      const p = characters.create(look, '', { blob: false, staff: true });
      p.root.position.set(f.x, PLINTH, f.z);
      p.root.rotation.y = f.yaw;
      this.group.add(p.root);
      p.setFinish(w.clothes ? PALE : GLOSS);
      this.people.push({ p, room: f.room });
    }
  }

  /** Resolves once every form is loaded and posed. */
  async load(): Promise<void> {
    await Promise.all(this.people.map(({ p }) => this.characters.load(p.currentLook).catch(() => {})));
    // settle into the idle pose (or a stance on a ride), then stand still for good
    for (const m of this.people) m.p.update(0.4);
  }

  /** After a quality change (every character is given the other model): settled into the pose again. */
  refresh(): void {
    void this.load();
  }

  /** Only in rooms that can be seen. */
  setRooms(rooms: Set<string> | null): void {
    for (const m of this.people) m.p.root.visible = !rooms || rooms.has(m.room);
  }

  dispose(): void {
    for (const m of this.people) m.p.dispose();
    this.group.removeFromParent();
  }
}
