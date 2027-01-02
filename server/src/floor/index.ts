// CasinoFloor: the one Durable Object everyone on the casino floor connects to. It owns the
// sockets and hands each message to one of three parts:
//   presence.ts   who is here, where they are, who is sitting where, the online count
//   directory.ts  the lobby list and private-lobby PINs
//   chat.ts       the floor's chat room
//   dm.ts         private messages between two players
//   fx.ts         effects bought in the shop, and the lobby's statues
//   invites.ts    invites to a lobby table (v6 invite6)
// Each keeps anything that must survive hibernation in this object's SQLite storage or in the
// sockets' attachments; memory is only a cache. The object's one alarm closes idle sockets.

import { DurableObject } from 'cloudflare:workers';
import { CLOSE, EMOTES, IDLE_MS, MAX_FLOOR_FRAME, PROTOCOL_VERSION, parseDm, parseFloorMsg, parseSay, type EmoteId, type FloorServerMsg, type LobbySummary } from '../../../shared/src/protocol.ts';
import { isGameId } from '../../../shared/src/games/catalog.ts';
import type { GameId } from '../../../shared/src/engine.ts';
import { lookFromJson, type Look } from '../../../shared/src/look.ts';
import { carItem, effectItem, isFreeEmote, type FxEvent, type Statue } from '../../../shared/src/items.ts';
import { Presence, type FloorAtt } from './presence.ts';
import { Directory, ipKey } from './directory.ts';
import { FloorChat } from './chat.ts';
import { hello, helloAmount } from '../egg.ts';
import { FloorDms } from './dm.ts';
import { Wins, type BigWinReport } from './wins.ts';
import { Effects, Statues, fxKey, type Reserve } from './fx.ts';
import { Valet, type CallResult } from './valet.ts'; // v6 cars6
import { Street } from './street.ts'; // v7
import { Tower } from './tower.ts'; // v7.1
import { homeItem } from '../../../shared/src/estate.ts';
import { zoneOf } from '../../../shared/src/zones.ts';
import { SPAWN } from './presence.ts';
import { MAX_RATE, gunItem } from '../../../shared/src/arms.ts'; // v7
import { ride } from './lift.ts'; // v6 city6
import { Bucket, KeyedBuckets } from '../ratelimit.ts';
import { spendTicket } from '../tickets.ts';
import { findAccount, getAccount } from '../db.ts';
import type { Cents } from '../../../shared/src/money.ts';
import { Invites } from './invites.ts'; // v6 invite6
import { FloorRegulars } from './regulars.ts'; // 2.0
import { cryptoRng } from '../../../shared/src/rng.ts';
import { Play } from './play/index.ts'; // 2.2
import { ZONES, inRect } from '../../../shared/src/zones.ts';
import type { CasinoTable } from '../table/host.ts'; // v6 invite6
import { Law, type HotReport, type StrikeResult } from '../law.ts'; // v6 law6
// v6 celebs6: celebrities and the gift box
import { Celebs } from './celebs.ts';
import { parseCelebMsg, type CelebServerMsg, type GiftBox, type Visit } from '../../../shared/src/celebs.ts';
import type { HappyHour } from '../../../shared/src/happyhour.ts';
import { FloorFair } from './fair.ts'; // v6 bot6: fair play
import { autoChecks } from '../fair.ts'; // v6 bot6

/** A hard cap on floor connections; a busy night past this gets a polite "casino is full". */
export const MAX_FLOOR = 150;
/**
 * Connections per account: a burst, then one every few seconds. Every connect sends the whole
 * roster, so a reconnect loop from one client would otherwise cost the one floor everyone shares.
 */
export const FLOOR_CONNECT_BURST = 10;
const FLOOR_CONNECT_PER_SEC = 1 / 3;
/** Per address (a /64 for IPv6): generous, since a household or a campus can share one. */
const ADDR_CONNECT_BURST = 60;
const ADDR_CONNECT_PER_SEC = 2;
/**
 * Open floor connections from one address (a /64 for IPv6) at once: a household or a campus
 * fits, while one person with a pile of accounts can't fill the casino for everyone else.
 */
export const MAX_FLOOR_PER_ADDR = 20;
/** Frames of any kind: well above ten moves a second plus the odd watch and emote. */
const FRAME_BURST = 60;
const FRAME_PER_SEC = 30;
/** Dropped frames a socket may run up (forgiven one a second) before it is closed. */
export const FLOOR_STRIKES = 200;
/** The idle sweep runs at most this often, so a socket goes up to this long after IDLE_MS, never before. */
export const IDLE_SWEEP_MS = 30_000;

interface FloorLimits {
  frames: Bucket;
  move: Bucket;
  misc: Bucket;
  emote: Bucket;
  /** v7: shots (an automatic fires up to MAX_RATE a second: arms.ts) */
  shots: Bucket;
  strikes: Bucket;
}

