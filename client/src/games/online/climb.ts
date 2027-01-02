// The page Crossing, Pump, Snakes and Rock Paper Scissors share (docs/rules/online-games.md §13 to
// §16): a bet, steps that each multiply what rides or lose it, and a cash-out whenever the player
// likes. A game brings its picture, its words and its numbers; the bet panel, the buttons, the
// keys, autobet, the facts and the results are the same in all four, and the same as the rest of
// the site.
//
// Every step is drawn on the server when it is asked for (shared/src/games/climb.ts), so nothing
// ahead of time ever reaches the page.
//
// Auto: each round of a run bets, takes steps until it has won the number set, then cashes out (a
// step that loses ends the round). Only the round's own messages go.

import './climb.css';
import type { GameClientModule, TableView, TableViewCtx } from '../contract.ts';
import type { GameEvent, GameId } from '../../../../shared/src/engine.ts';
import type { Cents } from '../../../../shared/src/money.ts';
import { formatMoney } from '../../table/money.ts';
import type { ClimbOpts, ClimbResult, ClimbView } from '../../../../shared/src/games/climb.ts';
import { attractTexture, pcModel, pcPose, PC_FOOTPRINT, PC_SEAT } from './pc.ts';
import { SegChoice, NumberField, actionButton, labelled, InfoList, OutcomePop, siteTone, shortTone, multText, payOf, pctText, EXACT_RETURN, type FlatBoard } from './screen.ts';
import { OnlineSite } from './site.ts';

/** What a step turned out to be, as the engine tells it. */
export interface ClimbStep {
  n: number;
  mark: number;
  safe: boolean;
  /** What rides after it, hundredths. */
  mult: number;
}

/** The round as a board draws it when nothing is moving. */
export interface ClimbScene<O extends ClimbOpts> {
  opts: O;
  path: readonly number[];
  playing: boolean;
  result: ClimbResult | null;
  /** What rides, or what the last round paid, hundredths. */
  mult: number;
  /** Auto's stop in steps, 0 in Manual. */
  goal: number;
}

export interface ClimbBoard<O extends ClimbOpts> {
  root: HTMLElement;
  /** Where the outcome pops up (the board by default). */
  popIn?: HTMLElement;
  show(scene: ClimbScene<O>): void;
  /** Play one step out; resolves when the player can see how it went. `quick` while Auto runs. */
  step(step: ClimbStep, scene: ClimbScene<O>, quick: boolean): Promise<void>;
  /** The round is over: what a cash-out missed, the board turned over (short; optional). */
  over?(result: ClimbResult, scene: ClimbScene<O>, quick: boolean): Promise<void>;
  /** Whether a click on the board plays a step now. */
  enable?(on: boolean): void;
  /** Every frame. */
  update?(dt: number): void;
  dispose?(): void;
}

export interface ClimbGame<O extends ClimbOpts> {
  game: GameId;
  title: string;
  accent: string;
  attract(g: CanvasRenderingContext2D, w: number, h: number): void;
  first: O;
  /** The difficulties, easiest first; none for a game without a choice. */
  levels?: { key: keyof O & string; label: string; options: { value: string; label: string; title: string }[] };
  /** A step's own choice (which hand to throw), sent with it; 0 without one. */
  choice?: { label: string; options: { value: number; label: string; title: string; key: string }[]; first: number };
  /** The first step follows the bet by itself: the game has nothing to look at before it. */
  straightIn?: true;
  words: {
    /** The main button mid-round ("Cross", "Throw rock"). */
    step(choice: number): string;
    /** A won step: "lane", "lanes". */
    unit: [string, string];
    /** The Tips line between rounds. */
    tip: string;
    /** The foot's first words: what this difficulty is. */
    about(o: O): string;
    /** The celebration's title for a round that went all the way. */
    top: string;
  };
  numbers: {
    /** Steps won along a path (a drawn hand wins nothing). */
    won(path: readonly number[]): number;
    /** The most steps a round can win. */
    most(o: O): number;
    /** Chance the next step is safe. */
    next(o: O, path: readonly number[]): number;
    /** What the next step won pays, hundredths, where it is one number. */
    pays(o: O, path: readonly number[]): number | null;
    /** What k steps won pay and how likely they are from the start, where those are one number each. */
    at(o: O, k: number): { mult: number; chance: number } | null;
  };
  /** The game's own lines in the facts, after the shared ones. */
  facts?(info: InfoList, o: O): void;
  flat: [FlatBoard, FlatBoard?];
  board(ctx: TableViewCtx, press: (choice?: number) => void): ClimbBoard<O>;
}

