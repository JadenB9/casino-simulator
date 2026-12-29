// The blackjack table as it stands on the floor: the half-moon table (table/body.ts),
// the printed felt, the dealer's chip rack, the shoe on the dealer's left, the
// continuous shuffling machine on the dealer's right (the dealer feeds each round's cards into it,
// and it keeps the shoe topped up with shuffled decks) and a lit limit sign. Everything is built in code (there
// is no CC0 casino table good enough to use), with small canvas textures shared by every table.

import * as THREE from 'three';
import { glass, plastic } from '../../table/surfaces.ts';
import type { Quality } from '../../render/engine3d.ts';
import { moonOutline, tableBody } from '../../table/body.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { formatMoney } from '../../../../shared/src/money.ts';
import { dealingShoe, trayOf } from '../../table/fittings.ts';
import { tableConfig } from '../../../../shared/src/table-configs.ts';
import type { TableConfig } from '../../../../shared/src/engine.ts';
import { repaintable } from '../../table/limit-sign.ts';
import { DECKS } from '../../../../shared/src/games/blackjack/rules.ts';
import { BODY_RX, BODY_RZ, DEALER_Z, DISCARD, RACK, SHOE, TOP_Y } from './layout.ts';
import { feltGeometry, floorFeltMaterial } from './felt.ts';
import { ONCE } from '../../render/paint.ts';

let shared: {
  brass: THREE.Material;
  acrylic: THREE.Material;
  smoke: THREE.Material;
  rackBody: THREE.Material;
  cardBack: THREE.Material;
} | null = null;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', ONCE)!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function cardBackTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 180, (g) => {
    g.fillStyle = '#f3efe6';
    g.fillRect(0, 0, 128, 180);
    g.fillStyle = '#9b1b22';
    g.fillRect(8, 8, 112, 164);
    g.strokeStyle = 'rgba(243,239,230,0.45)';
    g.lineWidth = 1.5;
    for (let i = -180; i < 180; i += 10) {
      g.beginPath();
      g.moveTo(8 + i, 8);
      g.lineTo(8 + i + 164, 172);
      g.moveTo(120 - i, 8);
      g.lineTo(120 - i - 164, 172);
      g.stroke();
    }
  });
}

function materials() {
  if (shared) return shared;
  shared = {
    brass: new THREE.MeshStandardMaterial({ color: '#b8904a', metalness: 0.85, roughness: 0.32 }),
    acrylic: glass({ opacity: 0.28 }),
    smoke: plastic('#16110e', 0.24),
    rackBody: new THREE.MeshStandardMaterial({ color: '#1b1411', roughness: 0.5 }),
    cardBack: new THREE.MeshStandardMaterial({ map: cardBackTexture(), roughness: 0.6 }),
  };
  return shared;
}

function tableTop(quality: Quality): THREE.Object3D {
  const g = tableBody('table-blackjack', quality, () => ({ outline: moonOutline(BODY_RX, BODY_RZ, DEALER_Z, DEALER_Z - 0.06), top: TOP_Y, depth: 0.07 }));
  const felt = new THREE.Mesh(feltGeometry(), floorFeltMaterial());
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = TOP_Y;
  g.add(felt);
  return g;
}

function chipRack(): THREE.Object3D {
  const g = trayOf([100_000, 50_000, 10_000, 10_000, 2_500, 2_500, 2_500, 500, 500, 100], { w: 0.64, d: 0.11, pitch: 0.0628, y: 0.03, count: 29 });
  g.position.set(0, TOP_Y, RACK.z);
  return g;
}

function shoe(m: ReturnType<typeof materials>, quality: Quality): THREE.Object3D {
  const g = new THREE.Group();
  const body = dealingShoe(quality, m.cardBack);
  body.position.x = -0.03;
  g.add(body);
  g.position.copy(SHOE.pos);
  g.rotation.y = SHOE.yaw;
  return g;
}

let csmFace: THREE.CanvasTexture | null = null;

/**
 * A continuous shuffling machine where a discard holder would be: a charcoal cabinet with a brushed
 * steel top, the loading tray the dealer drops each round's cards into (a steel rim round a dark
 * well, the last card lying in it), and an amber readout on the face toward the players. The
 * readout's texture is shared by every table.
 */
