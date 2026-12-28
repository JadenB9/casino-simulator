// The ground floor (plan.ts GROUND): the valet lobby, a hotel-casino's front hall in honey stone
// and bronze with the elevators in its back wall, a concierge desk, columns, chandeliers and
// sofas; sliding glass doors onto the porte-cochere, the valet stand and the drive; the valet's
// parking round a plaza and in two big lots; the street with its lanes, crosswalk, lamps and
// traffic; and the city at night beyond, lit windows to the horizon. What it is all made of, the
// buildings and the street's furniture are street/ (README.md).

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { Mats } from '../materials.ts';
import type { Collider } from '../collision.ts';
import { GLOW } from '../lighting.ts';
import { hdr } from '../materials.ts';
import { Props } from '../props.ts';
import { LIFTS } from '../../../../shared/src/lifts.ts';
import { Bank, panelTexture } from './bank.ts';
import { Kit, signAtlas, signMesh } from './kit.ts';
import { AISLES, GROUND, STALL, SURFACE, VALET_STAND, stalls } from './plan.ts';
import { parkedCars, Traffic } from './parking.ts';
import { StreetLamps } from './lamps.ts';
import { buildStreets } from './streets.ts';
import { buildStores } from './stores.ts';
import { STORES } from '../../../../shared/src/stores.ts';
import { Beacons, skyDome } from './sky.ts';
import { SlidingDoors } from './doors.ts';
import { dressStreet } from './street/dress.ts';
import { facades } from './street/facade.ts';
import { LampLight } from './street/lamplight.ts';
import { SHOP_NAMES } from './street/shops.ts';
import { loadSurfaces, setSurfaceEnv, surfaceMaterial, swayTime } from './street/surfaces.ts';
import type { ZoneBuild } from './zone.ts';

const G = GROUND;

