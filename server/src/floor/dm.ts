// Private messages: one player to another, on the floor's socket. The floor owns them because it
// is the one object everyone is connected to: a line goes to both players' sockets and nobody
// else's, and one to someone who is out waits in SQLite with an unread count until they're back.
//
// Lines are cleaned, masked and limited exactly as the rooms' are (chat.ts), and signed with the
// name on the sender's socket. A mute earned in the floor's chat holds here, and one earned here
// holds there. On top of that a player who hasn't written back gets DM_UNANSWERED lines and no
// more, and nobody opens with more than DM_NEW_A_DAY new people in a day, so a stranger can't
// fill anyone's list.
//
// Blocking stops lines both ways. The one who is blocked is told only that it can't be delivered,
// the same words an account that doesn't exist gets.
//
// What is kept: DM_KEEP lines a pair for DM_KEEP_MS, and DM_TALKS conversations an account. Each
// player has a row of their own per conversation (dm_talks), so what one has read, or what falls
// off one's list, is nothing to the other; the lines go when neither has it any more. Deleting an
// account takes the whole of it, on both sides.

import {
  CHAT_MAX,
  CLOSE,
  DM_BLOCKS,
  DM_KEEP,
  DM_KEEP_MS,
  DM_NEW_A_DAY,
  DM_TALKS,
  DM_UNANSWERED,
  cleanChat,
  type ChatLine,
  type DmClientMsg,
  type DmRefusal,
  type DmServerMsg,
  type DmTalk,
} from '../../../shared/src/protocol.ts';
import { SayLimits, maskWords, type ChatRoom } from './chat.ts';
import type { FloorAtt } from './presence.ts';

const DAY_MS = 24 * 60 * 60_000;
/** How often old lines are looked for, at most (they are found by index, so it costs little). */
const PRUNE_MS = 10 * 60_000;
/** The last line in the list of conversations is cut to this many characters. */
const PREVIEW = 80;
const UNDELIVERED = "That message can't be delivered.";

/** One player's side of a conversation. */
interface Side {
  name: string;
  /** Read up to this line. */
  read: number;
  /** Lines they've written to the other, ever. */
  sent: number;
  /** Both have written, so neither is a stranger. */
  met: number;
}

export interface DmDeps {
  /** The floor's chat room, for its mutes. */
  room: ChatRoom;
  /** Every socket of one account. */
  sendTo(accountId: number, msg: DmServerMsg): void;
  /** The name on an account that exists, or null. */
  nameOf(accountId: number): Promise<string | null>;
  /** The account a name belongs to, or null. */
  idOf(name: string): Promise<number | null>;
}

export class FloorDms {
  private ready = false;
  private prunedAt = -Infinity;
  private readonly limits: SayLimits;

  constructor(
    private readonly sql: SqlStorage,
    private readonly deps: DmDeps,
  ) {
    this.limits = new SayLimits(deps.room);
  }

  /** A new floor socket hears its conversations and whom it has blocked, after the hello. */
  greet(ws: WebSocket, me: number, now: number): void {
    this.ensure();
    this.prune(now);
    send(ws, { t: 'dms', talks: this.talks(me), blocked: this.blockedBy(me) });
  }

  async onMessage(ws: WebSocket, msg: DmClientMsg): Promise<void> {
    const att = ws.deserializeAttachment() as FloorAtt | null;
    if (!att) return;
    this.ensure();
    const me = { id: att.accountId, name: att.name };
    if (msg.t === 'dm') return this.say(ws, me, msg.to, msg.text);
    if (msg.t === 'dm.to') return this.say(ws, me, msg.name, msg.text);
    if (msg.t === 'dm.open') return this.open(ws, me, msg.id);
    if (msg.t === 'dm.read') return this.read(me.id, msg.id, msg.n);
    return this.block(ws, me, msg.id, msg.on);
  }

