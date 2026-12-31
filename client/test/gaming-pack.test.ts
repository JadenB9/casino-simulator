// The casino's furniture packs (furniture-high.bin, furniture-low.bin) against the code that stands
// them: every piece the floor and the games ask for is in both, in materials the game knows, with
// pictures laid only where a material has one; every table, stage and fountain is modelled to the
// numbers its game plays on; and no piece has two of its surfaces in one plane.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { readShapes, type ShapePack } from '../src/render/shape-pack.ts';
import { FAR, FINISHES, SURFACES } from '../src/world/pieces.ts';
import { PIECES as PROPS } from '../src/world/props.ts';
import { BAY_H } from '../src/world/counters.ts';
import { FOUNTAIN } from '../src/world/layout.ts';
import { describeFight, findFights, type Surface } from '../src/world/zfight.ts';
import * as blackjack from '../src/games/blackjack/layout.ts';
import * as baccarat from '../src/games/baccarat/layout.ts';
import * as war from '../src/games/war/layout.ts';
import * as threecard from '../src/games/threecard/layout.ts';
import * as letitride from '../src/games/letitride/layout.ts';
import * as paigow from '../src/games/paigow/layout.ts';
import * as holdem from '../src/games/holdem/table.ts';
import * as craps from '../src/games/craps/model.ts';
import * as roulette from '../src/games/roulette/model.ts';
import * as sicbo from '../src/games/sicbo/model.ts';
import * as bigsix from '../src/games/bigsix/model.ts';
import * as bingo from '../src/games/bingo/layout.ts';
// @ts-expect-error (a build script's own module, no types)
import { PLAN } from '../../scripts/furniture/gaming.mjs';
// @ts-expect-error (a build script's own module, no types)
import { STATIONS } from '../../scripts/furniture/stations.mjs';

// (what the build puts in for the site's address: some modules read it as they load)
vi.hoisted(() => Object.assign(globalThis, { __API_ORIGIN__: '' }));

const QUALITIES = ['high', 'low'] as const;
const packs = {} as Record<(typeof QUALITIES)[number], ShapePack>;

