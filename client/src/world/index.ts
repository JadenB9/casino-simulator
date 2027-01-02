// The casino floor. createWorld() builds the room, the stations (each game module's model on
// its spot), the decor, signs and lights, and the player's own character with its controller and
// follow camera, then hands back the handles the rest of the client needs. See README.md.

import * as THREE from 'three';
import { firstUse } from '../render/slices.ts';
import { drawnBy } from '../render/ready.ts';
import { uploadPictures } from '../render/upload.ts';
import { wardrobe } from './people/wardrobe.ts';
import { isMobile, type Engine3D, type Quality } from '../render/engine3d.ts';
import { DEFAULT_LOOK, type Look } from '../../../shared/src/look.ts';
import { GAMES } from '../games/index.ts';
import type { CashierPoint, Station, World } from './contract.ts';
import { SPAWN, ceilingAt, planFloor, setVpMode, type FloorPlan } from './layout.ts';
import { loadLiteCars } from './cars/models.ts';
import { loadCarSheet } from './cars/materials.ts';
import { Mats, loadDetail, loadTextures, sharpenPictures } from './materials.ts';
import { Batch } from './batch.ts';
import { Collider } from './collision.ts';
import { collide } from './collide.ts';
import { Furniture } from './furniture.ts';
import { Mannequins } from './mannequins.ts';
import { Clocks } from './clocks.ts';
import { ShowCars } from './showcar.ts';
import { RoomVisibility } from './visibility.ts';
import type { Person } from './characters.ts';
import { MapOverlay, buildDirectories, type Destination, type MapPerson } from './wayfinding.ts';
import { PhotoMode } from './photo.ts';
import { Bulletin } from './bulletin.ts';
import { buildRoom } from './room.ts';
import { buildStations, seatWorld, type WorldStation } from './stations.ts';
import { buildDecor } from './decor.ts';
import { tickWater } from './decor-themes.ts';
import { LoungeScreens } from './lounge.ts';
import type { Cents } from '../../../shared/src/money.ts';
import { buildSigns, floorSigns, loadSignFonts, signGain, signProblems } from './signs.ts';
import { GlowMerge, Lighting, buildPools, tableStop } from './lighting.ts';
import { fixtures, type Fixture } from './light/fixtures.ts';
import { loadLight } from './light/load.ts';
import { captureRooms } from './light/reflections.ts';
import { giUniforms } from '../render/gi.ts';
import { TableLight } from './table-light.ts';
import { Grounding, floorShadows, stationShadows, wallStrips } from './grounding.ts';
import { Props } from './props.ts';
import { loadPieces } from './pieces.ts';
import { Characters, clad } from './characters.ts';
import { Player } from './player.ts';
import { Interact, type SpotProvider } from './interact.ts';
import { TouchControls } from './touch.ts';
import { StationLod } from './lod.ts';
import { Bloom, FLOOR_BLOOM, MACHINE_BLOOM, PixelRatio, STUDIO_BELOW, STUDIO_BLOOM, TABLE_BLOOM, UPRIGHT_BLOOM, type BloomLook } from './bloom.ts';
import type { MouseSettings } from './mouse.ts';
import { Emotes, OWN_BUBBLE_Y, BUBBLE_Y, type CharacterSource } from './emotes.ts';
import { Staff, measureSeats, type StaffGesture } from './npcs.ts';
import { lifePoints } from './life-points.ts';
import { FloorLife } from './life/index.ts';
import type { EmoteId } from '../../../shared/src/protocol.ts';
import type { GameId } from '../../../shared/src/engine.ts';
import type { Sfx } from '../audio/sfx.ts';
import { el } from '../ui/kit.ts';
import { City, type CityLink } from './city/index.ts'; // v6 city6
import { zoneMap } from './city/map.ts'; // v6 city6
import { zoneOf, type ZoneId } from '../../../shared/src/zones.ts';
import { FxPlayer, type Hanger } from './fx/index.ts';
import { marqueePlacement, type Marquee } from './marquee.ts';
import type { FxEvent, Statue } from '../../../shared/src/items.ts';
import './world.css';

/** Games that stand up on the wall: played facing them, not over a cloth. */
const UPRIGHT = new Set<GameId>(['bigsix', 'banditwheel']);

const tableLooks = new Map<string, BloomLook>();
/** The camera at a table in `room`: stopped down for the lamp, less where the room is dim. */
function tableLook(room: string): BloomLook {
  let l = tableLooks.get(room);
  if (!l) tableLooks.set(room, (l = { ...TABLE_BLOOM, exposure: TABLE_BLOOM.exposure! * tableStop(room) }));
  return l;
}

export type { WorldStation } from './stations.ts';

