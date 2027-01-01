// Neon Runner, the arcade's own game: run over the rooftops of the Strip, jump the gaps and the
// vents, slide under the signs, pick up chips. One button and one more. Drawn on the cabinet's
// screen (480 by 640 of its own dots); the machine plays itself while nobody does.

export const SCREEN = { w: 480, h: 640 } as const;

const X = 116;
const G = 2300;
const JUMP = 800;
const BODY = { w: 26, h: 56, low: 27 } as const;

interface Roof {
  x: number;
  w: number;
  y: number;
  tone: number;
}
interface Thing {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'vent' | 'sign' | 'chip' | 'seven';
  gone?: boolean;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  ink: string;
}

export type RunnerSound = 'jump' | 'chip' | 'hit' | 'land' | 'over' | 'seven';

export class Runner {
  /** How far along (dots), how high (the feet). */
  at = 0;
  y = 430;
  private vy = 0;
  private air = false;
  private jumps = 0;
  private held = false;
  private low = false;
  private slide = 0;
  speed = 250;
  lives = 3;
  chips = 0;
  score = 0;
  over = false;
  /** Chips in a row without missing one; what each is worth grows with it. */
  combo = 0;
  private safe = 0;
  private t = 0;
  private shake = 0;
  private roofs: Roof[] = [];
  private things: Thing[] = [];
  private sparks: Spark[] = [];
  private pops: { x: number; y: number; t: number; text: string }[] = [];
  private next = 0;
  /** What it sounded like since last asked. */
  readonly heard: RunnerSound[] = [];

  constructor(private readonly rnd: () => number = Math.random) {
    this.roofs.push({ x: -60, w: 900, y: 430, tone: 0 });
    this.chipsOver(430, 560, 3, 0);
  }

  // --- the city ahead -----------------------------------------------------------------------------

