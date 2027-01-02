// Connects one table socket to one game view. Events are played in order: the next batch waits
// for the current animation, and if messages pile up the running animation snaps to its end so
// the table never lags behind the server.

import { Socket } from '../net/socket.ts';
import { socketUrl } from '../net/api.ts';
import { observeServerTime } from '../net/clock.ts';
import { finishAll } from '../table/tween.ts';
import { showLimits } from '../table/limit-sign.ts';
import type { SkipDone } from '../../../shared/src/games/skip.ts';
import type { GameClientModule, SeatMsg, TableLink, TableView, TableSnapshot } from '../games/contract.ts';
import type { TableStage } from '../table/stage.ts';
import { UiKit, toast } from '../ui/kit.ts';
import type { Sfx } from '../audio/sfx.ts';
import { session } from './session.ts';
import { tips } from './tips.ts';
import type { GameEvent } from '../../../shared/src/engine.ts';
import type { ChatServerMsg, Member, TableServerMsg } from '../../../shared/src/protocol.ts';
import { CHECK_MSG } from '../../../shared/src/protocol.ts'; // v6 bot6
import { limitsLabel, limitsOf, limitsParam, sameLimits, type TableLimits } from '../../../shared/src/limits.ts';
import { wallet } from './fortune.ts';
import { canTip, tipAmounts } from '../../../shared/src/tip.ts'; // v6.1 casino61
import { TipControl, thanks } from '../table/tip.ts'; // v6.1 casino61

export interface TableTarget {
  kind: 'solo' | 'lobby';
  game: GameClientModule['game'];
  variant: string;
  tableId?: string;
  /** A private lobby's PIN; the table asks for it from anyone who isn't a member yet. */
  pin?: string;
  station?: string;
  /** A solo table's limits for this sitting (a lobby's were set when it was made). */
  limits?: TableLimits;
  /** 2.0: a solo table with bots at it (server/src/table/bots.ts). */
  bots?: boolean;
}

/** What the app around the table wants to hear besides the view (the HUD, the camera). */
export interface TableHooks {
  onTable?(snap: TableSnapshot): void;
  onSeat?(msg: SeatMsg): void;
  /** 2.0: who is at the table, whenever that changes. */
  onMembers?(members: readonly Member[]): void;
  /** A view asked to stand up; the app leaves the table the way Esc does. */
  onLeave?(): void;
  /** The lobby's chat room: new lines, the backlog after each snapshot, refusals (ui/chat). */
  onChat?(msg: ChatServerMsg): void;
  /** v6 feats6: you earned an achievement or finished a challenge here (ui/feats). */
  onFeat?(msg: Extract<TableServerMsg, { t: 'feat' }>): void;
}

export class TableSession {
  readonly socket: Socket;
  view: TableView | null = null;
  snapshot: TableSnapshot | null = null;
  private aid = 0;
  private queue: Promise<void> = Promise.resolve();
  private pending = 0;
  private readonly kit: UiKit;
  private offFrame: () => void;
  /** v6.1 casino61: tipping the dealer, at a table with one. */
  private tipCtl: TipControl | null = null;

  constructor(
    readonly target: TableTarget,
    readonly module: GameClientModule,
    readonly stage: TableStage,
    readonly ui: HTMLElement,
    readonly sfx: Sfx,
    onFrame: (fn: (dt: number) => void) => () => void,
    readonly onClosed: (code?: number) => void,
    private readonly hooks: TableHooks = {},
  ) {
    this.kit = new UiKit(ui);
    const path = target.kind === 'solo' ? `solo/${target.game}` : `table/${target.tableId}`;
    const params: Record<string, string> = {};
    if (target.kind === 'solo' && target.variant) params.variant = target.variant;
    if (target.kind === 'solo' && target.limits) params.limits = limitsParam(target.limits);
    if (target.kind === 'solo' && target.bots) params.bots = '1';
    if (target.station) params.station = target.station;
    this.pin = target.pin ?? null;
    this.socket = new Socket({
      // Rebuilt for every connection: a reconnect brings the lobby's current PIN (a watcher who
      // drops is let back in like a newcomer, and the PIN may have changed since joining).
      url: () => socketUrl(path, this.pin ? { ...params, pin: this.pin } : params),
      onMessage: (m) => this.onMessage(m),
      onState: (s, code) => {
        // the view hears the link go and come back (an online game's auto-bet stops at once)
        this.view?.onConnection?.(s === 'open');
        if (s !== 'open') for (const aid of [...this.skips.keys()]) this.skipped(aid, null);
        if (s === 'reconnecting') {
          this.kit.say('Reconnecting…', 4000);
          this.lost = true;
        }
        // back: say so, rather than leave "Reconnecting…" up over a table that is live again
        if (s === 'open' && this.lost) {
          this.lost = false;
          this.kit.say('Back at the table', 1400);
        }
        if (s === 'open' && this.leavePending) this.sendLeave();
        // A close this session asked for (leaving, closing) isn't news to the app.
        if (s === 'closed' && !this.ended) this.onClosed(code);
      },
    });
    // the board is fitted after the view has moved things for the frame
    stage.fit.watch(ui);
    let tipWait = 0;
    this.offFrame = onFrame((dt) => {
      this.view?.update(dt);
      stage.fit.update(dt);
      // v6.1 casino61: the Tip panel follows the tray, a few times a second
      if ((tipWait -= dt) <= 0 && this.tipCtl) {
        tipWait = 0.2;
        this.tipCtl.place();
      }
    });
  }

