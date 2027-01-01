// What you see over the track while you drive (karts.css): the lap you're on, your last and your
// best, your place in a race; the speed; three, two, one; and the buttons (each says its key).

import { el } from '../../../ui/kit.ts';
import { keyLabel } from '../../../ui/keys.ts';
import { lapText } from './art.ts';
import './karts.css';

export interface HudDeps {
  race(): void;
  view(): void;
  out(): void;
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
export const ordinal = (n: number): string => ORDINAL[n] ?? `${n}th`;

/** A running clock's text: tenths are as much as an eye can follow. */
const running = (ms: number): string => {
  const t = Math.max(0, Math.floor(ms / 100));
  const s = Math.floor(t / 10);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${t % 10}` : `${s}.${t % 10}`;
};

export class KartHud {
  private readonly root = el('div', 'kart-hud');
  private readonly place = el('div', 'kart-place');
  private readonly lapN = el('div', 'kart-lap-n');
  private readonly lap = el('div', 'kart-lap');
  private readonly last = el('b');
  private readonly best = el('b');
  private readonly speed = el('span', 'kart-speed-n', '0');
  private readonly bar = el('i');
  private readonly big = el('div', 'kart-big');
  private readonly say = el('div', 'kart-say');
  private readonly raceBtn: HTMLButtonElement;
  private bigT = 0;
  private sayT = 0;
  private readonly was = new Map<HTMLElement, string>();

  constructor(ui: HTMLElement, deps: HudDeps) {
    const board = el('div', 'kart-board panel');
    const times = el('div', 'kart-times');
    const a = el('span', '', 'Last ');
    a.append(this.last);
    const b = el('span', '', 'Best ');
    b.append(this.best);
    times.append(a, b);
    const mid = el('div', 'kart-mid');
    mid.append(this.lapN, this.lap);
    board.append(this.place, mid, times);
    this.place.hidden = true;
    const dash = el('div', 'kart-dash panel');
    const num = el('div', 'kart-speed');
    num.append(this.speed, el('span', 'kart-unit', 'mph'));
    const track = el('div', 'kart-bar');
    track.append(this.bar);
    dash.append(num, track);
    const row = el('div', 'kart-buttons');
    const make = (label: string, key: string, use: () => void) => {
      const x = el('button', 'btn kart-btn', label);
      x.type = 'button';
      if (key) x.append(el('span', 'key', key));
      // (a tap must not leave the button with the keyboard: Space is the brake)
      x.addEventListener('click', () => {
        x.blur();
        use();
      });
      x.addEventListener('pointerdown', (e) => e.stopPropagation());
      row.append(x);
      return x;
    };
    this.raceBtn = make('Race', 'R', deps.race);
    make('View', keyLabel('carView'), deps.view);
    make('Get out', keyLabel('interact'), deps.out);
    dash.append(row);
    this.big.setAttribute('role', 'status');
    this.say.setAttribute('role', 'status');
    this.root.append(board, this.say, this.big, dash);
    ui.append(this.root);
    this.set(this.last, '–');
    this.set(this.best, '–');
  }

  private set(e: HTMLElement, text: string): void {
    if (this.was.get(e) === text) return;
    this.was.set(e, text);
    e.textContent = text;
  }

  /** Every frame. `place` 0: not in a race. */
  show(o: { mph: number; k: number; lap: string; clock: number | null; last: number | null; best: number | null; place: number; of: number; race: string }): void {
    this.set(this.speed, String(Math.round(o.mph)));
    this.bar.style.transform = `scaleX(${Math.min(1, o.k).toFixed(2)})`;
    this.set(this.lapN, o.lap);
    this.set(this.lap, o.clock === null ? '–' : running(o.clock));
    this.set(this.last, o.last === null ? '–' : lapText(o.last));
    this.set(this.best, o.best === null ? '–' : lapText(o.best));
    if (this.place.hidden !== !o.place) this.place.hidden = !o.place;
    if (o.place) this.set(this.place, `${ordinal(o.place)} of ${o.of}`);
    const first = this.raceBtn.firstChild;
    if (first && first.textContent !== o.race) first.textContent = o.race;
  }

  /** Out of sight while a card is up. */
  hide(on: boolean): void {
    if (this.root.classList.contains('off') !== on) this.root.classList.toggle('off', on);
  }

  /** A word across the view ("3", "Go!"). */
  shout(text: string, kind: 'count' | 'go' | 'good' = 'count', secs = 0.9): void {
    this.big.textContent = text;
    this.big.className = `kart-big on ${kind}`;
    this.bigT = secs;
  }

  /** A line under the board for a few seconds. */
  tell(text: string, secs = 4): void {
    this.say.textContent = text;
    this.say.classList.add('on');
    this.sayT = secs;
  }

  update(dt: number): void {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big.classList.remove('on');
    if (this.sayT > 0 && (this.sayT -= dt) <= 0) this.say.classList.remove('on');
  }

  dispose(): void {
    this.root.remove();
  }
}
