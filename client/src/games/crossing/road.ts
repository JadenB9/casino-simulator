// The road, on a canvas: a chicken on the kerb at the left, lanes running away to the right with a
// multiplier painted in each, and traffic coming down the ones still ahead. A safe step waits for a
// gap and hops across; the lane it lands in is closed behind a barrier. A losing one meets its car.
// The view slides along so the next lanes are always in sight. Drawn every frame from a few numbers
// (where the chicken is, where the view is, the cars), all of them eased, so nothing jumps.

import { calm, wave } from '../../app/comfort.ts';
import { ease } from '../../table/tween.ts';
import { BoardCanvas } from '../online/canvas.ts';
import { stepText } from '../online/ladder.ts';

/** A lane's width, the kerb's at each side of the road, and the head the site keeps at the top. */
const LANE = 132;
const KERB = 150;
const CAR_L = 124;
const COLOURS = ['#e2504a', '#3d8bdc', '#f0b23c', '#58b368', '#d9dee4', '#8a63d2', '#ef7f3a', '#2fb5b0'];

interface Car {
  lane: number;
  y: number;
  v: number;
  colour: string;
  truck: boolean;
}

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  life: number;
}

export interface RoadScene {
  mults: readonly number[];
  /** Lanes crossed: the chicken stands in that one (0 is the kerb). */
  at: number;
  playing: boolean;
  bust: boolean;
  goal: number;
}

export class Road {
  readonly board = new BoardCanvas('cl-canvas');
  private scene: RoadScene = { mults: [], at: 0, playing: false, bust: false, goal: 0 };
  private cars: Car[] = [];
  private feathers: Feather[] = [];
  /** When each lane next sends a car, seconds from now. */
  private wait: number[] = [];
  /** The view's left edge along the road, eased. */
  private view = 0;
  private placed = false;
  /** The chicken's hop: from a lane to the next, 0 to 1. */
  private hop: { from: number; to: number; k: number; secs: number; done: () => void; bust: boolean } | null = null;
  private waiting: { go: () => void; lane: number; secs: number } | null = null;
  private clock = 0;
  private flat = 0;
  /** A lane marked after a cash-out: where the car would have been. */
  private missed: number | null = null;
  /** The barrier dropping behind the chicken, 0 up to 1 down, for the lane it stands in. */
  private gate = 1;
  /** The head kept clear at the top (the site's own row on a monitor; nothing on a phone). */
  top = 64;

  show(s: RoadScene): void {
    this.scene = s;
    this.waiting = null;
    this.hop = null;
    this.gate = 1;
    this.flat = s.bust ? 1 : 0;
    if (s.playing || s.at === 0) this.missed = null;
    if (this.wait.length !== s.mults.length) {
      this.wait = s.mults.map(() => Math.random() * 2.4);
      this.cars = [];
    }
    if (!this.placed) this.view = this.viewFor(s.at);
    this.cars = this.cars.filter((c) => c.lane > s.at || c.y > this.chickenY());
  }

  /** Mark the lane whose car a cash-out missed. */
  mark(lane: number | null): void {
    this.missed = lane;
  }

  /** Hop to the next lane; resolves when it has landed (or been hit). */
  cross(bust: boolean, quick: boolean): Promise<void> {
    const from = this.scene.at;
    const lane = from + 1;
    const secs = (quick ? 0.2 : 0.3) * (calm() ? 1.15 : 1);
    return new Promise((done) => {
      const go = () => {
        this.waiting = null;
        this.hop = { from, to: lane, k: 0, secs, done, bust };
        this.gate = 0;
        if (!bust) return;
        // its car: timed to reach the spot as the chicken lands
        const v = 1_500;
        this.cars = this.cars.filter((c) => c.lane !== lane);
        this.cars.push({ lane, y: this.chickenY() - v * secs - CAR_L * 0.35, v, colour: COLOURS[Math.floor(Math.random() * COLOURS.length)]!, truck: false });
      };
      const y = this.chickenY();
      const near = this.cars.filter((c) => c.lane === lane && c.y > y - 330 && c.y < y + 150);
      if (bust || near.length === 0) return go();
      // wait for the gap: whatever is close hurries by
      for (const c of near) c.v = Math.max(c.v, 1_250);
      this.waiting = { go, lane, secs: 0.4 };
    });
  }

