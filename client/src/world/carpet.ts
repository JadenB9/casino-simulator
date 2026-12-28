// Casino carpet and wall silk, drawn on canvases from a seed: woven Axminster in deep, muted yarns
// (a flower medallion on a half-drop, acanthus vines, a quatrefoil trellis, or the slots hall's
// sweeping ribbons), and the damask on the walls. The patterns are original (no real casino's
// carpet is copied) and tile seamlessly: anything that crosses an edge is drawn again on the
// opposite side. Every tuft is a hair lighter or darker than the next, as yarn is; the pile's own
// relief is a scanned one (materials.ts).

import * as THREE from 'three';

export type CarpetStyle = 'medallion' | 'vine' | 'trellis' | 'ribbon';

export interface CarpetPalette {
  style: CarpetStyle;
  ground: string;
  /** The leaves woven into the ground, a tone down and a tone up. */
  groundDark: string;
  groundLight: string;
  gold: string;
  goldDark: string;
  accent: string;
  accentDark: string;
  /** The flowers' hearts, and the palest yarn. */
  spark: string;
  cream: string;
}

export const PALETTES = {
  /** Main gaming floor: burgundy with antique gold and a dusky teal. */
  floor: { style: 'medallion', ground: '#53232a', groundDark: '#411a20', groundLight: '#643036', gold: '#a98546', goldDark: '#745528', accent: '#3a5a5c', accentDark: '#28403f', spark: '#9c4a3c', cream: '#cdb68a' },
  /** The poker room: navy with old gold. */
  poker: { style: 'trellis', ground: '#263450', groundDark: '#1b2740', groundLight: '#324262', gold: '#97804e', goldDark: '#5e5236', accent: '#5a2a36', accentDark: '#3c1c26', spark: '#6f8794', cream: '#bfb08c' },
  /** The slots hall: aubergine with bronze, magenta and teal ribbons. */
  slots: { style: 'ribbon', ground: '#33263a', groundDark: '#271c2d', groundLight: '#42334a', gold: '#a87f43', goldDark: '#6e4f2a', accent: '#2d6470', accentDark: '#1f454e', spark: '#8e3a5e', cream: '#c9ab7e' },
  /** The high limit salon: emerald with gold. */
  salon: { style: 'medallion', ground: '#2a453b', groundDark: '#20362e', groundLight: '#36564b', gold: '#a98f57', goldDark: '#6c5c36', accent: '#5a2f34', accentDark: '#3f2024', spark: '#b59a63', cream: '#d3c6a0' },
  /** The lounge: tobacco with amber and rust. */
  lounge: { style: 'vine', ground: '#4c3426', groundDark: '#3b271c', groundLight: '#5e4231', gold: '#a57c47', goldDark: '#74532f', accent: '#7a3f2a', accentDark: '#56291a', spark: '#b98a4e', cream: '#cbb286' },
  /** The pachinko parlour: lacquer red and ink with a sakura pink. */
  parlour: { style: 'ribbon', ground: '#4e1c26', groundDark: '#3a141c', groundLight: '#612630', gold: '#ad8748', goldDark: '#73562c', accent: '#2c3154', accentDark: '#1e2240', spark: '#b8708c', cream: '#d8c08e' },
  /** The Jade Room: deep jade with gold and a lacquer-red accent. */
  jade: { style: 'vine', ground: '#1f4a42', groundDark: '#163a33', groundLight: '#2b5c52', gold: '#ab8e50', goldDark: '#6d5b32', accent: '#7a2c28', accentDark: '#561d1b', spark: '#bfa161', cream: '#d6c698' },
} satisfies Record<string, CarpetPalette>;

/** Small, fast, seeded PRNG (mulberry32): the same carpet on every visit. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;

function canvas(size: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

/** Draw `fn` at (x, y) and again wherever the shape (radius r) wraps across the tile edge. */
function wrapped(ctx: Ctx, size: number, x: number, y: number, r: number, fn: () => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
      ctx.save();
      ctx.translate(px, py);
      fn();
      ctx.restore();
    }
  }
}

