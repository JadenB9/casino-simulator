// 2.2: everything to play on the new floors and in the apartments (shared/src/play/). One book of
// stations (a lane, a billiard table, a round of golf), each with its own small state, kept in the
// floor's SQLite so it's still there after the object has slept; memory is only a copy. A message
// is checked (you stand where the thing is, and it's a thing), handed to the station's own rules,
// and what came of it goes to everyone on that floor, or in that apartment. Nothing here is money:
// these games are for fun and for the score boards.

import { BOARDS, type PlayEvent, type PlayMsg, type ScoreRow } from '../../../../shared/src/play/protocol.ts';
import { placeOfPlay } from '../../../../shared/src/play/places.ts';
import { ZONES, inRect, zoneOf, type ZoneId } from '../../../../shared/src/zones.ts';
import { casinoDay } from '../../../../shared/src/feats.ts';
import type { FloorServerMsg } from '../../../../shared/src/protocol.ts';
import type { FloorAtt } from '../presence.ts';
import { STATIONS } from './stations.ts';

/** What a station's rules get to work with. */
export interface Act<S> {
  at: string;
  s: S;
  id: number;
  name: string;
  now: number;
  /** Whose apartment it's in, if it is in one. */
  apt: number | null;
  /** Where the player stands, metres. */
  pos: { x: number; z: number };
  rnd: () => number;
  emit: (e: PlayEvent) => void;
  score: (board: string, id: number, v: number) => void;
  /** What the player drives (a kart), and a way to change that, to set what they drive down somewhere, and to move them on foot (metres, rotation.y). */
  riding: string | null;
  car: (id: number, car: string | null) => void;
  put: (id: number, x: number, z: number, yaw: number) => void;
  stand: (id: number, x: number, z: number, yaw: number) => void;
}

/** One kind of thing to play. */
export interface Station<S = unknown> {
  fits(at: string): boolean;
  fresh(at: string): S;
  /** Do it, or say in words why not. The state is saved after. */
  act(c: Act<S>, m: PlayMsg): string | null;
  /** Someone left the floor (or the apartment): true if that changed anything. */
  left?(c: Act<S>): boolean;
  /** Someone who is at it is somewhere else now: nothing came of it, something worth keeping, or news for everyone. */
  moved?(c: Act<S>): 'same' | 'save' | 'tell';
  /** Nothing of it is worth keeping or telling (an empty lane). */
  idle(s: S): boolean;
}

interface Deps {
  sql: SqlStorage;
  rnd: () => number;
  /** Everyone connected, where they are. */
  standing: () => { ws: WebSocket; att: FloorAtt }[];
  send: (ws: WebSocket, msg: FloorServerMsg) => void;
  /** Into a kart or out of it; what they drive set down somewhere; the player moved on foot (cm, yaw byte). */
  car: (id: number, car: string | null) => void;
  put: (id: number, x: number, z: number, r: number) => void;
  stand: (id: number, x: number, z: number, r: number) => void;
}

/** Someone whose connection drops keeps their place in a game this long. */
const GRACE_MS = 45_000;
/** Scores of days gone by are kept this long. */
const KEEP_DAYS = 2;

export class Play {
  private readonly states = new Map<string, unknown>();
  /** The stations each player has done something at, to leave them when they go. */
  private readonly busy = new Map<number, Set<string>>();
  /** Looked through once after the object wakes: someone may have gone while it slept. */
  private swept = false;

  constructor(private readonly d: Deps) {
    d.sql.exec(`CREATE TABLE IF NOT EXISTS plays (at TEXT PRIMARY KEY, s TEXT NOT NULL, t INTEGER NOT NULL)`);
    d.sql.exec(`CREATE TABLE IF NOT EXISTS play_in (account_id INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (account_id, at))`);
    d.sql.exec(`CREATE TABLE IF NOT EXISTS play_scores (board TEXT NOT NULL, account_id INTEGER NOT NULL, name TEXT NOT NULL, v INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (board, account_id))`);
    for (const r of d.sql.exec<{ account_id: number; at: string }>(`SELECT account_id, at FROM play_in`).toArray()) this.at(r.account_id).add(r.at);
  }

  /** Someone plays. */
  onMessage(ws: WebSocket, att: FloorAtt, at: string, m: PlayMsg, now: number): void {
    if (!this.swept) {
      this.swept = true;
      const here = new Set(this.d.standing().map((s) => s.att.accountId));
      for (const id of [...this.busy.keys()]) if (!here.has(id)) this.left(id, '', now);
    }
    const st = STATIONS.find((s) => s.fits(at));
    const where = st ? this.where(at, att) : null;
    if (!st || !where) return;
    if (where === 'far') return this.d.send(ws, { t: 'play.no', at, msg: 'Walk up to it first.' });
    const ev: PlayEvent[] = [];
    const c = this.act(at, att.accountId, att.name, now, att, (e) => ev.push(e));
    const no = st.act(c, m);
    if (no) return this.d.send(ws, { t: 'play.no', at, msg: no });
    this.save(at, c.s, st.idle(c.s), now);
    this.join(att.accountId, at);
    this.tell(at, att.accountId, ev, c.s);
  }

