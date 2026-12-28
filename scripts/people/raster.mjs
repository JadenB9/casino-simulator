// Drawing triangles into texture space: which triangle covers each texel, where that texel is on
// the body, and filling the texels nothing covers from their nearest neighbour (so filtering and
// mipmaps never pull in the background).

/**
 * Rasterize a part's triangles over a size x size texture. `each(t, i, a, b, c)` is called for
 * every covered texel `i` with its triangle and barycentric weights.
 */
export function raster(uv, n, size, each) {
  for (let t = 0; t < n / 3; t++) {
    const k = t * 6;
    const ax = uv[k] * size - 0.5;
    const ay = uv[k + 1] * size - 0.5;
    const bx = uv[k + 2] * size - 0.5;
    const by = uv[k + 3] * size - 0.5;
    const cx = uv[k + 4] * size - 0.5;
    const cy = uv[k + 5] * size - 0.5;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
        const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
        const c = 1 - a - b;
        if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue;
        each(t, y * size + x, a, b, c);
      }
    }
  }
}

/** For each texel, the nearest covered one (a breadth-first flood from the covered texels). */
export function nearest(covered, size) {
  const from = new Int32Array(size * size).fill(-1);
  let front = [];
  for (let i = 0; i < from.length; i++) {
    if (covered[i]) {
      from[i] = i;
      front.push(i);
    }
  }
  while (front.length) {
    const next = [];
    for (const i of front) {
      const x = i % size;
      const y = (i / size) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        if (from[j] >= 0) continue;
        from[j] = from[i];
        next.push(j);
      }
    }
    front = next;
  }
  return from;
}

/** A box blur of a float image over covered texels only, `r` texels each way, run twice. */
export function blur(src, covered, size, r) {
  let v = Float32Array.from(src, (x, i) => (covered[i] ? x : 0));
  let w = Float32Array.from(covered, (c) => (c ? 1 : 0));
  const pass = (a, step, line) => {
    const out = new Float32Array(a.length);
    for (let l = 0; l < size; l++) {
      const at = l * line;
      let sum = 0;
      for (let k = 0; k <= r && k < size; k++) sum += a[at + k * step];
      for (let k = 0; k < size; k++) {
        out[at + k * step] = sum;
        if (k + r + 1 < size) sum += a[at + (k + r + 1) * step];
        if (k - r >= 0) sum -= a[at + (k - r) * step];
      }
    }
    return out;
  };
  for (let k = 0; k < 2; k++) {
    v = pass(pass(v, 1, size), size, 1);
    w = pass(pass(w, 1, size), size, 1);
    // keep the numbers near 1
    const s = 1 / ((2 * r + 1) * (2 * r + 1));
    for (let i = 0; i < v.length; i++) {
      v[i] *= s;
      w[i] *= s;
    }
  }
  return Float32Array.from(v, (x, i) => (w[i] > 1e-6 ? x / w[i] : 0));
}

export const toLinear = (b) => {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const toSrgb = (l) => {
  const c = Math.min(1, Math.max(0, l));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
};
export const LIN = Float32Array.from({ length: 256 }, (_, i) => toLinear(i));
export const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