function dot(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A petal from the origin along +y. */
function petal(ctx: Ctx, len: number, wid: number, tip = 0.8): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wid, len * 0.25, wid * tip, len * 0.85, 0, len);
  ctx.bezierCurveTo(-wid * tip, len * 0.85, -wid, len * 0.25, 0, 0);
  ctx.closePath();
}

/** An acanthus leaf from the origin along +y, bending to one side, its lobes cut into the outer edge. */
function acanthus(ctx: Ctx, len: number, wid: number, bend: number): void {
  const at = (t: number, off: number): [number, number] => {
    const a = bend * t * t;
    return [len * t * Math.sin(a) + off * Math.cos(a), len * t * Math.cos(a * 0.6) - off * Math.sin(a)];
  };
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const N = 5;
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    const w = wid * Math.sin(Math.PI * Math.min(0.96, (t0 + 0.32) / 1.25));
    const [cx, cy] = at(t0 + 0.12, w * 1.35);
    const [x, y] = at(t1, i === N - 1 ? 0 : w * 0.45);
    ctx.quadraticCurveTo(cx, cy, x, y);
  }
  const [mx, my] = at(0.55, -wid * 0.4);
  ctx.quadraticCurveTo(mx, my, 0, 0);
  ctx.closePath();
}

/** A tapering scroll, curling in from the origin (heading +y) to a bud. */
function scroll(ctx: Ctx, R: number, width: number, side: number, turns = 1.35): void {
  const pts: [number, number, number][] = [];
  const N = 46;
  // an arc that tightens as it goes
  let x = 0;
  let y = 0;
  let a = 0;
  const step = (R * 3.1) / N;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    pts.push([x, y, width * (1 - 0.72 * t)]);
    x += Math.sin(a) * step * (1 - 0.55 * t);
    y += Math.cos(a) * step * (1 - 0.55 * t);
    a += (side * turns * Math.PI * 2 * (0.25 + 1.5 * t * t)) / N / 0.75;
  }
  ctx.beginPath();
  const edge = (s: number, i: number) => {
    const p = pts[i]!;
    const q = pts[Math.min(N, i + 1)]!;
    const o = pts[Math.max(0, i - 1)]!;
    const dx = q[0] - o[0];
    const dy = q[1] - o[1];
    const l = Math.hypot(dx, dy) || 1;
    ctx.lineTo(p[0] - (dy / l) * s * p[2], p[1] + (dx / l) * s * p[2]);
  };
  for (let i = 0; i <= N; i++) edge(0.5, i);
  for (let i = N; i >= 0; i--) edge(-0.5, i);
  ctx.closePath();
  ctx.fill();
  dot(ctx, pts[N]![0], pts[N]![1], width * 0.62);
}

/** A full flower: three rings of petals, each a shade up, round a beaded heart. */
function flower(ctx: Ctx, R: number, p: CarpetPalette, rings: [string, string][], petals = 8): void {
  rings.forEach(([edge, fill], ring) => {
    const len = R * (1 - ring * 0.27);
    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate(((i + (ring % 2) * 0.5) * Math.PI * 2) / petals);
      petal(ctx, len, len * 0.46, 1.05);
      ctx.fillStyle = edge;
      ctx.fill();
      petal(ctx, len * 0.9, len * 0.36, 1.05);
      ctx.fillStyle = fill;
      ctx.fill();
      // a vein
      ctx.strokeStyle = edge;
      ctx.lineWidth = R * 0.012;
      ctx.beginPath();
      ctx.moveTo(0, len * 0.35);
      ctx.lineTo(0, len * 0.74);
      ctx.stroke();
      ctx.restore();
    }
  });
  ctx.fillStyle = p.goldDark;
  dot(ctx, 0, 0, R * 0.17);
  ctx.fillStyle = p.cream;
  for (let i = 0; i < 10; i++) dot(ctx, Math.cos((i * Math.PI) / 5) * R * 0.12, Math.sin((i * Math.PI) / 5) * R * 0.12, R * 0.022);
  ctx.fillStyle = p.spark;
  dot(ctx, 0, 0, R * 0.075);
}

