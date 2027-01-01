// v7: the app's side of what came with the loop road: your cars to drive (world/drive/), the
// knocks and crashes out on the street, your apartment furnished from what you own (world/home/),
// the gun store and the home store (world/stores/), guns in hand (world/arms/), the list of who's
// online, and bailing someone out. boot.ts mounts this once the floor is built.

import * as THREE from 'three';
import type { Engine3D } from '../render/engine3d.ts';
import { signAtlas, signMesh } from '../world/city/kit.ts';
import type { FloorWorld } from '../world/index.ts';
import type { Sfx } from '../audio/sfx.ts';
import type { FloorLink } from '../net/presence.ts';
import type { Person } from '../world/characters.ts';
import type { Cars } from '../world/cars/index.ts';
import { Driving } from '../world/drive/index.ts';
import { paceBoost } from '../world/player.ts';
import { button, modal, toast } from '../ui/kit.ts';
import { isTyping, overlayCount } from '../ui/keyboard.ts';
import { openOnline, type OnlineRow } from '../ui/hud/online.ts';
import { whereIs } from '../world/where.ts';
import { homeTier } from '../../../shared/src/estate.ts';
import { LIFTS } from '../../../shared/src/lifts.ts';
import type { AptInfo, FloorClientMsg } from '../../../shared/src/protocol.ts';
import { session } from './session.ts';
import * as api from '../net/api.ts';
import type { Law } from '../world/law/index.ts';
import type { Spot } from '../world/interact.ts';
import type { Look } from '../../../shared/src/look.ts';
import { Arms } from '../world/arms/index.ts';
import { GUNS } from '../../../shared/src/arms.ts';
import { APARTMENTS, BUILT_IN, MOVABLE, SLOT_NAMES, STOWED, type HomePlace, type HomeSlot } from '../../../shared/src/estate.ts';
import { RESIDENCES, STORES, type StoreId } from '../../../shared/src/stores.ts';
import { gunLine, openStore, type StoreAction, type StoreRow } from '../ui/stores/store.ts';
import { TABLET, inTheWay, placeOf, roomOf } from '../world/home/plan.ts';
import { SLOT_ORDER, isPokerTable, showPiece, slotItems, type Live } from '../world/home/furnish.ts';
import { HOME_POKER, HomePoker } from '../world/home/poker.ts';
import { Mover, type Carried } from '../world/home/mover.ts';
import { Kit } from '../world/city/kit.ts';
import { Collider } from '../world/collision.ts';
import type { Sheet } from '../ui/menu/sheet.ts';
import type { Chat } from '../ui/chat/index.ts';
import { isKey, keyFor, keyLabel, modified } from '../ui/keys.ts';

const owns = (id: string) => (session.profile?.owned ?? []).includes(id);

/** v7.4: the Residences desk's clerk, in a dark suit. */
const RESIDENCES_CLERK: Look = { v: 1, body: 'm', outfit: 'smart', skin: 2, hair: '#1c140e', top: '#1c1e24', bottom: '#1c1e24', shoes: '#0e0c0a' };

/** Store clerks: the gun store's in a dark polo, the home store's in a blazer. */
const CLERKS: Record<StoreId, Look> = {
  guns: { v: 1, body: 'm', outfit: 'casual', skin: 3, hair: '#2a1d14', top: '#1d2024', bottom: '#3a3f35', shoes: '#15120e' },
  homes: { v: 1, body: 'f', outfit: 'smart', skin: 1, hair: '#6a4028', top: '#e9e2d6', bottom: '#2a2d34', shoes: '#15120e' },
};

export interface V7Deps {
  engine: Engine3D;
  world: FloorWorld;
  sfx: Sfx;
  ui: HTMLElement;
  cars: Cars;
  link: () => FloorLink | null;
  /** The chat, for messages to a player in the online list. */
  chat: () => Chat | null;
  character: (id: number) => Person | undefined;
  /** Out on the floor with nothing open (no table, no panel). */
  free: () => boolean;
  law: Law;
  /** The valet's panel (the garage's sales desk opens it too). */
  openValet: () => void;
}

