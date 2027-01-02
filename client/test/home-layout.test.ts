// 2.2: nothing in an apartment stands in anything else: every piece there is, in every style and at
// every step, in its own place against every other, the walls, what's built in and the doors; the
// room each is given is what its shapes really take; and a piece moved into another goes back.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { HOME_ITEMS, pieceIn, type HomeSlot } from '../../shared/src/estate.ts';
import { corners, overlaps } from '../src/world/layout.ts';
import { APT, BATH, BEDROOM, CLEAR, FIXED, SLOTS, TERRACE, inTheWay, roomOf, standAt, takes } from '../src/world/home/plan.ts';
import { readHome } from '../src/world/home/pack.ts';
import { TABLE_HALF } from '../src/world/play/billiards/table.ts';
import { FOOT } from '../src/world/play/arcade/machines.ts';

// (what the build puts in for the site's address: some modules read it as they load)
vi.hoisted(() => Object.assign(globalThis, { __API_ORIGIN__: '' }));

const PIECES = HOME_ITEMS.map((h) => ({ slot: h.slot, style: h.style, tier: h.tier ?? 1, name: h.name }));
const quad = ([x0, x1, z0, z1]: readonly [number, number, number, number]) => corners((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, 0);

describe('the apartment’s floor', () => {
  it('has room for every piece beside every other, at every step', () => {
    const bad: string[] = [];
    for (const [i, a] of PIECES.entries()) {
      const mine = takes(a.slot, a.style, SLOTS[a.slot]);
      if (!mine) continue;
      for (const b of PIECES.slice(i + 1)) {
        if (b.slot === a.slot) continue;
        const theirs = takes(b.slot, b.style, SLOTS[b.slot]);
        if (theirs && overlaps(mine, theirs)) bad.push(`${a.name} and ${b.name}`);
      }
      for (const f of FIXED) if (overlaps(mine, quad(f.box))) bad.push(`${a.name} and what's built in at ${f.box.join()}`);
      for (const c of CLEAR) if (overlaps(mine, quad(c))) bad.push(`${a.name} in a doorway at ${c.join()}`);
    }
    expect(bad).toEqual([]);
  });

  it('keeps every piece inside its walls', () => {
    const bad: string[] = [];
    const wall = 0.12;
    const walls = [
      [APT.x0, BEDROOM.door.x0, BEDROOM.z1 - wall, BEDROOM.z1],
      [BEDROOM.door.x1, BEDROOM.x1 + wall, BEDROOM.z1 - wall, BEDROOM.z1],
      [BEDROOM.x1, BEDROOM.x1 + wall, APT.z0, BEDROOM.z1],
      [BATH.x0 - BATH.wall, BATH.x0, BATH.z0 - BATH.wall, BATH.z1],
      [BATH.x0 - BATH.wall, BATH.door.x0, BATH.z0 - BATH.wall, BATH.z0],
      [BATH.door.x1, BATH.x1, BATH.z0 - BATH.wall, BATH.z0],
    ] as const;
    for (const a of PIECES) {
      const at = takes(a.slot, a.style, SLOTS[a.slot]);
      if (!at) continue;
      const inside = (x0: number, x1: number, z0: number, z1: number) => at.every(([x, z]) => x > x0 - 0.001 && x < x1 + 0.001 && z > z0 - 0.001 && z < z1 + 0.001);
      if (!inside(APT.x0, APT.x1, APT.z0, APT.z1) && !inside(TERRACE.x0, TERRACE.x1, TERRACE.z0, TERRACE.z1)) bad.push(`${a.name} sticks out: ${at.map((p) => p.map((v) => v.toFixed(2)).join(' ')).join(', ')}`);
      for (const w of walls) if (overlaps(at, quad(w))) bad.push(`${a.name} in the wall at ${w.join()}`);
    }
    expect(bad).toEqual([]);
  });

  it('gives each piece the room its shapes take', () => {
    const file = readFileSync(new URL('../public/assets/models/home-high.bin', import.meta.url));
    const pack = readHome(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, 'high');
    const names: Partial<Record<HomeSlot, (style: string) => string>> = { trophy: () => 'trophy-case', telescope: () => 'telescope-brass', jukebox: () => 'jukebox', safe: (s) => `safe-${s}` };
    const v = new THREE.Vector3();
    const bad: string[] = [];
    for (const a of PIECES) {
      const room = roomOf(a.slot, a.style);
      if (!room || ['games', 'air', 'arcade', 'pinball', 'hoops', 'cards', 'kitchen'].includes(a.slot)) continue;
      const puts = pack.pieces.get((names[a.slot] ?? ((s) => `${a.slot}-${s}`))(a.style));
      expect(puts, a.name).toBeTruthy();
      const box = [9, -9, 9, -9];
      for (const p of puts!)
        for (const part of pack.meshes[p.mesh]!) {
          if (/shadow|flame/.test(part.mat)) continue;
          for (const i of part.idx) {
            v.fromArray(part.pos, i * 3).applyMatrix4(p.m);
            // (the crowns of the plants, the arc of the lamp and the wall's pictures are over your head)
            if (a.slot === 'tv' && v.z < -0.3) continue;
            if (v.y > 1.5 && !['books', 'bar', 'aquarium', 'trophy', 'bed', 'safe'].includes(a.slot)) continue;
            box[0] = Math.min(box[0]!, v.x);
            box[1] = Math.max(box[1]!, v.x);
            box[2] = Math.min(box[2]!, v.z);
            box[3] = Math.max(box[3]!, v.z);
          }
        }
      // (the vault's surround is let into the wall behind it)
      if (a.slot === 'safe' && a.style === 'vault') box[2] = Math.max(box[2]!, room[2]);
      const over = [room[0] - box[0]!, box[1]! - room[1], room[2] - box[2]!, box[3]! - room[3]];
      if (Math.max(...over) > 0.05) bad.push(`${a.name}: ${box.map((n) => n.toFixed(2)).join(' ')} in ${room.join(' ')}`);
    }
    expect(bad).toEqual([]);
    for (const [slot, m] of [['arcade', 'runner'], ['pinball', 'pinball'], ['hoops', 'hoops'], ['air', 'air']] as const) {
      const r = roomOf(slot, '')!;
      const f = FOOT[m];
      expect(r[0] <= -f.x && r[1] >= f.x && r[2] <= f.z0 && r[3] >= f.z1, slot).toBe(true);
    }
    const t = roomOf('games', 'pool')!;
    expect(t[1] >= TABLE_HALF.x && t[3] >= TABLE_HALF.y).toBe(true);
  });

  it('sends a piece moved into another back to its own place, and leaves the rest', () => {
    const all = new Map(PIECES.filter((p) => pieceIn(p.slot, new Set(HOME_ITEMS.map((h) => h.id)), 3, null)?.style === p.style).map((p) => [p.slot, p.style] as [HomeSlot, string]));
    const cards = SLOTS.cards;
    const into = { x: Math.round(cards.x * 100), z: Math.round(cards.z * 100), r: 0 };
    const clear = { x: -13250, z: 7650, r: 0 };
    const s = standAt(all, { jukebox: into, lamp: clear }, 3);
    expect(s.get('jukebox')!.at).toEqual(SLOTS.jukebox);
    expect(s.get('lamp')!.at.x).toBe(-132.5);
    for (const [slot, p] of s) expect(inTheWay(slot, p.style, p.at, s, 3), slot).toBe(false);
  });
});
