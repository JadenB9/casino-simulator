// Casino chips, drawn in code: the body colour, six edge spots that run over the rim, a printed
// ring and the inlay with the value large in the middle. One face and one side texture per
// denomination, and one set of materials, shared by every chip of that value at every table. A
// pile draws each denomination's chips as one instanced mesh (a chip was a mesh of its own, three
// draws apiece), stacked by hand: a hair off true and turned every which way, with a soft shadow
// on the felt under it.

import * as THREE from 'three';
import { CHIPS, chipPile, type ChipSpec, type Cents } from '../../../shared/src/money.ts';
import { tween, ease } from './tween.ts';
import { GroundShadow, shadowPlane, softRect, type ShadowShape } from './shadow.ts';
import { calm } from '../app/comfort.ts';
import { savedQuality } from '../render/engine3d.ts';
import { ONCE } from '../render/paint.ts';

export const CHIP_R = 0.0197; // 39 mm across, the standard casino chip
export const CHIP_H = 0.0033;
const MAX_STACK = 20;
/** And four columns to a pile, which is as many as stand clear of each other. */
const MAX_CHIPS = 4 * MAX_STACK;
const high = savedQuality() === 'high';
/** Dyed clay gives back less light than the screen's colours do: their hues hold under the lamp. */
const CLAY = high ? '#cfcfcf' : '#ffffff';

const faceCache = new Map<number, THREE.CanvasTexture>();
const sideCache = new Map<number, THREE.CanvasTexture>();

/**
 * The colour a chip prints its value in on its cream inlay: its own body colour, or for a light chip
 * (the white $1, the yellow $1,000, the grey $5,000) its dark ink, which a light colour on cream
 * wasn't readable against.
 */
function inkOf(spec: ChipSpec): string {
  const c = new THREE.Color(spec.body);
  const light = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return light > 0.25 ? spec.ink : spec.body;
}

/**
 * A chip's face, `size` px square: the body, six edge spots (curved to the rim, as the inserts are
 * cut), a ring of fine printed dashes, the inlay with a keyline and the value, and a soft sheen
 * that reads as the chip's gloss whichever way it's turned. `lit` leaves the sheen to the table's
 * lamps (High's chips) and gives the clay its grain instead.
 */
