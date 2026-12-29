// Pump on the lounge computers (docs/rules/online-games.md §14): a balloon and a hand pump. Every
// pump multiplies what rides; one of the pumps left has a pin in it. The page is the lounge's
// shared one (online/climb.ts); the balloon is balloon.ts, over the ladder of what each pump pays.

import './pump.css';
import { DIFFICULTIES, DIFFICULTY_NAMES } from '../../../../shared/src/games/climb.ts';
import type { Difficulty } from '../../../../shared/src/games/climb.ts';
import { pump as rules } from '../../../../shared/src/games/pump/rules.ts';
import { el } from '../../ui/kit.ts';
import { climbGame } from '../online/climb.ts';
import { Ladder, stepText } from '../online/ladder.ts';
import { drawAttractPanel, drawSiteBar, siteTone } from '../online/screen.ts';
import { Balloon, pause } from './balloon.ts';

type Opts = { difficulty: Difficulty };

const mults = (d: Difficulty) => Array.from({ length: rules.most(d) }, (_, i) => rules.multOf(d, i + 1));
/** How full `k` pumps leave it: quick to a good size, slower after. */
const fullness = (d: Difficulty, k: number) => (k / rules.most(d)) ** 0.62;

/** The monitor on the floor: the site's bar, a bet panel, and a balloon part-way up. */
function drawAttract(g: CanvasRenderingContext2D, w: number, h: number): void {
  const top = drawSiteBar(g, w, 'Pump');
  const left = drawAttractPanel(g, top, h, [['Bet', '$10.00'], ['Difficulty', 'Medium']], 'Bet');
  const x = left + (w - left) / 2 - 20;
  const y = top + 108;
  const skin = g.createRadialGradient(x - 28, y - 36, 6, x, y, 96);
  skin.addColorStop(0, '#ffc0cb');
  skin.addColorStop(0.35, '#ff7089');
  skin.addColorStop(0.75, '#ff4f6d');
  skin.addColorStop(1, '#a72a42');
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(x, y, 76, 86, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(x - 10, y + 98);
  g.lineTo(x, y + 80);
  g.lineTo(x + 10, y + 98);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  g.save();
  g.translate(x - 32, y - 44);
  g.rotate(-0.6);
  g.beginPath();
  g.ellipse(0, 0, 16, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.fillStyle = '#ffffff';
  g.font = '800 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('2.06×', x, y + 4);
  // the pump beside it
  const px = x + 118;
  g.strokeStyle = '#3a4c5a';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(px - 12, h - 26);
  g.bezierCurveTo(px - 50, h - 4, x + 20, h - 8, x, y + 98);
  g.stroke();
  g.fillStyle = '#b9c6d0';
  g.fillRect(px - 3, h - 128, 6, 50);
  g.fillStyle = '#16232d';
  g.fillRect(px - 26, h - 134, 52, 10);
  g.fillStyle = '#2b7cc2';
  g.fillRect(px - 15, h - 84, 30, 62);
  g.fillStyle = '#16232d';
  g.fillRect(px - 30, h - 24, 60, 8);
  g.textAlign = 'left';
}

export const pump = climbGame<Opts>({
  game: 'pump',
  title: 'Pump',
  accent: '#ff5470',
  attract: drawAttract,
  first: { difficulty: 'easy' },
  levels: {
    key: 'difficulty',
    label: 'Difficulty',
    options: DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_NAMES[d], title: `${rules.bad[d]} pin${rules.bad[d] > 1 ? 's' : ''} in ${rules.total} pumps` })),
  },
  words: {
    step: () => 'Pump',
    unit: ['pump', 'pumps'],
    tip: 'Every pump of every difficulty returns exactly 99%. More pins win less often and pay more: only the swings change.',
    about: (o) => `${DIFFICULTY_NAMES[o.difficulty]}: ${rules.bad[o.difficulty]} pin${rules.bad[o.difficulty] > 1 ? 's' : ''} in ${rules.total} pumps`,
    top: 'As big as it goes',
  },
  numbers: {
    won: (path) => path.length,
    most: (o) => rules.most(o.difficulty),
    next: (o, path) => rules.nextChance(o.difficulty, Math.min(path.length, rules.most(o.difficulty) - 1)),
    pays: (o, path) => rules.multOf(o.difficulty, Math.min(path.length + 1, rules.most(o.difficulty))),
    at: (o, k) => ({ mult: rules.multOf(o.difficulty, k), chance: rules.chanceOf(o.difficulty, k) }),
  },
  facts(info, o) {
    info.set('pins', 'Pins', `${rules.bad[o.difficulty]} in ${rules.total} pumps`);
  },
  flat: [{ w: [600, 900], h: 460 }],
  board(ctx, press) {
    const root = el('div', 'pm-board');
    const balloon = new Balloon();
    const said = el('div', 'pm-said');
    said.setAttribute('aria-live', 'polite');
    const ladder = new Ladder((k) => (k === 1 ? '1 pump' : `${k} pumps`));
    root.append(balloon.board.canvas, said, ladder.root);
    root.addEventListener('click', () => {
      if (root.classList.contains('ready')) press();
    });
    const say = (text: string) => {
      said.textContent = text;
      said.hidden = text === '';
    };
    const strainAt = (d: Difficulty, k: number) => (k >= rules.most(d) ? 0 : 1 - rules.nextChance(d, k));
    return {
      root,
      show(s) {
        const flat = !!root.closest('.os-screen.flat');
        balloon.top = flat ? 0 : 64;
        balloon.foot = flat ? 92 : 140;
        const d = s.opts.difficulty;
        const over = s.result !== null;
        const bust = s.result?.outcome === 'bust';
        const k = bust ? s.path.length - 1 : s.path.length;
        ladder.set(mults(d));
        ladder.show(k, s.playing, s.goal);
        // a balloon that has gone stays gone until the next bet
        if (!over) {
          balloon.set(fullness(d, k), false);
          balloon.text = k > 0 ? stepText(rules.multOf(d, k)) : '';
          say('');
        }
        balloon.strain = s.playing ? strainAt(d, k) : 0;
      },
      async step(step, s, quick) {
        const d = s.opts.difficulty;
        siteTone(ctx.sfx, 180, 150, { type: 'triangle', gain: 0.05, to: 90 });
        await balloon.pump(fullness(d, step.n) + (step.safe ? 0 : 0.05), quick);
        if (step.safe) {
          balloon.text = stepText(step.mult);
          balloon.strain = strainAt(d, step.n);
          ladder.show(step.n, true, s.goal);
          await pause(quick ? 60 : 130);
          return;
        }
        balloon.pop();
        siteTone(ctx.sfx, 900, 60, { type: 'square', gain: 0.07, to: 120 });
        siteTone(ctx.sfx, 120, 200, { type: 'sawtooth', gain: 0.07, to: 50, at: 20 });
        await pause(quick ? 260 : 560);
      },
      async over(r, s) {
        if (r.outcome === 'bust') return;
        balloon.free();
        if (r.ahead !== null) say(r.ahead === 0 ? 'The very next pump had the pin' : r.steps + r.ahead >= rules.most(s.opts.difficulty) ? 'It would never have burst' : `${r.ahead} more pump${r.ahead > 1 ? 's' : ''} would have held`);
        else say('As big as it goes');
      },
      enable: (on) => root.classList.toggle('ready', on),
      update: (dt) => balloon.frame(dt),
    };
  },
});
