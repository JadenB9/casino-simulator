// The game proper. The floor loads behind the loading screen; then login (or the saved session),
// the main menu over a slow pass across the floor, and the floor itself: walking among the other
// players, the HUD, the cashier, and a table view at whichever station you sit down at.

import * as THREE from 'three';
import * as api from '../net/api.ts';
import { session } from './session.ts';
import { TableSession } from './table-session.ts';
import { Engine3D, isMobile, savedQuality } from '../render/engine3d.ts';
import { updateTweens } from '../table/tween.ts';
import { loadCards } from '../table/cards.ts';
import { TableStage, type Pose } from '../table/stage.ts';
import { Sfx } from '../audio/sfx.ts';
import { createWorld, type FloorWorld, type WorldStation } from '../world/index.ts';
import { HIGH_TIER, seatWorld } from '../world/stations.ts';
import { TableCompany, lookOf } from '../world/company.ts';
import { RemotePlayers, type SeatPose } from '../world/remote-players.ts';
import { FloorLink, byteToYaw } from '../net/presence.ts';
import { GAMES, loadView } from '../games/index.ts';
import { keepPicture, takeSpot, type Spot } from './picture.ts';
import { aside } from '../world/aside.ts';
import { openTableFlow, PartyPanel, withParty, type TableChoice } from '../ui/lobby/index.ts';
import { closeTableFlows, InviteHub } from '../ui/lobby/index.ts'; // v6 invite6
import { ensureOwnLook, isNewPlayer, mountHud, mountLogin, mountMenu, openBank, openEditor, openOnboarding, openProfile, openSettings, overlayCount, type Hud, type MenuHandle } from '../ui/menu/index.ts';
import { isTyping } from '../ui/keyboard.ts';
import { mountEmotes, openLeaderboard, socialApi, socialButton, type EmoteWheel } from '../ui/social/index.ts';
import { createChat, type Chat } from '../ui/chat/index.ts';
import { mountFloorLife, type FloorLife } from '../ui/feed/index.ts';
import { Bar, openBarMenu, openShop, shopApi, shopButton } from '../ui/shop/index.ts';
import { openEffects } from '../ui/shop/index.ts'; // v6 shop6: effects from anywhere on the floor
import { button, modal, toast } from '../ui/kit.ts';
import { showAway, showIdleWarning, type AwayHandle, type WarningHandle } from '../ui/away/away.ts';
import { IdleWatch } from './idle.ts';
import { RideSound, rideKey } from '../world/rides.ts';
import { mountFeats, type FeatsUi } from '../ui/feats/index.ts'; // v6 feats6
import { mountDaily, dailyApi, type DailyHandle } from '../ui/daily/index.ts'; // v6 celebs6
// v6 bank6: the bank's calls and its transfer notices
import * as bankApi from '../ui/bank/api.ts';
import { bankNotices } from '../ui/bank/notices.ts';
import { CLOSE, type HomeTableResponse, type Member, type Profile } from '../../../shared/src/protocol.ts';
import { HOME_POKER } from '../world/home/poker.ts';
// v6 dine6: drinking and eating what the bar brings
import { Diner } from '../world/consumables/diner.ts';
import { mountLaw, type Law } from '../world/law/index.ts'; // v6 law6
import type { Person } from '../world/characters.ts'; // v6 law6
// v6 cars6: the valet lot, the curb and the garage (world/cars/), the valet's panel (ui/cars/)
import { Cars } from '../world/cars/index.ts';
import { openValet } from '../ui/cars/valet.ts';
import { DEFAULT_LOOK } from '../../../shared/src/look.ts';
import { sparing, warmRooms } from '../ui/rooms.ts';
import * as carsApi from '../ui/cars/api.ts';
import { serverNow } from '../net/clock.ts';
import { carItem } from '../../../shared/src/items.ts';
import { keyLabel } from '../ui/keys.ts';
import { icon } from '../ui/menu/icons.ts';
import { installCheck } from '../ui/check/check.ts'; // v6 bot6: the Quick check
import { V7 } from './v7.ts'; // v7
import { floorCommands } from './commands.ts'; // the palette's rooms and games
import { installTooltips } from '../ui/hud/tooltip.ts';
import { startGuide } from '../ui/menu/guide.ts'; // the first-run tour

export async function boot(): Promise<void> {
  const ui = document.getElementById('ui')!;
  const fill = document.getElementById('boot-fill');
  const bar = document.getElementById('boot-bar');
  const note = document.getElementById('boot-note');
  // the floor's bloom multisamples the scene itself on High (see Engine3D)
  const engine = new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, savedQuality(), { antialias: false });
  // Low quality has no glass blur over the canvas either (theme.css), and the one tooltip is up
  // from the login on
  document.documentElement.classList.toggle('gfx-low', engine.quality === 'low');
  installTooltips();
  engine.onFrame((dt) => updateTweens(dt));
  const sfx = new Sfx();
  // A saved login is checked while the floor loads, not after it.
  const saved = api.comeBack();
  saved.catch(() => {}); // (start() answers for it)
  let app: App | null = null;
  // nothing is drawn behind the loading screen (see Engine3D.paused)
  engine.paused = true;
  const world = await createWorld(engine, {
    ui,
    sfx,
    onProgress: (k) => {
      const pct = Math.round(k * 100);
      if (fill) fill.style.width = `${pct}%`;
      bar?.setAttribute('aria-valuenow', String(pct));
      if (note) note.textContent = `Loading the floor · ${pct}%`;
    },
    onEscape: () => app?.escape(),
  });
  engine.paused = false;
  // The cards' faces and the sounds aren't needed to show the floor: they load behind the login
  // (a quarter of a megabyte each), and sitting down at a table waits for the cards.
  loadCards().catch((err) => console.warn('cards failed to load', err));
  sfx.load().catch((err) => console.warn('sounds failed to load', err));
  app = new App(engine, world, sfx, ui);
  // Handles for the console and the headless checks; nothing here can move money.
  (window as unknown as { casino: unknown }).casino = { engine, world, app, session };
  // a phone that takes the graphics away (app/picture.ts): the page loads again, back where you were
  const playing = app;
  keepPicture({
    canvas: engine.renderer.domElement,
    spot: () => playing.spot(),
    onLost: () => {
      engine.paused = true;
      if (fill) fill.style.width = '0%';
      if (note) note.textContent = 'Bringing the picture back';
      document.getElementById('boot')?.classList.remove('done');
    },
    onGiveUp: () => {
      document.getElementById('boot')?.classList.add('done');
      playing.pictureLost();
    },
  });
  await app.start(saved);
  // the first frames put the floor on the GPU (the first is long): behind the loading screen, not
  // on the login screen where they would hold up typing
  for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
}