export function chipFaceCanvas(spec: ChipSpec, size = 256, lit = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', ONCE)!;
  const r = size / 2;
  g.translate(r, r);
  g.fillStyle = spec.body;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  // edge spots: six inserts, cut to the rim
  g.fillStyle = spec.spots;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const half = 0.2;
    g.beginPath();
    g.arc(0, 0, r, a - half, a + half);
    g.arc(0, 0, r * 0.78, a + half * 0.92, a - half * 0.92, true);
    g.closePath();
    g.fill();
  }
  // the printed ring between the spots and the inlay: fine dashes in the spots' colour
  g.strokeStyle = spec.spots;
  g.globalAlpha = 0.85;
  g.lineWidth = r * 0.035;
  g.setLineDash([r * 0.05, r * 0.06]);
  g.beginPath();
  g.arc(0, 0, r * 0.71, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
  // the inlay: a cream label with its edge, and a keyline in the value's colour
  g.fillStyle = 'rgba(250, 246, 238, 0.96)';
  g.beginPath();
  g.arc(0, 0, r * 0.6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  g.lineWidth = r * 0.025;
  g.stroke();
  g.strokeStyle = inkOf(spec);
  g.lineWidth = r * 0.045;
  g.beginPath();
  g.arc(0, 0, r * 0.51, 0, Math.PI * 2);
  g.stroke();
  // the value, as large as the inlay takes
  g.fillStyle = inkOf(spec);
  const n = spec.label.length;
  g.font = `600 ${Math.round(r * (n > 4 ? 0.34 : n > 3 ? 0.4 : n > 2 ? 0.48 : 0.56))}px "Barlow Condensed", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(spec.label, 0, r * 0.03);
  if (lit) {
    clay(g, size, size, 9);
    return c;
  }
  // the gloss: lighter in the middle, a touch darker toward the rim (the same at any turn)
  const sheen = g.createRadialGradient(0, -r * 0.1, r * 0.1, 0, 0, r);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  sheen.addColorStop(0.7, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  g.fillStyle = sheen;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  return c;
}

/** Clay and mineral: a fine speckle, and a little grime in it. Drawn from the canvas's top left. */
function clay(g: CanvasRenderingContext2D, w: number, h: number, depth: number): void {
  let seed = 0x5eed;
  // (whole numbers only: there are millions of these, and it was a tenth of the loading time)
  const rnd = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (rnd() + rnd() - 1) * depth - (rnd() < 0.012 ? depth * 1.6 : 0);
    d[i] = d[i]! + n;
    d[i + 1] = d[i + 1]! + n;
    d[i + 2] = d[i + 2]! + n;
  }
  g.putImageData(img, 0, 0);
}

/**
 * A chip's edge, all the way round: the body with the six spots across it, and darker along both
 * rims, so the chips of a pile read one from the next.
 */
export function chipSideCanvas(spec: ChipSpec, lit = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const W = lit ? 768 : 256;
  const H = lit ? 32 : 16;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', ONCE)!;
  g.fillStyle = spec.body;
  g.fillRect(0, 0, W, H);
  g.fillStyle = spec.spots;
  for (let i = 0; i < 6; i++) g.fillRect((i * (256 / 6) + 8) * (W / 256), 0, W / 18, H);
  if (lit) {
    // the rounded rims are real there: only the clay's grain, and the dirt chips pick up by hand
    clay(g, W, H, 12);
    const worn = g.createLinearGradient(0, 0, 0, H);
    worn.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
    worn.addColorStop(0.16, 'rgba(0, 0, 0, 0)');
    worn.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
    worn.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
    g.fillStyle = worn;
    g.fillRect(0, 0, W, H);
    return c;
  }
  // rounded over at the rims: darker at the top and bottom, a little lighter along the middle
  const shade = g.createLinearGradient(0, 0, 0, 16);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
  shade.addColorStop(0.2, 'rgba(0, 0, 0, 0.05)');
  shade.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
  shade.addColorStop(0.8, 'rgba(0, 0, 0, 0.05)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 256, 16);
  return c;
}

function faceTexture(spec: ChipSpec): THREE.CanvasTexture {
  let t = faceCache.get(spec.value);
  if (!t) {
    t = new THREE.CanvasTexture(chipFaceCanvas(spec, high ? 384 : 256, high));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.userData.shared = true;
    faceCache.set(spec.value, t);
  }
  return t;
}

function sideTexture(spec: ChipSpec): THREE.CanvasTexture {
  let t = sideCache.get(spec.value);
  if (!t) {
    t = new THREE.CanvasTexture(chipSideCanvas(spec, high));
    t.anisotropy = 8;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.userData.shared = true;
    sideCache.set(spec.value, t);
  }
  return t;
}

/**
 * A chip: the edge, then both faces in one group (two draws a pile per denomination, not three).
 * High's is moulded: the rims rounded over, the label sunk a hair into the face, so a pile's edges
 * catch the lamp chip by chip. Low's is a plain disc. Every table's chips are cut from it
 * (`chipShape`), at a chip's own height or a lower pile's.
 */
export function chipShape(moulded = high, around = 40): THREE.BufferGeometry {
  if (!moulded) {
    const g = new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, around);
    // CylinderGeometry lays its index out edge first, then the top and bottom caps
    const [side, top, bottom] = g.groups;
    g.clearGroups();
    g.addGroup(side!.start, side!.count, 0);
    g.addGroup(top!.start, top!.count + bottom!.count, 1);
    g.userData.shared = true;
    return g;
  }
  const R = CHIP_R;
  const T = CHIP_H / 2;
  const B = 0.00055; // the rim's rounding
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  /** A band of the profile: rings of (radius, height, normal out, normal up), top edge first. */
  const band = (rings: [number, number, number, number][], uvOf: (a: number, i: number, r: number) => [number, number], flip = false) => {
    const first = pos.length / 3;
    rings.forEach(([r, y, nr, ny], i) => {
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * Math.PI * 2;
        pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
        nor.push(Math.sin(a) * nr, ny, Math.cos(a) * nr);
        uv.push(...uvOf(a, i, r));
      }
    });
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < around; k++) {
        const p = first + i * (around + 1) + k;
        const q = p + around + 1;
        if (flip) index.push(p, p + 1, q, q, p + 1, q + 1);
        else index.push(p, q, p + 1, q, q + 1, p + 1);
      }
    }
  };
  const C = Math.SQRT1_2;
  const side: [number, number, number, number][] = [
    [R - B, T, 0, 1],
    [R - B * (1 - C), T - B * (1 - C), C, C],
    [R, T - B, 1, 0],
    [R, -T + B, 1, 0],
    [R - B * (1 - C), -T + B * (1 - C), C, -C],
    [R - B, -T, 0, -1],
  ];
  const v = [1, 0.95, 0.84, 0.16, 0.05, 0];
  band(side, (a, i) => [a / (Math.PI * 2), v[i]!]);
  const sideCount = index.length;
  // the faces as CylinderGeometry maps its caps: u with the sine, v with the cosine
  for (const up of [1, -1]) {
    const S = 0.00018;
    const L = R * 0.605;
    const face: [number, number, number, number][] = [
      [0, up * (T - S), 0, up],
      [L, up * (T - S), 0, up],
      [L, up * (T - S), -0.7, up * 0.7],
      [L + S * 1.6, up * T, -0.7, up * 0.7],
      [L + S * 1.6, up * T, 0, up],
      [R - B, up * T, 0, up],
    ];
    band(face, (a, _i, r) => [(Math.cos(a) * (r / R)) / 2 + 0.5, (Math.sin(a) * (r / R) * up) / 2 + 0.5], up < 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.addGroup(0, sideCount, 0);
  g.addGroup(sideCount, index.length - sideCount, 1);
  g.userData.shared = true;
  return g;
}

const geo = chipShape();
const materials = new Map<number, THREE.Material[]>();

let gloss: THREE.CanvasTexture | null = null;
/** How rough a face is: matt clay round a laminated paper label. The same for every chip. */
function faceRoughness(): THREE.CanvasTexture {
  if (gloss) return gloss;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d', ONCE)!;
  g.fillStyle = 'rgb(0, 148, 0)';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgb(0, 74, 0)';
  g.beginPath();
  g.arc(64, 64, 64 * 0.6, 0, Math.PI * 2);
  g.fill();
  gloss = new THREE.CanvasTexture(c);
  gloss.userData.shared = true;
  return gloss;
}

/** The edge and the faces of a denomination, made once and shared by every chip of it. */
function chipMaterials(spec: ChipSpec): THREE.Material[] {
  let m = materials.get(spec.value);
  if (!m) {
    const side = new THREE.MeshStandardMaterial({ map: sideTexture(spec), color: CLAY, roughness: high ? 0.56 : 0.42 });
    const top = new THREE.MeshStandardMaterial({ map: faceTexture(spec), color: CLAY, roughness: high ? 0.6 : 0.36 });
    if (high) {
      top.roughnessMap = faceRoughness();
      top.roughness = 1;
    }
    side.userData.shared = top.userData.shared = true;
    m = [side, top];
    materials.set(spec.value, m);
  }
  return m;
}

let pileShadow: ShadowShape | null = null;
/** The soft round shadow under a pile, a chip's width; GroundShadow.radius widens it for more columns. */
function shadowShape(): ShadowShape {
  return (pileShadow ??= {
    geometry: shadowPlane(2 * CHIP_R, 2 * CHIP_R, 0.006),
    alpha: softRect(2 * CHIP_R, 2 * CHIP_R, CHIP_R, 0.006, 32),
    strength: 0.34,
    follow: 'disc',
    under: 0,
  });
}

/** A small, fixed scatter per place in the pile, so a pile looks stacked by hand and the same each time. */
function scatter(i: number): number {
  const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

/** A pile of chips worth `amount`, built largest denomination at the bottom, in columns of 20. */
export class ChipStack extends THREE.Group {
  amount: Cents = 0;
  private readonly shadow = new GroundShadow(this, shadowShape());

  constructor() {
    super();
    this.shadow.radius = 0;
    this.add(this.shadow);
    // a pile taken off the table gives its instances' buffers back (drawn again, three uploads them again)
    this.addEventListener('removed', () => {
      for (const c of this.children) if (c instanceof THREE.InstancedMesh) c.dispose();
    });
  }

  /**
   * Show `amount`. Chips added to a pile that's on the table already drop onto it one after the
   * other and settle (not when calm); anything else is simply there.
   */
  set(amount: Cents): void {
    const more = amount > this.amount && this.amount > 0;
    this.build(amount);
    if (more && this.chips > this.had && this.parent && !calm()) this.drop(this.had);
    this.had = this.chips;
  }

  /** How many chips it shows, and showed before. */
  private chips = 0;
  private had = 0;
  private run = 0;

  /** The chips from the `from`th up fall the last few centimetres, a beat apart. */
  private drop(from: number): void {
    const run = this.run;
    const chips: { mesh: THREE.InstancedMesh; i: number; at: THREE.Matrix4 }[] = [];
    let n = 0;
    for (const mesh of this.children) {
      if (!(mesh instanceof THREE.InstancedMesh)) continue;
      for (let i = 0; i < mesh.count; i++) {
        if (n++ < from) continue;
        const at = new THREE.Matrix4();
        mesh.getMatrixAt(i, at);
        chips.push({ mesh, i, at });
      }
    }
    if (chips.length === 0 || chips.length > 24) return;
    const gap = Math.min(0.5, 2 / chips.length);
    const span = 1 + gap * (chips.length - 1);
    const m = new THREE.Matrix4();
    const place = (t: number) => {
      // (the pile was built again, or taken away, while these fell)
      if (run !== this.run) return;
      chips.forEach(({ mesh, i, at }, k) => {
        const f = Math.max(0, Math.min(1, t * span - k * gap));
        // falls, and bounces once, a tenth as high
        const y = f < 0.7 ? 1 - (f / 0.7) ** 2 : 0.1 * (1 - ((f - 0.85) / 0.15) ** 2);
        mesh.setMatrixAt(i, m.copy(at));
        m.elements[13] = at.elements[13]! + Math.max(0, y) * 0.028;
        mesh.setMatrixAt(i, m);
        mesh.instanceMatrix.needsUpdate = true;
      });
    };
    place(0);
    void tween(150 + 45 * chips.length, place, ease.linear);
  }

  private build(amount: Cents): void {
    this.amount = amount;
    this.run++;
    for (const child of [...this.children]) {
      if (child === this.shadow) continue;
      this.remove(child);
      // a pile's instances are its own (the geometry and materials are shared)
      if (child instanceof THREE.InstancedMesh) child.dispose();
    }
    const stacks = chipPile(amount, MAX_CHIPS);
    let column = 0;
    let height = 0;
    let n = 0;
    let reach = 0;
    for (const { chip, count } of stacks) {
      const mesh = new THREE.InstancedMesh(geo, chipMaterials(chip), count);
      for (let i = 0; i < count; i++) {
        if (height >= MAX_STACK) {
          column++;
          height = 0;
        }
        const angle = column * 2.1;
        const off = column === 0 ? 0 : CHIP_R * 2.1;
        // each chip a fraction of a millimetre off true, and turned its own way
        _p.set(Math.cos(angle) * off + scatter(n) * 0.0007, CHIP_H / 2 + height * CHIP_H, Math.sin(angle) * off + scatter(n + 50) * 0.0007);
        _q.setFromAxisAngle(UP, (n * 1.7) % (Math.PI * 2));
        mesh.setMatrixAt(i, _m4.compose(_p, _q, ONE));
        reach = Math.max(reach, off);
        height++;
        n++;
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      this.add(mesh);
    }
    this.chips = n;
    // the shadow takes in every column
    this.shadow.radius = n === 0 ? 0 : 1 + reach / CHIP_R;
  }
}

/** Slide a stack between two local points (paying out, collecting). */
export async function slideStack(stack: THREE.Object3D, to: THREE.Vector3, ms = 420): Promise<void> {
  const from = stack.position.clone();
  await tween(ms, (k) => {
    stack.position.lerpVectors(from, to, k);
    // pushed across the cloth, not flown over it: just clear of whatever it passes
    stack.position.y = from.y + (to.y - from.y) * k + Math.sin(Math.PI * Math.min(1, k * 1.15)) * 0.006;
  }, ease.inOut);
  stack.position.copy(to);
}

/** The denominations a player can bet with, drawn for the chip tray (canvases, not data: URLs, which the page's CSP blocks). */
export function chipTrayCanvases(): { spec: ChipSpec; canvas: HTMLCanvasElement }[] {
  return CHIPS.filter((c) => !c.payoutOnly).map((spec) => ({ spec, canvas: chipFaceCanvas(spec, 100) }));
}

// ---- chips on edge in a dealer's rack --------------------------------------------------------------

const rollMats = new Map<string, THREE.Material[]>();

/**
 * A roll of `count` chips lying on edge in a rack (its axis along y, as a cylinder's): every chip's
 * edge with its own spots, turned as it fell, and the dark seam between one and the next. One mesh;
 * the materials are shared by every rack's rolls of that value and length.
 */
export function chipRoll(spec: ChipSpec, count: number, around = 28): THREE.Mesh {
  const key = `${spec.value}|${count}`;
  let mats = rollMats.get(key);
  if (!mats) {
    const row = high ? 16 : 10;
    const c = document.createElement('canvas');
    c.width = high ? 384 : 192;
    c.height = count * row;
    const g = c.getContext('2d', ONCE)!;
    const W = c.width;
    for (let i = 0; i < count; i++) {
      g.fillStyle = spec.body;
      g.fillRect(0, i * row, W, row);
      g.fillStyle = spec.spots;
      const turn = (scatter(i + spec.value) + 0.5) * W;
      for (let k = 0; k < 6; k++) {
        const x = (turn + (k * W) / 6) % W;
        g.fillRect(x, i * row, W / 18, row);
        if (x + W / 18 > W) g.fillRect(x - W, i * row, W / 18, row);
      }
    }
    if (high) clay(g, W, c.height, 12);
    for (let i = 0; i < count; i++) {
      // rounded rims either side of the seam: light just inside it, dark in it
      g.fillStyle = 'rgba(255, 255, 255, 0.1)';
      g.fillRect(0, i * row + row * 0.18, W, row * 0.14);
      g.fillStyle = 'rgba(0, 0, 0, 0.3)';
      g.fillRect(0, i * row, W, row * 0.14);
      g.fillStyle = 'rgba(0, 0, 0, 0.62)';
      g.fillRect(0, (i + 1) * row - row * 0.16, W, row * 0.16);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.userData.shared = true;
    const side = new THREE.MeshStandardMaterial({ map: t, color: CLAY, roughness: 0.52 });
    side.userData.shared = true;
    const end = chipMaterials(spec)[1]!;
    mats = [side, end];
    rollMats.set(key, mats);
  }
  const geo = new THREE.CylinderGeometry(CHIP_R, CHIP_R, count * CHIP_H, around);
  // (both ends in one draw)
  const [round, a, b] = geo.groups as [THREE.GeometryGroup, THREE.GeometryGroup, THREE.GeometryGroup];
  geo.clearGroups();
  geo.addGroup(round.start, round.count, 0);
  geo.addGroup(a.start, a.count + b.count, 1);
  return new THREE.Mesh(geo, mats);
}
