// The chat's state, without the DOM: each room's lines and what's unread in it, the send limit the
// client keeps so it never sends a line the server would refuse, and the lines that are commands.

import { CHAT_BURST, CHAT_PER_S, type ChatLine } from '../../../../shared/src/protocol.ts';
import { isValidName } from '../../../../shared/src/names.ts';

export type RoomId = 'floor' | 'table';

/** Lines each room keeps on the client (the server keeps CHAT_HISTORY for a dropped connection). */
export const KEEP = 150;

export class RoomLog {
  readonly lines: ChatLine[] = [];
  unread = 0;
  /** Of the unread, the lines that mention you. */
  mentions = 0;
  /** Counts clears: a log drawn at an older epoch has to be drawn again from `lines`. */
  epoch = 0;
  /** The newest line's number: a backlog after a reconnect skips everything up to it. */
  private last = 0;
  /** The room's first backlog has come, and when its newest line was said: nothing up to then is shown. */
  private joined = false;
  private from = 0;

  /**
   * Take lines from the socket and return the ones not seen before, oldest first. The chat starts
   * empty each time you log on (or sit down at a table): the backlog a room sends on joining was
   * said before you came, and is put by. A later one (after a reconnect) is what was missed
   * meanwhile: it is shown, and counts as unread. Your own lines never count, and nothing does
   * while you're `reading` this room, nor what someone you `skip` (a block) says.
   */
  take(lines: readonly ChatLine[], backlog: boolean, me: number | null, reading: boolean, forMe?: (l: ChatLine) => boolean, skip?: (l: ChatLine) => boolean): ChatLine[] {
    const newest = lines[lines.length - 1];
    if (backlog && !this.joined) {
      this.joined = true;
      this.last = Math.max(this.last, newest?.n ?? 0);
      this.from = newest?.at ?? 0;
      return [];
    }
    // A backlog that ends before our newest line is a different room (the storage was reset).
    if (backlog && newest && newest.n < this.last && newest.at > this.from) this.restart();
    const fresh = lines.filter((l) => l.n > this.last && (!backlog || l.at > this.from));
    if (!fresh.length) return fresh;
    this.last = fresh[fresh.length - 1]!.n;
    this.lines.push(...fresh);
    if (this.lines.length > KEEP) this.lines.splice(0, this.lines.length - KEEP);
    if (!reading) {
      const others = fresh.filter((l) => l.id !== me && !skip?.(l));
      this.unread += others.length;
      if (forMe) this.mentions += others.filter(forMe).length;
    }
    return fresh;
  }

  /** Everything read (the room is open in front of you). */
  read(): void {
    this.unread = 0;
    this.mentions = 0;
  }

  /** Another room from here on: what it has said so far is put by, as on joining. */
  clear(): void {
    this.joined = false;
    this.from = 0;
    this.restart();
  }

  private restart(): void {
    this.lines.length = 0;
    this.unread = 0;
    this.mentions = 0;
    this.last = 0;
    this.epoch++;
  }
}

/**
 * The server's limit, kept on this side a little slower (network jitter can bunch two lines up),
 * so a fast typist is told to wait instead of earning a strike toward a mute.
 */
export class SendGate {
  private tokens: number;
  private at: number;

  constructor(
    private readonly burst = CHAT_BURST,
    private readonly perSecond = CHAT_PER_S * 0.9,
    now = performance.now(),
  ) {
    this.tokens = burst;
    this.at = now;
  }

  take(now = performance.now()): boolean {
    this.refill(now);
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }

  /** Milliseconds until a line may go. */
  wait(now = performance.now()): number {
    this.refill(now);
    return this.tokens >= 1 ? 0 : Math.ceil(((1 - this.tokens) / this.perSecond) * 1000);
  }

  private refill(now: number): void {
    this.tokens = Math.min(this.burst, this.tokens + (Math.max(0, now - this.at) / 1000) * this.perSecond);
    this.at = now;
  }
}

