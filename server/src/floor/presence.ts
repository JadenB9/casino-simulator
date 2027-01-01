// Presence: who is on the floor, where they are standing, and where they are sitting.
//
// Movement arrives a few times a second per walking player (client/src/net/send-policy.ts) and is
// coalesced into snapshots as it arrives: at most one every FLUSH_MS, holding only the players who
// moved since the last one, each row with its age (how long ago that position arrived) so clients
// place it at the right moment whatever the flush added. A row that arrives too soon after a
// flush goes out when the interval is up (a stop too): one short timer, only while someone moves,
// so the object still hibernates when nobody walks.
//
// Memory is a cache. What has to survive hibernation lives elsewhere: each socket's attachment
// holds that player's identity and last resting pose (the roster is rebuilt from them on wake),
// and the station each account sits at is a row in SQLite, because tables report it by account
// whether or not that account has a floor socket open at that moment.
//
// Floor seats (chairs, stools, sofa places: shared/src/seats.ts) are arbitrated here: first come,
// one per player. A seat is held only while its sitter's socket is open, so it lives in that
// socket's attachment, and the book of who sits where is rebuilt from them on wake. Standing up,
// walking off (a position more than SEAT_KEEP_CM from the seat) and leaving the floor free it.

import type { FloorClientMsg, FloorServerMsg, Parked, PlayerInfo } from '../../../shared/src/protocol.ts';
import { PROTOCOL_VERSION } from '../../../shared/src/protocol.ts';
import { ZONES, clampTo, zoneOf, type Rect } from '../../../shared/src/zones.ts';
import type { Look } from '../../../shared/src/look.ts';
import { SEAT_KEEP_CM, SEAT_REACH_CM, SeatBook } from '../../../shared/src/seats.ts';
import { MAX_KART_BANK, MAX_KART_SPEED, kartNo } from '../../../shared/src/play/karts.ts';

/** Snapshots go out at most this often (rows carry their own age, so a coarser flush costs no smoothness). */
export const FLUSH_MS = 100;
/** Fastest anyone may move, in cm/s: well above a character's walk, so honest jitter never trips it. */
export const MAX_SPEED = 900;
/**
 * Unspent movement a player can bank, in cm. Messages bunch up after a network stall and then
 * arrive all at once; a second's worth of allowance lets that burst through unclamped.
 */
export const MAX_BANK = MAX_SPEED + 50;
/** Where a new arrival stands, facing into the room (yaw 128 = half a turn). */
export const SPAWN = { x: 0, z: 1280, r: 128 } as const;

export interface FloorAtt {
  accountId: number;
  name: string;
  look: Look;
  x: number;
  z: number;
  r: number;
  at: { station: string } | null;
  /** Game whose lobby list this socket wants pushed (directory.ts owns this field). */
  watch: string | null;
  /** Server time of the last accepted position. */
  t: number;
  /** No position has arrived on this connection yet; the first one places the player. */
  fresh?: boolean;
  /** The floor seat this player sits on, and where it is (cm). */
  seat?: { id: string; x: number; z: number } | null;
  /**
   * Server time of the last thing this player really did (connected, moved or turned, spoke,
   * waved, opened a lobby list, said `here`); the floor closes a socket IDLE_MS after it.
   */
  active?: number;
  /** v6: the emotes this account owns beyond the free ones (bought or earned); others are dropped. */
  emotes?: string[];
  /**
   * v6: kept inside this rect (the jail) whatever zone it is in; set and cleared by the law
   * (confine()). Not carried over to a new connection: the law re-applies it on connect.
   */
  confine?: Rect | null;
  /**
   * Where this account was last known to stand before this connection (the floor's `last_pos`),
   * and when: the first position a connection sends must be walkable from there or from where
   * hello put it, so reconnecting isn't a way to jump across the floor. Dropped once placed.
   */
  from?: { x: number; z: number; t: number } | null;
  /** v7: what this account owns that the floor checks (the Worker reads it from D1 at connect; `kit` adds to it). */
  cars?: string[];
  guns?: string[];
  /** v7: the apartment's step reached (0: none), for the elevator's "Your Apartment". */
  home?: number;
  /** v7: the car being driven (a faster speed limit, drawn as the car), the one left parked, the gun drawn. */
  car?: string | null;
  parked?: Parked | null;
  gun?: string | null;
  /** v7.1: the home pieces owned (the tower's), and whose apartment this player is in now. */
  homes?: string[];
  apt?: number | null;
  /** v7.4: crouched. */
  crouch?: boolean;
}