export class CasinoFloor extends DurableObject<Env> {
  readonly presence: Presence;
  readonly directory: Directory;
  readonly chat: FloorChat;
  readonly dms: FloorDms;
  /** features: big-win announcements (wins.ts) */
  readonly wins: Wins;
  /** v6: effects bought in the shop, and the lobby's statues (fx.ts) */
  readonly fx: Effects;
  readonly statues: Statues;
  /** v6 invite6: invites to a lobby table (invites.ts) */
  readonly invites: Invites;
  /** 2.0: the bots who ask you over to their tables (regulars.ts) */
  readonly regulars: FloorRegulars;
  /** v6 law6: punches, the staff's catches, jail (server/src/law.ts) */
  readonly law: Law;
  /** v6 cars6: the valet's curb (valet.ts) */
  readonly valet: Valet;
  readonly street: Street; // v7
  readonly tower: Tower; // v7.1
  readonly play: Play; // 2.2: bowling, billiards, golf, karts, the pool deck (play/)
  /** v6 celebs6: celebrity visits and the gift box (celebs.ts) */
  readonly celebs: Celebs;
  /** v6 bot6: where walks end and when players are active, for fair play (fair.ts) */
  readonly fair: FloorFair;
  private buckets = new Map<WebSocket, FloorLimits>();
  private connects = new KeyedBuckets(FLOOR_CONNECT_BURST, FLOOR_CONNECT_PER_SEC);
  private addrConnects = new KeyedBuckets(ADDR_CONNECT_BURST, ADDR_CONNECT_PER_SEC);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.presence = new Presence(ctx, (msg, except) => this.broadcast(msg, except));
    this.directory = new Directory(ctx, (msg, game) => this.toWatchers(msg, game));
    this.chat = new FloorChat(ctx, (msg) => this.broadcast(msg));
    this.dms = new FloorDms(ctx.storage.sql, {
      room: this.chat.room,
      sendTo: (id, msg) => this.sendTo(id, msg),
      nameOf: async (id) => this.presence.whereIs(id)?.name ?? (await getAccount(this.env.DB, id))?.name ?? null,
      idOf: async (name) => (await findAccount(this.env.DB, name))?.id ?? null,
    });
    this.wins = new Wins(ctx, (msg) => this.broadcast(msg));
    this.fx = new Effects(ctx, (msg) => this.broadcast(msg));
    this.statues = new Statues(ctx, (msg) => this.broadcast(msg));
    // v6 invite6: a table's own list row is how an invite checks the table is open and has room
    this.invites = new Invites(ctx, {
      presence: this.presence,
      directory: this.directory,
      summary: (tableId) => {
        const ns = env.TABLE as unknown as DurableObjectNamespace<CasinoTable>;
        return ns.get(ns.idFromName(tableId)).summary();
      },
      socketsOf: (accountId) => this.ctx.getWebSockets(`a:${accountId}`),
      sockets: () => this.ctx.getWebSockets(),
      openBots: async ({ tableId, game, variant, hosts }) => {
        const ns = env.TABLE as unknown as DurableObjectNamespace<CasinoTable>;
        await ns.get(ns.idFromName(tableId)).init({ name: tableId, game, variant, mode: 'multi', visibility: 'public', pin: null, hosts });
      },
    });
    this.regulars = new FloorRegulars({
      rng: cryptoRng(),
      free: (id) => {
        const at = this.presence.standing().find((s) => s.accountId === id);
        return !!at && !at.at && !at.seat && !at.car && at.apt === null && inRect(ZONES.casino, at.x, at.z) && !this.law.isConfined(id);
      },
      ask: (id, from, game, now) => this.invites.fromBot(id, from, game, now),
    });
    this.law = new Law(ctx, env, this.presence, (msg) => this.broadcast(msg), (id, msg) => this.sendTo(id, msg));
    this.valet = new Valet((msg) => this.broadcast(msg), ctx.storage.sql); // v6 cars6
    this.tower = new Tower(ctx.storage.sql); // v7.1: the apartments
    const playRng = cryptoRng();
    this.play = new Play({
      sql: ctx.storage.sql,
      rnd: () => playRng.next32() / 2 ** 32,
      standing: () => this.presence.sockets(),
      send: (ws, msg) => this.send(ws, msg),
      car: (id, car) => this.presence.setKart(id, car),
      put: (id, x, z, r) => this.presence.put(id, x, z, r),
      stand: (id, x, z, r) => void this.presence.teleport(id, x, z, r),
    });
    // v7: driving and guns
    this.street = new Street({
      presence: this.presence,
      broadcast: (msg) => this.broadcast(msg),
      send: (ws, msg) => this.send(ws, msg),
      shotFired: (id, name, now) => this.law.shot(id, name, now),
      confined: (id) => this.law.isConfined(id),
      staffPose: (id, now) => this.law.staffPose(id, now),
      takeFromCurb: (id, car) => this.valet.take(id, car, Date.now()),
    });
    this.fair = new FloorFair(() => env.DB, autoChecks(env), (p) => ctx.waitUntil(p)); // v6 bot6
    // v6 celebs6
    this.celebs = new Celebs({
      sql: ctx.storage.sql,
      db: () => env.DB,
      where: (ws) => {
        const att = ws.deserializeAttachment() as FloorAtt | null;
        const at = att ? this.presence.whereIs(att.accountId) : null;
        return att && at ? { accountId: att.accountId, ...at } : null;
      },
      broadcast: (msg: CelebServerMsg) => this.broadcast(msg as unknown as FloorServerMsg),
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const accountId = Number(request.headers.get('x-casino-account'));
    const name = request.headers.get('x-casino-name') ?? '';
    const look = lookFromJson(request.headers.get('x-casino-look'));
    const ip = request.headers.get('x-casino-ip') ?? '';
    // v6: the emotes this account owns beyond the free six, as the Worker read them from D1
    const emotes = ownedEmotes(request.headers.get('x-casino-emotes'));
    // v7: the cars and guns it owns and its apartment's step (the Worker's `x-casino-kit`)
    const kit = kitOf(request.headers.get('x-casino-kit'));
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    // A reconnect loop (or a script) gets a burst, then waits; 4008 makes the client back off.
    if (!this.connects.take(`a:${accountId}`) || (ip && !this.addrConnects.take(ipKey(ip)))) {
      server.accept();
      server.close(CLOSE.RATE_LIMITED, 'slow down');
      return new Response(null, { status: 101, webSocket: client });
    }
    // The ticket that let this socket through the Worker opens it once (tickets.ts).
    if (!spendTicket(this.ctx.storage.sql, request.headers.get('x-casino-ticket'), Number(request.headers.get('x-casino-ticket-exp')), Date.now())) {
      server.accept();
      server.close(CLOSE.TICKET, 'ticket used');
      return new Response(null, { status: 101, webSocket: client });
    }
    if (this.ctx.getWebSockets().length >= MAX_FLOOR && this.ctx.getWebSockets(`a:${accountId}`).length === 0) {
      server.accept();
      server.close(CLOSE.FORBIDDEN, 'the casino is full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const addr = ip ? `ip:${ipKey(ip)}` : null;
    if (addr && this.ctx.getWebSockets(addr).filter((ws) => !this.ctx.getTags(ws).includes(`a:${accountId}`)).length >= MAX_FLOOR_PER_ADDR) {
      server.accept();
      server.close(CLOSE.FORBIDDEN, 'too many players from here');
      return new Response(null, { status: 101, webSocket: client });
    }
    // One floor connection per account: the newest tab takes over.
    for (const old of this.ctx.getWebSockets(`a:${accountId}`)) {
      try {
        old.close(CLOSE.REPLACED, 'opened elsewhere');
      } catch {
        /* gone */
      }
      this.presence.onClose(old);
    }
    this.ctx.acceptWebSocket(server, addr ? [`a:${accountId}`, addr] : [`a:${accountId}`]);
    this.presence.onConnect(server, { accountId, name, look, emotes, ...kit });
    // v7.1: an owner's floor in the tower, up to date
    if (kit.home > 0) this.tower.upsert({ id: accountId, name, tier: kit.home, items: [...kit.homes, ...kit.guns] });
    this.chat.join(server);
    this.dms.greet(server, accountId, Date.now()); // private messages waiting, and who is blocked
    this.wins.greet(server); // features: the recent big wins, after hello
    this.fx.greet(server, Date.now()); // v6: effects playing or queued
    this.law.greet(accountId, Date.now()); // v6 law6: the detours under way; an inmate back inside
    this.valet.greet(server, Date.now()); // v6 cars6: the cars at the valet's curb
    this.celebs.greet(server, Date.now()); // v6 celebs6: the visit and the gift box, after hello
    // Everyone already here is due for the idle sweep no later than this newcomer, so a sweep
    // already set comes first; with none set (nobody here, or a floor from before idling), set one.
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + IDLE_MS);
    // v6: the lobby's statues (the floor's copy, or D1 when it has none)
    try {
      await this.statues.greet(server, this.env.DB, Date.now());
    } catch (err) {
      console.error('statues failed', err);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    // Several messages wait on D1 (invites, bail, the jail); one that fails answers its sender
    // instead of throwing out of the handler.
    try {
      await this.onFrame(ws, raw);
    } catch (err) {
      console.error('floor message failed', err);
      this.send(ws, { t: 'err', code: 'INTERNAL', msg: 'Something went wrong on the floor.' });
    }
  }

  /** 2.0: the easter egg (egg.ts), to every tab of whoever said it. */
  private async sayHello(ws: WebSocket, asked: bigint): Promise<void> {
    const att = ws.deserializeAttachment() as FloorAtt | null;
    if (!att || !this.bucketsFor(ws).misc.take()) return;
    const now = Date.now();
    const egg = await hello(this.env.DB, att.accountId, asked, now);
    if (egg) this.sendTo(att.accountId, egg);
    else this.send(ws, { t: 'dm.no', to: 0, code: 'BAD_REQUEST', msg: "Hello again! You have all the money there is.", now });
  }

  private async onFrame(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > MAX_FLOOR_FRAME) {
      ws.close(1009, 'frame too large');
      return;
    }
    const b = this.bucketsFor(ws);
    // Every frame counts, junk and chat included; junk and overflow are dropped and count as strikes.
    let data: unknown;
    if (b.frames.take()) {
      try {
        data = JSON.parse(raw);
      } catch {
        /* not JSON */
      }
    }
    // v6 celebs6: anyone doing anything moves the celebrities' clock on (celebs.ts); a word with
    // one, or a gift box opened, counts against the misc limit like a lobby list.
    this.celebs.tick(Date.now());
    const celeb = parseCelebMsg(data);
    if (celeb) {
      if (!b.misc.take()) return this.strike(ws, b);
      this.presence.touch(ws, Date.now());
      return this.celebs.message(ws, celeb, Date.now());
    }
    // Chat keeps its own limits and mutes (chat.ts) on top of the frame count.
    const say = parseSay(data);
    if (say) {
      this.presence.touch(ws, Date.now());
      this.fairSaw(ws, null); // v6 bot6
      return this.chat.say(ws, say.text);
    }
    // Private messages (dm.ts): a line keeps the chat's limits, the rest count as misc. Reading
    // one doesn't count as being here: an open conversation says so by itself.
    const dm = parseDm(data);
    if (dm) {
      const line = dm.t === 'dm' || dm.t === 'dm.to';
      if (!line && !b.misc.take()) return this.strike(ws, b);
      if (dm.t !== 'dm.read') this.presence.touch(ws, Date.now());
      if (line) this.fairSaw(ws, null); // v6 bot6
      const asked = dm.t === 'dm.to' ? helloAmount(dm.name, dm.text) : null;
      if (asked !== null) return this.sayHello(ws, asked);
      return this.dms.onMessage(ws, dm);
    }
    const msg = parseFloorMsg(data, isGameId);
    if (!msg) {
      this.strike(ws, b);
      return;
    }
    this.fairSaw(ws, msg); // v6 bot6
    // Extra emotes are dropped quietly (people mash the key); they already counted as frames.
    if (msg.t === 'emote') {
      if (b.emote.take()) {
        this.presence.touch(ws, Date.now());
        this.emote(ws, msg.e);
      }
      return;
    }
    const ok = msg.t === 'mv' || msg.t === 'st' ? b.move.take() : msg.t === 'shoot' ? b.shots.take() : b.misc.take();
    if (!ok) {
      this.strike(ws, b);
      return;
    }
    if (msg.t === 'mv' || msg.t === 'here') {
      const id = this.presence.accountOf(ws);
      if (id !== null) this.regulars.saw(id, Date.now());
    }
    if (msg.t === 'watch') {
      this.directory.watch(ws, msg.game);
      this.presence.touch(ws, Date.now());
    } else if (msg.t === 'here') {
      this.presence.touch(ws, Date.now());
      const id = this.presence.accountOf(ws);
      if (id !== null) void this.law.jailTick(id, Date.now()); // v7: the inmates don't wait for you to move
    } else if (msg.t === 'sit') {
      // sitting down or getting up is someone at the keyboard too
      this.presence.sit(ws, msg);
      this.presence.touch(ws, Date.now());
    } else if (msg.t === 'stand') {
      this.presence.stand(ws);
      this.presence.touch(ws, Date.now());
    } else if (msg.t === 'invite' || msg.t === 'invite.take' || msg.t === 'invite.dnd') {
      // v6 invite6: sending, joining with and turning off invites (invites.ts)
      if (msg.t !== 'invite.dnd') this.presence.touch(ws, Date.now());
      const id = this.presence.accountOf(ws);
      if (msg.t === 'invite.take' && id !== null) this.regulars.joined(id);
      await this.invites.onMessage(ws, msg);
    } else if (msg.t === 'lift') {
      // v6 city6: the elevator (lift.ts): from beside its doors, not at a table, not while held
      this.presence.touch(ws, Date.now());
      const att = ws.deserializeAttachment() as FloorAtt | null;
      // v7.1: the apartments: someone's floor in the tower (your own if you name none)
      const apt = msg.to === 'home' && att ? (msg.apt ?? att.accountId) : null;
      const no = att ? ride(this.presence, att, msg.to, apt !== null && this.tower.has(apt), apt) : null;
      if (no) this.send(ws, { t: 'lift.no', to: msg.to, msg: no });
      else if (att) {
        this.presence.setApt(att.accountId, apt);
        const info = apt !== null ? this.tower.info(apt) : null;
        if (info) this.send(ws, { t: 'apt', apt: info });
        const now = this.presence.attOf(ws);
        if (now) this.play.moved(now, Date.now());
      }
    } else if (msg.t === 'play') {
      // 2.2: a ball bowled, a shot at the billiard table, a putt ... (play/)
      this.presence.touch(ws, Date.now());
      const a = this.presence.attOf(ws);
      if (a) this.play.onMessage(ws, a, msg.at, msg.m, Date.now());
    } else if (msg.t === 'plays') {
      const a = this.presence.attOf(ws);
      if (a) this.play.greet(ws, a);
    } else if (msg.t === 'records') {
      const a = this.presence.attOf(ws);
      if (a) this.play.records(ws, a, msg.board, Date.now());
    } else if (msg.t === 'jump') {
      // v7.1: a hop, for everyone to see (the emote's limit keeps it from being a flood)
      const id = this.presence.accountOf(ws);
      this.presence.touch(ws, Date.now());
      if (id !== null && b.emote.take()) this.broadcast({ t: 'jump', id });
    } else if (msg.t === 'crouch') {
      // v7.4: down into a crouch or up again (the emote's limit keeps it from being a flood)
      const id = this.presence.accountOf(ws);
      this.presence.touch(ws, Date.now());
      // (standing up is never refused: it only undoes, and a dropped one would leave you crouched for everyone)
      if (id !== null && (!msg.on || b.emote.take())) this.presence.setCrouch(id, msg.on);
    } else if (msg.t === 'apts') {
      this.presence.touch(ws, Date.now());
      this.send(ws, { t: 'apts', list: this.tower.list() });
    } else if (msg.t === 'home.pick') {
      // v7.1: only the owner changes their apartment; everyone in it sees the change
      const id = this.presence.accountOf(ws);
      this.presence.touch(ws, Date.now());
      if (id !== null && this.tower.pick(id, msg.slot, msg.item)) this.broadcast({ t: 'apt', apt: this.tower.info(id)! });
    } else if (msg.t === 'home.move') {
      // v1.1: the owner moves a piece about their apartment; everyone in it sees it go there
      const id = this.presence.accountOf(ws);
      this.presence.touch(ws, Date.now());
      if (id !== null && b.emote.take() && this.tower.move(id, msg.slot, msg.at)) this.broadcast({ t: 'apt', apt: this.tower.info(id)! });
    } else if (msg.t === 'punch') {
      // v6 law6
      const id = this.presence.accountOf(ws);
      this.presence.touch(ws, Date.now());
      if (id !== null) this.law.punch(id, msg.r, Date.now());
    } else if (msg.t === 'drive') {
      // v7: into a car you own, or out of it (street.ts)
      this.presence.touch(ws, Date.now());
      this.street.drive(ws, msg.car);
    } else if (msg.t === 'draw') {
      this.presence.touch(ws, Date.now());
      this.street.draw(ws, msg.gun);
    } else if (msg.t === 'bail') {
      // v7: pay someone's bail (law.ts)
      this.presence.touch(ws, Date.now());
      const id = this.presence.accountOf(ws);
      const no = id === null ? 'Not here.' : await this.law.bailOut(id, msg.id, Date.now());
      // (paid: everyone hears the release, with who paid it)
      if (no) this.send(ws, { t: 'err', code: 'NOT_ELIGIBLE', msg: no });
    } else if (msg.t === 'shoot') {
      this.presence.touch(ws, Date.now());
      this.street.shoot(ws, msg.r, Date.now());
    } else {
      this.presence.onMessage(ws, msg);
      // v6 law6: an inmate stays inside, a free player isn't left in there
      const id = this.presence.accountOf(ws);
      // v7.1: someone standing on the apartments' floor without an apartment to be in (a
      // reconnect): their own if they have one, else back down to the casino
      const a = this.presence.attOf(ws);
      if (a && a.apt == null && zoneOf(a.x, a.z) === 'home') {
        if (this.tower.has(a.accountId)) {
          this.presence.setApt(a.accountId, a.accountId);
          this.send(ws, { t: 'apt', apt: this.tower.info(a.accountId)! });
        } else this.presence.teleport(a.accountId, SPAWN.x, SPAWN.z, SPAWN.r);
      } else if (a && a.apt != null && zoneOf(a.x, a.z) !== 'home') this.presence.setApt(a.accountId, null);
      if (a) this.play.moved(a, Date.now()); // 2.2: off the floor they were playing on
      if (id !== null) {
        this.law.afterMove(id, Date.now());
        void this.law.jailTick(id, Date.now()); // v7: the inmates
      }
    }
  }

  /**
   * The idle sweep: a socket nothing real has come from for IDLE_MS (pings never reach here, and
   * the same pose again doesn't count) is closed with CLOSE.IDLE. Then it waits for the next one
   * that could be due, and it stops when nobody is here and no chat line is left to delete.
   */
  async alarm(): Promise<void> {
    const now = Date.now();
    // v6: effects whose purchase the Worker never finished are settled against D1 (fx.ts)
    try {
      await this.fx.settle(this.env.DB, now);
    } catch (err) {
      console.error('fx settle failed', err);
    }
    // 2.2.2: chat lines past their hour go, with somebody here or not
    this.chat.room.prune(now);
    let next = Math.min(this.fx.due() ?? Infinity, this.chat.room.due() ?? Infinity);
    for (const ws of this.ctx.getWebSockets()) {
      const active = this.presence.activeAt(ws);
      if (active === null) continue;
      if (now - active >= IDLE_MS) this.idleOut(ws);
      else next = Math.min(next, active + IDLE_MS);
    }
    if (next !== Infinity) await this.ctx.storage.setAlarm(Math.max(next, now + IDLE_SWEEP_MS));
  }

  private idleOut(ws: WebSocket): void {
    this.fairGone(ws); // v6 bot6
    this.play.closing(ws); // 2.2
    try {
      ws.close(CLOSE.IDLE, 'away');
    } catch {
      /* already closing */
    }
    // Gone from the roster now, as a replaced socket is, rather than whenever its close comes back.
    this.buckets.delete(ws);
    this.directory.unwatch(ws);
    this.presence.onClose(ws);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    this.fairGone(ws); // v6 bot6
    this.play.closing(ws); // 2.2
    try {
      ws.close(code, reason);
    } catch {
      /* closed */
    }
    this.buckets.delete(ws);
    this.directory.unwatch(ws);
    this.presence.onClose(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.fairGone(ws); // v6 bot6
    this.play.closing(ws); // 2.2
    this.buckets.delete(ws);
    this.directory.unwatch(ws);
    this.presence.onClose(ws);
  }

  // --- RPC from tables and the Worker ------------------------------------------------------

  /** A player sat down at (or left) a station on the floor. */
  playerAt(accountId: number, station: string | null): void {
    this.presence.setStation(accountId, station);
  }

  /** A player changed their look in the menu. */
  playerLook(accountId: number, look: Look): void {
    this.presence.setLook(accountId, look);
    this.statues.lookChanged(accountId, look);
  }

  /** An account was deleted (the Worker, me/delete): off the floor, and out of everything it kept by name. */
  async forget(accountId: number): Promise<void> {
    for (const ws of this.ctx.getWebSockets(`a:${accountId}`)) {
      this.fairGone(ws);
      try {
        ws.close(CLOSE.UNAUTHORIZED, 'account deleted');
      } catch {
        /* already closing */
      }
      this.buckets.delete(ws);
      this.directory.unwatch(ws);
      this.presence.onClose(ws);
    }
    this.chat.room.forget(accountId);
    this.dms.forget(accountId);
    this.wins.forget(accountId);
    this.fx.forget(accountId);
    this.tower.forget(accountId);
    this.play.forget(accountId);
    await this.statues.refresh(this.env.DB, Date.now());
  }

  /** v7: an account owns more now (the shop's purchase): its sockets may drive the car, draw the gun, ride to its apartment. */
  grantKit(accountId: number, kit: { guns?: string[]; cars?: string[]; home?: number; homes?: string[] }): void {
    const { homes, ...rest } = kit;
    this.street.grant(accountId, rest);
    // v7.1: the tower hears of a new owner, a higher step, new pieces and guns
    const name = this.presence.whereIs(accountId)?.name;
    if (kit.home && name && !this.tower.has(accountId)) this.tower.upsert({ id: accountId, name, tier: kit.home, items: [...(homes ?? []), ...(kit.guns ?? [])] });
    else this.tower.add(accountId, { items: [...(homes ?? []), ...(kit.guns ?? [])], ...(kit.home ? { tier: kit.home } : {}) });
    if (this.tower.has(accountId) && (homes?.length || kit.guns?.length || kit.home)) this.broadcast({ t: 'apt', apt: this.tower.info(accountId)! });
    this.sendTo(accountId, { t: 'kit', ...rest });
  }

  /** v6 cars6: bring a player's car round to the valet's curb (the Worker checked they own it), or send it back (null). */
  valetCall(accountId: number, name: string, car: string | null): CallResult {
    // v7.1: one car at a time: not while you're driving one
    if (car !== null && this.presence.attOfAccount(accountId)?.car) return { error: 'AWAY' };
    return this.valet.call({ id: accountId, name }, car, this.presence.positionOf(accountId), Date.now());
  }

  /** v7.1: where a player stands now (cm), for the shop's "only sold here" (null: not on the floor). */
  positionOf(accountId: number): { x: number; z: number } | null {
    return this.presence.positionOf(accountId);
  }

  online(): number {
    return this.presence.onlineCount();
  }

  lobbyUpsert(summary: LobbySummary): void {
    this.directory.upsert(summary, Date.now());
  }

  lobbyRemove(tableId: string, game: GameId): void {
    this.directory.remove(tableId, game);
  }

  allocatePin(tableId: string, game: GameId): string | null {
    return this.directory.allocatePin(tableId, game, Date.now());
  }

  releasePin(tableId: string): void {
    this.directory.releasePin(tableId, Date.now());
  }

  /** Reserve a new lobby id (and a PIN if private). The Worker then initializes the table. */
  createLobby(p: { game: GameId; visibility: 'public' | 'private'; accountId: number; ip: string }): { tableId: string; pin: string | null } | { error: 'RATE_LIMITED' } {
    return this.directory.createLobby(p, Date.now());
  }

  /**
   * 2.2: the card table of the apartment this player is in: the game going on there, or with `make`
   * a new one (private: its PIN is for whoever is in the apartment, and this is where they get it).
   * `gone`: a table the Worker was told of and found closed. `apt` alone: nobody is playing there.
   */
  homeTable(p: { accountId: number; ip: string; make: boolean; gone?: string }): { apt: number; tableId?: string; pin?: string } | { error: 'ELSEWHERE' | 'RATE_LIMITED' } {
    const now = Date.now();
    const apt = this.presence.aptOf(p.accountId);
    if (apt === null || !this.tower.has(apt)) return { error: 'ELSEWHERE' };
    if (p.gone) this.tower.dropTable(apt, p.gone, now);
    const had = this.tower.tableOf(apt);
    const pin = had ? this.directory.pinOf(had) : null;
    if (had && pin) return { apt, tableId: had, pin };
    if (!p.make) return { apt };
    const made = this.directory.createLobby({ game: 'holdem', visibility: 'private', accountId: p.accountId, ip: p.ip }, now);
    if ('error' in made) return made;
    this.tower.setTable(apt, made.tableId, now);
    return { apt, tableId: made.tableId, pin: made.pin! };
  }

  joinByPin(p: { pin: string; accountId: number; ip: string }): { tableId: string; game: GameId } | { error: 'BAD_PIN' | 'RATE_LIMITED' } {
    return this.directory.joinByPin(p, Date.now());
  }

  /** features: a table's round paid big; the floor announces it within its limits (wins.ts). */
  bigWin(r: BigWinReport): 'sent' | 'limited' | 'refused' {
    return this.wins.report(r);
  }

  /**
   * v6: an account now owns these emotes (bought in the shop, or given by a feat): its sockets may
   * send them from now on (kept in their attachments, so it outlasts hibernation), and hear `owned`
   * with the ones that are new to it so the wheel adds them. Called by the Worker (shop.ts) and by
   * tables (feats) over RPC. An account not on the floor gets them with its next connect instead.
   */
  grant(accountId: number, emotes: EmoteId[]): void {
    const fresh = this.presence.grantEmotes(accountId, ownedEmotes(emotes.join(',')));
    if (fresh.length === 0) return;
    const data = JSON.stringify({ t: 'owned', emotes: fresh as EmoteId[] } satisfies FloorServerMsg);
    for (const ws of this.ctx.getWebSockets(`a:${accountId}`)) {
      try {
        ws.send(data);
      } catch {
        /* closing */
      }
    }
  }

  /**
   * v6: hold a slot for an effect this player is buying (fx.ts), where they stand now. Called by
   * the Worker (shop.ts) before it charges; AWAY if they aren't on the floor.
   */
  async fxReserve(accountId: number, fx: string, op: string): Promise<Reserve | { error: 'AWAY' | 'NOT_FOUND' }> {
    const item = effectItem(fx);
    if (!item) return { error: 'NOT_FOUND' };
    const now = Date.now();
    const key = fxKey(accountId, op);
    const had = this.fx.of(key);
    if (had) return { event: had };
    const who = this.presence.whereIs(accountId);
    if (!who) return { error: 'AWAY' };
    const r = this.fx.reserve(key, { accountId, ...who }, item, now);
    // The alarm settles a reservation left unconfirmed; make sure one comes round in time.
    const due = this.fx.due();
    const alarm = await this.ctx.storage.getAlarm();
    if (due !== null && (alarm === null || alarm > due)) await this.ctx.storage.setAlarm(due);
    return r;
  }

  /** v6: the charge for this effect landed: it plays for everyone. Null if it isn't held. */
  fxConfirm(accountId: number, op: string): FxEvent | null {
    return this.fx.confirm(fxKey(accountId, op));
  }

  /** v6: the charge was refused; the slot goes back. */
  fxCancel(accountId: number, op: string): void {
    this.fx.cancel(fxKey(accountId, op));
  }

  /** v6: the effect this purchase bought, if the floor still has it. */
  fxOf(accountId: number, op: string): FxEvent | null {
    return this.fx.of(fxKey(accountId, op));
  }

  /** v6: someone bought a statue: read the line-up again and show everyone. */
  async statueBought(): Promise<Statue[]> {
    return this.statues.refresh(this.env.DB, Date.now());
  }

  /** v6: someone earned a feat (feats.ts): a line in everyone's feed. Called by tables over RPC. */
  featEarned(accountId: number, name: string, feat: string): void {
    this.broadcast({ t: 'feat', id: accountId, name, feat });
  }

  /** v6 bank6: another player sent this account money (bank.ts): its own sockets hear it. */
  bankNote(accountId: number, msg: Extract<FloorServerMsg, { t: 'bank.in' }>): void {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets(`a:${accountId}`)) {
      try {
        ws.send(data);
      } catch {
        /* closing */
      }
    }
  }

  /** v6 law6: a table says this player is winning too much there; the pit boss may be watching. */
  lawHot(r: HotReport): Promise<StrikeResult> {
    return this.law.hot(r, Date.now());
  }

  /** v6 law6: a round finished at this inmate's jail table, won or lost `net` (cents). */
  jailRound(accountId: number, net: number): Promise<void> {
    return this.law.progress(accountId, net, Date.now());
  }

  /** v6 law6: the dev stack's catch (index.ts, CASINO_DEV only): the pit boss, whether or not he can see you. */
  lawDevCatch(accountId: number, name: string): Promise<StrikeResult> {
    return this.law.strike(accountId, name, 'boss', 'win', Date.now());
  }

  /** v6 celebs6: the dev stack's celebrity and gift box on demand (celebs.ts celebsDevApi). */
  celebDev(kind: 'celeb' | 'gift' | 'happy', arg?: string | number, from?: number): Visit | GiftBox | HappyHour {
    return this.celebs.force(kind, Date.now(), arg, from);
  }

  /** Everyone on the floor sees the gesture over this player's head. */
  private emote(ws: WebSocket, e: EmoteId): void {
    const att = ws.deserializeAttachment() as FloorAtt | null;
    // v6: the free six, or one the account owns; anything else is dropped quietly (an old wheel)
    if (att && (isFreeEmote(e) || att.emotes?.includes(e))) this.broadcast({ t: 'emote', id: att.accountId, e });
  }

  // v6 bot6: fair play: every message is a moment of activity; walks and floor seats say where stops were
  private fairSaw(ws: WebSocket, msg: ReturnType<typeof parseFloorMsg>): void {
    const id = this.presence.accountOf(ws);
    if (id === null) return;
    const now = Date.now();
    this.fair.touched(id, now);
    if (msg?.t === 'mv' || msg?.t === 'st') this.fair.position(id, msg.x, msg.z, msg.t === 'st', now);
    else if (msg?.t === 'sit') this.fair.sat(id, msg.x, msg.z);
  }

  private fairGone(ws: WebSocket): void {
    const id = this.presence.accountOf(ws);
    if (id !== null) this.fair.gone(id, Date.now());
  }

  // --- plumbing ------------------------------------------------------------------------------

  private bucketsFor(ws: WebSocket): FloorLimits {
    let b = this.buckets.get(ws);
    if (!b) {
      // Emotes are a gesture, not a chat: a few in a row, then one every couple of seconds.
      b = {
        frames: new Bucket(FRAME_BURST, FRAME_PER_SEC),
        move: new Bucket(30, 16),
        misc: new Bucket(10, 4),
        emote: new Bucket(3, 0.5),
        shots: new Bucket(MAX_RATE, MAX_RATE),
        strikes: new Bucket(FLOOR_STRIKES, 1),
      };
      this.buckets.set(ws, b);
    }
    return b;
  }

  /** Count a dropped frame; the socket is closed once there have been too many. */
  private strike(ws: WebSocket, b: FloorLimits): void {
    if (b.strikes.take()) return;
    try {
      ws.close(CLOSE.RATE_LIMITED, 'slow down');
    } catch {
      /* already closing */
    }
  }

  private broadcast(msg: FloorServerMsg, except?: WebSocket): void {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(data);
      } catch {
        /* closing */
      }
    }
  }