/** Lines from one person this close together run on under one name. */
export const GROUP_MS = 2 * 60_000;

/** Whether `line` runs on from `prev` under its name: the same speaker, said within GROUP_MS. */
export function continues(prev: Pick<ChatLine, 'id' | 'at'> | null, line: Pick<ChatLine, 'id' | 'at'>): boolean {
  return prev !== null && prev.id === line.id && line.at - prev.at >= 0 && line.at - prev.at < GROUP_MS;
}

/**
 * Where `text` mentions `name`: the name as a word of its own (names are letters, digits and _),
 * with or without an @ before it, in any case. Start and end offsets of each, for lighting them up.
 */
export function mentions(text: string, name: string): [number, number][] {
  if (!name) return [];
  const safe = name.replace(/[^A-Za-z0-9_]/g, (c) => `\\${c}`);
  const re = new RegExp(`(^|[^A-Za-z0-9_@])(@?${safe})(?![A-Za-z0-9_])`, 'gi');
  const out: [number, number][] = [];
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const start = m.index + m[1]!.length;
    out.push([start, start + m[2]!.length]);
  }
  return out;
}

/** A name's colour, one of six, the same on every screen. */
export function nameHue(name: string): number {
  let h = 0;
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

/** How long a speech bubble stays up, in seconds: longer lines are up longer. */
export function sayFor(text: string): number {
  return Math.min(9, Math.max(4, 3 + [...text].length * 0.06));
}

/**
 * What the chat's corner shows: nothing (off the floor), the dock alone, the whole box (typing,
 * or opened for a moment and not pinned), or `idle`: pinned open while you walk, look round, sit
 * and play, the log left up where clicks and drags go through it to the game.
 */
export type ChatLook = 'hidden' | 'dock' | 'box' | 'idle';

export function chatLook(s: { visible: boolean; open: boolean; pinned: boolean; typing: boolean }): ChatLook {
  if (!s.visible) return 'hidden';
  if (!s.open) return 'dock';
  return s.pinned && !s.typing ? 'idle' : 'box';
}

/** How a player is written to by name, from any tab. */
export const MSG_HELP = 'To write to one player: /msg, their name, and your message.';

/**
 * A typed line that is a command: "/msg Ace nice hand" (or /w, /dm, /tell, /whisper) goes to Ace alone.
 * 'help' is any other slash line, which is never said out loud: it's a slip, and may be private.
 */
export function command(text: string): { name: string; text: string } | 'help' | null {
  if (!/^\/[a-z]/i.test(text)) return null;
  const m = /^\/(?:msg|message|dm|pm|w|whisper|tell)\s+@?(\w+)[,:]?\s+(.+)$/i.exec(text);
  return m && isValidName(m[1]) ? { name: m[1], text: m[2]! } : 'help';
}

/** How many of your own lines the arrows go back through. */
export const RECALL = 50;

/**
 * The lines you've sent, for the up and down arrows: up goes back from the newest, down comes forward
 * again, and past the newest is what you were typing. A line you start to change is yours from then
 * on (`typed`), so nothing typed is ever lost to an arrow.
 */
export class Recall {
  private readonly said: string[] = [];
  /** How far back the line in the box is from; 0 is your own. */
  private back = 0;
  private own = '';

  /** A line went out. The same one again is kept once. */
  sent(text: string): void {
    if (this.said.at(-1) !== text) this.said.push(text);
    if (this.said.length > RECALL) this.said.shift();
    this.typed();
  }

  /** What's in the box is your own again. */
  typed(): void {
    this.back = 0;
    this.own = '';
  }

  /** The line an arrow brings (`by` 1 is up, -1 is down) with `now` in the box; null when there's none that way. */
  step(by: 1 | -1, now: string): string | null {
    const to = this.back + by;
    if (to < 0 || to > this.said.length) return null;
    if (this.back === 0) this.own = now;
    this.back = to;
    return to === 0 ? this.own : this.said[this.said.length - to]!;
  }
}