/** v7: the fastest a driven car may go, cm/s (the cars top out near 40 m/s), and its bank. */
export const MAX_DRIVE_SPEED = 4_800;
export const MAX_DRIVE_BANK = MAX_DRIVE_SPEED + 100;

type Broadcast = (msg: FloorServerMsg, except?: WebSocket) => void;

/** A connected player while the object is awake. */
interface Walker {
  att: FloorAtt;
  moving: boolean;
  /** cm this player may still move before the speed check starts clamping. */
  bank: number;
  /** 2.2: their kart was just set down here (cm): until they say so themselves, or this moment, what they send is from before. */
  held?: { x: number; z: number; until: number };
}
/** 2.2: how long that is (ms), and how near they must say they are (cm). */
const HELD_MS = 1500;
const HELD_CM = 600;

export class Presence {
  private readonly sql: SqlStorage;
  private readonly live = new Map<WebSocket, Walker>();
  private readonly dirty = new Set<WebSocket>();
  private readonly closed = new WeakSet<WebSocket>();
  /** Accounts whose socket closed during this turn; a newer tab can still claim them. */
  private readonly leaving = new Map<number, FloorAtt>();
  /** Who sits on which floor seat (the attachments hold the truth; this is their index). */
  private readonly seats = new SeatBook();
  private lastFlush = 0;
  private lastTs = 0;
  /** A flush owed to rows that arrived too soon after the last one (see onMessage). */
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly ctx: DurableObjectState,
    private readonly broadcast: Broadcast,
  ) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS seated (account_id INTEGER PRIMARY KEY, station TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS last_pos (account_id INTEGER PRIMARY KEY, x INTEGER NOT NULL, z INTEGER NOT NULL, t INTEGER NOT NULL)`);
    // After hibernation memory starts empty, but the sockets and their attachments are still there.
    for (const ws of ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as FloorAtt | null;
      if (!att || ws.readyState !== WebSocket.OPEN) continue;
      this.live.set(ws, { att, moving: false, bank: MAX_BANK });
      // (two sockets can't hold one seat; if they somehow did, the first keeps it)
      if (att.seat && !this.seats.take(att.seat.id, att.accountId).ok) att.seat = null;
    }
  }

  onConnect(ws: WebSocket, who: { accountId: number; name: string; look: Look; emotes?: string[]; cars?: string[]; guns?: string[]; home?: number; homes?: string[] }): void {
    const now = Date.now();
    // A newer tab taking over from an older one (index.ts closed the old socket a moment ago, in
    // this same turn) goes on standing where the old one stood, and nobody else hears about it.
    const prev = this.leaving.get(who.accountId) ?? this.walkerOf(who.accountId)?.att ?? null;
    this.leaving.delete(who.accountId);
    const station = this.stationOf(who.accountId);
    const last = prev ? null : this.lastPos(who.accountId);
    const att: FloorAtt = {
      ...who,
      x: prev?.x ?? SPAWN.x,
      z: prev?.z ?? SPAWN.z,
      r: prev?.r ?? SPAWN.r,
      at: station ? { station } : null,
      watch: null,
      t: now,
      fresh: true,
      active: now,
      from: last,
      // v7: a newer tab keeps the car it was driving and the one it left parked
      car: prev?.car ?? null,
      parked: prev?.parked ?? null,
      gun: null,
      apt: prev?.apt ?? null,
    };
    ws.serializeAttachment(att);
    this.live.set(ws, { att, moving: false, bank: MAX_BANK });
    const online = this.onlineCount();
    this.send(ws, { t: 'hello', v: PROTOCOL_VERSION, you: info(att), players: this.roster(who.accountId), online, now });
    if (!prev) {
      this.broadcast({ t: 'join', player: info(att) }, ws);
      this.broadcast({ t: 'online', n: online }, ws);
    } else if (JSON.stringify(prev.look) !== JSON.stringify(att.look)) {
      this.broadcast({ t: 'player', id: who.accountId, look: att.look }, ws);
    }
  }

  onMessage(ws: WebSocket, msg: Extract<FloorClientMsg, { t: 'mv' | 'st' }>): void {
    const w = this.live.get(ws);
    if (!w) return;
    const a = w.att;
    const now = Date.now();
    const placing = a.fresh === true;
    if (w.held) {
      if (now < w.held.until && Math.hypot(msg.x - w.held.x, msg.z - w.held.z) > HELD_CM) return;
      w.held = undefined;
    }
    // v6 city6: the first position on a connection may be in any zone (a dropped connection on the
    // roof comes back on the roof, not clamped to the casino's wall); the jail still holds.
    let { x, z } = clampTo(placing ? (a.confine ?? ZONES[zoneOf(msg.x, msg.z) ?? zoneOf(a.x, a.z) ?? 'casino']) : bounds(a), msg.x, msg.z);
    // Walking off a seat gets you up from it, even if the stand itself went missing.
    if (a.seat && Math.hypot(x - a.seat.x, z - a.seat.z) > SEAT_KEEP_CM) this.unseat(ws, a);
    if (placing) {
      // The first position on a connection places the player. After a dropped connection the
      // client kept walking on its own and knows where it is; a first visit echoes the spawn.
      // Once the floor has seen the account stand somewhere, it's somewhere a walk from there
      // could have reached; anything else (a reconnect used as a jump to a gift box) puts them
      // back where the floor last saw them, and tells the client.
      a.fresh = false;
      if (!a.confine && a.from && !reachable(a, a.from, x, z, now)) {
        x = a.from.x;
        z = a.from.z;
        this.send(ws, { t: 'tp', x, z, r: msg.r });
      }
      a.from = null;
    } else {
      // Presence carries no money, so the only checks are the floor bounds and a speed limit:
      // allowance accrues at MAX_SPEED up to MAX_BANK, and a move beyond it stops short on its line.
      // (v7: a driven car, on the ground floor only, goes faster)
      // (2.2: and a kart, on its own floor only)
      const zone = a.car ? zoneOf(a.x, a.z) : null;
      const kart = kartNo(a.car) > 0;
      const [speed, bank] = kart && zone === 'karts' ? [MAX_KART_SPEED, MAX_KART_BANK] : a.car && !kart && zone === 'ground' ? [MAX_DRIVE_SPEED, MAX_DRIVE_BANK] : [MAX_SPEED, MAX_BANK];
      w.bank = Math.min(bank, w.bank + (speed * Math.max(0, now - a.t)) / 1000);
      const dx = x - a.x;
      const dz = z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > w.bank) {
        x = Math.round(a.x + (dx * w.bank) / dist);
        z = Math.round(a.z + (dz * w.bank) / dist);
      }
      w.bank = Math.max(0, w.bank - Math.hypot(x - a.x, z - a.z));
    }
    // Moving or turning is activity; the same pose again is not. (Walkers keep the object awake,
    // so this is saved with the pose at the next stop.)
    if (x !== a.x || z !== a.z || msg.r !== a.r) a.active = now;
    a.x = x;
    a.z = z;
    a.r = msg.r;
    a.t = now;
    w.moving = msg.t === 'mv';
    this.dirty.add(ws);
    // Only resting poses need to outlive the object: a walking player keeps it awake anyway.
    if (!w.moving || placing) {
      this.save(ws, a);
      this.remember(a);
    }
    if (now - this.lastFlush >= FLUSH_MS) this.flush(now);
    // Too soon after the last flush (a stop included): send this row when the interval is up,
    // rather than whenever the next message happens to arrive (walkers send only a few times a
    // second, so on a quiet floor that could be a while). Only ever pending while someone moves.
    else if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flush(Date.now()), FLUSH_MS - (now - this.lastFlush));
  }

  onClose(ws: WebSocket): void {
    // index.ts reports a replaced socket itself, and the runtime reports it again when it closes.
    if (this.closed.has(ws)) return;
    this.closed.add(ws);
    const att = this.live.get(ws)?.att ?? (ws.deserializeAttachment() as FloorAtt | null);
    this.live.delete(ws);
    this.dirty.delete(ws);
    if (!att) return;
    if (!att.fresh) this.remember(att);
    // A seat is held only while its sitter is here (a newer tab starts standing, too).
    if (att.seat) {
      this.seats.free(att.accountId);
      att.seat = null;
      this.broadcast({ t: 'player', id: att.accountId, seat: null }, ws);
    }
    // The leave is settled after this turn. When a newer tab takes over, index.ts closes the old
    // socket and accepts the new one synchronously, so onConnect gets to claim the departure
    // first: a tab switch is then invisible to everyone else instead of a leave and a rejoin.
    this.leaving.set(att.accountId, att);
    queueMicrotask(() => this.settle(att.accountId));
  }

  setStation(accountId: number, station: string | null): void {
    // Tables announce the station on every reconnect; only a change is news.
    if (this.stationOf(accountId) === station) return;
    if (station) this.sql.exec(`INSERT OR REPLACE INTO seated (account_id, station) VALUES (?1, ?2)`, accountId, station);
    else this.sql.exec(`DELETE FROM seated WHERE account_id = ?1`, accountId);
    const at = station ? { station } : null;
    if (this.update(accountId, (a) => (a.at = at))) this.broadcast({ t: 'player', id: accountId, at });
  }

  setLook(accountId: number, look: Look): void {
    if (this.update(accountId, (a) => (a.look = look))) this.broadcast({ t: 'player', id: accountId, look });
  }

  /**
   * Sit down on a floor seat: `x`, `z` and `r` are where it is and the way it faces. First come:
   * while someone else sits there the answer is a friendly no, and so it is for a seat out of
   * reach of where the floor last saw you. Sitting moves you onto the seat through the same
   * checks as any stop, and everyone hears who sits where.
   */
  sit(ws: WebSocket, msg: { seat: string; x: number; z: number; r: number }): void {
    const w = this.live.get(ws);
    if (!w) return;
    const a = w.att;
    const { x, z } = clampTo(bounds(a), msg.x, msg.z);
    if (Math.hypot(x - a.x, z - a.z) > SEAT_REACH_CM) {
      this.send(ws, { t: 'seat.no', seat: msg.seat, msg: 'Walk up to it first.' });
      return;
    }
    const took = this.seats.take(msg.seat, a.accountId);
    if (!took.ok) {
      const name = this.walkerOf(took.holder)?.att.name;
      this.send(ws, { t: 'seat.no', seat: msg.seat, msg: name ? `${name} got there first.` : 'Someone got there first.' });
      return;
    }
    a.seat = { id: msg.seat, x, z };
    this.save(ws, a);
    this.broadcast({ t: 'player', id: a.accountId, seat: msg.seat });
    this.onMessage(ws, { t: 'st', x, z, r: msg.r });
  }

  /**
   * v6: move a player to (x, z) now, in whatever zone that is (the elevator, jail, release): no
   * speed check, off any floor seat, and the player hears `tp` so the client goes there at once.
   * False if the account isn't on the floor.
   */
  teleport(accountId: number, x: number, z: number, r: number): boolean {
    const now = Date.now();
    let found = false;
    for (const [ws, w] of this.live) {
      if (w.att.accountId !== accountId || ws.readyState !== WebSocket.OPEN) continue;
      found = true;
      const a = w.att;
      if (a.seat) this.unseat(ws, a);
      // v7: nobody is moved in a car: out of it, the car left where it was
      if (a.car) {
        // (v7.1: back to the garage, not left in the road)
        a.car = null;
        a.parked = null;
        this.broadcast({ t: 'player', id: a.accountId, car: null, parked: null });
      }
      const to = clampTo(a.confine ?? ZONES[zoneOf(x, z) ?? 'casino'], x, z);
      a.x = to.x;
      a.z = to.z;
      a.r = r;
      a.t = now;
      a.fresh = false;
      a.active = now;
      w.bank = MAX_BANK;
      w.moving = false;
      a.from = null;
      this.save(ws, a);
      this.remember(a);
      this.dirty.add(ws);
      this.send(ws, { t: 'tp', x: a.x, z: a.z, r });
    }
    if (found) this.flush(now);
    return found;
  }

  /** v6: keep a player inside `rect` (the jail), or let them go (null). */
  confine(accountId: number, rect: Rect | null): boolean {
    const found = this.update(accountId, (a) => {
      a.confine = rect;
    });
    // v7: everyone knows who is inside (the online list offers to bail them out)
    if (found) this.broadcast({ t: 'player', id: accountId, jailed: rect !== null });
    return found;
  }

  /** v6: where a player is now (cm), or null if they aren't on the floor. */
  positionOf(accountId: number): { x: number; z: number; r: number } | null {
    const a = this.walkerOf(accountId)?.att;
    return a ? { x: a.x, z: a.z, r: a.r } : null;
  }

  /** Get up from a floor seat (nothing happens if you aren't sitting). */
  stand(ws: WebSocket): void {
    const w = this.live.get(ws);
    if (w?.att.seat) this.unseat(ws, w.att);
  }

  private unseat(ws: WebSocket, a: FloorAtt): void {
    this.seats.free(a.accountId);
    a.seat = null;
    this.save(ws, a);
    this.broadcast({ t: 'player', id: a.accountId, seat: null });
  }

  /** v6: the account owns these emotes now too; the ones it didn't have before come back. */
  grantEmotes(accountId: number, emotes: readonly string[]): string[] {
    const fresh = new Set<string>();
    this.update(accountId, (a) => {
      const had = new Set(a.emotes ?? []);
      for (const e of emotes) if (!had.has(e)) fresh.add(e);
      a.emotes = [...new Set([...had, ...emotes])];
    });
    return [...fresh];
  }

  /** v7.1: an account's attachment, if it's on the floor. */
  attOfAccount(accountId: number): FloorAtt | null {
    return this.walkerOf(accountId)?.att ?? null;
  }

  /** v7: a live player's attachment by socket (the street's checks read and change it through `change`). */
  attOf(ws: WebSocket): FloorAtt | null {
    return this.live.get(ws)?.att ?? null;
  }

  /** v7: change an account's attachment on every live socket (kit, car, gun); false if not on the floor. */
  change(accountId: number, fn: (a: FloorAtt) => void): boolean {
    return this.update(accountId, fn);
  }

  /** v7: into a car or out of it (leaving it parked where you are), a gun drawn or put away: everyone hears it. */
  setCar(accountId: number, car: string | null, parked: Parked | null): void {
    if (this.update(accountId, (a) => ((a.car = car), (a.parked = parked)))) this.broadcast({ t: 'player', id: accountId, car, parked });
  }

  /** 2.2: into a kart (the gun put away, off a seat), or out of it; a street car is none of its business. */
  setKart(accountId: number, car: string | null): void {
    const a = this.walkerOf(accountId)?.att;
    if (!a || (car === null && !kartNo(a.car)) || a.car === car) return;
    if (car && a.gun) this.setGun(accountId, null);
    this.setCar(accountId, car, a.parked ?? null);
  }

  /** 2.2: a player's kart set down somewhere (the grid): they're told by the track, not with a `tp`, and keep the kart. */
  put(accountId: number, x: number, z: number, r: number): void {
    const now = Date.now();
    for (const [ws, w] of this.live) {
      const a = w.att;
      if (a.accountId !== accountId || ws.readyState !== WebSocket.OPEN) continue;
      if (a.seat) this.unseat(ws, a);
      Object.assign(a, { x, z, r, t: now });
      w.bank = MAX_KART_BANK;
      w.held = { x, z, until: now + HELD_MS };
      w.moving = false;
      this.save(ws, a);
      this.remember(a);
      this.dirty.add(ws);
    }
    this.flush(now);
  }

  /** v7.1: into someone's apartment (their account id), or out of the apartments (null). */
  setApt(accountId: number, apt: number | null): void {
    if (this.update(accountId, (a) => (a.apt = apt))) this.broadcast({ t: 'player', id: accountId, apt });
  }

  /** v7.4: crouched or stood up again: everyone hears it. */
  setCrouch(accountId: number, on: boolean): void {
    let changed = false;
    if (this.update(accountId, (a) => ((changed = !!a.crouch !== on), (a.crouch = on))) && changed) this.broadcast({ t: 'player', id: accountId, crouch: on });
  }

  setGun(accountId: number, gun: string | null): void {
    if (this.update(accountId, (a) => (a.gun = gun))) this.broadcast({ t: 'player', id: accountId, gun });
  }

  /** v6: where a player on the floor stands now (cm), and their name; null if they aren't here. */
  /** 2.2: whose apartment they're in (its owner's id), or null. */
  aptOf(accountId: number): number | null {
    return this.walkerOf(accountId)?.att.apt ?? null;
  }

  whereIs(accountId: number): { x: number; z: number; name: string } | null {
    const w = this.walkerOf(accountId);
    return w ? { x: w.att.x, z: w.att.z, name: w.att.name } : null;
  }

  /** v6 law6: whose socket this is (null for one that isn't a player's). */
  accountOf(ws: WebSocket): number | null {
    return this.live.get(ws)?.att.accountId ?? null;
  }

  /** v6 law6: everyone on the floor, once each: where they are (cm) and whether they sit (at a table, or on a seat). */
  standing(): Standing[] {
    const seen = new Set<number>();
    const out: Standing[] = [];
    for (const [ws, w] of this.live) {
      const a = w.att;
      if (seen.has(a.accountId) || ws.readyState !== WebSocket.OPEN) continue;
      seen.add(a.accountId);
      out.push(standingRow(a));
    }
    return out;
  }

  /** 2.2: every open socket and where its player is (the things to play tell the ones nearby). */
  sockets(): { ws: WebSocket; att: FloorAtt }[] {
    const out: { ws: WebSocket; att: FloorAtt }[] = [];
    for (const [ws, w] of this.live) if (ws.readyState === WebSocket.OPEN) out.push({ ws, att: w.att });
    return out;
  }

  /**
   * One player's row of standing(), or null if they aren't on the floor. The law asks after every
   * move whether the mover is in the jail, and building everyone's rows to find one was most of
   * the floor's work per move on a busy night.
   */
  standingOf(accountId: number): Standing | null {
    const w = this.walkerOf(accountId);
    return w ? standingRow(w.att) : null;
  }

  /** Something this player did besides moving (see FloorAtt.active); kept through hibernation. */
  touch(ws: WebSocket, now: number): void {
    const w = this.live.get(ws);
    if (!w) return;
    w.att.active = now;
    this.save(ws, w.att);
  }

  /** When this socket's player last did something, or null for a socket that isn't a player's. */
  activeAt(ws: WebSocket): number | null {
    const w = this.live.get(ws);
    return w ? (w.att.active ?? w.att.t) : null;
  }

  /** Accounts with an open floor connection. */
  onlineCount(): number {
    const ids = new Set<number>();
    for (const [ws, w] of this.live) if (ws.readyState === WebSocket.OPEN) ids.add(w.att.accountId);
    return ids.size;
  }

  private settle(accountId: number): void {
    if (!this.leaving.delete(accountId)) return; // a newer connection claimed it
    if (this.walkerOf(accountId)) return;
    this.broadcast({ t: 'leave', id: accountId });
    this.broadcast({ t: 'online', n: this.onlineCount() });
  }

  private flush(now: number): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty.size === 0) return;
    // Clients drop a sample that isn't newer than the last one, so ts must strictly increase even
    // when a stop is flushed in the same millisecond as the snapshot before it.
    this.lastTs = Math.max(now, this.lastTs + 1);
    const p: [number, number, number, number, 0 | 1, number][] = [];
    for (const ws of this.dirty) {
      const w = this.live.get(ws);
      if (w) p.push([w.att.accountId, w.att.x, w.att.z, w.att.r, w.moving ? 1 : 0, Math.max(0, this.lastTs - w.att.t)]);
    }
    this.dirty.clear();
    this.lastFlush = now;
    if (p.length) this.broadcast({ t: 's', ts: this.lastTs, p });
  }

  /** Everyone else on the floor, once per account. */
  private roster(except: number): PlayerInfo[] {
    const seen = new Set<number>([except]);
    const players: PlayerInfo[] = [];
    for (const [ws, w] of this.live) {
      if (seen.has(w.att.accountId) || ws.readyState !== WebSocket.OPEN) continue;
      seen.add(w.att.accountId);
      players.push(info(w.att));
    }
    return players;
  }

  private walkerOf(accountId: number): Walker | undefined {
    for (const [ws, w] of this.live) if (w.att.accountId === accountId && ws.readyState === WebSocket.OPEN) return w;
    return undefined;
  }

  /** Apply a change to every live socket of an account; false if the account isn't on the floor. */
  private update(accountId: number, change: (a: FloorAtt) => void): boolean {
    let found = false;
    for (const [ws, w] of this.live) {
      if (w.att.accountId !== accountId || ws.readyState !== WebSocket.OPEN) continue;
      change(w.att);
      this.save(ws, w.att);
      found = true;
    }
    return found;
  }

  /** Persist a player's attachment, keeping the lobby watch that directory.ts keeps in it too. */
  private save(ws: WebSocket, att: FloorAtt): void {
    const stored = ws.deserializeAttachment() as FloorAtt | null;
    ws.serializeAttachment({ ...att, watch: stored?.watch ?? null });
  }

  /** Where an account last stood on this floor, and when (kept past its connection). */
  private lastPos(accountId: number): { x: number; z: number; t: number } | null {
    return this.sql.exec<{ x: number; z: number; t: number }>(`SELECT x, z, t FROM last_pos WHERE account_id = ?1`, accountId).toArray()[0] ?? null;
  }

  private remember(a: FloorAtt): void {
    this.sql.exec(`INSERT OR REPLACE INTO last_pos (account_id, x, z, t) VALUES (?1, ?2, ?3, ?4)`, a.accountId, a.x, a.z, a.t);
  }

  private stationOf(accountId: number): string | null {
    const row = this.sql.exec<{ station: string }>(`SELECT station FROM seated WHERE account_id = ?1`, accountId).toArray()[0];
    return row?.station ?? null;
  }

  private send(ws: WebSocket, msg: FloorServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* closing */
    }
  }
}

/** v6 law6: where a player is (cm) and whether they sit (at a table, or on a seat), for the law. */
export interface Standing {
  accountId: number;
  name: string;
  x: number;
  z: number;
  at: boolean;
  seat: boolean;
  car: boolean;
  apt: number | null;
}

function standingRow(a: FloorAtt): Standing {
  return { accountId: a.accountId, name: a.name, x: a.x, z: a.z, at: a.at !== null, seat: !!a.seat, car: !!a.car, apt: a.apt ?? null };
}

function info(a: FloorAtt): PlayerInfo {
  return { id: a.accountId, name: a.name, look: a.look, x: a.x, z: a.z, r: a.r, at: a.at, seat: a.seat?.id ?? null, car: a.car ?? null, parked: a.parked ?? null, gun: a.gun ?? null, jailed: !!a.confine, apt: a.apt ?? null, ...(a.crouch ? { crouch: true } : {}) };
}

/**
 * Whether a connection's first position (x, z) is one an honest client sends: where hello put
 * it (a new page goes there at once), or a walk at the speed limit from where the account last
 * stood (`from`) since it stood there (a reconnect, which kept walking while it was away).
 */
function reachable(a: FloorAtt, from: { x: number; z: number; t: number }, x: number, z: number, now: number): boolean {
  if (Math.hypot(x - a.x, z - a.z) <= MAX_BANK) return true;
  return Math.hypot(x - from.x, z - from.z) <= MAX_BANK + (MAX_SPEED * Math.max(0, now - from.t)) / 1000;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Where a player may walk: the jail if confined there, else the zone they're in (the casino if between). */
function bounds(a: FloorAtt): Rect {
  return a.confine ?? ZONES[zoneOf(a.x, a.z) ?? 'casino'];
}