  /** A deleted account: every line to or from it, its lists and its blocks, on both sides. */
  forget(accountId: number): void {
    this.ensure();
    const others = this.sql.exec<{ id: number }>(`SELECT owner AS id FROM dm_talks WHERE other = ?1 UNION SELECT owner FROM dm_blocks WHERE other = ?1`, accountId).toArray();
    this.sql.exec(`DELETE FROM dm_lines WHERE a = ?1 OR b = ?1`, accountId);
    this.sql.exec(`DELETE FROM dm_talks WHERE owner = ?1 OR other = ?1`, accountId);
    this.sql.exec(`DELETE FROM dm_blocks WHERE owner = ?1 OR other = ?1`, accountId);
    for (const { id } of others) this.deps.sendTo(id, { t: 'dm.gone', id: accountId });
  }

  // --- the four messages -------------------------------------------------------------------------

  /** A line to a player, by account id or by name. */
  private async say(ws: WebSocket, me: { id: number; name: string }, whom: number | string, raw: string): Promise<void> {
    let now = Date.now();
    let to = typeof whom === 'number' ? whom : 0;
    const no = (code: DmRefusal, msg: string) => send(ws, { t: 'dm.no', to, code, msg, now });
    const held = this.limits.check(me.id, now);
    if (held) {
      send(ws, { ...held.notice, t: 'dm.no', to });
      if (held.close) ws.close(CLOSE.RATE_LIMITED, 'slow down');
      return;
    }
    const text = cleanChat(raw);
    if (text === null) return no('BAD_REQUEST', `Messages are 1 to ${CHAT_MAX} characters.`);
    if (typeof whom === 'string') {
      to = (await this.deps.idOf(whom)) ?? 0;
      if (to === 0) return no('UNDELIVERED', `Nobody here is called ${whom}.`);
    }
    if (to === me.id) return no('BAD_REQUEST', "That's you.");
    const name = this.side(me.id, to)?.name ?? (await this.deps.nameOf(to));
    // Looking a name up can take a moment, so everything from here on is checked and written in one go.
    if (ws.readyState !== WebSocket.OPEN) return;
    now = Date.now();
    if (this.blocks(me.id, to)) return no('BLOCKED', 'You blocked this player. Unblock them to write to them.');
    if (name === null || this.blocks(to, me.id)) return no('UNDELIVERED', UNDELIVERED);
    const mine = this.side(me.id, to);
    if (!mine?.met && !this.side(to, me.id)?.sent) {
      const sent = mine?.sent ?? 0;
      if (sent >= DM_UNANSWERED) return no('WAIT', `You can write more once ${name} answers.`);
      if (sent === 0 && this.opened(me.id, now) >= DM_NEW_A_DAY) return no('WAIT', "You've written to a lot of new people today. Try again tomorrow.");
    }
    this.prune(now);

    const [a, b] = pair(me.id, to);
    const n = (this.sql.exec<{ n: number | null }>(`SELECT max(n) AS n FROM dm_lines WHERE a = ?1 AND b = ?2`, a, b).one().n ?? 0) + 1;
    const line: ChatLine = { n, id: me.id, name: me.name, text: maskWords(text), at: now };
    this.sql.exec(`INSERT INTO dm_lines (a, b, n, from_id, text, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`, a, b, n, me.id, line.text, now);
    this.sql.exec(`DELETE FROM dm_lines WHERE a = ?1 AND b = ?2 AND n <= ?3`, a, b, n - DM_KEEP);
    this.keep(me.id, to, name, n, now);
    this.keep(to, me.id, me.name, n, now);
    this.sql.exec(`UPDATE dm_talks SET sent = sent + 1, read = ?3 WHERE owner = ?1 AND other = ?2`, me.id, to, n);
    if (this.side(to, me.id)?.sent) this.sql.exec(`UPDATE dm_talks SET met = 1 WHERE (owner = ?1 AND other = ?2) OR (owner = ?2 AND other = ?1)`, me.id, to);

    this.deps.sendTo(me.id, { t: 'dm', id: to, name, line });
    this.deps.sendTo(to, { t: 'dm', id: me.id, name: me.name, line });
  }