export function buildGround(mats: Mats, col: Collider, quality: Quality): ZoneBuild {
  const kit = new Kit('ground', mats, col, true);
  const skin = kit.skin!;
  const group = new THREE.Group();
  group.name = 'zone:ground';
  const high = quality === 'high';

  // --- the ground everywhere (under the lots too, a little lower, so a lot's own floor sits on it)
  kit.box('asphalt', G.zone.x0, G.zone.x1, -0.3, -0.02, G.zone.z0, G.zone.z1, 6);

  // --- the valet lobby: floor, walls, ceiling -----------------------------------------------------
  const H = G.hall;
  const HH = G.hallHeight;
  kit.box('marble-light', H.x0, H.x1, -0.1, 0, H.z0, H.z1, 2.4);
  // a black marble border and a runner from the elevators to the doors
  kit.box('marble-black', H.x0 + 0.6, H.x1 - 0.6, -0.1, 0.003, H.z0 + 0.6, H.z0 + 1.2, 1.2);
  kit.box('marble-black', H.x0 + 0.6, H.x1 - 0.6, -0.1, 0.003, H.z1 - 1.2, H.z1 - 0.6, 1.2);
  kit.box('marble-black', H.x0 + 3.2, H.x1 - 1.2, -0.1, 0.003, -1.6, -1.3, 1.2);
  kit.box('marble-black', H.x0 + 3.2, H.x1 - 1.2, -0.1, 0.003, 1.3, 1.6, 1.2);
  // walls: honey stone above a dark wood wainscot, with a bronze rail
  const B = G.building;
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0, y1: number = HH) => {
    kit.box('limestone', x0, x1, Math.max(y0, 1.1), y1, z0, z1, 2.4);
    if (y0 < 1.1) kit.box('wainscot', x0, x1, y0, 1.1, z0, z1, 1.2);
    kit.solid(x0, x1, z0, z1, y1);
  };
  // north and south walls, a bronze rail along the wainscot's top
  wall(B.x0 + 0.2, B.x1, B.z0, H.z0, 0, HH + 0.2);
  wall(B.x0 + 0.2, B.x1, H.z1, B.z1, 0, HH + 0.2);
  kit.box('brass', H.x0, H.x1 - 0.2, 1.1, 1.14, H.z0, H.z0 + 0.02);
  kit.box('brass', H.x0, H.x1 - 0.2, 1.1, 1.14, H.z1 - 0.02, H.z1);
  // the west wall either side of the elevators, and over them (the cars stand behind it)
  const bankSpan = LIFTS.ground.cars * 1.9 + 0.8;
  const west = H.x0 - 0.4;
  kit.solid(west, H.x0, H.z0, -bankSpan / 2, HH);
  kit.solid(west, H.x0, bankSpan / 2, H.z1, HH);
  kit.box('limestone', west, H.x0, 1.1, HH, H.z0, -bankSpan / 2, 2.4);
  kit.box('wainscot', west, H.x0 + 0.03, 0, 1.1, H.z0, -bankSpan / 2, 1.2);
  kit.box('limestone', west, H.x0, 1.1, HH, bankSpan / 2, H.z1, 2.4);
  kit.box('wainscot', west, H.x0 + 0.03, 0, 1.1, bankSpan / 2, H.z1, 1.2);
  kit.box('limestone', west, H.x0, 3.8, HH, -bankSpan / 2, bankSpan / 2, 2.4);
  // the ceiling: a raised field with a lit cove round it, downlights in rows
  kit.box('ceiling-light', H.x0, H.x1, HH, HH + 0.2, H.z0, H.z1, 2.4);
  kit.box('limestone', H.x0, H.x1, HH - 0.5, HH, H.z0, H.z0 + 1.0, 2.4);
  kit.box('limestone', H.x0, H.x1, HH - 0.5, HH, H.z1 - 1.0, H.z1, 2.4);
  kit.box('limestone', H.x0, H.x0 + 1.0, HH - 0.5, HH, H.z0 + 1.0, H.z1 - 1.0, 2.4);
  kit.box('limestone', H.x1 - 1.0, H.x1, HH - 0.5, HH, H.z0 + 1.0, H.z1 - 1.0, 2.4);
  for (let x = H.x0 + 3.0; x < H.x1 - 1.5; x += 3.6) {
    for (const z of [-9.4, -5.6, 5.6, 9.4]) {
      kit.glow.add(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 16), GLOW.bulb, { x, y: HH - 0.51, z });
      kit.lamp({ x, y: HH - 0.6, z, color: '#ffd9a4', k: 34, reach: 9, in: 'lobby' });
    }
  }
  kit.light(GLOW.warm, (H.x0 + H.x1) / 2, HH - 0.52, H.z0 + 1.02, H.x1 - H.x0 - 2, 0.03, 0.03);
  kit.light(GLOW.warm, (H.x0 + H.x1) / 2, HH - 0.52, H.z1 - 1.02, H.x1 - H.x0 - 2, 0.03, 0.03);
  kit.light(GLOW.warm, H.x0 + 1.02, HH - 0.52, 0, 0.03, 0.03, H.z1 - H.z0 - 2);
  kit.light(GLOW.warm, H.x1 - 1.02, HH - 0.52, 0, 0.03, 0.03, H.z1 - H.z0 - 2);
  // the elevators, in the west wall
  const bank = new Bank(LIFTS.ground, kit.batch, kit.glow, mats, col, { height: 3.8, clad: 'marble-black', trim: 'brass', door: 'lift-door' }, panelTexture('ground'));
  group.add(bank.group);

  // columns: black marble drums with bronze rings, two rows down the hall
  for (const x of [113.4, 120.6]) {
    for (const z of [-6.4, 6.4]) {
      kit.cylinder('marble-black', x, z, 0.42, 0, HH, 28);
      kit.cylinder('brass', x, z, 0.47, 0, 0.16, 28);
      kit.cylinder('brass', x, z, 0.47, HH - 0.74, HH - 0.54, 28);
      kit.post(x, z, 0.46, HH);
      kit.shadeRound(x, z, 0.47, 1.6);
    }
  }
  // the concierge desk on the north side, a backlit panel behind it
  const desk = { x0: 113.8, x1: 120.2, z0: -10.4, z1: -9.5 };
  kit.box('wood', desk.x0, desk.x1, 0, 1.06, desk.z0, desk.z1, 1.2);
  kit.box('marble-black', desk.x0 - 0.04, desk.x1 + 0.04, 1.06, 1.12, desk.z0 - 0.04, desk.z1 + 0.06, 1.2);
  kit.box('brass', desk.x0, desk.x1, 0.02, 0.1, desk.z1, desk.z1 + 0.012);
  kit.solid(desk.x0, desk.x1, desk.z0, desk.z1, 1.12);
  kit.shade(desk.x0, desk.x1, desk.z0, desk.z1, 1.1);
  kit.box('wood', 113, 121, 0, 3.4, H.z0 + 0.03, H.z0 + 0.12, 1.4);
  kit.light(GLOW.soft, 117, 3.35, H.z0 + 0.14, 7.6, 0.03, 0.03);
  // sofas round two low tables on the south side, lamps, palms by the doors, plants in corners
  for (const [x, z] of [
    [110.2, 8.6],
    [123.4, 8.6],
  ] as const) {
    kit.prop('couch', x, z - 1.25, 2.2, 0);
    kit.prop('couch', x, z + 1.25, 2.2, Math.PI);
    kit.box('marble-black', x - 0.65, x + 0.65, 0, 0.42, z - 0.35, z + 0.35, 1.2);
    kit.solid(x - 1.1, x + 1.1, z - 1.65, z - 0.85, 0.85);
    kit.solid(x - 1.1, x + 1.1, z + 0.85, z + 1.65, 0.85);
    kit.solid(x - 0.65, x + 0.65, z - 0.35, z + 0.35, 0.42);
    // v8: the sofas and the table in their soft shadows
    kit.shade(x - 1.1, x + 1.1, z - 1.65, z - 0.85, 0.85, true);
    kit.shade(x - 1.1, x + 1.1, z + 0.85, z + 1.65, 0.85, true);
    kit.shade(x - 0.65, x + 0.65, z - 0.35, z + 0.35, 0.42);
    for (const side of [-1, 1] as const) {
      const yaw = side < 0 ? 0 : Math.PI;
      [-0.62, 0, 0.62].forEach((sx, k) => {
        const lx = side < 0 ? sx : -sx;
        kit.seat({ id: `ground.sofa.${x === 110.2 ? 1 : 2}${side < 0 ? 'a' : 'b'}.${k + 1}`, x: x + lx, z: z + side * 1.15, yaw, top: 0.375, kind: 'sofa' });
      });
    }
    kit.prop('lamp-floor', x - 1.55, z, 1.6);
    kit.post(x - 1.55, z, 0.25, 1.6);
    kit.shadeRound(x - 1.55, z, 0.16, 0.9);
  }
  for (const z of [-4.2, 4.2]) {
    kit.cylinder('marble-black', 125.6, z, 0.55, 0, 0.62, 24, 0.6);
    kit.shadeRound(125.6, z, 0.55, 0.7);
    kit.prop('palm', 125.6, z, 3.2, z > 0 ? 1.2 : 0.2, 0.62);
    kit.post(125.6, z, 0.6, 1.2);
  }
  for (const [x, z] of [
    [106.6, -11.4],
    [106.6, 11.4],
  ] as const) {
    kit.cylinder('brass', x, z, 0.36, 0, 0.5, 20, 0.4);
    kit.shadeRound(x, z, 0.36, 0.6);
    kit.prop('plant-a', x, z, 1.5, 0, 0.5);
    kit.post(x, z, 0.4, 1.2);
  }
  kit.chandeliers.push({ x: 117, y: HH - 0.5, z: -3.2, size: 1.5, room: 'ground' }, { x: 117, y: HH - 0.5, z: 3.2, size: 1.5, room: 'ground' });

  // --- the glass front and its sliding doors -------------------------------------------------------
  const gx = H.x1;
  const mull = (z: number) => kit.box('brass', gx - 0.06, gx + 0.06, 0, 6.6, z - 0.05, z + 0.05);
  for (let z = H.z0; z <= H.z1 + 0.01; z += 2.1) if (z < G.doors.z0 - 0.3 || z > G.doors.z1 + 0.3) mull(z);
  mull(G.doors.z0 - 0.06);
  mull(G.doors.z1 + 0.06);
  kit.box('glass', gx - 0.02, gx + 0.02, 0, 6.4, H.z0, G.doors.z0 - 0.11);
  kit.box('glass', gx - 0.02, gx + 0.02, 0, 6.4, G.doors.z1 + 0.11, H.z1);
  kit.box('glass', gx - 0.02, gx + 0.02, 3.2, 6.4, G.doors.z0 - 0.11, G.doors.z1 + 0.11);
  kit.box('brass', gx - 0.08, gx + 0.08, 3.1, 3.24, G.doors.z0 - 0.11, G.doors.z1 + 0.11);
  kit.box('marble-black', gx - 0.1, gx + 0.2, 6.4, 6.8, H.z0 - 0.4, H.z1 + 0.4, 1.2);
  kit.solid(gx - 0.1, gx + 0.1, H.z0, G.doors.z0 - 0.1, 6.4);
  kit.solid(gx - 0.1, gx + 0.1, G.doors.z1 + 0.1, H.z1, 6.4);
  kit.solid(gx - 0.1, gx + 0.1, G.doors.z0 - 0.1, G.doors.z1 + 0.1, 6.4, { walk: false, bottom: 3.1 });
  const doors = new SlidingDoors({ x: gx, z0: G.doors.z0 - 0.1, z1: G.doors.z1 + 0.1, height: 3.1 }, mats, col);
  group.add(doors.group);
  // a mat inside the doors
  kit.box('fabric', gx - 3.2, gx - 0.3, 0, 0.006, -1.2, 1.2);

  // a round table under the chandeliers with flowers on it, rugs under the sofas
  kit.cylinder('marble-black', 116.6, 0, 0.8, 0, 0.74, 32, 0.72);
  kit.shadeRound(116.6, 0, 0.8, 0.8);
  kit.cylinder('brass', 116.6, 0, 0.9, 0.74, 0.78, 32);
  kit.prop('plant-a', 116.6, 0, 1.3, 0.4, 0.78);
  kit.post(116.6, 0, 0.9, 1.4);
  for (const x of [110.2, 123.4]) kit.box('carpet-lounge', x - 1.9, x + 1.9, 0, 0.008, 6.1, 11.1, 3.2);

  // the podium walls round the hall (outside faces), up to the tower
  kit.box('limestone', B.x0, B.x0 + 0.2, 0, 12, B.z0, B.z1, 2.4);
  kit.box('limestone', B.x0, B.x1, 0, 12, B.z0 - 0.2, B.z0, 2.4);
  kit.box('limestone', B.x0, B.x1, 0, 12, B.z1, B.z1 + 0.2, 2.4);
  // a granite foot, a band at the hall's height, and the wall over the glass that carries the name
  for (const s of [-1, 1] as const) {
    const [za, zb] = s < 0 ? [B.z0 - 0.28, B.z0 - 0.2] : [B.z1 + 0.2, B.z1 + 0.28];
    kit.box('granite', B.x0, B.x1, 0, 0.9, za, zb);
    kit.box('limestone', B.x0 - 0.1, B.x1 + 0.1, 6.5, 6.85, s < 0 ? za - 0.2 : za, s < 0 ? zb : zb + 0.2);
    // tall niches with a lantern in each, down the lots' sides
    for (let x = B.x0 + 3.2; x < B.x1 - 1; x += 4.6) {
      kit.box('brass', x - 0.09, x + 0.09, 2.6, 3.3, s < 0 ? za - 0.16 : za, s < 0 ? zb : zb + 0.16);
      kit.light(hdr('#ffc98a', 2.4), x, 2.95, s < 0 ? za - 0.17 : zb + 0.17, 0.1, 0.5, 0.02);
      kit.lamp({ x, y: 2.9, z: s * (B.z1 + 0.6), color: '#ffc080', k: 7, reach: 7, shine: 0.4 });
    }
  }
  skin.box({ of: 'stone', tint: '#e8dac0' }, B.x1 - 0.3, B.x1, 6.8, 12, B.z0, B.z1);
  skin.box({ of: 'plain', tint: '#14100c', rough: 0.3 }, B.x1, B.x1 + 0.035, 7.9, 10.9, -10.6, 10.6);

  // --- porte-cochere, the sidewalk and the drive -----------------------------------------------------
  const C = G.canopy;
  const cy = G.canopyY;
  kit.box('pavers', G.curb.x0, G.curb.x1 - 0.2, -0.1, 0.004, G.curb.z0, G.curb.z1);
  kit.box('curb', G.curb.x1 - 0.2, G.curb.x1, -0.1, 0.02, G.curb.z0, G.curb.z1);
  kit.box('marble-black', C.x0, C.x1, cy, cy + 0.55, C.z0, C.z1, 1.6);
  kit.box('ceiling-light', C.x0 + 0.3, C.x1 - 0.3, cy - 0.01, cy, C.z0 + 0.3, C.z1 - 0.3);
  kit.box('brass', C.x1, C.x1 + 0.04, cy + 0.05, cy + 0.12, C.z0, C.z1);
  kit.box('brass', C.x0, C.x1 + 0.04, cy + 0.05, cy + 0.12, C.z0 - 0.04, C.z0);
  kit.box('brass', C.x0, C.x1 + 0.04, cy + 0.05, cy + 0.12, C.z1, C.z1 + 0.04);
  for (const z of [C.z0 + 0.5, C.z1 - 0.5]) {
    kit.cylinder('marble-black', C.x1 - 0.5, z, 0.3, 0, cy, 20);
    kit.cylinder('brass', C.x1 - 0.5, z, 0.34, 0, 0.3, 20);
    kit.post(C.x1 - 0.5, z, 0.34, cy);
    kit.shadeRound(C.x1 - 0.5, z, 0.34, 1.4);
  }
  // downlights in the canopy's underside, with their pools on the drive
  for (let x = C.x0 + 1.6; x < C.x1 - 0.5; x += 3.2) {
    for (let z = C.z0 + 1.6; z < C.z1 - 0.5; z += 3.2) {
      kit.glow.add(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 16), GLOW.bulb, { x, y: cy - 0.016, z });
      kit.lamp({ x, y: cy - 0.1, z, color: '#ffcf94', k: 26, reach: 10, shine: 0.5 });
    }
  }
  // bronze ribs across its underside, a stepped edge, and a row of bulbs all the way round it
  const bronze = { of: 'plain', tint: '#7a5a2c', rough: 0.35, metal: 0.95 } as const;
  for (let x = C.x0 + 3.2; x < C.x1 - 0.5; x += 3.2) skin.box(bronze, x - 0.06, x + 0.06, cy - 0.1, cy - 0.005, C.z0 + 0.3, C.z1 - 0.3);
  for (let z = C.z0 + 3.2; z < C.z1 - 0.5; z += 3.2) skin.box(bronze, C.x0 + 0.31, C.x1 - 0.31, cy - 0.08, cy - 0.006, z - 0.06, z + 0.06);
  skin.box(bronze, C.x0, C.x1 + 0.12, cy + 0.55, cy + 0.72, C.z0 - 0.12, C.z1 + 0.12);
  skin.box(bronze, C.x1 - 0.3, C.x1, cy - 0.16, cy, C.z0, C.z1);
  for (const [za, zb] of [[C.z0, C.z0 + 0.3], [C.z1 - 0.3, C.z1]] as const) skin.box(bronze, C.x0, C.x1 - 0.3, cy - 0.16, cy, za, zb);
  const bulbs = (x: number, z: number) => kit.light(hdr('#ffd694', 2.6), x, cy + 0.48, z, 0.055, 0.055, 0.055);
  const apart = high ? 0.32 : 0.64;
  for (let z = C.z0 + 0.1; z <= C.z1; z += apart) bulbs(C.x1 + 0.03, z);
  for (let x = C.x0 + 0.2; x < C.x1; x += apart) for (const z of [C.z0 - 0.03, C.z1 + 0.03]) bulbs(x, z);
  // the drive: asphalt, a painted edge and a stop line at the crosswalk to the plaza
  kit.box('asphalt', G.drive.x0, G.drive.x1, -0.1, 0, G.drive.z0, G.drive.z1, 6);
  for (let z = G.walkway.z0; z < G.walkway.z1 - 0.1; z += 0.8) kit.flat('paint-white', G.drive.x0 + 0.3, G.drive.x1 - 0.3, z, z + 0.45, 0.003);
  kit.flat('paint-white', G.drive.x0 + 0.1, G.drive.x0 + 0.22, G.drive.z0 + 0.02, G.drive.z1 - 0.02, 0.003);
  // the valet stand: a lacquered podium with a brass top and a lamp
  const V = VALET_STAND;
  // (its front, the guest's side, faces +z: south along the sidewalk)
  kit.box('lacquer', V.x - 0.42, V.x + 0.42, 0, 1.12, V.z - 0.28, V.z + 0.28);
  kit.box('brass', V.x - 0.46, V.x + 0.46, 1.12, 1.16, V.z - 0.32, V.z + 0.32);
  kit.box('brass', V.x - 0.44, V.x + 0.44, 0, 0.09, V.z - 0.3, V.z + 0.3);
  for (const [a, b, c, d] of [[-0.3, 0.3, 0.2, 0.225], [-0.3, 0.3, 0.875, 0.9], [-0.3, -0.275, 0.225, 0.875], [0.275, 0.3, 0.225, 0.875]] as const) kit.box('brass', V.x + a, V.x + b, c, d, V.z + 0.28, V.z + 0.288);
  // the keys on their hooks behind it, a ledger, a little lamp, a bell
  skin.box({ of: 'plain', tint: '#23160f', rough: 0.4 }, V.x - 0.36, V.x + 0.36, 0.45, 1.02, V.z - 0.285, V.z - 0.28);
  for (let i = 0; i < 18; i++) {
    const [kx, ky] = [V.x - 0.3 + (i % 6) * 0.12, 0.92 - Math.floor(i / 6) * 0.17];
    kit.box('brass', kx - 0.004, kx + 0.004, ky, ky + 0.02, V.z - 0.3, V.z - 0.285);
    if (i % 4 !== 1) skin.box({ of: 'plain', tint: i % 3 ? '#c8c4bc' : '#8a1f22', rough: 0.35, metal: 0.4 }, kx - 0.012, kx + 0.012, ky - 0.07, ky, V.z - 0.296, V.z - 0.288);
  }
  skin.box({ of: 'plain', tint: '#e4dcc8', rough: 0.9 }, V.x - 0.12, V.x + 0.16, 1.16, 1.18, V.z - 0.16, V.z + 0.06);
  skin.box({ of: 'plain', tint: '#4a1a1c', rough: 0.6 }, V.x - 0.13, V.x + 0.17, 1.158, 1.166, V.z - 0.17, V.z + 0.07);
  kit.cylinder('brass', V.x - 0.3, V.z - 0.12, 0.07, 1.16, 1.18, 16);
  kit.cylinder('brass', V.x - 0.3, V.z - 0.12, 0.009, 1.18, 1.48, 8);
  kit.cylinder('brass', V.x - 0.3, V.z - 0.12, 0.1, 1.46, 1.56, 16, 0.05);
  kit.glow.add(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 12), GLOW.bulb, { x: V.x - 0.3, y: 1.458, z: V.z - 0.12 });
  kit.cylinder('chrome', V.x + 0.32, V.z + 0.02, 0.045, 1.16, 1.2, 14, 0.02);
  kit.shade(V.x - 0.44, V.x + 0.44, V.z - 0.3, V.z + 0.3, 1.1);
  kit.light(GLOW.shelf, V.x, 1.02, V.z + 0.29, 0.6, 0.04, 0.01);
  kit.solid(V.x - 0.45, V.x + 0.45, V.z - 0.31, V.z + 0.31, 1.16);
  // big planters along the lobby's glass, either side of the doors
  for (const z of [-7.4, 7.4]) {
    kit.box('granite', 127.95, 129.2, 0, 0.62, z - 1.2, z + 1.2, 1.2);
    kit.box('soil', 128.05, 129.1, 0.62, 0.63, z - 1.1, z + 1.1);
    for (const dz of [-0.55, 0.5]) kit.pieces.put('hedge', { x: 128.58, y: 0.52, z: z + dz, ry: Math.PI / 2, s: [1.05, 0.86, 1.25] });
    kit.shade(127.95, 129.2, z - 1.2, z + 1.2, 0.6);
    kit.solid(127.95, 129.2, z - 1.2, z + 1.2, 1.05);
  }

  // --- the plaza: pavers, hedges, palms, the name on a low stone wall ------------------------------
  const P = G.plaza;
  kit.box('pavers', P.x0, P.x1, -0.1, 0.004, P.z0, P.z1, 3.2);
  for (const side of [-1, 1] as const) {
    const zA = side < 0 ? P.z0 + 0.4 : G.walkway.z1 + 1.2;
    const zB = side < 0 ? G.walkway.z0 - 1.2 : P.z1 - 0.4;
    // a raised bed of hedges and palms each side of the walk
    kit.box('granite', P.x0 + 1.2, P.x1 - 1.4, 0, 0.48, zA, zB, 1.2);
    kit.box('soil', P.x0 + 1.35, P.x1 - 1.55, 0.48, 0.5, zA + 0.15, zB - 0.15);
    const hz = side < 0 ? zA + 0.2 : zB - 0.8;
    for (let x = P.x0 + 1.9; x < P.x1 - 1.9; x += 0.94) kit.pieces.put('hedge', { x, y: 0.42, z: hz + 0.3, ry: Math.round(x * 7) % 2 ? Math.PI : 0, s: [1, 1.15, 1.05] });
    // a coping round the bed, low planting between the palms, lanterns at its ends
    kit.box('curb', P.x0 + 1.14, P.x1 - 1.34, 0.42, 0.49, zA - 0.05, zA + 0.16);
    kit.box('curb', P.x0 + 1.14, P.x1 - 1.34, 0.42, 0.49, zB - 0.16, zB + 0.05);
    kit.box('curb', P.x0 + 1.14, P.x0 + 1.36, 0.42, 0.49, zA + 0.16, zB - 0.16);
    kit.box('curb', P.x1 - 1.56, P.x1 - 1.34, 0.42, 0.49, zA + 0.16, zB - 0.16);
    for (let x = P.x0 + 2; x < P.x1 - 2; x += 1.25) for (let z = zA + 0.7 + (side > 0 ? 0 : 0.9); z < zB - (side > 0 ? 1.2 : 0.4); z += 0.95) kit.pieces.put('hedge', { x: x + ((z * 3) % 0.4), y: 0.44, z, ry: x * 3 + z * 5, s: [0.62, 0.42, 0.8], tint: '#cfe0b0' });
    for (const x of [P.x0 + 1.8, P.x1 - 2.0]) {
      const z = side < 0 ? zB - 0.5 : zA + 0.5;
      kit.pieces.put('lantern', { x, y: 0.46, z, ry: Math.PI / 2 });
      kit.lamp({ x, y: 4.1, z, color: '#ffb870', k: 34, reach: 11, shine: 0.7 });
    }
    // benches with their backs to the beds, bollards along the drive
    for (const x of [P.x0 + 4.2, P.x1 - 4.6]) {
      const z = side < 0 ? zB + 0.42 : zA - 0.42;
      kit.pieces.put('bench', { x, y: 0.001, z, ry: side < 0 ? 0 : Math.PI });
      kit.shade(x - 1.2, x + 1.2, z - 0.33, z + 0.33, 0.8, true);
      kit.solid(x - 1.2, x + 1.2, z - 0.3, z + 0.3, 0.85);
    }
    for (let z = side * 3; Math.abs(z) < 9.4; z += side * 1.55) {
      kit.pieces.put('bollard', { x: P.x0 + 0.35, z });
      kit.post(P.x0 + 0.35, z, 0.12, 0.95);
      kit.shadeRound(P.x0 + 0.35, z, 0.12, 0.9);
    }
    kit.solid(P.x0 + 1.2, P.x1 - 1.4, zA, zB, 1.15);
    for (const x of [P.x0 + 3, P.x0 + 7.4]) kit.prop('palm', x, (zA + zB) / 2 + side * 0.4, 5.2, x * 0.3, 0.5);
  }
  // the monument by the street, facing the traffic
  kit.box('granite', P.x1 - 1.3, P.x1 - 0.5, 0, 0.12, 3.1, 8.7);
  kit.box('marble-black', P.x1 - 1.2, P.x1 - 0.6, 0.12, 1.1, 3.2, 8.6, 1.2);
  kit.box('brass', P.x1 - 1.23, P.x1 - 0.57, 1.1, 1.14, 3.17, 8.63);
  kit.light(hdr('#ffc27a', 2.0), P.x1 - 0.54, 0.14, 5.9, 0.03, 0.02, 5.2);
  kit.lamp({ x: P.x1 - 0.1, y: 1.2, z: 5.9, color: '#ffc27a', k: 2.6, reach: 5, shine: 0.4 });
  kit.box('brass', P.x1 - 0.61, P.x1 - 0.595, 0.12, 0.2, 3.3, 8.5);
  kit.solid(P.x1 - 1.2, P.x1 - 0.6, 3.2, 8.6, 1.1);

  // --- the valet's stacks and the surface lots ----------------------------------------------------------
  const V1 = { x0: 137.8, x1: 150 };
  for (const side of [-1, 1] as const) {
    const zA = side * 9.6;
    const zB = side * 40;
    kit.box('asphalt', V1.x0, V1.x1, -0.1, 0, Math.min(zA, zB), Math.max(zA, zB), 6);
    // stall lines, and the nose-to-nose line down the middle
    for (let k = 0; k <= 10; k++) {
      const z = side * (11.4 + k * STALL.w);
      kit.flat('paint-white', 138.4, 143.4, z - 0.05, z + 0.05, 0.003);
      kit.flat('paint-white', 144.2, 149.2, z - 0.05, z + 0.05, 0.003);
    }
    kit.flat('paint-yellow', 143.72, 143.88, Math.min(side * 11.4, side * 38.4), Math.max(side * 11.4, side * 38.4), 0.003);
    // the surface lot
    const s0 = side * SURFACE.z0;
    const s1 = side * SURFACE.z1;
    kit.box('asphalt', SURFACE.x0, SURFACE.x1, -0.1, 0, Math.min(s0, s1), Math.max(s0, s1), 6);
    for (const a of AISLES) {
      // arrows down each aisle
      for (let x = 106; x < 126; x += 8) kit.flat('paint-white', x, x + 1.6, side * (a.z0 + a.z1) / 2 - 0.08, side * (a.z0 + a.z1) / 2 + 0.08, 0.003);
    }
    for (const row of [17, 28.8, 34, 45.8]) {
      for (let k = 0; k <= 9; k++) {
        const x = 102.8 + k * STALL.w;
        const za = side * row;
        const zb = side * (row + STALL.d);
        kit.flat('paint-white', x - 0.05, x + 0.05, Math.min(za, zb), Math.max(za, zb), 0.003);
      }
    }
    // hedges round the lots' outer edges, a strip of palms along the far end
    kit.box('curb', SURFACE.x0, SURFACE.x1, -0.05, 0.14, side > 0 ? SURFACE.z1 - 0.06 : -SURFACE.z1 - 0.86, side > 0 ? SURFACE.z1 + 0.86 : -SURFACE.z1 + 0.06);
    for (let x = SURFACE.x0 + 0.5; x < SURFACE.x1; x += 0.96) kit.pieces.put('hedge', { x, z: side * (SURFACE.z1 + 0.4), ry: Math.round(x * 5) % 2 ? Math.PI : 0, s: [1.04, 1.4 + 0.12 * Math.sin(x * 3), 1.2] });
    // a strip of walk and trees between the lot and the shops behind it, past the wall
    kit.box('sidewalk', 98.03, 150, -0.1, 0.006, side > 0 ? 57.2 : -62.4, side > 0 ? 62.4 : -57.2);
    for (let x = 104; x < 148; x += 11) kit.pieces.put(x % 2 ? 'tree-b' : 'tree-c', { x: x + 2, z: side * 58.6, ry: x, s: 0.9 });
    // wheel stops at the heads of the rows against the hedge
    for (let k = 0; k < 9; k++) {
      const x = 102.8 + (k + 0.5) * STALL.w;
      kit.box('curb', x - 0.85, x + 0.85, 0, 0.1, side * 50.55 - 0.08, side * 50.55 + 0.08);
    }
    kit.solid(SURFACE.x0, SURFACE.x1, side > 0 ? SURFACE.z1 : -SURFACE.z1 - 0.8, side > 0 ? SURFACE.z1 + 0.8 : -SURFACE.z1, 0.9);
    // lot lights: tall poles with two heads, pools under them
    for (const [x, z] of [
      [108, side * 25.5],
      [121, side * 25.5],
      [108, side * 42.5],
      [121, side * 42.5],
      [143.8, side * 24],
      [143.8, side * 36],
    ] as const) {
      lamp(kit, x, z, 8.5, 2);
    }
  }

  // --- the street and the loop road round the block (v7: streets.ts) ---------------------------------
  const WW = G.walkWest;
  const WE = G.walkEast;
  const cw = G.crosswalk;
  buildStreets(kit);
  // v7: the gun store and the home store at the block's ends
  const stores = buildStores(kit, group, mats, col);
  // traffic signals at the plaza's crosswalk: each on an arm over its lanes and again on the post
  for (const [x, z, face] of [
    [WW.x1 - 0.5, cw.z0 - 0.8, 1],
    [WE.x0 + 0.5, cw.z1 + 0.8, -1],
  ] as const) {
    signalPost(kit, x, z, face);
  }
  // the east side's plaza between the lots, a bench and planters at the lots' corners
  const gap = { x0: WE.x1, x1: 186, z0: -5, z1: 5 };
  kit.box('pavers', gap.x0, gap.x1, -0.1, 0.004, gap.z0, gap.z1, 3.2);
  kit.box('limestone', gap.x1, gap.x1 + 0.6, 0, 4.2, gap.z0, gap.z1, 2.4);
  kit.solid(gap.x1, gap.x1 + 0.6, gap.z0, gap.z1, 4.2);
  // a coping on it, planting along its foot and two lanterns
  kit.box('curb', gap.x1 - 0.12, gap.x1 + 0.72, 4.2, 4.36, gap.z0, gap.z1);
  kit.box('granite', gap.x1 - 0.75, gap.x1, 0, 0.5, gap.z0 + 0.3, gap.z1 - 0.3);
  kit.solid(gap.x1 - 0.75, gap.x1, gap.z0 + 0.3, gap.z1 - 0.3, 0.9);
  for (let z = gap.z0 + 0.8; z < gap.z1 - 0.5; z += 0.93) kit.pieces.put('hedge', { x: gap.x1 - 0.36, y: 0.38, z, ry: Math.PI / 2, s: [1.02, 1.1 + 0.2 * Math.sin(z * 4), 0.95] });
  for (const z of [-2.6, 2.6]) {
    kit.box('brass', gap.x1 - 0.12, gap.x1, 2.5, 3.2, z - 0.09, z + 0.09);
    kit.light(hdr('#ffc98a', 2.4), gap.x1 - 0.13, 2.85, z, 0.02, 0.48, 0.1);
    kit.lamp({ x: gap.x1 - 0.7, y: 2.8, z, color: '#ffc890', k: 9, reach: 8, shine: 0.5 });
  }
  for (const z of [-3.6, 3.6]) {
    kit.pieces.put('pot', { x: 169.2, z, s: [1.1, 0.62, 1.1] });
    kit.shadeRound(169.2, z, 0.55, 0.6);
    kit.prop('plant-b', 169.2, z, 1.4, 0, 0.6);
    kit.post(169.2, z, 0.6, 1.2);
  }

  // --- the city round it all -------------------------------------------------------------------------
  const dressed = dressStreet(kit, high);
  for (const [x0, x1, y0, y1, z0, z1] of dressed.shops.glass) {
    // (its edges let into the frames, not flush with them)
    const [ix, iz] = x1 - x0 > z1 - z0 ? [0.006, 0] : [0, 0.006];
    kit.box('glass', x0 + ix, x1 - ix, y0, y1, z0 + iz, z1 - iz);
  }
  const moon = new THREE.Vector3(0.35, 0.62, -0.7);
  const city = facades(dressed.blocks, quality, { haze: '#2c2530', from: 70, half: 210, glow: 1, lit: 0.36 });
  group.add(city.mesh);
  // ground under all of it, a little below the zone's own
  kit.box('asphalt', 20, 320, -0.4, -0.07, -160, 160);
  // (the walls the walker can't pass are streets.ts's: the outer sidewalks' backs, the lots' ends)
  const beacons = new Beacons(dressed.tops, 17);
  group.add(beacons.points);
  group.add(skyDome('night', moon));

  // --- what moves: the cars, the doors ---------------------------------------------------------------
  const parked = parkedCars(stalls(), mats, col, 0xca75);
  group.add(parked.group);
  // v7: round the loop road, one car a lane (fewer than the street had), and they can hit you
  const traffic = new Traffic(mats, 0x7aff, 1);
  group.add(traffic.group);

  // --- signs: the name over the canopy, VALET on its fascia, CONCIERGE, the monument ------------------
  const atlas = signAtlas([
    { text: 'CASINO SIMULATOR', font: '700 92px Cinzel, Georgia, serif', color: '#ffe2a6', glow: '#ffb35a' },
    { text: 'VALET', font: '600 96px Cinzel, Georgia, serif', color: '#ffe6b8', glow: '#ffb35a' },
    { text: 'CONCIERGE', font: '600 88px Cinzel, Georgia, serif', color: '#f4dca6' },
    { text: 'CASINO SIMULATOR', font: '600 80px Cinzel, Georgia, serif', color: '#e8c68a' },
    // v7.2: the stores' names on their fascias, in their neon's colours
    { text: 'ACE ARMS', font: '700 104px "Barlow Condensed", "Arial Narrow", sans-serif', color: '#ffe0d8', glow: '#ff3a2a' },
    { text: 'MAISON HOME', font: '600 88px Cinzel, Georgia, serif', color: '#e8fff4', glow: '#3affb0' },
    ...SHOP_NAMES,
  ]);
  const signs = signMesh(
    atlas,
    [
      { row: 0, x: B.x1 + 0.05, y: 9.4, z: 0, h: 2.2, ry: Math.PI / 2 },
      { row: 1, x: C.x1 + 0.03, y: cy + 0.28, z: 0, h: 0.44, ry: Math.PI / 2 },
      { row: 2, x: 117, y: 2.7, z: H.z0 + 0.13, h: 0.36, ry: 0 },
      { row: 3, x: P.x1 - 0.595, y: 0.68, z: 5.9, h: 0.5, ry: Math.PI / 2 },
      ...([STORES.guns, STORES.homes] as const).map((st, i) => ({ row: 4 + i, x: st.room.x0 - 0.1, y: st.height + 0.31, z: (st.room.z0 + st.room.z1) / 2, h: 0.42, ry: -Math.PI / 2 })),
      ...dressed.shops.signs.map((g) => ({ ...g, row: g.row + 6 })),
    ],
    1.6,
  );
  group.add(signs);

  // --- build -------------------------------------------------------------------------------------------
  const meshes = kit.batch.build(group, 'ground');
  const glowMeshes = kit.glow.build(group);
  const walls = skin.build(group, 'ground', quality)!;
  group.add(kit.pieces.group);
  const night = new LampLight(
    { x0: 97, x1: 222, z0: -84, z1: 84 },
    [
      { id: 'lobby', x0: H.x0 - 0.5, x1: H.x1, z0: H.z0, z1: H.z1, even: { color: '#ffdfb8', k: 2.6, y: HH } },
      { id: 'jail', ...G.jail, even: { color: '#dfe6f4', k: 0.9, y: 4 } },
      { id: 'garage', ...G.garage, even: { color: '#f4ead8', k: 0.9, y: 4 } },
      ...Object.values(STORES).map((st) => ({ id: st.id, ...st.room, even: { color: st.id === 'guns' ? '#ffd9b0' : '#ffe8cc', k: 3, y: st.height } })),
      ...dressed.shops.regions,
    ],
    high ? 0.5 : 1,
  );
  for (const l of kit.lights) night.add(l);
  night.build();
  /** The pictures and the pieces, fetched the first time anyone comes here. */
  let renderer: THREE.WebGLRenderer | null = null;
  const dress = async (q: Quality) => {
    if (!renderer) return;
    await Promise.all([loadSurfaces(q, renderer), kit.pieces.build(q, 'street')]);
    walls.material = surfaceMaterial(q);
    city.setQuality(q);
  };
  let mirrored: THREE.WebGLRenderTarget | null = null;
  // v8: the hall's furniture, the columns and the lot lights' feet in their soft shadows
  const shadows = kit.shadows();
  if (shadows) group.add(shadows);
  // 1.3: the street lamps, which a car can knock over
  const lamps = new StreetLamps(kit.lamps, mats, col, high);
  group.add(lamps.group);
  const props = new Props(quality);
  group.add(props.group);
  const ready = props.build(kit.props, kit.chandeliers).catch((err) => console.warn('ground props failed', err));

  return {
    id: 'ground',
    group,
    bank,
    seats: kit.seats,
    ready,
    load(r) {
      renderer = r;
      return dress(quality);
    },
    enter() {
      night.use();
      if (mirrored) setSurfaceEnv(mirrored.texture, 1);
    },
    mirror(take) {
      if (mirrored || !high) return;
      mirrored = take(new THREE.Vector3(156, 2.6, -4), 600);
      setSurfaceEnv(mirrored.texture, 1);
      city.setEnv(mirrored.texture, 1);
    },
    /** (the hall and the stores are lit by their own lamps, in the light map with the street's) */
    light() {
      return 'outside';
    },
    ceilingAt(x, z) {
      if (x >= B.x0 && x <= H.x1 && z >= H.z0 && z <= H.z1) return HH;
      if (x >= C.x0 && x <= C.x1 && z >= C.z0 && z <= C.z1) return cy;
      return stores.ceilingAt(x, z);
    },
    update(dt, people, _calm, me, cars, eye) {
      swayTime.value += dt;
      if (eye) {
        night.update(eye);
        kit.pieces.update(eye);
        stores.update(eye);
      }
      doors.update(dt, people);
      for (const d of stores.doors) d.update(dt, people);
      traffic.update(dt, people, me ?? null, cars ?? []);
      lamps.update(dt, cars ?? []);
      beacons.update(dt);
    },
    traffic,
    lamps,
    setQuality(q) {
      void props.setQuality(q);
      void dress(q).catch((err) => console.warn('street assets failed', err));
    },
    dispose() {
      night.dispose();
      city.dispose();
      kit.pieces.clear();
      walls.dispose();
      mirrored?.dispose();
      bank.dispose();
      doors.dispose();
      for (const d of stores.doors) d.dispose();
      stores.dispose();
      parked.dispose();
      traffic.dispose();
      lamps.dispose();
      for (const m of [...meshes.meshes, ...glowMeshes.meshes]) m.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.Material & { map?: THREE.Texture | null; emissiveMap?: THREE.Texture | null };
        if (mat.name?.startsWith('sky-') || mat.name === 'city-signs' || mat.name === 'contact-shadow' || mat.name === 'lift-panels') {
          mat.map?.dispose();
          mat.emissiveMap?.dispose();
          mat.dispose();
          mesh.geometry.dispose();
        }
      });
      group.removeFromParent();
    },
  };
}

