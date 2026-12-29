// The flight on a canvas: the curve m(t) = e^(0.00006 t) drawn from the launch to now, with axes
// that stretch as it climbs (so the rocket rides at about four fifths of the width and height),
// the rocket at the tip along the tangent, stars streaming past, and a burst where it crashes.
//
// Smooth. Everything here is a continuous function of one number, the time since launch: the tip
// is the curve itself at that time (the whole hundredths on show are only ever text), the axes ease
// from still to stretching instead of switching, the grid's lines glide and fade in and out by how
// close together they are, and the rocket's angle is the curve's own slope. So as long as the time
// advances evenly (clock.ts), so does the picture. The glow under the line is two wide faint
// strokes: a canvas shadow of the same look costs several milliseconds a frame on a phone.

import { CAP, RATE } from '../../../../shared/src/games/crash/rules.ts';
import { calm, calmScale, wave } from '../../app/comfort.ts';

export interface Frame {
  phase: 'idle' | 'betting' | 'running' | 'crashed';
  /** ms since the launch (running and crashed), as fine as the clock gives it. */
  t: number;
  /** Betting: how much of the window is left, 1 to 0. */
  window: number;
}

const M = { left: 58, right: 26, top: 24, bottom: 36 };
/** A graph this narrow is a phone's (crash.css), drawn at about two thirds: its labels are larger. */
const NARROW = 780;
/** The points the curve is drawn with: enough that the steepest flight still bends smoothly. */
const SAMPLES = 180;
const LINE = '#ffb020';
const LINE_CRASHED = '#ff5a5f';
/** The axes before they stretch: the time across, and the multiplier up from 1×. */
const X_MIN = 8_000;
const Y_MIN = 0.8;
/** Where along each axis the tip rides once they do. */
const X_AT = 0.82;
const Y_AT = 0.78;

/** The larger of the two, with a rounded corner where they meet instead of a kink. */
export function easeMax(a: number, b: number): number {
  const top = Math.max(a, b);
  const r = Math.min(a, b) / top;
  return top * (1 + r ** 6) ** (1 / 6);
}

/** The axes' lengths `t` ms in: the time across, and how far above 1× the top is. */
export function axes(t: number): { x: number; y: number } {
  const m = Math.min(CAP / 100, Math.exp(RATE * t));
  return { x: easeMax(X_MIN, t / X_AT), y: easeMax(Y_MIN, (m - 1) / Y_AT) };
}

/**
 * Round steps, 1 and 5 times the powers of ten, from the first that is at least `min`. Each is a
 * multiple of the one before, so as a fine step fades out the lines left are ones already there.
 */
export function steps(min: number, count: number): number[] {
  const out: number[] = [];
  let p = 10 ** Math.floor(Math.log10(min) + 1e-9);
  for (;;) {
    for (const k of [1, 5]) {
      if (k * p >= min * (1 - 1e-9)) out.push(k * p);
      if (out.length === count) return out;
    }
    p *= 10;
  }
}

/** The most lines a grid shows across its span, and where they start to fade. */
const LINES = 12;
const FULL = 8;
const gridShow = (lines: number): number => Math.min(1, Math.max(0, (LINES - lines) / (LINES - FULL)));

interface Star {
  x: number;
  y: number;
  /** How near: nearer ones pass faster, longer and brighter. */
  z: number;
}

