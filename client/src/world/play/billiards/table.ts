// 2.2: a billiard table and its balls, made to the numbers the shots are worked out with
// (shared/src/play/pool.ts): the same rubber, the same jaws, the same pockets.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look } from '../../city/street/skin.ts';
import { POOL, POCKETS } from '../../../../../shared/src/play/pool.ts';

/** The cloth's height, and the rails' top over it. */
export const CLOTH_Y = 0.76;
const RAIL = 0.042;
/** The wood outside the playing line, and the rubber's depth. */
const WOOD = 0.155;
const RUBBER = 0.046;
/** Half the table over everything. */
export const TABLE_HALF = { x: POOL.L + WOOD, y: POOL.W + WOOD } as const;

export interface TableLook {
  cloth: string;
  wood: Look;
  legs: Look;
  trim: Look;
}

const HOLE = [0.064, 0.062] as const;

/** Round the table along a rectangle (half a by b), going outside (`out`) or inside each pocket's circle. */
function outline(a: number, b: number, out: boolean, grow: number, seg: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const arc = (k: number, from: [number, number], to: [number, number]) => {
    const [cx, cy] = POCKETS[k]!;
    const r = HOLE[k === 1 || k === 4 ? 1 : 0] + grow;
    const a0 = Math.atan2(from[1] - cy, from[0] - cx);
    let a1 = Math.atan2(to[1] - cy, to[0] - cx);
    // the way round that goes by outside (away from the table's middle), or by inside
    const mid = (d: number) => Math.hypot(cx + r * Math.cos(a0 + d / 2), cy + r * Math.sin(a0 + d / 2));
    let d = a1 - a0;
    while (d <= 0) d += Math.PI * 2;
    const other = d - Math.PI * 2;
    if (mid(d) > mid(other) !== out) d = other;
    a1 = a0 + d;
    for (let i = 0; i <= seg; i++) pts.push(new THREE.Vector2(cx + r * Math.cos(a0 + (d * i) / seg), cy + r * Math.sin(a0 + (d * i) / seg)));
  };
  // where a pocket's circle crosses the side y = s·b, and x = s·a
  const onY = (k: number, y: number, side: number): [number, number] => {
    const [cx, cy] = POCKETS[k]!;
    const r = HOLE[k === 1 || k === 4 ? 1 : 0] + grow;
    return [cx + side * Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)), y];
  };
  const onX = (k: number, x: number, side: number): [number, number] => {
    const [cx, cy] = POCKETS[k]!;
    const r = HOLE[0] + grow;
    return [x, cy + side * Math.sqrt(Math.max(0, r * r - (x - cx) ** 2))];
  };
  arc(0, onX(0, -a, 1), onY(0, -b, 1));
  arc(1, onY(1, -b, -1), onY(1, -b, 1));
  arc(2, onY(2, -b, -1), onX(2, a, 1));
  arc(3, onX(3, a, -1), onY(3, b, -1));
  arc(4, onY(4, b, 1), onY(4, b, -1));
  arc(5, onY(5, b, 1), onX(5, -a, -1));
  return pts;
}

function rounded(a: number, b: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-a + r, -b);
  s.lineTo(a - r, -b);
  s.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
  s.lineTo(a, b - r);
  s.absarc(a - r, b - r, r, 0, Math.PI / 2);
  s.lineTo(-a + r, b);
  s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-a, -b + r);
  s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  return s;
}

/** Flat shapes lie on the floor, y up. */
const lay = (g: THREE.BufferGeometry, y: number) => g.rotateX(-Math.PI / 2).translate(0, y, 0);

/** The same faces seen from inside. */
function inside(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.toNonIndexed();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    for (const at of [p, n]) {
      const x = at.getX(i + 1);
      const y = at.getY(i + 1);
      const z = at.getZ(i + 1);
      at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2));
      at.setXYZ(i + 2, x, y, z);
    }
    for (let k = 0; k < 3; k++) n.setXYZ(i + k, -n.getX(i + k), -n.getY(i + k), -n.getZ(i + k));
  }
  return g;
}

/** One rubber: its nose from a to b along the playing line, its back out at the wood (a little longer or shorter). */
function rubber(a: [number, number], b: [number, number], a2: [number, number], b2: [number, number]): THREE.BufferGeometry {
  const nose = 0.036;
  const low = 0.024;
  const v = (p: [number, number], y: number): [number, number, number] => [p[0], CLOTH_Y + y, p[1]];
  const quads = [
    [v(a, nose), v(b, nose), v(b2, RAIL - 0.001), v(a2, RAIL - 0.001)],
    [v(a, low), v(b, low), v(b, nose), v(a, nose)],
    [v(a2, 0.002), v(b2, 0.002), v(b, low), v(a, low)],
    [v(a2, 0.002), v(a, low), v(a, nose), v(a2, RAIL - 0.001)],
    [v(b, low), v(b2, 0.002), v(b2, RAIL - 0.001), v(b, nose)],
  ];
  const pos: number[] = [];
  for (const q of quads) for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...q[i]!);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // (whichever way the line ran, the nose looks at the table)
  const n = g.getAttribute('normal');
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  if (n.getX(6) * -mx + n.getZ(6) * -my < 0) return inside(g);
  return g;
}

