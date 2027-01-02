// Auto-bet on the page: the Manual / Auto choice at the top of a game's bet panel, the settings
// block that Auto shows (how many bets, stop on a profit, stop on a loss, and how the run is
// going), and the stops the driver can't see for itself: the tab going to the background, a dialog
// coming up over the table (leaving's "Leave the table?", a buy-in, Settings), the network going.
// While Auto is chosen the game's main button reads Start autobet or Stop autobet (site.ts paints
// it), and Space presses it.

import type { Cents } from '../../../../shared/src/money.ts';
import { formatMoney } from '../../table/money.ts';
import { el } from '../../ui/kit.ts';
import { onOverlayChange, overlayCount } from '../../ui/keyboard.ts';
import type { SkipDone, SkipPlan } from '../../../../shared/src/games/skip.ts';
import { AUTO_BETS, AutoBet, autoCount, restOf, type AutoStops, type PlayFn, type SkipRound } from './auto.ts';
import { SegChoice, actionButton, labelled, paintButton } from './screen.ts';
import { skipLine } from './skipcard.ts';

/** The stops last chosen at each game, for the next sitting this visit. */
const remembered = new Map<string, AutoStops>();

export interface AutoControlOpts {
  /** Which game (its stops are remembered apart). */
  game: string;
  /** The beat between one bet playing out and the next going, ms. */
  gapMs: number;
  answerMs?: number;
  play: PlayFn;
  /** 2.0: skip a run to its end. */
  skip: {
    /** The round the game's Auto would play now, or why it can't. */
    round(): SkipRound | string;
    /** The server can land a round already out (Crash's rocket); otherwise it plays out first. */
    live?: boolean;
    send(plan: SkipPlan): Promise<SkipDone | null>;
    /** What the run came to: the page shows it. */
    done(d: SkipDone): void;
  };
  /** The bet a run would place now (the settings' summary). */
  bet(): Cents;
  /** Auto chosen or left, a run started, moved on or stopped: the view redraws. */
  changed(): void;
  /** Tell the player why a run stopped. */
  say(text: string): void;
}

/** A dollar field that can be left empty (off): stop on profit, stop on loss. */
class MoneyInput {
  readonly root: HTMLElement;
  readonly input = el('input', 'os-num-input os-auto-input');

  constructor(label: string, value: Cents | null, onChange: () => void) {
    this.input.type = 'text';
    this.input.inputMode = 'decimal';
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.placeholder = 'Off';
    this.input.setAttribute('aria-label', `${label} (dollars, empty for off)`);
    this.set(value);
    this.input.addEventListener('change', () => {
      this.set(this.value);
      onChange();
    });
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.input.blur();
    });
    const field = el('div', 'os-field');
    field.append(el('span', 'os-bet-sign', '$'), this.input);
    this.root = labelled(label, field);
  }

  /** Whole cents, or null when empty, zero or not a number. */
  get value(): Cents | null {
    const n = Number(this.input.value.replace(/[$,\s]/g, ''));
    return this.input.value.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
  }

  set(v: Cents | null): void {
    this.input.value = v === null ? '' : (v / 100).toFixed(2).replace(/\.00$/, '');
  }

  setEnabled(on: boolean): void {
    this.input.disabled = !on;
  }
}

export class AutoControl {
  readonly driver: AutoBet;
  /** Manual or Auto, at the top of the panel. */
  readonly modes: SegChoice<'manual' | 'auto'>;
  /** The settings, shown while Auto is chosen. */
  readonly block = el('div', 'os-auto');
  private readonly count: SegChoice<string>;
  private readonly profit: MoneyInput;
  private readonly loss: MoneyInput;
  private readonly status = el('div', 'os-auto-status');
  /** Play the whole run, or what's left of one going, at once. */
  readonly skipBtn = actionButton('Skip to end', () => void this.skip(), 'plain');
  /** Waiting for the round that's out to finish on the page, then the rest is skipped. */
  private wanted = false;
  /** The table is playing it. */
  private skipping = false;
  /** Pressed once on a run that only the chips would stop: the next press plays it. */
  private sure = false;
  private stops: AutoStops;
  /** Why the last run stopped, shown until the next starts or the settings change. */
  private why = '';
  private readonly offs: (() => void)[] = [];

