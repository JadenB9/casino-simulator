// The apartments' furniture pack against the code that stands it: every piece of HOME_ITEMS is in
// both qualities' files (nothing falls back to an empty slot), in materials the game knows, on its
// own plan, and with no two of its surfaces in one plane.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { HOME_ITEMS } from '../../shared/src/estate.ts';
import { Collider } from '../src/world/collision.ts';
import * as plan from '../src/world/home/plan.ts';
import { readHome, type HomePack } from '../src/world/home/pack.ts';
import { DOWNLIGHTS, FINISHES } from '../src/world/home/look.ts';
import { describeFight, findFights, type Surface } from '../src/world/zfight.ts';
import { Flat, isPokerTable } from '../src/world/home/furnish.ts';
// @ts-expect-error (a build script's own module, no types)
import * as drawn from '../../scripts/furniture/home/plan.mjs';

// (what the build puts in for the site's address: some modules read it as they load)
vi.hoisted(() => Object.assign(globalThis, { __API_ORIGIN__: '' }));

const TIERS = [1, 2, 3];
const QUALITIES = ['high', 'low'] as const;
/** What's laid over the rest, or seen through: it can't fight with what's behind it. */
const OVER = /^(shadow|glass|crystal|smoke|water|flame|label)/;

const packs = {} as Record<(typeof QUALITIES)[number], HomePack>;

beforeAll(() => {
  // (the television paints its picture on a canvas: here every stroke does nothing)
  const pen: unknown = new Proxy(() => {}, { get: (_t, k) => (k === 'width' ? 1 : pen), apply: () => pen, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) });
  for (const q of QUALITIES) {
    const file = readFileSync(new URL(`../public/assets/models/home-${q}.bin`, import.meta.url));
    packs[q] = readHome(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, q);
  }
});

/** The names of the pieces standing in a flat of step `tier` with `owned` in it, slot by slot. */
function standing(tier: number, owned: string[]): Map<string, string[]> {
  const flat = new Flat({ quality: 'high' } as never, new Collider());
  flat.set(tier, new Set(owned), {});
  const parts = (flat as unknown as { parts: Map<string, { at: { puts: { name: string }[] } }> }).parts;
  const out = new Map([...parts].map(([slot, p]) => [slot, p.at.puts.map((x) => x.name)]));
  flat.dispose();
  return out;
}

/** How many things drawn by code a piece has (wear.ts). */
function worn(tier: number, item: { id: string; slot?: string }): number {
  const flat = new Flat({ quality: 'high' } as never, new Collider());
  flat.set(tier, new Set([item.id]), { [item.slot!]: item.id });
  const n = (flat as unknown as { parts: Map<string, { at: { worn: unknown[] } }> }).parts.get(item.slot!)!.at.worn.length;
  flat.dispose();
  return n;
}

const triangles = (pack: HomePack, name: string) => (pack.pieces.get(name) ?? []).reduce((n, p) => n + pack.meshes[p.mesh]!.reduce((m, part) => m + part.idx.length / 3, 0), 0);

function surfaces(pack: HomePack, name: string): Surface[] {
  const by = new Map<string, number[]>();
  const v = new THREE.Vector3();
  for (const p of pack.pieces.get(name)!) {
    for (const part of pack.meshes[p.mesh]!) {
      if (OVER.test(part.mat)) continue;
      const pos = by.get(part.mat) ?? [];
      by.set(part.mat, pos);
      for (const i of part.idx) pos.push(...v.fromArray(part.pos, i * 3).applyMatrix4(p.m).toArray());
    }
  }
  return [...by].map(([mat, pos]) => ({ name: mat, mat, pos }));
}

describe("the apartments' pack", () => {
  it('has something to draw for every piece, in both qualities', () => {
    for (const item of HOME_ITEMS) {
      if (isPokerTable(item)) continue; // (home/poker.ts draws that one)
      // (2.2: the floors' own machines, drawn by code: play/arcade/)
      if (['arcade', 'pinball', 'hoops', 'air'].includes(item.slot!)) {
        expect(worn(3, item), item.id).toBeGreaterThan(0);
        continue;
      }
      const flat = standing(3, [item.id]);
      // (a kitchen's units come with the rooms)
      const names = [...(flat.get(item.slot!) ?? []), ...flat.get('rooms')!.filter((n) => n.startsWith(`${item.slot}-`) && n !== 'kitchen-old')];
      expect(names.length, item.id).toBeGreaterThan(0);
      for (const q of QUALITIES) for (const n of names) expect(triangles(packs[q], n), `${item.id}: ${n} (${q})`).toBeGreaterThan(20);
    }
  });

  it('has the rooms, kitchens and bathrooms of every step', () => {
    const all = HOME_ITEMS.map((i) => i.id);
    for (const tier of TIERS) {
      for (const owned of [[], ['kitchen-modern', 'bath-marble'], all]) {
        for (const names of standing(tier, owned).values()) {
          for (const n of names) for (const q of QUALITIES) expect(triangles(packs[q], n), `${n} (${q})`).toBeGreaterThan(20);
        }
      }
    }
  });

  it('is in materials the game knows', () => {
    for (const q of QUALITIES) for (const m of new Set(packs[q].meshes.flat().map((p) => p.mat))) expect(Object.keys(FINISHES)).toContain(m.replace(/^@/, ''));
  });

  it("is modelled on the flat's own plan", () => {
    const { APT, BEDROOM, BATH, TERRACE, SOUTH_SOLID_TO, LIFT_OPENING, SLOTS } = plan;
    expect(APT).toMatchObject(drawn.APT);
    expect(LIFT_OPENING.z0).toBeCloseTo(drawn.LIFT.z0, 2);
    expect(LIFT_OPENING.z1).toBeCloseTo(drawn.LIFT.z1, 2);
    expect(BEDROOM).toMatchObject(drawn.BEDROOM);
    expect(BATH).toMatchObject(drawn.BATH);
    expect(TERRACE).toMatchObject(drawn.TERRACE);
    expect(SOUTH_SOLID_TO).toBe(drawn.SOUTH_SOLID_TO);
    expect(SLOTS.bath).toMatchObject(drawn.BATH_AT);
    expect(SLOTS.kitchen).toMatchObject(drawn.KITCHEN_AT);
    expect(DOWNLIGHTS).toMatchObject(drawn.DOWNLIGHTS);
  });

  for (const q of QUALITIES) {
    it(`has no two surfaces of a piece in one plane (${q})`, () => {
      const bad: string[] = [];
      for (const name of packs[q].pieces.keys()) {
        for (const f of findFights(surfaces(packs[q], name), { gap: 0.0009, minArea: 0.0004, unseen: ([, y], [, ny]) => ny < -0.9 && y < 0.05 })) bad.push(`${name}: ${describeFight(f)}`);
      }
      expect(bad).toEqual([]);
    }, 120_000);
  }
});