/** A lot light: a tapered pole on a concrete foot, `heads` shallow lamps on its cross-arm. */
function lamp(kit: Kit, x: number, z: number, h: number, heads: number): void {
  kit.cylinder('steel', x, z, 0.1, 0.62, h, 10, 0.06);
  kit.cylinder('steel', x, z, 0.17, 0.6, 0.66, 12, 0.16);
  kit.cylinder('concrete', x, z, 0.32, 0, 0.6, 16, 0.3);
  kit.flat('paint-yellow', x - 0.325, x + 0.325, z - 0.325, z + 0.325, 0.004);
  kit.post(x, z, 0.3, h);
  kit.shadeRound(x, z, 0.3, 0.8);
  const span = 1.4;
  kit.box('steel', x - span / 2 - 0.3, x + span / 2 + 0.3, h - 0.08, h, z - 0.04, z + 0.04);
  for (let i = 0; i < heads; i++) {
    const hx = x + (heads === 1 ? 0 : (i / (heads - 1) - 0.5) * span * 1.4);
    kit.box('steel', hx - 0.34, hx + 0.34, h - 0.17, h - 0.08, z - 0.2, z + 0.2);
    kit.box('steel', hx - 0.24, hx + 0.24, h - 0.08, h - 0.03, z - 0.12, z + 0.12);
    kit.light(hdr('#ffe2ba', 2.4), hx, h - 0.175, z, 0.56, 0.01, 0.32);
  }
  kit.lamp({ x, y: h - 0.3, z, color: '#ffd4a0', k: 190, reach: 21, shine: 1 });
}

