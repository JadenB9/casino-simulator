// Crossing on the lounge computers (docs/rules/online-games.md §13): a chicken and a busy road.
// Every lane crossed multiplies what rides, every lane may have a car in it, and the road gets
// busier as it goes. The page is the lounge's shared one (online/climb.ts); the picture is road.ts.

import './crossing.css';
import { DIFFICULTIES, DIFFICULTY_NAMES } from '../../../../shared/src/games/climb.ts';
import type { Difficulty } from '../../../../shared/src/games/climb.ts';
import { crossing as rules } from '../../../../shared/src/games/crossing/rules.ts';
import { el } from '../../ui/kit.ts';
import { climbGame } from '../online/climb.ts';
import { drawAttractPanel, drawSiteBar, siteTone } from '../online/screen.ts';
import { Road } from './road.ts';

type Opts = { difficulty: Difficulty };

const mults = (d: Difficulty) => Array.from({ length: rules.most(d) }, (_, i) => rules.multOf(d, i + 1));

/** The monitor on the floor: the site's bar, a bet panel, and three lanes crossed. */
function drawAttract(g: CanvasRenderingContext2D, w: number, h: number): void {
  const top = drawSiteBar(g, w, 'Crossing');
  const left = drawAttractPanel(g, top, h, [['Bet', '$10.00'], ['Difficulty', 'Medium']], 'Bet');
  g.save();
  g.beginPath();
  g.rect(left, top, w - left, h - top);
  g.clip();
  g.fillStyle = '#1b2833';
  g.fillRect(left, top, w, h);
  g.fillStyle = '#33473a';
  g.fillRect(left, top, 46, h);
  const y = top + (h - top) * 0.55;
  ['1.16×', '1.38×', '1.64×', '1.98×'].forEach((m, i) => {
    const x = left + 46 + 42 + i * 84;
    g.fillStyle = 'rgba(223, 232, 240, 0.35)';
    for (let dy = top - 10; dy < h; dy += 40) g.fillRect(x + 41, dy, 2, 22);
    g.beginPath();
    g.arc(x, y, 31, 0, Math.PI * 2);
    g.fillStyle = i < 2 ? '#1b5a37' : '#263845';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = i < 2 ? '#1fd65f' : i === 2 ? '#f5b93b' : '#3b5364';
    g.stroke();
    if (i !== 1) {
      g.fillStyle = '#eef3f8';
      g.font = '700 18px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(m, x, y + 1);
    }
  });
  // the chicken on the second lane, a car coming down the fourth
  const cx = left + 46 + 42 + 84;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(cx - 2, y + 4, 19, 15, 0, 0, Math.PI * 2);
  g.ellipse(cx + 12, y - 14, 10, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e2413b';
  g.beginPath();
  g.arc(cx + 11, y - 27, 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f5a623';
  g.beginPath();
  g.moveTo(cx + 21, y - 18);
  g.lineTo(cx + 31, y - 13);
  g.lineTo(cx + 21, y - 10);
  g.fill();
  const x = left + 46 + 42 + 252;
  g.fillStyle = '#3d8bdc';
  g.beginPath();
  g.roundRect(x - 23, top + 12, 46, 78, 11);
  g.fill();
  g.fillStyle = '#15212b';
  g.fillRect(x - 17, top + 56, 34, 14);
  g.restore();
}

export const crossing = climbGame<Opts>({
  game: 'crossing',
  title: 'Crossing',
  accent: '#7bd84a',
  attract: drawAttract,
  first: { difficulty: 'easy' },
  levels: {
    key: 'difficulty',
    label: 'Difficulty',
    options: DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_NAMES[d], title: `${rules.most(d)} lanes, ${rules.bad[d]} car${rules.bad[d] > 1 ? 's' : ''} in ${rules.total}` })),
  },
  words: {
    step: () => 'Cross',
    unit: ['lane', 'lanes'],
    tip: 'Every lane of every difficulty returns exactly 99%. A busier road wins less often and pays more: only the swings change.',
    about: (o) => `${DIFFICULTY_NAMES[o.difficulty]}: ${rules.most(o.difficulty)} lanes, busier as they go`,
    top: 'Across the road',
  },
  numbers: {
    won: (path) => path.length,
    most: (o) => rules.most(o.difficulty),
    next: (o, path) => rules.nextChance(o.difficulty, Math.min(path.length, rules.most(o.difficulty) - 1)),
    pays: (o, path) => rules.multOf(o.difficulty, Math.min(path.length + 1, rules.most(o.difficulty))),
    at: (o, k) => ({ mult: rules.multOf(o.difficulty, k), chance: rules.chanceOf(o.difficulty, k) }),
  },
  facts(info, o) {
    info.set('far', 'All the way across', `${rules.most(o.difficulty)} lanes`);
  },
  flat: [{ w: [600, 950], h: 400 }],
  board(ctx, press) {
    const root = el('div', 'cx-board');
    const road = new Road();
    const said = el('div', 'cx-said');
    said.setAttribute('aria-live', 'polite');
    root.append(road.board.canvas, said);
    root.addEventListener('click', () => {
      if (root.classList.contains('ready')) press();
    });
    const say = (text: string) => {
      said.textContent = text;
      said.hidden = text === '';
    };
    return {
      root,
      show(s) {
        road.top = root.closest('.os-screen.flat') ? 0 : 64;
        const bust = s.result?.outcome === 'bust';
        road.show({ mults: mults(s.opts.difficulty), at: s.path.length, playing: s.playing, bust, goal: s.goal });
        if (!s.result) say('');
      },
      async step(step, _s, quick) {
        say('');
        siteTone(ctx.sfx, 430, 90, { type: 'triangle', gain: 0.05, to: 640 });
        if (!step.safe) {
          siteTone(ctx.sfx, 392, 330, { type: 'square', gain: 0.018 });
          siteTone(ctx.sfx, 494, 330, { type: 'square', gain: 0.018 });
        }
        await road.cross(!step.safe, quick);
        if (!step.safe) {
          siteTone(ctx.sfx, 150, 260, { type: 'sawtooth', gain: 0.08, to: 46 });
          await new Promise((r) => setTimeout(r, quick ? 240 : 520));
        }
      },
      async over(r, s) {
        if (r.outcome === 'cashout' && r.ahead !== null) {
          const lane = r.steps + r.ahead + 1;
          road.mark(lane <= rules.most(s.opts.difficulty) ? lane : null);
          say(r.ahead === 0 ? 'The very next lane had a car' : lane > rules.most(s.opts.difficulty) ? 'The rest of the road was clear' : `The next car was ${r.ahead + 1} lanes on`);
        } else if (r.outcome === 'top') say('All the way across');
      },
      enable: (on) => root.classList.toggle('ready', on),
      update: (dt) => road.frame(dt),
    };
  },
});
