// The Casino War table as it stands on the floor: the half-moon table (table/body.ts),
// the dealer's chip rack, the six-deck shoe on the dealer's left, the discard
// holder on the right, a lit limits sign and the printed felt. Everything is built in code; the
// table view lays its own full-resolution felt and the discard stack over it.

import * as THREE from 'three';
import { glass, plastic } from '../../table/surfaces.ts';
import { formatMoney } from '../../../../shared/src/money.ts';
import { DEFAULT_RULES, DECKS } from '../../../../shared/src/games/war/rules.ts';
import { tableConfig } from '../../../../shared/src/table-configs.ts';
import type { TableConfig } from '../../../../shared/src/engine.ts';
import { repaintable } from '../../table/limit-sign.ts';
import type { Quality } from '../../render/engine3d.ts';
import { moonOutline, tableBody } from '../../table/body.ts';
import { CARD_H, CARD_W } from '../../table/cards.ts';
import { dealingShoe, pairedTray } from '../../table/fittings.ts';
import { TOP_Y, CENTER_Z, DEALER_Z, RAIL_R, RACK, SHOE, DISCARD, makeFelt } from './layout.ts';
import { ONCE } from '../../render/paint.ts';

export const FLOOR_FELT = 'wr-floor-felt';

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', ONCE)!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let shared: {
  brass: THREE.Material;
  smoke: THREE.Material;
  acrylic: THREE.Material;
  back: THREE.Material;
  edge: THREE.Material;
} | null = null;

function materials() {
  if (shared) return shared;
  // the house card back: a fine red lattice inside a white border, as on the shoe's top card
  const back = canvasTexture(128, 180, (g) => {
    g.fillStyle = '#f4efe6';
    g.fillRect(0, 0, 128, 180);
    g.fillStyle = '#9d1b22';
    g.fillRect(8, 8, 112, 164);
    g.strokeStyle = 'rgba(244,239,230,0.55)';
    g.lineWidth = 1.4;
    for (let i = -180; i < 180; i += 9) {
      g.beginPath();
      g.moveTo(8 + i, 8);
      g.lineTo(8 + i + 164, 172);
      g.moveTo(120 - i, 8);
      g.lineTo(120 - i - 164, 172);
      g.stroke();
    }
  });
  shared = {
    brass: new THREE.MeshStandardMaterial({ color: '#b8904a', metalness: 0.85, roughness: 0.32 }),
    smoke: plastic('#16110e', 0.24),
    acrylic: glass({ opacity: 0.28 }),
    back: new THREE.MeshStandardMaterial({ map: back, roughness: 0.6 }),
    edge: new THREE.MeshStandardMaterial({ color: '#ece6d8', roughness: 0.8 }),
  };
  return shared;
}

function rack(): THREE.Group {
  const g = pairedTray(RACK);
  g.position.set(RACK.x, TOP_Y, RACK.z);
  return g;
}

/** A six-deck shoe, its cards sloping down to the mouth, the top card showing. */
function shoe(m: ReturnType<typeof materials>, quality: Quality): THREE.Group {
  const g = new THREE.Group();
  const body = dealingShoe(quality, m.back);
  body.position.x = -0.03;
  g.add(body);
  g.position.copy(SHOE.pos);
  g.rotation.y = SHOE.yaw;
  return g;
}

function discardHolder(m: ReturnType<typeof materials>): THREE.Group {
  const g = new THREE.Group();
  const w = 0.078;
  const d = 0.102;
  const h = 0.11;
  const t = 0.003;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m.acrylic);
  base.position.y = t / 2;
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), m.acrylic);
  back.position.set(0, h / 2, -d / 2);
  const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), m.acrylic);
  left.position.set(-w / 2, h / 2, 0);
  const right = left.clone();
  right.position.x = w / 2;
  const front = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.35, t), m.acrylic);
  front.position.set(0, (h * 0.35) / 2, d / 2);
  g.add(base, back, left, right, front);
  g.position.set(DISCARD.x, TOP_Y, DISCARD.z);
  return g;
}

let signTexture: THREE.CanvasTexture | null = null;

/** The sign's face for a table at these limits (the floor's shows the Standard table's). */
function paintSign(g: CanvasRenderingContext2D, cfg: TableConfig): void {
  const bet = cfg.limits.bet ?? cfg.limits.default;
  const tie = cfg.limits.tie ?? cfg.limits.default;
  g.fillStyle = '#0d0a08';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = 'rgba(216,176,106,0.8)';
  g.lineWidth = 4;
  g.strokeRect(10, 10, 492, 300);
  g.textAlign = 'center';
  g.fillStyle = '#f1d59a';
  g.font = '600 46px Cinzel, Georgia, serif';
  g.fillText('CASINO WAR', 256, 76);
  g.fillStyle = '#fff4dc';
  g.font = '600 74px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(`${formatMoney(bet.min)} – ${formatMoney(bet.max)}`, 256, 162);
  g.fillStyle = '#d8b06a';
  g.font = '600 25px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(`${DECKS} DECKS · TIE BET ${formatMoney(tie.min)} – ${formatMoney(tie.max)}`, 256, 218);
  g.fillText(`TIE PAYS ${DEFAULT_RULES.tiePays} TO 1 · SURRENDER OR GO TO WAR`, 256, 252);
  g.fillText(`A TIE IN THE WAR PAYS THE RAISE ${DEFAULT_RULES.warTiePays} TO 1`, 256, 286);
}

/** The lit limits sign on the dealer's right, painted from the table's own config. */
function limitSign(m: ReturnType<typeof materials>): THREE.Group {
  if (!signTexture) signTexture = canvasTexture(512, 320, (g) => paintSign(g, tableConfig('war', '', 'multi')));
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 12), m.brass);
  post.position.y = 0.1;
  const face = new THREE.MeshStandardMaterial({ map: signTexture, emissive: '#ffffff', emissiveMap: signTexture, emissiveIntensity: 0.85, roughness: 0.4 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.125, 0.016), [m.smoke, m.smoke, m.smoke, m.smoke, face, m.smoke]);
  panel.position.y = 0.23;
  panel.rotation.x = -0.1;
  g.add(post, panel);
  g.position.set(-0.66, TOP_Y, DEALER_Z - 0.02);
  g.rotation.y = 0.36;
  repaintable(g, face, { width: 512, height: 320, paint: paintSign });
  return g;
}

export function tableModel(quality: Quality): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  g.name = 'war-table';

  g.add(tableBody('table-half', quality, () => ({ outline: moonOutline(RAIL_R + 0.03, RAIL_R + 0.03, CENTER_Z, DEALER_Z - 0.035), top: TOP_Y, depth: 0.12 })));

  g.add(rack(), shoe(m, quality), discardHolder(m), limitSign(m));

  const felt = makeFelt(DEFAULT_RULES, quality === 'high' ? 520 : 320);
  felt.mesh.position.y = TOP_Y + 0.0003;
  felt.mesh.name = FLOOR_FELT;
  g.add(felt.mesh);
  return g;
}

/** Face-down cards in the discard holder, as tall as `count` cards. */
export function discardStack(): { mesh: THREE.Mesh; set(count: number): void } {
  const m = materials();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 1, CARD_H), [m.edge, m.edge, m.back, m.edge, m.edge, m.edge]);
  mesh.position.copy(DISCARD);
  return {
    mesh,
    set(count: number) {
      const h = Math.max(0.0001, count * 0.00032);
      mesh.visible = count > 0;
      mesh.scale.y = h;
      mesh.position.y = DISCARD.y + h / 2;
    },
  };
}
