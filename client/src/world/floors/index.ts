// 2.2: the floors to play on, in a piece of code of their own that is fetched once the casino is up:
// the bowling, the mini golf, the pool deck and the kart track. Each builds its zone (city/zone.ts)
// and brings its games (play/index.ts), step by step, so the one you're leaving keeps moving.

import type { Quality } from '../../render/engine3d.ts';
import type { Making } from '../../render/slices.ts';
import type { Mats } from '../materials.ts';
import type { Collider } from '../collision.ts';
import type { ZoneBuild } from '../city/zone.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import { buildLanes } from './lanes/index.ts';
import { buildPool } from './pool/index.ts';
import { buildKarts } from './karts/index.ts';
import { buildGolf } from './golf/index.ts';

export type PlayZone = Exclude<ZoneId, 'casino' | 'ground' | 'roof' | 'home'>;

export function buildFloor(zone: ZoneId, mats: Mats, col: Collider, quality: Quality): Making<ZoneBuild> {
  if (zone === 'lanes') return buildLanes(mats, col, quality);
  if (zone === 'pool') return buildPool(mats, col, quality);
  if (zone === 'karts') return buildKarts(mats, col, quality);
  if (zone === 'golf') return buildGolf(mats, col, quality);
  throw new Error(`no floor "${zone}"`);
}
