// The north wing's surfaces, drawn on canvases from a seed so they tile and look the same every
// visit: the pachinko parlour's indigo wave-pattern walls and its drinks machines' window of cans,
// the bingo hall's loud carpet, its wood-slat walls and drop-ceiling tiles, the Jade Room's moon
// gate painting, and the hall's pattern boards.

/** Small, fast, seeded PRNG (mulberry32). */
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

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, rand: () => number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 1 - amount / 2 + rand() * amount;
    d[i] = Math.min(255, d[i]! * n);
    d[i + 1] = Math.min(255, d[i + 1]! * n);
    d[i + 2] = Math.min(255, d[i + 2]! * n);
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * The parlour's walls: seigaiha, overlapping fans of concentric arcs, in pale gold and sky blue on
 * indigo. Rows are offset by half a fan, and the tile holds whole periods so it repeats cleanly.
 */
export function drawSeigaiha(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  ctx.fillStyle = '#161a3e';
  ctx.fillRect(0, 0, size, size);
  const cols = 4;
  const R = size / cols / 2;
  const rows = Math.round(size / (R / 2));
  const dy = size / rows;
  // bottom rows first: each row of fans covers the lower halves of the one above
  for (let j = -1; j <= rows + 1; j++) {
    const y = j * dy;
    const off = (j & 1) * R;
    for (let i = -1; i <= cols; i++) {
      const x = i * 2 * R + off;
      for (let k = 5; k >= 0; k--) {
        const r = (R * (k + 1)) / 6;
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = k === 5 ? '#161a3e' : k % 2 ? '#1c2150' : '#161a3e';
        ctx.fill();
        ctx.lineWidth = Math.max(1, size / 420);
        ctx.strokeStyle = k === 5 ? '#c9a45a' : k === 2 ? 'rgba(120,170,230,0.55)' : 'rgba(201,164,90,0.45)';
        ctx.beginPath();
        ctx.arc(x, y, r, Math.PI, 0);
        ctx.stroke();
      }
    }
  }
  grain(ctx, size, size, 0.08, rand);
  return c;
}

