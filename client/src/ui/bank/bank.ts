// The bank at the cage: a private bank's app in the teller's window. Accounts down the left
// (checking, savings, term deposits, the Casino Index) with what's in each, then Transfer and
// Statement; the chosen one fills the right: its figure, a line saying where it stands, and its
// form. Every amount is checked as it's typed (the reason under the field when it can't go
// through, the button off until it can) and previewed before you press: where the money ends up.
// Checking keeps the cashier's one rule: under $10,000 in all, the bank tops you up to $50,000, as
// often as that happens, and not before. No countdowns, no offers, no "claim now": numbers, rates
// and what each thing does.

import './bank.css';
import type { Profile, ProfileBank } from '../../../../shared/src/protocol.ts';
import { formatFortune, fortune, formatMoney, type Cents } from '../../../../shared/src/money.ts';
import {
  DEPOSIT_CAP, DEPOSIT_MAX_OPEN, DEPOSIT_MIN, EARLY_FEE_PPM, FUND_CAP, FUND_DAY_DRIFT, FUND_DAY_VOL, FUND_MIN, FUND_NAME, INTEREST_DEN, REFILL_BELOW, REFILL_TO, SAVINGS_MOST, SAVINGS_TIERS,
  SEND, TERMS, accrue, depositInterest, earlyFee, formatPrice, formatUnits, interestWeight, nextPayday, notYet, refillFor, unitsFor, valueOf, type BankState, type DepositView,
  type MarketResponse, type Received, type StatementLine, type TermId,
} from '../../../../shared/src/bank.ts';
import { el, modal } from '../kit.ts';
import type { AccountApi, Closable, SessionLike, SfxLike } from '../menu/deps.ts';
import { openSheet } from '../menu/sheet.ts';
import { gameName, problemText, segmented, statTile } from '../menu/parts.ts';
import * as realBank from './api.ts';
import type { BankApi } from './api.ts';
import { PriceChart } from './chart.ts';
import { dayHeading, describe, lineAmount, lineGroup, parseDollars, percent, termLabel, until, type LineGroup } from './words.ts';
import { wallet, withMoney } from '../../app/fortune.ts';

export type BankPane = 'checking' | 'savings' | 'deposits' | 'fund' | 'send' | 'statement';

export interface BankDeps {
  root: HTMLElement;
  api: Pick<AccountApi, 'me' | 'takeLoan'>;
  session: SessionLike;
  onClose?(): void;
  sfx?: Pick<SfxLike, 'play'>;
  /** v6 bank6: the bank's calls (the real ones unless a dev page brings stand-ins). */
  bank?: BankApi;
  /** Which account opens first. */
  start?: BankPane;
}

type Note = { text: string; kind: '' | 'ok' | 'err' };

/**
 * Chips on tables as far as this client knows: a table's live stack where the server reported
 * one, otherwise what went in. `sure` is false when any table is only known by what went in.
 */
function onTables(p: Profile): { chips: Cents; sure: boolean } {
  let chips = 0;
  let sure = true;
  for (const t of p.tables) {
    if (t.stack === undefined) sure = false;
    chips += t.stack ?? t.escrow;
  }
  return { chips, sure };
}

/** Savings, deposits and the fund, from the bank's own figures when we have them. */
function inBank(p: Profile, s: BankState | null): Cents {
  if (s) return s.savings.balance + s.deposits.filter((d) => d.closedAt === undefined).reduce((t, d) => t + d.principal, 0) + s.fund.value;
  return p.bank ? p.bank.savings + p.bank.deposits + p.bank.fundValue : 0;
}

/** Where the player stands with the cashier, from the numbers alone. The server has the last word. */
function standing(p: Profile, s: BankState | null): Note & { canAsk: boolean } {
  const { chips, sure } = onTables(p);
  const banked = inBank(p, s);
  const total = p.balance + chips + banked;
  // Over the line without the tables: nothing on any table can change that.
  if (p.balance + banked >= REFILL_BELOW) return { text: notYet(fortune(total, p.blocks), chips, banked), kind: '', canAsk: false };
  if (!sure) {
    // The bank asks each table what those chips are worth now, so let the player ask.
    return { text: `${formatMoney(chips)} went onto tables. The bank counts those chips at what they are worth now when you ask.`, kind: '', canAsk: true };
  }
  const add = refillFor(total);
  if (add === 0) return { text: notYet(fortune(total, p.blocks), chips, banked), kind: '', canAsk: false };
  return { text: `You have ${formatMoney(total)} in all. The bank will add ${formatMoney(add)}.`, kind: 'ok', canAsk: true };
}

/** An amount in the statement: a fortune in words, its every figure on pointing at it. */
function figure(cls: string, amount: Cents | bigint | null, sign = false): HTMLElement {
  const text = amount === null ? '' : `${sign && amount > 0 ? '+' : ''}${formatFortune(amount)}`;
  const e = el('span', `money ${cls}`.trim(), text);
  if (amount !== null && /[a-z]/.test(text)) e.title = formatMoney(amount, { sign });
  return e;
}

const TAKE = `Top up to ${formatMoney(REFILL_TO)}`;
const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const shortFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Interest earned since midnight and not paid yet, in dollars to four places (it ticks). */
function accruedText(s: BankState, now: number): string {
  const st = accrue(s.savings, Math.max(now, s.savings.since)).state;
  const cents = st.accrued + st.frac / INTEREST_DEN;
  return `$${(cents / 100).toFixed(4)}`;
}

/** What a savings balance earns in a day, to the cent: each tier's slice at its rate. */
function perDay(balance: Cents): Cents {
  return Math.floor(interestWeight(balance) / 10_000);
}

/** The bank's figures on the profile, so the HUD and the profile agree with the bank at once. */
function profileBank(s: BankState): ProfileBank {
  const deposits = s.deposits.filter((d) => d.closedAt === undefined).reduce((t, d) => t + d.principal, 0);
  return { savings: s.savings.balance, deposits, fundCost: s.fund.cost, fundValue: s.fund.value, gain: s.gain, worth: s.worth };
}

let fieldSeq = 0;

interface Field {
  root: HTMLElement;
  input: HTMLInputElement;
  value(): Cents | null;
  set(c: Cents): void;
  clear(): void;
  /** Say what's wrong under the field, or nothing (null). */
  problem(text: string | null): void;
}

