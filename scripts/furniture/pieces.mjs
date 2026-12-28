// Every piece in the furniture packs by name, and how each is made at a detail (1 high, 0 low).
// The sizes are the floor plan's own (client/src/world/furniture-spec.ts); the chairs at the tables
// are built at one seat height each and stretched to their game's by furniture.ts (BUILT_TOP).

import { BAR_STOOL, FURNITURE } from '../../client/src/world/furniture-spec.ts';
import { BOTTLES, GLASSES } from './bar.mjs';
import { chandelier, clubChair, plant, sofa } from './found.mjs';
import { palm } from './green.mjs';
import { banquette, barStool, bench, gamingChair, parlourStool, plushChair, stackingChair, swivelStool, tableChair, tubChair } from './seats.mjs';
import { barPendant, boardStand, coffeeTable, displayCase, floorLamp, hightop, mannequinPlinth, planter, podium, sideTable, sideboard, vending } from './tables.mjs';
import { barrel, crate, drumFire, pallets, plankBench, scrap, workbench } from './yard.mjs';

/** Materials whose UVs are a picture's own (0..1), not metres: the found models and the atlases. */
export const isPicture = (mat) => /^(@|sofa|barrel|tyre|vice|vase|label|leaf|shade|flame|chandelier)/.test(mat);

export const PIECES = {
  chair: (d, _s, n) => tableChair(n, { top: 0.58, d, leather: 'leather-red' }),
  'poker-chair': (d, _s, n) => tableChair(n, { top: 0.48, d, leather: 'leather-black', w: 0.46, rail: 0.17 }),
  plush: (d, _s, n) => plushChair(n, { top: 0.55, d }),
  stool: (d, _s, n) => swivelStool(n, { top: 0.62, d, cover: 'leather-red', metal: 'chrome' }),
  'velvet-stool': (d, _s, n) => swivelStool(n, { top: 0.62, d, cover: 'velvet-green', metal: 'brass' }),
  folding: (d, _s, n) => stackingChair(n, { top: 0.48, d }),
  'parlour-stool': (d, _s, n) => parlourStool(n, { top: 0.6, d }),
  'bar-stool': (d, _s, n) => barStool(n, BAR_STOOL, { d }),
  'gaming-chair': (d, _s, n) => gamingChair(n, { top: 0.515, d }),
  tub: (d, _s, n) => tubChair(n, FURNITURE.tub, { d }),
  bench: (d, _s, n) => bench(n, FURNITURE.bench, { d }),
  banquette: (d, _s, n) => banquette(n, FURNITURE.banquette, { d }),
  sofa: (d, stage, n) => sofa(n, FURNITURE.sofa, { d, stage }),
  armchair: (d, stage, n) => clubChair(n, FURNITURE.armchair, { d, stage }),
  palm: (d, _s, n) => palm(n, { d }),
  'plant-a': (d, stage, n) => plant(n, { id: 'potted_plant_02', which: /leaves/, mat: 'leaf-a', tris: [6500, 1500], y0: 0.32, y1: 0.841, r: 0.71, from: 0.03 }, { d, stage }),
  'plant-b': (d, stage, n) => plant(n, { id: 'anthurium_botany_01', which: /_01_a$/, mat: 'leaf-b', tris: [7000, 1500], y0: 0.0, y1: 0.489, r: 0.77, from: 0.05, stem: [-0.97, 0.08] }, { d, stage }),
  ...Object.fromEntries(Object.entries({ ...BOTTLES, ...GLASSES }).map(([k, make]) => [k, (d, _s, n) => make(d, n)])),
  hightop: (d, _s, n) => hightop(n, FURNITURE.hightop, { d }),
  side: (d, _s, n) => sideTable(n, FURNITURE.side, { d }),
  coffee: (d, _s, n) => coffeeTable(n, FURNITURE.coffee, { d }),
  'lamp-floor': (d, _s, n) => floorLamp(n, FURNITURE.lamp.h, { d }),
  chandelier: (d, stage, n) => chandelier(n, { d, stage }),
  pendant: (d, _s, n) => barPendant(n, { d }),
  // the plan's two planters (layout.ts PLANTER, PALM_PLANTER)
  planter: (d, _s, n) => planter(n, 0.32, 0.46, { d }),
  'planter-palm': (d, _s, n) => planter(n, 0.5, 0.62, { d }),
  case: (d, _s, n) => displayCase(n, FURNITURE.case, { d }),
  mannequin: (d, _s, n) => mannequinPlinth(n, { d }),
  podium: (d, _s, n) => podium(n, FURNITURE.podium, { d }),
  // the pit's own (layout.ts PODIUM)
  'podium-pit': (d, _s, n) => podium(n, { w: 1.4, d: 0.64 }, { d }),
  directory: (d, _s, n) => boardStand(n, FURNITURE.directory, { d }),
  vending: (d, _s, n) => vending(n, FURNITURE.vending, { d }),
  cabinet: (d, stage, n) => sideboard(n, FURNITURE.cabinet, { d, stage }),
  crate: (d, _s, n) => crate(n, FURNITURE.crate, { d }),
  barrel: (d, stage, n) => barrel(n, FURNITURE.barrel, { d, stage }),
  'drum-fire': (d, _s, n) => drumFire(n, FURNITURE['drum-fire'], { d }),
  pallets: (d, _s, n) => pallets(n, FURNITURE.pallets, { d }),
  scrap: (d, stage, n) => scrap(n, FURNITURE.scrap, { d, stage }),
  workbench: (d, stage, n) => workbench(n, FURNITURE.workbench, { d, stage }),
  'plank-bench': (d, _s, n) => plankBench(n, FURNITURE['plank-bench'], { d }),
};