export { SPAWN };
export { lifePoints, type LifePoints, type Seatable, type Stand } from './life-points.ts';
export type { World } from './contract.ts';

export interface WorldOptions {
  /** The player's look and name (the name tag over your own head stays hidden). */
  look?: Look;
  name?: string;
  /** Defaults to the engine's quality. */
  quality?: Quality;
  /** Where DOM overlays (the "Press E" prompt) go. Defaults to #ui. */
  ui?: HTMLElement;
  /**
   * Esc while seated. Without a handler the world leaves the table itself; the app passes one
   * when leaving needs a confirmation (live bets), and calls exitTable() when it's done.
   */
  onEscape?: () => void;
  /** Loading progress, 0 to 1. */
  onProgress?: (k: number) => void;
  /**
   * A further say on whether a click on the floor may capture the mouse. The world already
   * refuses while seated, while the player is disabled and while a sheet or dialog holds the
   * keyboard (overlayCount), and lets go when any of those starts.
   */
  canCapture?: () => boolean;
  /** The slot islands, one variant each (dev previews); defaults to every slots variant twice. */
  slotVariants?: string[];
  /** The game's sounds, for the ones the floor makes itself (a clap's claps); none: silent. */
  sfx?: Sfx;
}

export interface FloorWorld extends World {
  stations: WorldStation[];
  /** v7: the walker itself (clicks, the camera's yaw, handing the controls to a car). */
  readonly walker: Player;
  characterFactory: Characters;
  plan: FloorPlan;
  onEnter(cb: (station: WorldStation) => void): () => void;
  /** Sit down at a station as if E were pressed there (the app's lobby list can use this). */
  enter(station: Station, seat?: number | null): void;
  /** At the table you're at, move the camera to this seat's view of it. */
  aim(seat: number): void;
  /** The station you're sitting at (from pressing E until you stand up), if any. */
  readonly seated: WorldStation | null;
  /** The station the player is standing at, if any. */
  readonly focus: WorldStation | null;
  /** Draw calls and triangles of the last frame (renderer.info, counted across the bloom passes). */
  /** 1.3: every sign and what is wrong with it, for the look script (e2e/signs-look.mjs). */
  signs(): ReturnType<typeof signProblems>;
  stats(): { calls: number; triangles: number; programs: number; pixelRatio: number };
  /** The far stand-ins and their draw-call budget (for the dev floor and the headless checks). */
  readonly lod: StationLod;
  /** Hold the glow (High's bloom) at nothing and give it back, for the checks that compare the two. */
  glow(on: boolean): void;
  /**
   * What the walker and the camera bump into. Something standing on the floor adds itself here, as
   * dealers in the open staff area do: `collider.post(x, z, 0.28, 1.9, { cam: false })`.
   */
  readonly collider: Collider;
  /** Place the player (dev views, respawn). */
  teleport(x: number, z: number, heading: number): void;
  quality: Quality;
  /** Mouse look: sensitivity (1 = default) and whether a click captures the mouse. Kept in localStorage. */
  readonly mouse: MouseSettings;
  setMouse(o: Partial<MouseSettings>): void;
  /** True while a click has captured the mouse for looking around. */
  readonly mouseCaptured: boolean;
  /** Let a captured mouse go (something is opening over the floor). */
  releaseMouse(): void;
  /**
   * Show an emote over a player: 'me' for your own character, or a floor id, found through the
   * source given to useRemotes(). False when that player has no character drawn. Your own, while
   * you sit at a table, shows at the foot of the view (your character is out of sight there).
   */
  showEmote(who: number | 'me', e: EmoteId): boolean;
  /** Where showEmote finds other players' characters (the app's RemotePlayers); null to forget. */
  useRemotes(source: CharacterSource | null): void;
  /**
   * Whether someone standing at (x, z) could be seen from the camera this frame: in a room being
   * drawn and in view (RemotePlayers' `inView`: nobody else is drawn or animated).
   */
  canSee(x: number, z: number, id?: number): boolean;
  /** The dealers, bartender and cashier (npcs.ts). */
  readonly staff: Staff;
  /** The floor's life (world/life/): sitting anywhere, waiters, the bartender, bankers, the shopkeeper. */
  readonly life: FloorLife;
  /**
   * A dealer's arm motion at a station ('deal' a card, 'sweep' the chips in, 'pay' a bet) for a
   * table view to call as it animates; false when that station has no dealer.
   */
  dealerGesture(stationId: string, g: StaffGesture): boolean;
  /**
   * A waiter hands over a paid bar order: it goes in your right hand, where everyone sees it. The
   * order's id (from the bar's onOrder), or an item id for your newest paid order of that item.
   */
  holdItem(id: string): void;
  /** Put down what you're holding. */
  dropHeld(): void;
  /** Where holdItem and dropHeld go (the app's bar, ui/shop/bar.ts); null to forget. */
  useBar(bar: { hold(id: string): unknown; drop(): unknown } | null): void;
  /**
   * The room the camera is in, and the rooms being drawn (the rest can't be seen from here).
   * `showAll(true)` draws every room until `showAll(false)` (the headless checks, captures).
   */
  readonly rooms: { readonly current: string; readonly visible: ReadonlySet<string>; showAll(on: boolean): void };
  /** The casino map (the HUD's map button, or N). */
  readonly map: MapOverlay;
  /** v8: photo mode (P on the floor): the UI hidden, the camera round you, a PNG saved. */
  readonly photo: PhotoMode;
  /** v8: the line on the floor to somewhere in the casino; false when there's no way (or you're not in it). */
  showWay(to: Destination): boolean;
  /** The procedural furniture: every table's chairs and stools, the lounges' chairs, and the rest. */
  readonly furniture: Furniture;
  /**
   * v6 city6: the elevators, the ground floor and the roof (city/). `zone` is where you are;
   * only it is drawn.
   */
  readonly city: City;
  readonly zone: ZoneId;
  /** v6 city6: the floor socket, for the elevator and the server's moves (`tp`); null to forget. */
  useFloor(link: CityLink | null): void;
  /** v6 city6: more "Press E" spots (the valet, the jail's desk); the returned function takes them back. */
  spots(fn: SpotProvider): () => void;
  /**
   * An effect bought in the shop (the floor's `fx` message): played for everyone who can see it,
   * starting at its server time `at` (fx/index.ts). A repeat of one already known is ignored.
   */
  playFx(ev: FxEvent): void;
  /** Everything still playing or queued (the floor's `fxs`, after each hello). */
  syncFx(list: FxEvent[]): void;
  /** The lobby's statues, newest first (the floor's `statues`). Resolves when they stand. */
  setStatues(list: Statue[]): Promise<void>;
  /**
   * What the effects need from the app: your floor id (effects follow their buyer, yours follow
   * you), the pit's LED sign (the Headline puts a name on it) and the slots hall's win meter (Own
   * the Night borrows its face). Null forgets a sign.
   */
  /** What the house has paid out in big wins today (the online lounge's hung screen says it). */
  setPaidToday(total: Cents): void;
  /** 2.1: E at the car on show in the pit: open the showroom at it. */
  onShowCar(cb: (car: string) => void): void;
  /** 2.1: with the floor up and drawing: what the boot didn't wait for (the show car's full model, the guests). */
  dress(): Promise<void>;
  /** 2.2.5: one of everything to wear, as it was made ready at the start (none when your model didn't come). */
  readonly wardrobe: THREE.Group | null;
  useFx(o: { self?: () => number | null; marquee?: Marquee | null; tally?: { mesh: THREE.Mesh } | null }): void;
  /** The effects and statues themselves (for the dev floor and the checks). */
  readonly fx: FxPlayer;
  /** The light fittings as lamps, for the light bake (light/bake.ts). */
  readonly fixtures: Fixture[];
  /** Capture every room's reflections again (the light bake, tried out on the dev floor). */
  reflect(): void;
}