/** A field for dollars: "$" in front, tabular figures, and a line under it for what's wrong. */
function amountField(label: string, id: string): Field {
  const root = el('label', 'bank-field');
  root.htmlFor = id;
  const input = el('input', 'bank-input money');
  input.id = id;
  input.type = 'text';
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.placeholder = '0.00';
  const box = el('span', 'bank-input-box');
  box.append(el('span', 'bank-dollar', '$'), input);
  const hint = el('span', 'bank-hint');
  hint.id = `bank-hint-${++fieldSeq}`;
  hint.setAttribute('aria-live', 'polite');
  input.setAttribute('aria-describedby', hint.id);
  root.append(el('span', 'field-label', label), box, hint);
  return {
    root,
    input,
    value: () => parseDollars(input.value),
    set(c) {
      input.value = (c / 100).toFixed(2);
      input.dispatchEvent(new Event('input'));
    },
    clear() {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    },
    problem(text) {
      hint.textContent = text ?? '';
      box.classList.toggle('bad', !!text);
      input.setAttribute('aria-invalid', String(!!text));
    },
  };
}

function textField(label: string, id: string, max: number, placeholder = ''): { root: HTMLElement; input: HTMLInputElement; hint: HTMLElement; count: HTMLElement } {
  const root = el('label', 'bank-field');
  root.htmlFor = id;
  const input = el('input', 'bank-input');
  input.id = id;
  input.type = 'text';
  input.maxLength = max;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = placeholder;
  const box = el('span', 'bank-input-box');
  const count = el('span', 'bank-count');
  box.append(input, count);
  const hint = el('span', 'bank-hint');
  hint.id = `bank-hint-${++fieldSeq}`;
  hint.setAttribute('aria-live', 'polite');
  input.setAttribute('aria-describedby', hint.id);
  root.append(el('span', 'field-label', label), box, hint);
  return { root, input, hint, count };
}

function btn(label: string, cls = ''): HTMLButtonElement {
  const b = el('button', `btn ${cls}`.trim(), label);
  b.type = 'button';
  return b;
}

/** "Checking  $1,200.00" under a field; clicking fills the field with it (`all`: what it holds, when more than can go). */
function fill(label: string, field: Field, amount: () => Cents, all: () => Cents | bigint = amount): { b: HTMLButtonElement; paint(): void } {
  const b = el('button', 'bank-fill');
  b.type = 'button';
  b.addEventListener('click', () => field.set(amount()));
  const paint = () => {
    b.replaceChildren(el('span', '', label), el('span', 'money', formatFortune(all())));
    b.disabled = amount() <= 0;
  };
  paint();
  return { b, paint };
}

function status(): { root: HTMLElement; show(n: Note | null): void } {
  const root = el('p', 'bank-status');
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;
  return {
    root,
    show(n) {
      root.hidden = !n;
      root.textContent = n?.text ?? '';
      root.className = `bank-status ${n?.kind ?? ''}`.trim();
    },
  };
}

/** A preview line: what pressing would do, or why it can't (a reason in place of the numbers). */
function previewRow(label: string): { root: HTMLElement; show(text: string | null, bad?: boolean): void } {
  const root = el('div', 'bank-row');
  const what = el('span', 'bank-row-label', label);
  const text = el('span', 'bank-row-text');
  root.append(what, text);
  return {
    root,
    show(t, bad = false) {
      root.hidden = t === null;
      text.textContent = t ?? '';
      root.classList.toggle('bad', bad);
    },
  };
}

/** "$1,200 → $950" */
const move = (from: Cents, to: Cents) => `${formatMoney(from)} → ${formatMoney(to)}`;
/** The same for checking, which may be a fortune: now, and with `by` more or less. */
const moveChecking = (s: BankState, by: Cents) => `${formatFortune(wallet(s))} → ${formatFortune(wallet(s) + BigInt(by))}`;

interface Pane {
  root: HTMLElement;
  paint(s: BankState): void;
  tick?(now: number): void;
  shown?(): void;
  destroy?(): void;
}