  readonly link: TableLink = {
    act: (a) => this.send({ t: 'act', aid: this.nextAid(), a }),
    skip: (plan) =>
      new Promise((done) => {
        const aid = this.nextAid();
        this.skips.set(aid, done);
        // (the table answers in well under a second; one that doesn't isn't waited for forever)
        setTimeout(() => this.skipped(aid, null), 15_000);
        this.send({ t: 'skip', aid, plan });
      }),
    buyIn: (amount) => this.send({ t: 'buyin', aid: this.nextAid(), amount }),
    topUp: (amount) => this.send({ t: 'topup', aid: this.nextAid(), amount }),
    cashOut: () => this.send({ t: 'cashout', aid: this.nextAid() }),
    ready: (on) => this.send({ t: 'ready', on }),
    leave: () => (this.hooks.onLeave ? this.hooks.onLeave() : this.leave()),
  };

  /** Runs being played at once, waiting for what they came to, by their action id. */
  private readonly skips = new Map<string, (d: SkipDone | null) => void>();
  private skipped(aid: string, d: SkipDone | null): void {
    this.skips.get(aid)?.(d);
    this.skips.delete(aid);
  }

  /**
   * Run `fn` once the events received so far have been shown, the view's own animations
   * included: what the HUD says about the stack follows the table, never ahead of it.
   */
  afterShown(fn: () => void): void {
    void this.queue
      .then(() => this.view?.settled?.())
      .then(() => {
        if (!this.ended) fn();
      });
  }

  send(msg: unknown): void {
    if (!this.socket.send(msg)) toast('Not connected to the table yet.', 'err');
  }

  leave(): void {
    // Nothing more is asked of a player on the way out: the kit's prompts close with it (the last
    // seat message says "watching, $0", which would otherwise offer a buy-in at the table just left).
    this.ended = true;
    this.kit.dispose();
    this.tipCtl?.dispose();
    // A socket the table closed for good (away too long, say) is never coming back: the table
    // has already stood the seat up, so there's nothing to say.
    if (this.socket.state === 'closed') {
      this.close();
      return;
    }
    // A leave pressed while reconnecting goes out as soon as the socket is back (or the seat is
    // held for the grace period and its bets play on timeouts); give up after a while.
    if (!this.socket.send({ t: 'leave' })) {
      this.leavePending = true;
      setTimeout(() => this.close(), 15_000);
      return;
    }
    setTimeout(() => this.close(), 150);
  }

  private sendLeave(): void {
    this.leavePending = false;
    this.socket.send({ t: 'leave' });
    setTimeout(() => this.close(), 150);
  }

  /** Close the socket and take the table's view and stage out of the scene. */
  close(): void {
    this.ended = true;
    this.kit.dispose();
    this.tipCtl?.dispose();
    this.socket.close();
    this.offFrame();
    // what the view has on the table, before its dispose takes it off: the stage gives it all back
    this.stage.hold();
    this.view?.dispose();
    this.view = null;
    showLimits(this.stage.anchor, null);
    this.stage.dispose();
  }

  private nextAid(): string {
    return `${Date.now().toString(36)}${(this.aid++).toString(36)}`;
  }

  private mountIfNeeded(): TableView {
    if (!this.view) {
      const me = session.profile!;
      this.view = this.module.mount({
        stage: this.stage,
        ui: this.ui,
        link: this.link,
        kit: this.kit,
        sfx: this.sfx,
        me: { accountId: me.id, name: me.name },
        tips,
        // The table's own variant: a lobby joined by PIN can be a different wheel than the
        // station's.
        variant: this.snapshot?.meta.variant ?? this.target.variant,
      });
    }
    return this.view;
  }

