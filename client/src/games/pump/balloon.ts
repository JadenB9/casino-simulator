// The balloon, on a canvas: a hand pump at the foot of the board, a hose, and a balloon that swells
// with every pump, its size on a spring so it wobbles as real rubber does. A pin bursts it into
// scraps; a cash-out ties it off and lets it go. Everything is a few eased numbers drawn each frame.

import { calm, wave } from '../../app/comfort.ts';
import { BoardCanvas } from '../online/canvas.ts';
import { shade } from '../crossing/road.ts';

interface Scrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  spin: number;
  life: number;
  long: number;
}

/** The height the ladder takes at the foot of the board, and the head at the top. */
const FOOT = 140;

export class Balloon {
  readonly board = new BoardCanvas('cl-canvas');
  top = 64;
  foot = FOOT;
  /** How full it is, 0 to 1, and the spring that gets it there. */
  private full = 0;
  private fullTo = 0;
  private speed = 0;
  /** The handle: 1 up, 0 down. */
  private handle = 1;
  private handleTo = 1;
  /** 0 in place, rising once it's let go. */
  private away = 0;
  private freed = false;
  private burst = 0;
  private gone = false;
  private scraps: Scrap[] = [];
  private clock = 0;
  private colour = '#ff4f6d';
  text = '';
  /** How likely the next pump bursts it: it trembles as that grows. */
  strain = 0;

  /** Put it at `full` (0 to 1) without playing anything. */
  set(full: number, gone: boolean): void {
    this.fullTo = full;
    if (this.freed || this.gone !== gone) {
      this.full = full;
      this.speed = 0;
    }
    this.freed = false;
    this.away = 0;
    this.gone = gone;
  }

  /** One push of the pump to `full`; resolves as the air goes in. */
  async pump(full: number, quick: boolean): Promise<void> {
    this.handleTo = 0;
    await pause(quick ? 70 : 110);
    this.fullTo = full;
    this.speed += 1.6;
    await pause(quick ? 90 : 170);
    this.handleTo = 1;
  }