  private chickenY(): number {
    const h = this.board.h || 702;
    return this.top + (h - this.top) * 0.56;
  }

  /** Where a lane's middle is along the road (0 the near kerb, one past the last the far one). */
  private laneX(lane: number): number {
    if (lane <= 0) return KERB * 0.62;
    const n = this.scene.mults.length;
    return lane > n ? KERB + n * LANE + KERB * 0.4 : KERB + (lane - 0.5) * LANE;
  }

  private viewFor(at: number): number {
    const w = this.board.w || 950;
    const long = KERB * 2 + this.scene.mults.length * LANE;
    return Math.max(0, Math.min(long - w, this.laneX(at) - w * 0.27));
  }

  frame(dt: number): void {
    const b = this.board;
    if (!b.begin()) return;
    if (!this.placed) {
      this.placed = true;
      this.view = this.viewFor(this.scene.at);
    }
    const step = Math.min(dt, 0.05);
    this.clock += step;
    this.move(step);
    this.draw();
  }

  private move(dt: number): void {
    const s = this.scene;
    const target = this.viewFor(this.hop ? this.hop.to : s.at);
    this.view += (target - this.view) * (1 - Math.exp(-dt * 6));
    this.gate = Math.min(1, this.gate + dt * 4);
    const h = this.board.h;
    const n = s.mults.length;
    // Traffic on the lanes still ahead and in sight.
    const busy = this.hop?.to ?? this.waiting?.lane ?? -1;
    for (let lane = s.at + 1; lane <= n; lane++) {
      const x = this.laneX(lane) - this.view;
      if (lane === busy || x < -LANE || x > this.board.w + LANE) continue;
      this.wait[lane - 1]! -= dt;
      if (this.wait[lane - 1]! > 0 || this.cars.some((c) => c.lane === lane && c.y < h * 0.7)) continue;
      this.wait[lane - 1] = 0.9 + Math.random() * 2.6;
      this.cars.push({ lane, y: -CAR_L, v: 420 + ((lane * 97) % 5) * 70 + Math.random() * 120, colour: COLOURS[Math.floor(Math.random() * COLOURS.length)]!, truck: Math.random() < 0.16 });
    }
    for (const c of this.cars) c.y += c.v * dt;
    this.cars = this.cars.filter((c) => c.y < h + CAR_L * 2);
    if (this.waiting) {
      this.waiting.secs -= dt;
      const y = this.chickenY();
      const { lane, go } = this.waiting;
      if (this.waiting.secs <= 0 || !this.cars.some((c) => c.lane === lane && c.y > y - 330 && c.y < y + 150)) {
        this.cars = this.cars.filter((c) => c.lane !== lane || c.y > y + 60);
        go();
      }
    }
    if (this.hop) {
      this.hop.k += dt / this.hop.secs;
      if (this.hop.k >= 1) {
        const { to, bust, done } = this.hop;
        this.hop = null;
        this.scene = { ...s, at: to };
        if (bust) this.hit();
        done();
      }
    }
    if (this.flat > 0 && this.flat < 1) this.flat = Math.min(1, this.flat + dt * 6);
    for (const f of this.feathers) {
      f.life -= dt;
      f.vx *= 1 - dt * 2.4;
      f.vy = f.vy * (1 - dt * 2.4) + 60 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.a += f.spin * dt;
    }
    this.feathers = this.feathers.filter((f) => f.life > 0);
  }