function shuffler(m: ReturnType<typeof materials>): THREE.Object3D {
  const g = new THREE.Group();
  const w = 0.13;
  const d = 0.15;
  const h = 0.066;
  const cabinet = new THREE.MeshStandardMaterial({ color: '#26262a', roughness: 0.5, metalness: 0.25 });
  const steel = new THREE.MeshStandardMaterial({ color: '#a4a7ac', roughness: 0.3, metalness: 0.85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cabinet);
  body.position.y = h / 2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, d), steel);
  top.position.y = h + 0.002;
  // the loading tray: a dark well framed by a raised steel rim, a card lying in it
  const tw = 0.074;
  const td = 0.1;
  const tz = -0.014;
  const well = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.002, td), m.rackBody);
  well.position.set(0, h + 0.005, tz);
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.063, 0.0015, 0.088), m.cardBack);
  card.position.set(0, h + 0.0068, tz);
  // the rim's four sides as one mesh
  const rail = (rw: number, rd: number, x: number, z: number) => new THREE.BoxGeometry(rw, 0.009, rd).translate(x, h + 0.0085, z);
  const rim = new THREE.Mesh(
    mergeGeometries([
      rail(tw + 0.012, 0.006, 0, tz - td / 2 - 0.003),
      rail(tw + 0.012, 0.006, 0, tz + td / 2 + 0.003),
      rail(0.006, td, -tw / 2 - 0.003, tz),
      rail(0.006, td, tw / 2 + 0.003, tz),
    ])!,
    steel,
  );
  g.add(body, top, well, card, rim);
  if (!csmFace) {
    csmFace = canvasTexture(256, 64, (c) => {
      c.fillStyle = '#0a0806';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#ffae3d';
      c.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif';
      c.textAlign = 'center';
      c.fillText('6 DECKS  ·  SHUFFLED', 128, 44);
    });
  }
  const glow = new THREE.MeshStandardMaterial({ map: csmFace, emissive: '#ffffff', emissiveMap: csmFace, emissiveIntensity: 0.8, roughness: 0.3 });
  const readout = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.023), glow);
  readout.position.set(0, h * 0.6, d / 2 + 0.0008);
  g.add(readout);
  g.position.copy(DISCARD);
  return g;
}

let signTexture: THREE.CanvasTexture | null = null;

/** The sign's face for a table at these limits (the floor's shows the Standard table's). */
function paintSign(g: CanvasRenderingContext2D, cfg: TableConfig): void {
  const lim = cfg.limits.default;
  g.fillStyle = '#0d0a08';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = 'rgba(216,176,106,0.8)';
  g.lineWidth = 4;
  g.strokeRect(10, 10, 492, 300);
  g.textAlign = 'center';
  g.fillStyle = '#f1d59a';
  g.font = '600 46px Cinzel, Georgia, serif';
  g.fillText('BLACKJACK', 256, 76);
  g.fillStyle = '#fff4dc';
  g.font = '600 74px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(`${formatMoney(lim.min)} – ${formatMoney(lim.max)}`, 256, 162);
  g.fillStyle = '#d8b06a';
  g.font = '600 25px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(`${DECKS} DECKS · DOUBLE AFTER SPLIT · SPLIT TO 4 HANDS`, 256, 218);
  g.fillText('LATE SURRENDER · DEALER STANDS ON ALL 17s', 256, 252);
  g.fillText('BLACKJACK PAYS 3 TO 2', 256, 286);
}

function limitSign(m: ReturnType<typeof materials>): THREE.Object3D {
  if (!signTexture) signTexture = canvasTexture(512, 320, (g) => paintSign(g, tableConfig('blackjack', '', 'multi')));
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 12), m.brass);
  post.position.y = 0.1;
  const face = new THREE.MeshStandardMaterial({ map: signTexture, emissive: '#ffffff', emissiveMap: signTexture, emissiveIntensity: 0.85, roughness: 0.4 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.125, 0.016), [m.smoke, m.smoke, m.smoke, m.smoke, face, m.smoke]);
  panel.position.y = 0.23;
  panel.rotation.x = -0.1;
  g.add(post, panel);
  g.position.set(-0.84, TOP_Y, DEALER_Z - 0.035);
  g.rotation.y = 0.42;
  repaintable(g, face, { width: 512, height: 320, paint: paintSign });
  return g;
}

export function tableModel(quality: Quality): THREE.Group {
  const m = materials();
  const g = new THREE.Group();
  g.name = 'blackjack-table';
  g.add(tableTop(quality), chipRack(), shoe(m, quality), shuffler(m), limitSign(m));
  return g;
}
