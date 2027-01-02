// The chat panel's Messages tab: the list of conversations (the newest first, with who's online,
// the last line and what's unread) and one conversation, with a head of its own to go back from.
// panel.ts keeps the tab, the line you type in and the keyboard; this draws. Names and lines go in
// with textContent only.

import { el } from '../kit.ts';
import type { ChatLine } from '../../../../shared/src/protocol.ts';
import { continues } from './model.ts';
import { longWhen, pauseBefore, shortWhen, type DmBook, type Talk } from './dm-model.ts';
import { icon } from './icons.ts';

export interface DmViewDeps {
  book: DmBook;
  me(): number | null;
  online(id: number): boolean;
  /** A conversation picked from the list. */
  onPick(id: number, name: string): void;
  onBack(): void;
  /** The menu by the open conversation's name. */
  onMenu(anchor: HTMLElement, id: number, name: string): void;
  onUnblock(id: number): void;
}

const NOTE = 'Only the two of you see this. Kept for 30 days.';

export class DmView {
  /** Over the lines of an open conversation: back, who it is with, more. */
  readonly head = el('div', 'dm-head');
  readonly list = el('div', 'dm-list');
  readonly thread = el('div', 'chat-list dm-thread');
  /** Who the open conversation is with; null while the list is up. */
  at: { id: number; name: string } | null = null;
  readonly backBtn = el('button', 'chat-icon dm-back');
  private readonly dot = el('i', 'dm-dot');
  private readonly who = el('span', 'dm-who');
  private readonly where = el('span', 'dm-state');
  private last: ChatLine | null = null;
  private painted = '';

  constructor(private readonly deps: DmViewDeps) {
    this.backBtn.type = 'button';
    this.backBtn.title = 'Back to messages (Esc)';
    this.backBtn.setAttribute('aria-label', 'Back to messages');
    this.backBtn.append(icon('back'));
    this.backBtn.addEventListener('click', () => deps.onBack());
    const more = el('button', 'chat-icon dm-more');
    more.type = 'button';
    more.append(icon('more'));
    more.title = 'Block or report';
    more.setAttribute('aria-label', 'Block or report');
    more.addEventListener('click', () => this.at && deps.onMenu(more, this.at.id, this.at.name));
    this.head.append(this.backBtn, this.dot, this.who, this.where, more);
    this.head.hidden = true;
    this.list.setAttribute('role', 'group');
    this.list.setAttribute('aria-label', 'Conversations');
    this.list.tabIndex = -1;
    this.list.hidden = true;
    this.thread.id = 'chat-list-dm';
    this.thread.setAttribute('role', 'log');
    this.thread.setAttribute('aria-live', 'polite');
    this.thread.hidden = true;
  }

  /** What of it shows: nothing (another tab is up), the list, or the open conversation. */
  show(on: boolean): void {
    this.list.hidden = !on || this.at !== null;
    this.head.hidden = this.thread.hidden = !on || this.at === null;
    if (on) this.paint();
  }

