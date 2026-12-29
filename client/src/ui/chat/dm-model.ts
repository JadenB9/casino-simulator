// Private messages on the client, without the DOM: the conversations, what's unread in each, who
// is blocked, the drafts and the words for a time. The server owns all of it (server/src/floor/
// dm.ts) and sends the list after every hello; a conversation's lines come when it's opened.

import { DM_KEEP, type ChatLine, type DmServerMsg, type DmTalk } from '../../../../shared/src/protocol.ts';

export interface Talk {
  id: number;
  name: string;
  unread: number;
  /** The newest line either of you wrote, or null before the first one. */
  last: DmTalk['last'] | null;
  lines: ChatLine[];
  /** `lines` is the whole conversation (it was opened since the last hello). */
  loaded: boolean;
}

export class DmBook {
  private readonly talks = new Map<number, Talk>();
  readonly blocked = new Map<number, string>();
  /** The list came at least once: before that nothing is known to be missing. */
  ready = false;

  talk(id: number): Talk | null {
    return this.talks.get(id) ?? null;
  }

  /** The conversation with a player, made if there is none yet. */
  open(id: number, name: string): Talk {
    let t = this.talks.get(id);
    if (!t) this.talks.set(id, (t = { id, name, unread: 0, last: null, lines: [], loaded: false }));
    return t;
  }

  /** The conversations with something in them, newest first; not those with someone blocked. */
  list(): Talk[] {
    return [...this.talks.values()].filter((t) => t.last && !this.blocked.has(t.id)).sort((a, b) => b.last!.at - a.last!.at || b.id - a.id);
  }

  unread(): number {
    let n = 0;
    for (const t of this.talks.values()) if (!this.blocked.has(t.id)) n += t.unread;
    return n;
  }

  /** Take a message from the floor; `reading` is the player whose conversation is open in front of you. */
  take(m: DmServerMsg, me: number | null, reading: number | null): void {
    switch (m.t) {
      case 'dms': {
        this.ready = true;
        this.blocked.clear();
        for (const b of m.blocked) this.blocked.set(b.id, b.name);
        // what the server no longer has is gone; the rest keeps its lines until they come again
        const kept = new Set(m.talks.map((t) => t.id));
        for (const [id, t] of this.talks) {
          if (!kept.has(id)) this.talks.delete(id);
          t.loaded = false;
        }
        for (const t of m.talks) Object.assign(this.open(t.id, t.name), { name: t.name, unread: t.unread, last: t.last });
        return;
      }
      case 'dm': {
        const t = this.open(m.id, m.name);
        t.name = m.name;
        if (m.line.n <= (t.lines.at(-1)?.n ?? 0)) return;
        t.lines.push(m.line);
        if (t.lines.length > DM_KEEP) t.lines.splice(0, t.lines.length - DM_KEEP);
        t.last = m.line;
        if (m.line.id !== me && reading !== m.id) t.unread++;
        return;
      }
      case 'dm.thread': {
        if (m.name === null && !this.talks.has(m.id)) return;
        const t = this.open(m.id, m.name ?? '');
        if (m.name) t.name = m.name;
        t.lines = [...m.lines];
        t.last = m.lines.at(-1) ?? null;
        t.unread = 0;
        t.loaded = true;
        return;
      }
      case 'dm.block':
        if (m.on) {
          this.blocked.set(m.id, m.name);
          const t = this.talks.get(m.id);
          if (t) t.unread = 0;
        } else this.blocked.delete(m.id);
        return;
      case 'dm.gone':
        this.talks.delete(m.id);
        this.blocked.delete(m.id);
        return;
      case 'dm.no':
        return;
    }
  }
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);
/** Whole days between two times by the calendar here (a day is 23 or 25 hours twice a year). */
const daysAgo = (at: number, now: number) => Math.round((dayOf(now) - dayOf(at)) / 86_400_000);
const date = (at: number) => new Date(at).toLocaleDateString([], { month: 'short', day: 'numeric' });

/** When a conversation last moved, for the list: the time today, then the day. */
export function shortWhen(at: number, now = Date.now()): string {
  const d = daysAgo(at, now);
  return d <= 0 ? clock(at) : d === 1 ? 'Yesterday' : date(at);
}

/** The same with its time, over a stretch of lines in a conversation. */
export function longWhen(at: number, now = Date.now()): string {
  const d = daysAgo(at, now);
  return d <= 0 ? clock(at) : `${d === 1 ? 'Yesterday' : date(at)}, ${clock(at)}`;
}

/** A pause this long between lines gets the time written over the next one. */
export const PAUSE_MS = 10 * 60_000;

export function pauseBefore(prev: Pick<ChatLine, 'at'> | null, line: Pick<ChatLine, 'at'>): boolean {
  return prev === null || line.at - prev.at > PAUSE_MS || dayOf(prev.at) !== dayOf(line.at);
}
