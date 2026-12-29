// The Let It Ride table as it stands on the floor: the half-moon table (table/body.ts),
// the dealer's chip rack, the shuffler and the discard holder, and a
// printed felt at floor resolution. The table view lays its own full-resolution felt over it.

import * as THREE from 'three';
import { DEFAULT_PAYTABLE } from '../../../../shared/src/games/letitride/rules.ts';
import type { Quality } from '../../render/engine3d.ts';
import { moonOutline, tableBody } from '../../table/body.ts';
import { discardBox, pairedTray, shufflerBox } from '../../table/fittings.ts';
import { TOP_Y, CENTER_Z, DEALER_Z, RAIL_R, RACK, SHUFFLER, DISCARD, makeFelt } from './layout.ts';

export const FLOOR_FELT = 'lr-floor-felt';

export function tableModel(quality: Quality): THREE.Group {
  const g = new THREE.Group();

  g.add(tableBody('table-half-wide', quality, () => ({ outline: moonOutline(RAIL_R + 0.03, RAIL_R + 0.03, CENTER_Z, DEALER_Z - 0.035), top: TOP_Y, depth: 0.12 })));

  // the dealer's chips in their tray, the shuffler and the clear box for the used cards
  const rack = pairedTray(RACK);
  rack.position.set(RACK.x, TOP_Y, RACK.z);
  const shuffler = shufflerBox(quality);
  shuffler.position.set(SHUFFLER.x, TOP_Y, SHUFFLER.z - 0.016);
  const discard = discardBox(0.085, 0.11, 0.07);
  discard.position.set(DISCARD.x, TOP_Y, DISCARD.z);
  g.add(rack, shuffler, discard);

  const felt = makeFelt(DEFAULT_PAYTABLE, quality === 'high' ? 520 : 320);
  felt.mesh.position.y = TOP_Y + 0.0003;
  felt.mesh.name = FLOOR_FELT;
  g.add(felt.mesh);
  return g;
}