  constructor(private readonly o: AutoControlOpts) {
    this.stops = remembered.get(o.game) ?? { bets: 25, profit: null, loss: null };
    this.driver = new AutoBet(
      {
        play: o.play,
        changed: () => this.changed(),
        stopped: (why) => {
          // the games' reasons read on from the dot ("not enough chips here..."): one sentence case
          this.why = why ? `Auto stopped · ${why[0]!.toUpperCase()}${why.slice(1)}` : 'Auto stopped';
          this.paint();
          if (why) o.say(this.why);
        },
      },
      { gapMs: o.gapMs, answerMs: o.answerMs },
    );
    this.modes = new SegChoice<'manual' | 'auto'>(
      [
        { value: 'manual', label: 'Manual', title: 'Bet one round at a time' },
        { value: 'auto', label: 'Auto', title: 'Bet round after round until a stop' },
      ],
      'manual',
      () => this.changed(),
    ).label('Betting');
    this.modes.root.classList.add('os-modes');

    const key = (n: number | null) => (n === null ? '∞' : String(n));
    this.count = new SegChoice<string>(
      AUTO_BETS.map((n) => ({ value: key(n), label: key(n), title: n === null ? 'Until something stops it' : `${n} bets` })),
      key(this.stops.bets),
      (v) => {
        this.stops = { ...this.stops, bets: v === '∞' ? null : Number(v) };
        this.keep();
      },
    );
    this.count.root.classList.add('os-auto-count');
    this.profit = new MoneyInput('Stop on profit', this.stops.profit, () => {
      this.stops = { ...this.stops, profit: this.profit.value };
      this.keep();
    });
    this.loss = new MoneyInput('Stop on loss', this.stops.loss, () => {
      this.stops = { ...this.stops, loss: this.loss.value };
      this.keep();
    });
    const pair = el('div', 'os-auto-stops');
    pair.append(this.profit.root, this.loss.root);
    this.block.append(labelled('Number of bets', this.count.root), pair, this.status);
    this.block.hidden = true;
    this.skipBtn.classList.add('os-fixed', 'os-skip-btn');
    this.skipBtn.title = 'Play every bet at once and see what it comes to';

    // What the driver can't see: the page in the background, a dialog over the table, no network.
    const hidden = () => {
      if (document.visibilityState === 'hidden') this.driver.stop('');
    };
    document.addEventListener('visibilitychange', hidden);
    this.offs.push(() => document.removeEventListener('visibilitychange', hidden));
    this.offs.push(onOverlayChange((open) => open > 0 && this.driver.stop('')));
    const offline = () => this.driver.stop('This device went offline');
    addEventListener('offline', offline);
    this.offs.push(() => removeEventListener('offline', offline));
    this.paint();
  }

  /** Auto is chosen (the panel shows its settings, the main button starts and stops runs). */
  get on(): boolean {
    return this.modes.value === 'auto';
  }

  get running(): boolean {
    return this.driver.running;
  }

  /** The table is playing a run at once: nothing else goes until it answers. */
  get away(): boolean {
    return this.skipping;
  }

  /**
   * Skip to the end: the run as it's set, or the rest of the one going, played by the table in one
   * go. The bets are the same real ones, by the same stops; only the watching is left out.
   */
  async skip(): Promise<void> {
    const run = this.driver.run;
    if (this.skipping || overlayCount() > 0) return;
    if (run && this.driver.busy && !this.o.skip.live) {
      // the round on the page is already decided: let it finish, then go
      this.wanted = !this.wanted;
      this.paint();
      return;
    }
    const round = this.o.skip.round();
    if (typeof round === 'string') {
      this.driver.stop(null);
      this.tell(round);
      return;
    }
    const stops = restOf(run ? run.stops : { ...this.stops, profit: this.profit.value, loss: this.loss.value }, run);
    if (stops.bets === null && stops.loss === null && !this.sure) {
      this.sure = true;
      this.paint();
      return;
    }
    this.sure = false;
    this.wanted = false;
    this.why = '';
    this.driver.stop(null);
    this.skipping = true;
    this.changed();
    const done = await this.o.skip.send({ ...round, ...stops });
    this.skipping = false;
    if (done) {
      this.why = skipLine(done);
      this.o.skip.done(done);
    }
    this.changed();
  }

