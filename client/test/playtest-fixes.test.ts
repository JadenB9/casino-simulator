// 2.2.1: what the play test found and can be checked without a screen: the net worth in the HUD,
// gifts and the session's winnings, the range's rings, and other drivers sitting at the wheel.

import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Profile } from '../../shared/src/protocol.ts';
import type { Character } from '../src/world/contract.ts';
import type { FloorLink } from '../src/net/presence.ts';
import { DEFAULT_LOOK } from '../../shared/src/look.ts';
import { BLOCK, fortune } from '../../shared/src/money.ts';
import { wallet } from '../src/app/fortune.ts';
import { netStart, sessionNet } from '../src/ui/hud/net.ts';

(globalThis as Record<string, unknown>).__API_ORIGIN__ = '';
const D = 100;
const bank = (worth: number) => ({ worth, savings: 0, deposits: 0, fundCost: 0, gain: 0 }) as unknown as Profile['bank'];
const profile = (over: Partial<Profile> = {}): Profile =>
  ({ id: 1, name: 'ann', createdAt: 0, balance: 50_000 * D, inPlay: 0, rev: 1, tables: [], loansTaken: 0, loans: [], stats: { total: {}, games: {} }, ...over }) as unknown as Profile;

let mod: typeof import('../src/app/session.ts');
beforeAll(async () => {
  mod = await import('../src/app/session.ts');
});

describe('net worth between the bank’s own answers', () => {
  it('goes down with what you spend and stays with what you take to a table', () => {
    const was = profile({ bank: bank(60_000 * D) });
    expect(mod.worthAfter(was, { ...was, balance: 20_000 * D }).bank!.worth).toBe(30_000 * D);
    expect(mod.worthAfter(was, { ...was, balance: 45_000 * D, inPlay: 5_000 * D }).bank!.worth).toBe(60_000 * D);
  });
  it('is the bank’s number when the bank answers, and another account’s is its own', () => {
    const was = profile({ bank: bank(60_000 * D) });
    expect(mod.worthAfter(was, { ...was, balance: 20_000 * D, bank: bank(31_000 * D) }).bank!.worth).toBe(31_000 * D);
    const other = { ...was, id: 2, balance: 1 };
    expect(mod.worthAfter(was, other)).toBe(other);
    expect(mod.worthAfter(null, was)).toBe(was);
  });
});

describe('gifts', () => {
  it('aren’t winnings', () => {
    const s = new mod.Session();
    s.set(profile());
    const start = netStart(s.profile, s.spent);
    s.balance({ balance: 51_000 * D, inPlay: 0, rev: 2 }, 1_000 * D);
    expect(sessionNet(s.profile!, start, null, s.spent)).toBe(0);
    s.balance({ balance: 51_200 * D, inPlay: 0, rev: 3 });
    expect(sessionNet(s.profile!, start, null, s.spent)).toBe(200 * D);
    // a fortune on top, more than a number counts exactly: still just the $200, to the cent
    const rest = 51_200 * D + 37;
    s.balance({ balance: BLOCK + rest, blocks: 9_000_000_000_000_000, inPlay: 0, rev: 4 }, fortune(BLOCK + 37, 9_000_000_000_000_000));
    expect(sessionNet(s.profile!, start, null, s.spent)).toBe(200 * D);
    expect(wallet(s.profile)).toBe(fortune(BLOCK + rest, 9_000_000_000_000_000));
    // and an answer without blocks means there are none left
    s.balance({ balance: 7, inPlay: 0, rev: 5 });
    expect(s.profile!.blocks).toBeUndefined();
  });
});

describe('the range', () => {
  it('scores ten in the bull, one less a ring, nothing off them', async () => {
    const { ringScore } = await import('../src/world/arms/range.ts');
    expect([0, 0.031, 0.033, 0.17, 0.319, 0.33].map(ringScore)).toEqual([10, 10, 9, 5, 1, 0]);
  });
});

describe('someone else at the wheel', () => {
  it('is left sitting by the floor; someone on foot is stood up', async () => {
    const { RemotePlayers } = await import('../src/world/remote-players.ts');
    const calls = new Map<number, unknown[]>([[1, []], [2, []]]);
    let n = 0;
    const factory = {
      create(): Character {
        const id = ++n;
        const root = new THREE.Group();
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
        root.add(shadow);
        return { root, shadow, setLook() {}, setMotion() {}, setName() {}, update() {}, dispose() {}, sit: (s: unknown) => void calls.get(id)!.push(s) } as unknown as Character;
      },
    };
    const players = new Map([1, 2].map((id) => [id, { info: { id, name: `p${id}`, look: DEFAULT_LOOK, at: null, car: id === 1 ? 'halden-roadster' : null }, track: { at: () => ({ x: id * 100, z: 0, r: 0, moving: false }) } }]));
    const shared = { geometry: new THREE.PlaneGeometry(1, 1), material: new THREE.MeshBasicMaterial() };
    const remotes = new RemotePlayers({ players, on: () => () => {} } as unknown as FloorLink, new THREE.Scene(), { factory, inView: () => true, eye: () => ({ x: 0, z: 0 }), shadow: shared });
    remotes.update(1 / 60);
    expect(calls.get(1)).toEqual([]);
    expect(calls.get(2)).toEqual([null]);
  });
});