/** A drinks machine's window: four shelves of cans and bottles in their colours, a price under each. */
export function drawVendingFace(w: number, h: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f4f7fb');
  g.addColorStop(1, '#d8e2ee');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const colours = ['#d8262e', '#1f5fd0', '#f2b320', '#1c9a5a', '#e8e8e8', '#6a2c90', '#f07a1a', '#101014'];
  const shelves = 4;
  const per = 7;
  const sh = h / shelves;
  const cw = w / per;
  for (let j = 0; j < shelves; j++) {
    for (let i = 0; i < per; i++) {
      const col = colours[Math.floor(rand() * colours.length)]!;
      const x = i * cw + cw * 0.18;
      const bottle = rand() < 0.3;
      const top = j * sh + sh * (bottle ? 0.12 : 0.24);
      const bw = cw * 0.64;
      // the can (or a bottle's shoulders), a band of white across it, a highlight down one side
      ctx.fillStyle = col;
      ctx.fillRect(x, top, bw, j * sh + sh * 0.72 - top);
      if (bottle) {
        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(x + bw * 0.3, top - sh * 0.06, bw * 0.4, sh * 0.08);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(x, top + (j * sh + sh * 0.72 - top) * 0.45, bw, sh * 0.07);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + bw * 0.12, top + 2, bw * 0.1, j * sh + sh * 0.7 - top);
      // the price tag and its button
      ctx.fillStyle = '#101418';
      ctx.fillRect(i * cw + cw * 0.12, j * sh + sh * 0.78, cw * 0.76, sh * 0.12);
      ctx.fillStyle = '#58f08a';
      ctx.font = `600 ${Math.round(sh * 0.09)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(100 + Math.floor(rand() * 5) * 10), i * cw + cw / 2, j * sh + sh * 0.84);
    }
    ctx.fillStyle = '#9aa6b4';
    ctx.fillRect(0, j * sh + sh * 0.93, w, sh * 0.04);
  }
  return c;
}

/** The bingo hall's carpet: a navy ground thick with confetti, rings, squiggles and stars in bright colours. */
export function drawBingoCarpet(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  ctx.fillStyle = '#16183a';
  ctx.fillRect(0, 0, size, size);
  const colours = ['#178a86', '#c0522a', '#962e72', '#c89a28', '#5446a8', '#2a7a3a'];
  const s = size / 1024;
  // every shape is drawn at its spot and again across any edge it crosses, so the tile repeats
  const wrap = (x: number, y: number, r: number, fn: (x: number, y: number) => void) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) if (x + ox > -r && x + ox < size + r && y + oy > -r && y + oy < size + r) fn(x + ox, y + oy);
  };
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const col = colours[Math.floor(rand() * colours.length)]!;
    const kind = rand();
    const r = (9 + rand() * 15) * s;
    const rot = rand() * Math.PI * 2;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 4.5 * s;
    ctx.lineCap = 'round';
    wrap(x, y, r * 2, (px, py) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      if (kind < 0.3) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind < 0.55) {
        // a squiggle
        ctx.beginPath();
        ctx.moveTo(-r * 1.4, 0);
        for (let k = 0; k <= 4; k++) ctx.quadraticCurveTo(-r * 1.4 + (k + 0.5) * r * 0.7, (k % 2 ? 1 : -1) * r * 0.6, -r * 1.4 + (k + 1) * r * 0.7, 0);
        ctx.stroke();
      } else if (kind < 0.75) {
        // a star
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const rr = k % 2 ? r * 0.42 : r;
          ctx.lineTo(Math.sin(a) * rr, -Math.cos(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        // a dash and a dot
        ctx.fillRect(-r, -r * 0.18, r * 1.3, r * 0.36);
        ctx.beginPath();
        ctx.arc(r * 0.8, 0, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }
  grain(ctx, size, size, 0.14, rand);
  return c;
}

/** The bingo hall's walls: warm wood slats with dark grooves between them. */
export function drawSlats(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  const n = 12;
  const sw = size / n;
  for (let i = 0; i < n; i++) {
    const v = rand() * 7;
    // (2.1: painted a pale mint; it was bare orange boards, over an orange wainscot)
    ctx.fillStyle = `rgb(${168 + v},${187 + v},${174 + v})`;
    ctx.fillRect(i * sw, 0, sw, size);
    // the grain along each slat, faint under the paint
    for (let k = 0; k < 6; k++) {
      ctx.strokeStyle = `rgba(70,96,84,${0.05 + rand() * 0.06})`;
      ctx.lineWidth = Math.max(1, size / 512);
      const x = i * sw + rand() * sw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rand() - 0.5) * sw * 0.3, size / 3, x + (rand() - 0.5) * sw * 0.3, (2 * size) / 3, x, size);
      ctx.stroke();
    }
    ctx.fillStyle = '#5d7468';
    ctx.fillRect(i * sw, 0, Math.max(2, sw * 0.05), size);
  }
  grain(ctx, size, size, 0.08, rand);
  return c;
}

/** A ridge line across `n` points: a broken fractal, 0 to 1, its peaks sharp and its valleys soft. */
function ridge(n: number, rand: () => number, rough: number): number[] {
  const y = new Array<number>(n + 1).fill(0);
  let amp = 1;
  for (let span = n / 4; span >= 1; span /= 2) {
    const knots = Array.from({ length: Math.ceil(n / span) + 2 }, () => rand());
    for (let i = 0; i <= n; i++) {
      const k = Math.floor(i / span);
      const t = i / span - k;
      const v = knots[k]! + (knots[k + 1]! - knots[k]!) * t;
      y[i]! += amp * (1 - Math.abs(2 * v - 1));
    }
    amp *= rough;
  }
  const top = Math.max(...y);
  const low = Math.min(...y);
  return y.map((v) => (v - low) / (top - low));
}

/**
 * The moon gate's painting: mountains in ink washes over gold leaf, a pine leaning off a crag, mist
 * between the ridges, a red sun and a seal. Drawn square; the gate shows the circle inside it.
 */
export function drawLandscape(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  const S = (v: number) => v * size;
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#d9b765');
  g.addColorStop(0.55, '#ecd595');
  g.addColorStop(1, '#c79d50');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // gold leaf squares, laid slightly out of true
  const leaf = size / 9;
  for (let i = -1; i < 10; i++) {
    for (let j = -1; j < 10; j++) {
      const [x, y] = [i * leaf + (rand() - 0.5) * 3, j * leaf + (rand() - 0.5) * 3];
      ctx.fillStyle = rand() < 0.5 ? `rgba(255,240,186,${rand() * 0.2})` : `rgba(140,92,26,${rand() * 0.12})`;
      ctx.fillRect(x, y, leaf, leaf);
      ctx.strokeStyle = 'rgba(128,88,30,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, leaf, leaf);
    }
  }
  // the sun, behind the far range
  ctx.fillStyle = 'rgba(186,44,30,0.88)';
  ctx.beginPath();
  ctx.arc(S(0.67), S(0.3), S(0.085), 0, Math.PI * 2);
  ctx.fill();
  // five ranges, the farthest palest: each a wash down from its ridge, dry strokes on its faces, mist at its foot
  const N = 128;
  for (let k = 0; k < 5; k++) {
    const near = k / 4;
    const foot = 0.56 + near * 0.36;
    const tall = 0.2 + (k === 1 ? 0.14 : 0) - near * 0.05;
    const line = ridge(N, rand, 0.46).map((v, i) => foot - tall * v * (0.55 + 0.45 * Math.sin((i / N) * Math.PI * (1.3 + k * 0.4) + k * 2.1) ** 2));
    const ink = [[96, 104, 96], [74, 86, 80], [52, 66, 60], [34, 46, 42], [20, 26, 24]][k]!;
    const wash = ctx.createLinearGradient(0, S(foot - tall), 0, S(foot + 0.05));
    const a = 0.42 + near * 0.5;
    wash.addColorStop(0, `rgba(${ink},${a})`);
    wash.addColorStop(0.6, `rgba(${ink},${a * 0.62})`);
    wash.addColorStop(1, `rgba(${ink},${k === 4 ? a : 0})`);
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.moveTo(0, size);
    line.forEach((y, i) => ctx.lineTo(S(i / N), S(y)));
    ctx.lineTo(size, size);
    ctx.closePath();
    ctx.fill();
    ctx.lineCap = 'round';
    for (let i = 1; i < N; i++) {
      // the ridge itself, in broken ink, and the strokes that fall from it
      if (rand() < 0.86) {
        ctx.strokeStyle = `rgba(${ink},${0.3 + near * 0.45 + rand() * 0.2})`;
        ctx.lineWidth = S(0.0016 + rand() * 0.0034);
        ctx.beginPath();
        ctx.moveTo(S((i - 1) / N), S(line[i - 1]!));
        ctx.lineTo(S(i / N), S(line[i]!));
        ctx.stroke();
      }
      if (rand() < 0.62) {
        const down = tall * (0.1 + rand() * 0.45);
        const lean = (line[i]! > line[i - 1]! ? 1 : -1) * (0.2 + rand() * 0.4);
        ctx.strokeStyle = `rgba(${ink},${0.1 + near * 0.2 + rand() * 0.12})`;
        ctx.lineWidth = S(0.002 + rand() * 0.005);
        ctx.beginPath();
        ctx.moveTo(S(i / N), S(line[i]! + 0.004));
        ctx.quadraticCurveTo(S(i / N + down * lean * 0.3), S(line[i]! + down * 0.5), S(i / N + down * lean), S(line[i]! + down));
        ctx.stroke();
      }
    }
  }
  // a crag on the left and the pine leaning off it
  ctx.fillStyle = 'rgba(18,22,20,0.94)';
  ctx.beginPath();
  ctx.moveTo(0, size);
  for (const [x, y] of [[0.06, 0.7], [0.12, 0.66], [0.17, 0.69], [0.2, 0.75], [0.25, 0.77], [0.29, 0.84], [0.36, 0.88], [0.42, 1]] as const) ctx.lineTo(S(x + (rand() - 0.5) * 0.01), S(y));
  ctx.closePath();
  ctx.fill();
  const limb = (pts: readonly (readonly [number, number])[], w0: number, w1: number) => {
    for (let i = 0; i < 40; i++) {
      const at = (t: number) => {
        const u = 1 - t;
        return [0, 1].map((q) => u * u * u * pts[0]![q]! + 3 * u * u * t * pts[1]![q]! + 3 * u * t * t * pts[2]![q]! + t * t * t * pts[3]![q]!) as [number, number];
      };
      const [x0, y0] = at(i / 40);
      const [x1, y1] = at((i + 1) / 40);
      ctx.strokeStyle = '#1a1713';
      ctx.lineWidth = S(w0 + ((w1 - w0) * i) / 40) * (0.85 + rand() * 0.3);
      ctx.beginPath();
      ctx.moveTo(S(x0), S(y0));
      ctx.lineTo(S(x1), S(y1));
      ctx.stroke();
    }
  };
  limb([[0.15, 0.7], [0.18, 0.56], [0.24, 0.52], [0.36, 0.4]], 0.026, 0.01);
  limb([[0.22, 0.55], [0.28, 0.55], [0.36, 0.55], [0.45, 0.51]], 0.012, 0.004);
  limb([[0.2, 0.58], [0.17, 0.5], [0.15, 0.45], [0.12, 0.42]], 0.012, 0.004);
  limb([[0.31, 0.45], [0.36, 0.44], [0.42, 0.42], [0.48, 0.38]], 0.009, 0.003);
  // its needles, in flat clouds of short strokes fanning up
  for (const [px, py, w] of [[0.36, 0.385, 0.1], [0.45, 0.5, 0.09], [0.13, 0.41, 0.085], [0.48, 0.375, 0.07], [0.27, 0.47, 0.07], [0.33, 0.55, 0.06]] as const) {
    for (let i = 0; i < 300; i++) {
      const t = rand() * 2 - 1;
      const x = px + t * w;
      const y = py + (rand() - 0.75) * w * 0.44 * Math.sqrt(1 - t * t);
      const a = -Math.PI / 2 + (rand() - 0.5) * 1.9;
      const l = 0.007 + rand() * 0.011;
      ctx.strokeStyle = rand() < 0.3 ? 'rgba(52,84,58,0.7)' : 'rgba(18,34,26,0.75)';
      ctx.lineWidth = S(0.0022);
      ctx.beginPath();
      ctx.moveTo(S(x), S(y));
      ctx.lineTo(S(x + Math.cos(a) * l), S(y + Math.sin(a) * l));
      ctx.stroke();
    }
  }
  // cranes over the valley
  ctx.strokeStyle = 'rgba(40,34,28,0.8)';
  ctx.lineWidth = S(0.0034);
  for (const [x, y, k] of [[0.5, 0.2, 1], [0.56, 0.235, 0.8], [0.45, 0.25, 0.7]] as const) {
    ctx.beginPath();
    ctx.moveTo(S(x - 0.03 * k), S(y - 0.012 * k));
    ctx.quadraticCurveTo(S(x - 0.012 * k), S(y - 0.016 * k), S(x), S(y));
    ctx.quadraticCurveTo(S(x + 0.012 * k), S(y - 0.02 * k), S(x + 0.032 * k), S(y - 0.02 * k));
    ctx.stroke();
  }
  // the seal
  ctx.fillStyle = '#a8231c';
  ctx.fillRect(S(0.8), S(0.7), S(0.045), S(0.045));
  ctx.strokeStyle = '#f0d8a0';
  ctx.lineWidth = S(0.004);
  ctx.strokeRect(S(0.8065), S(0.7065), S(0.032), S(0.032));
  ctx.beginPath();
  ctx.moveTo(S(0.8225), S(0.71));
  ctx.lineTo(S(0.8225), S(0.735));
  ctx.moveTo(S(0.813), S(0.7225));
  ctx.lineTo(S(0.832), S(0.7225));
  ctx.stroke();
  grain(ctx, size, size, 0.07, rand);
  return c;
}

/** The winning patterns, as the hall's boards show them: which of the 25 squares light. */
export const BOARD_PATTERNS: { name: string; cells: (r: number, c: number) => boolean }[] = [
  { name: 'LINE', cells: (r) => r === 2 },
  { name: 'FOUR CORNERS', cells: (r, c) => (r === 0 || r === 4) && (c === 0 || c === 4) },
  { name: 'BLACKOUT', cells: () => true },
];

/**
 * The bingo hall's pattern boards, side by side in one canvas (a board a third of its width): a
 * black face, BINGO across the top, the 5 x 5 grid with the pattern's squares lit and the free
 * middle starred, the pattern's name under it.
 */
export function drawPatternBoards(bw: number, bh: number): HTMLCanvasElement {
  const n = BOARD_PATTERNS.length;
  const [c, ctx] = canvas(bw * n, bh);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  BOARD_PATTERNS.forEach((p, k) => {
    const x0 = k * bw;
    ctx.fillStyle = '#0c0b10';
    ctx.fillRect(x0, 0, bw, bh);
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = bw * 0.02;
    ctx.strokeRect(x0 + bw * 0.03, bh * 0.025, bw * 0.94, bh * 0.95);
    const cell = (bw * 0.8) / 5;
    const gx = x0 + bw * 0.1;
    const gy = bh * 0.2;
    ctx.font = `700 ${Math.round(cell * 0.62)}px "Barlow Condensed", sans-serif`;
    'BINGO'.split('').forEach((ch, i) => {
      ctx.fillStyle = ['#3aa0ff', '#ff4a4a', '#f2f2f2', '#3ad06a', '#ffcf3a'][i]!;
      ctx.fillText(ch, gx + (i + 0.5) * cell, bh * 0.12);
    });
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 5; col++) {
        const on = p.cells(r, col);
        const cx = gx + (col + 0.5) * cell;
        const cy = gy + (r + 0.5) * cell;
        ctx.fillStyle = on ? '#ffb43a' : '#2a2630';
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
        ctx.fill();
        if (on) {
          ctx.fillStyle = '#fff2c8';
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        if (r === 2 && col === 2) {
          ctx.fillStyle = on ? '#6a2a00' : '#c9a24a';
          ctx.font = `700 ${Math.round(cell * 0.3)}px "Barlow Condensed", sans-serif`;
          ctx.fillText('FREE', cx, cy);
        }
      }
    }
    ctx.fillStyle = '#ffe2a0';
    ctx.font = `700 ${Math.round(bh * 0.07)}px "Barlow Condensed", sans-serif`;
    ctx.fillText(p.name, x0 + bw / 2, bh * 0.9);
  });
  return c;
}

/** The Jade Room's ceiling: a coffer of red lacquer framed in gold, a gold flower in its middle. */
export function drawLacquerCoffer(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = '#2a0808';
  ctx.fillRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.6);
  g.addColorStop(0, '#6a1410');
  g.addColorStop(1, '#3a0a0a');
  ctx.fillStyle = g;
  ctx.fillRect(size * 0.08, size * 0.08, size * 0.84, size * 0.84);
  ctx.strokeStyle = '#b8883a';
  ctx.lineWidth = size * 0.02;
  ctx.strokeRect(size * 0.08, size * 0.08, size * 0.84, size * 0.84);
  ctx.lineWidth = size * 0.008;
  ctx.strokeRect(size * 0.14, size * 0.14, size * 0.72, size * 0.72);
  // the flower: eight petals round a ring
  ctx.fillStyle = '#c8983e';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(size / 2 + Math.cos(a) * size * 0.1, size / 2 + Math.sin(a) * size * 0.1, size * 0.07, size * 0.03, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.04, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** Still water lit from below: a dark pool under a net of soft light, thin where its cells meet. One repeating tile. */
export function drawRipples(size: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(911);
  const G = 10;
  const at = Array.from({ length: G * G }, () => [rand(), rand()] as const);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // each pixel's nearest and next nearest cell middles, the tile wrapped round
      const u = (x / size) * G + 0.16 * Math.sin((y / size) * Math.PI * 4);
      const v = (y / size) * G + 0.16 * Math.sin((x / size) * Math.PI * 4);
      const cx = Math.floor(u);
      const cy = Math.floor(v);
      let f1 = 9;
      let f2 = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const p = at[(((cy + j) % G) + G) % G * G + ((((cx + i) % G) + G) % G)]!;
          const e = Math.hypot(cx + i + p[0] - u, cy + j + p[1] - v);
          if (e < f1) [f1, f2] = [e, f1];
          else if (e < f2) f2 = e;
        }
      }
      const edge = Math.max(0, 1 - (f2 - f1) / 0.42);
      const net = edge ** 3 * 0.42 + (1 - f1) * 0.2;
      const i = (y * size + x) * 4;
      d[i] = 14 + net * 120;
      d[i + 1] = 58 + net * 140;
      d[i + 2] = 66 + net * 138;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * A stream off a fountain's lip: threads of white running down a clear sheet, gone at both its sides.
 * The tile runs on from top to bottom (it's scrolled), and holds three streams side by side so
 * neighbours differ.
 */
export function drawFalls(w: number, h: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const rand = rng(seed);
  const one = w / 3;
  for (let k = 0; k < 3; k++) {
    const body = ctx.createLinearGradient(k * one, 0, (k + 1) * one, 0);
    for (const [at, a] of [[0, 0], [0.2, 0.2], [0.5, 0.3], [0.8, 0.2], [1, 0]] as const) body.addColorStop(at, `rgba(196,226,232,${a})`);
    ctx.fillStyle = body;
    ctx.fillRect(k * one, 0, one, h);
    for (let i = 0; i < 34; i++) {
      const t = 0.08 + rand() * 0.84;
      const x = (k + t) * one;
      const lw = 0.6 + rand() * 1.9;
      const y0 = rand() * h;
      const len = h * (0.14 + rand() * 0.5);
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      const a = (0.3 + rand() * 0.65) * Math.sin(t * Math.PI) ** 0.6;
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.35 + rand() * 0.3, `rgba(244,252,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y0, lw, len);
      const up = ctx.createLinearGradient(0, y0 - h, 0, y0 - h + len);
      up.addColorStop(0, 'rgba(255,255,255,0)');
      up.addColorStop(0.5, `rgba(244,252,255,${a})`);
      up.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = up;
      ctx.fillRect(x, y0 - h, lw, len);
    }
  }
  return c;
}

/** The white water where streams land: bubbles crowding the middle of a strip that runs round the ring. */
export function drawFoam(w: number, h: number): HTMLCanvasElement {
  const [c, ctx] = canvas(w, h);
  const rand = rng(337);
  for (let i = 0; i < 2600; i++) {
    const t = (rand() + rand() + rand()) / 3;
    const x = rand() * w;
    const r = 0.5 + rand() * 1.9;
    ctx.fillStyle = `rgba(240,250,252,${(0.1 + rand() * 0.4) * Math.sin(t * Math.PI) ** 2})`;
    for (const o of [0, w, -w]) {
      ctx.beginPath();
      ctx.arc(x + o, t * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}