  /** The list and the head again, if anything in them changed (who's online, a new line, a block). */
  paint(): void {
    const { book, online } = this.deps;
    if (this.at) {
      const { id, name } = this.at;
      const blocked = book.blocked.has(id);
      const on = online(id);
      this.who.textContent = name;
      this.dot.classList.toggle('on', on && !blocked);
      this.where.textContent = blocked ? 'Blocked' : on ? 'Online' : 'Not here now';
    }
    if (this.list.hidden) return;
    const talks = book.list();
    const blocked = [...book.blocked].sort((a, b) => a[1].localeCompare(b[1]));
    const key = JSON.stringify([talks.map((t) => [t.id, t.unread, t.last!.n, online(t.id), shortWhen(t.last!.at)]), blocked]);
    if (key === this.painted) return;
    this.painted = key;
    // a row redrawn under the keyboard keeps it: the list holds it meanwhile, since focus that goes
    // with a removed row reads as leaving the panel
    const at = this.list.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    if (at) this.list.focus({ preventScroll: true });
    this.list.replaceChildren(...talks.map((t) => this.row(t)));
    if (!talks.length) this.list.append(el('p', 'chat-note dm-none', "No messages yet. Pick a name in the chat, or in the list of who's online, to write to someone privately. Or type /msg, their name and your message."));
    if (blocked.length) {
      this.list.append(el('p', 'chat-note dm-blocked-title', 'Blocked'));
      for (const [id, name] of blocked) {
        const row = el('div', 'dm-blocked');
        const b = el('button', 'dm-unblock', 'Unblock');
        b.type = 'button';
        b.setAttribute('aria-label', `Unblock ${name}`);
        b.addEventListener('click', () => this.deps.onUnblock(id));
        row.append(el('span', 'dm-who', name), b);
        this.list.append(row);
      }
    }
    if (at) this.focusRow(at.dataset.id ? Number(at.dataset.id) : null);
  }

  /** The keyboard to a conversation's row, or to the list itself. */
  focusRow(id: number | null): void {
    const row = id === null ? null : this.list.querySelector<HTMLElement>(`[data-id="${id}"]`);
    (row ?? this.list.querySelector<HTMLElement>('.dm-row') ?? this.list).focus({ preventScroll: true });
  }

  private row(t: Talk): HTMLElement {
    const last = t.last!;
    const on = this.deps.online(t.id);
    const b = el('button', `dm-row${t.unread ? ' unread' : ''}`);
    b.type = 'button';
    b.dataset.id = String(t.id);
    const count = el('span', 'chat-badge', String(t.unread));
    count.hidden = t.unread === 0;
    const dot = el('i', `dm-dot${on ? ' on' : ''}`);
    b.append(dot, el('span', 'dm-who', t.name), el('span', 'dm-when', shortWhen(last.at)), el('span', 'dm-last', `${last.id === this.deps.me() ? 'You: ' : ''}${last.text}`), count);
    b.setAttribute('aria-label', `${t.name}${on ? ', online' : ''}${t.unread ? `, ${t.unread} unread` : ''}: ${last.text}`);
    b.addEventListener('click', () => this.deps.onPick(t.id, t.name));
    return b;
  }

  // --- one conversation ------------------------------------------------------------------------------

  /** Draw the open conversation from what the book has of it. */
  redraw(): void {
    if (!this.at) return;
    this.last = null;
    this.thread.setAttribute('aria-label', `Messages with ${this.at.name}`);
    this.thread.replaceChildren(el('p', 'chat-note', NOTE));
    for (const l of this.deps.book.talk(this.at.id)?.lines ?? []) this.add(l, false);
  }

  /** One more line at the end; the time over it after a pause, closer to one just before it. */
  add(line: ChatLine, live = true): void {
    const mine = line.id === this.deps.me();
    if (pauseBefore(this.last, line)) this.thread.append(el('p', 'dm-time', longWhen(line.at)));
    const p = el('p', `dm-line ${mine ? 'mine' : 'theirs'}`);
    if (live) {
      p.classList.add('new');
      p.addEventListener('animationend', () => p.classList.remove('new'), { once: true });
    }
    if (continues(this.last, line) && this.thread.lastElementChild?.classList.contains('dm-line')) p.classList.add('cont');
    // whose it is shows in its side and colour; said for a screen reader
    p.append(el('span', 'dm-from', `${mine ? 'You' : line.name}: `), el('span', 'chat-text', line.text));
    p.title = longWhen(line.at);
    this.thread.append(p);
    this.last = line;
  }

  /** A word from the game itself, in the conversation: why a line didn't go out. */
  system(text: string): void {
    const last = this.thread.lastElementChild;
    if (last?.classList.contains('chat-sys') && last.textContent === text) return;
    this.thread.append(el('p', 'chat-line chat-sys', text));
  }
}
