// The easter egg (server/src/egg.ts): the words over the screen and dollar bills coming down for a
// few seconds. The bills are drawn on one canvas and gone with it; with less motion asked for
// (app/comfort.ts) only the words show.

import { formatMoney, type Cents } from '../../../../shared/src/money.ts';
import { calm } from '../../app/comfort.ts';
import { el } from '../kit.ts';

const BILLS = 110;
const FALL_S = 5.5;
const HOLD_MS = 5_000;

let up: HTMLElement | null = null;

export function helloMoney(root: HTMLElement, amount: Cents, sfx?: { play(name: string, opts?: { volume?: number }): void; readonly muted: boolean }): void {
  // the next one takes the place of one still up
  up?.remove();
  const words = (up = el('div', 'celebrate panel tier-huge'));
  words.setAttribute('role', 'status');
  words.append(el('div', 'celebrate-title', 'Hello!'), el('div', 'celebrate-sub', `${formatMoney(amount)} is yours. Spend it badly.`));
  root.append(words);
  for (let i = 0; i < 6; i++) setTimeout(() => sfx?.play(i % 2 ? 'chips-stack' : 'chips-collide', { volume: 0.7 }), i * 170);
  setTimeout(() => words.classList.add('out'), HOLD_MS);
  setTimeout(() => {
    words.remove();
    if (up === words) up = null;
  }, HOLD_MS + 400);
  if (!calm() && !root.querySelector('.egg-rain')) rain(root);
}

/** One bill, drawn once and stamped: green paper, a border, an oval and its number. */
function bill(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 132;
  c.height = 58;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a9c79a';
  g.fillRect(0, 0, 132, 58);
  g.strokeStyle = '#3f6b45';
  g.lineWidth = 3;
  g.strokeRect(5, 5, 122, 48);
  g.fillStyle = '#5d8a60';
  g.beginPath();
  g.ellipse(66, 29, 21, 19, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e6f0dd';
  g.font = '700 24px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', 66, 30);
  g.fillStyle = '#3f6b45';
  g.font = '700 13px Georgia, serif';
  for (const [x, y] of [[21, 16], [111, 16], [21, 43], [111, 43]] as const) g.fillText('100', x, y);
  return c;
}

function rain(root: HTMLElement): void {
  const canvas = el('canvas', 'egg-rain');
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  const g = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = (canvas.width = Math.round(innerWidth * dpr));
  const h = (canvas.height = Math.round(innerHeight * dpr));
  const art = bill();
  const size = Math.max(54, Math.min(96, innerWidth / 14)) * dpr;
  const bills = Array.from({ length: BILLS }, () => ({
    x: Math.random() * w,
    // they start over the top edge at different heights, so they come down as a shower, not a sheet
    y: -size - Math.random() * h * 1.5,
    fall: h * (0.42 + Math.random() * 0.28),
    sway: size * (0.3 + Math.random() * 0.8),
    rate: 1.2 + Math.random() * 1.6,
    phase: Math.random() * 6.3,
    turn: Math.random() * 6.3,
    spin: (Math.random() - 0.5) * 2.4,
  }));
  const start = performance.now();
  const frame = (now: number) => {
    const t = (now - start) / 1000;
    if (t > FALL_S) {
      canvas.remove();
      return;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.globalAlpha = Math.min(1, (FALL_S - t) / 0.8);
    for (const b of bills) {
      const y = b.y + b.fall * t;
      if (y < -size || y > h + size) continue;
      const s = Math.sin(t * b.rate * 2 + b.phase);
      const a = b.turn + b.spin * t;
      // a bill flutters: its width narrows as it turns edge on
      const flip = 0.25 + 0.75 * Math.abs(Math.cos(t * b.rate * 1.7 + b.phase));
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      g.setTransform(cos, sin, -sin * flip, cos * flip, b.x + s * b.sway, y);
      g.drawImage(art, -size / 2, -size * 0.22, size, size * 0.44);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