export class V7 {
  readonly driving: Driving;
  readonly arms: Arms;
  private online: { close(): void; closed: boolean } | null = null;
  private linkOff: (() => void) | null = null;
  private readonly clerks: Person[] = [];
  private homeAt = 0;
  /** v1.1: the apartment's Poker Table (a Hold'em station), and moving your pieces about. */
  private readonly poker: HomePoker;
  private readonly mover: Mover;
  /** The slot whose piece you're carrying (it isn't drawn in its place meanwhile). */
  private moving: HomeSlot | null = null;
  private homeSheet: Sheet | null = null;

  constructor(private readonly d: V7Deps) {
    const { world, engine } = d;
    this.driving = new Driving({
      engine,
      world,
      mats: d.cars.mats,
      link: d.link,
      owned: () => session.profile?.owned ?? [],
      curb: () => {
        const c = d.cars.valet.mine();
        if (!c) return null;
        const a = d.cars.valet.arriving();
        return { car: c.car, slot: c.slot, ready: !a || a.handed };
      },
      ui: d.ui,
      sfx: d.sfx,
      free: () => d.free() && overlayCount() === 0,
    });
    this.driving.characterOf = (id) => d.character(id);
    const city = world.city;
    city.onCrash = (speed) => this.driving.hitByTraffic(speed);
    city.onHorn = (at) => this.driving.horn(at);
    city.onKnock = (k) => {
      this.driving.knocked(k.speed);
      toast(k.speed > 8 ? 'A car ran you down. Watch the road.' : 'A car knocked you over. Look both ways.');
    };
    // "Your Apartment" on the elevator's panel for owners
    city.homeTier = () => homeTier(session.profile?.owned ?? []);
    // guns: V draws (a choice when you own several) and puts away, a left click fires
    this.arms = new Arms({
      engine: { scene: engine.scene, camera: engine.camera, canvas: engine.renderer.domElement, onFrame: (fn) => engine.onFrame(fn) },
      world,
      link: d.link,
      owned: () => session.profile?.owned ?? [],
      ui: d.ui,
      sfx: d.sfx,
      free: () => d.free() && !this.busy,
      character: d.character,
      knockNpc: (id) => d.law.knockNpc(id),
    });
    d.law.refreshMoney = () => void this.refreshMoney();
    // the stores' clerks behind their counters
    for (const s of Object.values(STORES)) this.addClerk(CLERKS[s.id], s.clerk);
    engine.onFrame((dt) => this.frame(dt));
    world.spots((p) => this.spots(p));
    this.residences();
    // v1.1: the Poker Table is a station like any other (E sits down at it)
    this.poker = new HomePoker(engine.scene, world.quality, world.collider);
    world.stations.push(this.poker.station);
    this.mover = new Mover({
      scene: engine.scene,
      ui: d.ui,
      collider: world.collider,
      player: () => ({ x: world.player.position.x, z: world.player.position.z, heading: world.walker.heading }),
      onClick: (fn, priority) => world.walker.onClick(fn, priority),
      onFrame: (fn) => engine.onFrame(fn),
    });
    // v7.1: the jump (Space) and v7.4 the crouch (1.3: Shift), on foot on the floor
    const can = (e: KeyboardEvent) => !modified(e) && !isTyping(e) && overlayCount() === 0 && d.free() && !this.driving.driving && !world.walker.down && world.walker.isEnabled;
    // 1.3: a crouch on Shift or Ctrl crouches on a tap, pressed and let go with no other key in
    // between, so Shift+J (the newest invite) or Shift+R (a piece turned back) doesn't crouch too
    let tap = false;
    addEventListener('keydown', (e) => {
      const crouch = isKey(e, 'crouch');
      if (!crouch) tap = false;
      else if (/^(Shift|Control)/.test(keyFor('crouch'))) {
        if (!e.repeat) tap = true;
        return;
      }
      const jump = isKey(e, 'jump');
      if ((!jump && !crouch) || e.repeat || !can(e)) return;
      e.preventDefault();
      if (!jump) return this.setCrouch(!this.crouched);
      const now = performance.now();
      if (now - this.jumpAt < 800) return;
      this.jumpAt = now;
      // (a jump stands you up out of a crouch)
      if (this.crouched) this.setCrouch(false);
      (world.player.character.gesture as ((g: string) => void) | undefined)?.('jump');
      d.link()?.send({ t: 'jump' });
    });
    addEventListener('keyup', (e) => {
      if (!tap || !isKey(e, 'crouch')) return;
      tap = false;
      if (can(e)) this.setCrouch(!this.crouched);
    });
    addEventListener('mousedown', () => (tap = false));
  }