  private hit(): void {
    this.flat = 0.01;
    const x = this.laneX(this.scene.at);
    const y = this.chickenY();
    const n = calm() ? 7 : 22;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 90 + Math.random() * 330;
      this.feathers.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 120, a, spin: (Math.random() - 0.5) * 9, life: 0.8 + Math.random() * 0.9 });
    }
  }

  private draw(): void {
    const { g, w, h } = this.board;
    const s = this.scene;
    const n = s.mults.length;
    const top = this.top;
    const y = this.chickenY();
    const X = (x: number) => x - this.view;
    g.save();
    g.beginPath();
    g.rect(0, top, w, h - top);
    g.clip();

    // the road, its kerbs and the grass past the far one
    g.fillStyle = '#1b2833';
    g.fillRect(0, top, w, h - top);
    const kerb = (x: number, wide: number, edge: number) => {
      g.fillStyle = '#33473a';
      g.fillRect(x, top, wide, h - top);
      g.fillStyle = '#41574a';
      for (let i = 0; i < 26; i++) {
        const gx = x + ((i * 61) % wide);
        g.fillRect(gx, top + ((i * 149) % (h - top)), 3, 9);
      }
      g.fillStyle = '#5a6b78';
      g.fillRect(edge - 9, top, 18, h - top);
      g.fillStyle = '#6d808e';
      g.fillRect(edge - 9, top, 4, h - top);
    };
    if (X(KERB) > 0) kerb(X(0), KERB, X(KERB));
    const end = KERB + n * LANE;
    if (X(end) < w) kerb(X(end), KERB + 40, X(end));
    for (let lane = 1; lane <= n; lane++) {
      const x = X(KERB + (lane - 1) * LANE);
      if (x > w || x + LANE < 0) continue;
      if (lane <= s.at) {
        g.fillStyle = 'rgba(31, 214, 95, 0.05)';
        g.fillRect(x, top, LANE, h - top);
      }
      if (lane < n) {
        g.fillStyle = 'rgba(223, 232, 240, 0.32)';
        for (let dy = top - 30; dy < h; dy += 74) g.fillRect(x + LANE - 2, dy, 4, 42);
      }
      this.disc(x + LANE / 2, y, lane);
    }

    // the barriers behind the chicken
    for (let lane = 1; lane <= s.at; lane++) {
      if (s.bust && lane === s.at) continue;
      const x = X(this.laneX(lane));
      if (x < -LANE || x > w + LANE) continue;
      this.barrier(x, y - 128, lane === s.at ? ease.outBack(this.gate) : 1);
    }

    for (const c of this.cars) {
      const x = X(this.laneX(c.lane));
      if (x > -LANE && x < w + LANE) this.car(x, c.y, c);
    }
    if (this.missed !== null && this.missed <= n) {
      const x = X(this.laneX(this.missed));
      g.globalAlpha = 0.42;
      this.car(x, y - 6, { lane: this.missed, y, v: 0, colour: '#e2504a', truck: false });
      g.globalAlpha = 1;
    }

    // the chicken
    const hop = this.hop;
    const from = X(this.laneX(hop?.from ?? s.at));
    const k = hop ? 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, hop.k)) : 0;
    const x = hop ? from + (X(this.laneX(hop.to)) - from) * k : from;
    const lift = hop ? Math.sin(Math.PI * Math.min(1, hop.k)) : 0;
    this.chicken(x, y, lift);
    for (const f of this.feathers) {
      g.save();
      g.translate(X(f.x), f.y);
      g.rotate(f.a);
      g.globalAlpha = Math.min(1, f.life * 1.6);
      g.fillStyle = '#f7f9fb';
      g.beginPath();
      g.ellipse(0, 0, 9, 3.4, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  /** A lane's multiplier, painted on the road: ahead, next, crossed, or Auto's stop. */
  private disc(x: number, y: number, lane: number): void {
    const { g } = this.board;
    const s = this.scene;
    const here = lane === s.at || lane === this.hop?.to;
    const done = lane <= s.at;
    const next = s.playing && lane === s.at + 1 && !this.hop;
    const r = 47;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = done ? '#1b5a37' : next ? '#3a5061' : '#263845';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = done ? '#1fd65f' : next ? '#f5b93b' : '#3b5364';
    if (lane === s.goal && !done) g.strokeStyle = '#7cc4ff';
    g.stroke();
    if (next) {
      // the one to step on breathes
      g.globalAlpha = 0.3 + 0.25 * wave(this.clock * 3.4);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, r + 8, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
    if (here) return;
    const text = stepText(s.mults[lane - 1]!);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${text.length > 9 ? 17 : text.length > 7 ? 21 : 27}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    g.fillStyle = done ? '#b9f5cf' : '#eef3f8';
    g.fillText(text, x, y + 1);
  }

  private barrier(x: number, y: number, down: number): void {
    const { g } = this.board;
    g.save();
    g.globalAlpha = Math.min(1, down);
    g.translate(x, y - 40 * (1 - down));
    g.fillStyle = 'rgba(0, 0, 0, 0.3)';
    g.fillRect(-50, 14, 100, 6);
    g.fillStyle = '#6d808e';
    g.fillRect(-46, 6, 7, 16);
    g.fillRect(39, 6, 7, 16);
    g.beginPath();
    g.roundRect(-54, -10, 108, 20, 4);
    g.save();
    g.clip();
    g.fillStyle = '#f3f6f8';
    g.fillRect(-54, -10, 108, 20);
    g.fillStyle = '#e2504a';
    for (let i = -3; i < 4; i++) {
      g.beginPath();
      g.moveTo(i * 30, -10);
      g.lineTo(i * 30 + 15, -10);
      g.lineTo(i * 30 + 3, 10);
      g.lineTo(i * 30 - 12, 10);
      g.fill();
    }
    g.restore();
    g.restore();
  }

  /** A car from above, driving down the screen. */
  private car(x: number, y: number, c: Car): void {
    const { g } = this.board;
    const w = c.truck ? 78 : 70;
    const l = c.truck ? CAR_L * 1.35 : CAR_L;
    g.save();
    g.translate(x, y);
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    g.beginPath();
    g.roundRect(-w / 2 + 5, -l / 2 + 6, w, l, 16);
    g.fill();
    // headlights thrown on the road ahead
    const beam = g.createLinearGradient(0, l / 2, 0, l / 2 + 95);
    beam.addColorStop(0, 'rgba(255, 240, 190, 0.26)');
    beam.addColorStop(1, 'rgba(255, 240, 190, 0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(-w / 2 + 6, l / 2 - 4);
    g.lineTo(w / 2 - 6, l / 2 - 4);
    g.lineTo(w / 2 + 12, l / 2 + 95);
    g.lineTo(-w / 2 - 12, l / 2 + 95);
    g.fill();
    g.fillStyle = '#10181f';
    for (const sx of [-1, 1]) for (const sy of [-0.29, 0.29]) g.fillRect(sx * (w / 2) - 5, sy * l - 13, 10, 26);
    const paint = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    paint.addColorStop(0, shade(c.colour, -0.28));
    paint.addColorStop(0.28, shade(c.colour, 0.12));
    paint.addColorStop(0.72, c.colour);
    paint.addColorStop(1, shade(c.colour, -0.36));
    g.fillStyle = paint;
    g.beginPath();
    g.roundRect(-w / 2, -l / 2, w, l, [15, 15, 20, 20]);
    g.fill();
    if (c.truck) {
      g.fillStyle = '#cfd8df';
      g.beginPath();
      g.roundRect(-w / 2 + 3, -l / 2 + 3, w - 6, l * 0.62, 6);
      g.fill();
      g.fillStyle = '#b2bec7';
      g.fillRect(-w / 2 + 3, -l / 2 + l * 0.31, w - 6, 2);
    }
    const cab = c.truck ? l * 0.2 : 0;
    // windscreen, roof, rear window
    g.fillStyle = '#15212b';
    g.beginPath();
    g.moveTo(-w / 2 + 9, cab + l * 0.12);
    g.lineTo(w / 2 - 9, cab + l * 0.12);
    g.lineTo(w / 2 - 6, cab + l * 0.25);
    g.quadraticCurveTo(0, cab + l * 0.3, -w / 2 + 6, cab + l * 0.25);
    g.closePath();
    g.fill();
    if (!c.truck) {
      g.beginPath();
      g.roundRect(-w / 2 + 11, -l * 0.33, w - 22, l * 0.1, 5);
      g.fill();
      g.fillStyle = shade(c.colour, 0.2);
      g.beginPath();
      g.roundRect(-w / 2 + 11, -l * 0.21, w - 22, l * 0.31, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(160, 200, 225, 0.35)';
    g.beginPath();
    g.moveTo(-w / 2 + 12, cab + l * 0.13);
    g.lineTo(-4, cab + l * 0.13);
    g.lineTo(-14, cab + l * 0.25);
    g.lineTo(-w / 2 + 10, cab + l * 0.24);
    g.fill();
    // lights
    g.fillStyle = '#fff3c8';
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.ellipse(sx * (w / 2 - 12), l / 2 - 6, 7, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#c8322d';
    for (const sx of [-1, 1]) g.fillRect(sx * (w / 2 - 12) - 7, -l / 2 + 2, 14, 5);
    g.restore();
  }

  /** The chicken, facing across the road; `lift` 0 to 1 off the ground, or flat on it. */
  private chicken(x: number, y: number, lift: number): void {
    const { g } = this.board;
    const flat = this.flat;
    const bob = lift === 0 && flat === 0 ? wave(this.clock * 5) * 1.6 : 0;
    g.save();
    g.translate(x, y);
    g.fillStyle = `rgba(0, 0, 0, ${0.34 - lift * 0.16})`;
    g.beginPath();
    g.ellipse(0, 30, 27 - lift * 7, 8 - lift * 2, 0, 0, Math.PI * 2);
    g.fill();
    g.translate(0, -lift * 58 + bob * 0.4);
    const big = 1.12 + lift * 0.14;
    // hit: squashed where it stood
    g.scale(big * (1 + flat * 0.35), big * (1 - flat * 0.62));
    g.translate(0, flat * 34);
    g.rotate(lift * -0.16);
    const legs = lift > 0 ? -0.9 * lift : 0;
    g.strokeStyle = '#f09a2c';
    g.lineWidth = 3.4;
    g.lineCap = 'round';
    for (const [lx, turn] of [[-5, legs], [6, -legs]] as const) {
      g.beginPath();
      g.moveTo(lx, 16);
      g.lineTo(lx + Math.sin(turn) * 12, 27);
      g.lineTo(lx + Math.sin(turn) * 12 + 6, 27);
      g.stroke();
    }
    // tail, body, wing
    g.fillStyle = '#dfe5ea';
    g.beginPath();
    g.moveTo(-17, 2);
    g.quadraticCurveTo(-34, -10, -31, -24);
    g.quadraticCurveTo(-20, -18, -9, -10);
    g.fill();
    const body = g.createRadialGradient(-4, -6, 3, 0, 2, 27);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.7, '#f1f4f6');
    body.addColorStop(1, '#c9d2d9');
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(-1, 3, 22, 17, -0.12, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(3, -4);
    g.quadraticCurveTo(6, -28, 17, -29);
    g.quadraticCurveTo(28, -28, 26, -15);
    g.quadraticCurveTo(23, 0, 14, 10);
    g.fill();
    g.save();
    g.translate(-4, 1);
    g.rotate(-lift * 1.1 + bob * 0.03);
    g.fillStyle = '#d5dde3';
    g.beginPath();
    g.moveTo(4, -7);
    g.quadraticCurveTo(-13, -10, -17, 4);
    g.quadraticCurveTo(-6, 11, 5, 5);
    g.fill();
    g.restore();
    // comb, wattle, beak, eye
    g.fillStyle = '#e2413b';
    g.beginPath();
    g.arc(12, -30, 4.2, 0, Math.PI * 2);
    g.arc(18, -33, 4.8, 0, Math.PI * 2);
    g.arc(23.5, -30, 3.8, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(25, -11, 3, 5, 0.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f5a623';
    g.beginPath();
    g.moveTo(25, -22);
    g.lineTo(36, -17.5);
    g.lineTo(25, -14.5);
    g.fill();
    if (flat > 0) {
      g.strokeStyle = '#1c2a35';
      g.lineWidth = 2;
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(19 - 3 * sx, -25);
        g.lineTo(19 + 3 * sx, -19);
        g.stroke();
      }
    } else {
      g.fillStyle = '#16212b';
      g.beginPath();
      g.arc(20, -22, 2.7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(20.9, -23, 0.9, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

/** A colour lightened (k > 0) or darkened (k < 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
