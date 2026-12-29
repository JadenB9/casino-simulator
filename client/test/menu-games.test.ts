// The main menu's game wall: every tile leads to a game the map can show the way to, has its
// picture, and says what the odds audit proves its best bet pays back.

import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAMES } from '../src/games/index.ts';
import { planFloor } from '../src/world/layout.ts';
import { gameSpots } from '../src/world/wayfinding.ts';
import { GAME_TILES } from '../src/ui/menu/games.ts';

vi.mock('../src/ui/menu/games.css', () => ({}));

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

describe('the game wall', () => {
  it('leads to games that are on the floor', () => {
    const spots = new Set(gameSpots(planFloor((id) => GAMES[id].footprint)).map((g) => g.key));
    for (const t of GAME_TILES) expect(spots.has(t.spot), t.spot).toBe(true);
  });

  it('has a picture for each', () => {
    for (const t of GAME_TILES) expect(existsSync(at(`../public/assets/menu/${t.id}.webp`)), t.id).toBe(true);
  });

  it("shows the audit's figures", () => {
    const audit = readFileSync(at('../../docs/ODDS-AUDIT.md'), 'utf8');
    const row = (name: string) => audit.split('\n').find((l) => l.startsWith(`| ${name}`))!;
    const edge = (name: string, n = 0) => 100 - Number([...row(name).split('|')[3]!.matchAll(/([\d.]+)%/g)][n]![1]);
    const want: Record<string, number> = {
      blackjack: edge('Blackjack'),
      roulette: edge('Roulette'),
      slots: 100 - edge('Slots B Neon Nights'),
      baccarat: edge('Baccarat'),
      craps: edge('Craps', 1),
      videopoker: 100 - edge('Video poker'),
      crash: 100 - edge('Crash'),
    };
    for (const t of GAME_TILES) {
      if (t.rtp === undefined) expect(row("Texas Hold'em")).toContain('no house edge');
      else expect(Math.abs(t.rtp - want[t.id]!), t.id).toBeLessThan(0.02);
    }
  });
});
