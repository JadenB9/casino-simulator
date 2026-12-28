// Works out the city's light map (render/city-light.ts) from everything that gives light on a zone:
// street and lot lamps, the canopies' downlights, shop windows, neon. Every half metre of ground
// holds how much light reaches it, what colour, and where from, summed over the lamps near it. A
// roofed place (a store, the jail) is a region of its own: only lamps in the same region light it.
//
// It also keeps the list of what shines, and each frame hands the nearest few to the damp ground's
// reflections, each fading out before another takes its place.

import * as THREE from 'three';
import { cityUniforms } from '../../../render/city-light.ts';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  color: THREE.ColorRepresentation;
  /** Its strength: the light it gives a metre off. */
  k: number;
  /** How far it reaches (m). */
  reach: number;
  /** The roofed place it is in, if any. */
  in?: string;
  /** How bright its reflection in the wet is, times its strength (0: none, a downlight under a roof). */
  shine?: number;
}

export interface Region {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** An even light over the whole of it, from this high up. */
  even?: { color: THREE.ColorRepresentation; k: number; y: number };
}

interface Shine {
  p: THREE.Vector3;
  color: THREE.Color;
  k: number;
}

export class LampLight {
  private readonly lamps: Lamp[] = [];
  private readonly shining: Shine[] = [];
  private texture: THREE.DataTexture | null = null;
  private readonly near: { s: Shine; d: number }[] = [];

  constructor(
    private readonly site: { x0: number; x1: number; z0: number; z1: number },
    private readonly regions: Region[],
    /** Metres a texel. */
    private readonly step: number,
  ) {}

  add(l: Lamp): void {
    this.lamps.push(l);
    if (l.shine !== 0 && !l.in) this.shining.push({ p: new THREE.Vector3(l.x, l.y, l.z), color: new THREE.Color(l.color), k: l.k * (l.shine ?? 1) });
  }

  build(): void {
    const S = this.site;
    const W = Math.round((S.x1 - S.x0) / this.step);
    const D = Math.round((S.z1 - S.z0) / this.step);
    const n = W * D;
    const sum = new Float32Array(n * 3);
    // the source's offset, height and direction, each weighed by how much light it gives
    const from = new Float32Array(n * 7);
    const region = new Uint8Array(n);
    const ids = new Map<string | undefined, number>([[undefined, 0]]);
    this.regions.forEach((r, i) => {
      ids.set(r.id, i + 1);
      for (let j = Math.max(0, Math.ceil((r.z0 - S.z0) / this.step - 0.5)); j < Math.min(D, (r.z1 - S.z0) / this.step - 0.5); j++) {
        for (let k = Math.max(0, Math.ceil((r.x0 - S.x0) / this.step - 0.5)); k < Math.min(W, (r.x1 - S.x0) / this.step - 0.5); k++) region[j * W + k] = i + 1;
      }
    });
    const c = new THREE.Color();
    for (const l of this.lamps) {
      const mine = ids.get(l.in) ?? 0;
      c.set(l.color);
      const j0 = Math.max(0, Math.floor((l.z - l.reach - S.z0) / this.step));
      const j1 = Math.min(D - 1, Math.ceil((l.z + l.reach - S.z0) / this.step));
      const i0 = Math.max(0, Math.floor((l.x - l.reach - S.x0) / this.step));
      const i1 = Math.min(W - 1, Math.ceil((l.x + l.reach - S.x0) / this.step));
      for (let j = j0; j <= j1; j++) {
        const dz = l.z - (S.z0 + (j + 0.5) * this.step);
        for (let i = i0; i <= i1; i++) {
          const o = j * W + i;
          if (region[o] !== mine) continue;
          const dx = l.x - (S.x0 + (i + 0.5) * this.step);
          const d2 = dx * dx + dz * dz;
          const edge = 1 - d2 / (l.reach * l.reach);
          if (edge <= 0) continue;
          const r2 = d2 + l.y * l.y;
          const e = (l.k / Math.max(r2, 0.6)) * edge * edge;
          sum[o * 3]! += c.r * e;
          sum[o * 3 + 1]! += c.g * e;
          sum[o * 3 + 2]! += c.b * e;
          const r = Math.sqrt(r2);
          const f = o * 7;
          from[f]! += dx * e;
          from[f + 1]! += dz * e;
          from[f + 2]! += l.y * e;
          from[f + 3]! += (dx / r) * e;
          from[f + 4]! += (dz / r) * e;
          from[f + 5]! += (l.y / r) * e;
          from[f + 6]! += e;
        }
      }
    }
    // a roofed place's own even light: from overhead, no one side
    for (const [i, r] of this.regions.entries()) {
      if (!r.even) continue;
      c.set(r.even.color);
      for (let o = 0; o < n; o++) {
        if (region[o] !== i + 1) continue;
        const e = r.even.k;
        sum[o * 3]! += c.r * e;
        sum[o * 3 + 1]! += c.g * e;
        sum[o * 3 + 2]! += c.b * e;
        const f = o * 7;
        from[f + 2]! += r.even.y * e;
        // (from no one side: only a little more from over your head)
        from[f + 5]! += e * 0.4;
        from[f + 6]! += e;
      }
    }
    const half = THREE.DataUtils.toHalfFloat;
    const out = new Uint16Array(n * 8);
    for (let j = 0; j < D; j++) {
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        const a = (j * W * 2 + i) * 4;
        const b = a + W * 4;
        const f = o * 7;
        const w = from[f + 6]!;
        out[a] = half(sum[o * 3]!);
        out[a + 1] = half(sum[o * 3 + 1]!);
        out[a + 2] = half(sum[o * 3 + 2]!);
        const k = w > 0 ? 1 / w : 0;
        out[b] = half(from[f]! * k);
        out[b + 1] = half(from[f + 1]! * k);
        out[b + 2] = half(w > 0 ? from[f + 2]! * k : 5);
        // how much of it comes from one side: 1 a single lamp, less where several cross
        out[b + 3] = half(Math.min(1, Math.hypot(from[f + 3]!, from[f + 4]!, from[f + 5]!) * k));
      }
    }
    const t = new THREE.DataTexture(out, W * 2, D, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.texture = t;
  }