  private open(ws: WebSocket, me: { id: number; name: string }, other: number): void {
    const side = this.side(me.id, other);
    if (!side) return send(ws, { t: 'dm.thread', id: other, name: null, lines: [] });
    const [a, b] = pair(me.id, other);
    const lines = this.sql
      .exec<{ n: number; from_id: number; text: string; at: number }>(`SELECT n, from_id, text, at FROM dm_lines WHERE a = ?1 AND b = ?2 ORDER BY n`, a, b)
      .toArray()
      .map((r) => ({ n: r.n, id: r.from_id, name: r.from_id === me.id ? me.name : side.name, text: r.text, at: r.at }));
    if (lines.length) this.read(me.id, other, lines[lines.length - 1]!.n);
    send(ws, { t: 'dm.thread', id: other, name: side.name, lines });
  }

  private read(me: number, other: number, n: number): void {
    const [a, b] = pair(me, other);
    // never past the newest line, or what comes next would count as read
    this.sql.exec(
      `UPDATE dm_talks SET read = max(read, min(?3, coalesce((SELECT max(n) FROM dm_lines WHERE a = ?4 AND b = ?5), 0))) WHERE owner = ?1 AND other = ?2`,
      me,
      other,
      n,
      a,
      b,
    );
  }

  private async block(ws: WebSocket, me: { id: number }, other: number, on: boolean): Promise<void> {
    const no = (msg: string) => send(ws, { t: 'dm.no', to: other, code: 'BAD_REQUEST', msg, now: Date.now() });
    if (other === me.id) return no("That's you.");
    if (!on) {
      const was = this.sql.exec<{ name: string }>(`SELECT name FROM dm_blocks WHERE owner = ?1 AND other = ?2`, me.id, other).toArray()[0];
      this.sql.exec(`DELETE FROM dm_blocks WHERE owner = ?1 AND other = ?2`, me.id, other);
      return this.deps.sendTo(me.id, { t: 'dm.block', id: other, name: was?.name ?? '', on: false });
    }
    const name = this.side(me.id, other)?.name ?? (await this.deps.nameOf(other));
    if (name === null) return no('That player is gone.');
    if (!this.blocks(me.id, other) && this.blockedBy(me.id).length >= DM_BLOCKS) return no('Your block list is full. Unblock someone first.');
    this.sql.exec(`INSERT OR IGNORE INTO dm_blocks (owner, other, name) VALUES (?1, ?2, ?3)`, me.id, other, name);
    // what they wrote before counts as read: a blocked player leaves no number behind
    this.read(me.id, other, Number.MAX_SAFE_INTEGER);
    this.deps.sendTo(me.id, { t: 'dm.block', id: other, name, on: true });
  }

  // --- what is kept --------------------------------------------------------------------------------

  /** An account's conversations, newest first. */
  private talks(me: number): DmTalk[] {
    const out: DmTalk[] = [];
    for (const t of this.sql.exec<{ other: number; name: string; read: number }>(`SELECT other, name, read FROM dm_talks WHERE owner = ?1 ORDER BY at DESC`, me).toArray()) {
      const [a, b] = pair(me, t.other);
      const last = this.sql.exec<{ n: number; id: number; text: string; at: number }>(`SELECT n, from_id AS id, text, at FROM dm_lines WHERE a = ?1 AND b = ?2 ORDER BY n DESC LIMIT 1`, a, b).toArray()[0];
      if (!last) continue;
      const unread = this.sql.exec<{ c: number }>(`SELECT count(*) AS c FROM dm_lines WHERE a = ?1 AND b = ?2 AND n > ?3 AND from_id = ?4`, a, b, t.read, t.other).one().c;
      const chars = [...last.text];
      out.push({ id: t.other, name: t.name, unread, last: { ...last, text: chars.length > PREVIEW ? `${chars.slice(0, PREVIEW).join('')}…` : last.text } });
    }
    return out;
  }