interface OpenTable {
  station: WorldStation;
  session: TableSession;
  /** The lobby's party panel; it goes with the view, or with the table if no view ever came. */
  party: PartyPanel | null;
  /** Which table it is, to sit down at it again (app/picture.ts). */
  choice: TableChoice;
  /** Bought in (not just watching). */
  seated: boolean;
  /** The seat the camera was last moved to. */
  posed: number | null;
}

class App {
  private link: FloorLink | null = null;
  private remotes: RemotePlayers | null = null;
  private hud: Hud | null = null;
  private emotes: EmoteWheel | null = null;
  private chat: Chat | null = null;
  /** The bar's orders, from paying to your hand (ui/shop/bar.ts); world.holdItem lands here. */
  private bar: Bar | null = null;
  /** Big wins on the floor: the marquee, the toast, the day's meter and the room's sound. */
  private readonly life: FloorLife;
  /** v6 cars6: the cars on the ground floor. */
  readonly cars: Cars;
  private lifeOff: (() => void) | null = null;
  private menu: MenuHandle | null = null;
  private table: OpenTable | null = null;
  /** 2.0: the others at your table, on their stools (world/company.ts). */
  private company: TableCompany | null = null;
  private companyList: readonly Member[] = [];
  private companyWait = 0;
  private passUsers = 0;
  private passOff: (() => void) | null = null;
  private lookKey = '';
  private stopped = false;
  /** The latest profile refresh after leaving a table (refreshProfile); older ones stop. */
  private refreshRun = 0;
  /** netsec: idle. The page's own idle clock (app/idle.ts), running while the floor is connected. */
  private readonly idle: IdleWatch;
  private idleWarning: WarningHandle | null = null;
  /** The away screen, while it's up. */
  private away: AwayHandle | null = null;
  /** Coming back from away: the floor keeps you where you stand rather than where it last saw you. */
  private comingBack = false;
  /** The table to sit straight back down at (app/picture.ts). */
  private backTo: { station: string; choice: TableChoice } | null = null;
  /** Walking when we went away (or at a table, which puts us back on the floor): walking again after. */
  private awayWalking = false;
  /** v6 bank6: money from other players, told on the floor, while the floor is connected. */
  private bankOff: (() => void) | null = null;
  /** v6 invite6: invites to lobby tables (ui/lobby/invites.ts), while the floor is connected. */
  private invites: InviteHub | null = null;
  /** v6 celebs6: the daily bonus's HUD button and sheet, while the HUD is up. */
  private daily: DailyHandle | null = null;
  /** Where each station's n-th seated player is drawn; stations never move. */
  private readonly seatCache = new Map<string, SeatPose | null>();
  /** v6 dine6: you, drinking and eating what the bar brings (world/consumables/). */
  readonly diner: Diner;
  /** v6 law6: security, the pit boss, punches and the jail (world/law/). */
  private readonly law: Law;
  /** v7: driving, apartments, stores, guns, the online list (app/v7.ts). */
  private v7: V7 | null = null;
  /** v6 feats6: the achievements (HUD cup, J, the sheet, the card when you earn one). */
  private feats: FeatsUi | null = null;