beforeAll(() => {
  for (const q of QUALITIES) {
    const file = readFileSync(new URL(`../public/assets/models/furniture-${q}.bin`, import.meta.url));
    packs[q] = readShapes(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    // 2.1: the rooms' dressing, in a pack of its own beside it (pieces.ts reads the two as one)
    const more = readFileSync(new URL(`../public/assets/models/decor-${q}.bin`, import.meta.url));
    const decor = readShapes(more.buffer.slice(more.byteOffset, more.byteOffset + more.byteLength) as ArrayBuffer);
    const at = packs[q].meshes.length;
    packs[q].meshes.push(...decor.meshes);
    for (const [name, puts] of decor.pieces) packs[q].pieces.set(name, puts.map((p) => ({ ...p, mesh: p.mesh + at })));
  }
});

const parts = (q: (typeof QUALITIES)[number], name: string) => packs[q].pieces.get(name)?.flatMap((p) => packs[q].meshes[p.mesh]!) ?? [];
/** How far a piece reaches: [least, most] along x, y and z. */
function reach(q: (typeof QUALITIES)[number], name: string): [number, number][] {
  return [0, 1, 2].map((k) => {
    let [a, b] = [Infinity, -Infinity];
    for (const p of parts(q, name)) for (let i = k; i < p.pos.length; i += 3) [a, b] = [Math.min(a, p.pos[i]!), Math.max(b, p.pos[i]!)];
    return [a, b];
  });
}

const TABLES = ['table-blackjack', 'table-baccarat', 'table-half', 'table-half-wide', 'table-roulette', 'table-sicbo', 'table-bigsix', 'table-craps', 'table-holdem'];
const STATION_PIECES = ['bingo-table', 'bingo-stage', 'poker-upright', 'desk-online', 'pachinko-trays', 'slot-end', 'card-shoe', 'shuffler', 'poker-chair'];

describe("the casino's furniture pack", () => {
  it('has something to draw for every prop, table and machine, in both qualities', () => {
    for (const q of QUALITIES) {
      for (const n of [...TABLES, ...STATION_PIECES, ...Object.values(PROPS).map((p) => p.piece)]) expect(parts(q, n).reduce((t, p) => t + p.idx.length / 3, 0), `${n} (${q})`).toBeGreaterThan(20);
    }
    // and on High each table's lighter shape, for across the floor
    for (const n of [...TABLES, 'poker-upright', 'desk-online']) expect(parts('high', n + FAR).length, n).toBe(parts('low', n).length);
  });

  it('is in materials the game knows, with UVs where they have a picture and nowhere else', () => {
    for (const q of QUALITIES) {
      for (const p of packs[q].meshes.flat()) {
        if (p.mat.startsWith('@')) continue; // (one of the floor's own)
        const f = FINISHES[p.mat];
        expect(f, p.mat).toBeDefined();
        const s = f!.surface ? SURFACES[f!.surface] : null;
        expect(p.uv !== null, `${p.mat} has UVs (${q})`).toBe(s !== null);
        // a picture's own UVs go from 0 to 1, a repeating one's are metres either side of 0
        if (p.uv && s) expect(p.uv instanceof Uint16Array, `${p.mat} (${q})`).toBe(s.tile === 0);
      }
    }
  });

  it('stands its tables at the height and on the lines the games play on', () => {
    const { blackjack: bj, baccarat: ba, half, 'half-wide': wide } = PLAN;
    expect([bj.top, bj.end, bj.rx, bj.rz]).toEqual([blackjack.TOP_Y, blackjack.DEALER_Z, blackjack.RAIL_RX, blackjack.RAIL_RZ]);
    expect(bj.seats).toHaveLength(blackjack.SEATS);
    expect([ba.top, ba.rx, ba.rz]).toEqual([baccarat.TOP_Y, baccarat.R_RAIL, baccarat.R_RAIL]);
    expect(ba.seats).toHaveLength(baccarat.SEAT_COUNT);
    for (const [t, g] of [[half, war], [half, threecard], [wide, letitride], [wide, paigow]] as const) {
      expect([t.top, t.cz, t.rx, t.rz]).toEqual([g.TOP_Y, g.CENTER_Z, g.RAIL_R, g.RAIL_R]);
      // the armrest starts behind the felt's straight side
      expect(t.end).toBeLessThanOrEqual(g.DEALER_Z);
    }
    for (const [t, g] of [[PLAN.roulette, roulette], [PLAN.sicbo, sicbo], [PLAN.bigsix, bigsix]] as const) expect([t.top, t.w, t.deep]).toEqual([g.TOP_Y, g.TABLE_W, g.TABLE_D]);
    expect([PLAN.craps.bed, PLAN.craps.wall, PLAN.craps.rail]).toEqual([craps.BED_Y, craps.WALL_Y, craps.RAIL_Y]);
    expect(PLAN.holdem.top).toBe(holdem.TOP_Y);
  });

  it("builds the bingo hall's stage where the caller, the balls and the board are", () => {
    const { W, H, z0, z1, board, blower, podium } = STATIONS.bingo;
    expect([W, H, z0, z1]).toEqual([bingo.STAGE_W, bingo.STAGE_H, bingo.STAGE_Z0, bingo.STAGE_Z1]);
    expect(board).toEqual(bingo.BOARD);
    expect(blower).toEqual(bingo.BLOWER);
    expect(podium).toEqual(bingo.PODIUM);
  });

  it('is as tall as the floor takes its props to be', () => {
    for (const q of QUALITIES) {
      for (const [kind, h] of Object.entries(BAY_H)) {
        const [x, y] = reach(q, kind);
        expect(y![1], `${kind} (${q})`).toBeCloseTo(h, 2);
        // a metre or so wide, side by side with no gap between them
        expect(x![0] + x![1], `${kind} (${q})`).toBeCloseTo(0, 1);
      }
      const [x, y, z] = reach(q, 'fountain');
      expect(y![1]).toBeCloseTo(FOUNTAIN.crown, 1);
      for (const [a, b] of [x!, z!]) for (const r of [-a, b]) expect(Math.abs(r - FOUNTAIN.r)).toBeLessThan(0.08);
    }
  });

  for (const q of QUALITIES) {
    it(`has no two surfaces of a piece in one plane (${q})`, () => {
      const bad: string[] = [];
      for (const name of packs[q].pieces.keys()) {
        // (glass and labels are laid over the rest; what faces the floor there is nobody to see)
        const surfaces: Surface[] = parts(q, name).filter((p) => !/^(label|glass|bottle|drink|flame|@)/.test(p.mat)).map((p) => ({ name: p.mat, mat: p.mat, pos: Array.from(p.idx, (i) => [p.pos[i * 3]!, p.pos[i * 3 + 1]!, p.pos[i * 3 + 2]!]).flat() }));
        for (const f of findFights(surfaces, { gap: 0.002, minArea: 0.0004, unseen: ([, y], [, ny]) => ny < -0.9 && y < 0.05 })) bad.push(`${name}: ${describeFight(f)}`);
      }
      expect(bad).toEqual([]);
    }, 120_000);
  }
});