  /** v7.4: crouched (1.3: a tap of Shift). */
  private crouched = false;

  private setCrouch(on: boolean, tell = true): void {
    this.crouched = on;
    paceBoost.crouch = on;
    this.d.world.player.character.crouch?.(on);
    if (tell) this.d.link()?.send({ t: 'crouch', on });
  }

  private jumpAt = 0;

  /** Someone behind a counter on the ground floor (a store's, the Residences desk's), updated with the rest in frame(). */
  private addClerk(look: Look, at: { x: number; z: number; yaw: number }): void {
    const { engine, world } = this.d;
    const p = world.characterFactory.create(look, '', { staff: true }) as Person;
    p.root.position.set(at.x, 0, at.z);
    p.root.rotation.y = at.yaw;
    p.showTag(false);
    engine.scene.add(p.root);
    this.clerks.push(p);
    world.collider.post(at.x, at.z, 0.3, 1.9);
  }

  /** The Residences desk (v7.4: the hotel lobby's front desk, ground floor), where apartments are sold. */
  private residences(): void {
    // v7.4: the hotel lobby's front desk on the ground floor (city/ground.ts builds the desk): its
    // name lit on the panel behind it, and someone at it selling the apartments
    const { engine, world } = this.d;
    const R = RESIDENCES;
    const g = new THREE.Group();
    g.name = 'residences-desk';
    const atlas = signAtlas([{ text: 'THE RESIDENCES', font: '600 88px Cinzel, Georgia, serif', color: '#f4dca6', glow: '#ffb35a' }]);
    g.add(signMesh(atlas, [{ row: 0, x: (R.desk.x0 + R.desk.x1) / 2, y: 2.35, z: R.hall.z0 + 0.16, h: 0.3, ry: 0 }], 1.6));
    engine.scene.add(g);
    engine.onFrame(() => (g.visible = world.zone === 'ground'));
    this.addClerk(RESIDENCES_CLERK, R.clerk);
  }

  /** The floor socket: the shots, what you own now, a refusal to say. */
  useLink(link: FloorLink | null): void {
    this.linkOff?.();
    // a new socket: the floor has you standing, so stand
    if (this.crouched) this.setCrouch(false, false);
    this.linkOff = link?.subscribe((m) => {
      this.arms.hear(m);
      // v7.1: someone else jumped
      if (m.t === 'jump' && m.id !== this.d.link()?.you?.id) (this.d.character(m.id)?.gesture as ((e: string) => void) | undefined)?.('jump');
      if (m.t === 'err' && m.code === 'NOT_ELIGIBLE') {
        // (a car the floor refused: its reason is the one to see, not "wouldn't start")
        if (m.about === 'drive') this.driving.refused();
        toast(m.msg, 'err');
      }
    }) ?? null;
  }

  private frame(dt: number): void {
    // v7.4: a crouch ends in a car, on a seat, at a table or when knocked down; everyone else's as the floor says
    if (this.crouched && (this.driving.driving || this.d.world.seated || !this.d.free() || this.d.world.walker.down)) this.setCrouch(false);
    for (const [id, p] of this.d.link()?.players ?? []) this.d.character(id)?.crouch?.(!!p.info.crouch);
    const shown = this.d.world.zone === 'ground';
    for (const c of this.clerks) {
      c.root.visible = shown;
      if (shown) c.update(dt);
    }
    // v1.1: a piece being carried is put back when anything takes you from your apartment
    if (this.moving && (this.d.world.zone !== 'home' || !this.mine || !this.d.free() || this.driving.driving || overlayCount() > 0)) this.mover.cancel();
    // your apartment, furnished from what you own (a cheap check, twice a second)
    this.homeAt -= dt;
    if (this.homeAt > 0) return;
    this.homeAt = 0.5;
    // v7.1: whichever apartment you're in, as the floor described it (visitors see the owner's)
    const home = this.d.world.city.homeInterior();
    const apt = this.d.world.city.apt;
    if (home && apt) {
      if (apt.id !== this.aptShown) {
        this.aptShown = apt.id;
        toast(apt.id === this.d.link()?.you?.id ? `Your apartment · floor ${apt.floor}` : `${apt.name}’s apartment · floor ${apt.floor}. Make yourself at home: everything here works for guests too.`);
      }
      // (a piece being carried isn't drawn in its place meanwhile)
      const picks = { ...apt.picks } as Partial<Record<HomeSlot, string>>;
      if (this.moving) picks[this.moving] = STOWED;
      if (home.set(apt.tier, new Set(apt.items), picks, apt.places, apt.id)) this.d.world.city.seatsAtHome();
    }
    // the card table where it stands (and it stays while you're sitting at it)
    if (this.d.world.seated?.id === HOME_POKER) return;
    const cards = this.d.world.zone === 'home' && apt ? home?.furnished?.stands.get('cards') : undefined;
    if (cards) this.poker.dress(cards.style);
    this.poker.set(cards?.at ?? null);
  }

