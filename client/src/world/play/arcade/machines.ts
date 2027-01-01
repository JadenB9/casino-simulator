// The arcade's machines, as furniture: Neon Runner's cabinet, the High Roller pinball table, the
// basketball machine, an air hockey table. Each is built round its own middle with its front toward
// +z, body into the zone's own geometry, artwork off one sheet. What moves on them is in index.ts.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look } from '../../city/street/skin.ts';
import { HOOP, type Machine } from '../../../../../shared/src/play/arcade.ts';
import { AIR } from '../../../../../shared/src/play/air.ts';
import { ARCH, BARS, BAR_X, BUMPERS, CUP, DROPS, DROP_X, FIELD, GUIDE, MID, POSTS, ROLLS, SLING, TOPS, TOP_Y } from './pinball.ts';

export type Add = (g: THREE.BufferGeometry, look: Look, m: THREE.Matrix4) => void;

const black: Look = { of: 'plain', tint: '#101018', rough: 0.45 };
const ink: Look = { of: 'plain', tint: '#1b1a2e', rough: 0.5 };
const steel: Look = { of: 'plain', tint: '#b6bcc8', rough: 0.25, metal: 0.9 };
const white: Look = { of: 'plain', tint: '#e9e7f0', rough: 0.35 };
const red: Look = { of: 'plain', tint: '#c9283c', rough: 0.35 };
const glow = (tint: string, k: number): Look => ({ of: 'plain', tint, rough: 0.5, lit: [k, k, k] });

const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

// --- where a screen, a playfield and a hoop are ---------------------------------------------------------

/** Neon Runner's screen: its middle, its size, how far it leans back. */
export const TUBE = { y: 1.365, z: 0.085, w: 0.45, h: 0.6, lean: 0.2 } as const;
/** The pinball table's field: its lower edge, how it slopes, its glass over it. */
export const SLOPE = 0.125;
export const PLAY = { y: 0.845, z: 0.57 } as const;
/** The playfield's own frame (x right, y up off it, z down the table) in the machine's. */
export const FIELD_AT = new THREE.Matrix4().makeRotationX(SLOPE).setPosition(0, PLAY.y, PLAY.z);
/** A point of the playfield (pinball.ts) in the machine's frame, `h` off the field. */
export function onField(x: number, y: number, h: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(x, h, -y).applyMatrix4(FIELD_AT);
}
/** The pinball's lit glass, and the score in it. */
export const GLASS = { y: 1.53, z: -0.565, w: 0.64, h: 0.62 } as const;
export const SCORE = { y: 1.318, z: -0.558, w: 0.56, h: 0.13 } as const;
/** The basketball machine's clock. */
export const CLOCK = { y: 2.665, z: -0.835, w: 0.7, h: 0.2 } as const;

/** What a machine stands on (half its width, and its back and front from its middle), and its height. */
export const FOOT: Record<Machine, { x: number; z0: number; z1: number; h: number }> = {
  runner: { x: 0.36, z0: -0.4, z1: 0.46, h: 1.9 },
  pinball: { x: 0.34, z0: -0.72, z1: 0.66, h: 1.85 },
  hoops: { x: 0.5, z0: -1.2, z1: 1.18, h: 2.85 },
  air: { x: AIR.w + 0.1, z0: -AIR.l - 0.1, z1: AIR.l + 0.1, h: 0.82 },
};

// --- the sheet of artwork --------------------------------------------------------------------------------

type Patch = [number, number, number, number];
const SHEET = 1024;
export const ART = {
  side: [0, 0, 400, 884],
  marquee: [404, 0, 620, 156],
  pinside: [404, 160, 620, 190],
  glass: [404, 354, 416, 404],
  panel: [824, 354, 200, 110],
  hoop: [404, 762, 620, 120],
  board: [824, 468, 200, 180],
  dots: [824, 652, 200, 106],
  apron: [0, 888, 400, 136],
  puck: [404, 886, 620, 138],
} satisfies Record<string, Patch>;