  private chipsOver(x: number, y: number, n: number, arc: number): void {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
      this.things.push({ x: x + i * 34, y: y - 130 - arc * (1 - u * u), w: 22, h: 22, kind: 'chip' });
    }
  }

  private build(): void {
    const last = this.roofs[this.roofs.length - 1]!;
    const s = this.speed;
    // a jump carries you about 0.7 s: gaps of a third to a bit over half of one
    const hard = Math.min(1, this.at / 26_000);
    const gap = s * (0.3 + this.rnd() * (0.12 + 0.16 * hard));
    const rise = (this.rnd() - 0.45) * (70 + 50 * hard);
    const y = Math.max(330, Math.min(520, last.y - rise));
    const w = s * (1.5 + this.rnd() * 1.7);
    const r: Roof = { x: last.x + last.w + gap, w, y, tone: Math.floor(this.rnd() * 4) };
    this.roofs.push(r);
    if (this.rnd() < 0.5) {
      const n = 3 + Math.floor(this.rnd() * 3);
      const mid = last.x + last.w + gap / 2;
      for (let i = 0; i < n; i++) {
        const u = (i / (n - 1)) * 2 - 1;
        this.things.push({ x: mid + u * (gap / 2 + 12), y: Math.min(last.y, y) - 88 - 46 * (1 - u * u), w: 22, h: 22, kind: 'chip' });
      }
    }
    // what stands on it: room to land, and to see the next one coming
    let x = r.x + s * 0.62;
    while (x < r.x + w - s * 0.5) {
      const k = this.rnd();
      if (k < 0.4) {
        const tall = this.rnd() < 0.3 + 0.3 * hard;
        this.things.push({ x, y: y - (tall ? 50 : 32), w: tall ? 30 : 38, h: tall ? 50 : 32, kind: 'vent' });
        if (this.rnd() < 0.5) this.things.push({ x: x + 8, y: y - 150, w: 22, h: 22, kind: 'chip' });
      } else if (k < 0.68) {
        this.things.push({ x, y: y - 150, w: 58, h: 150 - 36, kind: 'sign' });
        if (this.rnd() < 0.6) for (let i = 0; i < 3; i++) this.things.push({ x: x + 2 + i * 26, y: y - 24, w: 22, h: 22, kind: 'chip' });
      } else if (k < 0.72) this.things.push({ x, y: y - 190, w: 30, h: 34, kind: 'seven' });
      else for (let i = 0; i < 4; i++) this.things.push({ x: x + i * 32, y: y - 36, w: 22, h: 22, kind: 'chip' });
      x += s * (0.82 + this.rnd() * 0.55);
    }
  }

  // --- the buttons -----------------------------------------------------------------------------------

  jump(on: boolean): void {
    this.held = on;
    if (!on || this.over) return;
    if (this.jumps >= 2) return;
    this.vy = -JUMP * (this.jumps ? 0.86 : 1);
    this.jumps++;
    this.air = true;
    this.slide = 0;
    this.heard.push('jump');
    this.burst(X, this.y, 5, '#8ff3ff');
  }

  duck(on: boolean): void {
    this.low = on;
    if (on && this.air) this.vy = Math.max(this.vy, 760);
    if (on) this.slide = 0.42;
  }

  get ducking(): boolean {
    return !this.air && (this.low || this.slide > 0);
  }

  // --- time --------------------------------------------------------------------------------------------

  step(dt: number): void {
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    for (const s of this.sparks) {
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 900 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.t > 0);
    for (const p of this.pops) p.t -= dt;
    this.pops = this.pops.filter((p) => p.t > 0);
    if (this.over) return;
    this.speed = 250 + 400 * (1 - Math.exp(-this.at / 24_000));
    this.slide = Math.max(0, this.slide - dt);
    this.safe = Math.max(0, this.safe - dt);
    const was = this.y;
    this.at += this.speed * dt;
    this.score += this.speed * dt * 0.1;
    this.vy += G * (this.held && this.vy < 0 ? 0.62 : 1) * dt;
    this.y += this.vy * dt;

    while (this.roofs[this.roofs.length - 1]!.x < this.at + 900) this.build();
    this.roofs = this.roofs.filter((r) => r.x + r.w > this.at - 200);
    this.things = this.things.filter((o) => {
      if (o.x + o.w > this.at - 60) return true;
      if (o.kind === 'chip' && !o.gone) this.combo = 0;
      return false;
    });

    // the roof under your feet
    const mine = this.roofs.find((r) => this.at + BODY.w * 0.4 > r.x && this.at - BODY.w * 0.4 < r.x + r.w);
    if (mine && was <= mine.y + 1 && this.y >= mine.y && this.vy >= 0) {
      if (this.air && this.vy > 500) {
        this.heard.push('land');
        this.burst(X, mine.y, 4, '#ffffff');
      }
      this.y = mine.y;
      this.vy = 0;
      this.air = false;
      this.jumps = 0;
    } else if (!this.air && (!mine || this.y < mine.y - 2)) {
      // (stepping off an edge still leaves one jump)
      this.air = true;
      this.jumps = Math.max(this.jumps, 1);
    }
    // a wall met below its edge, or the street far below
    if (mine && this.y > mine.y + 14 && this.at + BODY.w * 0.4 < mine.x + 40) this.fall(mine);
    else if (this.y > SCREEN.h + 60) this.fall(this.roofs.find((r) => r.x + r.w > this.at + 60)!);

    const top = this.y - (this.ducking ? BODY.low : BODY.h);
    for (const o of this.things) {
      if (o.gone) continue;
      const pick = o.kind === 'chip' || o.kind === 'seven';
      const room = pick ? 10 : -4;
      if (this.at + BODY.w / 2 + room < o.x || this.at - BODY.w / 2 - room > o.x + o.w || this.y + room < o.y || top - room > o.y + o.h) continue;
      if (pick) {
        o.gone = true;
        if (o.kind === 'seven') {
          this.score += 777;
          this.heard.push('seven');
          this.pops.push({ x: o.x, y: o.y, t: 1, text: '777' });
          this.burst(o.x - this.at + X, o.y, 18, '#ffd34a');
        } else {
          this.chips++;
          this.combo++;
          const v = 10 * Math.min(10, 1 + Math.floor(this.combo / 5));
          this.score += v;
          this.heard.push('chip');
          this.pops.push({ x: o.x, y: o.y, t: 0.5, text: `+${v}` });
        }
      } else if (this.safe <= 0) {
        o.gone = true;
        this.hurt();
        this.burst(X + 10, o.y + o.h / 2, 16, '#ff5a8a');
      }
    }
  }

  private fall(to: Roof): void {
    this.hurt();
    if (this.over) return;
    this.at = Math.max(this.at, to.x + 30);
    this.y = to.y - 190;
    this.vy = 0;
    this.air = true;
    this.jumps = 0;
    // (nothing in the way where you come down)
    for (const o of this.things) if (o.kind !== 'chip' && o.x > this.at - 40 && o.x < this.at + this.speed * 0.7) o.gone = true;
  }

  private hurt(): void {
    this.lives--;
    this.combo = 0;
    this.safe = 1.6;
    this.shake = 1;
    this.heard.push('hit');
    if (this.lives <= 0) {
      this.over = true;
      this.heard.push('over');
    }
  }

  private burst(x: number, y: number, n: number, ink: string): void {
    for (let i = 0; i < n; i++) this.sparks.push({ x, y, vx: (Math.random() - 0.6) * 320, vy: -Math.random() * 260, t: 0.25 + Math.random() * 0.4, ink });
  }

  /** What the machine would do: it sees what's coming and presses in time. */
  auto(): void {
    const s = this.speed;
    const here = this.roofs.find((r) => this.at >= r.x - 12 && this.at <= r.x + r.w);
    const ahead = this.roofs.find((r) => r.x > this.at);
    const o = this.things.find((k) => !k.gone && (k.kind === 'vent' || k.kind === 'sign') && k.x + k.w > this.at - 16);
    const near = o ? o.x - this.at : Infinity;
    if (this.air) {
      // down in time to slide, or up again over what a jump would land in
      if (o?.kind === 'sign' && here && near < s * 0.3) this.duck(true);
      else if (this.low) this.duck(false);
      if (this.held && this.vy > -300 && (!ahead || here)) this.jump(false);
      if (!here && ahead && this.vy > 120 && this.jumps < 2 && this.y > ahead.y - 34) this.jump(true);
      return;
    }
    if (here && here.x + here.w - this.at < s * 0.07 + 8) {
      this.duck(false);
      this.jump(true);
      if (ahead && ahead.x - this.at < s * 0.42 && ahead.y > here.y - 30) this.jump(false);
    } else if (o?.kind === 'sign' && near < s * 0.25) this.duck(true);
    else {
      if (this.low) this.duck(false);
      if (o?.kind === 'vent' && near < s * 0.14 + 16) {
        this.jump(true);
        this.jump(false);
      }
    }
  }

  // --- the picture ------------------------------------------------------------------------------------

  /** Drawn to a canvas of any size (SCREEN's shape). `big` and `small`: words over it. */
  draw(g: CanvasRenderingContext2D, scene: Scene, w: number, top: string, best: number, big = '', small = ''): void {
    const k = w / SCREEN.w;
    g.save();
    g.scale(k, k);
    scene.sky(g, this.at, this.t);
    if (this.shake > 0) g.translate((Math.random() - 0.5) * 14 * this.shake, (Math.random() - 0.5) * 10 * this.shake);
    g.translate(X - this.at, 0);
    for (const r of this.roofs) scene.roof(g, r.x, r.y, r.w, r.tone);
    for (const o of this.things) {
      if (o.gone) continue;
      if (o.kind === 'chip') scene.chip(g, o.x + 11, o.y + 11, this.t + o.x * 0.01);
      else if (o.kind === 'seven') scene.seven(g, o.x + 15, o.y + 17, this.t);
      else if (o.kind === 'vent') scene.vent(g, o.x, o.y, o.w, o.h);
      else scene.sign(g, o.x, o.y, o.w, o.h, this.t);
    }
    g.translate(this.at - X, 0);
    for (const s of this.sparks) {
      g.globalAlpha = Math.min(1, s.t * 4);
      g.fillStyle = s.ink;
      g.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    g.globalAlpha = 1;
    if (!(this.safe > 0 && Math.floor(this.t * 14) % 2)) scene.runner(g, X, this.y, this.air ? (this.vy < 0 ? 'up' : 'down') : this.ducking ? 'slide' : 'run', this.at);
    g.font = '700 20px Rubik, sans-serif';
    g.textAlign = 'center';
    for (const p of this.pops) {
      g.globalAlpha = Math.min(1, p.t * 3);
      g.fillStyle = '#ffe27a';
      g.fillText(p.text, p.x - this.at + X + 11, p.y - 26 * (1 - p.t));
    }
    g.globalAlpha = 1;
    scene.front(g, Math.floor(this.score), best, this.lives, top, big, small, this.t);
    g.restore();
  }
}

