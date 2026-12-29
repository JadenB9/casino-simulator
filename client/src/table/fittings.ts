// What a dealer has in front of them: the chip tray with a groove for each roll, the dealing shoe and
// the shuffler. The shoe and the shuffler are the furniture pack's (scripts/furniture/goods.mjs), with
// plain blocks where the pack isn't there; the tray is cut here to each table's own rolls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHIPS } from '../../../shared/src/money.ts';
import type { Quality } from '../render/engine3d.ts';
import { pieceGroup } from '../world/pieces.ts';
import { CHIP_H, CHIP_R, chipRoll } from './chips.ts';
import { glass, plastic } from './surfaces.ts';

export interface TraySpec {
  /** Outside, across and front to back. */
  w: number;
  d: number;
  /** Each roll's middle across the tray, and how high its axis lies over the table. */
  xs: readonly number[];
  y: number;
}

let trayMat: { body: THREE.Material; trim: THREE.Material } | null = null;

/** A tray for rolls of chips lying front to back, standing on the origin: black, grooved, a steel rail round its edge. */
export function chipTray({ w, d, xs, y }: TraySpec): THREE.Group {
  if (!trayMat) {
    trayMat = { body: plastic('#17120f', 0.32), trim: new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.28, metalness: 0.95 }) };
    for (const m of Object.values(trayMat)) m.userData.shared = true;
  }
  const R = CHIP_R + 0.0012;
  const wall = 0.005;
  // the grooves' lands stand a little below the rolls' middles, so each chip can be picked out by its sides
  const top = Math.max(0.008, y - 0.18 * R);
  const height = (x: number) => {
    let h = top;
    for (const c of xs) {
      const dx = Math.abs(x - c);
      if (dx < R) h = Math.min(h, y - Math.sqrt(R * R - dx * dx));
    }
    return Math.max(0.0028, h);
  };
  // a cut across the grooves: close together where they're steep
  const cuts = new Set<number>([-w / 2 + wall, w / 2 - wall]);
  const steep = Math.sqrt(Math.max(0, R * R - (y - top) ** 2));
  for (const c of xs) for (const k of [-1, -0.97, -0.88, -0.7, -0.45, -0.15, 0.15, 0.45, 0.7, 0.88, 0.97, 1]) cuts.add(c + k * steep);
  const line = [...cuts].filter((x) => Math.abs(x) <= w / 2 - wall + 1e-9).sort((a, b) => a - b);
  const pos: number[] = [];
  const [z0, z1] = [-d / 2 + wall, d / 2 - wall];
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    if (b - a < 1e-6) continue;
    const [ha, hb] = [height(a), height(b)];
    pos.push(a, ha, z1, b, hb, z1, b, hb, z0, a, ha, z1, b, hb, z0, a, ha, z0);
  }
  const floor = new THREE.BufferGeometry();
  floor.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  floor.computeVertexNormals();
  const rim = top + 0.004;
  const bar = (sx: number, sy: number, sz: number, x: number, yy: number, z: number) => {
    const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, yy, z).toNonIndexed();
    g.deleteAttribute('uv');
    return g;
  };
  const ends = (sx: number, sy: number, sz: number, yy: number, inset: number) => [
    ...[-1, 1].map((e) => bar(sx, sy, sz, 0, yy, e * (d / 2 - inset))),
    ...[-1, 1].map((e) => bar(sz, sy, d - 2 * inset + sz, e * (w / 2 - inset), yy, 0)),
  ];
  const g = new THREE.Group();
  g.name = 'chip-tray';
  g.add(
    new THREE.Mesh(mergeGeometries([floor, ...ends(w, rim, wall, rim / 2, wall / 2)])!, trayMat.body),
    // (the rail stands on the walls, a hair wider than they are)
    new THREE.Mesh(mergeGeometries(ends(w + 0.002, 0.0026, wall + 0.0016, rim + 0.0014, wall / 2))!, trayMat.trim),
  );
  return g;
}

/** A tray with its rolls in it, `values` across from the left: the axis `y` up, `count` chips a roll. */
export function trayOf(values: readonly number[], spec: { w: number; d: number; pitch: number; y: number; count: number; segments?: number }): THREE.Group {
  const xs = values.map((_, i) => (i - (values.length - 1) / 2) * spec.pitch);
  const g = chipTray({ w: spec.w, d: spec.d, xs, y: spec.y });
  values.forEach((value, i) => {
    const roll = chipRoll(CHIPS.find((c) => c.value === value)!, spec.count, spec.segments);
    roll.rotation.x = Math.PI / 2;
    roll.position.set(xs[i]!, spec.y, 0);
    g.add(roll);
  });
  return g;
}

/** The half-moon tables' tray: two rolls of each of the seven colours, the lowest at the dealer's right. */
export function pairedTray(rack: { w: number; d: number }): THREE.Group {
  const values = CHIPS.filter((c) => !c.payoutOnly).slice(0, 7).flatMap((c) => [c.value, c.value]);
  return trayOf(values, { w: rack.w + 0.024, d: rack.d + 0.014, pitch: rack.w / values.length, y: 0.002 + CHIP_R * 0.55, count: Math.round((rack.d * 0.8) / CHIP_H) });
}

let card: THREE.BufferGeometry | null = null;

/** The dealing shoe, its mouth at the origin facing -x, the next card lying face down on its slope. */
export function dealingShoe(quality: Quality, back: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const made = pieceGroup('card-shoe', quality);
  if (made) g.add(made);
  else {
    const s = new THREE.Shape([[0, 0], [0.24, 0], [0.24, 0.1], [0.06, 0.078], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)));
    g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.104, bevelEnabled: false }).translate(0, 0, -0.052), plastic('#16110e', 0.24)));
  }
  // (a card is as long as the shoe is wide inside, and lies just under its cheeks)
  card ??= new THREE.BoxGeometry(0.0635, 0.0016, 0.0868);
  card.userData.shared = true;
  const next = new THREE.Mesh(card, back);
  next.rotation.z = Math.atan2(0.046, 0.047);
  next.position.set(0.03, made ? 0.0525 : 0.057, 0);
  g.add(next);
  return g;
}

let steel: THREE.Material | null = null;

/** The table-top shuffler, its foot at the origin and its tray toward the players. */
export function shufflerBox(quality: Quality): THREE.Object3D {
  const made = pieceGroup('shuffler', quality);
  if (made) return made;
  steel ??= new THREE.MeshStandardMaterial({ color: '#2c2d31', roughness: 0.5, metalness: 0.25 });
  return new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.09, 0.12).translate(0, 0.045, 0), steel);
}

/** A clear holder for the used cards, `w` by `d` and `h` tall, open at its top and cut away in front. */
export function discardBox(w: number, d: number, h: number): THREE.Mesh {
  const t = 0.003;
  const wall = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  return new THREE.Mesh(
    mergeGeometries([
      wall(w, t, d, 0, t / 2 + 0.0005, 0),
      wall(w, h, t, 0, h / 2, -d / 2 + t / 2),
      wall(t, h, d - t, -w / 2 + t / 2, h / 2, t / 2),
      wall(t, h, d - t, w / 2 - t / 2, h / 2, t / 2),
      wall(w - t * 2, h * 0.34, t, 0, h * 0.17, d / 2 - t / 2),
    ])!,
    glass({ opacity: 0.3 }),
  );
}
