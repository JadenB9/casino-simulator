// The mini-baccarat table as it stands on the floor: a kidney top in burgundy felt, a padded
// leather rail, a mahogany apron on two reeded drums (table/body.ts), the dealing shoe on the dealer's left, the clear
// discard holder on the dealer's right, a chip rack and a lit limit placard. Everything is built in
// code (nothing CC0 exists at this quality, see ASSETS.md §4.3); textures are small canvases,
// shared by every baccarat table on the floor.

import * as THREE from 'three';
import { tableBody } from '../../table/body.ts';
import { glass } from '../../table/surfaces.ts';
import type { Quality } from '../../render/engine3d.ts';
import { Felt } from '../../table/felt.ts';
import { CHIP_H } from '../../table/chips.ts';
import { dealingShoe, trayOf } from '../../table/fittings.ts';
import { formatMoney } from '../../../../shared/src/money.ts';
import { tableConfig } from '../../../../shared/src/table-configs.ts';
import type { TableConfig } from '../../../../shared/src/engine.ts';
import { repaintable } from '../../table/limit-sign.ts';
import { feltSpec, kidneyGeometry } from './felt.ts';
import { DISCARD, R_RAIL, RACK, RAIL_TUBE, SHOE, TOP_Y, feltOutline } from './layout.ts';

const FONTS = ['600 32px Cinzel', '600 32px "Barlow Condensed"'];

function fontsReady(): boolean {
  return FONTS.every((f) => document.fonts.check(f));
}

/** Load the felt's fonts; call behind the loading screen so the felt is printed in them. */
export async function loadFonts(): Promise<void> {
  await Promise.all(FONTS.map((f) => document.fonts.load(f))).catch(() => {});
}

/** Run `paint` now, and once more when the fonts arrive if they weren't there yet. */
function paintWithFonts(paint: () => void): void {
  paint();
  if (!fontsReady()) void loadFonts().then(paint);
}

// ---------------------------------------------------------------------------------------------
// Shared materials and textures

let feltMat: THREE.MeshStandardMaterial | null = null;
let signTex: THREE.CanvasTexture | null = null;

/** The printed felt for floor tables: one texture for every baccarat table. */
function floorFelt(quality: Quality): THREE.MeshStandardMaterial {
  if (!feltMat) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    feltMat = mat;
    paintWithFonts(() => {
      const f = new Felt(feltSpec(quality === 'high' ? 1100 : 600));
      const painted = f.mesh.material as THREE.MeshStandardMaterial;
      mat.map?.dispose();
      mat.map = painted.map;
      mat.needsUpdate = true;
      f.mesh.geometry.dispose();
    });
  }
  return feltMat;
}

const blackAcrylic = new THREE.MeshStandardMaterial({ color: '#0d0c0d', roughness: 0.22, metalness: 0.1 });
const clearAcrylic = glass();
const cardEdges = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: 0.8 });
const cardBack = new THREE.MeshStandardMaterial({ color: '#8e1f27', roughness: 0.6 });

// ---------------------------------------------------------------------------------------------
// Parts

function top(quality: Quality): THREE.Object3D {
  const g = new THREE.Group();
  const felt = new THREE.Mesh(kidneyGeometry(), floorFelt(quality));
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = TOP_Y;
  felt.name = 'bc-felt-static';
  g.add(felt);

  // the armrest, the top and the two drums under it
  g.add(tableBody('table-baccarat', quality, () => ({ outline: feltOutline(R_RAIL + RAIL_TUBE * 0.7, 64), top: TOP_Y, depth: 0.09 })));
  return g;
}

/** The dealing shoe, its mouth facing the middle of the table. */
function shoe(quality: Quality): THREE.Object3D {
  const g = new THREE.Group();
  const body = dealingShoe(quality, cardBack);
  body.position.x = -0.1;
  body.scale.setScalar(0.94);
  g.add(body);
  g.position.set(SHOE.x, TOP_Y, SHOE.z);
  g.rotation.y = SHOE.yaw;
  g.name = 'bc-shoe';
  return g;
}

