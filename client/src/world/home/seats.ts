// 2.2: where you can sit in an apartment: the sofa, the chairs round the table, the stools, the bed,
// the loungers and the hot tub, wherever its owner has put them. A seat's id has the apartment in it
// (`apt12.sofa.1`), so the floor keeps two people off one seat and never mixes two apartments up.

import type { HomeSlot } from '../../../../shared/src/estate.ts';
import type { Seatable } from '../life-points.ts';
import type { SlotPlace } from './plan.ts';

/** A seat in its piece's own frame (facing +z): `yaw` turns the sitter. */
type Place = Pick<Seatable, 'top' | 'kind'> & Partial<Pick<Seatable, 'repose' | 'say' | 'y'>> & { x: number; z: number; yaw?: number };

const BACK = Math.PI;
const sofa = (top: number, ...at: [number, number][]): Place[] => at.map(([x, z]) => ({ x, z, top, kind: 'sofa' }));
/** Chairs either side of a table, each facing it. */
const table = (top: number, z: number, xs: readonly number[]): Place[] => xs.flatMap((x) => [{ x, z: -z, top, kind: 'chair' } as const, { x, z, top, kind: 'chair', yaw: BACK } as const]);
const bed = (top: number, z: number): Place[] => [-0.45, 0.45].map((x) => ({ x, z, top, kind: 'bench', repose: 'lounge', say: 'Lie down' }));

const SEATS: Partial<Record<HomeSlot, Record<string, Place[]>>> = {
  sofa: {
    linen: sofa(0.48, [-0.82, 0.3], [0, 0.24], [0.82, 0.3]),
    velvet: sofa(0.45, [-1.08, 0.32], [0.16, 0.3], [1.28, 0.42]),
    leather: sofa(0.46, [-0.9, 0.22], [-0.1, 0.22], [0.72, 0.3]),
    chesterfield: sofa(0.44, [-0.6, 0.16], [0, 0.16], [0.6, 0.16]),
  },
  bed: { queen: bed(0.6, -0.16), canopy: bed(0.64, -0.16), round: bed(0.61, -0.02), platform: bed(0.53, -0.3) },
  dining: {
    oak: table(0.49, 0.89, [-0.69, 0, 0.69]),
    glass: table(0.47, 0.87, [-0.94, -0.31, 0.31, 0.94]),
    marble: table(0.49, 0.9, [-1.29, -0.65, 0, 0.65, 1.29]),
  },
  kitchen: { chef: [-1.1, 0, 1.1].map((x) => ({ x, z: 2.75, yaw: BACK, top: 0.77, kind: 'stool' })) },
  desk: {
    writing: [{ x: 0, z: 0.68, yaw: BACK, top: 0.5, kind: 'chair' }],
    exec: [{ x: 0, z: 0.76, yaw: BACK, top: 0.52, kind: 'chair' }],
  },
};

/** What's built in, by the step it comes with. */
const BUILT: readonly (Place & { tier: number; id: string })[] = [
  ...[64.3, 65.3, 66.3, 67.3].map((z, i) => ({ tier: 2, id: `bar.${i + 1}`, x: -132.35, z, yaw: Math.PI / 2, top: 0.77, kind: 'stool' as const })),
  ...[65.2, 68.2, 71.2, 74.2].map((z, i) => ({ tier: 3, id: `lounger.${i + 1}`, x: -129.27, z, yaw: Math.PI / 2, top: 0.34, kind: 'bench' as const, repose: 'lounge' as const, say: 'Lie down' })),
  ...[66.7, 69.7, 72.7].map((z, i) => ({ tier: 3, id: `pool.${i + 1}`, x: -127.8, z, yaw: Math.PI / 2, y: -0.3, top: 0.36, kind: 'bench' as const, repose: 'soak' as const, say: 'Get in the pool' })),
  ...[0, 1, 2, 3, 4].map((i) => {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    return { tier: 3, id: `tub.${i + 1}`, x: -125.4 + Math.cos(a) * 0.8, z: 80.6 + Math.sin(a) * 0.8, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)), top: 0.36, kind: 'bench' as const, repose: 'soak' as const, say: 'Get in the hot tub' };
  }),
];

/** Every seat of apartment `apt`, as its pieces stand. */
export function seatsOf(apt: number, stands: ReadonlyMap<HomeSlot, { style: string; at: SlotPlace }>, tier: number): Seatable[] {
  const out: Seatable[] = [];
  for (const [slot, { style, at }] of stands) {
    const [c, s] = [Math.cos(at.yaw), Math.sin(at.yaw)];
    (SEATS[slot]?.[style] ?? []).forEach((p, i) => out.push({ ...p, id: `apt${apt}.${slot}.${i + 1}`, room: 'home', x: at.x + p.x * c + p.z * s, z: at.z - p.x * s + p.z * c, yaw: at.yaw + (p.yaw ?? 0) }));
  }
  for (const { tier: t, id, ...p } of BUILT) if (tier >= t) out.push({ ...p, yaw: p.yaw!, id: `apt${apt}.${id}`, room: 'home' });
  return out;
}