/** The city it runs over, painted once; the rest is drawn fresh each time. */
export class Scene {
  private readonly far: HTMLCanvasElement;
  private readonly mid: HTMLCanvasElement;
  private readonly back: HTMLCanvasElement;
  constructor(scale: number) {
    const make = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const g = c.getContext('2d')!;
      g.scale(scale, scale);
      draw(g);
      return c;
    };
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.back = make(SCREEN.w, SCREEN.h, (g) => {
      const s = g.createLinearGradient(0, 0, 0, SCREEN.h);
      s.addColorStop(0, '#0a0a2c');
      s.addColorStop(0.45, '#2c1356');
      s.addColorStop(0.72, '#8c2470');
      s.addColorStop(0.86, '#ff6a5e');
      s.addColorStop(1, '#ffb45a');
      g.fillStyle = s;
      g.fillRect(0, 0, SCREEN.w, SCREEN.h);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.6})`;
        g.fillRect(rnd() * SCREEN.w, rnd() * 270, 1.6, 1.6);
      }
      // the sun going down behind it, in bars
      const d = g.createLinearGradient(0, 250, 0, 470);
      d.addColorStop(0, '#ffe98a');
      d.addColorStop(1, '#ff4f8a');
      g.fillStyle = d;
      g.save();
      g.beginPath();
      for (let y = 250; y < 470; y += 20) g.rect(0, y, SCREEN.w, 20 - Math.max(0, (y - 330) * 0.075));
      g.clip();
      g.beginPath();
      g.arc(330, 360, 104, 0, 7);
      g.fill();
      g.restore();
    });
    const skyline = (w: number, base: number, hi: number, ink: string, lit: string[], dense: number) =>
      make(w, SCREEN.h, (g) => {
        let x = 0;
        while (x < w) {
          const bw = Math.min(w - x, 34 + rnd() * 60);
          const h = hi * (0.35 + rnd() * 0.65);
          g.fillStyle = ink;
          g.fillRect(x, base - h, bw + 0.5, SCREEN.h);
          if (rnd() < 0.3) g.fillRect(x + bw / 2 - 1.5, base - h - 26, 3, 26);
          for (let wy = base - h + 10; wy < SCREEN.h; wy += 13) for (let wx = x + 6; wx < x + bw - 7; wx += 10) if (rnd() < dense) {
            g.fillStyle = lit[Math.floor(rnd() * lit.length)]!;
            g.fillRect(wx, wy, 4.5, 6);
          }
          x += bw;
        }
      });
    this.far = skyline(960, 460, 210, '#3a1a5e', ['rgba(255,190,120,0.35)', 'rgba(255,120,190,0.3)'], 0.22);
    this.mid = skyline(960, 520, 230, '#1d1140', ['rgba(255,214,130,0.75)', 'rgba(120,230,255,0.6)', 'rgba(255,110,190,0.6)'], 0.3);
  }

  sky(g: CanvasRenderingContext2D, at: number, t: number): void {
    g.drawImage(this.back, 0, 0, SCREEN.w, SCREEN.h);
    for (const [pic, k] of [[this.far, 0.06], [this.mid, 0.17]] as const) {
      const x = -((at * k) % 960);
      g.drawImage(pic, x, 0, 960, SCREEN.h);
      if (x < -480) g.drawImage(pic, x + 960, 0, 960, SCREEN.h);
    }
    void t;
  }

  roof(g: CanvasRenderingContext2D, x: number, y: number, w: number, tone: number): void {
    const ink = ['#35e4f0', '#ff4fa0', '#ffcf4a', '#9a7bff'][tone]!;
    g.fillStyle = '#0b0a22';
    g.fillRect(x, y, w, SCREEN.h);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let k = x + 14; k < x + w - 20; k += 34) g.fillRect(k, y + 34, 18, SCREEN.h);
    g.globalAlpha = 0.28;
    g.fillStyle = ink;
    g.fillRect(x, y, w, 15);
    g.globalAlpha = 1;
    g.fillRect(x, y, w, 5);
    g.fillRect(x, y, 3, 90);
    g.fillRect(x + w - 3, y, 3, 90);
  }

  vent(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    g.fillStyle = '#ff3d6e';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#2a0820';
    g.fillRect(x + 3, y + 3, w - 6, h - 3);
    g.fillStyle = '#ff3d6e';
    for (let k = y + 9; k < y + h - 4; k += 8) g.fillRect(x + 7, k, w - 14, 3);
  }

  sign(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number): void {
    g.strokeStyle = '#5a4a88';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + 10, -10);
    g.lineTo(x + 10, y + h - 42);
    g.moveTo(x + w - 10, -10);
    g.lineTo(x + w - 10, y + h - 42);
    g.stroke();
    g.fillStyle = '#ff3d6e';
    g.fillRect(x, y + h - 46, w, 46);
    g.fillStyle = Math.floor(t * 5) % 2 ? '#fff2b0' : '#ffcf4a';
    g.font = '800 19px Rubik, sans-serif';
    g.textAlign = 'center';
    g.fillText('SLIDE', x + w / 2, y + h - 17, w - 6);
  }

  chip(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const k = Math.abs(Math.cos(t * 3.2));
    g.fillStyle = '#ffcf4a';
    g.beginPath();
    g.ellipse(x, y, 11 * Math.max(0.16, k), 11, 0, 0, 7);
    g.fill();
    if (k < 0.3) return;
    g.fillStyle = '#c0283a';
    g.beginPath();
    g.ellipse(x, y, 7.4 * k, 7.4, 0, 0, 7);
    g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.ellipse(x, y, 3.4 * k, 3.4, 0, 0, 7);
    g.fill();
  }

  seven(g: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    g.save();
    g.translate(x, y + Math.sin(t * 4) * 5);
    g.fillStyle = 'rgba(255,211,74,0.25)';
    g.beginPath();
    g.arc(0, 0, 28, 0, 7);
    g.fill();
    g.fillStyle = '#ffd34a';
    g.font = 'italic 800 42px Kanit, sans-serif';
    g.textAlign = 'center';
    g.fillText('7', 0, 15);
    g.restore();
  }

  /** The runner: a figure of light in a jacket, by what it's doing. */
  runner(g: CanvasRenderingContext2D, x: number, y: number, how: 'run' | 'up' | 'down' | 'slide', at: number): void {
    const p = at * 0.042;
    const limb = (ink: string, wide: number, ...pts: number[]) => {
      g.strokeStyle = ink;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(pts[0]!, pts[1]!);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.stroke();
    };
    g.save();
    g.translate(x, y);
    g.lineCap = g.lineJoin = 'round';
    // a trail of light behind
    const tr = g.createLinearGradient(-84, 0, 0, 0);
    tr.addColorStop(0, 'rgba(53,228,240,0)');
    tr.addColorStop(1, 'rgba(53,228,240,0.5)');
    g.fillStyle = tr;
    g.fillRect(-84, how === 'slide' ? -20 : -44, 84, how === 'slide' ? 10 : 20);
    if (how === 'slide') {
      limb('#e9e7f0', 7, -4, -12, 12, -7, 26, -4);
      limb('#35e4f0', 13, -12, -17, -2, -11);
      limb('#f2b98c', 5, -12, -18, -22, -6);
      g.fillStyle = '#f2b98c';
      g.beginPath();
      g.arc(-15, -27, 7.5, 0, 7);
      g.fill();
      g.fillStyle = '#2a1230';
      g.fillRect(-24, -36, 15, 8);
      g.restore();
      return;
    }
    const a = how === 'run' ? Math.sin(p) : how === 'up' ? 0.9 : -0.5;
    const hip = [0, -25] as const;
    const leg = (s: number, ink: string) => {
      const kx = hip[0] + Math.sin(s * 0.95) * 13 + 3;
      const ky = hip[1] + Math.cos(s * 0.95) * 12;
      const bend = how === 'run' ? Math.max(0, -Math.cos(p + (s === a ? 0 : Math.PI))) * 11 : how === 'up' ? 9 : 3;
      limb(ink, 7, hip[0], hip[1], kx, ky, kx - 2 - bend + Math.max(0, s) * 4, Math.min(-2, ky + 13 - bend * 0.5));
    };
    leg(-a, '#a9a4c8');
    limb('#1f9fb0', 5.5, 1, -42, -a * 11 - 4, -33, -a * 15 + 5, -28);
    limb('#35e4f0', 13, 2, -41, 0, -28);
    leg(a, '#f0eefa');
    limb('#8ff3ff', 5.5, 1, -42, a * 11 - 3, -33, a * 15 + 7, -29);
    g.fillStyle = '#f2b98c';
    g.beginPath();
    g.arc(5, -52, 7.5, 0, 7);
    g.fill();
    g.fillStyle = '#2a1230';
    g.beginPath();
    g.arc(3, -55, 8, Math.PI * 0.85, Math.PI * 2);
    g.fill();
    limb('#ff4fa0', 3, -3, -52, -13, -50 + Math.sin(p * 1.4) * 3);
    g.restore();
  }

  front(g: CanvasRenderingContext2D, score: number, best: number, lives: number, top: string, big: string, small: string, t: number): void {
    g.fillStyle = 'rgba(8,8,30,0.66)';
    g.fillRect(0, 0, SCREEN.w, 62);
    g.textAlign = 'left';
    g.fillStyle = '#8ff3ff';
    g.font = '600 15px Rubik, sans-serif';
    g.fillText(top, 16, 23, 190);
    g.fillStyle = '#ffffff';
    g.font = '700 27px Rubik, sans-serif';
    g.fillText(score.toLocaleString('en-US'), 16, 51);
    g.textAlign = 'right';
    g.fillStyle = '#ff8cc0';
    g.font = '600 15px Rubik, sans-serif';
    g.fillText('BEST', SCREEN.w - 16, 23);
    g.fillStyle = '#ffffff';
    g.font = '700 27px Rubik, sans-serif';
    g.fillText(Math.max(best, score).toLocaleString('en-US'), SCREEN.w - 16, 51);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = i < lives ? '#ff4f7a' : 'rgba(255,255,255,0.18)';
      const x = SCREEN.w / 2 + (i - 1) * 30;
      g.beginPath();
      g.moveTo(x, 44);
      g.bezierCurveTo(x - 20, 30, x - 9, 16, x, 27);
      g.bezierCurveTo(x + 9, 16, x + 20, 30, x, 44);
      g.fill();
    }
    if (!big) return;
    g.fillStyle = 'rgba(8,8,30,0.55)';
    g.fillRect(0, 196, SCREEN.w, 148);
    g.textAlign = 'center';
    g.font = 'italic 800 62px Kanit, sans-serif';
    g.fillStyle = '#ff4fa0';
    g.fillText(big, SCREEN.w / 2 + 3, 268 + 3, SCREEN.w - 30);
    g.fillStyle = '#ffffff';
    g.fillText(big, SCREEN.w / 2, 268, SCREEN.w - 30);
    if (small && Math.floor(t * 1.6) % 2 === 0) {
      g.font = '600 21px Rubik, sans-serif';
      g.fillStyle = '#ffe27a';
      g.fillText(small, SCREEN.w / 2, 318, SCREEN.w - 30);
    }
  }
}