export function openBank(deps: BankDeps): Closable {
  const bank = deps.bank ?? realBank;
  let off = () => {};
  let timer = 0;
  let state: BankState | null = null;
  /** Server time less ours, so the ticking figures match the server's clock. */
  let skew = 0;
  const panes = new Map<BankPane, Pane>();
  const sheet = openSheet(deps.root, {
    title: 'Bank',
    subtitle: ' ',
    cls: 'bank-sheet',
    onClose: () => {
      off();
      clearInterval(timer);
      for (const p of panes.values()) p.destroy?.();
      deps.onClose?.();
    },
  });

  // --- the rail: accounts with what's in them, then the two services -------------------------
  const rail = el('nav', 'bank-rail');
  rail.setAttribute('aria-label', 'Accounts');
  const railItems = new Map<BankPane, { b: HTMLButtonElement; amount: HTMLElement }>();
  const railItem = (id: BankPane, label: string, withAmount: boolean) => {
    const b = el('button', 'bank-rail-item');
    b.type = 'button';
    const amount = el('span', 'bank-rail-amount money');
    b.append(el('span', 'bank-rail-label', label));
    if (withAmount) b.append(amount);
    b.addEventListener('click', () => show(id));
    railItems.set(id, { b, amount });
    return b;
  };
  rail.append(
    el('div', 'bank-rail-head', 'Accounts'),
    railItem('checking', 'Checking', true),
    railItem('savings', 'Savings', true),
    railItem('deposits', 'Term deposits', true),
    railItem('fund', FUND_NAME, true),
    el('div', 'bank-rail-head', 'Services'),
    railItem('send', 'Send money', false),
    railItem('statement', 'Statement', false),
  );
  // the arrows move down the rail, the way they move through a list
  rail.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...railItems.values()].map((r) => r.b);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    const next = items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]!;
    next.focus();
    next.click();
  });
  const main = el('div', 'bank-main');
  const wrap = el('div', 'bank-wrap');
  wrap.append(rail, main);
  // until the bank answers (a class of its own: the panes' lines are .bank-status)
  const loading = el('p', 'bank-loading quiet', 'Opening your accounts.');
  sheet.body.append(wrap);

  const now = () => Date.now() + skew;

  const setState = (s: BankState) => {
    state = s;
    skew = s.now - Date.now();
    loading.remove();
    const p = deps.session.profile;
    if (p && (p.balance !== s.balance || p.blocks !== s.blocks || p.rev !== s.rev || p.bank?.worth !== s.worth || p.bank?.gain !== s.gain)) {
      deps.session.set({ ...withMoney(p, { ...s, rev: Math.max(p.rev, s.rev) }), bank: profileBank(s) });
    }
    sheet.sub.textContent = `Net worth ${formatMoney(fortune(s.worth, s.blocks))}`;
    const open = s.deposits.filter((d) => d.closedAt === undefined).reduce((t, d) => t + d.principal, 0);
    railItems.get('checking')!.amount.textContent = formatFortune(wallet(s));
    railItems.get('savings')!.amount.textContent = formatMoney(s.savings.balance);
    railItems.get('deposits')!.amount.textContent = formatMoney(open);
    railItems.get('fund')!.amount.textContent = formatMoney(s.fund.value);
    const inbox = railItems.get('send')!.b;
    inbox.classList.toggle('has-news', s.inbox.length > 0);
    // a deposit that has come due says so on the rail
    railItems.get('deposits')!.b.classList.toggle('has-news', s.deposits.some((d) => d.closedAt === undefined && d.maturesAt <= s.now));
    for (const pane of panes.values()) pane.paint(s);
  };

  const refresh = () =>
    bank
      .bank()
      .then((s) => !sheet.closed && setState(s))
      .catch((err) => {
        if (state) return;
        loading.textContent = problemText(err);
        loading.classList.add('err');
      });

  /**
   * One operation id per request until the bank has answered it: a press again after a dropped
   * answer (or a server error) is a retry of the same operation, which the bank does once; a
   * refusal or a success lets it go, so the next press is a new one.
   */
  const ops = new Map<string, string>();
  const opFor = (key: string): string => {
    let op = ops.get(key);
    if (!op) {
      op = realBank.newOp();
      ops.set(key, op);
    }
    return op;
  };

  /** Run a bank operation from a button: the button waits, the pane's line says how it went. */
  const act = async (button: HTMLButtonElement, line: ReturnType<typeof status>, key: string, run: (op: string) => Promise<BankState>, done: (s: BankState) => string): Promise<boolean> => {
    if (button.disabled) return false;
    const label = button.textContent;
    button.disabled = true;
    button.classList.add('busy');
    line.show(null);
    try {
      const s = await run(opFor(key));
      ops.delete(key);
      setState(s);
      line.show({ text: done(s), kind: 'ok' });
      deps.sfx?.play('chips-stack', { volume: 0.5 });
      return true;
    } catch (err) {
      const st = (err as { status?: number }).status;
      if (st && st < 500) ops.delete(key);
      line.show({ text: problemText(err), kind: 'err' });
      void refresh();
      return false;
    } finally {
      button.disabled = false;
      button.classList.remove('busy');
      button.textContent = label;
    }
  };

  /** A pane's heading: what the account is called, its figure, and a line on where it stands. */
  const header = (label: string) => {
    const root = el('div', 'bank-head');
    const big = el('div', 'bank-big money');
    const line = el('p', 'bank-headline');
    root.append(el('div', 'bank-sub', label), big, line);
    return { root, big, line };
  };

  // --- checking ------------------------------------------------------------------------------
  const checking = (): Pane => {
    const root = el('section', 'bank-pane');
    const stats = el('div', 'stats fit bank-stats');
    const bal = statTile('Balance', '');
    const tables = statTile('Chips on tables', '');
    const loans = statTile('Loans taken', '');
    stats.append(bal.tile, tables.tile, loans.tile);
    // the next things you might do with what's in checking
    const jumps = el('div', 'bank-jumps');
    for (const [label, pane] of [['To savings', 'savings'], ['Term deposit', 'deposits'], [`Buy the ${FUND_NAME}`, 'fund'], ['Send money', 'send']] as const) {
      const b = btn(label, 'ghost bank-jump');
      b.addEventListener('click', () => show(pane));
      jumps.append(b);
    }
    const inbox = el('div', 'bank-inbox');
    // Two lines, like the sign over a cage window: the question, then the answer.
    const rule = el('p', 'bank-rule');
    rule.append(el('span', '', `Under ${formatMoney(REFILL_BELOW)} in all?`), document.createTextNode(' '), el('span', '', `The bank tops you up to ${formatMoney(REFILL_TO)}.`));
    const terms = el(
      'p',
      'quiet bank-terms',
      'Your balance, every chip on every table and everything in the bank count, and so does money you sent other players in the last three days. Free, with nothing to repay, as often as you need it.',
    );
    const where = el('div', 'bank-where');
    const line = el('p', 'bank-status');
    line.setAttribute('aria-live', 'polite');
    const take = btn(TAKE, 'primary bank-take');
    const foot = el('div', 'sheet-foot');
    foot.append(take);
    const cage = el('div', 'bank-cage');
    cage.append(rule, terms, where, line, foot);
    root.append(stats, jumps, inbox, cage);

    let busy = false;
    let note: Note | null = null;
    const render = (p: Profile | null) => {
      if (!p) return;
      bal.value.textContent = formatMoney(wallet(p));
      // (every figure of it, on two lines where it needs them)
      bal.tile.classList.toggle('long', bal.value.textContent.length > 22);
      tables.value.textContent = formatMoney(onTables(p).chips);
      loans.value.textContent = String(p.loansTaken);
      where.replaceChildren();
      for (const t of p.tables) {
        const row = el('div', 'bank-table');
        row.append(el('span', '', gameName(t.game)), el('span', 'money', t.stack === undefined ? `${formatMoney(t.escrow)} bought in` : `${formatMoney(t.stack)} stack`));
        where.append(row);
      }
      const s = standing(p, state);
      const shown = note ?? s;
      line.textContent = shown.text;
      line.className = `bank-status ${shown.kind}`.trim();
      take.disabled = busy || !s.canAsk;
      take.hidden = note?.kind === 'ok';
      // gold only while it's offered: a gold button that can't be pressed reads as broken
      take.classList.toggle('primary', s.canAsk);
      take.classList.toggle('ghost', !s.canAsk);
      // the top-up is the cage's one action when it's offered; otherwise money moves on from here
      cage.classList.toggle('offered', s.canAsk);
      jumps.hidden = p.balance <= 0;
    };
    take.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      note = null;
      take.textContent = 'Asking the bank';
      render(deps.session.profile);
      try {
        const r = await deps.api.takeLoan();
        note = { text: `Loan made: ${formatMoney(r.loan.amount)} is in your balance, which makes ${formatMoney(REFILL_TO)} in all.`, kind: 'ok' };
        deps.sfx?.play('chips-stack', { volume: 0.6 });
        busy = false;
        take.textContent = TAKE;
        deps.session.set(r.profile);
        void refresh();
      } catch (err) {
        busy = false;
        take.textContent = TAKE;
        // The refusal says what the bank counted (or that chips were still moving).
        const code = (err as { body?: { error?: unknown } }).body?.error;
        note = { text: problemText(err), kind: code === 'BUSY' ? '' : 'err' };
        render(deps.session.profile);
        void deps.api.me().then((p) => !sheet.closed && deps.session.set(p)).catch(() => {});
      }
    });
    off = deps.session.on(render);
    render(deps.session.profile);
    void deps.api.me().then((p) => !sheet.closed && deps.session.set(p)).catch(() => {});
    return {
      root,
      paint(s) {
        paintInbox(inbox, s.inbox);
        render(deps.session.profile);
      },
    };
  };

  /** Money other players sent since you last looked; looking counts as seen. */
  const paintInbox = (box: HTMLElement, list: Received[]) => {
    box.replaceChildren();
    if (list.length === 0) return;
    box.append(el('div', 'bank-sub', 'Received'));
    for (const r of list) {
      const row = el('div', 'bank-inbox-row');
      const who = el('span', 'bank-inbox-who', `From ${r.from}`);
      if (r.note) who.append(el('span', 'bank-note', r.note));
      row.append(who, el('span', 'money win', formatMoney(r.amount, { sign: true })), el('span', 'quiet bank-when', shortFmt.format(r.at)));
      box.append(row);
    }
    const newest = Math.max(...list.map((r) => r.at));
    void bank.seen(newest).catch(() => {});
  };

  // --- savings -------------------------------------------------------------------------------
  const savingsPane = (): Pane => {
    const root = el('section', 'bank-pane');
    const head = header('Savings balance');
    const earning = el('p', 'bank-earning');
    const earningNow = el('span', 'money bank-ticking');
    const earningPaid = el('span', 'quiet');
    earning.append(el('span', '', 'Earned since midnight '), earningNow, earningPaid);
    const tiers = el('div', 'bank-tiers');
    const tierRows: { row: HTMLElement; from: Cents; upTo: Cents }[] = [];
    let from = 0;
    for (const t of SAVINGS_TIERS) {
      const row = el('div', 'bank-tier');
      row.append(el('span', '', from === 0 ? `First ${formatMoney(t.upTo)}` : `${formatMoney(from)} to ${formatMoney(t.upTo)}`), el('span', 'money', `${percent(t.bp, 10_000)} a day`));
      tiers.append(row);
      tierRows.push({ row, from, upTo: t.upTo });
      from = t.upTo;
    }
    const above = el('div', 'bank-tier');
    above.append(el('span', '', `Above ${formatMoney(from)}`), el('span', 'money', 'nothing'));
    tiers.append(above);
    tierRows.push({ row: above, from, upTo: Infinity });
    const field = amountField('Amount', 'bank-sav-amt');
    const fills = el('div', 'bank-fills');
    const fromChecking = fill('Checking', field, () => Math.min(state?.balance ?? 0, SAVINGS_MOST - (state?.savings.balance ?? 0)), () => wallet(state));
    const fromSavings = fill('Savings', field, () => state?.savings.balance ?? 0);
    fills.append(fromChecking.b, fromSavings.b);
    const preview = el('div', 'bank-preview bank-rows');
    const pin = previewRow('Deposit');
    const pout = previewRow('Withdraw');
    preview.append(pin.root, pout.root);
    const line = status();
    const put = btn('Deposit', 'primary');
    const takeOut = btn('Withdraw');
    // nothing to move until there's an amount
    put.disabled = takeOut.disabled = true;
    const row = el('div', 'bank-actions');
    row.append(put, takeOut);
    const earned = el('p', 'quiet bank-terms');
    root.append(
      head.root,
      earning,
      field.root,
      fills,
      preview,
      row,
      line.root,
      el('div', 'bank-sub', 'Rates'),
      tiers,
      el('p', 'quiet bank-terms', 'Simple interest by the millisecond on what the account holds, paid in at midnight UTC each day. Paid interest earns from then on. Moving money in and out earns only for the time it stays.'),
      earned,
    );
    /** Check the amount against both accounts; say what each button would do. */
    const check = () => {
      const s = state;
      const raw = field.input.value.trim();
      const amount = field.value();
      if (!s) return;
      if (raw === '') {
        field.problem(null);
        pin.show(null);
        pout.show(null);
        put.disabled = takeOut.disabled = true;
        return;
      }
      if (!amount) {
        field.problem('Type an amount in dollars, like 2,500 or 99.50.');
        pin.show(null);
        pout.show(null);
        put.disabled = takeOut.disabled = true;
        return;
      }
      field.problem(null);
      const room = SAVINGS_MOST - s.savings.balance;
      const canIn = amount <= s.balance && amount <= room;
      const canOut = amount <= s.savings.balance;
      pin.show(canIn ? `checking ${moveChecking(s, -amount)} · savings ${move(s.savings.balance, s.savings.balance + amount)}, earning ${formatMoney(perDay(s.savings.balance + amount))} a day` : amount > room ? `savings hold up to ${formatMoney(SAVINGS_MOST)}; ${formatMoney(room)} more fits` : `more than your checking holds (${formatMoney(s.balance)})`, !canIn);
      pout.show(canOut ? `savings ${move(s.savings.balance, s.savings.balance - amount)} · checking ${moveChecking(s, amount)}` : `more than your savings hold (${formatMoney(s.savings.balance)})`, !canOut);
      put.disabled = !canIn;
      takeOut.disabled = !canOut;
    };
    field.input.addEventListener('input', check);
    const run = (dir: 'in' | 'out', b: HTMLButtonElement) => {
      const amount = field.value();
      if (!amount) return line.show({ text: 'Type an amount in dollars.', kind: 'err' });
      void act(b, line, `savings:${dir}:${amount}`, (op) => bank.savings(dir, amount, op), () => `${formatMoney(amount)} ${dir === 'in' ? 'moved to savings' : 'moved to checking'}.`).then((ok) => {
        if (ok) field.clear();
        else check();
      });
    };
    put.addEventListener('click', () => run('in', put));
    takeOut.addEventListener('click', () => run('out', takeOut));
    return {
      root,
      paint(s) {
        head.big.textContent = formatMoney(s.savings.balance);
        head.line.textContent =
          s.savings.balance > 0
            ? `Earning ${formatMoney(perDay(s.savings.balance))} a day at this balance${s.savings.balance >= SAVINGS_TIERS.at(-1)!.upTo ? ': the most it pays on' : ''}.`
            : `Nothing in savings yet. Move money in from checking to earn ${percent(SAVINGS_TIERS[0]!.bp, 10_000)} a day on the first ${formatMoney(SAVINGS_TIERS[0]!.upTo)}.`;
        head.root.classList.toggle('empty', s.savings.balance === 0);
        for (const t of tierRows) t.row.classList.toggle('here', s.savings.balance > t.from && s.savings.balance <= t.upTo);
        fromChecking.paint();
        fromSavings.paint();
        earned.textContent = `Interest paid in all: ${formatMoney(s.savings.earned)}.`;
        check();
        this.tick!(now());
      },
      tick(t) {
        if (!state) return;
        const st = state.savings;
        // nothing ticks in an empty account
        const none = st.balance === 0 && st.accrued === 0 && st.frac === 0;
        if (earning.hidden !== none) earning.hidden = none;
        if (none) return;
        const paid = ` · paid at ${timeFmt.format(nextPayday(t))}`;
        if (earningPaid.textContent !== paid) earningPaid.textContent = paid;
        const accrued = accruedText(state, t);
        if (earningNow.textContent !== accrued) earningNow.textContent = accrued;
      },
    };
  };

  // --- term deposits -------------------------------------------------------------------------
  const depositsPane = (): Pane => {
    const root = el('section', 'bank-pane');
    let term: TermId = '24h';
    const seg = segmented(
      'Term',
      TERMS.map((t) => ({ id: t.id, label: `${t.label} · ${percent(t.ppm, 1_000_000)}` })),
      term,
      (v) => {
        term = v;
        preview();
      },
      'bank-seg bank-terms-seg',
    );
    // each term as a card: how long, then its rate
    for (const b of seg.root.querySelectorAll<HTMLButtonElement>('.seg-btn')) {
      const t = TERMS.find((x) => x.id === b.dataset.id)!;
      b.replaceChildren(el('span', 'bank-term-len', t.label), el('span', 'bank-term-rate money', `${percent(t.ppm, 1_000_000)}`));
      b.setAttribute('aria-label', `${t.label} at ${percent(t.ppm, 1_000_000)} for the term`);
    }
    const field = amountField('Amount', 'bank-dep-amt');
    const fills = el('div', 'bank-fills');
    const fromChecking = fill('Checking', field, () => state?.balance ?? 0, () => wallet(state));
    fills.append(fromChecking.b);
    const pre = el('p', 'bank-preview');
    const line = status();
    const open = btn('Open deposit', 'primary');
    const row = el('div', 'bank-actions');
    row.append(open);
    const count = el('span', 'bank-count-line');
    const listHead = el('div', 'bank-sub bank-sub-row');
    listHead.append(el('span', '', 'Your deposits'), count);
    const list = el('div', 'bank-deposits');
    root.append(
      el('div', 'bank-sub', 'Open a deposit'),
      seg.root,
      field.root,
      fills,
      pre,
      row,
      line.root,
      el('p', 'quiet bank-terms', `The rate is fixed when you open it and paid with the principal when the term ends. Breaking a deposit early pays the principal less ${percent(EARLY_FEE_PPM, 1_000_000)} and no interest. Up to ${DEPOSIT_MAX_OPEN} open, ${formatMoney(DEPOSIT_CAP)} in all, ${formatMoney(DEPOSIT_MIN)} at least.`),
      listHead,
      list,
    );
    /** The amount checked against the term's rules and your checking; the preview says what it pays. */
    const preview = () => {
      const amount = field.value();
      const raw = field.input.value.trim();
      const t = TERMS.find((x) => x.id === term)!;
      const s = state;
      const openNow = s?.deposits.filter((d) => d.closedAt === undefined) ?? [];
      const locked = openNow.reduce((a, d) => a + d.principal, 0);
      let bad: string | null = null;
      if (raw !== '' && !amount) bad = 'Type an amount in dollars, like 2,500 or 99.50.';
      else if (amount && amount < DEPOSIT_MIN) bad = `Deposits start at ${formatMoney(DEPOSIT_MIN)}.`;
      else if (amount && s && amount > s.balance) bad = `More than your checking holds (${formatMoney(s.balance)}).`;
      else if (amount && openNow.length >= DEPOSIT_MAX_OPEN) bad = `You have ${DEPOSIT_MAX_OPEN} open, the most at once: collect or break one first.`;
      else if (amount && locked + amount > DEPOSIT_CAP) bad = `Deposits hold up to ${formatMoney(DEPOSIT_CAP)} in all; ${formatMoney(Math.max(0, DEPOSIT_CAP - locked))} more fits.`;
      field.problem(bad);
      open.disabled = !amount || !!bad;
      if (!amount || bad) {
        pre.textContent = `${t.label}: ${percent(t.ppm, 1_000_000)} for the term.`;
        return;
      }
      const interest = depositInterest(amount, t);
      pre.textContent = `Pays ${formatMoney(amount + interest)} (${formatMoney(interest)} interest) on ${shortFmt.format(now() + t.ms)}. Checking after: ${formatMoney(wallet(s) - BigInt(amount))}.`;
    };
    field.input.addEventListener('input', preview);
    preview();
    open.addEventListener('click', () => {
      const amount = field.value();
      if (!amount) return line.show({ text: 'Type an amount in dollars.', kind: 'err' });
      const t = term;
      void act(open, line, `deposit:${t}:${amount}`, (op) => bank.deposit(t, amount, op), () => `Deposit opened: ${formatMoney(amount)} for ${termLabel(t)}.`).then((ok) => {
        if (ok) field.clear();
        preview();
      });
    });
    const rows = new Map<string, { bar: HTMLElement; left: HTMLElement; action: HTMLButtonElement; d: DepositView; card: HTMLElement }>();
    const close = (d: DepositView, b: HTMLButtonElement) => {
      const matured = now() >= d.maturesAt;
      const go = () => void act(b, line, `close:${d.id}`, (op) => bank.closeDeposit(d.id, op), (s) => (matured ? `Repaid ${formatMoney(d.principal + d.interest)}.` : `Broken early: ${formatMoney(d.principal - earlyFee(d.principal))} back.`) + ` Checking: ${formatMoney(wallet(s))}.`);
      if (matured) return go();
      const yes = btn('Break it', 'primary');
      const no = btn('Keep it', 'ghost');
      const m = modal(
        'Break this deposit early?',
        [`You get ${formatMoney(d.principal - earlyFee(d.principal))} back now: the ${formatMoney(d.principal)} less a ${formatMoney(earlyFee(d.principal))} fee, and none of the ${formatMoney(d.interest)} interest. It matures ${until(d.maturesAt - now())}.`],
        [no, yes],
        () => m.close(),
      );
      m.root.parentElement?.classList.add('bank-over');
      no.addEventListener('click', () => m.close());
      yes.addEventListener('click', () => {
        m.close();
        go();
      });
    };
    return {
      root,
      paint(s) {
        fromChecking.paint();
        list.replaceChildren();
        rows.clear();
        const openNow = s.deposits.filter((d) => d.closedAt === undefined);
        const locked = openNow.reduce((a, d) => a + d.principal, 0);
        count.textContent = openNow.length ? `${openNow.length} of ${DEPOSIT_MAX_OPEN} open · ${formatMoney(locked)} locked` : '';
        if (s.deposits.length === 0) {
          const empty = el('div', 'bank-empty');
          empty.append(el('p', '', 'No deposits yet.'), el('p', 'quiet', 'Lock money away for an hour, a day or a week: the rate is fixed when you open it, and it comes back with the interest when the term ends.'));
          list.append(empty);
        }
        for (const d of s.deposits) {
          const card = el('div', `bank-deposit ${d.closedAt !== undefined ? 'closed' : ''}`.trim());
          const top = el('div', 'bank-deposit-head');
          top.append(el('span', 'bank-deposit-term', termLabel(d.term)), el('span', 'money', formatMoney(d.principal)), el('span', 'money win', `+${formatMoney(d.interest)}`));
          const bar = el('div', 'bank-bar');
          const fillBar = el('i');
          bar.append(fillBar);
          const left = el('span', 'quiet bank-when');
          const action = btn('', 'bank-small');
          const foot = el('div', 'bank-deposit-foot');
          foot.append(left, action);
          card.append(top, bar, foot);
          if (d.closedAt !== undefined) {
            action.hidden = true;
            bar.hidden = true;
            left.textContent = `Closed ${shortFmt.format(d.closedAt)}: ${formatMoney(d.paid ?? 0)} paid back.`;
          } else {
            action.addEventListener('click', () => close(d, action));
            rows.set(d.id, { bar: fillBar, left, action, d, card });
          }
          list.append(card);
        }
        preview();
        this.tick!(now());
      },
      tick(t) {
        for (const { bar, left, action, d, card } of rows.values()) {
          const done = `scaleX(${Math.min(1, (t - d.openedAt) / (d.maturesAt - d.openedAt)).toFixed(4)})`;
          if (bar.style.transform !== done) bar.style.transform = done;
          const matured = t >= d.maturesAt;
          const when = matured ? `Matured ${shortFmt.format(d.maturesAt)}: collect it` : `Matures ${until(d.maturesAt - t)}, ${shortFmt.format(d.maturesAt)}`;
          if (left.textContent !== when) left.textContent = when;
          const label = matured ? `Collect ${formatMoney(d.principal + d.interest)}` : 'Break early';
          if (action.textContent !== label && !action.disabled) action.textContent = label;
          action.classList.toggle('primary', matured);
          card.classList.toggle('due', matured);
        }
      },
    };
  };

  // --- the Casino Index ----------------------------------------------------------------------
  const fundPane = (): Pane => {
    const root = el('section', 'bank-pane');
    const price = el('div', 'bank-big money');
    const change = el('span', 'bank-change money');
    const head = el('div', 'bank-price');
    head.append(price, change);
    const holds = el('p', 'bank-headline bank-holds');
    let range: '1d' | '7d' | '30d' = '1d';
    const chart = new PriceChart();
    let asked = 0;
    const loadChart = () => {
      const n = ++asked;
      bank
        .market(range)
        .then((m: MarketResponse) => n === asked && chart.set(m.points, range))
        .catch(() => {});
    };
    const seg = segmented(
      'Range',
      [
        { id: '1d', label: '1 day' },
        { id: '7d', label: '7 days' },
        { id: '30d', label: '30 days' },
      ] as const,
      range,
      (v) => {
        range = v;
        loadChart();
      },
      'bank-seg bank-range',
    );
    const stats = el('div', 'stats fit bank-stats');
    const units = statTile('Units', '');
    const value = statTile('Value', '');
    const cost = statTile('Cost', '');
    const gain = statTile('Gain', '');
    const gainPct = el('div', 'bank-stat-sub money');
    gain.tile.append(gainPct);
    stats.append(units.tile, value.tile, cost.tile, gain.tile);
    const field = amountField('Amount', 'bank-fund-amt');
    const fills = el('div', 'bank-fills');
    const fromChecking = fill('Checking', field, () => state?.balance ?? 0, () => wallet(state));
    const holding = fill('Holding', field, () => state?.fund.value ?? 0);
    fills.append(fromChecking.b, holding.b);
    const preview = el('div', 'bank-preview bank-rows');
    const pbuy = previewRow('Buy');
    const psell = previewRow('Sell');
    preview.append(pbuy.root, psell.root);
    const line = status();
    const buyB = btn('Buy', 'primary');
    const sellB = btn('Sell');
    const sellAll = btn('Sell all', 'ghost');
    // nothing to buy or sell until there's an amount (or a holding, for Sell all)
    buyB.disabled = sellB.disabled = sellAll.disabled = true;
    const row = el('div', 'bank-actions');
    row.append(buyB, sellB, sellAll);
    root.append(
      head,
      holds,
      seg.root,
      chart.root,
      stats,
      field.root,
      fills,
      preview,
      row,
      line.root,
      el(
        'p',
        'quiet bank-terms',
        `One price for everyone, a new one every five minutes. Over time it drifts up about ${percent(FUND_DAY_DRIFT, 1)} a day, but it swings about ${percent(FUND_DAY_VOL, 1)} a day either way: it can lose, and nobody knows the next price before it happens. Bought and sold at the price now, no fees, rounded down to the cent.`,
      ),
    );
    /** The amount against your checking and your holding: what a buy gets, what a sale leaves. */
    const check = () => {
      const s = state;
      if (!s) return;
      const raw = field.input.value.trim();
      const amount = field.value();
      sellAll.disabled = s.fund.units === 0;
      if (raw === '' || !amount) {
        field.problem(raw === '' ? null : 'Type an amount in dollars, like 2,500 or 99.50.');
        pbuy.show(null);
        psell.show(null);
        buyB.disabled = sellB.disabled = true;
        return;
      }
      field.problem(null);
      const p = s.fund.price;
      let buyWhy: string | null = null;
      if (amount < FUND_MIN) buyWhy = `buys start at ${formatMoney(FUND_MIN)}`;
      else if (amount > s.balance) buyWhy = `more than your checking holds (${formatMoney(s.balance)})`;
      else if (s.fund.cost + amount > FUND_CAP) buyWhy = `the ${FUND_NAME} takes ${formatMoney(FUND_CAP)} per player at cost; ${formatMoney(Math.max(0, FUND_CAP - s.fund.cost))} more fits`;
      pbuy.show(buyWhy ?? `about ${formatUnits(unitsFor(amount, p))} units at ${formatPrice(p)} · checking ${moveChecking(s, -amount)}`, !!buyWhy);
      if (s.fund.units === 0) psell.show("you don't hold any to sell", true);
      else if (amount >= s.fund.value) psell.show(`all of it, ${formatMoney(valueOf(s.fund.units, p))} · checking ${moveChecking(s, valueOf(s.fund.units, p))}`);
      else psell.show(`${formatMoney(amount)} of your ${formatMoney(s.fund.value)} · checking ${moveChecking(s, amount)}`);
      buyB.disabled = !!buyWhy;
      sellB.disabled = s.fund.units === 0;
    };
    field.input.addEventListener('input', check);
    buyB.addEventListener('click', () => {
      const amount = field.value();
      if (!amount || amount < FUND_MIN) return line.show({ text: `Buys start at ${formatMoney(FUND_MIN)}.`, kind: 'err' });
      void act(buyB, line, `buy:${amount}`, (op) => bank.buy(amount, op), (s) => `Bought ${formatMoney(amount)} at ${formatPrice(s.fund.price)}.`).then((ok) => ok && field.clear());
    });
    sellB.addEventListener('click', () => {
      const amount = field.value();
      if (!amount) return line.show({ text: 'Type an amount in dollars.', kind: 'err' });
      void act(sellB, line, `sell:${amount}`, (op) => bank.sell(amount, op), (s) => `Sold at ${formatPrice(s.fund.price)}. Checking: ${formatMoney(wallet(s))}.`).then((ok) => ok && field.clear());
    });
    sellAll.addEventListener('click', () => void act(sellAll, line, 'sell:all', (op) => bank.sell('all', op), (s) => `Sold everything at ${formatPrice(s.fund.price)}. Checking: ${formatMoney(wallet(s))}.`));
    let lastStep = -1;
    return {
      root,
      paint(s) {
        price.textContent = formatPrice(s.fund.price);
        const d = s.fund.price - s.fund.dayAgo;
        change.textContent = `${d >= 0 ? '+' : '−'}${formatPrice(Math.abs(d))} (${d >= 0 ? '+' : '−'}${Math.abs((d / s.fund.dayAgo) * 100).toFixed(2)}%) today`;
        change.className = `bank-change money ${d > 0 ? 'win' : d < 0 ? 'lose' : ''}`.trim();
        units.value.textContent = formatUnits(s.fund.units);
        value.value.textContent = formatMoney(s.fund.value);
        cost.value.textContent = formatMoney(s.fund.cost);
        const g = s.fund.value - s.fund.cost;
        gain.value.textContent = formatMoney(g, { sign: true });
        gain.value.className = `stat-value money ${g > 0 ? 'win' : g < 0 ? 'lose' : ''}`.trim();
        gainPct.textContent = s.fund.cost > 0 ? `${g >= 0 ? '+' : '−'}${Math.abs((g / s.fund.cost) * 100).toFixed(2)}% on cost` : '';
        holds.textContent = s.fund.units > 0 ? `You hold ${formatUnits(s.fund.units)} units, worth ${formatMoney(s.fund.value)} at the price now.` : `You hold none yet. Buys start at ${formatMoney(FUND_MIN)}, at the price now.`;
        fromChecking.paint();
        holding.paint();
        check();
        if (s.fund.step !== lastStep) {
          lastStep = s.fund.step;
          loadChart();
        }
      },
      destroy: () => chart.destroy(),
    };
  };

  // --- send money ----------------------------------------------------------------------------
  const sendPane = (): Pane => {
    const root = el('section', 'bank-pane');
    const inbox = el('div', 'bank-inbox');
    const to = textField('To', 'bank-send-to', 16, 'Player name');
    const field = amountField('Amount', 'bank-send-amt');
    const note = textField('Note', 'bank-send-note', SEND.noteMax, 'Optional');
    const can = el('p', 'bank-preview');
    const after = el('p', 'bank-preview bank-after');
    const line = status();
    const go = btn('Send', 'primary');
    const row = el('div', 'bank-actions');
    row.append(go);
    const rules = el('ul', 'bank-rules');
    for (const r of [
      `Up to ${formatMoney(SEND.dayCap)} in any 24 hours, and ${formatMoney(SEND.pairCap)} to any one player.`,
      'Money from the house (your opening balance, top-ups, bonuses, tips and rewards) stays with you for three days; money from other players, for a day.',
      'New accounts can send after their first day. Nothing leaves from jail.',
      `Anything from ${formatMoney(SEND.confirmAt)} up asks you to confirm.`,
    ]) {
      rules.append(el('li', '', r));
    }
    root.append(inbox, el('div', 'bank-sub', 'Send money'), to.root, field.root, note.root, can, after, row, line.root, el('div', 'bank-sub', 'Limits'), rules);
    /** The form checked as it's typed: who it's to, the amount against what can go now. */
    const check = () => {
      const s = state;
      const name = to.input.value.trim();
      const me = deps.session.profile?.name ?? '';
      to.hint.textContent = name && name.toLowerCase() === me.toLowerCase() ? "That's you: send it to another player." : '';
      note.count.textContent = note.input.value ? `${[...note.input.value].length}/${SEND.noteMax}` : '';
      const raw = field.input.value.trim();
      const amount = field.value();
      let bad: string | null = null;
      if (raw !== '' && !amount) bad = 'Type an amount in dollars, like 2,500 or 99.50.';
      else if (amount && amount < SEND.min) bad = `Transfers start at ${formatMoney(SEND.min)}.`;
      else if (amount && s && amount > s.send.sendable) bad = s.send.sendable > 0 ? `You can send up to ${formatMoney(s.send.sendable)} now.` : "You can't send money now.";
      field.problem(bad);
      after.textContent = amount && !bad && s ? `After this: checking ${moveChecking(s, -amount)}${name ? `, and ${name} gets ${formatMoney(amount)}` : ''}.` : '';
      go.disabled = !s || s.send.sendable <= 0 || !!bad || !!to.hint.textContent;
    };
    for (const i of [to.input, field.input, note.input]) i.addEventListener('input', check);
    check();
    const send = (confirm: boolean) => {
      const amount = field.value();
      const name = to.input.value.trim();
      if (!name) return line.show({ text: 'Who to? Type their player name.', kind: 'err' });
      if (!amount) return line.show({ text: 'Type an amount in dollars.', kind: 'err' });
      const text = note.input.value;
      void act(go, line, `send:${name.toLowerCase()}:${amount}:${text}`, (op) => bank.send(name, amount, text, confirm, op), () => `Sent ${formatMoney(amount)} to ${name}.`).then((ok) => {
        if (ok) {
          field.clear();
          note.input.value = '';
        }
        check();
      });
    };
    go.addEventListener('click', () => {
      const amount = field.value();
      if (!amount || amount < SEND.confirmAt) return send(false);
      const yes = btn(`Send ${formatMoney(amount)}`, 'primary');
      const no = btn('Cancel', 'ghost');
      const who = to.input.value.trim();
      const bal = wallet(state);
      const m = modal(
        'Confirm the transfer',
        [`${formatMoney(amount)} to ${who}${note.input.value.trim() ? `, "${note.input.value.trim()}"` : ''}. Transfers can't be taken back.`, `Checking after: ${formatMoney(bal - BigInt(amount))}.`],
        [no, yes],
        () => m.close(),
      );
      m.root.parentElement?.classList.add('bank-over');
      no.addEventListener('click', () => m.close());
      yes.addEventListener('click', () => {
        m.close();
        send(true);
      });
    });
    return {
      root,
      paint(s) {
        paintInbox(inbox, s.inbox);
        const r = s.send;
        if (r.jailed) can.textContent = "You can't send money from jail.";
        else if (r.newUntil) can.textContent = `New accounts can send after their first day: ${until(r.newUntil - s.now)}.`;
        else {
          const parts = [`You can send up to ${formatMoney(r.sendable)} now.`];
          if (r.held > 0) parts.push(`${formatMoney(Math.min(r.held, s.balance))} of your balance came from the house or other players lately and stays with you for now.`);
          if (r.sentToday > 0) parts.push(`Sent in the last 24 hours: ${formatMoney(r.sentToday)}.`);
          can.textContent = parts.join(' ');
        }
        check();
      },
    };
  };

  // --- statement -----------------------------------------------------------------------------
  const statementPane = (): Pane => {
    const root = el('section', 'bank-pane');
    let group: LineGroup | 'all' = 'all';
    const filter = segmented<LineGroup | 'all'>(
      'Show',
      [
        { id: 'all', label: 'All' },
        { id: 'purchases', label: 'Purchases' },
        { id: 'bank', label: 'Bank' },
        { id: 'tables', label: 'Tables' },
        { id: 'transfers', label: 'Transfers' },
      ],
      group,
      (g) => {
        group = g;
        render();
      },
      'bank-filter',
    );
    const table = el('div', 'bank-statement');
    const head = el('div', 'bank-line bank-line-head');
    for (const h of ['Time', 'Description', 'Account', 'Amount', 'Balance']) head.append(el('span', '', h));
    const body = el('div', 'bank-lines');
    table.append(head, body);
    const summary = el('p', 'quiet bank-summary');
    const more = btn('Load more', 'ghost bank-more');
    more.hidden = true;
    const line = status();
    root.append(filter.root, table, summary, line.root, more);
    let next: string | null = null;
    let loaded: StatementLine[] = [];
    let fetched = false;
    const render = () => {
      body.replaceChildren();
      const shown = group === 'all' ? loaded : loaded.filter((l) => lineGroup(l) === group);
      let day = '';
      const today = new Date(now());
      for (const l of shown) {
        const h = dayHeading(l.at, today);
        if (h !== day) {
          body.append(el('div', 'bank-day', h));
          day = h;
        }
        const d = describe(l);
        const amount = lineAmount(l);
        const row = el('div', 'bank-line');
        const text = el('span', 'bank-line-text', d.text);
        if (l.note) text.append(el('span', 'bank-note', l.note));
        row.append(
          el('span', 'bank-line-date', timeFmt.format(l.at)),
          text,
          el('span', 'bank-line-acct', d.account),
          figure(`bank-line-amt ${amount > 0 ? 'win' : ''}`, amount === 0 ? null : amount, true),
          figure('bank-line-bal', l.cash === 0 && !l.cashBlocks ? null : fortune(l.balance, l.blocks)),
        );
        body.append(row);
      }
      for (const col of ['amt', 'bal']) {
        const widest = Math.max(0, ...[...body.querySelectorAll(`.bank-line-${col}`)].map((e) => e.scrollWidth));
        table.style.setProperty(`--${col}`, `${widest}px`);
      }
      if (fetched && shown.length === 0) {
        const empty = el('div', 'bank-empty');
        empty.append(el('p', '', loaded.length === 0 ? 'Nothing yet.' : 'None in what has loaded so far.'), el('p', 'quiet', next ? 'Load more to look further back.' : loaded.length === 0 ? 'Every movement of your money shows here as it happens.' : 'That is everything.'));
        body.append(empty);
      }
      // a purchases filter adds them up: the history of what you've bought
      const spent = shown.reduce((t, l) => t + (lineAmount(l) < 0 ? -Number(lineAmount(l)) : 0), 0);
      summary.textContent = group === 'purchases' && shown.length ? `${shown.length} ${shown.length === 1 ? 'purchase' : 'purchases'} loaded, ${formatMoney(spent)} in all.` : '';
    };
    const load = () => {
      more.disabled = true;
      bank
        .statement(next)
        .then((r) => {
          fetched = true;
          loaded = [...loaded, ...r.lines];
          next = r.next;
          more.hidden = !next;
          more.disabled = false;
          render();
        })
        .catch((err) => {
          more.disabled = false;
          line.show({ text: problemText(err), kind: 'err' });
        });
    };
    more.addEventListener('click', load);
    return {
      root,
      paint() {},
      shown() {
        // from the top each time it's opened, so it includes what just happened
        loaded = [];
        next = null;
        fetched = false;
        body.replaceChildren();
        load();
      },
    };
  };

  const makers: Record<BankPane, () => Pane> = {
    checking,
    savings: savingsPane,
    deposits: depositsPane,
    fund: fundPane,
    send: sendPane,
    statement: statementPane,
  };
  let current: BankPane | null = null;
  const show = (id: BankPane) => {
    current = id;
    for (const [k, { b }] of railItems) {
      b.setAttribute('aria-current', String(k === id));
      b.classList.toggle('on', k === id);
    }
    let pane = panes.get(id);
    if (!pane) {
      pane = makers[id]();
      panes.set(id, pane);
      if (state) pane.paint(state);
    }
    main.replaceChildren(pane.root);
    main.scrollTop = 0;
    if (!state) main.prepend(loading);
    pane.shown?.();
  };

  show(deps.start ?? 'checking');
  void refresh();
  // the savings interest and the deposits' clocks tick; the fund's price moves every five minutes
  let beats = 0;
  timer = window.setInterval(() => {
    if (sheet.closed) return;
    beats++;
    const pane = current ? panes.get(current) : null;
    pane?.tick?.(now());
    if (beats % 60 === 0) void refresh();
  }, 1000);

  return { root: sheet.root, close: () => sheet.close() };
}