  /** What's going on at everything on the floor (or in the apartment) this player is on. */
  greet(ws: WebSocket, att: FloorAtt): void {
    const zone = zoneOf(att.x, att.z);
    this.quiet(Date.now());
    const list = this.d.sql
      .exec<{ at: string; s: string }>(`SELECT at, s FROM plays`)
      .toArray()
      .filter((r) => this.zoneFor(r.at) === zone && (zone !== 'home' || r.at.startsWith(`apt:${att.apt}:`)))
      .map((r) => ({ at: r.at, s: JSON.parse(r.s) as unknown }));
    this.d.send(ws, { t: 'plays', list });
  }

  /**
   * The object slept, and the wait for someone who had dropped went with it: when nothing has come
   * of what they play for that long and they aren't here, they've left.
   */
  private quiet(now: number): void {
    if (this.swept) return;
    const here = new Set(this.d.standing().map((s) => s.att.accountId));
    const last = new Map(this.d.sql.exec<{ at: string; t: number }>(`SELECT at, t FROM plays`).toArray().map((r) => [r.at, r.t]));
    for (const [id, all] of [...this.busy]) if (!here.has(id) && [...all].every((at) => now - (last.get(at) ?? 0) > GRACE_MS)) this.left(id, '', now);
  }

  /** Off this floor (the elevator, the door, a closed tab): out of everything they were playing here. */
  left(id: number, name: string, now: number): void {
    const all = this.busy.get(id);
    if (!all) return;
    this.busy.delete(id);
    this.d.sql.exec(`DELETE FROM play_in WHERE account_id = ?1`, id);
    for (const at of all) {
      const st = STATIONS.find((s) => s.fits(at));
      if (!st?.left) continue;
      const ev: PlayEvent[] = [];
      const c = this.act(at, id, name, now, null, (e) => ev.push(e));
      if (!st.left(c)) continue;
      this.save(at, c.s, st.idle(c.s), now);
      this.tell(at, id, ev, c.s);
    }
  }

  /** A connection closed: if they aren't back in a while, they've left. */
  closing(ws: WebSocket): void {
    // (asked of the connection itself: a closed one isn't among those standing any more)
    const att = ws.deserializeAttachment() as FloorAtt | null;
    if (!att || !this.busy.get(att.accountId)?.size) return;
    const { accountId, name } = att;
    setTimeout(() => {
      if (!this.d.standing().some((s) => s.att.accountId === accountId)) this.left(accountId, name, Date.now());
    }, GRACE_MS);
  }

  /** A player's place: still where their stations are? (They walked into the elevator: they've left.) */
  moved(att: FloorAtt, now: number): void {
    const all = this.busy.get(att.accountId);
    if (!all?.size) return;
    const zone = zoneOf(att.x, att.z);
    for (const at of all) {
      const gone = this.zoneFor(at) !== zone || (zone === 'home' && !at.startsWith(`apt:${att.apt}:`));
      if (gone) return this.left(att.accountId, att.name, now);
    }
    // (on a track where you are is what you do)
    for (const at of all) {
      const st = STATIONS.find((s) => s.fits(at));
      if (!st?.moved) continue;
      const ev: PlayEvent[] = [];
      const c = this.act(at, att.accountId, att.name, now, att, (e) => ev.push(e));
      const heard = st.moved(c);
      if (heard === 'same') continue;
      this.save(at, c.s, st.idle(c.s), now);
      if (heard === 'tell') this.tell(at, att.accountId, ev, c.s);
    }
  }

  /** An apartment's things, when it goes with its owner's account. */
  forget(id: number): void {
    this.d.sql.exec(`DELETE FROM plays WHERE at LIKE ?1`, `apt:${id}:%`);
    this.d.sql.exec(`DELETE FROM play_scores WHERE account_id = ?1`, id);
    for (const k of [...this.states.keys()]) if (k.startsWith(`apt:${id}:`)) this.states.delete(k);
  }

  records(ws: WebSocket, att: FloorAtt, board: string, now: number): void {
    const b = BOARDS[board];
    if (!b) return;
    const order = b.best === 'high' ? 'DESC' : 'ASC';
    const top = (key: string): ScoreRow[] => this.d.sql.exec<{ name: string; v: number }>(`SELECT name, v FROM play_scores WHERE board = ?1 ORDER BY v ${order}, t LIMIT 8`, key).toArray();
    const you = this.d.sql.exec<{ v: number }>(`SELECT v FROM play_scores WHERE board = ?1 AND account_id = ?2`, board, att.accountId).toArray()[0]?.v ?? null;
    this.d.send(ws, { t: 'records', board, best: top(board), today: top(`${casinoDay(now)}:${board}`), you });
  }