  constructor(
    private readonly engine: Engine3D,
    private readonly world: FloorWorld,
    private readonly sfx: Sfx,
    private readonly ui: HTMLElement,
  ) {
    engine.onFrame((dt) => {
      world.update(dt);
      this.link?.update(world.player.state());
      this.remotes?.update(dt);
      this.company?.update(dt);
      if (this.table && this.company) {
        this.table.session.stage.fit.company = this.company.size && this.table.station.game !== 'holdem' ? 0.8 : 1;
        // (a view that seats people its own way changes who is where between the table's messages)
        if (this.table.session.view?.company && (this.companyWait -= dt) <= 0) {
          this.companyWait = 0.4;
          this.seatCompany();
        }
      }
    });
    world.onEnter((station) => void this.sitDown(station));
    world.onCashier(() => this.openCashier());
    // Every way a profile arrives (login, the saved session, the editor's save) goes through
    // session.set, so this one listener keeps your character dressed.
    session.on((p) => {
      const key = JSON.stringify(p.look);
      if (key === this.lookKey) return;
      this.lookKey = key;
      world.player.character.setLook(p.look);
    });
    // The table's own shortcuts. Capture phase, so a key the view uses (Esc closing its rules
    // panel, say) never also reaches the floor behind it.
    addEventListener(
      'keydown',
      (e) => {
        const view = this.table?.session.view;
        if (!view?.keydown || overlayCount() > 0 || isTyping(e)) return;
        if (view.keydown(e)) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
    this.life = mountFloorLife({ engine, world, sfx, ui });
    // v6 law6:
    this.law = mountLaw({
      engine,
      world,
      ui,
      sfx,
      character: (id) => this.remotes?.character(id) as Person | undefined,
      canPunch: () => this.hud !== null && this.table === null && world.seated === null && !world.city.play?.playing && !this.v7?.busy && !this.v7?.arms.drawn,
      leaveTable: () => void this.leaveTable(),
      afterTable: (fn) => (this.table ? this.table.session.afterShown(fn) : fn()),
      openBank: () => this.openCashier(),
    });
    // v6 cars6: the valet lot, the curb and your garage; E at the podium opens the valet
    this.cars = new Cars({
      engine,
      world,
      now: serverNow,
      me: () => this.link?.you?.id ?? null,
      onValet: () => this.openValet(),
      onKeys: (c) => toast(`Your ${carItem(c.car)?.name ?? 'car'} is at the curb. The valet hands you the keys.`),
      free: () => this.hud !== null && this.table === null && this.world.seated === null && overlayCount() === 0,
    });
    void this.cars.load();
    // 2.1: the car on show in the pit: E at its ropes opens the showroom at it
    world.onShowCar((car) => this.openValet(car));
    engine.onFrame((dt) => this.cars.update(dt));
    // v7: driving, the street's knocks, the online list, apartments, stores and guns
    this.v7 = new V7({
      engine,
      world,
      sfx,
      ui,
      cars: this.cars,
      link: () => this.link,
      character: (id) => this.remotes?.character(id) as Person | undefined,
      free: () => this.hud !== null && this.table === null && this.world.seated === null && !this.away,
      law: this.law,
      openValet: () => this.openValet(),
      chat: () => this.chat,
    });
    session.on((p) => this.cars.setOwned(p.owned, p.name));
    // v6 looks6: B steps off your ride and back on (a look save, so everyone sees it)
    const rideFree = () => overlayCount() === 0 && this.hud !== null && this.table === null && this.world.seated === null && !this.v7?.busy && !this.away;
    rideKey({
      profile: () => session.profile,
      // v7.2: on (or off) at once, on your own screen; the server's answer follows, and a failed
      // save puts the look back as it was
      save: async (look) => {
        const at = session.profile;
        const was = at?.look;
        if (at) session.set({ ...at, look });
        try {
          const stored = await api.saveLook(look);
          const now = session.profile;
          if (now) session.set({ ...now, look: stored });
          return stored;
        } catch (err) {
          const now = session.profile;
          if (now && was && now.look === look) session.set({ ...now, look: was });
          throw err;
        }
      },
      allowed: (e) => !isTyping(e) && rideFree(),
      say: (text) => toast(text),
      ui,
      free: rideFree,
    });
    const rideSound = new RideSound(sfx);
    engine.onFrame((dt) => rideSound.update(dt, world.player.character, this.hud !== null && this.table === null && this.world.seated === null && !this.away));
    this.idle = new IdleWatch({
      showWarning: (at) => {
        this.idleWarning?.close();
        this.idleWarning = showIdleWarning({ root: this.ui, at, atTable: this.table !== null });
        if (!this.sfx.muted) this.sfx.play('ui-switch', { volume: 0.7 });
      },
      hideWarning: () => {
        this.idleWarning?.close();
        this.idleWarning = null;
      },
      idle: () => void this.goAway(),
      // Straight to the sockets: a table session's own send() would toast while it reconnects.
      here: () => (this.link?.send({ t: 'here' }) ?? true) && (this.table?.session.socket.send({ t: 'here' }) ?? true),
    });
    // v6 dine6: sips and bites (Q), what they do for you, the empty taken away
    this.diner = new Diner({
      ui,
      camera: engine.camera,
      character: world.player.character,
      look: () => session.profile?.look ?? null,
      drop: () => void this.bar?.drop(),
      onFloor: () => this.hud !== null && this.table === null && this.world.seated === null,
      waiters: world.life.waiters,
      sound: sfx,
    });
    engine.onFrame((dt) => this.diner.update(dt));
  }

  async start(saved: Promise<Profile | null>): Promise<void> {
    this.world.player.setEnabled(false);
    let profile: Profile | null;
    try {
      profile = await saved;
    } catch {
      // still logged in, only the casino didn't answer
      return this.halt("The casino isn't answering", "You're still logged in here. Check your connection and try again in a moment.", 'Try again');
    }
    const back = takeSpot();
    if (profile) {
      session.set(profile);
      if (back && !isNewPlayer(profile)) {
        // the floor may have forgotten us: the first position we send says where we stand
        this.world.player.teleport(back.x, back.z, back.yaw);
        this.comingBack = true;
      }
      this.connectFloor();
      // a new player who reloads half way through picking a look carries on picking it
      if (isNewPlayer(profile)) this.onboard();
      else if (back) this.carryOn(back);
      else this.showMenu();
      return;
    }
    this.showLogin();
  }

  // --- the picture coming back (app/picture.ts) ------------------------------------------------

  /** Where you are, for the page that loads next; null in the menu, where it lands anyway. */
  spot(): Spot | null {
    if (!this.hud || this.away || this.stopped) return null;
    const { x, z, yaw } = this.world.player.state();
    return { x, z, yaw, ...(this.table ? { table: { station: this.table.station.id, choice: this.table.choice } } : {}) };
  }

  /** The page loaded itself again: straight back onto the floor, and to the table you were at. */
  private carryOn(back: Spot): void {
    this.enterFloor();
    const station = back.table && this.world.stations.find((s) => s.id === back.table!.station);
    if (!station) return;
    this.backTo = { station: station.id, choice: back.table!.choice };
    this.world.enter(station);
  }

  /** It was taken away again and again: nothing more happens until the player says so. */
  pictureLost(): void {
    this.halt('The picture keeps stopping', "This device keeps taking the casino's graphics away, usually because it is short of memory. Close some other apps or tabs, then try again. Your chips are safe.", 'Try again');
  }

  // --- login and the menu --------------------------------------------------------------------

  private showLogin(): void {
    const login = mountLogin({
      root: this.ui,
      api,
      session,
      sfx: this.sfx,
      backdrop: () => this.pass(),
      onDone: (profile) => {
        this.connectFloor();
        // A new player picks their look first and goes straight onto the floor; everyone else
        // gets the menu (first, then close the login, so the backdrop pass keeps running).
        if (isNewPlayer(profile)) this.onboard();
        else this.showMenu();
        login.close();
      },
    });
  }

  /** A new player's first stop: "Pick your look", step by step, then onto the floor. */
  private onboard(): void {
    this.world.player.setEnabled(false);
    openOnboarding({ root: this.ui, api, session, engine: this.engine, characters: this.world.characterFactory, sfx: this.sfx, onDone: () => this.enterFloor() });
  }

  private showMenu(): void {
    this.world.player.setEnabled(false);
    const menu = mountMenu({
      root: this.ui,
      session,
      sfx: this.sfx,
      backdrop: () => this.pass(),
      onEnter: () => {
        this.menu = null;
        menu.close();
        this.enterFloor();
      },
      onGame: (spot) => {
        this.menu = null;
        menu.close();
        this.enterFloor();
        this.world.map.goToGame(spot);
      },
      onCharacter: () => {
        this.menu = null;
        menu.close();
        openEditor({ root: this.ui, api, session, engine: this.engine, characters: this.world.characterFactory, sfx: this.sfx, onClose: () => this.showMenu() });
      },
      onProfile: () => openProfile({ root: this.ui, api, session, onClose: () => menu.focus(), onDeleted: () => this.accountGone() }),
      onSettings: () => openSettings({ root: this.ui, sfx: this.sfx, quality: this.engine.quality, onClose: () => menu.focus() }),
      onLogout: () => {
        this.menu = null;
        this.disconnectFloor();
        api.forgetToken();
        session.clear();
        this.showLogin();
        menu.close();
      },
    });
    menu.setOnline(this.link?.onlineCount ?? null);
    this.menu = menu;
  }

  /** 2.1: the guests and the rest of what comes in once the floor is up (once; world.dress). */
  private dressFloor(): void {
    if (this.dressed) return;
    this.dressed = true;
    void this.world.dress().catch((err) => console.warn('the guests stayed home', err));
    // 2.2.5: the boutique's, the valet's and the editor's rooms, so none of them stands still when it opens
    void warmRooms({
      renderer: this.engine.renderer,
      scene: this.engine.scene,
      characters: this.world.characterFactory,
      wardrobe: this.world.wardrobe,
      cars: this.cars.mats,
      look: session.profile?.look ?? DEFAULT_LOOK,
    })
      .catch((err) => console.warn('the rooms are made ready as they open', err))
      // (a phone has less room for what may never be looked at)
      .then(() => (isMobile() || sparing() ? undefined : this.world.city.ahead()));
  }
  private dressed = false;

  /**
   * The slow pass across the floor behind login and the menu. Screens call it when they mount and
   * the returned stop when they close; counting users lets login hand over to the menu without a
   * cut.
   */
  private pass(): () => void {
    this.passUsers++;
    // (what the floor's boot didn't wait for: there before you walk in)
    setTimeout(() => this.dressFloor(), 900);
    if (!this.passOff) {
      const plan = this.world.plan;
      const cx = (plan.pit.x0 + plan.pit.x1) / 2;
      const cz = (plan.pit.z0 + plan.pit.z1) / 2;
      // up in the raised ceiling, clear of the ledge round it
      const rx = Math.min(10.5, (plan.pit.x1 - plan.pit.x0) / 2 - 1.7);
      const rz = Math.min(8.5, (plan.pit.z1 - plan.pit.z0) / 2 - 1.7);
      const cam = this.engine.camera;
      const target = new THREE.Vector3(cx, 1.1, cz);
      let a = Math.PI * 0.35;
      this.passOff = this.engine.onFrame((dt) => {
        a += dt * 0.035;
        cam.position.set(cx + Math.sin(a) * rx, 4.6 + Math.sin(a * 0.7) * 0.5, cz + Math.cos(a) * rz);
        cam.lookAt(target);
      });
    }
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      if (--this.passUsers === 0) {
        this.passOff?.();
        this.passOff = null;
      }
    };
  }

  // --- the floor ------------------------------------------------------------------------------

  private connectFloor(): void {
    if (this.link) return;
    // The idle clock runs while the floor is connected (started first: see app/idle.ts).
    this.idle.start();
    const link = new FloorLink();
    this.link = link;
    this.remotes = new RemotePlayers(link, this.engine.scene, {
      factory: this.world.characterFactory,
      seatOf: (station, slot) => this.seatOf(station, slot),
      // a stool, a sofa: sitting anywhere (world/life/)
      seatFor: (id) => this.world.life.seatFor(id),
      // 2.2: on the floors to play on: where a game has them, and the water they swim in
      placeFor: (id) => this.world.city.play?.placed(id) ?? null,
      groundAt: (x, z) => this.world.city.groundAt(x, z),
      // nobody in a room you can't see into, or behind you, is drawn or animated; in a crowd the
      // nearest are, and everyone's shadow is one draw
      inView: (x, z, id) => this.world.canSee(x, z, id),
      eye: () => this.engine.camera.position,
      shadow: { geometry: this.world.characterFactory.blobGeometry, material: this.world.characterFactory.blob },
    });
    // Gestures show over whoever made them, you included (the server echoes yours back).
    this.world.useRemotes(this.remotes);
    // Chat, made with the socket so the floor's backlog is caught behind the menu; shown on the
    // floor. A floor line floats over whoever said it, you included.
    this.chat = createChat({
      root: this.ui,
      floor: link,
      character: (id) => (id === link.you?.id ? this.world.player.character : this.remotes?.character(id)),
      onFrame: (fn) => this.engine.onFrame(fn),
      camera: this.engine.camera,
      sfx: this.sfx,
    });
    // Big wins are announced to people out on the floor, never to the winner at their table.
    this.lifeOff = this.life.connect(link, { onFloor: () => this.hud !== null && this.table === null && this.world.seated === null });
    link.on('emote', (id, e) => void this.world.showEmote(id === link.you?.id ? 'me' : id, e));
    link.subscribe((m) => this.cars.hear(m)); // v6 cars6: cars called round to the valet's curb
    // v6 cars6: the cars you own, for your garage (the profile lists them once it carries owned)
    void shopApi.shop().then((r) => {
      const p = session.profile;
      const cars = r.owned.map((o) => o.item).filter((id) => carItem(id) && !p?.owned?.includes(id));
      if (p && cars.length) session.set({ ...p, owned: [...(p.owned ?? []), ...cars] });
    }, () => {});
    // v6 emotes6: an emote bought or earned while you're on the floor is yours at once: in the
    // profile (the wheel reads it there next time) and unlocked on a wheel that's up now
    link.on('owned', (emotes) => {
      const p = session.profile;
      if (p) session.set({ ...p, owned: [...new Set([...(p.owned ?? []), ...emotes])] });
      this.emotes?.grant(emotes);
    });
    // v6 fx6: the shop's effects and the lobby's statues, for everyone on the floor (world/fx/)
    this.world.useFx({ self: () => link.you?.id ?? null, marquee: this.life.marquee, tally: this.life.tally });
    link.on('fx', (ev) => this.world.playFx(ev));
    link.on('fxs', (list) => this.world.syncFx(list));
    link.on('statues', (list) => void this.world.setStatues(list));
    link.on('hello', (you, first) => {
      // A tab that takes over from another one carries on where that one stood. Coming back from
      // away, the floor forgot us; the first position we send puts us back where we stand.
      if (first && !this.table && !this.comingBack) {
        const yaw = byteToYaw(you.r);
        const others = [...link.players.values()].map((p) => ({ x: (p.last?.x ?? p.info.x) / 100, z: (p.last?.z ?? p.info.z) / 100 }));
        const p = aside({ x: you.x / 100, z: you.z / 100 }, yaw, others, (q, r) => this.world.collider.resolve(q, r));
        this.world.player.teleport(p.x, p.z, yaw);
      }
      this.comingBack = false;
    });
    link.on('online', (n) => {
      this.hud?.setOnline(n);
      this.menu?.setOnline(n);
    });
    link.on('state', (_s, code) => {
      if (this.endsSession(code)) return;
      // turned away at the door (the casino is full, or this network has too many players in it):
      // the socket won't try again on its own, so say so instead of walking about unseen
      if (code === CLOSE.FORBIDDEN && this.link === link) this.turnedAway();
    });
    // v6 feats6: a feat of yours the floor heard of before any table said (earned as you left)
    link.subscribe((m) => m.t === 'feat' && this.feats?.floorFeat(m));
    // Kept through away and back, with whatever is paid for and on its way.
    this.bar ??= new Bar({
      session,
      api: { order: shopApi.order, saveLook: api.saveLook },
      seated: () => this.table !== null || this.world.seated !== null,
      onSit: (fn) => this.world.onEnter(() => fn()),
    });
    this.world.useBar(this.bar);
    // The floor's life: seats arbitrated on this socket, orders made by the bartender and brought
    // by the waiters, and the staff's greetings by name.
    this.world.life.useLink(link);
    this.world.useFloor(link); // v6 city6: the elevator and the server's moves
    this.world.city.leaveTable = () => void this.leaveTable(); // v6 city6: a move while at a table
    this.law.useLink(link); // v6 law6
    this.v7?.useLink(link); // v7
    this.world.life.useBar(this.bar);
    this.invites = this.inviteHub(link); // v6 invite6
    this.world.life.useApp({
      name: () => session.profile?.name ?? null,
      openBarMenu: () => this.openBarMenu(),
      openShop: (item) => this.openShop(item),
      holdItem: (id) => this.world.holdItem(id),
      atTable: () => this.table !== null || this.world.seated !== null,
    });
    // v6 celebs6: a celebrity's tip and a gift box land in the balance; their notices show while you walk the floor
    this.world.life.celebs.useApp({ money: (m) => session.balance(m, m.amount), sfx: this.sfx, onFloor: () => this.hud !== null && this.table === null && this.world.seated === null && overlayCount() === 0, snapper: this.engine });
    // v6 bank6: money from other players, told on the floor (ui/bank/notices.ts)
    this.bankOff = bankNotices({ link, inbox: () => bankApi.bank().then((s) => s.inbox), me: api.me, setProfile: (p) => session.set(p), say: (t) => toast(t, 'info', 6000), sfx: this.sfx });
  }

  /**
   * Off the floor. Going away keeps the bar (`keepBar`): drinks paid for are still owed, and a
   * bar menu left open behind the away screen still orders from it after Come back.
   */
  private disconnectFloor(keepBar = false): void {
    this.idle.stop();
    this.world.life.celebs.useApp(null); // v6 celebs6
    this.bankOff?.(); // v6 bank6
    this.bankOff = null;
    this.world.life.useApp(null);
    this.world.life.useBar(null);
    this.world.life.useLink(null);
    this.world.useFloor(null); // v6 city6
    this.law.useLink(null); // v6 law6
    this.v7?.useLink(null); // v7
    this.world.useBar(null);
    if (!keepBar) {
      this.bar?.dispose();
      this.bar = null;
    }
    this.lifeOff?.();
    this.lifeOff = null;
    this.invites?.dispose(); // v6 invite6
    this.invites = null;
    this.chat?.dispose();
    this.chat = null;
    this.world.useRemotes(null);
    this.remotes?.dispose();
    this.remotes = null;
    this.link?.close();
    this.link = null;
  }

  /**
   * Where someone sitting at a station is drawn. At the table you're at (from pressing E) nobody
   * is: presence knows the table but not the chair, so a guessed chair could be yours and stand
   * in front of the camera, and the table view already shows everyone at their real seats.
   */
  private seatOf(stationId: string, slot: number): SeatPose | null {
    if (this.world.seated?.id === stationId) return null;
    const key = `${stationId}:${slot}`;
    let pose = this.seatCache.get(key);
    if (pose === undefined) {
      const st = this.world.stations.find((s) => s.id === stationId);
      pose = st ? seatWorld(st, slot) : null;
      this.seatCache.set(key, pose);
    }
    return pose;
  }

  private enterFloor(): void {
    // Nobody walks in as the default suit: an account still in it gets a look of its own (saved).
    ensureOwnLook({ api, session });
    // A new player's first time out here: four coach marks (ui/menu/guide.ts), waiting behind any sheet and at tables.
    startGuide({ root: this.ui, session, free: () => this.table === null && this.world.seated === null });
    // Back in control on the floor, the world takes the mouse (this runs inside the Enter Casino
    // click, the gesture the browser wants for Pointer Lock).
    this.world.player.setEnabled(true);
    this.dressFloor();
    this.hud = mountHud({
      root: this.ui,
      session,
      sfx: this.sfx,
      onProfile: () => openProfile({ root: this.ui, api, session, onDeleted: () => this.accountGone() }),
      onMenu: () => void this.backToMenu(),
      onBreak: () => void this.takeBreak(), // v6.1 casino61: the play reminder
      onOnline: () => this.v7?.openOnline(), // v7
    });
    this.hud.setOnline(this.link?.onlineCount ?? null);
    const hud = this.hud;
    // Every action goes through the HUD's tool list (ui/hud/tools.ts): the few most used in the
    // bar, all of them in More and the palette. (The map's button comes from the world itself.)
    // v6 emotes6: the wheel shows what you own; a locked one opens the boutique at it
    this.emotes = mountEmotes({ root: this.ui, send: (e) => void this.link?.emote(e), owned: () => session.profile?.owned, shop: (e) => this.openShop(e) });
    hud.addTool({ id: 'emotes', button: socialButton('emotes', `Emotes (${keyLabel('emotes')})`, () => this.emotes?.toggle()), label: 'Emotes', group: 'play', order: 20, key: 'emotes', primary: true, rank: 1, keywords: 'wave dance cheer clap griddy' });
    // v6 stats6: at a table, the leaderboards open on its game's boards
    const boards = () => openLeaderboard({ root: this.ui, api: socialApi, ...(this.table ? { game: this.table.station.game } : {}) });
    hud.addTool({ id: 'boards', button: socialButton('leaderboard', 'Leaderboards', boards), label: 'Leaderboards', group: 'social', order: 20, keywords: 'ranks richest top stats best' });
    hud.addTool({ id: 'boutique', button: shopButton('boutique', 'Boutique', () => this.openShop()), label: 'Boutique', group: 'shop', order: 10, keywords: 'shop buy chains watches clothes rides emotes cars' });
    hud.addTool({ id: 'effects', button: shopButton('effects', 'Effects', () => this.openEffects()), label: 'Effects', group: 'shop', order: 20, keywords: 'confetti fireworks spotlight champagne' }); // v6 shop6
    hud.addTool({ id: 'bar', button: shopButton('bar', 'Bar', () => this.openBarMenu()), label: 'Bar', group: 'shop', order: 30, keywords: 'drinks food order cocktails waiter' });
    // v6 celebs6: the daily bonus (its button, and its sheet on arrival while today's is waiting)
    const slot = document.createElement('div');
    this.daily = mountDaily({ root: this.ui, bar: slot, api: dailyApi, money: (m) => session.balance(m, m.amount), sfx: this.sfx });
    const gift = slot.querySelector<HTMLButtonElement>('.daily-btn');
    if (gift) hud.addTool({ id: 'daily', button: gift, label: 'Daily bonus', group: 'shop', order: 40, keywords: 'gift streak claim reward' });
    // v6 feats6: the achievements, their cup in More and your title under your name
    this.feats?.dispose();
    this.feats = mountFeats({ root: this.ui, session, sfx: this.sfx, game: () => this.table?.station.game ?? null });
    hud.addTool({ id: 'feats', button: this.feats.button, label: 'Achievements', group: 'play', order: 30, key: 'feats', keywords: 'challenges titles rewards trophy' });
    this.feats.useHud(this.hud.root);
    // v8: photo mode, from More as well as P, so a phone has it too (on foot on the floor only)
    const photo = document.createElement('button');
    photo.type = 'button';
    photo.className = 'hud-btn';
    photo.setAttribute('aria-label', `Photo mode (${keyLabel('photo')})`);
    photo.append(icon('camera'));
    photo.addEventListener('click', () => requestAnimationFrame(() => this.world.photo.start() || toast('Photo mode is for when you are on your feet on the floor')));
    hud.addTool({ id: 'photo', button: photo, label: 'Photo mode', group: 'play', order: 40, key: 'photo', keywords: 'camera picture screenshot selfie snap png' });
    // the palette finds the rooms and the games as well: a room opens the Floor Directory there, a game shows the way
    hud.addCommands(() => [...floorCommands(this.world), ...(this.table ? [{ id: 'leave-table', label: 'Leave the table', hint: 'Esc', group: 'Action', keywords: 'stand up cash out exit', run: () => this.escape() }] : [])]);
    installCheck(); // v6 bot6: the Quick check, when a table or the API says one is waiting
    this.chat?.setVisible(true);
  }

  /** v6.1 casino61: the play reminder's Take a break: up from any table (chips cash out as ever). */
  private async takeBreak(): Promise<void> {
    if (this.table) await this.leaveTable();
    else if (closeTableFlows() || this.world.seated) await this.world.exitTable();
  }

  private async backToMenu(): Promise<void> {
    if (!this.hud) return;
    if (this.table) await this.leaveTable();
    this.emotes?.dispose();
    this.emotes = null;
    this.daily?.dispose(); // v6 celebs6
    this.daily = null;
    this.feats?.dispose(); // v6 feats6
    this.feats = null;
    this.chat?.setVisible(false);
    this.hud?.close();
    this.hud = null;
    this.showMenu();
  }

  /**
   * The boutique, from the HUD for now (a storefront and shopkeeper on the floor later); `item`
   * opens it at that piece. On the floor only: it borrows the camera a table would be using.
   */
  openShop(item?: string): void {
    if (!this.hud) return;
    if (this.table || this.world.seated) {
      toast('Stand up from the table to go to the boutique.');
      return;
    }
    this.world.player.setEnabled(false);
    openShop({
      root: this.ui,
      api: { shop: shopApi.shop, buy: shopApi.buy, fx: shopApi.fx, saveLook: api.saveLook },
      session,
      engine: this.engine,
      characters: this.world.characterFactory,
      sfx: this.sfx,
      item,
      // v6 shop6: what's playing on the floor and where you stand, for the effects
      floor: this.link,
      where: () => this.whereOnFloor(),
      onClose: () => this.world.player.setEnabled(true),
    });
  }

  /** v6 cars6: the valet's panel (E at the podium out front): buy cars, have one brought round. */
  openValet(car?: string): void {
    if (!this.hud) return;
    if (this.table || this.world.seated) return;
    this.world.player.setEnabled(false);
    openValet({
      root: this.ui,
      api: { shop: shopApi.shop, buy: shopApi.buy, valet: carsApi.valet, newOp: shopApi.newOp },
      session,
      engine: this.engine,
      mats: this.cars.mats,
      sfx: this.sfx,
      car,
      atCurb: () => this.cars.valet.mine(),
      onCall: (c) => c && this.cars.valet.hear(c),
      onClose: () => this.world.player.setEnabled(true),
    });
  }

  // v6 shop6: effects bought from the HUD, anywhere on the floor (ui/shop/effects.ts)
  openEffects(): void {
    if (!this.hud) return;
    const walking = this.table === null && this.world.seated === null;
    if (walking) this.world.player.setEnabled(false);
    openEffects({
      root: this.ui,
      api: { fx: shopApi.fx },
      session,
      floor: this.link,
      where: () => this.whereOnFloor(),
      sfx: this.sfx,
      openBoutique: walking ? () => this.openShop('fx-confetti') : undefined,
      onClose: () => walking && this.world.player.setEnabled(true),
    });
  }

  /** v6 shop6: where you stand (metres) while the floor socket is up; effects play there. */
  private whereOnFloor(): { x: number; z: number } | null {
    if (!this.link?.you) return null;
    const p = this.world.player.position;
    return { x: p.x, z: p.z };
  }

  /** The bar's menu, from the HUD for now (a waiter's, later). */
  openBarMenu(): void {
    if (!this.bar) return;
    const walking = this.table === null && this.world.seated === null;
    if (walking) this.world.player.setEnabled(false);
    openBarMenu({ root: this.ui, bar: this.bar, session, sfx: this.sfx, onClose: () => walking && this.world.player.setEnabled(true) });
  }

  private openCashier(): void {
    this.world.player.setEnabled(false);
    // the banker at the window answers what the bank does: a top-up counted out, a refusal
    const life = this.world.life;
    const takeLoan = () =>
      api.takeLoan().then(
        (r) => {
          life.bank({ kind: 'loan', amount: r.loan.amount });
          return r;
        },
        (err: unknown) => {
          life.bank({ kind: 'refused' });
          throw err;
        },
      );
    openBank({
      root: this.ui,
      api: { me: api.me, takeLoan },
      session,
      sfx: this.sfx,
      onClose: () => {
        this.world.player.setEnabled(true);
        life.leftBank();
      },
    });
  }

  // --- tables ---------------------------------------------------------------------------------

  private async sitDown(station: WorldStation): Promise<void> {
    // the table's view, when it isn't here yet, comes while the limits are picked (games/index.ts)
    const view = loadView(station.game).catch(() => {});
    // v6 law6: the jail's tables go straight to a solo table, and only for inmates
    const jailed = this.law.tableChoice(station);
    if (jailed === 'refuse') {
      await this.world.exitTable();
      return;
    }
    // v6 invite6: an invite being joined sits straight down at its table
    // the table you had when the picture went, held for you (app/picture.ts)
    const kept = this.backTo?.station === station.id ? this.backTo.choice : null;
    this.backTo = null;
    const choice = jailed ?? this.invites?.claim(station) ?? kept ?? await (station.id === HOME_POKER ? this.homeTable(station) : openTableFlow({
      game: station.game,
      variant: station.variant,
      floor: this.link,
      root: this.ui,
      // the high limit salon's tables open at high limits
      prefer: station.tier === 'high' ? HIGH_TIER : undefined,
      // v7.2: the High Limit Salon's tables take custom limits to $1 trillion (the server checks you're there)
      salon: station.id.startsWith('vip-'),
    }));
    if (!choice) {
      await this.world.exitTable();
      return;
    }
    // loaded behind the login long before anyone gets here; a failure still opens the table
    await Promise.all([loadCards().catch(() => {}), view]);
    this.openTable(station, choice);
  }

  /** 2.2: an apartment's card table: the game going on there, or the blinds for a new one. */
  private async homeTable(station: WorldStation): Promise<TableChoice | null> {
    const at = (r: HomeTableResponse): TableChoice | null => (r.tableId ? { kind: 'lobby', tableId: r.tableId, pin: r.pin } : null);
    try {
      const on = await api.homeTable();
      const game = at(on);
      if (game) {
        const n = on.lobby?.players ?? 0;
        if (n) toast(`You pull up a chair: ${n === 1 ? 'one player is' : `${n} players are`} at the table.`);
        return game;
      }
    } catch (err) {
      toast(err instanceof Error && err.message ? err.message : 'The table isn’t ready. Try again in a moment.', 'err');
      return null;
    }
    return openTableFlow({
      game: station.game,
      variant: station.variant,
      root: this.ui,
      home: async (limits, bots) => {
        const made = at(await api.homeTable({ limits, bots }));
        if (!made) throw new Error('no table');
        return made;
      },
    });
  }

  private openTable(station: WorldStation, choice: TableChoice): void {
    const me = session.profile!;
    // Declared before the panel so the panel's callbacks can reach the session once it exists.
    let table: TableSession | null = null;
    // Messages from a table already left (its socket lingers a moment) change nothing here.
    const current = () => table !== null && this.table?.session === table;
    /** The newest seat message's chips, waiting for the table to show the round behind them. */
    let chips: { stack: number | null; escrow: number } | null = null;
    const party =
      choice.kind === 'lobby'
        ? new PartyPanel({
            me: me.id,
            game: station.game,
            send: (m) => table?.send(m),
            leave: () => void this.leaveTable(),
            sit: () => void table?.promptBuyIn(),
            root: this.ui,
            invites: this.invites, // v6 invite6
          })
        : null;
    const module = party ? withParty(GAMES[station.game], party) : GAMES[station.game];
    const stage = new TableStage(this.engine, station.anchor);
    stage.setRest(GAMES[station.game].playPose(station.variant, null));
    // the table's dealer moves as the view deals, sweeps and pays (machines have none)
    stage.dealer = (g) => void this.world.dealerGesture(station.id, g);
    table = new TableSession(
      { ...choice, game: station.game, variant: station.variant, station: station.id },
      module,
      stage,
      this.ui,
      this.sfx,
      (fn) => this.engine.onFrame(fn),
      (code) => this.tableClosed(table!, code),
      {
        onLeave: () => current() && void this.leaveTable(),
        onTable: (snap) => {
          if (!current()) return;
          // A reconnect sends only the snapshot: it says whether you're seated and with what.
          const seated = snap.you.status !== 'watching';
          this.table!.seated = seated;
          chips = null;
          this.hud?.setTableChips(seated ? snap.you.stack : null);
          this.poseForSeat(snap.you.seat);
        },
        onSeat: (m) => {
          if (!current()) return;
          const seated = m.status !== 'watching';
          this.table!.seated = seated;
          // The stack a round leaves arrives as the round starts to play out (a wheel still
          // turning, cards still to come): the HUD shows it once the table has.
          chips = { stack: seated ? m.stack : null, escrow: m.escrow };
          table!.afterShown(() => {
            if (!current() || !chips) return;
            this.hud?.setTableChips(chips.stack, chips.escrow);
            chips = null;
          });
          if (seated) this.poseForSeat(m.seat);
        },
        onMembers: (list) => {
          if (current()) this.companyList = list;
          if (current()) this.seatCompany();
        },
        onChat: (m) => current() && this.chat?.tableMessage(m),
        // v6 feats6: earned here; shown once the round behind it has played out
        onFeat: (m) => this.feats?.tableFeat(m, current() ? (fn) => table!.afterShown(fn) : undefined),
      },
    );
    // 2.0: the others at this table, on their stools
    const company = new TableCompany({
      factory: this.world.characterFactory,
      parent: this.engine.scene,
      seatOf: (seat) => seatWorld(station, seat),
      eye: () => this.engine.camera.position,
      board: () => table.stage.fit.keyPoints(),
    });
    this.company?.dispose();
    this.company = company;
    this.table = { station, session: table, party, choice, seated: false, posed: null };
    // A lobby table has a chat room of its own (members only); a solo table doesn't.
    const socket = table.socket;
    this.chat?.setTable(choice.kind === 'lobby' ? { say: (text) => socket.send({ t: 'say', text }) } : null);
  }

  /** 2.0: everyone at your table but you, on the stool they play from. */
  private seatCompany(): void {
    const me = session.profile?.id;
    const seated = this.companyList.filter((m) => m.accountId !== me && m.seat !== null && m.status === 'seated');
    const own = this.table?.session.view?.company?.();
    this.company?.set(
      own
        ? own.map((c) => {
            const m = seated.find((x) => x.seat === c.seat);
            return { id: m?.accountId ?? -1000 - c.seat, name: c.name, look: m?.look ?? lookOf(c.name), seat: c.chair };
          })
        : seated.map((m) => ({ id: m.accountId, name: m.name, look: m.look, seat: m.seat! })),
    );
  }

  /**
   * Games whose seats look at different parts of the table (craps' two ends, baccarat's and Three
   * Card Poker's arcs) move the camera to your seat once the table says which it is.
   */
  private poseForSeat(seat: number | null): void {
    const open = this.table;
    if (!open || seat === null || open.posed === seat) return;
    open.posed = seat;
    const { game, variant } = open.station;
    const pose = GAMES[game].playPose(variant, seat);
    open.session.stage.setRest(pose);
    if (!samePose(pose, GAMES[game].playPose(variant, null))) this.world.aim(seat);
  }

  /** Esc at a table: leave, after a word if you have chips down. */
  escape(): void {
    const open = this.table;
    if (!open) {
      void this.world.exitTable();
      return;
    }
    if (!open.seated) {
      void this.leaveTable();
      return;
    }
    const stay = button('Stay', () => m.close(), { cls: 'ghost' });
    const m = modal(
      'Leave the table?',
      ['Your chips go back to your balance. Anything still in play is settled first: undealt bets come back, hands in progress are stood or folded.'],
      [
        button('Leave', () => {
          m.close();
          void this.leaveTable();
        }, { cls: 'primary' }),
        stay,
      ],
      () => m.close(),
    );
    // Space deals or rolls at every table; a reflex press here must not stand you up.
    stay.focus();
  }

  private async leaveTable(): Promise<void> {
    const open = this.table;
    if (!open) return;
    this.table = null;
    // The session closes itself (and its stage) once the leave has gone out.
    open.session.leave();
    open.party?.dispose();
    this.company?.set([]);
    this.chat?.setTable(null);
    this.hud?.setTableChips(null);
    void this.refreshProfile();
    await this.world.exitTable();
  }

  /**
   * The cash-out's balance message can land after the table's socket has closed (it waits on D1,
   * and on any bets still in play), so ask for the profile until the chips have come home.
   */
  private async refreshProfile(): Promise<void> {
    // A dropped seat keeps its chips through the two-minute grace period, so keep asking that long;
    // a newer call takes over from an older one.
    const run = ++this.refreshRun;
    for (const wait of [800, 2500, 6000, 15_000, 30_000, 30_000, 30_000, 30_000, 30_000]) {
      await new Promise((r) => setTimeout(r, wait));
      if (run !== this.refreshRun || this.stopped) return;
      try {
        const p = await api.me();
        session.set(p);
        if (p.inPlay === 0) return;
      } catch {
        return;
      }
    }
  }

  private tableClosed(closed: TableSession, code?: number): void {
    const open = this.table;
    if (!open || open.session !== closed) return;
    if (this.endsSession(code)) return;
    // 1.3: stood up by the escort to jail (or out of it): the table first shows what it was showing
    if (code === CLOSE.FORBIDDEN && this.law.escorted) {
      closed.afterShown(() => this.table?.session === closed && void this.leaveTable());
      return;
    }
    this.table = null;
    open.session.close();
    open.party?.dispose();
    this.company?.set([]);
    this.chat?.setTable(null);
    this.hud?.setTableChips(null);
    void this.refreshProfile();
    toast(code === CLOSE.FORBIDDEN ? "You can't join that table." : code === CLOSE.NOT_FOUND ? 'That table has closed.' : 'Lost the table.', 'err');
    void this.world.exitTable();
  }

  // --- v6 invite6: invites ----------------------------------------------------------------------

  /** The invite hub over this floor link: what it needs to know and do on the floor. */
  private inviteHub(link: FloorLink): InviteHub {
    return new InviteHub({
      floor: link,
      root: this.ui,
      stations: this.world.stations,
      collider: this.world.collider,
      where: () => (link.you ? { x: this.world.player.position.x, z: this.world.player.position.z } : null),
      onFloor: () => this.hud !== null && !this.away && !this.stopped,
      covered: () => overlayCount() > 0,
      atTable: () => {
        const open = this.table;
        if (open) return { tableId: open.session.target.kind === 'lobby' ? (open.session.target.tableId ?? null) : null, seated: open.seated, game: open.station.game };
        const at = this.world.seated;
        return at ? { tableId: null, seated: false, game: at.game } : null;
      },
      standUp: async () => {
        if (this.table) await this.leaveTable();
        else if (closeTableFlows() || this.world.seated) await this.world.exitTable();
        this.world.life.seating.stand({ walk: true });
      },
      hold: (on) => {
        if (!this.table && !this.world.seated) this.world.player.setEnabled(!on);
      },
      sitAt: (station, x, z, heading) => {
        this.world.player.teleport(x, z, heading);
        this.world.enter(station);
      },
      sfx: this.sfx,
    });
  }

  // --- the ways a whole session ends ------------------------------------------------------------

  /**
   * A close that ends the session rather than one table: this name opened in another tab, or the
   * login ran out. (A new version of the game reloads the page from the socket itself.) True if
   * it was one.
   */
  private endsSession(code?: number): boolean {
    if (code === CLOSE.REPLACED) {
      this.halt('Opened in another tab', 'The casino is open in another tab or window with this name. Only one can play at a time.');
    } else if (code === CLOSE.UNAUTHORIZED && api.deletingAccount()) {
      // The floor hears of a deleted account before this page gets its answer.
      this.accountGone();
    } else if (code === CLOSE.UNAUTHORIZED) {
      api.forgetToken();
      this.halt('Log in again', 'Your session ended.');
    } else if (code === CLOSE.IDLE) {
      // The floor or the table let us go first (a page that slept through its own clock).
      void this.goAway();
    } else {
      return false;
    }
    return true;
  }

  private accountGone(): void {
    api.forgetAccount();
    this.halt('Your account is deleted', 'Its money, history and everything you bought are gone, and the name is free again.', 'Close');
  }

  private halt(title: string, text: string, label = 'Reload'): void {
    if (this.stopped) return;
    this.stopped = true;
    this.away?.close();
    this.away = null;
    this.table?.session.close();
    this.emotes?.dispose();
    this.emotes = null;
    this.feats?.dispose(); // v6 feats6
    this.feats = null;
    this.disconnectFloor();
    this.world.player.setEnabled(false);
    const m = modal(title, [text], [button(label, () => location.reload(), { cls: 'primary' })]);
    m.root.parentElement?.classList.add('halt'); // over a sheet that happens to be open
  }

  /** The floor refused this connection: say why, and try again when asked. */
  private turnedAway(): void {
    if (this.stopped || this.away) return;
    const walking = this.table === null && this.world.seated === null;
    this.disconnectFloor(true);
    if (walking) this.world.player.setEnabled(false);
    const m = modal(
      'The casino is full',
      ['There are as many players inside as it holds right now (or as one network may bring in). Try again in a minute.'],
      [
        button(
          'Try again',
          () => {
            m.close();
            if (this.stopped || this.away) return;
            this.comingBack = true;
            this.connectFloor();
            this.chat?.setVisible(this.hud !== null);
            if (walking && this.hud) this.world.player.setEnabled(true);
          },
          { cls: 'primary' },
        ),
      ],
    );
  }

  // --- away (netsec: idle) ---------------------------------------------------------------------

  /**
   * Away too long (app/idle.ts, or the floor or a table said so first): stand up from any table
   * the normal way (bets in play settle, then the chips go home), leave the floor, and wait on the
   * away screen. Nothing reconnects until Come back.
   */
  private async goAway(): Promise<void> {
    if (this.away || this.stopped) return;
    const atTable = this.table !== null;
    // Walking about (nothing open over the floor), or at a table: standing up puts us on the floor.
    this.awayWalking = atTable || (this.hud !== null && this.world.seated === null && overlayCount() === 0);
    this.away = showAway({ root: this.ui, atTable, onBack: () => this.comeBack() });
    this.disconnectFloor(true);
    this.world.player.setEnabled(false);
    if (atTable) {
      await this.leaveTable();
      // Standing up gave the controls back once the camera was behind the player again.
      if (this.away) this.world.player.setEnabled(false);
    }
  }

  /** Come back: the floor again, standing where we were. Runs inside the click, so the floor may take the mouse. */
  private comeBack(): void {
    this.away = null;
    if (this.stopped) return;
    this.comingBack = true;
    this.connectFloor();
    this.chat?.setVisible(this.hud !== null);
    if (this.awayWalking && this.hud) this.world.player.setEnabled(true);
  }
}

function samePose(a: Pose, b: Pose): boolean {
  const d = (x: readonly number[], y: readonly number[]) => Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
  return d(a.position, b.position) < 0.01 && d(a.target, b.target) < 0.01;
}