/** Every piece of a table, lying along x with its middle at the origin of `m`. */
export function buildTable(add: (g: THREE.BufferGeometry, l: Look, m: THREE.Matrix4) => void, m: THREE.Matrix4, look: TableLook, high: boolean): void {
  const { L, W } = POOL;
  const seg = high ? 14 : 8;
  const cloth: Look = { of: 'plain', tint: look.cloth, rough: 0.96 };
  const dark: Look = { of: 'plain', tint: '#08080a', rough: 0.85 };
  const A = L + RUBBER;
  const B = W + RUBBER;
  add(lay(new THREE.ShapeGeometry(new THREE.Shape(outline(A, B, false, 0, seg))), CLOTH_Y), cloth, m);
  // the rails: one frame of wood, cut round the pockets, its edges eased
  const frame = rounded(TABLE_HALF.x, TABLE_HALF.y, 0.07);
  frame.holes.push(new THREE.Path(outline(A, B, true, 0.004, seg)));
  add(lay(new THREE.ExtrudeGeometry(frame, { depth: 0.05, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: high ? 3 : 1, bevelOffset: -0.008, curveSegments: high ? 8 : 4 }), CLOTH_Y + RAIL - 0.058), look.wood, m);
  for (const s of [-1, 1] as const) {
    const c = POOL.c;
    for (const t of [-1, 1] as const) {
      // long rails, either side of the middle pocket
      add(rubber([t * POOL.m, s * W], [t * (L - c), s * W], [t * (POOL.m - 0.012), s * B], [t * (L - c + 0.046), s * B]), cloth, m);
    }
    add(rubber([s * L, -(W - c)], [s * L, W - c], [s * A, -(W - c + 0.046)], [s * A, W - c + 0.046]), cloth, m);
  }
  // the pockets: a leather-lined hole, and its rim round the outside
  POCKETS.forEach(([x, y], k) => {
    const mid = k === 1 || k === 4;
    const r = HOLE[mid ? 1 : 0];
    add(inside(new THREE.CylinderGeometry(r + 0.003, r - 0.006, 0.19, seg * 2, 1, true)).translate(x, CLOTH_Y + RAIL - 0.099, y), dark, m);
    add(new THREE.CircleGeometry(r, seg * 2).rotateX(-Math.PI / 2).translate(x, CLOTH_Y - 0.14, y), dark, m);
    const way = mid ? Math.atan2(y, 0) : Math.atan2(y, x);
    const open = mid ? 2.5 : 3.5;
    add(new THREE.TorusGeometry(r + 0.004, 0.0075, 6, seg * 2, open).rotateZ(-open / 2).rotateX(-Math.PI / 2).rotateY(-way).translate(x, CLOTH_Y + RAIL + 0.001, y), look.trim, m);
  });
  // the sights
  for (const s of [-1, 1] as const) {
    for (const k of [-3, -2, -1, 1, 2, 3]) add(new THREE.CircleGeometry(0.0075, 4).rotateX(-Math.PI / 2).translate((k * L) / 4, CLOTH_Y + RAIL + 0.0025, s * (W + 0.1)), { of: 'plain', tint: '#f3efe4', rough: 0.3 }, m);
    for (const k of [-1, 0, 1]) add(new THREE.CircleGeometry(0.0075, 4).rotateX(-Math.PI / 2).translate(s * (L + 0.1), CLOTH_Y + RAIL + 0.0025, (k * W) / 2), { of: 'plain', tint: '#f3efe4', rough: 0.3 }, m);
  }
  add(new THREE.CircleGeometry(0.006, 10).rotateX(-Math.PI / 2).translate(POOL.spot, CLOTH_Y + 0.001, 0), { of: 'plain', tint: '#dfe3ea', rough: 0.9 }, m);
  // the cabinet, a skirt that steps in, four legs
  add(lay(new THREE.ExtrudeGeometry(rounded(TABLE_HALF.x - 0.035, TABLE_HALF.y - 0.035, 0.05), { depth: 0.15, bevelEnabled: false, curveSegments: 4 }), CLOTH_Y - 0.17), look.wood, m);
  add(lay(new THREE.ExtrudeGeometry(rounded(TABLE_HALF.x - 0.03, TABLE_HALF.y - 0.03, 0.055), { depth: 0.014, bevelEnabled: false, curveSegments: 4 }), CLOTH_Y - 0.175), look.trim, m);
  add(lay(new THREE.ExtrudeGeometry(rounded(TABLE_HALF.x - 0.13, TABLE_HALF.y - 0.13, 0.04), { depth: 0.09, bevelEnabled: false, curveSegments: 3 }), CLOTH_Y - 0.262), look.legs, m);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.085, 0.055, CLOTH_Y - 0.19, 4, 1).rotateY(Math.PI / 4);
      add(g.toNonIndexed().translate(sx * (TABLE_HALF.x - 0.24), (CLOTH_Y - 0.19) / 2 + 0.012, sy * (TABLE_HALF.y - 0.21)), look.legs, m);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 16).translate(sx * (TABLE_HALF.x - 0.24), 0.007, sy * (TABLE_HALF.y - 0.21)), look.trim, m);
    }
}