  private aptShown = 0;

  /** In your own apartment (the only one you can change). */
  private get mine(): boolean {
    const apt = this.d.world.city.apt;
    return !!apt && apt.id === this.d.link()?.you?.id;
  }

  private async refreshMoney(): Promise<void> {
    try {
      const p = await api.me();
      const now = session.profile;
      if (now) session.set({ ...now, balance: p.balance, inPlay: p.inPlay, rev: p.rev });
    } catch {
      /* the next refresh has it */
    }
  }

  // --- E: the stores' counters, the garage's desk, the jail's visits, your apartment ---------------

  private *spots(p: { x: number; z: number }): Generator<Spot> {
    if (!this.d.free() || this.driving.driving) return;
    const zone = this.d.world.zone;
    if (zone === 'ground') {
      const c = RESIDENCES.counter;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < 2) yield { key: 'residences', x: c.x, z: c.z, d, label: 'The Residences · buy or upgrade an apartment', any: true, use: () => this.openResidences() };
      for (const s of Object.values(STORES)) {
        const d = Math.hypot(p.x - s.counter.x, p.z - s.counter.z);
        if (d < 1.8) yield { key: `store:${s.id}`, x: s.counter.x, z: s.counter.z, d, label: s.id === 'guns' ? 'Ace Arms · buy a gun' : 'Maison Home · apartments and furniture', any: true, use: () => this.openStore(s.id) };
      }
      const desk = { x: 188.5, z: 12.2 };
      const dd = Math.hypot(p.x - desk.x, p.z - desk.z);
      if (dd < 2.2) yield { key: 'garage:desk', x: desk.x, z: desk.z, d: dd, label: 'Buy a car', any: true, use: () => this.d.openValet() };
      // the jail: from the visitors' hall into the day room, and back out
      if (!this.d.law.jailed) {
        const inHall = p.x > 167.4 && p.x < 172 && p.z > -30 && p.z < -20;
        const inDay = p.x > 172.3 && p.x < 174.5 && p.z > -24 && p.z < -20;
        if (inHall && p.x > 170.2) yield { key: 'jail:visit', x: 171.6, z: p.z, d: 0.4, label: 'Visit the day room (the inmates are inside)', any: true, use: () => this.d.world.player.teleport(173.3, Math.min(-20.6, Math.max(-23.4, p.z)), Math.PI / 2) };
        if (inDay) yield { key: 'jail:leave', x: 172.4, z: p.z, d: 0.4, label: 'Leave the day room', any: true, use: () => this.d.world.player.teleport(171, Math.min(-20.6, Math.max(-23.4, p.z)), -Math.PI / 2) };
        if (inHall) yield { key: 'jail:bail', x: 169, z: -21, d: Math.hypot(p.x - 169, p.z + 21), label: 'Bail someone out', any: true, use: () => this.openOnline() };
      }
    }
    if (zone === 'home' && this.mine && !this.moving) {
      const t = Math.hypot(p.x - TABLET.x, p.z - TABLET.z);
      if (t < 1.4) yield { key: 'home:tablet', x: TABLET.x, z: TABLET.z, d: t, label: 'Home · upgrades and furniture', any: true, use: () => this.openHome(null) };
      const places = this.d.world.city.apt?.places;
      const stands = this.d.world.city.homeInterior()?.furnished?.stands;
      for (const slot of SLOT_ORDER) {
        const at = stands?.get(slot)?.at ?? placeOf(slot, places);
        if (!at.reach) continue;
        const d = Math.hypot(p.x - at.x, p.z - at.z);
        if (d > at.reach) continue;
        const piece = this.d.world.city.homeInterior()?.furnished?.pieces.get(slot);
        yield { key: `home:${slot}`, x: at.x, z: at.z, d: Math.max(0, d - at.reach * 0.5), label: piece ? `${SLOT_NAMES[slot]} · ${piece.name}` : `${SLOT_NAMES[slot]} · ${BUILT_IN.has(slot) ? 'have a better one put in' : 'empty: furnish it'}`, any: true, last: true, use: () => this.openHome(slot) };
      }
    }
  }

  private openStore(id: StoreId): void {
    if (id === 'guns') {
      openStore({
        root: this.d.ui,
        title: 'Ace Arms',
        subtitle: `${keyLabel('gun')} draws your gun and puts it away, a left click fires. Security hears every shot in the casino`,
        sfx: this.d.sfx,
        // v7.4: yours at once, in your hand (V puts it away)
        bought: (id) => {
          const g = GUNS.find((x) => x.id === id);
          if (g) this.arms.draw(g);
        },
        sections: () => [{ title: 'Guns', rows: GUNS.map((g) => ({ id: g.id, name: g.name, price: g.price, about: gunLine(g), owned: owns(g.id), use: { label: this.arms.drawn?.id === g.id ? 'Drawn' : 'Draw', done: this.arms.drawn?.id === g.id, run: () => this.arms.draw(g) } })) }],
      });
      return;
    }
    this.openHome(null, 'Maison Home', false, true);
  }

  /** The home catalogue: the apartment's steps, then every slot's pieces (or one slot's). */
  /** v7.1: the Residences desk: the apartment and its upgrades (sold only here). */
  private openResidences(): void {
    this.openHome(null, 'Residences', true);
  }

  private openHome(only: HomeSlot | null, title = 'Your home', residences = false, store = false): void {
    const owned = () => session.profile?.owned ?? [];
    const tier = () => homeTier(owned());
    // v1.1: in your own apartment, a piece standing in its place can be moved or picked up
    const here = !residences && !store && this.mine && this.d.world.zone === 'home';
    this.homeSheet = openStore({
      root: this.d.ui,
      title: only ? SLOT_NAMES[only] : title,
      subtitle: residences ? 'Your own floor in the tower: anyone can visit, only you change it' : tier() ? `Your apartment: ${APARTMENTS[tier() - 1]!.name}` : 'Buy The Residence at the Residences desk in the hotel lobby (ground floor), then furnish it',
      sfx: this.d.sfx,
      bought: () => (this.homeAt = 0),
      sections: () => {
        const out: { title: string; rows: StoreRow[]; actions?: StoreAction[] }[] = [];
        if (!only && (residences || store))
          out.push({
            title: 'The apartment',
            rows: APARTMENTS.map((a) => ({ id: a.id, name: a.name, price: a.price, about: a.about, owned: owns(a.id), locked: a.tier > tier() + 1 ? `Needs ${APARTMENTS[a.tier - 2]!.name} first.` : null })),
          });
        for (const slot of residences ? [] : only ? [only] : SLOT_ORDER) {
          const standing = this.d.world.city.homeInterior()?.furnished?.pieces.get(slot)?.id;
          out.push({
            title: SLOT_NAMES[slot],
            actions: here ? this.slotActions(slot) : undefined,
            rows: slotItems(slot).map((h) => ({
              id: h.id,
              name: h.name,
              price: h.price,
              about: h.comes ? `${h.about} Comes with the apartment.` : h.about,
              owned: owns(h.id) || (!!h.comes && tier() > 0),
              locked: tier() < 1 ? 'Needs an apartment: buy The Residence first.' : (h.tier ?? 1) > tier() ? `Needs ${APARTMENTS[(h.tier ?? 1) - 1]!.name}.` : null,
              // (2.2.1: "here" is at home: the shop on the street sells, and the piece goes up by itself)
              use: store ? undefined : { label: 'Put it here', done: standing === h.id, run: () => this.pick(slot, h.id) },
            })),
          });
        }
        return out;
      },
    });
  }

  /** To the floor, or a word that it's reconnecting (false). */
  private send(msg: FloorClientMsg): boolean {
    if (this.d.link()?.send(msg)) return true;
    toast('The floor is reconnecting. Try again in a moment.', 'err');
    return false;
  }

  /**
   * Your apartment as it is now you've changed it: shown at once (the floor's answer says the same
   * a moment later; without this a piece set down would flash back to where it was meanwhile).
   */
  private changed(fn: (apt: AptInfo) => AptInfo): void {
    const apt = this.d.world.city.apt;
    if (apt) this.d.world.city.apt = fn(apt);
    this.homeAt = 0;
  }

  /** Put one of your pieces in its place (null: pick it up): the floor keeps it, and everyone in your apartment sees it. */
  private pick(slot: HomeSlot, id: string | null): void {
    if (this.send({ t: 'home.pick', slot, item: id })) this.changed((apt) => ({ ...apt, picks: { ...apt.picks, [slot]: id ?? STOWED } }));
  }

  /** v1.1: what a slot's heading offers in your own apartment: Move, Pick up, Back to its place. */
  private slotActions(slot: HomeSlot): StoreAction[] {
    const piece = this.d.world.city.homeInterior()?.furnished?.pieces.get(slot);
    const out: StoreAction[] = [];
    if (piece && MOVABLE.has(slot)) out.push({ label: 'Move', run: () => this.startMove(slot) });
    if (piece && !BUILT_IN.has(slot)) out.push({ label: 'Pick up', run: () => this.pick(slot, null) });
    if (MOVABLE.has(slot) && this.d.world.city.apt?.places?.[slot]) out.push({ label: 'Back to its place', run: () => this.place(slot, null) });
    return out;
  }

  /** v1.1: the floor keeps where a piece stands now (null: its own place), and shows it at once. */
  private place(slot: HomeSlot, at: HomePlace | null): void {
    if (!this.send({ t: 'home.move', slot, at })) return;
    this.changed((apt) => {
      const places = { ...apt.places };
      if (at) places[slot] = at;
      else delete places[slot];
      return { ...apt, places };
    });
  }

  /** v1.1: pick a piece up and carry it about (home/mover.ts): set down, it stays there for everyone. */
  private startMove(slot: HomeSlot): void {
    const home = this.d.world.city.homeInterior();
    const item = home?.furnished?.pieces.get(slot);
    const apt = this.d.world.city.apt;
    if (!home || !item || !apt) return;
    this.homeSheet?.close();
    const carried = isPokerTable(item) ? this.carryPoker() : this.carryPiece(slot, item.style);
    this.moving = slot;
    this.homeAt = 0;
    this.mover.start(carried, (at) => {
      this.moving = null;
      if (at) this.place(slot, at);
      this.homeAt = 0;
    });
  }

  /** A copy of the piece to carry, built like the showroom's, and its size on the floor. */
  private carryPiece(slot: HomeSlot, style: string): Carried {
    const col = new Collider();
    const kit = new Kit('home', this.d.world.city.mats, col);
    const group = new THREE.Group();
    group.name = 'home:carried';
    const live: Live = { group, updates: [], disposers: [] };
    showPiece(kit, col, slot, style, { x: 0, z: 0, yaw: 0 }, live);
    const built = kit.batch.build(group, 'home');
    const glows = kit.glow.build(group);
    // its size on the floor: what's solid of it (a chandelier's nothing, a rug's all of it)
    let hx = 0.3;
    let hz = 0.3;
    for (const b of col.boxes) {
      hx = Math.max(hx, Math.abs(b.cx) + b.hx);
      hz = Math.max(hz, Math.abs(b.cz) + b.hz);
    }
    for (const p of col.posts) {
      hx = Math.max(hx, Math.abs(p.cx) + p.r);
      hz = Math.max(hz, Math.abs(p.cz) + p.r);
    }
    const off = this.d.engine.onFrame((dt) => live.updates.forEach((u) => u(dt)));
    return {
      object: group,
      half: { x: hx, z: hz },
      ...this.roomFor(slot, style),
      dispose() {
        off();
        for (const fn of live.disposers) fn();
        for (const m of [...built.meshes, ...glows.meshes]) m.dispose();
      },
    };
  }

  /** The Poker Table carried: a copy of the Hold'em table's model (the station itself is put away meanwhile). */
  private carryPoker(): Carried {
    const s = this.poker.station;
    const copy = new THREE.Group();
    copy.name = 'home:carried-poker';
    // (the copy shares the model's geometry and materials: nothing of its own to let go)
    copy.add(s.model.clone());
    return { object: copy, half: { x: s.footprint.width / 2, z: s.footprint.depth / 2 }, ...this.roomFor('cards', 'house'), dispose() {} };
  }

  /** 2.2: the floor a piece needs, and whether it's free of everything else in the apartment somewhere. */
  private roomFor(slot: HomeSlot, style: string): Pick<Carried, 'room' | 'clear' | 'square'> {
    const flat = this.d.world.city.homeInterior()?.furnished;
    // (what goes with it goes out of its way: the chandelier over the table, the rug before the sofa)
    const others = [...(flat?.stands ?? [])].filter(([s]) => s !== slot);
    return { room: roomOf(slot, style) ?? [-0.3, 0.3, -0.3, 0.3], square: slot === 'games', clear: (at) => !inTheWay(slot, style, at, others, flat?.tier ?? 1) };
  }

  /** Driving now (or in a kart, or at a game on the floors to play on): no punches, rides or tables meanwhile. */
  get busy(): boolean {
    return this.driving.driving || !!this.d.world.city.play?.playing;
  }

  /** The HUD's online count: who's here, and where. */
  openOnline(): void {
    if (this.online && !this.online.closed) {
      this.online.close();
      return;
    }
    const world = this.d.world;
    // 2.2: whoever has an apartment can be visited
    const homes = new Map<number, number>();
    world.city.residents((list) => list.forEach((r) => homes.set(r.id, r.floor)));
    const name = (id: string) => world.stations.find((s) => s.id === id)?.name ?? null;
    this.online = openOnline({
      root: this.d.ui,
      rows: () => {
        const link = this.d.link();
        const rows: OnlineRow[] = [];
        const you = link?.you;
        if (you) {
          const p = world.player.position;
          rows.push({ id: you.id, name: you.name, where: this.driving.driving ? 'Driving' : whereIs(world.plan, p.x, p.z, world.seated?.id ?? null, name), you: true });
        }
        for (const [id, p] of link?.players ?? []) {
          const at = p.last ?? { x: p.info.x, z: p.info.z };
          const jailed = !!p.info.jailed;
          const { name: who } = p.info;
          const chat = this.d.chat();
          rows.push({
            id,
            name: who,
            // (once the list is down, so the line it opens gets the keyboard)
            ...(chat ? { message: chat.panel.isBlocked(id) ? null : () => (this.online?.close(), chat.message(id, who)), more: () => chat.panel.playerItems(id, who) } : {}),
            where: jailed ? 'In the county jail' : p.info.car ? 'Driving' : whereIs(world.plan, at.x / 100, at.z / 100, p.info.at?.station ?? null, name),
            ...(jailed && !you?.jailed
              ? { action: { label: 'Bail out', run: () => this.bail(id, p.info.name) } }
              : homes.has(id) && !you?.jailed && you?.apt !== id
                ? { action: { label: 'Visit home', run: () => this.visit(id, who, homes.get(id)!) } }
                : {}),
          });
        }
        return rows;
      },
    });
  }

  /** 2.2: off to somebody's apartment: the way to the elevator, which offers it first. */
  private visit(id: number, who: string, floor: number): void {
    this.online?.close();
    const world = this.d.world;
    world.city.visit(id);
    const lift = LIFTS[world.zone];
    world.showWay({ name: 'the elevator', x: lift.arrive.x / 100, z: lift.arrive.z / 100 });
    toast(`${who} lives on floor ${floor}. Take the elevator: their apartment is at the top of its list.`);
  }

  /** Pay the rest of someone's bail, after a yes (the floor charges it and lets them out). */
  bail(id: number, who: string): void {
    const m = modal(
      `Bail out ${who}?`,
      [`You pay what's left of ${who}'s bail from your balance, and they walk out of the county jail now.`],
      [
        button('Cancel', () => m.close(), { cls: 'ghost' }),
        button(
          'Pay their bail',
          () => {
            m.close();
            this.send({ t: 'bail', id });
          },
          { cls: 'primary' },
        ),
      ],
      () => m.close(),
    );
  }

  dispose(): void {
    this.online?.close();
    this.linkOff?.();
    this.arms.dispose();
    this.driving.dispose();
    for (const c of this.clerks) c.dispose();
  }
}