  /** A score on a board: kept if it's the player's best, and today's best. */
  score(board: string, id: number, name: string, v: number, now: number): void {
    const b = BOARDS[board];
    if (!b || id <= 0 || !Number.isSafeInteger(v) || v < 0 || v > b.max) return;
    const day = casinoDay(now);
    for (const key of [board, `${day}:${board}`])
      this.d.sql.exec(
        `INSERT INTO play_scores (board, account_id, name, v, t) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (board, account_id) DO UPDATE SET name = ?3, v = ?4, t = ?5 WHERE excluded.v ${b.best === 'high' ? '>' : '<'} v`,
        key, id, name, v, now,
      );
    this.d.sql.exec(`DELETE FROM play_scores WHERE board LIKE '____-__-__:%' AND substr(board, 1, 10) < ?1`, casinoDay(now - KEEP_DAYS * 86_400_000));
  }

  // --- the book ------------------------------------------------------------------------------------

  private act(at: string, id: number, name: string, now: number, att: FloorAtt | null, emit: (e: PlayEvent) => void): Act<unknown> {
    const nameOf = (who: number) => (who === id ? name : (this.d.standing().find((s) => s.att.accountId === who)?.att.name ?? name));
    const cm = (f: (who: number, x: number, z: number, r: number) => void) => (who: number, x: number, z: number, yaw: number) => f(who, Math.round(x * 100), Math.round(z * 100), Math.round((yaw / (Math.PI * 2)) * 256) & 255);
    return {
      at,
      s: this.state(at),
      id,
      name,
      now,
      apt: at.startsWith('apt:') ? Number(at.split(':')[1]) : null,
      pos: { x: (att?.x ?? 0) / 100, z: (att?.z ?? 0) / 100 },
      rnd: this.d.rnd,
      emit,
      score: (board, who, v) => this.score(board, who, nameOf(who), v, now),
      riding: att?.car ?? null,
      car: this.d.car,
      put: cm(this.d.put),
      stand: cm(this.d.stand),
    };
  }

  private state(at: string): unknown {
    let s = this.states.get(at);
    if (s === undefined) {
      const row = this.d.sql.exec<{ s: string }>(`SELECT s FROM plays WHERE at = ?1`, at).toArray()[0];
      s = row ? JSON.parse(row.s) : STATIONS.find((x) => x.fits(at))!.fresh(at);
      this.states.set(at, s);
    }
    return s;
  }

  private save(at: string, s: unknown, idle: boolean, now: number): void {
    if (idle) {
      this.d.sql.exec(`DELETE FROM plays WHERE at = ?1`, at);
      this.states.delete(at);
    } else this.d.sql.exec(`INSERT OR REPLACE INTO plays (at, s, t) VALUES (?1, ?2, ?3)`, at, JSON.stringify(s), now);
  }

  private at(id: number): Set<string> {
    let s = this.busy.get(id);
    if (!s) this.busy.set(id, (s = new Set()));
    return s;
  }

  private join(id: number, at: string): void {
    const all = this.at(id);
    if (all.has(at)) return;
    all.add(at);
    this.d.sql.exec(`INSERT OR IGNORE INTO play_in (account_id, at) VALUES (?1, ?2)`, id, at);
  }

  private zoneFor(at: string): ZoneId | null {
    return at.startsWith('apt:') ? 'home' : (placeOfPlay(at)?.zone ?? null);
  }

  /** Whether a player may use a station: null for no such one, 'far' from too far off. */
  private where(at: string, a: FloorAtt): 'ok' | 'far' | null {
    if (a.confine || a.at) return null;
    const apt = /^apt:(\d+):/.exec(at);
    if (apt) return a.apt === Number(apt[1]) && inRect(ZONES.home, a.x, a.z) ? 'ok' : 'far';
    const p = placeOfPlay(at);
    if (!p) return null;
    if (zoneOf(a.x, a.z) !== p.zone) return 'far';
    return Math.hypot(a.x / 100 - p.x, a.z / 100 - p.z) <= p.reach ? 'ok' : 'far';
  }

  /** What happened, to everyone who could see it. */
  private tell(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    const zone = this.zoneFor(at);
    const apt = at.startsWith('apt:') ? Number(at.split(':')[1]) : null;
    for (const p of this.d.standing()) {
      if (zoneOf(p.att.x, p.att.z) !== zone || (apt !== null && p.att.apt !== apt)) continue;
      this.d.send(p.ws, { t: 'play', at, id, ev, s });
    }
  }
}