// --- the balls ------------------------------------------------------------------------------------------

/** Their colours, 1 to 8; 9 to 15 are 1 to 7 again with a white top and bottom. */
export const BALL_COLORS = ['#f4f0e4', '#f2b31f', '#1e4fb8', '#cf2b28', '#5a2a86', '#e8691c', '#14724a', '#7d1f26', '#121214'] as const;
export const colorOf = (n: number): string => BALL_COLORS[n > 8 ? n - 8 : n]!;

/** All sixteen on one sheet, four by four, each as a map goes round a globe. */
export function ballSheet(high: boolean): THREE.CanvasTexture {
  const w = high ? 256 : 128;
  const h = w / 2;
  const c = document.createElement('canvas');
  c.width = w * 4;
  c.height = h * 4;
  const g = c.getContext('2d')!;
  for (let n = 0; n < 16; n++) {
    const x = (n % 4) * w;
    const y = Math.floor(n / 4) * h;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = n === 0 || n > 8 ? BALL_COLORS[0] : colorOf(n);
    g.fillRect(x, y, w, h);
    if (n > 8) {
      g.fillStyle = colorOf(n);
      g.fillRect(x, y + h * 0.27, w, h * 0.46);
    }
    if (n === 0) {
      // (a few small dots, so you can see it turn)
      g.fillStyle = '#c9342c';
      for (const [u, v] of [[0.125, 0.5], [0.375, 0.5], [0.625, 0.5], [0.875, 0.5]] as const) {
        g.beginPath();
        g.arc(x + u * w, y + v * h, h * 0.035, 0, 7);
        g.fill();
      }
    } else
      for (const u of [0.25, 0.75]) {
        g.fillStyle = '#f7f4ea';
        g.beginPath();
        g.arc(x + u * w, y + h / 2, h * 0.155, 0, 7);
        g.fill();
        g.fillStyle = '#121214';
        g.font = `700 ${Math.round(h * (n > 9 ? 0.19 : 0.22))}px Rubik, Arial, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(n), x + u * w, y + h * 0.512);
      }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The balls' shared geometry: `tile` says which of the sheet's sixteen it wears. */
export function ballGeometry(count: number, high: boolean): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(POOL.r, high ? 32 : 18, high ? 22 : 12);
  const tile = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const n = i % 16;
    tile[i * 2] = (n % 4) / 4;
    tile[i * 2 + 1] = 1 - (Math.floor(n / 4) + 1) / 4;
  }
  g.setAttribute('tile', new THREE.InstancedBufferAttribute(tile, 2));
  return g;
}

export function ballMaterial(map: THREE.Texture, q: Quality): THREE.Material {
  const m = q === 'high' ? new THREE.MeshPhysicalMaterial({ map, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }) : new THREE.MeshLambertMaterial({ map });
  m.name = 'own-pool-balls';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 tile;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * vec2( 0.25, 0.25 ) + tile;');
  };
  return m;
}

/** A soft dark spot under each ball. */
export function spotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.85)');
  r.addColorStop(0.45, 'rgba(0,0,0,0.5)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** A cue along -z from its tip at the origin: blue tip, white ferrule, maple, a dark butt with a ring. */
export function cueGeometry(high: boolean): THREE.BufferGeometry {
  const parts: [number, number, number, number, string][] = [
    [0, 0.008, 0.0058, 0.0062, '#3f7fc4'],
    [0.008, 0.03, 0.0062, 0.0064, '#f2efe6'],
    [0.03, 0.76, 0.0064, 0.0105, '#d9b07a'],
    [0.76, 0.775, 0.0108, 0.0108, '#c9ccd2'],
    [0.775, 1.06, 0.0105, 0.0125, '#1b1a24'],
    [1.06, 1.33, 0.0127, 0.0137, '#2b2f45'],
    [1.33, 1.45, 0.0136, 0.0145, '#1b1a24'],
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  for (const [a, b, r0, r1, c] of parts) {
    const g = new THREE.CylinderGeometry(r0, r1, b - a, high ? 14 : 8, 1).rotateX(Math.PI / 2).translate(0, 0, -(a + b) / 2).toNonIndexed();
    pos.push(...g.getAttribute('position').array);
    nor.push(...g.getAttribute('normal').array);
    const k = new THREE.Color(c);
    for (let i = 0; i < g.getAttribute('position').count; i++) col.push(k.r, k.g, k.b);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