  /** Say why nothing went, in one sentence case. */
  private tell(why: string): void {
    this.why = `${why[0]!.toUpperCase()}${why.slice(1)}`;
    this.paint();
    this.o.say(this.why);
  }

  /** The main button (or Space) while Auto is chosen: start a run, or stop the one going. */
  toggle(): void {
    if (this.skipping) return;
    if (this.driver.running) {
      this.driver.stop('');
      return;
    }
    // a dialog is up (it holds the keyboard): nothing starts behind it
    if (overlayCount() > 0) return;
    this.why = '';
    this.driver.start({ ...this.stops, profit: this.profit.value, loss: this.loss.value });
  }

  /** The main button's words and look while Auto is chosen. */
  label(): { text: string; kind: 'go' | 'plain' } {
    const r = this.driver.run;
    return r ? { text: `Stop · ${autoCount(r)}`, kind: 'plain' } : { text: 'Start autobet', kind: 'go' };
  }

  /** Whether a run could start now (the site's word on the main button). */
  setReady(on: boolean): void {
    const ready = on || this.driver.running;
    if (ready === this.ready) return;
    this.ready = ready;
    this.paint();
  }
  private ready = false;

  /** Leave Auto (a game that can't run it now); a run going stops. */
  manual(): void {
    this.driver.stop(null);
    if (this.on) {
      this.modes.set('manual');
      this.changed();
    }
  }

  /** The settings can change only between runs, and Manual/Auto only when `free` (no round showing). */
  setEnabled(free: boolean): void {
    const idle = !this.driver.running && !this.skipping;
    this.modes.setEnabled(idle && free);
    this.count.setEnabled(idle);
    this.profit.setEnabled(idle);
    this.loss.setEnabled(idle);
  }

  update(dt: number): void {
    if (this.wanted && !this.driver.busy) {
      this.wanted = false;
      // (the round that was out may have been the run's last)
      if (this.driver.running) {
        void this.skip();
        return;
      }
    }
    this.driver.update(dt);
  }

  /** The table's link dropped (a run stops at once: nothing more goes out into a dead socket). */
  connection(open: boolean): void {
    if (!open) this.driver.stop('The connection dropped');
  }

  dispose(): void {
    this.driver.stop(null);
    for (const off of this.offs.splice(0)) off();
  }

  private keep(): void {
    remembered.set(this.o.game, { ...this.stops });
    this.why = '';
    this.sure = false;
    this.paint();
  }

  private changed(): void {
    this.block.hidden = !this.on;
    if (!this.driver.running) this.wanted = false;
    this.paint();
    this.o.changed();
  }

  /** The line under the settings: what a run would do, how it's going, or why it stopped. */
  private paint(): void {
    const r = this.driver.run;
    let text: string;
    let tone = '';
    this.skipBtn.hidden = !this.on;
    const label = this.skipping ? 'Playing…' : this.wanted ? 'Skipping…' : this.sure ? 'Yes, play' : r ? 'Skip the rest' : 'Skip to end';
    paintButton(this.skipBtn, label, this.sure ? 'cash' : 'plain', this.skipping || !this.ready);
    if (this.sure) {
      text = 'With no number of bets and no loss limit, this plays until the chips here run out, or 10,000 bets.';
    } else if (r) {
      const left = r.stops.bets === null ? `${r.settled} played` : `${r.settled} of ${r.stops.bets}`;
      text = `Running · ${left} · ${formatMoney(r.net, { sign: true })}`;
      tone = r.net > 0 ? 'win' : r.net < 0 ? 'lose' : '';
    } else if (this.why) {
      text = this.why;
    } else {
      const n = this.stops.bets === null ? 'Bets until stopped' : `${this.stops.bets} bets`;
      const stops = [this.profit.value !== null ? `up ${formatMoney(this.profit.value)}` : '', this.loss.value !== null ? `down ${formatMoney(this.loss.value)}` : ''].filter(Boolean);
      text = `${n} at ${formatMoney(this.o.bet())}${stops.length ? `, stopping ${stops.join(' or ')}` : ''}. Stops when the chips run short.`;
    }
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.className = `os-auto-status${tone ? ` ${tone}` : ''}`;
  }

  /** The bet changed: the summary says the new amount. */
  refresh(): void {
    this.paint();
  }
}