/** A signal's post by a crosswalk, its arm out over the lanes that stop for it (`face`: which way, along x). */
function signalPost(kit: Kit, x: number, z: number, face: 1 | -1): void {
  const dark = { of: 'plain', tint: '#23262a', rough: 0.5, metal: 0.4 } as const;
  const skin = kit.skin!;
  const arm = 3.6;
  // the traffic nearest this kerb comes from this side of the crosswalk
  const from = face > 0 ? -1 : 1;
  kit.cylinder('steel', x, z, 0.12, 0, 0.35, 12, 0.1);
  kit.cylinder('steel', x, z, 0.085, 0.35, 5.3, 12, 0.07);
  skin.box(dark, Math.min(x, x + face * arm), Math.max(x, x + face * arm), 5.02, 5.12, z - 0.05, z + 0.05);
  kit.post(x, z, 0.12, 3.4);
  kit.shadeRound(x, z, 0.12, 1);
  const ry = from < 0 ? Math.PI : 0;
  const heads = [
    [x + face * (arm - 0.3), 4.35, z + from * 0.08],
    [x + face * 0.02, 2.55, z + from * 0.2],
  ] as const;
  for (const [hx, hy, hz] of heads) {
    kit.pieces.put('signal', { x: hx, y: hy, z: hz, ry });
    // red for the traffic here; the other two lenses dark
    for (const [dy, c] of [[0.84, hdr('#ff2a16', 3.2)], [0.51, new THREE.Color('#2a1c06')], [0.18, new THREE.Color('#06210f')]] as const) {
      kit.glow.add(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 18).rotateX(Math.PI / 2), c, { x: hx, y: hy + dy, z: hz + from * 0.106 });
    }
  }
  kit.lamp({ x: heads[0][0], y: 5, z: heads[0][2] + from * 0.8, color: '#ff3018', k: 5, reach: 7, shine: 2.2 });
  // the walking man for the crosswalk, lit, and the button under it
  const bx = x + face * 0.14;
  skin.box(dark, x - 0.16, x + 0.16, 2.02, 2.4, z - from * 0.12 - 0.09, z - from * 0.12 + 0.09);
  const man = hdr('#f0f4ff', 2.4);
  const mz = z - from * 0.215;
  for (const [dx, dy, w, h] of [[0, 0.115, 0.05, 0.05], [0, 0.03, 0.055, 0.1], [-0.035, -0.07, 0.03, 0.11], [0.04, -0.07, 0.03, 0.11], [0.05, 0.045, 0.05, 0.024], [-0.05, 0.03, 0.05, 0.024]] as const) kit.light(man, x + dx, 2.21 + dy, mz, w, h, 0.006);
  skin.box({ of: 'plain', tint: '#c8a020', rough: 0.4 }, bx - 0.05, bx + 0.05, 0.98, 1.2, z - 0.06, z + 0.06);
}
