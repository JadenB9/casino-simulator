// Rock Paper Scissors on the lounge computers (docs/rules/online-games.md §16): beat the house's
// hand and what rides doubles, match it and nothing changes, lose to it and it's gone. The page is
// the lounge's shared one (online/climb.ts); the hands are hands.ts, over the three hands to throw
// and the ladder of what each win pays.

import './rps.css';
import { beats, HAND_NAMES, handsOf, MAX_WINS, multOf, winsIn } from '../../../../shared/src/games/rps/rules.ts';
import { el } from '../../ui/kit.ts';
import { climbGame } from '../online/climb.ts';
import { Ladder } from '../online/ladder.ts';
import { drawAttractPanel, drawSiteBar, siteTone } from '../online/screen.ts';
import { drawHand, Hands } from './hands.ts';

const LADDER = Array.from({ length: MAX_WINS }, (_, i) => multOf(i + 1));

/** The monitor on the floor: the site's bar, a bet panel, and scissors against paper. */
function drawAttract(g: CanvasRenderingContext2D, w: number, h: number): void {
  const top = drawSiteBar(g, w, 'Rock Paper Scissors');
  const left = drawAttractPanel(g, top, h, [['Bet', '$10.00'], ['Your hand', 'Scissors']], 'Throw');
  g.save();
  g.beginPath();
  g.rect(left, top, w - left, h - top);
  g.clip();
  const y = top + 98;
  for (const mine of [true, false]) {
    g.save();
    g.translate(mine ? left + 118 : w - 88, y);
    if (!mine) g.scale(-1, 1);
    g.rotate(Math.PI / 2);
    drawHand(g, mine ? 2 : 1, 0, 0, 210, !mine);
    g.restore();
  }
  g.restore();
  ['1.98×', '3.96×', '7.92×', '15.84×'].forEach((m, i) => {
    g.fillStyle = i === 0 ? '#1fd65f' : '#2f4553';
    g.beginPath();
    g.roundRect(left + 18 + i * 87, h - 56, 80, 38, 5);
    g.fill();
    g.fillStyle = i === 0 ? '#06210f' : '#eef3f8';
    g.font = '700 18px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(m, left + 58 + i * 87, h - 36);
  });
  g.textAlign = 'left';
}

const LINES = ['A draw: nothing changes, throw again', 'You win that one', 'The house takes it'];

export const rps = climbGame<Record<string, never>>({
  game: 'rps',
  title: 'Rock Paper Scissors',
  accent: '#5fd0ff',
  attract: drawAttract,
  first: {},
  straightIn: true,
  choice: {
    label: 'Your hand',
    options: HAND_NAMES.map((name, i) => ({ value: i, label: name, title: `Throw ${name.toLowerCase()} (${'RPS'[i]})`, key: 'RPS'[i]! })),
    first: 0,
  },
  words: {
    step: (c) => `Throw ${HAND_NAMES[c]!.toLowerCase()}`,
    unit: ['win', 'wins'],
    tip: 'The house throws at random every time, so no hand is better than another and there is no pattern to find.',
    about: () => 'Win doubles it, a draw changes nothing',
    top: 'Twenty in a row',
  },
  numbers: {
    won: winsIn,
    most: () => MAX_WINS,
    next: () => 1 / 3,
    pays: (_o, path) => multOf(Math.min(MAX_WINS, winsIn(path) + 1)),
    at: (_o, k) => ({ mult: multOf(k), chance: 0.5 ** k }),
  },
  facts(info) {
    info.set('draw', 'A draw', '33.33%, throw again');
  },
  flat: [{ w: [600, 860], h: 500 }],
  board(ctx, press) {
    const root = el('div', 'rp-board');
    const hands = new Hands();
    const line = el('div', 'rp-line');
    line.setAttribute('aria-live', 'polite');
    const names = el('div', 'rp-names');
    names.append(el('span', '', 'You'), el('span', '', 'The house'));
    const row = el('div', 'rp-hands');
    const buttons = HAND_NAMES.map((name, i) => {
      const b = el('button', 'rp-hand');
      b.type = 'button';
      b.title = `Throw ${name.toLowerCase()} (${'RPS'[i]})`;
      const pic = document.createElement('canvas');
      pic.width = 132;
      pic.height = 132;
      drawHand(pic.getContext('2d')!, i, i === 0 ? 66 : 70, i === 0 ? 70 : 92, 172);
      b.append(pic, el('span', 'rp-hand-name', name));
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => press(i));
      return b;
    });
    row.append(...buttons);
    const ladder = new Ladder((k) => (k === 1 ? '1 win' : `${k} wins`));
    ladder.set(LADDER);
    root.append(hands.board.canvas, names, line, row, ladder.root);
    const say = (text: string, tone: '' | 'win' | 'lose' = '') => {
      line.textContent = text;
      line.className = `rp-line${tone ? ` ${tone}` : ''}`;
    };
    const verdictLine = (v: number) => say(LINES[v === 0 ? 0 : v > 0 ? 1 : 2]!, v === 0 ? '' : v > 0 ? 'win' : 'lose');
    return {
      root,
      show(s) {
        const flat = !!root.closest('.os-screen.flat');
        hands.top = flat ? 0 : 64;
        hands.foot = flat ? 224 : 270;
        const last = s.path.at(-1);
        ladder.show(winsIn(s.path), s.playing, s.goal);
        if (last === undefined) {
          hands.ready(0);
          say(s.playing ? '' : 'Pick a hand to bet and throw');
          return;
        }
        const [you, house] = handsOf(last);
        hands.rest(you, house, beats(you, house));
        verdictLine(beats(you, house));
      },
      async step(step, _s, quick) {
        const [you, house] = handsOf(step.mark);
        const v = beats(you, house);
        say('');
        for (let i = 0; i < 3; i++) siteTone(ctx.sfx, i === 2 ? 420 : 300, 60, { type: 'triangle', gain: 0.05, at: (i + 1) * (quick ? 130 : 230) - 20 });
        await hands.throw(you, house, v, quick);
        verdictLine(v);
        if (v === 0) siteTone(ctx.sfx, 340, 120, { type: 'triangle', gain: 0.04 });
        else if (v < 0) siteTone(ctx.sfx, 170, 260, { type: 'sawtooth', gain: 0.07, to: 58 });
        await new Promise((r) => setTimeout(r, quick ? 120 : v === 0 ? 420 : 260));
      },
      enable(on) {
        for (const b of buttons) b.disabled = !on;
      },
      update: (dt) => hands.frame(dt),
    };
  },
});