  /** The pin: it swells a touch too far and goes. */
  pop(): void {
    const { x, y, r } = this.where();
    this.gone = true;
    this.burst = 1;
    const n = calm() ? 9 : 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const v = 260 + Math.random() * 520;
      this.scraps.push({ x: x + Math.cos(a) * r * 0.7, y: y + Math.sin(a) * r * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, a, spin: (Math.random() - 0.5) * 16, life: 0.7 + Math.random() * 0.8, long: 10 + Math.random() * 26 });
    }
  }

  /** Cashed out: tied off, and away it goes. */
  free(): void {
    this.freed = true;
  }

  frame(dt: number): void {
    if (!this.board.begin()) return;
    const step = Math.min(dt, 0.05);
    this.clock += step;
    // a spring, in small steps so it never blows up on a slow frame
    for (let t = step; t > 0; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      this.speed += ((this.fullTo - this.full) * 170 - this.speed * 13) * h;
      this.full += this.speed * h;
    }
    this.handle += (this.handleTo - this.handle) * (1 - Math.exp(-step * 26));
    if (this.freed) this.away += step * (0.35 + this.away * 1.5);
    this.burst = Math.max(0, this.burst - step * 4);
    for (const s of this.scraps) {
      s.life -= step;
      s.vx *= 1 - step * 2.2;
      s.vy = s.vy * (1 - step * 1.4) + 900 * step;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.a += s.spin * step;
    }
    this.scraps = this.scraps.filter((s) => s.life > 0);
    this.draw();
  }

  /** Where the balloon is now: its middle and its radius. */
  private where(): { x: number; y: number; r: number; neck: number } {
    const { w, h } = this.board;
    const room = h - this.top - this.foot;
    const r = Math.max(16, room * (0.17 + 0.25 * Math.max(0, this.full)));
    const neck = this.top + room - 34;
    return { x: w * 0.5, y: neck - r * 1.12 - 14, r, neck };
  }

  private draw(): void {
    const { g, w, h } = this.board;
    const room = h - this.top - this.foot;
    const { x, y, r, neck } = this.where();
    const floor = this.top + room;

    // a soft light behind it
    const back = g.createRadialGradient(x, y, 10, x, y, room * 0.75);
    back.addColorStop(0, 'rgba(70, 110, 140, 0.34)');
    back.addColorStop(1, 'rgba(70, 110, 140, 0)');
    g.fillStyle = back;
    g.fillRect(0, this.top, w, room);
    g.fillStyle = 'rgba(0, 0, 0, 0.25)';
    g.beginPath();
    g.ellipse(x + 92, floor + 2, 190, 12, 0, 0, Math.PI * 2);
    g.fill();

    // the hose from the pump to the neck
    const px = x + 215;
    g.strokeStyle = '#0c151c';
    g.lineWidth = 11;
    g.lineCap = 'round';
    const hose = () => {
      g.beginPath();
      g.moveTo(px - 22, floor - 18);
      g.bezierCurveTo(px - 100, floor + 14, x + 30, floor + 8, x, neck + 12);
      g.stroke();
    };
    hose();
    g.strokeStyle = '#3a4c5a';
    g.lineWidth = 4;
    hose();
    this.pumpBody(px, floor);

    if (!this.gone) {
      const strain = this.strain * (1 - this.away);
      const shake = calm() ? 0 : Math.max(0, strain - 0.25) * 2.4;
      const up = this.away * this.away * (h + r * 2);
      const sway = this.freed ? Math.sin(this.away * 5) * 26 * Math.min(1, this.away * 3) : wave(this.clock * 1.3) * 2.2;
      this.rubber(x + sway + Math.sin(this.clock * 61) * shake, y - up + Math.cos(this.clock * 53) * shake, r, strain);
    }
    // the clip the balloon sits on
    g.fillStyle = '#8ea0ae';
    g.beginPath();
    g.roundRect(x - 13, neck - 6, 26, 22, 5);
    g.fill();
    g.fillStyle = '#c5d0d8';
    g.fillRect(x - 13, neck - 6, 7, 20);

    if (this.burst > 0) {
      const k = 1 - this.burst;
      g.strokeStyle = `rgba(255, 220, 225, ${0.7 * this.burst})`;
      g.lineWidth = 10 * this.burst;
      g.beginPath();
      g.arc(x, y, r * (0.9 + k * 0.8), 0, Math.PI * 2);
      g.stroke();
    }
    for (const s of this.scraps) {
      g.save();
      g.translate(s.x, s.y);
      g.rotate(s.a);
      g.globalAlpha = Math.min(1, s.life * 2);
      g.fillStyle = this.colour;
      g.beginPath();
      g.moveTo(-s.long / 2, 0);
      g.quadraticCurveTo(0, -s.long * 0.5, s.long / 2, -2);
      g.quadraticCurveTo(2, s.long * 0.12, -s.long / 2, 0);
      g.fill();
      g.restore();
    }
  }

  private rubber(x: number, y: number, r: number, strain: number): void {
    const { g } = this.board;
    // wider while it springs out, taller as it settles
    const squash = Math.max(-0.07, Math.min(0.07, this.speed * 0.03));
    const rx = r * (1 + squash);
    const ry = r * 1.1 * (1 - squash);
    const base = this.colour;
    g.save();
    g.translate(x, y);
    if (this.freed) {
      g.strokeStyle = 'rgba(230, 238, 244, 0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, ry + 14);
      g.bezierCurveTo(18, ry + 60, -18, ry + 95, 6, ry + 140);
      g.stroke();
    }
    const shape = () => {
      g.beginPath();
      g.moveTo(-7, ry + 13);
      g.bezierCurveTo(-9, ry * 0.98, -rx * 0.98, ry * 0.62, -rx, -ry * 0.08);
      g.bezierCurveTo(-rx, -ry * 0.68, -rx * 0.58, -ry, 0, -ry);
      g.bezierCurveTo(rx * 0.58, -ry, rx, -ry * 0.68, rx, -ry * 0.08);
      g.bezierCurveTo(rx * 0.98, ry * 0.62, 9, ry * 0.98, 7, ry + 13);
      g.closePath();
    };
    // thin where it's stretched: light comes through the middle
    const skin = g.createRadialGradient(-rx * 0.32, -ry * 0.42, r * 0.05, 0, 0, r * 1.25);
    skin.addColorStop(0, shade(base, 0.62));
    skin.addColorStop(0.32, shade(base, 0.18 + strain * 0.22));
    skin.addColorStop(0.72, base);
    skin.addColorStop(1, shade(base, -0.4));
    shape();
    g.fillStyle = skin;
    g.fill();
    // the light round the far edge, and the window's shine
    g.save();
    shape();
    g.clip();
    g.strokeStyle = 'rgba(255, 210, 220, 0.35)';
    g.lineWidth = r * 0.09;
    g.beginPath();
    g.ellipse(0, 0, rx * 0.93, ry * 0.93, 0, 0.25, 1.35);
    g.stroke();
    g.restore();
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.save();
    g.translate(-rx * 0.42, -ry * 0.5);
    g.rotate(-0.62);
    g.beginPath();
    g.ellipse(0, 0, rx * 0.2, ry * 0.105, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillStyle = 'rgba(255, 255, 255, 0.4)';
    g.beginPath();
    g.arc(-rx * 0.62, -ry * 0.2, r * 0.045, 0, Math.PI * 2);
    g.fill();
    // the knot at the neck
    g.fillStyle = shade(base, -0.25);
    g.beginPath();
    g.moveTo(-10, ry + 18);
    g.lineTo(0, ry + 7);
    g.lineTo(10, ry + 18);
    g.closePath();
    g.fill();
    if (this.text) {
      const size = Math.min(r * 0.62, 92);
      g.font = `600 ${this.text.length > 8 ? size * 0.66 : size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(90, 8, 28, 0.35)';
      g.fillText(this.text, 0, 5);
      g.fillStyle = '#ffffff';
      g.fillText(this.text, 0, 2);
    }
    g.restore();
  }

  private pumpBody(x: number, floor: number): void {
    const { g } = this.board;
    const up = 64 * this.handle;
    // rod and handle
    g.fillStyle = '#b9c6d0';
    g.fillRect(x - 5, floor - 172 - up, 10, 90 + up);
    g.fillStyle = '#16232d';
    g.beginPath();
    g.roundRect(x - 48, floor - 190 - up, 96, 20, 10);
    g.fill();
    g.fillStyle = '#2f4553';
    g.beginPath();
    g.roundRect(x - 48, floor - 190 - up, 96, 8, 4);
    g.fill();
    // barrel
    const barrel = g.createLinearGradient(x - 27, 0, x + 27, 0);
    barrel.addColorStop(0, '#1b5c96');
    barrel.addColorStop(0.3, '#4aa3ea');
    barrel.addColorStop(0.62, '#2b7cc2');
    barrel.addColorStop(1, '#144672');
    g.fillStyle = barrel;
    g.beginPath();
    g.roundRect(x - 27, floor - 126, 54, 116, 7);
    g.fill();
    g.fillStyle = '#c5d0d8';
    g.beginPath();
    g.roundRect(x - 30, floor - 132, 60, 14, 4);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.fillRect(x - 17, floor - 114, 7, 96);
    // feet
    g.fillStyle = '#16232d';
    g.beginPath();
    g.roundRect(x - 56, floor - 14, 112, 15, 6);
    g.fill();
  }
}

export const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
