// Snakes on the lounge computers (docs/rules/online-games.md §15): two dice walk a counter round a
// ring of squares. A number multiplies what rides, a snake eats it, five rolls at most. The page is
// the lounge's shared one (online/climb.ts); the board is ring.ts.

import './snakes.css';
import { BOARDS, BOARD_NAMES, factorOf, MAX_ROLLS, safeChance, snakesOn, SQUARES, type Board } from '../../../../shared/src/games/snakes/rules.ts';
import { el } from '../../ui/kit.ts';
import { climbGame } from '../online/climb.ts';
import { drawAttractPanel, drawSiteBar, siteTone } from '../online/screen.ts';
import { Die } from '../online/die.ts';
import { Ring } from './ring.ts';

type Opts = { difficulty: Board };

const snakeWord = (n: number) => `${n} snake${n === 1 ? '' : 's'}`;
const best = (b: Board) => Math.max(...SQUARES.map((s) => factorOf(b, s)));

/** The monitor on the floor: the site's bar, a bet panel, and the ring with its dice. */
function drawAttract(g: CanvasRenderingContext2D, w: number, h: number): void {
  const top = drawSiteBar(g, w, 'Snakes');
  const left = drawAttractPanel(g, top, h, [['Bet', '$10.00'], ['Board', 'Medium']], 'Bet');
  const x0 = left + 16;
  const y0 = top + 12;
  const cw = (w - x0 - 16 - 18) / 4;
  const ch = (h - y0 - 12 - 18) / 4;
  const ring = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1]] as const;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ring.forEach(([c, r], i) => {
    const x = x0 + c * (cw + 6);
    const y = y0 + r * (ch + 6);
    const f = i === 0 ? null : factorOf('medium', i + 1);
    g.fillStyle = f === 0 ? '#2c1c26' : i === 3 ? '#1b5a37' : '#213743';
    g.beginPath();
    g.roundRect(x, y, cw, ch, 5);
    g.fill();
    if (f === 0) {
      g.lineCap = 'round';
      for (const [colour, wide] of [['#1d6b3c', 10], ['#38b566', 7]] as const) {
        g.strokeStyle = colour;
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(x + cw * 0.2, y + ch * 0.72);
        g.bezierCurveTo(x + cw * 0.45, y + ch * 1.05, x + cw * 0.38, y + ch * 0.1, x + cw * 0.76, y + ch * 0.36);
        g.stroke();
      }
      g.fillStyle = '#f2cf4a';
      g.beginPath();
      g.arc(x + cw * 0.76, y + ch * 0.32, 2.4, 0, Math.PI * 2);
      g.fill();
      return;
    }
    g.fillStyle = i === 3 ? '#b9f5cf' : '#eef3f8';
    g.font = `700 ${f === null ? 15 : 18}px system-ui, sans-serif`;
    g.fillText(f === null ? 'Start' : `${(f / 100).toFixed(2)}×`, x + cw / 2, y + ch / 2 + 1);
  });
  const cx = x0 + cw * 2 + 9;
  const cy = y0 + ch * 2 + 9;
  const [a, b] = [new Die(), new Die()];
  a.rest(1);
  b.rest(3);
  a.draw(g, cx - 34, cy, 48);
  b.draw(g, cx + 34, cy, 48);
  g.textAlign = 'left';
}

export const snakes = climbGame<Opts>({
  game: 'snakes',
  title: 'Snakes',
  accent: '#35c46a',
  attract: drawAttract,
  first: { difficulty: 'easy' },
  levels: {
    key: 'difficulty',
    label: 'Board',
    options: BOARDS.map((b) => ({ value: b, label: BOARD_NAMES[b], title: `${snakeWord(snakesOn(b))}, squares up to ${(best(b) / 100).toFixed(2)}×` })),
  },
  words: {
    step: () => 'Roll',
    unit: ['roll', 'rolls'],
    tip: 'Every board returns exactly 99%. More snakes win less often and pay more: only the swings change.',
    about: (o) => `${BOARD_NAMES[o.difficulty]}: ${snakeWord(snakesOn(o.difficulty))} on the ring, ${MAX_ROLLS} rolls at most`,
    top: 'Five rolls, no bites',
  },
  numbers: {
    won: (path) => path.length,
    most: () => MAX_ROLLS,
    next: (o) => safeChance(o.difficulty),
    pays: () => null,
    at: () => null,
  },
  facts(info, o) {
    info.set('snakes', 'Snakes', `${snakesOn(o.difficulty)} of 11 squares`);
    info.set('best', 'Best square', `${(best(o.difficulty) / 100).toFixed(2)}× a roll`);
  },
  flat: [{ w: [600, 860], h: 520 }],
  board(ctx, press) {
    const root = el('div', 'sn-board');
    const ring = new Ring();
    root.append(ring.board.canvas);
    root.addEventListener('click', () => {
      if (root.classList.contains('ready')) press();
    });
    return {
      root,
      show(s) {
        ring.top = root.closest('.os-screen.flat') ? 0 : 64;
        ring.show({ board: s.opts.difficulty, path: s.path, playing: s.playing, bust: s.result?.outcome === 'bust', mult: s.mult });
      },
      async step(step, _s, quick) {
        for (let i = 0; i < 4; i++) siteTone(ctx.sfx, 240 + i * 30, 26, { type: 'square', gain: 0.02, at: i * (quick ? 55 : 110) });
        await ring.roll(step.mark, step.safe, quick, () => siteTone(ctx.sfx, 300, 70, { type: 'triangle', gain: 0.05 }));
        if (!step.safe) {
          siteTone(ctx.sfx, 3200, 260, { type: 'sawtooth', gain: 0.012, to: 2100 });
          siteTone(ctx.sfx, 190, 240, { type: 'sawtooth', gain: 0.07, to: 60, at: 90 });
        }
      },
      enable: (on) => root.classList.toggle('ready', on),
      update: (dt) => ring.frame(dt),
    };
  },
});