/** The sheet, painted once; again when the lettering's fonts are in. */
export function artSheet(high: boolean): { texture: THREE.CanvasTexture; redraw: () => void } {
  const size = high ? 1024 : 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const on = (p: readonly number[], draw: (w: number, h: number) => void) => {
    g.save();
    g.scale(size / SHEET, size / SHEET);
    g.beginPath();
    g.rect(p[0]!, p[1]!, p[2]!, p[3]!);
    g.clip();
    g.translate(p[0]!, p[1]!);
    draw(p[2]!, p[3]!);
    g.restore();
  };
  const words = (text: string, x: number, y: number, px: number, fill: string, line = '', font = 'italic 800', wide = 9999) => {
    g.font = `${font} ${px}px Kanit, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = px * 0.16;
      g.lineJoin = 'round';
      g.strokeText(text, x, y, wide);
    }
    g.fillStyle = fill;
    g.fillText(text, x, y, wide);
  };
  const dusk = (w: number, h: number, a = '#1a1050', b = '#c42a80', d = '#ff9a4a') => {
    const s = g.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, a);
    s.addColorStop(0.62, b);
    s.addColorStop(1, d);
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
  };
  const towers = (w: number, base: number, hi: number, fill: string, seed: number) => {
    let r = seed;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    g.fillStyle = fill;
    for (let x = 0; x < w; ) {
      const bw = 16 + rnd() * 34;
      const h = hi * (0.3 + rnd() * 0.7);
      g.fillRect(x, base - h, bw + 1, h + 2);
      x += bw;
    }
  };
  const draw = () => {
    g.clearRect(0, 0, size, size);
    on(ART.side, (w, h) => {
      dusk(w, h);
      g.fillStyle = '#ffd96a';
      g.beginPath();
      g.arc(w * 0.56, h * 0.45, 128, 0, 7);
      g.fill();
      g.fillStyle = '#c42a80';
      for (let k = 0; k < 6; k++) g.fillRect(0, h * 0.45 + 8 + k * 21, w, 3 + k * 2.4);
      towers(w, h * 0.64, 210, '#35145e', 7);
      towers(w, h * 0.72, 150, '#180b38', 31);
      g.fillStyle = '#180b38';
      g.fillRect(0, h * 0.72, w, h);
      // the roof he runs along, in perspective lines
      g.strokeStyle = '#35e4f0';
      g.lineWidth = 4;
      for (let k = -7; k <= 9; k++) {
        g.beginPath();
        g.moveTo(w / 2 + k * 18, h * 0.72);
        g.lineTo(w / 2 + k * 120, h);
        g.stroke();
      }
      for (let k = 0; k < 7; k++) {
        const y = h * 0.72 + (h * 0.28 * (k * k)) / 36;
        g.fillStyle = '#35e4f0';
        g.fillRect(0, y, w, 3 + k * 0.6);
      }
      // the runner, large
      g.save();
      g.translate(w * 0.52, h * 0.63);
      g.scale(3.5, 3.5);
      g.lineCap = g.lineJoin = 'round';
      const limb = (c2: string, wide: number, ...p: number[]) => {
        g.strokeStyle = c2;
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(p[0]!, p[1]!);
        for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
        g.stroke();
      };
      for (const [o, c2] of [[2.2, '#0b0620'], [0, '']] as const) {
        const col = (x: string) => c2 || x;
        limb(col('#a9a4c8'), 7 + o * 2, 0, -25, -13, -19, -25, -23);
        limb(col('#1f9fb0'), 5.5 + o * 2, 1, -42, 13, -37, 20, -45);
        limb(col('#35e4f0'), 13 + o * 2, 3, -41, 0, -28);
        limb(col('#f0eefa'), 7 + o * 2, 0, -25, 14, -21, 13, -7);
        limb(col('#8ff3ff'), 5.5 + o * 2, 1, -42, -11, -37, -17, -28);
        g.fillStyle = col('#f2b98c');
        g.beginPath();
        g.arc(6, -53, 7.5 + o, 0, 7);
        g.fill();
      }
      g.fillStyle = '#2a1230';
      g.beginPath();
      g.arc(4, -56, 8, Math.PI * 0.85, Math.PI * 2);
      g.fill();
      limb('#ff4fa0', 3, -2, -53, -18, -50, -30, -55);
      g.restore();
      g.save();
      g.translate(w * 0.5, 120);
      g.rotate(-0.12);
      words('NEON', 0, 0, 118, '#ffffff', '#ff2f8e', 'italic 800', w - 40);
      words('RUNNER', 6, 92, 92, '#ffe27a', '#8a1a68', 'italic 800', w - 40);
      g.restore();
      g.strokeStyle = '#35e4f0';
      g.lineWidth = 10;
      g.strokeRect(0, 0, w, h);
    });
    on(ART.marquee, (w, h) => {
      dusk(w, h, '#2a1670', '#e03a8c', '#ffb04a');
      towers(w, h, 90, 'rgba(24,11,56,0.75)', 77);
      words('NEON RUNNER', w / 2, h / 2 + 4, 104, '#ffffff', '#ff2f8e', 'italic 800', w - 50);
    });
    on(ART.pinside, (w, h) => {
      dusk(w, h, '#7a0f24', '#c9283c', '#ff8a3a');
      for (let k = 0; k < 9; k++) {
        g.save();
        g.translate(40 + k * 70, h * (k % 2 ? 0.3 : 0.7));
        g.rotate(k * 0.7);
        g.fillStyle = 'rgba(255,255,255,0.13)';
        g.font = '800 88px Rubik, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('♠♥♦♣'[k % 4]!, 0, 0);
        g.restore();
      }
      words('HIGH ROLLER', w / 2, h / 2, 96, '#ffe27a', '#4a0716', 'italic 800', w - 60);
    });
    on(ART.glass, (w, h) => {
      dusk(w, h, '#24083a', '#a81e4e', '#ffb04a');
      // rays out of the middle
      g.save();
      g.translate(w / 2, h * 0.46);
      for (let k = 0; k < 24; k += 2) {
        g.fillStyle = 'rgba(255,226,122,0.2)';
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, 420, (k / 24) * 6.283, ((k + 1) / 24) * 6.283);
        g.fill();
      }
      g.restore();
      // two dice and a fan of cards
      for (const [x, a, s] of [[-96, -0.5, 'A'], [-52, -0.25, 'K'], [-4, 0, 'Q'], [44, 0.25, 'J'], [90, 0.5, '10']] as const) {
        g.save();
        g.translate(w / 2 + x, h * 0.47 + Math.abs(a) * 50);
        g.rotate(a);
        g.fillStyle = '#fbf8ee';
        g.strokeStyle = '#2a0b18';
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(-39, -62, 78, 124, 9);
        g.fill();
        g.stroke();
        g.fillStyle = '#c9283c';
        g.font = '800 42px Rubik, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(s, 0, -26);
        g.fillText('♥', 0, 26);
        g.restore();
      }
      words('HIGH ROLLER', w / 2, 62, 74, '#ffe27a', '#5a0a20', 'italic 800', w - 36);
      g.fillStyle = '#0b0610';
      g.fillRect(20, h - 108, w - 40, 96);
      g.strokeStyle = '#ffcf4a';
      g.lineWidth = 4;
      g.strokeRect(20, h - 108, w - 40, 96);
    });
    on(ART.panel, (w, h) => {
      dusk(w, h, '#140c34', '#2c1356', '#5a1e7a');
      g.strokeStyle = '#35e4f0';
      g.lineWidth = 3;
      g.strokeRect(8, 8, w - 16, h - 16);
      words('JUMP', w * 0.6, h - 22, 17, '#ffffff');
      words('SLIDE', w * 0.84, h - 22, 17, '#ffffff');
    });
    on(ART.hoop, (w, h) => {
      dusk(w, h, '#0c2a8a', '#2a66d8', '#35c4f0');
      words('LUCKY HOOPS', w / 2, h / 2 + 3, 92, '#ffffff', '#ff6a2a', 'italic 800', w - 60);
    });
    on(ART.board, (w, h) => {
      g.fillStyle = '#f4f3ee';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e0402a';
      g.lineWidth = 10;
      g.strokeRect(5, 5, w - 10, h - 10);
      g.lineWidth = 7;
      g.strokeRect(w * 0.31, h * 0.42, w * 0.38, h * 0.44);
    });
    on(ART.dots, (w, h) => {
      g.fillStyle = '#10142a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#232a4c';
      for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 4, 4);
    });
    on(ART.apron, (w, h) => {
      dusk(w, h, '#c9283c', '#8a1230', '#4a0716');
      words('3 BALLS', w * 0.25, h * 0.4, 32, '#ffe27a');
      words('7 7 7 RAISES ALL', w * 0.7, h * 0.28, 24, '#ffffff');
      words('B A R LIGHTS JACKPOT', w * 0.7, h * 0.52, 22, '#ffffff', '', 'italic 800', w * 0.55);
    });
    on(ART.puck, (w, h) => {
      dusk(w, h, '#0a1c5a', '#1d54c8', '#35c4f0');
      words('AIR HOCKEY', w / 2, h / 2 + 3, 96, '#ffffff', '#0a1c5a', 'italic 800', w - 60);
    });
    texture.needsUpdate = true;
  };
  draw();
  return { texture, redraw: draw };
}

/** Faces that wear the sheet, each as bright as its `k` (a lit glass over 1, a painted side well under). */
export class Faces {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];

  /** Four corners (bottom left, bottom right, top right, top left, as you look at it) over a patch. */
  quad(m: THREE.Matrix4, p: readonly number[], k: number, ...c: [number, number, number][]): void {
    const [x, y, w, h] = p as Patch;
    const uv = [[x, y + h], [x + w, y + h], [x + w, y], [x, y]];
    for (const i of [0, 1, 2, 0, 2, 3]) this.put(m, c[i]!, uv[i]![0]!, uv[i]![1]!, k);
  }

  /** A flat shape in (z, y) at x, its art stretched over the box round it; `s` which side it's seen from. */
  cut(m: THREE.Matrix4, p: readonly number[], k: number, pts: [number, number][], x: number, s: 1 | -1): void {
    const shape = pts.map(([z, y]) => new THREE.Vector2(z, y));
    const z0 = Math.min(...shape.map((v) => v.x));
    const z1 = Math.max(...shape.map((v) => v.x));
    const y1 = Math.max(...shape.map((v) => v.y));
    const [px, py, w, h] = p as Patch;
    for (const t of THREE.ShapeUtils.triangulateShape(shape, [])) {
      const [a, b, c] = t.map((i) => shape[i]!) as [THREE.Vector2, THREE.Vector2, THREE.Vector2];
      // seen from +x, z runs to the left
      const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
      for (const v of turn === (s < 0) ? [a, b, c] : [a, c, b]) {
        const u = (v.x - z0) / (z1 - z0);
        this.put(m, [x, v.y, v.x], px + (s > 0 ? 1 - u : u) * w, py + (1 - v.y / y1) * h, k);
      }
    }
  }

  private put(m: THREE.Matrix4, c: [number, number, number], u: number, v: number, k: number): void {
    const p = new THREE.Vector3(...c).applyMatrix4(m);
    this.pos.push(p.x, p.y, p.z);
    this.uv.push(u / SHEET, 1 - v / SHEET);
    this.col.push(k, k, k);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

// --- Neon Runner -------------------------------------------------------------------------------------------

/** The cabinet from the side: (z, y), from the back's foot round. */
const SIDE: [number, number][] = [[-0.38, 0.02], [0.34, 0.02], [0.34, 0.78], [0.42, 0.88], [0.42, 0.97], [0.17, 1.06], [0.03, 1.66], [0.23, 1.7], [0.27, 1.9], [-0.26, 1.9], [-0.38, 1.62]];

export function buildRunner(add: Add, faces: Faces, at: THREE.Matrix4, high: boolean): void {
  const W = 0.34;
  const put = (g: THREE.BufferGeometry, l: Look, m: THREE.Matrix4) => add(g, l, at.clone().multiply(m));
  const box = (l: Look, w: number, h: number, d: number, m: THREE.Matrix4) => put(new THREE.BoxGeometry(w, h, d), l, m);
  // the two sides, a lit edge round each
  const shape = new THREE.Shape(SIDE.map(([z, y]) => new THREE.Vector2(z, y)));
  for (const s of [1, -1] as const) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false }).rotateY(-Math.PI / 2);
    put(g, black, T(s * W + 0.011, 0, 0));
    faces.cut(at, ART.side, 0.62, SIDE, s * (W + 0.0125), s);
    for (let i = 1; i < SIDE.length - 1; i++) {
      const [z0, y0] = SIDE[i]!;
      const [z1, y1] = SIDE[i + 1]!;
      const d = Math.hypot(z1 - z0, y1 - y0);
      put(new THREE.BoxGeometry(0.026, 0.007, d), glow('#ff4fa0', 1.5), T(s * W, (y0 + y1) / 2, (z0 + z1) / 2, -Math.atan2(y1 - y0, z1 - z0)));
    }
  }
  const w = W * 2 - 0.022;
  // between them: back, top, front, the coin door, the panel
  const span = (l: Look, a: [number, number], b: [number, number], out = 0.01) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const r = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    box(l, w, 0.02, d, T(0, (a[1] + b[1]) / 2 - Math.cos(r) * out, (a[0] + b[0]) / 2 - Math.sin(r) * out, r));
  };
  box(black, w, 1.6, 0.02, T(0, 0.82, -0.36));
  box(black, w, 0.02, 0.52, T(0, 1.88, 0));
  box(ink, w, 0.76, 0.02, T(0, 0.4, 0.32));
  span(ink, [0.34, 0.78], [0.42, 0.88]);
  box(ink, w, 0.09, 0.02, T(0, 0.925, 0.41));
  for (const s of [-1, 1]) {
    box(black, 0.15, 0.27, 0.012, T(s * 0.1, 0.44, 0.335));
    box(steel, 0.03, 0.05, 0.012, T(s * 0.1, 0.5, 0.343));
    box(glow('#ff6a3a', 1.7), 0.02, 0.028, 0.004, T(s * 0.1, 0.5, 0.351));
  }
  const px = ART.panel;
  faces.quad(at, px, 0.9, [-w / 2, 0.97, 0.42], [w / 2, 0.97, 0.42], [w / 2, 1.06, 0.17], [-w / 2, 1.06, 0.17]);
  box(black, w, 0.016, 0.262, T(0, 1.005, 0.292, 0.345));
  // the stick and the buttons
  const on = (x: number, z: number, h: number) => T(x, 0.97 + ((0.42 - z) / 0.25) * 0.09 + h * 0.94, z + h * 0.34, 0.345);
  const seg = high ? 18 : 10;
  put(new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8), steel, on(-0.19, 0.3, 0.03));
  put(new THREE.SphereGeometry(0.019, seg, 10), red, on(-0.19, 0.3, 0.072));
  put(new THREE.CylinderGeometry(0.024, 0.026, 0.006, seg), black, on(-0.19, 0.3, 0.003));
  for (const [x, c] of [[0.065, '#35e4f0'], [0.215, '#ffcf4a']] as const) {
    put(new THREE.CylinderGeometry(0.023, 0.025, 0.007, seg), black, on(x, 0.29, 0.004));
    put(new THREE.CylinderGeometry(0.016, 0.017, 0.012, seg), glow(c, 0.9), on(x, 0.29, 0.012));
  }
  // the screen's hood: its frame, a shelf under the glass
  const L = TUBE.lean;
  const up = (h: number, out: number) => [TUBE.y + h * Math.cos(L) + out * Math.sin(L), TUBE.z - h * Math.sin(L) + out * Math.cos(L)] as const;
  for (const s of [-1, 1]) {
    const [y, z] = up(0, 0.0);
    box(black, (w - TUBE.w) / 2, 0.66, 0.05, T((s * (w + TUBE.w)) / 4, y, z, -L));
  }
  for (const s of [-1, 1]) {
    const [y, z] = up(s * (TUBE.h / 2 + 0.018), 0);
    box(black, w, 0.036, 0.05, T(0, y, z, -L));
  }
  // the sign over it, lit from behind
  span(black, [0.03, 1.66], [0.23, 1.7], -0.01);
  faces.quad(at, ART.marquee, 1.55, [-w / 2, 1.705, 0.232], [w / 2, 1.705, 0.232], [w / 2, 1.885, 0.267], [-w / 2, 1.885, 0.267]);
}

// --- pinball ----------------------------------------------------------------------------------------------------

const mirror = (x: number) => 2 * MID - x;

export function buildPinball(add: Add, faces: Faces, at: THREE.Matrix4, high: boolean): void {
  const put = (g: THREE.BufferGeometry, l: Look, m: THREE.Matrix4) => add(g, l, at.clone().multiply(m));
  const box = (l: Look, w: number, h: number, d: number, m: THREE.Matrix4) => put(new THREE.BoxGeometry(w, h, d), l, m);
  const seg = high ? 20 : 10;
  const W = 0.285;
  const rise = Math.tan(SLOPE);
  const z1 = 0.62;
  const z0 = -0.6;
  const y1 = 0.93;
  const y0 = y1 + (z1 - z0) * rise;
  // legs
  for (const x of [-W + 0.01, W - 0.01]) {
    put(new THREE.BoxGeometry(0.04, 0.5, 0.04), steel, T(x, 0.25, z1 - 0.03));
    put(new THREE.BoxGeometry(0.04, 0.54, 0.04), steel, T(x, 0.27, z0 + 0.06));
    for (const z of [z1 - 0.03, z0 + 0.06]) put(new THREE.CylinderGeometry(0.028, 0.03, 0.014, 12), black, T(x, 0.007, z));
  }
  // the box: sides that rise to the back, the front with its coin door, the floor of it
  const side: [number, number][] = [[z0, 0.52], [z1, 0.48], [z1, y1], [z0, y0]];
  for (const s of [1, -1] as const) {
    put(new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.02, bevelEnabled: false }).rotateY(-Math.PI / 2), black, T(s * W + 0.01, 0, 0));
    faces.cut(at.clone().multiply(T(s * (W + 0.0115), 0.46, 0)), ART.pinside, 0.62, side.map(([z, y]) => [z, y - 0.46] as [number, number]), 0, s);
  }
  const d = Math.hypot(z1 - z0, y0 - y1);
  for (const s of [-1, 1]) box(steel, 0.034, 0.014, d + 0.02, T(s * (W - 0.002), (y0 + y1) / 2 + 0.006, (z0 + z1) / 2, SLOPE));
  box(ink, W * 2, y1 - 0.48, 0.02, T(0, (y1 + 0.48) / 2, z1 - 0.01));
  box(black, W * 2, 0.02, z1 - z0, T(0, 0.5, (z0 + z1) / 2));
  box(steel, W * 2 + 0.03, 0.05, 0.05, T(0, y1 - 0.012, z1 + 0.004));
  box(black, 0.24, 0.24, 0.012, T(0, 0.68, z1 + 0.005));
  for (const s of [-1, 1]) {
    box(steel, 0.04, 0.06, 0.01, T(s * 0.05, 0.72, z1 + 0.014));
    box(glow('#ff6a3a', 1.7), 0.022, 0.03, 0.004, T(s * 0.05, 0.72, z1 + 0.021));
    put(new THREE.CylinderGeometry(0.014, 0.014, 0.014, seg).rotateZ(Math.PI / 2), red, T(s * (W + 0.016), y1 - 0.065, z1 - 0.07));
  }
  put(new THREE.CylinderGeometry(0.016, 0.016, 0.008, seg).rotateX(Math.PI / 2), glow('#ffcf4a', 1.2), T(-0.2, 0.84, z1 + 0.004));
  // the back box and its glass
  const by = y0 - 0.02;
  box(black, 0.7, 0.72, 0.16, T(0, by + 0.38, z0 - 0.05));
  box(steel, 0.72, 0.018, 0.18, T(0, by + 0.75, z0 - 0.05));
  const gz = GLASS.z;
  faces.quad(at, ART.glass, 1.35, [-GLASS.w / 2, GLASS.y - GLASS.h / 2, gz], [GLASS.w / 2, GLASS.y - GLASS.h / 2, gz], [GLASS.w / 2, GLASS.y + GLASS.h / 2, gz], [-GLASS.w / 2, GLASS.y + GLASS.h / 2, gz]);

  // on the field
  const F = at.clone().multiply(FIELD_AT);
  const on = (g: THREE.BufferGeometry, l: Look, x: number, y: number, h: number, ry = 0) => add(g, l, F.clone().multiply(T(x, h, -y, 0, ry)));
  const fence = (pts: readonly (readonly [number, number])[], l: Look, high2: number, thick: number) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!;
      const [bx, by2] = pts[i]!;
      const len = Math.hypot(bx - ax, by2 - ay);
      on(new THREE.BoxGeometry(len + thick * 0.6, high2, thick), l, (ax + bx) / 2, (ay + by2) / 2, high2 / 2, Math.atan2(by2 - ay, bx - ax));
    }
  };
  const lit: Look = { ...steel, lit: [0.5, 0.5, 0.55] };
  const wood: Look = { of: 'plain', tint: '#3a1420', rough: 0.4, lit: [0.25, 0.22, 0.2] };
  const bends = high ? 28 : 14;
  const arch = Array.from({ length: bends + 1 }, (_, i) => {
    const t = Math.PI - (i / bends) * Math.PI;
    return [ARCH.x + Math.cos(t) * (ARCH.rx + 0.003), ARCH.y + Math.sin(t) * (ARCH.ry + 0.003)] as const;
  });
  fence(arch, lit, 0.03, 0.005);
  fence([[FIELD.x0 - 0.004, 0], [FIELD.x0 - 0.004, ARCH.y]], wood, 0.03, 0.008);
  fence([[FIELD.x1 + 0.004, 0], [FIELD.x1 + 0.004, ARCH.y]], wood, 0.03, 0.008);
  fence([[FIELD.lane + 0.0015, 0], [FIELD.lane + 0.0015, 0.7]], wood, 0.024, 0.0035);
  const rail = (s: (x: number) => number) => fence(GUIDE.map(([x, y]) => [s(x), y] as const), lit, 0.018, 0.003);
  rail((x) => x);
  rail(mirror);
  for (const x of TOPS) {
    fence([[x, TOP_Y[0]], [x, TOP_Y[1]]], lit, 0.018, 0.003);
    for (const y of TOP_Y) on(new THREE.CylinderGeometry(0.004, 0.004, 0.022, 8), glow('#ffcf4a', 1), x, y, 0.011);
  }
  // the corners: rubber round three posts, a lit plastic over them
  for (const s of [(x: number) => x, mirror]) {
    const p = SLING.map(([x, y]) => [s(x), y] as const);
    for (const [x, y] of p) on(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 10), white, x, y, 0.01);
    fence([...p, p[0]!], glow('#ffffff', 0.4), 0.007, 0.004);
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.003, bevelEnabled: false }).rotateX(-Math.PI / 2);
    add(g, glow('#ff4a5e', 1.1), F.clone().multiply(T(0, 0.021, 0)));
  }
  for (const p of POSTS) on(new THREE.CylinderGeometry(p.r, p.r, 0.02, 10), glow('#ffffff', 0.6), p.x, p.y, 0.01);
  for (const b of BUMPERS) {
    on(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.72, 0.026, seg), glow('#ffffff', 0.9), b.x, b.y, 0.013);
    on(new THREE.CylinderGeometry(b.r, b.r * 1.02, 0.004, seg), { ...steel, lit: [0.7, 0.7, 0.7] }, b.x, b.y, 0.007);
  }
  for (const y of BARS) on(new THREE.BoxGeometry(0.004, 0.022, 0.03), glow('#35e4f0', 1.1), BAR_X + 0.002, y, 0.012);
  on(new THREE.BoxGeometry(FIELD.lane - BAR_X - 0.006, 0.02, 0.16), wood, (FIELD.lane + BAR_X) / 2 + 0.002, 0.45, 0.01);
  on(new THREE.BoxGeometry(DROP_X - FIELD.x0 - 0.007, 0.02, 0.17), wood, (FIELD.x0 + DROP_X) / 2 - 0.003, 0.46, 0.01);
  on(new THREE.TorusGeometry(CUP.r + 0.003, 0.003, 6, seg).rotateX(Math.PI / 2), lit, CUP.x, CUP.y, 0.002);
  on(new THREE.CylinderGeometry(CUP.r, CUP.r * 0.8, 0.001, seg), { of: 'plain', tint: '#08070c', rough: 0.9 }, CUP.x, CUP.y, 0.0014);
  // what the field lies in, and the apron over the drain
  const w = W - 0.012;
  add(new THREE.BoxGeometry(w * 2, 0.012, 1.17), black, F.clone().multiply(T(0, -0.0075, -0.53)));
  const a = (x: number, y: number, h: number): [number, number, number] => {
    const v = onField(x, y, h, new THREE.Vector3());
    return [v.x, v.y, v.z];
  };
  faces.quad(at, ART.apron, 0.95, a(-0.25, -0.04, 0.026), a(0.205, -0.04, 0.026), a(0.205, 0.05, 0.026), a(-0.25, 0.05, 0.026));
  add(new THREE.BoxGeometry(0.455, 0.024, 0.002), red, F.clone().multiply(T(-0.0225, 0.014, -0.05)));
}

/** The playfield's picture: lanes of light toward what there is to hit. */
export function fieldArt(high: boolean): { texture: THREE.CanvasTexture; redraw: () => void } {
  const k = high ? 1900 : 950;
  const c = document.createElement('canvas');
  c.width = Math.round(0.5 * k);
  c.height = k;
  const g = c.getContext('2d')!;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    // metres on the field, y up
    g.setTransform(k, 0, 0, -k, 0.25 * k, k);
    const s = g.createLinearGradient(0, 0, 0, 1);
    s.addColorStop(0, '#2a0a2e');
    s.addColorStop(0.4, '#7a1238');
    s.addColorStop(0.75, '#3a1466');
    s.addColorStop(1, '#140a34');
    g.fillStyle = s;
    g.fillRect(-0.25, 0, 0.5, 1);
    // rays from between the flippers
    g.save();
    g.translate(MID, 0.1);
    for (let i = 0; i < 15; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,160,70,0.15)' : 'rgba(255,90,150,0.07)';
      g.beginPath();
      g.moveTo(0, 0);
      const a = 0.35 + (i / 15) * (Math.PI - 0.7);
      g.lineTo(Math.cos(a) * 1.1, Math.sin(a) * 1.1);
      g.lineTo(Math.cos(a + 0.17) * 1.1, Math.sin(a + 0.17) * 1.1);
      g.fill();
    }
    g.restore();
    const text = (t: string, x: number, y: number, h: number, fill: string, rot = 0, font = 'italic 800 100px Kanit, sans-serif') => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(h / 100, -h / 100);
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = 16;
      g.strokeStyle = 'rgba(20,4,24,0.85)';
      g.strokeText(t, 0, 0);
      g.fillStyle = fill;
      g.fillText(t, 0, 0);
      g.restore();
    };
    const disc = (x: number, y: number, r: number, fill: string, line = '#ffe27a') => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 0.0022;
      g.stroke();
    };
    // a wheel in the middle
    for (let i = 0; i < 24; i++) {
      g.beginPath();
      g.moveTo(MID, 0.395);
      g.arc(MID, 0.395, 0.098, (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2);
      g.fillStyle = i === 0 ? '#1f8a4a' : i % 2 ? '#c9283c' : '#16121c';
      g.fill();
    }
    disc(MID, 0.395, 0.062, '#4a1a3a');
    g.beginPath();
    g.arc(MID, 0.395, 0.099, 0, 7);
    g.strokeStyle = '#ffcf4a';
    g.lineWidth = 0.005;
    g.stroke();
    text('HIGH', MID, 0.414, 0.034, '#ffe27a');
    text('ROLLER', MID, 0.382, 0.027, '#ffffff');
    for (const b of BUMPERS) {
      disc(b.x, b.y, b.r + 0.011, 'rgba(255,207,74,0.24)');
      disc(b.x, b.y, b.r + 0.004, '#2a0a2e', '#ff8a3a');
    }
    ROLLS.forEach((x) => text('7', x, 0.8, 0.034, '#ffe27a'));
    '♠♥♦♣'.split('').forEach((t, i) => text(t, -0.19, DROPS[i]!, 0.026, i === 1 || i === 2 ? '#ff6a7a' : '#ffffff', 0, '800 100px Rubik, sans-serif'));
    'RAB'.split('').forEach((t, i) => text(t, 0.155, BARS[i]!, 0.028, '#8ff3ff'));
    text('JACKPOT', 0.09, 0.625, 0.017, '#ffe27a', 0.35);
    for (const sgn of [-1, 1]) text('SPECIAL', MID + sgn * 0.215, 0.36, 0.012, '#ffffff', (sgn * Math.PI) / 2);
    g.fillStyle = 'rgba(10,6,20,0.55)';
    g.fillRect(FIELD.lane, 0, 0.04, 0.72);
    texture.needsUpdate = true;
  };
  draw();
  return { texture, redraw: draw };
}

// --- hoops --------------------------------------------------------------------------------------------------------

export function buildHoops(add: Add, faces: Faces, at: THREE.Matrix4, high: boolean): void {
  const put = (g: THREE.BufferGeometry, l: Look, m: THREE.Matrix4) => add(g, l, at.clone().multiply(m));
  const box = (l: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => put(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), l, T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const blue: Look = { of: 'plain', tint: '#1d3f9a', rough: 0.4 };
  const W = 0.47;
  const B = -1.17;
  const Z = 1.14;
  // the base, and the ramp the balls come back down
  box(blue, -W, W, 0.08, 0.74, B, Z);
  box(black, -W + 0.03, W - 0.03, 0, 0.08, B + 0.03, Z - 0.05);
  for (const s of [-1, 1]) {
    box(white, s * W - 0.02, s * W + 0.02, 0.74, 0.96, B, Z);
    for (const z of [B + 0.02, 0.55]) box(steel, s * W - 0.016, s * W + 0.016, 0.96, 2.78, z - 0.016, z + 0.016);
    box(steel, s * W - 0.012, s * W + 0.012, 2.755, 2.78, B, 0.55);
    box(glow('#ff6a2a', 1.6), s * W - 0.006, s * W + 0.006, 0.962, 0.97, B + 0.05, Z - 0.02);
    // the net down the side: cords, a hand apart
    const cord: Look = { of: 'plain', tint: '#c9d2ea', rough: 0.8 };
    const n = high ? 15 : 8;
    for (let i = 1; i < n; i++) box(cord, s * W - 0.0015, s * W + 0.0015, 0.97, 2.755, B + (i / n) * (0.55 - B) - 0.0015, B + (i / n) * (0.55 - B) + 0.0015);
    for (let i = 1; i < n; i++) box(cord, s * W - 0.0015, s * W + 0.0015, 0.97 + (i / n) * 1.78 - 0.0015, 0.97 + (i / n) * 1.78 + 0.0015, B, 0.55);
  }
  put(new THREE.BoxGeometry(W * 2 - 0.04, 0.02, 2.05), { of: 'plain', tint: '#e06a2a', rough: 0.55 }, T(0, 0.845, 0.0, 0.075));
  box(white, -W - 0.02, W + 0.02, 0.74, 0.9, Z - 0.03, Z);
  box(ink, -W, W, 0.97, 2.78, B - 0.005, B + 0.01);
  // the sign, and the clock under it
  box(black, -W - 0.02, W + 0.02, 2.55, 2.9, -0.98, -0.845);
  const f = -0.843;
  faces.quad(at, ART.hoop, 1.5, [-W, 2.78, f], [W, 2.78, f], [W, 2.895, f], [-W, 2.895, f]);
  const sd = (s: 1 | -1, k: number) => {
    const x = s * (W + 0.0015);
    const a = s > 0 ? Z - 0.04 : B + 0.04;
    const b = s > 0 ? B + 0.04 : Z - 0.04;
    faces.quad(at, ART.hoop, k, [x, 0.2, a], [x, 0.2, b], [x, 0.64, b], [x, 0.64, a]);
  };
  sd(1, 0.6);
  sd(-1, 0.6);
  faces.quad(at, ART.dots, 0.7, [-W + 0.05, 0.14, Z + 0.0015], [W - 0.05, 0.14, Z + 0.0015], [W - 0.05, 0.68, Z + 0.0015], [-W + 0.05, 0.68, Z + 0.0015]);
  for (const x of [-0.14, 0.14]) put(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16).rotateX(Math.PI / 2), glow('#ffcf4a', 1.3), T(x, 0.82, Z + 0.006));
}

/** The hoop with its board and net, round the ring's middle: it slides from side to side as one. */
export function hoopGeometry(high: boolean): { body: THREE.BufferGeometry[]; looks: number[][]; board: THREE.BufferGeometry } {
  const ring = new THREE.TorusGeometry(HOOP.r, 0.009, 8, high ? 36 : 20).rotateX(Math.PI / 2);
  const arm = new THREE.BoxGeometry(0.06, 0.02, 0.08).translate(0, -0.01, -HOOP.r - 0.04);
  const cords: THREE.BufferGeometry[] = [];
  const n = high ? 14 : 8;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      // each cord winds down and in
      const p = Array.from({ length: 5 }, (_, k) => {
        const a = (i / n) * Math.PI * 2 + s * k * 0.19;
        const r = HOOP.r * (1 - 0.1 * k + 0.012 * k * k);
        return new THREE.Vector3(Math.cos(a) * r, -k * 0.068, Math.sin(a) * r);
      });
      cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 4, 0.0024, 3));
    }
  const b = HOOP.board;
  const w = b.x * 2;
  const h = b.y1 - b.y0;
  const back = new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.02).translate(0, (b.y0 + b.y1) / 2 - HOOP.y, b.z - HOOP.z - 0.012);
  const board = new THREE.PlaneGeometry(w, h).translate(0, (b.y0 + b.y1) / 2 - HOOP.y, b.z - HOOP.z);
  const uv = board.getAttribute('uv') as THREE.BufferAttribute;
  const [px, py, pw, ph] = ART.board;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / SHEET, 1 - (py + (1 - uv.getY(i)) * ph) / SHEET);
  return { body: [ring, arm, back, ...cords], looks: [[1, 0.25, 0.06], [0.7, 0.72, 0.78], [0.85, 0.85, 0.88], ...cords.map(() => [0.95, 0.95, 1])], board };
}

// --- air hockey -------------------------------------------------------------------------------------------------------

export function buildAir(add: Add, faces: Faces, at: THREE.Matrix4): void {
  const put = (g: THREE.BufferGeometry, l: Look, m: THREE.Matrix4) => add(g, l, at.clone().multiply(m));
  const box = (l: Look, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => put(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), l, T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const { w, l, y } = AIR;
  const blue: Look = { of: 'plain', tint: '#12348a', rough: 0.35 };
  for (const x of [-w + 0.12, w - 0.12]) for (const z of [-l + 0.2, l - 0.2]) box(black, x - 0.07, x + 0.07, 0, y - 0.2, z - 0.07, z + 0.07);
  box(blue, -w - 0.07, w + 0.07, y - 0.24, y - 0.004, -l - 0.07, l + 0.07);
  for (const s of [-1, 1]) {
    // the long rails, and the ends with the goal's slot between
    box(white, Math.min(s * w, s * (w + 0.08)), Math.max(s * w, s * (w + 0.08)), y - 0.01, y + 0.045, -l - 0.08, l + 0.08);
    box(glow('#35e4f0', 1.6), Math.min(s * (w + 0.03), s * (w + 0.05)), Math.max(s * (w + 0.03), s * (w + 0.05)), y + 0.045, y + 0.049, -l, l);
    for (const e of [-1, 1]) box(white, e < 0 ? -w : AIR.goal, e < 0 ? -AIR.goal : w, y - 0.01, y + 0.045, Math.min(s * l, s * (l + 0.08)), Math.max(s * l, s * (l + 0.08)));
    box(white, -AIR.goal, AIR.goal, y + 0.03, y + 0.045, Math.min(s * l, s * (l + 0.08)), Math.max(s * l, s * (l + 0.08)));
    box(black, -AIR.goal, AIR.goal, y - 0.05, y + 0.03, Math.min(s * (l + 0.06), s * (l + 0.08)), Math.max(s * (l + 0.06), s * (l + 0.08)));
    const x = s * (w + 0.0715);
    faces.quad(at, ART.puck, 0.75, [x, y - 0.225, s * (l - 0.1)], [x, y - 0.225, -s * (l - 0.1)], [x, y - 0.02, -s * (l - 0.1)], [x, y - 0.02, s * (l - 0.1)]);
  }
}

/** The air hockey table's top: pale, lit from under, its lines and its holes. */
export function airArt(high: boolean): THREE.CanvasTexture {
  const k = high ? 620 : 320;
  const { w, l } = AIR;
  const c = document.createElement('canvas');
  c.width = Math.round(2 * w * k);
  c.height = Math.round(2 * l * k);
  const g = c.getContext('2d')!;
  g.setTransform(k, 0, 0, k, w * k, l * k);
  g.fillStyle = '#eef3fb';
  g.fillRect(-w, -l, 2 * w, 2 * l);
  g.lineWidth = 0.014;
  g.strokeStyle = '#d8283e';
  g.beginPath();
  g.moveTo(-w, 0);
  g.lineTo(w, 0);
  g.stroke();
  g.strokeStyle = '#2a66d8';
  for (const r of [0.15, 0.02]) {
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.stroke();
  }
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(0, s * l, AIR.goal + 0.05, 0, 7);
    g.stroke();
    g.beginPath();
    g.moveTo(-w, s * l * 0.42);
    g.lineTo(w, s * l * 0.42);
    g.stroke();
  }
  g.fillStyle = 'rgba(30,50,90,0.3)';
  for (let x = -w + 0.025; x < w; x += 0.05) for (let z = -l + 0.025; z < l; z += 0.05) {
    g.beginPath();
    g.arc(x, z, 0.0026, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