/** The clear discard holder; the view grows the stack inside it as cards are dealt. */
function discard(): THREE.Object3D {
  const g = new THREE.Group();
  const w = 0.078;
  const d = 0.104;
  const h = 0.14;
  const t = 0.004;
  for (const [sx, sz, px, pz] of [[w, t, 0, d / 2], [w, t, 0, -d / 2], [t, d, w / 2, 0], [t, d, -w / 2, 0]] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), clearAcrylic);
    wall.position.set(px, h / 2, pz);
    g.add(wall);
  }
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.002, 0.006, d - 0.006), blackAcrylic);
  floor.position.y = 0.003;
  g.add(floor);
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.0635, 1, 0.0889), cardEdges);
  stack.name = 'bc-discard-stack';
  stack.visible = false;
  g.add(stack);
  g.position.set(DISCARD.x, TOP_Y, DISCARD.z);
  g.rotation.y = DISCARD.yaw;
  g.name = 'bc-discard';
  return g;
}

/** Chip rolls lying in the dealer's rack, largest denominations in the middle. */
function rack(): THREE.Object3D {
  const d = RACK.d + 0.004;
  const g = trayOf([500, 2_500, 10_000, 50_000, 100_000, 100_000, 50_000, 10_000, 2_500, 500], { w: RACK.w, d, pitch: (RACK.w - 0.03) / 10, y: 0.0387, count: Math.floor((d - 0.012) / CHIP_H), segments: 24 });
  g.position.set(RACK.x, TOP_Y, RACK.z);
  return g;
}

/** The lit limit placard standing on the felt at the dealer's left, beside the shoe. */
function limitSign(): THREE.Object3D {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.014, 0.05), blackAcrylic);
  base.position.y = 0.007;
  const panel = new THREE.Group();
  panel.position.set(0, 0.012, 0.004);
  panel.rotation.x = -0.32;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.006), blackAcrylic);
  back.position.y = 0.05;
  if (!signTex) {
    const c = document.createElement('canvas');
    c.width = 600;
    c.height = 380;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    signTex = tex;
    paintWithFonts(() => {
      paintSign(c.getContext('2d')!, tableConfig('baccarat', '', 'multi'));
      tex.needsUpdate = true;
    });
  }
  const faceMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.75, roughness: 0.35 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.152, 0.096), faceMat);
  face.position.set(0, 0.05, 0.0032);
  panel.add(back, face);
  g.add(base, panel);
  g.position.set(0.86, TOP_Y, -0.455);
  g.rotation.y = -0.5;
  repaintable(g, faceMat, { width: 600, height: 380, paint: paintSign });
  return g;
}

/** The sign's face for a table at these limits (the floor's shows the Standard table's). */
function paintSign(g: CanvasRenderingContext2D, cfg: TableConfig): void {
  const c = g.canvas;
  const main = cfg.limits.default;
  g.fillStyle = '#120d0b';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = 4;
  g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.textAlign = 'center';
  g.fillStyle = '#f1d59a';
  g.font = '600 64px Cinzel, Georgia, serif';
  g.fillText('BACCARAT', c.width / 2, 100);
  g.fillStyle = '#f4efe4';
  g.font = '600 50px "Barlow Condensed", sans-serif';
  g.fillText(`MIN ${formatMoney(main.min)}   MAX ${formatMoney(main.max)}`, c.width / 2, 185);
  g.fillStyle = '#c9c0ad';
  g.font = '600 32px "Barlow Condensed", sans-serif';
  g.fillText('TIE PAYS 8 TO 1  ·  PAIRS PAY 11 TO 1', c.width / 2, 255);
  g.fillText('5% COMMISSION ON BANKER WINS', c.width / 2, 305);
}

export function buildTable(quality: Quality): THREE.Group {
  const g = new THREE.Group();
  g.name = 'baccarat-table';
  g.add(top(quality), shoe(quality), discard(), rack(), limitSign());
  return g;
}

/** Set how tall the discard pile is (cards are about 0.3 mm thick). */
export function setDiscardHeight(anchor: THREE.Object3D, cards: number): void {
  const stack = anchor.getObjectByName('bc-discard-stack');
  if (!stack) return;
  const h = Math.max(0, cards) * 0.0003;
  stack.visible = h > 0;
  stack.scale.y = Math.max(h, 0.0001);
  stack.position.y = 0.006 + h / 2;
}