  /** This zone's lamps are the ones that light now. */
  use(): void {
    if (!this.texture) return;
    const S = this.site;
    cityUniforms.cityLamps.value = this.texture;
    cityUniforms.citySite.value.set(S.x0, S.z0, S.x1 - S.x0, S.z1 - S.z0);
    cityUniforms.cityOn.value = 1;
  }

  /** Every frame: the lamps nearest the eye are the ones the wet mirrors. */
  update(eye: { x: number; z: number }): void {
    const at = cityUniforms.cityLampAt.value;
    const near = this.near;
    near.length = 0;
    for (const s of this.shining) {
      const d = Math.hypot(s.p.x - eye.x, s.p.z - eye.z);
      if (near.length <= at.length || d < near[near.length - 1]!.d) {
        let i = near.length;
        while (i > 0 && near[i - 1]!.d > d) i--;
        near.splice(i, 0, { s, d });
        if (near.length > at.length + 1) near.pop();
      }
    }
    // the first one left out sets where the last of these has faded to nothing
    const edge = near[at.length]?.d ?? 1e3;
    for (let i = 0; i < at.length; i++) {
      const v = near[i];
      if (!v) {
        at[i]!.w = 0;
        continue;
      }
      const f = Math.min(1, Math.max(0, (edge - v.d) / (edge * 0.3)));
      at[i]!.set(v.s.p.x, v.s.p.y, v.s.p.z, v.s.k * f * f * (3 - 2 * f));
      cityUniforms.cityLampColor.value[i]!.copy(v.s.color);
    }
  }

  dispose(): void {
    if (cityUniforms.cityLamps.value === this.texture) cityUniforms.cityOn.value = 0;
    this.texture?.dispose();
    this.texture = null;
  }
}

/** Off again: the zone you're in has no lamps of the city's (the casino, the apartments). */
export function lampsOff(): void {
  cityUniforms.cityOn.value = 0;
}