/** The ground's own leaves, tone on tone, so no part of the floor is flat colour. */
function ground(ctx: Ctx, size: number, p: CarpetPalette, rand: () => number, count: number): void {
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const r = size * (0.035 + rand() * 0.055);
    const a = rand() * Math.PI * 2;
    const bend = (rand() - 0.5) * 3;
    const col = rand() < 0.58 ? p.groundDark : p.groundLight;
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = col;
    wrapped(ctx, size, rand() * size, rand() * size, r * 1.4, () => {
      ctx.rotate(a);
      acanthus(ctx, r, r * 0.3, bend);
      ctx.fill();
      ctx.scale(-1, 1);
      acanthus(ctx, r * 0.86, r * 0.26, bend * 0.8);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1;
}

function medallions(ctx: Ctx, size: number, p: CarpetPalette): void {
  const R = size * 0.135;
  const spots: [number, number][] = [[size / 2, size / 2], [0, 0]];
  // vines from each medallion's corners, meeting their neighbours'
  for (const [x, y] of spots)
    wrapped(ctx, size, x, y, size * 0.42, () => {
      for (let q = 0; q < 4; q++) {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.rotate((q * Math.PI) / 2 + Math.PI / 4);
          ctx.translate(0, R * 1.22);
          ctx.rotate(side * -0.95);
          ctx.fillStyle = p.goldDark;
          scroll(ctx, R * 0.98, R * 0.105, side);
          ctx.translate(R * 0.012, -R * 0.018);
          ctx.fillStyle = p.gold;
          scroll(ctx, R * 0.98, R * 0.062, side);
          for (const [t, l, b] of [[0.42, 0.62, 1.2], [0.95, 0.5, 1.5]] as const) {
            ctx.save();
            ctx.translate(side * R * t * 0.24, R * t);
            ctx.rotate(side * (t < 0.6 ? -0.95 : -0.3));
            ctx.scale(-side, 1);
            ctx.fillStyle = p.accentDark;
            acanthus(ctx, R * l, R * l * 0.4, b);
            ctx.fill();
            ctx.scale(0.82, 0.82);
            ctx.fillStyle = p.accent;
            acanthus(ctx, R * l, R * l * 0.32, b);
            ctx.fill();
            ctx.restore();
          }
          ctx.restore();
        }
        // a bud on each diagonal
        ctx.save();
        ctx.rotate((q * Math.PI) / 2 + Math.PI / 4);
        ctx.translate(0, R * 1.24);
        ctx.fillStyle = p.gold;
        petal(ctx, R * 0.5, R * 0.17);
        ctx.fill();
        ctx.fillStyle = p.spark;
        petal(ctx, R * 0.4, R * 0.1);
        ctx.fill();
        ctx.restore();
      }
    });
  for (const [x, y] of spots)
    wrapped(ctx, size, x, y, R * 1.5, () => {
      // a sunk disc, a collar of slim leaves, a beaded ring, the flower
      ctx.fillStyle = p.groundDark;
      dot(ctx, 0, 0, R * 1.2);
      for (let i = 0; i < 24; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 12);
        ctx.translate(0, R * 0.86);
        ctx.fillStyle = i % 2 ? p.goldDark : p.gold;
        petal(ctx, R * (i % 2 ? 0.27 : 0.36), R * 0.062);
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = p.gold;
      ctx.lineWidth = R * 0.028;
      for (const r of [0.8, 0.9]) {
        ctx.beginPath();
        ctx.arc(0, 0, R * r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = p.cream;
      for (let i = 0; i < 40; i++) dot(ctx, Math.cos((i * Math.PI) / 20) * R * 0.85, Math.sin((i * Math.PI) / 20) * R * 0.85, R * 0.017);
      flower(ctx, R * 0.78, p, [[p.accentDark, p.accent], [p.goldDark, p.spark], [p.gold, p.cream]]);
    });
  // a small flower where four vines meet
  for (const [x, y] of [[size / 2, 0], [0, size / 2]] as const)
    wrapped(ctx, size, x, y, R, () => {
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.fillStyle = p.goldDark;
        petal(ctx, R * 0.78, R * 0.15);
        ctx.fill();
        ctx.restore();
      }
      flower(ctx, R * 0.46, p, [[p.goldDark, p.gold], [p.accentDark, p.spark]], 6);
    });
}

function vines(ctx: Ctx, size: number, p: CarpetPalette, rand: () => number): void {
  // two long stems wandering up the tile, a leaf or a flower every hand's width, either side
  const L = size * 0.115;
  for (const [x0, phase] of [[0.25, 0], [0.75, 0.5]] as const) {
    const at = (t: number) => x0 * size + Math.sin((t + phase) * Math.PI * 4) * size * 0.085;
    for (const [w, col] of [[0.013, p.goldDark], [0.007, p.gold]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = size * w;
      for (const dx of [-size, 0, size]) {
        ctx.beginPath();
        for (let i = -2; i <= 102; i++) ctx.lineTo(at(i / 100) + dx, (i / 100) * size);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12;
      const side = i % 2 ? 1 : -1;
      const slope = Math.atan2(Math.cos((t + phase) * Math.PI * 4) * Math.PI * 4 * 0.085, 1);
      const big = i % 3 === 1;
      const spin = rand() * 0.4;
      wrapped(ctx, size, at(t), t * size, L * 2.4, () => {
        ctx.rotate(-slope);
        ctx.save();
        ctx.rotate(side * -0.6);
        ctx.fillStyle = p.goldDark;
        scroll(ctx, L * 0.72, L * 0.075, -side, 1.2);
        ctx.restore();
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(-1.05);
        for (const [k, c] of [[1, p.accentDark], [0.84, p.accent]] as const) {
          ctx.fillStyle = c;
          acanthus(ctx, L * 1.15 * k, L * 0.42 * k, 1.1);
          ctx.fill();
        }
        ctx.restore();
        if (big) {
          ctx.translate(-side * L * 1.02, -L * 0.28);
          ctx.rotate(spin);
          flower(ctx, L * 0.74, p, [[p.accentDark, p.spark], [p.goldDark, p.gold], [p.gold, p.cream]], 7);
        }
      });
    }
  }
}

function trellis(ctx: Ctx, size: number, p: CarpetPalette): void {
  const n = 4;
  const s = size / n;
  // interlocking quatrefoils
  const quatre = (r: number) => {
    ctx.beginPath();
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2;
      ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.52, a - 1.25, a + 1.25);
    }
    ctx.closePath();
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n * 2; j++) {
      const x = (i + (j % 2) * 0.5) * s;
      const y = (j * s) / 2;
      wrapped(ctx, size, x, y, s, () => {
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = p.goldDark;
        ctx.lineWidth = s * 0.042;
        quatre(s * 0.335);
        ctx.stroke();
        ctx.strokeStyle = p.gold;
        ctx.lineWidth = s * 0.018;
        ctx.stroke();
        ctx.rotate(-Math.PI / 4);
        const odd = j % 2 === 1;
        for (let q = 0; q < 4; q++) {
          ctx.save();
          ctx.rotate((q * Math.PI) / 2);
          ctx.fillStyle = odd ? p.accentDark : p.goldDark;
          petal(ctx, s * 0.2, s * 0.06);
          ctx.fill();
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = odd ? p.accent : p.groundLight;
          petal(ctx, s * 0.15, s * 0.05);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = p.gold;
        dot(ctx, 0, 0, s * 0.036);
        ctx.fillStyle = p.cream;
        dot(ctx, 0, 0, s * 0.017);
      });
    }
}

function ribbons(ctx: Ctx, size: number, p: CarpetPalette, rand: () => number): void {
  // broad sweeps of five strands crossing the tile, each strand its own yarn, with rings between
  const strands: [number, string][] = [[-2, p.accentDark], [-1, p.accent], [0, p.gold], [1, p.spark], [2, p.goldDark]];
  const sweep = (phase: number, amp: number, vertical: boolean, w: number) => {
    for (const [k, col] of strands) {
      ctx.strokeStyle = col;
      for (const off of [-size, 0, size]) {
        ctx.beginPath();
        for (let i = -4; i <= 104; i++) {
          const t = i / 100;
          const swell = 0.55 + 0.45 * Math.sin((t + phase) * Math.PI * 2 + 1);
          const c = (phase * size + Math.sin((t + phase) * Math.PI * 2) * amp * size + k * w * size * swell + size) % size;
          // (the wrap is handled by the copies either side: keep the curve whole)
          const base = phase * size + Math.sin((t + phase) * Math.PI * 2) * amp * size + k * w * size * swell;
          void c;
          if (vertical) ctx.lineTo(base + off, t * size);
          else ctx.lineTo(t * size, base + off);
        }
        ctx.lineWidth = w * size * 0.62;
        ctx.stroke();
      }
    }
  };
  sweep(0.3, 0.16, true, 0.021);
  sweep(0.8, 0.13, false, 0.017);
  for (let i = 0; i < 26; i++) {
    const r = size * (0.012 + rand() * 0.034);
    const col = [p.gold, p.accent, p.spark, p.goldDark, p.cream][Math.floor(rand() * 5)]!;
    wrapped(ctx, size, rand() * size, rand() * size, r * 1.4, () => {
      ctx.strokeStyle = col;
      ctx.lineWidth = r * 0.24;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col;
      dot(ctx, 0, 0, r * 0.36);
    });
  }
}

/** Yarn: each tuft (about 4 mm) its own shade, in rows, and a slow drift of tone over the floor. */
function tuft(ctx: Ctx, size: number, cell: number, rand: () => number, amount = 0.11): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const n = Math.ceil(size / cell);
  const shade = new Float32Array(n * n).map(() => 1 - amount / 2 + (rand() - 0.5) * amount);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / cell);
    const ry = (y % cell) / cell;
    // the gap between rows, a little darker
    const gap = 1 - 0.07 * (ry < 0.22 ? 1 : 0);
    for (let x = 0; x < size; x++) {
      const k = shade[row * n + Math.floor(((x + (row % 2) * cell * 0.5) % size) / cell)]! * gap;
      const i = (y * size + x) * 4;
      d[i] = d[i]! * k;
      d[i + 1] = d[i + 1]! * k;
      d[i + 2] = d[i + 2]! * k;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Draw one carpet tile. `size` is in pixels; the caller decides how many metres it covers. */
export function drawCarpet(size: number, p: CarpetPalette, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  ground(ctx, size, p, rand, p.style === 'trellis' ? 60 : 150);
  if (p.style === 'medallion') medallions(ctx, size, p);
  else if (p.style === 'vine') vines(ctx, size, p, rand);
  else if (p.style === 'trellis') trellis(ctx, size, p);
  else ribbons(ctx, size, p, rand);
  tuft(ctx, size, Math.max(2, Math.round(size / 512)), rand);
  return c;
}

/** The calmer aisle carpet: dark umber with a small bronze lattice. */
export function drawAisle(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  ctx.fillStyle = '#3b2822';
  ctx.fillRect(0, 0, size, size);
  const step = size / 4;
  ctx.lineWidth = size * 0.012;
  ctx.strokeStyle = '#5d4531';
  for (let k = -4; k <= 8; k++) {
    for (const dir of [0, 1]) {
      ctx.beginPath();
      ctx.moveTo(k * step, dir * size);
      ctx.lineTo(k * step + size, (1 - dir) * size);
      ctx.stroke();
    }
  }
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 8; j++) {
      ctx.save();
      ctx.translate((i + (j % 2) * 0.5) * step, (j * step) / 2);
      for (let q = 0; q < 4; q++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = j % 2 ? '#84673f' : '#4d3527';
        petal(ctx, step * 0.17, step * 0.055);
        ctx.fill();
      }
      ctx.restore();
    }
  tuft(ctx, size, 2, rand);
  return c;
}

/**
 * Wall silk: a damask in one yarn, told from its ground only by how it's woven (the tint is the
 * material's). `colour` is the light it gives back, `rough` the same figure as sheen: the satin
 * motif is smoother than the matt ground, which is what makes damask turn as you walk past it.
 */
export function drawDamask(size: number): { colour: HTMLCanvasElement; rough: HTMLCanvasElement } {
  const [mask, ctx] = canvas(size);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  const W = size;
  const motif = () => {
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      // the ogee frame: a stem from the foot swelling out and closing over the top, leaved outside
      ctx.lineWidth = W * 0.013;
      ctx.beginPath();
      ctx.moveTo(0, W * 0.25);
      ctx.bezierCurveTo(W * 0.13, W * 0.2, W * 0.235, W * 0.1, W * 0.225, -W * 0.01);
      ctx.bezierCurveTo(W * 0.215, -W * 0.11, W * 0.09, -W * 0.15, 0, -W * 0.255);
      ctx.stroke();
      for (const [x, y, a, l] of [[0.13, 0.188, 1.9, 0.115], [0.215, 0.085, 1.2, 0.12], [0.218, -0.045, 0.75, 0.12], [0.13, -0.142, 0.35, 0.105]] as const) {
        ctx.save();
        ctx.translate(W * x, W * y);
        ctx.rotate(Math.PI - a);
        acanthus(ctx, W * l, W * l * 0.42, 1.15);
        ctx.fill();
        ctx.restore();
      }
      // scrolls inside, either side of the palmette
      ctx.save();
      ctx.translate(W * 0.012, W * 0.135);
      ctx.rotate(Math.PI * 0.62);
      scroll(ctx, W * 0.062, W * 0.014, 1, 1.25);
      ctx.restore();
      // half of the palmette's fan
      for (const [a, l, w] of [[0.36, 0.165, 0.024], [0.78, 0.14, 0.023], [1.2, 0.112, 0.021], [1.62, 0.08, 0.018]] as const) {
        ctx.save();
        ctx.translate(0, W * 0.055);
        ctx.rotate(Math.PI - a);
        petal(ctx, W * l, W * w, 1.5);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.save();
    ctx.translate(0, W * 0.055);
    ctx.rotate(Math.PI);
    petal(ctx, W * 0.18, W * 0.027, 1.5);
    ctx.fill();
    ctx.restore();
    // the calyx, and a drop below the frame
    dot(ctx, 0, W * 0.07, W * 0.022);
    petal(ctx, W * 0.21, W * 0.014);
    ctx.fill();
    ctx.save();
    ctx.translate(0, -W * 0.245);
    for (const a of [-0.55, 0, 0.55]) {
      ctx.save();
      ctx.rotate(Math.PI + a);
      petal(ctx, W * (a ? 0.05 : 0.075), W * 0.016, 1.3);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };
  for (const [x, y] of [[0.25, 0.5], [0.75, 0], [0.75, 1]] as const) wrapped(ctx, size, W * x, W * y, W * 0.4, motif);
  const m = ctx.getImageData(0, 0, size, size).data;
  const [colour, a] = canvas(size);
  const [rough, b] = canvas(size);
  const ci = a.createImageData(size, size);
  const ri = b.createImageData(size, size);
  const rand = rng(5);
  // slub: threads across, some heavier than the rest
  const slub = new Float32Array(size).map(() => (rand() - 0.5) * 0.09);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const k = m[i]! / 255;
      const thread = slub[y]! * (1 - k * 0.5) + (rand() - 0.5) * 0.06;
      const v = 255 * (0.66 + 0.27 * k + thread);
      ci.data.set([v, v, v, 255], i);
      const r = 255 * (0.78 - 0.33 * k + thread);
      ri.data.set([r, r, r, 255], i);
    }
  a.putImageData(ci, 0, 0);
  b.putImageData(ri, 0, 0);
  return { colour, rough };
}

/** A canvas as a repeating sRGB texture. */
export function canvasTexture(c: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}