/** v6 city6: no rooms of the casino are seen from another zone. */
const NO_ROOMS = new Set<string>();

export async function createWorld(engine: Engine3D, opts: WorldOptions = {}): Promise<FloorWorld> {
  let quality: Quality = opts.quality ?? engine.quality;
  const renderer = engine.renderer;
  const scene = engine.scene;
  const progress = opts.onProgress ?? (() => {});
  drawnBy({ renderer, camera: engine.camera, scene });
  // the floors at a low angle stay crisp toward the far wall (free on a desktop card; Low keeps 8)
  const aniso = Math.min(quality === 'high' ? 16 : 8, renderer.capabilities.getMaxAnisotropy());
  progress(0.05);
  const [tex] = await Promise.all([loadTextures(aniso, quality === 'high'), loadSignFonts(), loadPieces(quality, aniso).catch((err) => console.warn('furniture failed to load', err)), Promise.all([loadLiteCars(quality === 'low' ? 'mini' : 'lite'), loadCarSheet(quality, aniso)]).catch((err) => console.warn('the cars failed to load', err)), ...Object.values(GAMES).map((g) => g.preload?.().catch(() => {}))]);
  progress(0.35);

  const root = new THREE.Group();
  root.name = 'floor';
  scene.add(root);
  const seatsOf = (g: GameId, v: string) => GAMES[g].seats(v);
  const plan = planFloor((g) => GAMES[g].footprint, opts.slotVariants, { seats: seatsOf });
  const mats = new Mats(quality, tex, aniso);
  // the light traced through this floor (light/): fetched while the floor is built
  const baking = loadLight(plan);
  const col = new Collider();
  const batch = new Batch();

  const glow = new GlowMerge();
  const { chandeliers, downlights } = buildRoom(plan, batch, mats, glow);
  const stationRoot = new THREE.Group();
  stationRoot.name = 'stations';
  root.add(stationRoot);
  const { stations, vpMode } = buildStations(plan, stationRoot, quality, col);
  // bar-top video poker changes the bar's counter, its stools and what fits round them
  if (vpMode !== plan.vpMode) setVpMode(plan, vpMode);
  // walls and everything solid block the walker and the camera, as the plan was checked
  collide(plan, col);
  // v6 city6: the elevators in the lobby (built into the lobby's batch), and the zones they go to
  const ui0 = opts.ui ?? document.getElementById('ui') ?? document.body;
  const city = new City({ root, scene, renderer, camera: engine.camera, mats, col, quality, ui: ui0, sfx: opts.sfx, door: { x: (plan.door.x0 + plan.door.x1) / 2, z: plan.door.z, width: plan.door.x1 - plan.door.x0, height: plan.door.height } }, batch, glow);
  const lod = new StationLod(stations, quality);
  const decor = buildDecor(plan, stations, batch, mats, glow);
  buildPools(decor.pools, downlights, plan, batch, mats);
  const signSpecs = [...floorSigns(plan, batch, mats), ...decor.signs];
  const staticMeshes = batch.build(root, 'floor');
  const glowMeshes = glow.build(root);
  // soft contact shadows under everything that stands on the floor, the tables by their own outline
  root.updateMatrixWorld(true);
  const grounding = new Grounding([...floorShadows(plan), ...stationShadows(stations, vpMode === 'floor')], wallStrips(plan), root);
  const signs = buildSigns(signSpecs, root, quality, aniso);
  const furniture = new Furniture(plan, mats);
  root.add(furniture.group);
  const directories = buildDirectories(plan, root, aniso);
  // 1.3: the notice board beside the directory, what's new (E reads it all)
  const bulletin = new Bulletin(plan, ui0);
  bulletin.build(root, aniso);
  // 2.0: the online lounge's video wall and hung screen
  const lounge = new LoungeScreens(plan, stations, quality, aniso);
  for (const m of lounge.meshes) root.add(m);
  // 2.1: the clocks, and the car on show in the pit
  const clocks = new Clocks(plan, quality, aniso);
  for (const m of clocks.meshes) root.add(m);
  const showCars = new ShowCars(plan, quality);
  root.add(showCars.group);
  progress(0.55);

  const props = new Props(quality);
  root.add(props.group);
  const lighting = new Lighting(plan, quality);
  const tableLight = new TableLight(renderer, scene, lighting.focus);
  tableLight.setQuality(quality === 'high');
  root.add(lighting.group);

  const characters = new Characters(quality, mats.get('blob'));
  characters.poolShadows(root); // v8: every character's shadow in one draw
  const look = opts.look ?? DEFAULT_LOOK;
  // the bartender and the cage's tellers come with the floor's life (world/life/)
  const staff = new Staff(characters, stations, plan, col, { skip: ['bartender', 'cashier'] });
  root.add(staff.group);
  const mannequins = new Mannequins(characters, plan);
  root.add(mannequins.group);
  // what stands already has its shaders made from here on, while the rest comes in
  engine.offscreen = () => quality === 'high';
  void renderer.compileAsync(scene, engine.camera).catch(() => {});
  await Promise.all([
    props.build(decor.props, chandeliers),
    characters.load(look).catch((err) => console.warn('character failed to load', err)),
    staff.load().catch((err) => console.warn('staff failed to load', err)),
    mannequins.load().catch((err) => console.warn('mannequins failed to load', err)),
    city.load(), // the signs by the elevator
  ]);
  // which seats have a chair or stool (other players sit on them; everywhere else they stand)
  measureSeats(stations, (s) => GAMES[s.game].seats(s.variant), [props.group, furniture.group]);
  progress(0.85);

  const character = characters.create(look, opts.name ?? '');
  character.setName('');
  root.add(character.root);
  const canvas = renderer.domElement;
  const player = new Player(character, engine.camera, col, (x, z) => city.ceilingAt(x, z) ?? ceilingAt(plan, x, z, 0.3), canvas, () => opts.canCapture?.() ?? true);
  player.spawn(SPAWN.x, SPAWN.z, SPAWN.yaw);

  const cashierAnchor = new THREE.Object3D();
  cashierAnchor.name = 'cashier';
  cashierAnchor.position.set(plan.cashier.x, 0, plan.cashier.counter.z1);
  root.add(cashierAnchor);
  const cashier: CashierPoint = { id: 'cashier', anchor: cashierAnchor, position: new THREE.Vector3(plan.cashier.x, 0, plan.cashier.z) };
  const ui = ui0;
  // The floor's own reflections (High), made once the shaders are compiled (reflect() below).
  let reflections: THREE.WebGLRenderTarget | null = null;
  // The shop's effects and the lobby's statues (fx/): made before the compile, so their materials are in it.
  const sign = marqueePlacement(plan);
  const hangers: Hanger[] = [
    ...chandeliers.map((c) => ({ x: c.x, z: c.z, r: 0.9 })),
    ...plan.hanging.map((h) => ({ x: h.x, z: h.z, r: h.w / 2 })),
    { x: sign.x, z: sign.z, r: sign.length / 2 },
  ];
  const fx = new FxPlayer({ root, plan, camera: engine.camera, quality: () => quality, lighting, collider: col, characters, mats, me: character, ui, sfx: opts.sfx, hangers, env: () => null, stations: stationRoot });
  const interact = new Interact(stations, cashier, player, engine.camera, ui, opts.onEscape);
  // Rooms nobody can see from where the camera is aren't drawn: their walls and ceilings, their
  // furniture and props, their stations and staff.
  const visibility = new RoomVisibility(plan);
  const applyRooms = () => {
    const vis = visibility.visible;
    for (const r of plan.rooms) {
      staticMeshes.setRoom(r.id, vis.has(r.id));
      glowMeshes.setRoom(r.id, vis.has(r.id));
      grounding.setRoom(r.id, vis.has(r.id));
    }
    furniture.setRooms(vis);
    props.setRooms(vis);
    mannequins.setRooms(vis);
    showCars.setRooms(vis);
    for (const d of [...directories.meshes, ...bulletin.meshes, ...lounge.meshes, ...clocks.meshes]) d.visible = vis.has(d.userData.room as string);
  };
  const sees = (room: string, box: THREE.Box3) => visibility.sees(room, box);
  let everything = false;
  // the map opens on the floor, not at a table (blackjack's N is "no insurance")
  const map = new MapOverlay({
    plan,
    ui,
    you: () => ({ x: player.position.x, z: player.position.z, heading: player.heading }),
    canOpen: () => !interact.seated && player.isEnabled,
    // v6 city6: on the ground floor or the roof, its own map
    elsewhere: () => (city.zone === 'casino' ? null : zoneMap(city.zone, city.planHere)),
    // v8: the way to a room or a game, on the casino's floor
    camera: engine.camera,
    route: () => (city.zone !== 'casino' ? 'off' : interact.seated || !player.isEnabled ? 'hide' : 'on'),
  });
  root.add(map.guide);
  // v6 world6: E at a directory board opens it big (the Map, as the Floor Directory)
  interact.spots(map.spots);
  interact.spots(bulletin.spots);
  interact.spots(showCars.spots);
  // On the floor with the mouse free (after Esc, or before the first click on the dev floor): how
  // to get looking around back. Only where there's a mouse to hold (the player knows).
  const hint = el('div', 'world-hint');
  hint.append(el('span', 'world-key', 'Click'), 'to look around');
  hint.hidden = true;
  ui.append(hint);
  // v8: photo mode, on foot on the floor
  const photo = new PhotoMode({ renderer, scene, camera: engine.camera, onFrame: (fn) => engine.onFrame(fn), player, ui, labels: engine.labels.domElement, collider: col, canStart: () => !interact.seated && player.isEnabled && !player.down });
  // Phones and tablets: the thumb stick, drag-to-look, the action button and Leave at a table.
  const touch = new TouchControls({ player, ui, seated: () => interact.seated, focus: () => interact.focus, spot: () => interact.spot, sensitivity: () => player.mouseSettings.sensitivity });
  const stool = (id: string) => {
    const s = stations.find((q) => q.id === id);
    return s ? seatWorld(s, 0) : null;
  };
  const life = new FloorLife({ root, camera: engine.camera, characters, plan, points: lifePoints(plan), player, interact, collider: col, staff: staff.posts, stool, openMap: () => map.show(true) });
  await life.load();
  map.useGrid(life.grid); // v8: the way is found over the waiters' floor
  // v6 city6: the casino's own pieces (hidden while you're in another zone), sitting down out there
  city.attach({
    player,
    characters,
    character: (id) => remotes?.character(id) as Person | undefined,
    interact,
    lighting,
    life,
    casino: [...staticMeshes.meshes, ...glowMeshes.meshes, ...grounding.meshes.meshes, ...(signs ? [signs.mesh] : []), ...directories.meshes, ...bulletin.meshes, ...lounge.meshes, ...clocks.meshes, showCars.group, furniture.group, props.group, stationRoot, staff.group, mannequins.group, life.crew.group],
    addSeats: (seats) => life.seating.add(seats),
    swapSeats: (prefix, seats) => life.seating.swap(prefix, seats),
    standUp: () => life.seating.stand({ send: false, walk: true }),
    seated: () => interact.seated !== null,
  });
  let home = true;

  // the baked light is this scene's alone: a dressing room's or a showroom's scene has its own lamps
  const light = await baking;
  lighting.baked = light !== null;
  // the decals standing in for lamplight on the carpet: the bake has the real pools
  mats.get('pool-warm').visible = light === null;
  if (light) {
    scene.onBeforeRender = () => void (giUniforms.giOn.value = 1);
    scene.onAfterRender = () => void (giUniforms.giOn.value = 0);
  }
  const bloom = new Bloom(engine);
  const pr = new PixelRatio(renderer, engine.maxPixelRatio, isMobile());
  // bloom's extra passes would otherwise reset the counters mid-frame; world.update() resets them
  renderer.info.autoReset = false;
  let high = quality === 'high';
  const applyQuality = (q: Quality) => {
    high = q === 'high';
    bloom.setEnabled(high);
    pr.set(high);
  };
  applyQuality(quality);
  // the window on another screen, or the browser zoomed: the ceiling moved, so start over from it
  const offDpr = engine.onDpr(() => pr.set(high));

  // compile every shader now, behind the loading screen, so the first frames and "Press E" don't
  // stall: what's hidden too (far stand-ins, the staff's still copies, characters out of view),
  // shown for the compile only, or it compiles on the spot the first time it comes into view
  const own = characters.ready(look.body, clad(look).outfit);
  const clothes = own && wardrobe(characters, look, own, scene);
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.visible) return;
    hidden.push(o);
    o.visible = true;
  });
  try {
    // (the pictures go to the graphics card while it's at it)
    await Promise.all([renderer.compileAsync(scene, engine.camera), uploadPictures(renderer, scene)]);
    await firstUse(renderer, false);
  } catch {
    /* compiled lazily instead */
  } finally {
    for (const o of hidden) o.visible = false;
    clothes?.group.removeFromParent();
  }
  // What the polished things mirror (High): each room captured from its own middle, as it stands
  // (light/reflections.ts): not you, not the chandeliers' passing glints, every room drawn.
  const reflect = (again = false) => {
    if ((reflections && !again) || quality !== 'high' || !light) return;
    reflections?.dispose();
    props.glinting = false;
    const shown = character.root.visible;
    character.root.visible = false;
    visibility.all();
    applyRooms();
    reflections = captureRooms(renderer, scene, light.atlas);
    character.root.visible = shown;
    props.glinting = true;
    if (visibility.update(engine.camera)) applyRooms();
  };

  // with the shaders compiled, the capture is only the drawing
  reflect();
  await fx.rewarm(renderer, scene, own);
  progress(1);

  const emotes = new Emotes({ ui, sfx: opts.sfx, ears: () => engine.camera.position });
  let remotes: CharacterSource | null = null;
  let bar: Parameters<FloorWorld['useBar']>[0] = null;

  const allRooms: ReadonlySet<string> = new Set(plan.rooms.map((r) => r.id));
  let bloomLook: BloomLook = FLOOR_BLOOM;
  let lastCalls = 0;
  let lastTris = 0;
  const focusAt = new THREE.Vector3();

  // 2.1: what the boot doesn't wait for comes in between frames, a piece at a time
  const quiet = () =>
    new Promise<void>((done) => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => done(), { timeout: 400 });
      else setTimeout(done, 60);
    });
  let dressed: Promise<void> | null = null;
  const world: FloorWorld = {
    stations,
    cashier,
    characterFactory: characters,
    plan,
    quality,
    lod,
    glow: (on) => bloom.mute(!on),
    collider: col,
    walker: player,
    player: {
      character,
      position: player.position,
      setEnabled: (on) => player.setEnabled(on),
      state: () => ({ x: player.position.x, z: player.position.z, yaw: player.heading, moving: player.speed > 0.05 }),
      teleport: (x, z, yaw) => player.spawn(x, z, yaw),
    },
    onEnter: (cb) => interact.onEnter(cb),
    onCashier: (cb) => interact.onCashier(cb),
    exitTable: () => {
      furniture.showChairs();
      return interact.exit();
    },
    showWay: (to) => city.zone === 'casino' && map.go(to),
    enter: (s, seat = null) => {
      const ws = stations.find((x) => x.id === s.id);
      if (!ws) return;
      interact.enter(ws, seat);
      if (seat !== null) furniture.hideChair(ws.id, seat, true);
    },
    aim: (seat) => {
      // the chair you sit in is under the camera: leave it out while you're there
      const at = interact.seated;
      if (at) {
        furniture.showChairs();
        furniture.hideChair(at.id, seat, true);
      }
      interact.aim(seat);
    },
    get seated() {
      return interact.seated;
    },
    get focus() {
      return interact.seated ?? interact.focus;
    },
    setQuality(q) {
      if (q === quality) return;
      quality = q;
      world.quality = q;
      mats.swap(root, q);
      if (q === 'high') void loadDetail(tex, aniso).then((came) => came && root.parent && quality === 'high' && mats.remake(root));
      if (q === 'high' && dressed) void sharpenPictures(tex, aniso, (t) => renderer.initTexture(t));
      mannequins.refresh();
      showCars.setQuality(q);
      life.guests.setQuality(q);
      if (signs) (signs.mesh.material as THREE.MeshBasicMaterial).color.setScalar(signGain(q));
      lighting.setQuality(q);
      tableLight.setQuality(q === 'high');
      city.setQuality(q);
      characters.setQuality(q);
      fx.setQuality(q);
      void Promise.all([loadPieces(q).then(() => furniture.setQuality(q)), props.setQuality(q)]).then(() => reflect());
      applyQuality(q);
    },
    update(dt) {
      lastCalls = renderer.info.render.calls;
      lastTris = renderer.info.render.triangles;
      renderer.info.reset();
      life.early(dt);
      player.update(dt);
      interact.update(dt);
      const idle = player.awaitingClick && !interact.seated;
      if (hint.hidden === idle) hint.hidden = !idle;
      touch.update();
      // v6 city6: which zone you're in; away from the casino none of its rooms are drawn
      city.update(dt);
      const back = city.zone === 'casino';
      if (back && !home) applyRooms();
      home = back;
      const rooms = everything ? null : home ? visibility.visible : NO_ROOMS;
      if (home && !everything && visibility.update(engine.camera)) applyRooms();
      if (home) lighting.setRoom(visibility.room);
      lod.update(engine.camera, interact.seated, rooms, everything ? null : sees);
      character.update(dt);
      staff.update(dt, engine.camera, interact.seated, rooms, everything ? null : sees);
      map.update(dt);
      lounge.update(dt, home && visibility.visible.has('online'));
      clocks.update(home ? visibility.visible : NO_ROOMS);
      life.update(dt, home ? visibility.visible : NO_ROOMS, sees);
      emotes.update(dt);
      const f = world.focus;
      // (2.2: the apartments' card table has a lamp of its own too)
      const lamplit = home || city.zone === 'home';
      if (lamplit) lighting.setFocus(f && f.zone !== 'slots' && f.zone !== 'parlour' && f.game !== 'videopoker' ? focusAt.copy(f.anchor.position) : null);
      // the shop's effects: before the lights settle, since they tint them and borrow the focus spot
      fx.update(dt, { here: visibility.room, visible: everything ? allRooms : home ? visibility.visible : NO_ROOMS }, interact.seated !== null);
      // at a table (not a machine) the focus spot is its lamp, and casts its shadows
      const sat = interact.seated;
      const table = sat && lamplit && sat.zone !== 'slots' && sat.zone !== 'parlour' && sat.zone !== 'online' && sat.game !== 'videopoker' && !UPRIGHT.has(sat.game) ? sat.anchor : null;
      lighting.sitAt(table);
      lighting.update(dt);
      tableLight.update(dt, table);
      city.light(dt);
      // Seated, the camera is a metre from lit felt, cards and brass: nothing on a table glows
      // there; at a machine its own lights do, a little.
      const seat = interact.seated;
      const studio = engine.camera.position.y < STUDIO_BELOW;
      const upright = seat !== null && (UPRIGHT.has(seat.game) || seat.zone === 'online');
      const machine = seat !== null && (seat.zone === 'slots' || seat.zone === 'parlour' || seat.game === 'videopoker');
      const want = studio ? STUDIO_BLOOM : !seat ? FLOOR_BLOOM : upright ? UPRIGHT_BLOOM : machine ? MACHINE_BLOOM : tableLook(visibility.room);
      if (want !== bloomLook) {
        bloomLook = want;
        bloom.setLook(want);
      }
      // the room's grade (bloom.ts): the room you're in, the zone outside the casino, a dressing room
      bloom.setRoom(studio ? 'studio' : home ? visibility.room : city.zone);
      props.update(dt);
      tickWater(dt);
      characters.updateLabels(engine.camera);
      characters.drawShadows();
      bloom.update(dt);
      pr.update(dt);
      life.late(dt);
    },
    // 1.3: every sign and what's wrong with it (e2e/signs-look.mjs)
    signs: () => signProblems(plan, signSpecs),
    stats: () => ({ calls: lastCalls, triangles: lastTris, programs: renderer.info.programs?.length ?? 0, pixelRatio: renderer.getPixelRatio() }),
    teleport: (x, z, heading) => player.spawn(x, z, heading),
    get mouse() {
      return player.mouseSettings;
    },
    setMouse: (o) => player.setMouse(o),
    get mouseCaptured() {
      return player.captured;
    },
    releaseMouse: () => player.release(),
    showEmote(who, e) {
      const own = who === 'me';
      const ch = own ? character : remotes?.character(who);
      if (!ch) return false;
      emotes.show(ch, e, own ? OWN_BUBBLE_Y : BUBBLE_Y, { own, screen: own && interact.seated !== null });
      return true;
    },
    useRemotes(source) {
      remotes = source;
      fx.useRemotes(source);
    },
    // v6 city6: nobody in another zone is drawn
    canSee: (x, z, id) => city.sees(x, z, (a, b) => everything || visibility.seesPerson(a, b), id),
    staff,
    life,
    dealerGesture: (id, g) => staff.gesture(id, g),
    holdItem: (id) => void bar?.hold(id),
    dropHeld: () => void bar?.drop(),
    useBar(b) {
      bar = b;
    },
    rooms: {
      get current() {
        return visibility.room;
      },
      get visible() {
        return visibility.visible;
      },
      showAll(on) {
        everything = on;
        if (on) visibility.all();
        applyRooms();
        if (!on) visibility.update(engine.camera) && applyRooms();
      },
    },
    map,
    photo,
    furniture,
    city,
    get zone() {
      return city.zone;
    },
    useFloor: (link) => {
      city.useLink(link);
      // 1.3: everyone else on the map that's open: the zone you're in (your apartment's own guests only)
      map.usePeople(
        link
          ? () => {
              const out: MapPerson[] = [];
              const zone = city.zone;
              for (const [id, p] of link.players) {
                if (!p.last || (zoneOf(p.last.x, p.last.z) ?? 'casino') !== zone) continue;
                if (zone === 'home' && (p.info?.apt ?? null) !== (link.you?.apt ?? null)) continue;
                out.push({ id, name: p.info?.name ?? '', x: p.last.x / 100, z: p.last.z / 100 });
              }
              return out;
            }
          : null,
      );
    },
    spots: (fn) => interact.spots(fn),
    playFx: (ev) => fx.play(ev),
    syncFx: (list) => fx.sync(list),
    setStatues: (list) => fx.setStatues(list),
    setPaidToday: (total) => lounge.setToday(total),
    onShowCar: (cb) => showCars.onLook(cb),
    wardrobe: clothes?.group ?? null,
    dress: () => (dressed ??= (async () => {
      await quiet();
      if (quality === 'high') await sharpenPictures(tex, aniso, (t) => renderer.initTexture(t));
      await quiet();
      await showCars.refine(async (o) => {
        await renderer.compileAsync(o, engine.camera, scene);
        await quiet();
      });
      await life.invite(quality, quiet);
    })()),
    useFx(o) {
      if (o.self) fx.useSelf(o.self);
      if (o.marquee !== undefined) fx.useMarquee(o.marquee);
      if (o.tally !== undefined) fx.useTally(o.tally?.mesh ?? null);
    },
    fx,
    fixtures: fixtures(plan, chandeliers, downlights, decor),
    reflect: () => reflect(true),
    dispose() {
      clothes?.dispose();
      city.dispose();
      fx.dispose();
      photo.dispose();
      map.dispose();
      directories.dispose();
      bulletin.dispose();
      lounge.dispose();
      clocks.dispose();
      showCars.dispose();
      mannequins.dispose();
      furniture.dispose();
      hint.remove();
      touch.dispose();
      emotes.dispose();
      life.dispose();
      staff.dispose();
      lod.dispose();
      interact.dispose();
      player.dispose();
      character.dispose();
      offDpr();
      pr.dispose();
      bloom.dispose();
      tableLight.dispose();
      if (light) {
        scene.onBeforeRender = scene.onAfterRender = () => {};
        giUniforms.giOn.value = giUniforms.giShine.value = 0;
        light.dispose();
      }
      reflections?.dispose();
      renderer.info.autoReset = true;
      signs?.texture.dispose();
      grounding.dispose();
      for (const m of [...staticMeshes.meshes, ...glowMeshes.meshes]) m.dispose();
      mats.dispose();
      root.removeFromParent();
    },
  };
  return world;
}