  private onMessage(m: any): void {
    if (typeof m?.now === 'number') observeServerTime(m.now);
    switch (m.t) {
      case 'table': {
        finishAll();
        // A fresh snapshot supersedes whatever was still queued from before it (a reconnect).
        this.gen++;
        if (m.meta.pin) this.pin = m.meta.pin;
        const first = !this.snapshot;
        // a table of your own with bots at it plays as a shared one, and the view shows it as one
        this.solo = m.meta.mode === 'solo';
        m.meta.mode = m.meta.config.mode;
        if (first) this.checkLimits(m);
        this.snapshot = m;
        // the table's sign shows this table's limits while you are at it
        showLimits(this.stage.anchor, m.meta.config);
        const view = this.mountIfNeeded();
        view.onTable(m);
        this.paintTip();
        this.hooks.onTable?.(m);
        this.hooks.onMembers?.(m.members);
        // 1.3: a lobby you've just come into (an invite, a PIN, the list) asks for the buy-in at
        // once as well, before it starts: sitting down is one step, not a button to find
        if (m.you.status === 'watching' && (this.solo || m.meta.started || first)) void this.promptBuyIn();
        break;
      }
      case 'ev': {
        if (this.pending > 1) finishAll();
        this.pending++;
        const events = m.events as GameEvent[];
        const gen = this.gen;
        this.queue = this.queue
          .then(() => (gen === this.gen ? this.view?.onEvents(events, m.view) : undefined))
          .catch((err) => console.error('table animation failed', err))
          .finally(() => this.pending--);
        break;
      }
      case 'seat': {
        // Keep the snapshot's idea of you current (status and stack change after it was taken).
        if (this.snapshot) this.snapshot.you = { ...this.snapshot.you, status: m.status, stack: m.stack, seat: m.seat ?? this.snapshot.you.seat };
        this.hooks.onSeat?.(m);
        // 1.3: the stack a round leaves comes straight after the round's events, so the view hears
        // it once it has played them out (the ball in its pocket, the cards turned), never before;
        // only the latest is shown, and not after a fresh snapshot
        this.seatNext = m;
        const gen = this.gen;
        this.afterShown(() => {
          if (this.seatNext !== m || gen !== this.gen) return;
          this.seatNext = null;
          this.view?.onSeat(m);
          this.paintTip();
          if (m.status === 'watching' && this.solo && m.stack === 0) void this.promptBuyIn();
        });
        break;
      }
      case 'balance':
        session.balance(m);
        break;
      case 'skip':
        this.skipped(m.aid, m.done);
        break;
      case 'members':
        if (m.pin) this.pin = m.pin;
        this.view?.onMembers?.(m);
        this.hooks.onMembers?.(m.members);
        break;
      case 'check': // v6 bot6: the Quick check is waiting (ui/check)
        dispatchEvent(new Event('casino:check'));
        break;
      case 'err':
        if (m.msg !== CHECK_MSG) this.kit.toast(m.msg, 'err'); // v6 bot6: the check's own panel says it
        this.view?.onError?.(m.code, m.msg);
        if (m.ref) this.skipped(m.ref, null);
        break;
      case 'closed':
        if (!this.ended) this.onClosed();
        break;
      case 'chat':
      case 'chat.no':
      case 'egg':
        this.hooks.onChat?.(m);
        break;
      case 'feat':
        this.hooks.onFeat?.(m);
        break;
      case 'tipped': {
        // the dealer takes the chips in and says thanks once the table has caught up
        const mine = m.accountId === session.profile?.id;
        this.afterShown(() => {
          this.kit.say(thanks(m.name, mine));
          this.stage.gesture('sweep');
          if (mine) this.sfx.play('chip-lay', { volume: 0.8 });
        });
        break;
      }
    }
  }

  /** v6.1 casino61: the Tip panel follows your seat: shown while seated, each tip your stack covers. */
  private paintTip(): void {
    const snap = this.snapshot;
    if (!snap || this.ended || !canTip(snap.meta.game)) return;
    this.tipCtl ??= new TipControl(this.ui, (amount) => this.send({ t: 'tip', aid: this.nextAid(), amount }));
    this.tipCtl.set(tipAmounts(snap.meta.config), snap.you.status === 'seated' ? snap.you.stack : null);
  }

  private prompting = false;
  /** A table of your own (with or without bots). */
  private solo = false;
  /** The lobby's PIN as last heard (members are told it), for reconnecting. */
  private pin: string | null = null;
  private leavePending = false;
  /** The socket dropped and hasn't come back yet ("Reconnecting…" is showing). */
  private lost = false;
  /** The last seat message, until the view has been told it (see 'seat'). */
  private seatNext: SeatMsg | null = null;
  /** Bumped by each full snapshot; event batches queued before it are skipped. */
  private gen = 0;
  /** Left or closed: nothing more is reported to the app. */
  private ended = false;

  /**
   * A solo table that still had your chips on it keeps the limits they were bought in at (the
   * server won't change them under chips); say so, rather than let other limits look ignored.
   */
  private checkLimits(snap: TableSnapshot): void {
    const asked = this.target.kind === 'solo' ? this.target.limits : undefined;
    if (!asked) return;
    const got = limitsOf(snap.meta.config);
    if (sameLimits(asked, got)) return;
    const game = this.target.game;
    this.kit.toast(`Your chips are still on this table, so it keeps its ${limitsLabel(game, got)} limits until you cash out.`, 'info', 7000);
  }

  async promptBuyIn(): Promise<void> {
    const snap = this.snapshot;
    const p = session.profile;
    if (this.prompting || !snap || !p) return;
    this.prompting = true;
    const amount = await this.kit.askBuyIn({ min: snap.meta.config.buyIn.min, max: snap.meta.config.buyIn.max, balance: wallet(p) });
    this.prompting = false;
    if (amount) this.link.buyIn(amount);
  }
}