export function climbGame<O extends ClimbOpts>(d: ClimbGame<O>): GameClientModule {
  return {
    game: d.game,
    footprint: PC_FOOTPRINT,
    createModel: ({ quality }) => pcModel({ quality, attract: attractTexture((g, w, h) => d.attract(g, w, h)), accent: d.accent }),
    seats: () => [{ position: PC_SEAT, yaw: Math.PI }],
    playPose: () => pcPose(),
    mount: (ctx) => mount(d, ctx),
  };
}

const plural = (n: number, [one, many]: [string, string]) => `${n} ${n === 1 ? one : many}`;

function mount<O extends ClimbOpts>(d: ClimbGame<O>, ctx: TableViewCtx): TableView {
  let opts: O = { ...d.first };
  let choice = d.choice?.first ?? 0;
  let view: ClimbView<O> | null = null;
  let stack: Cents = 0;
  let busy = false;
  let animating = false;
  let sentAt = 0;
  /** Auto cashes out once a round has won this many steps. */
  let target = 1;
  /** The round on the board is a run's: the page steps on and cashes out itself. */
  let autoRound = false;
  const { won, most, next, pays, at } = d.numbers;

  const site = new OnlineSite(ctx, {
    game: d.game,
    title: d.title,
    action: 'Bet',
    primary: () => primary(),
    sync: () => sync(),
    auto: {
      gapMs: 600,
      play: () => {
        const bet = site.bet;
        if (!bet || busy || animating || playing()) return false;
        if (bet.value > stack) return 'not enough chips here for the next round';
        autoRound = true;
        pop.hide();
        act({ type: 'bet', amount: bet.value, ...opts });
        return true;
      },
      round: () => ({ bet: { type: 'bet', amount: site.bet!.value, ...opts }, moves: Array.from({ length: Math.min(target, most(opts)) }, () => (d.choice ? { type: 'step', choice } : { type: 'step' })) }),
      pills: true,
    },
  });
  const screen = site.screen;
  screen.flatBoard(...d.flat);

  const playing = () => view?.phase === 'playing';
  const steps = () => (view && playing() ? won(view.path) : 0);
  const byHand = () => !(site.locked && autoRound);

  const act = (a: object) => {
    if (busy || animating) return;
    busy = true;
    sentAt = performance.now();
    ctx.link.act(a);
    site.auto?.driver.asked();
    sync();
  };
  const takeStep = () => act(d.choice ? { type: 'step', choice } : { type: 'step' });

  const primary = () => {
    if (playing()) return void (byHand() && takeStep());
    const bet = site.bet;
    if (!bet) return;
    if (bet.value > stack) {
      shortTone(ctx.sfx);
      ctx.kit.toast('Not enough chips here for that bet.', 'err');
      return;
    }
    pop.hide();
    autoRound = false;
    act({ type: 'bet', amount: bet.value, ...opts });
  };
  const cashOut = () => {
    if (playing() && steps() > 0 && byHand()) act({ type: 'cashout' });
  };

  /** What goes on by itself: a run's round, and the first step where the bet is the first step. */
  const goOn = () => {
    if (!playing() || busy || animating || !view) return;
    if (site.locked && autoRound) act(steps() >= Math.min(target, most(opts)) ? { type: 'cashout' } : d.choice ? { type: 'step', choice } : { type: 'step' });
    else if (d.straightIn && view.path.length === 0) takeStep();
  };

  const board = d.board(ctx, (c) => {
    if (busy || animating || site.locked || site.autoOn) return;
    if (c !== undefined) {
      choice = c;
      choiceSeg?.set(c);
    }
    primary();
  });
  screen.main.append(board.root);
  const pop = new OutcomePop(board.popIn ?? board.root);

  const scene = (): ClimbScene<O> => ({
    opts,
    path: view?.path ?? [],
    playing: playing(),
    result: view?.result ?? null,
    mult: view?.mult ?? 0,
    goal: site.autoOn ? Math.min(target, most(opts)) : 0,
  });
  /** A fresh board for the choices made, the last round cleared off it. */
  const clear = () => {
    pop.hide();
    if (view && !playing()) view = { ...view, phase: 'idle', path: [], result: null, mult: 0 };
  };

  // --- the bet panel ---
  const levels = d.levels;
  const levelSeg =
    levels &&
    new SegChoice<string>(levels.options, String(opts[levels.key]), (v) => {
      opts = { ...opts, [levels.key]: v };
      setTarget(target);
      clear();
      siteTone(ctx.sfx, 880, 30, { type: 'triangle', gain: 0.03 });
      sync();
      board.show(scene());
    }).label(levels.label);
  if (levels && levelSeg) {
    levelSeg.root.classList.add('dense');
    site.controls.append(labelled(levels.label, levelSeg.root));
  }
  const choiceSeg =
    d.choice &&
    new SegChoice<number>(d.choice.options, choice, (v) => {
      choice = v;
      siteTone(ctx.sfx, 880, 30, { type: 'triangle', gain: 0.03 });
      sync();
    }).label(d.choice.label);
  if (d.choice && choiceSeg) {
    choiceSeg.root.classList.add('cl-choice');
    site.controls.append(labelled(d.choice.label, choiceSeg.root));
  }
  const setTarget = (n: number) => {
    target = Math.min(most(opts), Math.max(1, Math.round(n)));
    targetField.set(target);
  };
  const nudge = (by: number) => () => {
    setTarget(target + by);
    sync();
    if (!playing()) board.show(scene());
  };
  const targetField = new NumberField({
    label: 'Auto cashes out after',
    suffix: d.words.unit[1],
    format: String,
    value: target,
    onCommit: (n) => {
      setTarget(n);
      sync();
      if (!playing()) board.show(scene());
    },
  });
  targetField.addButton('−', `One ${d.words.unit[0]} fewer`, nudge(-1));
  targetField.addButton('+', `One ${d.words.unit[0]} more`, nudge(1));
  targetField.root.classList.add('cl-target');
  site.controls.append(targetField.root);
  const cash = actionButton('Cash out', cashOut, 'cash', 'C');
  cash.classList.add('os-fixed', 'cl-cash');
  cash.title = 'Take what rides (C)';
  site.extras.append(cash);
  const info = new InfoList('This round');
  site.facts.append(info.root);

  const sync = () => {
    const on = playing();
    const locked = site.locked;
    const block = busy || animating;
    const bet = site.bet;
    const path = view && on ? view.path : [];
    const k = won(path);
    const top = most(opts);
    site.midRound = on;
    if (!animating) screen.setStack(stack);
    bet?.setEnabled(!on && !busy && !locked);
    bet?.setMax(stack);
    const stake = on && view ? view.bet : (bet?.value ?? site.limits?.min ?? 100);
    const nextPays = pays(opts, path);
    if (on && view) {
      site.paintMain(`${d.words.step(choice)}${nextPays === null ? '' : ` · ${multText(nextPays)}`}`, 'go', block || !byHand());
      cash.textContent = k > 0 ? `Cash out ${formatMoney(payOf(view.bet, view.mult))}` : 'Cash out';
      cash.disabled = block || k === 0 || !byHand();
    } else site.paintMain('Bet', 'go', block || !bet || bet.value > stack, !!bet && bet.value <= stack);
    cash.hidden = !on;
    site.main.title = on ? `${d.words.step(choice)} (Space)` : 'Bet (Space)';
    levelSeg?.setEnabled(!on && !block && !locked);
    choiceSeg?.setEnabled(!block && !locked);
    board.enable?.(!block && !locked && !site.autoOn && (on || (!!bet && bet.value <= stack)));
    targetField.root.hidden = !site.autoOn;
    targetField.setEnabled(!locked);
    site.auto?.setEnabled(!on && !block);

    const p = next(opts, path);
    const [one] = d.words.unit;
    if (nextPays !== null) site.profit(`Profit on ${k === 0 ? 'the first' : 'the next'} ${one}`, payOf(stake, nextPays) - stake, `${multText(nextPays)} · ${pctText(p)}`);
    else site.profit('A safe roll', null, pctText(p));
    info.set('now', 'Cash out now', on && k > 0 && view ? `${multText(view.mult)} · ${formatMoney(payOf(view.bet, view.mult))}` : '—', on && k > 0 ? 'win' : null);
    if (nextPays !== null) info.set('next', `${k === 0 ? 'First' : 'Next'} ${one} pays`, multText(nextPays));
    info.set('odds', 'Chance', pctText(p));
    d.facts?.(info, opts);
    info.set('ret', 'Return', '99.00% at any stop');
    const goal = at(opts, target);
    targetField.setNote(site.autoOn && goal ? `${multText(goal.mult)} · ${pctText(goal.chance)}` : '');
    const lim = site.limits;
    screen.setNote(`${d.words.about(opts)} · ${EXACT_RETURN} at any stop${lim ? ` · Bet ${formatMoney(lim.min)} to ${formatMoney(lim.max)}` : ''} · Space bets and goes on · C cashes out`);
    if (!ctx.tips.on) site.tip(null);
    else if (!on || k === 0) site.tip(d.words.tip);
    else if (k < top) site.tip('Cashing out now and going on are worth the same on average: the next one is a fair bet, so it only changes the swings.');
  };
  const offTips = ctx.tips.subscribe(sync);

  const onOver = (e: GameEvent) => {
    const r = e as unknown as ClimbResult & { bet: Cents };
    autoRound = false;
    if (r.payout > 0) {
      const missed = r.ahead === null ? undefined : r.ahead === 0 ? 'and not one too soon' : undefined;
      pop.show(r.mult, r.payout, r.bet, site.locked ? 900 : 0, missed && r.payout > r.bet ? `Won ${formatMoney(r.payout)}, ${missed}` : undefined);
      ctx.sfx.play('chips-stack', { volume: 0.6 });
    }
    site.settle({
      bet: r.bet,
      payout: r.payout,
      mult: r.mult,
      moment: { title: r.outcome === 'top' ? d.words.top : `${d.title} ${multText(r.mult)}`, sub: `${plural(r.steps, d.words.unit)} · pays ${formatMoney(r.payout)} on ${formatMoney(r.bet)}` },
    });
  };

  board.show(scene());
  sync();

  return {
    onTable(snap) {
      stack = snap.you.stack;
      busy = false;
      animating = false;
      autoRound = false;
      site.table(snap);
      pop.hide();
      view = snap.view as ClimbView<O>;
      if (view.phase !== 'idle') {
        opts = { ...view.opts };
        if (levels) levelSeg!.set(String(opts[levels.key]));
      }
      setTarget(target);
      board.show(scene());
      sync();
      goOn();
    },

    async onEvents(events, v) {
      const after = v as ClimbView<O>;
      animating = true;
      busy = false;
      site.auto?.driver.answered();
      sync();
      try {
        for (const e of events) {
          if (e.type === 'bet') {
            pop.hide();
            opts = { ...(e.opts as O) };
            view = { ...after, phase: 'playing', bet: Number(e.bet), path: [], mult: 0, result: null };
            board.show(scene());
            siteTone(ctx.sfx, 520, 60, { type: 'triangle', gain: 0.04, to: 760 });
          } else if (e.type === 'step') {
            const step = e as unknown as ClimbStep;
            // the board plays the step from where it stands
            await board.step(step, scene(), site.locked);
            if (view) view = { ...view, path: [...view.path, step.mark], mult: step.mult };
            if (step.safe && won(after.path) > 0) {
              const f = 620 * 2 ** (Math.min(24, won(view?.path ?? [])) / 12);
              siteTone(ctx.sfx, f, 100, { type: 'triangle', gain: 0.05 });
              siteTone(ctx.sfx, f * 1.5, 120, { type: 'triangle', gain: 0.03, at: 70 });
            }
          } else if (e.type === 'over') {
            const r = e as unknown as ClimbResult;
            if (view) view = { ...view, phase: 'over', result: r, mult: r.mult };
            onOver(e);
            await board.over?.(r, scene(), site.locked);
          } else if (e.type === 'void') view = after;
        }
      } finally {
        animating = false;
        view = after;
        board.show(scene());
        sync();
        goOn();
      }
    },

    onConnection: (open) => site.connection(open),

    onSeat(msg) {
      site.seat(msg);
      stack = msg.stack;
      sync();
    },

    onError(_code, msg) {
      site.error(msg);
      busy = false;
      autoRound = false;
      sync();
    },

    keydown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return false;
      if (e.code === 'Space') {
        if (!e.repeat) site.press();
        return true;
      }
      if (site.locked) return false;
      const key = e.key.toLowerCase();
      if (key === 'c' && playing()) {
        cashOut();
        return true;
      }
      const picked = d.choice?.options.find((x) => x.key.toLowerCase() === key);
      if (picked && !busy && !animating) {
        choice = picked.value;
        choiceSeg!.set(choice);
        sync();
        return true;
      }
      return false;
    },

    update(dt) {
      // A step the server never answered (the socket dropped it) stops holding the page.
      if (busy && performance.now() - sentAt > 6_000) {
        busy = false;
        sync();
      }
      board.update?.(dt);
      site.update(dt);
    },

    dispose() {
      offTips();
      pop.hide();
      board.dispose?.();
      site.dispose();
    },
  };
}