/** The same sky every time: one star somewhere in each cell of an 8 × 6 grid. */
const STARS: Star[] = Array.from({ length: 48 }, (_, i) => {
  const r = (k: number) => {
    const s = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  return { x: ((i % 8) + r(1)) / 8, y: (Math.floor(i / 8) + r(2)) / 6, z: 0.25 + 0.75 * r(3) };
});

const wrap = (v: number): number => v - Math.floor(v);

export class CrashGraph {
  readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** When the burst started (performance.now()), and where. */
  private burst: { at: number; x: number; y: number } | null = null;
  /** The curve's points, x and y in turn, reused every frame. */
  private readonly pts = new Float64Array((SAMPLES + 1) * 2);

  constructor() {
    this.canvas.className = 'cs-canvas';
    this.g = this.canvas.getContext('2d')!;
  }

  /** Size the backing store to the element (design pixels), `scale` screen pixels to each. */
  resize(width: number, height: number, scale = window.devicePixelRatio || 1): void {
    // a phone draws the graph small on a dense screen: 2 is past what an eye can tell there
    const dpr = Math.min(2, Math.max(0.75, scale));
    if (width === this.w && height === this.h && Math.abs(dpr - this.dpr) < 0.06) return;
    this.w = width;
    this.h = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
  }

  /** Blow the rocket up at the tip of the curve (the next draws show the burst). */
  explode(): void {
    this.burst = { at: performance.now(), x: NaN, y: NaN };
  }

  clearBurst(): void {
    this.burst = null;
  }

  draw(f: Frame): void {
    const { g, w, h } = this;
    if (w === 0) return;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const pw = w - M.left - M.right;
    const ph = h - M.top - M.bottom;
    const flying = f.phase === 'running' || f.phase === 'crashed';
    const t = flying ? Math.max(0, f.t) : 0;
    const m = Math.min(CAP / 100, Math.exp(RATE * t));
    const span = axes(t);
    const base = M.top + ph;
    const X = (ms: number) => M.left + (ms / span.x) * pw;
    const Y = (mult: number) => base - ((mult - 1) / span.y) * ph;

    this.sky(t, pw, ph, f.phase === 'crashed');
    this.grid(span, pw, ph, X, Y);

    if (!flying) {
      // On the pad, nose up and a little forward; in the window's last moments the engine lights.
      const light = f.phase === 'betting' ? Math.min(1, Math.max(0, (0.22 - f.window) / 0.22)) : 0;
      const now = performance.now();
      const shake = calm() ? 0 : light * 0.9;
      this.rocket(X(0) + 26 + Math.sin(now / 21) * shake, Y(1) - 34 + Math.cos(now / 17) * shake, -Math.PI / 2 + 0.45, now, light);
      return;
    }

    const color = f.phase === 'crashed' ? LINE_CRASHED : LINE;
    const pts = this.pts;
    for (let i = 0; i <= SAMPLES; i++) {
      const s = (t * i) / SAMPLES;
      pts[i * 2] = X(s);
      pts[i * 2 + 1] = Y(Math.min(m, Math.exp(RATE * s)));
    }
    const tipX = pts[SAMPLES * 2]!;
    const tipY = pts[SAMPLES * 2 + 1]!;
    const trace = () => {
      for (let i = 0; i <= SAMPLES; i++) g.lineTo(pts[i * 2]!, pts[i * 2 + 1]!);
    };
    // Strongest along the baseline, where the area is wide, and gone by the tip: a steep curve
    // would otherwise leave a bright column under it.
    const fill = g.createLinearGradient(0, base, 0, Math.min(base - 1, tipY));
    fill.addColorStop(0, f.phase === 'crashed' ? 'rgba(255, 90, 95, 0.22)' : 'rgba(255, 176, 32, 0.24)');
    fill.addColorStop(1, 'rgba(255, 176, 32, 0)');
    g.beginPath();
    g.moveTo(M.left, base);
    trace();
    g.lineTo(tipX, base);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.beginPath();
    g.moveTo(pts[0]!, pts[1]!);
    trace();
    g.strokeStyle = color;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [width, alpha] of [[17, 0.1], [10, 0.18], [5, 1]] as const) {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.stroke();
    }
    g.globalAlpha = 1;

    if (f.phase === 'crashed') {
      if (this.burst && Number.isNaN(this.burst.x)) {
        this.burst.x = tipX;
        this.burst.y = tipY;
      }
      this.explosion(tipX, tipY);
      return;
    }
    // The curve's own slope at the tip, in pixels: across 1/span.x and up m·RATE/span.y per ms.
    // The rocket sits a little ahead, so the line ends in its body and not on its nose.
    const angle = Math.atan2(-((m * RATE) / span.y) * ph, pw / span.x);
    this.rocket(tipX + Math.cos(angle) * 16, tipY + Math.sin(angle) * 16, angle, performance.now(), 1);
  }

  /** Stars drifting back and down past the flight, faster and longer the higher it is. */
  private sky(t: number, pw: number, ph: number, over: boolean): void {
    const g = this.g;
    // the distance flown: an even pace that gathers a little, still finite at any multiplier
    const flown = t / 26_000 + (t / 60_000) ** 2;
    const pace = Math.min(1, t / 30_000);
    const quiet = calmScale(0.3);
    g.lineCap = 'round';
    for (const s of STARS) {
      const x = M.left + wrap(s.x - flown * s.z * (quiet < 1 ? 0.3 : 1)) * pw;
      const y = M.top + wrap(s.y + flown * 0.55 * s.z * (quiet < 1 ? 0.3 : 1)) * ph;
      const long = 1 + (over ? 0 : pace * 13 * s.z * quiet);
      // fading at the plot's edges, so none blinks out as it wraps round
      const edge = Math.min(1, (x - M.left) / 40, (M.left + pw - x) / 40, (y - M.top) / 30, (M.top + ph - y) / 30);
      if (edge <= 0) continue;
      g.strokeStyle = `rgba(178, 208, 232, ${(0.34 * s.z * edge).toFixed(3)})`;
      g.lineWidth = 0.8 + s.z;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + long, y - long * 0.55);
      g.stroke();
    }
  }

  /** The grid and its labels. Lines crowding together fade out while a rounder step fades in. */
  private grid(span: { x: number; y: number }, pw: number, ph: number, X: (ms: number) => number, Y: (mult: number) => number): void {
    const { g, w, h } = this;
    const base = M.top + ph;
    g.font = `600 ${w < NARROW ? 19 : 13}px system-ui, sans-serif`;
    g.textRendering = 'geometricPrecision';
    g.lineWidth = 1;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };
    const drawn = new Set<number>();
    // roundest step first: a finer one only adds the lines between
    for (const step of steps(span.y / LINES, 3).reverse()) {
      const show = gridShow(span.y / step);
      if (show <= 0.02) continue;
      const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
      for (let i = 1; i * step <= span.y; i++) {
        const v = i * step;
        const key = Math.round(v * 1e4);
        if (drawn.has(key)) continue;
        drawn.add(key);
        const y = Y(1 + v);
        // a line near the top slides out of sight rather than vanish at the edge
        const a = show * Math.min(1, (y - M.top + 10) / 26);
        if (a <= 0) continue;
        g.globalAlpha = a;
        g.strokeStyle = 'rgba(47, 69, 83, 0.55)';
        line(M.left, y, M.left + pw, y);
        g.fillStyle = '#8b9cb0';
        g.fillText(`${(1 + v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}×`, M.left - 10, y);
      }
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#2f4553';
    line(M.left, base, M.left + pw, base);
    g.fillStyle = '#8b9cb0';
    g.fillText('1×', M.left - 10, base);

    g.textAlign = 'center';
    g.textBaseline = 'top';
    drawn.clear();
    const secs = span.x / 1000;
    for (const step of steps(Math.max(1, secs / LINES), 3).reverse()) {
      const show = gridShow(secs / step);
      if (show <= 0.02) continue;
      for (let i = 0; i * step <= secs; i++) {
        const s = i * step;
        if (drawn.has(s)) continue;
        drawn.add(s);
        const x = X(s * 1000);
        g.globalAlpha = s === 0 ? 1 : show * Math.min(1, (M.left + pw - x + 8) / 26);
        g.strokeStyle = 'rgba(47, 69, 83, 0.35)';
        line(x, M.top, x, base);
        g.fillStyle = '#8b9cb0';
        g.fillText(`${s}s`, x, Math.min(base + 10, h - 20));
      }
    }
    g.globalAlpha = 1;
  }

  /** A small rocket pointing along `angle`, nose at (x, y), its engine burning at `thrust` 0 to 1. */
  private rocket(x: number, y: number, angle: number, now: number, thrust: number): void {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    if (thrust > 0) {
      // two flickers out of step, so the flame licks rather than pulses
      const flick = 0.8 + 0.13 * wave(now / 47) + 0.07 * wave(now / 19);
      const long = (30 + 20 * flick) * thrust;
      const glow = g.createRadialGradient(-40, 0, 0, -40, 0, 46);
      glow.addColorStop(0, `rgba(255, 170, 60, ${0.32 * thrust * calmScale(0.5)})`);
      glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
      g.fillStyle = glow;
      g.fillRect(-90, -46, 96, 92);
      const flame = g.createLinearGradient(-32, 0, -34 - long, 0);
      flame.addColorStop(0, '#fff6cf');
      flame.addColorStop(0.35, '#ffbe3d');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      g.fillStyle = flame;
      g.beginPath();
      g.moveTo(-31, -6);
      g.bezierCurveTo(-40, -8, -32 - long * 0.6, -3, -33 - long, 0);
      g.bezierCurveTo(-32 - long * 0.6, 3, -40, 8, -31, 6);
      g.closePath();
      g.fill();
    }
    // body
    const body = g.createLinearGradient(0, -8, 0, 8);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.45, '#dfe7ef');
    body.addColorStop(1, '#8fa2b6');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-7, -8.5, -24, -7.5);
    g.lineTo(-32, -6);
    g.lineTo(-32, 6);
    g.lineTo(-24, 7.5);
    g.quadraticCurveTo(-7, 8.5, 0, 0);
    g.closePath();
    g.fill();
    // nose, fins and window
    g.fillStyle = '#ff5a5f';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-3.4, -4.4, -8, -6.1);
    g.quadraticCurveTo(-6.6, 0, -8, 6.1);
    g.quadraticCurveTo(-3.4, 4.4, 0, 0);
    g.closePath();
    g.moveTo(-22, -7.5);
    g.quadraticCurveTo(-29, -10, -35, -15);
    g.lineTo(-31, -6);
    g.closePath();
    g.moveTo(-22, 7.5);
    g.quadraticCurveTo(-29, 10, -35, 15);
    g.lineTo(-31, 6);
    g.closePath();
    g.fill();
    g.fillStyle = '#243746';
    g.beginPath();
    g.arc(-14.5, 0, 4.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#39a0ff';
    g.beginPath();
    g.arc(-14.5, 0, 3.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.75)';
    g.beginPath();
    g.arc(-15.4, -1, 0.9, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  /** Rings and sparks spreading from where the rocket was, fading over about a second. */
  private explosion(x: number, y: number): void {
    const g = this.g;
    const age = this.burst ? (performance.now() - this.burst.at) / 1000 : 1;
    const k = Math.min(1, age / 0.9);
    const bx = this.burst && !Number.isNaN(this.burst.x) ? this.burst.x : x;
    const by = this.burst && !Number.isNaN(this.burst.y) ? this.burst.y : y;
    if (k < 1) {
      // calm (app/comfort.ts): the same burst, well under half as bright
      const a = (1 - k) * calmScale(0.4);
      const r = 8 + 60 * (1 - (1 - k) ** 3);
      const glow = g.createRadialGradient(bx, by, 0, bx, by, r);
      glow.addColorStop(0, `rgba(255, 241, 168, ${0.9 * a})`);
      glow.addColorStop(0.35, `rgba(255, 140, 40, ${0.7 * a})`);
      glow.addColorStop(1, 'rgba(255, 60, 40, 0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(bx, by, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(255, 90, 95, ${a})`;
      g.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3;
        const r0 = r * 0.55;
        const r1 = r * 0.95;
        g.beginPath();
        g.moveTo(bx + Math.cos(a) * r0, by + Math.sin(a) * r0);
        g.lineTo(bx + Math.cos(a) * r1, by + Math.sin(a) * r1);
        g.stroke();
      }
    }
    // the wreck stays as a dull ember
    g.fillStyle = '#ff5a5f';
    g.beginPath();
    g.arc(bx, by, 5, 0, Math.PI * 2);
    g.fill();
  }
}