  private side(owner: number, other: number): Side | null {
    return (this.sql.exec<{ name: string; read: number; sent: number; met: number }>(`SELECT name, read, sent, met FROM dm_talks WHERE owner = ?1 AND other = ?2`, owner, other).toArray()[0] as Side | undefined) ?? null;
  }

  /** Line `n` puts this conversation at the top of the owner's list, making room for a new one. */
  private keep(owner: number, other: number, name: string, n: number, now: number): void {
    if (this.side(owner, other)) {
      this.sql.exec(`UPDATE dm_talks SET at = ?3 WHERE owner = ?1 AND other = ?2`, owner, other, now);
      return;
    }
    const full = this.sql.exec<{ c: number }>(`SELECT count(*) AS c FROM dm_talks WHERE owner = ?1`, owner).one().c >= DM_TALKS;
    if (full) {
      const out = this.sql.exec<{ other: number }>(`SELECT other FROM dm_talks WHERE owner = ?1 ORDER BY met, at LIMIT 1`, owner).one().other;
      this.sql.exec(`DELETE FROM dm_talks WHERE owner = ?1 AND other = ?2`, owner, out);
      if (!this.side(out, owner)) this.sql.exec(`DELETE FROM dm_lines WHERE a = ?1 AND b = ?2`, ...pair(owner, out));
    }
    this.sql.exec(`INSERT INTO dm_talks (owner, other, name, read, sent, met, at) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6)`, owner, other, name, n - 1, this.side(other, owner)?.met ?? 0, now);
  }

  /** People this account has written to within a day who haven't answered. */
  private opened(me: number, now: number): number {
    return this.sql.exec<{ c: number }>(`SELECT count(*) AS c FROM dm_talks WHERE owner = ?1 AND sent > 0 AND met = 0 AND at > ?2`, me, now - DAY_MS).one().c;
  }

  private blocks(owner: number, other: number): boolean {
    return this.sql.exec(`SELECT 1 FROM dm_blocks WHERE owner = ?1 AND other = ?2`, owner, other).toArray().length > 0;
  }

  private blockedBy(owner: number): { id: number; name: string }[] {
    return this.sql.exec<{ id: number; name: string }>(`SELECT other AS id, name FROM dm_blocks WHERE owner = ?1 ORDER BY name`, owner).toArray();
  }

  /** Lines past DM_KEEP_MS, and conversations with nothing since. */
  private prune(now: number): void {
    if (now - this.prunedAt < PRUNE_MS) return;
    this.prunedAt = now;
    this.sql.exec(`DELETE FROM dm_lines WHERE at < ?1`, now - DM_KEEP_MS);
    this.sql.exec(`DELETE FROM dm_talks WHERE at < ?1`, now - DM_KEEP_MS);
  }

  private ensure(): void {
    if (this.ready) return;
    // a pair is its two account ids, the lower one first; `n` counts up within it
    this.sql.exec(`CREATE TABLE IF NOT EXISTS dm_lines (
      a INTEGER NOT NULL, b INTEGER NOT NULL, n INTEGER NOT NULL, from_id INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (a, b, n)) WITHOUT ROWID`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS dm_lines_at ON dm_lines (at)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS dm_talks (
      owner INTEGER NOT NULL, other INTEGER NOT NULL, name TEXT NOT NULL, read INTEGER NOT NULL, sent INTEGER NOT NULL, met INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (owner, other)) WITHOUT ROWID`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS dm_talks_at ON dm_talks (at)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS dm_blocks (owner INTEGER NOT NULL, other INTEGER NOT NULL, name TEXT NOT NULL, PRIMARY KEY (owner, other)) WITHOUT ROWID`);
    this.ready = true;
  }
}

function pair(x: number, y: number): [number, number] {
  return x < y ? [x, y] : [y, x];
}

function send(ws: WebSocket, msg: DmServerMsg): void {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    /* closing */
  }
}
