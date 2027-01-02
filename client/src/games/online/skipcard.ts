// What a skipped auto-bet run came to, over the board: how much, why it stopped, the profit along
// the way as a line, and the few numbers worth knowing. It stays until the next bet, its own Close
// or another run.

import type { Cents } from '../../../../shared/src/money.ts';
import { formatMoney } from '../../table/money.ts';
import type { SkipDone } from '../../../../shared/src/games/skip.ts';
import { el } from '../../ui/kit.ts';
import { actionButton, multText } from './screen.ts';

const NS = 'http://www.w3.org/2000/svg';
const signed = (c: Cents) => formatMoney(c, { sign: true });
const count = (n: number) => n.toLocaleString('en-US');
const bets = (n: number) => `${count(n)} ${n === 1 ? 'bet' : 'bets'}`;

/** Why the run stopped, in a sentence. */
export function skipWhy(d: SkipDone): string {
  switch (d.why) {
    case 'bets':
      return d.bets === 1 ? 'The last bet is played' : `All ${bets(d.bets)} played`;
    case 'profit':
      return `Stopped on your profit, after ${bets(d.bets)}`;
    case 'loss':
      return `Stopped on your loss limit, after ${bets(d.bets)}`;
    case 'chips':
      return `Out of chips for the next bet, after ${bets(d.bets)}`;
    case 'most':
      return `${bets(d.bets)}, the most at once`;
    case 'refused':
      return `${d.msg ?? 'The table turned a bet down.'} (after ${bets(d.bets)})`;
  }
}

/** The one line under the auto settings, once the card is gone. */
export function skipLine(d: SkipDone): string {
  return `${skipWhy(d)} · ${signed(d.returned - d.wagered)}`;
}

/** The profit line: its points in a w x h box, and where zero is. */
export function profitLine(path: readonly Cents[], w: number, h: number, pad = 4): { points: string; zero: number } {
  const hi = Math.max(0, ...path);
  const lo = Math.min(0, ...path);
  const span = hi - lo || 1;
  const y = (v: number) => pad + ((hi - v) / span) * (h - 2 * pad);
  const step = path.length > 1 ? w / (path.length - 1) : 0;
  return { points: path.map((v, i) => `${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' '), zero: Number(y(0).toFixed(1)) };
}

export class SkipCard {
  private box: HTMLElement | null = null;

  constructor(private readonly parent: HTMLElement) {}

  get open(): boolean {
    return this.box !== null;
  }

  show(d: SkipDone, again: () => void): void {
    this.hide();
    const net = d.returned - d.wagered;
    const tone = net > 0 ? 'win' : net < 0 ? 'lose' : 'even';
    const box = el('div', `os-skip ${tone}`);
    box.setAttribute('role', 'status');

    const head = el('div', 'os-skip-head');
    head.append(el('div', 'os-skip-net', net === 0 ? 'Even' : signed(net)), el('div', 'os-skip-why', skipWhy(d)));

    const W = 440;
    const H = 96;
    const { points, zero } = profitLine(d.path, W, H);
    const chart = document.createElementNS(NS, 'svg');
    chart.setAttribute('class', 'os-skip-chart');
    chart.setAttribute('viewBox', `0 0 ${W} ${H}`);
    chart.setAttribute('preserveAspectRatio', 'none');
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', `The profit along the run: at most ${signed(d.high)}, at least ${signed(d.low)}`);
    const base = document.createElementNS(NS, 'line');
    for (const [k, v] of Object.entries({ x1: 0, x2: W, y1: zero, y2: zero })) base.setAttribute(k, String(v));
    const line = document.createElementNS(NS, 'polyline');
    line.setAttribute('points', points);
    chart.append(base, line);

    const facts = el('div', 'os-skip-facts');
    const fact = (label: string, value: string, cls = '') => {
      const f = el('div', 'os-skip-fact');
      f.append(el('span', '', label), el('b', cls, value));
      facts.append(f);
    };
    fact('Rounds won', `${count(d.won)} of ${count(d.bets)}`);
    fact('Wagered', formatMoney(d.wagered));
    fact('Highest', signed(d.high), d.high > 0 ? 'win' : '');
    fact('Lowest', signed(d.low), d.low < 0 ? 'lose' : '');
    if (d.best) fact('Best round', `${signed(d.best.returned - d.best.bet)} at ${multText(Math.round((100 * d.best.returned) / d.best.bet))} (bet ${count(d.best.n)})`, 'win');

    const row = el('div', 'os-pair');
    row.append(actionButton('Close', () => this.hide(), 'plain'), actionButton('Run it again', again, 'plain'));
    box.append(head, chart, facts, row);
    this.parent.append(box);
    this.box = box;
  }

  hide(): void {
    this.box?.remove();
    this.box = null;
  }
}
