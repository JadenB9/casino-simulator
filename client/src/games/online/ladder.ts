// The multipliers a climb goes up, along the bottom of a board: a window onto every step, sliding
// as the round climbs. The steps won are green, the next one is outlined, Auto's stop is in blue.

import { el } from '../../ui/kit.ts';

/** A step's tile and the gap after it (climb.css). */
const STEP_W = 109;

/** A step's multiplier, short enough for its tile: 1.98×, 1,013.76×, 1,038,090×. */
export const stepText = (m: number): string => {
  const whole = m >= 1_000_000;
  return `${(m / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}×`;
};

export class Ladder {
  readonly root = el('div', 'cl-ladder');
  private readonly window = el('div', 'cl-track-window');
  private readonly track = el('div', 'cl-track');
  private steps: HTMLElement[] = [];
  private key = '';

  constructor(private readonly name: (k: number) => string) {
    this.window.append(this.track);
    this.root.append(this.window);
  }

  /** The steps to show, by their multipliers in hundredths (redrawn only when they change). */
  set(mults: readonly number[]): void {
    const key = mults.join();
    if (key === this.key) return;
    this.key = key;
    this.steps = mults.map((m, i) => {
      const s = el('div', 'cl-step');
      s.append(el('span', 'cl-step-m', stepText(m)), el('span', 'cl-step-n', this.name(i + 1)));
      return s;
    });
    this.track.replaceChildren(...this.steps);
  }

  /** `k` steps won, the next one lit while the round is `live`; `goal` is Auto's stop (0 for none). */
  show(k: number, live: boolean, goal: number): void {
    this.steps.forEach((s, i) => {
      s.classList.toggle('done', i < k);
      s.classList.toggle('next', live && i === k);
      s.classList.toggle('goal', i === goal - 1);
    });
    const shown = Math.max(1, Math.floor((this.window.clientWidth + 8) / STEP_W) || 8);
    const first = Math.max(0, Math.min(this.steps.length - shown, k - 1));
    this.track.style.transform = `translateX(${-first * STEP_W}px)`;
  }
}