  // v6 city6: one message to one socket
  private send(ws: WebSocket, msg: FloorServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* closing */
    }
  }

  /** v6 law6: a message for one account's sockets. */
  private sendTo(accountId: number, msg: FloorServerMsg): void {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets(`a:${accountId}`)) {
      try {
        ws.send(data);
      } catch {
        /* closing */
      }
    }
  }

  private toWatchers(msg: FloorServerMsg, game: GameId): void {
    const data = JSON.stringify(msg);
    // Tags are fixed when a socket is accepted, so who watches which game lives in attachments.
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as FloorAtt | null;
      if (att?.watch === game) {
        try {
          ws.send(data);
        } catch {
          /* closing */
        }
      }
    }
  }
}

export { PROTOCOL_VERSION };

/** v7: `guns=a,b;cars=c,d;home=2` as the Worker writes it: only known ids, the step 0-3. */
export function kitOf(raw: string | null): { guns: string[]; cars: string[]; home: number; homes: string[] } {
  const out = { guns: [] as string[], cars: [] as string[], home: 0, homes: [] as string[] };
  for (const part of (raw ?? '').split(';')) {
    const [k, v = ''] = part.split('=');
    if (k === 'guns') out.guns = [...new Set(v.split(',').filter((id) => gunItem(id)))];
    else if (k === 'cars') out.cars = [...new Set(v.split(',').filter((id) => carItem(id)))];
    else if (k === 'home') out.home = Math.max(0, Math.min(3, Math.floor(Number(v)) || 0));
    else if (k === 'homes') out.homes = [...new Set(v.split(',').filter((id) => homeItem(id)))];
  }
  return out;
}

/** Emote ids from a comma list (the Worker's header): known, not free, each once. */
function ownedEmotes(raw: string | null): string[] {
  if (!raw) return [];
  const known = new Set<string>(EMOTES);
  return [...new Set(raw.split(',').filter((e) => known.has(e) && !isFreeEmote(e)))];
}
