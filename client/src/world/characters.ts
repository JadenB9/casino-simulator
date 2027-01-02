// Characters: real people (Microsoft's Rocketbox avatars), dressed from a Look.
//
// Everyone is a body and a head on one skeleton per sex, joined into one skinned mesh with two
// materials (people/pieces.ts): what an outfit id is made of is in people/cast.ts, how the Look's
// colours go onto the real cloth, skin and hair in people/materials.ts. A character is a clone of
// the skeleton that shares everything else but its own two materials, whose uniforms are its
// colours, so recolouring one player can never touch another. Further off the same mesh draws a
// third of the triangles.
//
// Motion is mocap: Idle, Walk and Run blended by weight (setMotion 0 = idle, 1 = walk, 2 = run),
// two more idles taken in turn with the first (looking round, a shift of weight), and a sitting
// one. The feet are targets of their own, animated apart from the legs; every frame the legs are
// solved to them, so a blend of two clips, a tipped hip or a crouch leaves the shoes on the floor.
// The name floats over the head as a CSS2D label. Emotes are acted out on top of that (gesture):
// after the mixer has posed the body, each arm is solved to where the emote wants its hand (reach:
// the wrist at a point or the arm along given directions, the elbow bending about its own hinge,
// the palm turned by the forearm and the wrist, fingers closed into a fist), in the character's own
// frame and in arm lengths, so a clap's palms meet on either body, standing or seated.
//
// The same hand posing gives the floor's staff their life (world/npcs.ts: a head that turns to
// look at someone, a dealer's arm motions) and seats a player on a chair (sit). Up close the eyes
// follow what the head turns to, and everyone blinks.

import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { skipWhileHidden } from '../render/matrices.ts';
import { DEFAULT_LOOK, OUTFITS, type Body, type Look } from '../../../shared/src/look.ts';
import { animateGun, firedGun, type GunRig } from './arms/rig.ts';
import type { Quality } from '../render/engine3d.ts';
import { MOTION_MAX, speedOf, type BodyPart, type Character, type CharacterFactory } from './contract.ts';
import type { EmoteId } from '../../../shared/src/protocol.ts';
import { Wearables, dressed } from './wearables.ts';
import { castOf, keepFace } from './people/cast.ts';
import { Pieces, type Built } from './people/pieces.ts';
import { makeTints, personMaterial, setTints, type Patch, type PersonMaterial } from './people/materials.ts';
import { wrap } from './falls.ts';
import { notApart, seenApart } from '../render/apart.ts';
import { DOWN, GESTURES, PIVOT, gestureOf, mirror, movesLegs, smooth, dances, type BoneKey, type Foot, type Hand, type HandMix, type How, type Pose, type PropId, type StaffGesture, type LawGesture, type Turn, type Vec } from './gestures.ts';
import { disposeProp, propMesh } from './emote-props.ts';
import { Ride, kneeFor, rideSpec, stanceYaw, type RideSpec } from './rides.ts';

export { CLAP_RATE, CLAP_S, CLAP_TIMES, gestureSeconds, type StaffGesture, type LawGesture } from './gestures.ts';

export { MODEL_BASE } from './people/pieces.ts';
export { uniformOutfit, withHead, type UniformId } from './people/cast.ts';

/** One loaded outfit: the skeleton and joined mesh to clone (people/pieces.ts), and what's measured on it. */
export interface Template extends Built {
  quality: Quality;
  /** v8: how far the walk and the run carry the body (measureGait), for feet that don't slide. */
  gait: Gait | null;
  /** Where the middle of the hips is as the sitting clip starts (its own frame). */
  sitHip: THREE.Vector3;
  /** The thigh's and the shin's lengths, at rest. */
  leg: [number, number];
  /** How high the eyes are, at rest. */
  eyeY: number;
}

/**
 * One locomotion clip on its model: the ground a whole cycle (two steps) covers with the feet
 * planted, the clip's length, where in it (0-1) the right foot is furthest ahead of the left (the
 * clips are played in step from there), and the paces it plays alone at (GAITS).
 */
interface Stride {
  length: number;
  dur: number;
  at: number;
  alone: readonly [from: number, to: number];
}

/** The model's walks and runs, slowest first. */
type Gait = Stride[];

const NAME_Y = 2.08;
const LABEL_RANGE = 20;
const LABEL_MAX = 24;
/** v8: a name tag is at full strength within TAG_NEAR (m); at LABEL_RANGE it's this faint and this small, in TAG_STEPS steps. */
const TAG_NEAR = 6;
const TAG_FAR_OPACITY = 0.55;
const TAG_FAR_SCALE = 0.84;
const TAG_STEPS = 12;

/**
 * The walks and runs, slowest first, and how far from the pace each was recorded at (as a factor)
 * it is played alone; between two of them they blend. Your own walk (player.ts WALK) is the brisk
 * one's pace, and your run is nearly all sprint: neither sits half way between two clips.
 */
const GAITS: readonly [clip: string, alone: readonly [from: number, to: number]][] = [
  ['Walk', [0.8, 1.12]],
  ['Brisk', [0.9, 1.2]],
  ['Run', [0.9, 1.15]],
  ['Sprint', [0.82, 1.2]],
];
/** The quickest the legs go, in cycles (two steps) a second: any faster and they'd blur. */
const SPRINT_HZ = 2.1;
/** v8: radians of lean per (rad/s of turn × m/s of speed), and the most a body leans. */
const LEAN = 0.012;
const LEAN_MAX = 0.12;

/** Move `a` toward `b` by at most `step`. */
function stepToward(a: number, b: number, step: number): number {
  return a < b ? Math.min(b, a + step) : Math.max(b, a - step);
}

function fract(x: number): number {
  return x - Math.floor(x);
}

export class Characters implements CharacterFactory {
  private templates = new Map<string, Promise<Template>>();
  private loaded = new Map<string, Template>();
  private readonly pieces = new Pieces();
  private readonly live = new Set<Person>();
  readonly blobGeometry = new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2);

  constructor(
    private quality: Quality,
    readonly blob: THREE.Material,
  ) {}

  get level(): Quality {
    return this.quality;
  }

  /** Resolves when the model for `look` is ready to show (create() never waits). */
  async load(look: Look): Promise<void> {
    await this.template(look.body, clad(look).outfit);
  }

  create(look: Look, name: string, opts: PersonOptions = {}): Person {
    const p = new Person(this, look, name, opts);
    this.live.add(p);
    return p;
  }

  /** Everyone drawn on the floor who isn't staff (you, other players), shown or not. */
  *people(): Iterable<Person> {
    for (const p of this.live) if (!p.staff) yield p;
  }

  setQuality(q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    for (const p of this.live) p.remodel();
  }

  /**
   * Show only the nearest name tags within range (the rest cost DOM work for nothing), each a
   * little smaller and fainter the further off it is, so the people near you read first.
   */
  updateLabels(camera: THREE.Camera): void {
    const cam = camera.getWorldPosition(_v);
    (this.eye ??= new THREE.Vector3()).copy(cam);
    const near = this.near;
    let n = 0;
    for (const p of this.live) {
      if (!p.named) continue;
      const d = p.root.getWorldPosition(_w).distanceToSquared(cam);
      const slot = near[n] ?? (near[n] = { d: 0, p });
      slot.d = d;
      slot.p = p;
      n++;
    }
    near.length = n;
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < n; i++) {
      const { d, p } = near[i]!;
      const on = i < LABEL_MAX && d < LABEL_RANGE * LABEL_RANGE;
      p.showTag(on);
      if (on) p.tagDistance(Math.sqrt(d));
    }
  }

  /** Where the floor is seen from (updateLabels): who is near enough for all their triangles. Null in a room of their own (the look editor). */
  eye: THREE.Vector3 | null = null;

  /** Room for updateLabels' sort, kept from frame to frame. */
  private readonly near: { d: number; p: Person }[] = [];

  forget(p: Person): void {
    this.live.delete(p);
  }

  // --- v8: one shadow pool ---------------------------------------------------------------------
  // Each character's soft shadow was a mesh of its own, a draw call each for the guards, the
  // celebrities and their crowd, the valets and you. With a pool, every shadow shown is one
  // instance of one mesh; the remote players and the staff keep pools of their own (they mark
  // their characters' shadows taken).

  private pool: THREE.InstancedMesh | null = null;
  /** Frames counted by drawShadows: a character updated this frame or the last is shown. */
  frame = 0;

  /** Draw every character's shadow from one instanced mesh under `parent` (the floor). */
  poolShadows(parent: THREE.Object3D): void {
    if (this.pool) return;
    this.pool = this.makePool(16);
    parent.add(this.pool);
    for (const p of this.live) p.shadowPooled(true);
  }

  get pooled(): boolean {
    return this.pool !== null;
  }

  /** Each frame, once the characters have moved: the shadows of everyone drawn, into the pool. */
  drawShadows(): void {
    let pool = this.pool;
    if (!pool) return;
    let n = 0;
    for (const p of this.live) {
      const b = p.shadow;
      if (!b || b.userData.pooled || p.seen < this.frame - 1 || !drawn(p.root)) continue;
      if (n >= pool.instanceMatrix.count) {
        // room for twice as many, keeping this frame's so far
        const next = this.makePool(n * 2);
        next.instanceMatrix.array.set(pool.instanceMatrix.array.subarray(0, n * 16));
        next.layers.mask = pool.layers.mask;
        pool.parent?.add(next);
        notApart(pool);
        pool.removeFromParent();
        pool.dispose();
        this.pool = pool = next;
      }
      b.updateWorldMatrix(true, false);
      pool.setMatrixAt(n++, b.matrixWorld);
    }
    pool.count = n;
    pool.visible = n > 0;
    pool.instanceMatrix.needsUpdate = true;
    this.frame++;
  }

  private makePool(size: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.blobGeometry, this.blob, Math.max(16, size));
    m.name = 'shadows';
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    seenApart(m);
    return m;
  }

  /** The template for an outfit, loaded once; null while it loads. */
  ready(body: string, outfit: string): Template | null {
    return this.loaded.get(this.keyOf(body, outfit)) ?? null;
  }

  template(body: string, outfit: string): Promise<Template> {
    const key = this.keyOf(body, outfit);
    let t = this.templates.get(key);
    if (!t) {
      t = this.build(body === 'f' ? 'f' : 'm', outfit).then((tpl) => {
        this.loaded.set(key, tpl);
        return tpl;
      });
      // (a file that didn't come is asked for again next time)
      t.catch(() => this.templates.delete(key));
      this.templates.set(key, t);
    }
    return t;
  }

  /** What an outfit is made of names its template: two ids for the same pieces share one. */
  private keyOf(body: string, outfit: string): string {
    const c = castOf(body === 'f' ? 'f' : 'm', outfit);
    return `${this.quality}/${c.body}/${c.head}${c.badge ? '/badge' : ''}`;
  }

  private async build(body: Body, outfit: string): Promise<Template> {
    const quality = this.quality;
    const built = await this.pieces.build(body, castOf(body, outfit), quality);
    const at = (name: string) => built.root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
    const knee = at('LowerLegR');
    return {
      ...built,
      quality,
      gait: measureGait(built.root, built.clips),
      sitHip: hipsIn(built.root, built.clips.find((c) => c.name === 'Sit')),
      leg: [at('UpperLegR').distanceTo(knee), knee.distanceTo(at('FootR'))],
      eyeY: at('EyeL').y,
    };
  }
}

/** The look as it is drawn: special clothes put on, the player's own face kept over them. */
export function clad(look: Look): Look {
  const d = dressed(look);
  return d === look ? look : { ...d, outfit: keepFace(look.body, d.outfit, look.outfit) };
}

export interface PersonOptions {
  /** Draw the soft shadow under the feet (staff share one instanced set instead). */
  blob?: boolean;
  /** Floor staff: left out of people(). */
  staff?: boolean;
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

export class Person implements Character {
  readonly root = new THREE.Group();
  readonly tag: CSS2DObject;
  readonly staff: boolean;
  private model: THREE.Object3D | null = null;
  private mesh: THREE.SkinnedMesh | null = null;
  /** This character's own colours, and the two materials (body, head) that wear them. */
  private readonly tints = makeTints();
  private mats: PersonMaterial[] = [];
  private matKey = '';
  /** A form's finish over everything (the boutique's mannequins). */
  private finish: { body: Patch; head: Patch } | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions: THREE.AnimationAction[] = [];
  /** The idles, taken in turn (the one playing is actions[0]), and the sitting clip. */
  private idles: THREE.AnimationAction[] = [];
  private idleAt = 0;
  private idleRand = Math.random();
  private seat: THREE.AnimationAction | null = null;
  private weights = [1, 0, 0];
  private speed = 0;
  private look: Look;
  private template: Template | null = null;
  private shownKey = '';
  private disposed = false;
  private tagOn = true;
  /** The boutique's pieces and a held bar order (wearables.ts). */
  private readonly wear = new Wearables();
  private bones: Partial<Record<BoneKey, THREE.Object3D>> = {};
  /** Both arms as the emotes pose them (reach()), measured when the model is shown. */
  private arms: Partial<Record<'R' | 'L', Arm>> = {};
  /** Bones this frame's gesture turned, and the mixer's pose for them (put back next frame). */
  private readonly posed = new Map<THREE.Object3D, THREE.Quaternion>();
  private readonly spare = new Map<THREE.Object3D, THREE.Quaternion>();
  /**
   * The emote being acted out, how far in, and (walked off) how much of it is left as it fades;
   * on a ride, how it's done there (RideAct), chosen as it starts.
   */
  private act: { e: EmoteId | StaffGesture | LawGesture; t: number; fade: number; ride: RideAct; how: How } | null = null;
  /** 2.2: a pose held while something is being played (a cue, a ball, swimming), given anew every frame, and how far into it the body is. */
  private stance: { pose: Pose; k: number; on: boolean; secs: number } | null = null;
  /** v1.10: how much of the body the act has this frame, and (a knock) how far it leaves the arms to a drawn gun. */
  private actK = 0;
  private held: Pose['gun'] = undefined;
  /** v1.10: the pose one act was cut off in by another: what's drawn eases over from it. Made the first time it's needed. */
  private cutFrom: { t: number; dur: number; q: THREE.Quaternion[]; p: THREE.Vector3[]; mq: THREE.Quaternion; mp: THREE.Vector3 } | null = null;
  /** What carry() last did to the whole body (a flip, a hop), for the gun's own place. */
  private readonly carried = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
  /** v1.10: which way it walks against the way it faces (a drawn gun, your own eyes: the body faces the look): the hips turn to it, or the walk runs backwards. */
  private wayLast: { x: number; z: number } | null = null;
  private wayYaw = 0;
  private wayBack = false;
  /** v1.10: the feet set apart behind a gun held up to fire (0-1). */
  private brace = 0;
  /** v8: the ground speed being walked (m/s, eased) and where in the gait's cycle the feet are (0-1). */
  private ground = 0;
  private gaitPhase = 0;
  /** v8: the heading last frame, how fast it turns (rad/s, eased) and the lean into the turn. */
  private leanYaw = Number.NaN;
  private leanRate = 0;
  private leanK = 0;
  /** Room for where the mixer had the bones an emote moves (kept in `moved`, below). */
  private readonly spareAt = new Map<THREE.Object3D, THREE.Vector3>();
  /** The legs as the emotes pose them, and the chest's turn in the idle pose (for Hand.frame). */
  private legsIK: Partial<Record<'R' | 'L', Leg>> = {};
  private readonly chestRest = new THREE.Quaternion();
  private readonly hipsRest = new THREE.Quaternion();
  /** Something an emote holds (a fan of bills, a trophy), while it plays. */
  private prop: { id: PropId; mesh: THREE.Mesh } | null = null;
  /**
   * v7: a gun in hand (world/arms/): held out in the right hand (1, a pistol) or at the shoulder
   * with both hands (2, a long gun), eased in and out (k); where it points up or down; a shot's kick.
   */
  private readonly gun = {
    kind: 0 as 0 | 1 | 2, k: 0, pitch: 0, recoil: 0, mesh: null as THREE.Object3D | null,
    /** 1.8: how far the sights are up to the eye (0-1), that eye (world space), and how much of it is yours (through your own eyes it's held where you see it). */
    aim: 0, eye: new THREE.Vector3(), near: 0, mine: false,
    /** Lowered while it's loaded again (0-1); how much it sways with your walk, and where in that it is; where it was put (the posing frame). */
    dip: 0, sway: 1, beat: 0, at: new THREE.Vector3(),
    /** How far back the pump is, and the arms as last held (they ease down from there). */
    pump: 0, pose: null as { r: Hand; l: Hand } | null,
    /** v1.10: the way it's aimed (rotation.y in the world; NaN: straight ahead), whose word that is (yours every frame, or a shot's), and the same off the body's heading, eased. */
    yaw: Number.NaN, own: false, turn: 0,
    /** v1.10: up on the aim (1) or carried low and close (0), eased; how long it stays up after a shot; how much each hand is on it. */
    up: 0, hot: 0, right: 1, left: 1,
    /** v1.10: carried across the chest at a run; the left hand off a pistol (a bar to hold, a run); slung on the back or put in its holster for an emote. */
    port: 0, one: 0, slung: 0,
    /** v1.10: the posing frame in the root's (a ride turns it), and where the muzzle is with the gun up (world space): a shot leaves from there though the arms are still on their way. */
    frameQ: new THREE.Quaternion(), frameP: new THREE.Vector3(), tip: new THREE.Vector3(),
  };
  /** The model's own place in the root, which a hop, glide, flip or spin moves it from. */
  private readonly modelAt = new THREE.Vector3();
  private readonly modelQ = new THREE.Quaternion();
  // --- posing layers (see the functions after the class) ---
  /** Where the head looks (world space), and the eased yaw/pitch it has got to. */
  private gaze: THREE.Vector3 | null = null;
  private readonly aim = { yaw: 0, pitch: 0 };
  /**
   * From the face's own directions (x to its left, y up, z ahead) to the head bone's, which lies on its
   * side in these rigs, and back: the eyes and lids hang on that bone, so a turn of theirs goes over it.
   */
  private readonly faceIn = new THREE.Quaternion();
  private readonly faceOut = new THREE.Quaternion();
  /** How much it is looking at something (0-1, eased): an idle's own turns of the head give way to that. */
  private looking = 0;
  /** Where it would like to look, before the head has eased there: the eyes go first. */
  private readonly want = { yaw: 0, pitch: 0 };
  /** The eyes' clock, when they next dart and the lids next close, and where they have darted. */
  private eyeT = 0;
  private eyeNext = 0;
  private blinkAt = 1 + Math.random() * 4;
  private readonly dart: [number, number] = [0, 0];
  private face: Partial<Record<'eyeR' | 'eyeL' | 'lidR' | 'lidL', THREE.Object3D>> = {};
  /** Something has put the feet and legs where they go this frame (plant, a ride): nothing left to tie. */
  private legsDone = false;
  /** The middle of the hips standing (the character's frame). */
  private readonly hipStand = new THREE.Vector3();
  /** Seat top above the feet while sitting, and how far the model is lowered for it. */
  private seatTop: number | null = null;
  /**
   * v8: how far into the sitting pose the body is (0 standing, 1 sat), eased both ways so sitting
   * down and getting up don't snap, and the seat it's easing onto or up from.
   */
  private sitK = 0;
  private sitAt = 0.45;
  private sitEase = false;
  /** Sat on a seat of the floor's own, no table before it: the hands rest on the thighs. */
  private lap = false;
  /** v7.4: crouched (wanted), and how far down it is now (0-1, eased). */
  private crouchOn = false;
  private crouchK = 0;
  /** Idle clip speed and phase (staff breathe out of step with each other). */
  private pace: { rate: number; phase: number } | null = null;
  /** The shadow under the feet (none for staff), and the root height the caller last gave us. */
  private blobMesh: THREE.Mesh | null = null;
  private rootFloor = 0;
  private rootSet = Number.NaN;
  // --- v6 looks6: riding (rides.ts) ---
  /** The ride the look wears, hung on the root; stood on unless sitting. */
  private ride: Ride | null = null;
  /** Bones the riding stance or an emote moved (feet, hips), and where the animation had them (put back next frame). */
  private readonly moved = new Map<THREE.Object3D, THREE.Vector3>();
  /** Where the root was last frame, and how fast it goes and turns (for the ride's wheels and lean). */
  private rideLast: { x: number; z: number; yaw: number } | null = null;
  private rideSpeed = 0;
  private rideYaw = 0;
  /**
   * v7.2, emotes on a ride: how far the rider has stepped off beside it for a dance (0 on the deck,
   * 1 on the floor), and how far rider and board have turned together to face ahead (a board's
   * side-on stance, for an emote done on it). Each eases over STEP_S.
   */
  private rideStep = 0;
  private rideFace = 0;
  /** v1.10: the rider turned round on the deck to aim behind; how much lower the knees go for a jump on it. */
  private rideRound = 0;
  /** Too far from the eye for small things to show (detail()). */
  private afar = false;
  /** Which way the rider's body stands against the ride's heading. */
  private rideTurn = 0;
  private rideClock = Math.random() * 9;
  private rideDip = 0;

  constructor(
    private readonly factory: Characters,
    look: Look,
    name: string,
    opts: PersonOptions = {},
  ) {
    this.look = look;
    this.staff = opts.staff ?? false;
    this.root.name = 'character';
    // a hidden character's seventy-odd bones aren't worth a matrix update every frame
    skipWhileHidden(this.root);
    // v8: the label renderer places the tag; the plate inside it is what's seen (faded and sized
    // with distance), the name in it and a worn title under that (remote-players.ts)
    const el = document.createElement('div');
    el.className = 'world-tag';
    this.plate.className = 'world-tag-plate';
    this.nameEl.className = 'world-tag-name';
    this.plate.append(this.nameEl);
    el.append(this.plate);
    this.tag = new CSS2DObject(el);
    this.tag.position.set(0, NAME_Y, 0);
    this.root.add(this.tag);
    if (opts.blob ?? true) {
      const blob = (this.blobMesh = new THREE.Mesh(factory.blobGeometry, factory.blob));
      blob.position.y = 0.012;
      blob.renderOrder = 1;
      // (v8: on the floor the factory draws it with everyone else's: this one only places it)
      blob.visible = !factory.pooled;
      this.root.add(blob);
    }
    this.setName(name);
    this.setLook(look);
  }

  /** 2.2: in a kart, a helmet on (floors/karts/): the hair tucked in under it, no hat, and your ride left behind. */
  set inKart(on: boolean) {
    if (on === this.kart) return;
    this.kart = on;
    this.setLook(this.look);
  }
  private kart = false;

  setLook(look: Look): void {
    this.look = look = clad(look);
    this.mountRide(this.kart ? undefined : look.ride);
    this.shape();
    const key = `${look.body}/${look.outfit}`;
    if (key === this.shownKey) {
      this.paint();
      return;
    }
    const tpl = this.factory.ready(look.body, look.outfit);
    if (tpl) {
      this.show(tpl, key);
      return;
    }
    void this.factory
      .template(look.body, look.outfit)
      .then((t) => {
        // only if the look hasn't moved on while it loaded
        if (!this.disposed && `${this.look.body}/${this.look.outfit}` === key) this.show(t, key);
      })
      .catch(() => {
        if (!this.disposed && key !== `${DEFAULT_LOOK.body}/${DEFAULT_LOOK.outfit}`) this.setLook({ ...look, body: DEFAULT_LOOK.body, outfit: DEFAULT_LOOK.outfit });
      });
  }

  /** 0 idle, 1 a walk, 2 a run (motionOf turns a ground speed into this); past 2 the run quickens. */
  setMotion(speed: number): void {
    this.speed = Number.isFinite(speed) ? Math.max(0, Math.min(MOTION_MAX, speed)) : 0;
  }

  setName(name: string): void {
    this.nameEl.textContent = name;
    this.named = name !== '';
    this.tag.visible = this.tagOn && this.named;
  }

  /** v8: whether this character has a name to show over its head (staff and you don't). */
  named = false;
  /** v8: the shadow pool's frame when this character was last updated (shown). */
  seen = -1;

  /** v8: the factory pools the shadows now: this one only places its own. */
  shadowPooled(on: boolean): void {
    if (this.blobMesh) this.blobMesh.visible = !on;
  }
  private readonly plate = document.createElement('span');
  private readonly nameEl = document.createElement('span');
  /** The tag's fade and size step last written (only a change is written). */
  private tagStep = -1;

  /**
   * v8: how far the camera is (m), for the tag's look: full size and strength near, a little
   * smaller and fainter toward the edge of the tags' range. Written in steps, so a tag moving
   * through the crowd touches its style only now and then.
   */
  tagDistance(d: number): void {
    const step = Math.round(THREE.MathUtils.clamp((d - TAG_NEAR) / (LABEL_RANGE - TAG_NEAR), 0, 1) * TAG_STEPS);
    if (step === this.tagStep) return;
    this.tagStep = step;
    const k = step / TAG_STEPS;
    this.plate.style.opacity = (1 - (1 - TAG_FAR_OPACITY) * k).toFixed(2);
    this.plate.style.scale = (1 - (1 - TAG_FAR_SCALE) * k).toFixed(3);
  }

  /** v8: where a worn title goes (under the name, in the plate). */
  get tagPlate(): HTMLElement {
    return this.plate;
  }

  /**
   * The soft shadow under the feet (none for staff, who share one instanced set). RemotePlayers
   * hides it and draws everyone's from its world matrix in one instanced mesh.
   */
  get shadow(): THREE.Mesh | null {
    return this.blobMesh;
  }

  /** Called by the factory's label culling. */
  showTag(on: boolean): void {
    this.tagOn = on;
    this.tag.visible = on && this.named;
  }

  /** The quality changed: the other set of files, on the same character. */
  remodel(): void {
    this.shownKey = '';
    this.setLook(this.look);
  }

  /** A finish over the whole figure (the boutique's forms, people/materials.ts), or null for a person's own. */
  setFinish(f: { body: Patch; head: Patch } | null): void {
    this.finish = f;
    if (this.template) this.dressUp(this.template);
  }

  /** The Look this character is drawn from. */
  get currentLook(): Look {
    return this.look;
  }

  /**
   * v7.2: where a part of the body is now, in the root's frame (see Character.part): the left wrist
   * (the watch is worn there), a little ahead of the face, the front of the chest below the neck,
   * the crown of the head, the right hand. Each from its bone, so a tall body or a short one, a
   * broad one, a pose, all frame the same.
   */
  part(p: BodyPart, out: THREE.Vector3): THREE.Vector3 | null {
    const model = this.model;
    if (!model) return null;
    const [name, dx, dy, dz] = PARTS[p];
    const b = boneOf(model, name);
    if (!b) return null;
    // (the bone brings its own chain up to date; the root only needs its own matrix for the way back)
    this.root.updateWorldMatrix(true, false);
    b.getWorldPosition(out);
    this.root.worldToLocal(out);
    // the offsets grow with the body (the look's height scales the model)
    const s = model.scale.y;
    return out.add(_pt.set(dx * s, dy * s, dz * s));
  }

  /**
   * Act out an emote, or one of a dealer's motions (StaffGesture). v1.10: a knock goes the way the
   * body is thrown, `from` (rotation.y in the world; over backwards if it isn't said).
   */
  gesture(e: EmoteId | StaffGesture | LawGesture, from?: number): void {
    // (cut off in the middle of another: ease over from where that one had got to)
    if (this.act) this.cut(e === 'jump' || e === 'knock' || e === 'punch' || e === 'hit' ? 0.12 : 0.24);
    const way = from === undefined ? Math.PI + (Math.random() - 0.5) * 0.7 : wrap(from - this.root.rotation.y);
    // (a running jump goes off whichever foot is down)
    const side = e === 'jump' ? (this.gaitPhase < 0.5 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1;
    const how: How = { way, side, run: THREE.MathUtils.clamp((this.ground - 1.2) / 2.4, 0, 1), armed: this.gun.kind };
    // (hit again while down: from the floor, not from standing)
    const again = e === 'knock' && this.act?.e === 'knock' && this.act.t > 0.4 && this.act.t < 2;
    this.act = { e, t: again ? 0.4 : 0, fade: 1, ride: this.rideAct(e), how };
    if (this.prop && gestureOf(e)?.prop !== this.prop.id) this.dropProp();
  }

  /**
   * 2.2: hold a pose for as long as it's given (every frame, as it moves), eased into over `secs`;
   * null lets go of it. An emote or a knock plays over it and goes back to it.
   */
  hold(pose: Pose | null, secs = 0.25): void {
    if (pose) {
      if (this.stance) Object.assign(this.stance, { pose, on: true, secs });
      else this.stance = { pose, k: 0, on: true, secs };
    } else if (this.stance) Object.assign(this.stance, { on: false, secs });
  }

  /** The held pose put on the body; what it does to the whole of it. */
  private holdStance(dt: number): Whole | null {
    const s = this.stance!;
    s.k = stepToward(s.k, s.on ? 1 : 0, dt / Math.max(0.01, s.secs));
    if (s.k <= 0 && !s.on) {
      this.stance = null;
      return null;
    }
    const seated = this.seatTop !== null;
    const k = smooth(s.k);
    const kl = seated ? 0 : k * (s.pose.legs ?? 1);
    this.strike(s.pose, k, kl, seated, seated);
    if (seated) return { y: 0, z: 0, flip: 0, spin: 0 };
    return { y: (s.pose.hop ?? 0) * kl, z: (s.pose.glide ?? 0) * kl, flip: (s.pose.flip ?? 0) * kl, spin: (s.pose.spin ?? 0) * kl };
  }

  /** Put a pose on the body: `k` of it above the waist, `kl` of it below; `fixed`: nothing below the waist turns. */
  private strike(pose: Pose, k: number, kl: number, seated: boolean, fixed: boolean): void {
    const legs = !seated && kl > 0 && movesLegs(pose);
    // the legs' lengths, from the pose the mixer gave them, before the hips move (a pose that says
    // nothing about the feet leaves them where they stand: the knees take what the hips do)
    const lens = legs && (pose.footR || pose.footL) ? this.legLengths() : null;
    const body = this.bones.body;
    if (legs && body && (pose.pelvis || pose.bodyAt)) {
      const now = local(body, _w);
      const to = pose.bodyAt ? _v.set(pose.bodyAt[0], pose.bodyAt[1] * this.model!.scale.y, pose.bodyAt[2]) : _v.fromArray(pose.pelvis!).add(now);
      this.shift(body, to.lerpVectors(now, to, kl));
    }
    for (const key of BONE_ORDER) {
      const turn = pose[key];
      if (!turn || (fixed && (key === 'body' || key === 'hips')) || (lens && LEG_BONES.has(key))) continue;
      this.turn(key, turn, key === 'body' || key === 'hips' ? kl : k);
    }
    if (lens) this.plant(pose, kl, lens);
    if (pose.handR || pose.handL) this.hands(pose, k);
  }

  /** Take up an emote's prop (in hand from the next frame). */
  private takeProp(id: PropId): void {
    this.dropProp();
    const mesh = propMesh(id);
    mesh.scale.setScalar(0.001);
    this.root.add(mesh);
    this.prop = { id, mesh };
  }

  private dropProp(): void {
    if (!this.prop) return;
    disposeProp(this.prop.mesh);
    this.prop = null;
  }

  /**
   * Put the prop in hand, where the hands are now (after the flip and the hop): the bills fanned
   * up from the right palm, the cup upright between both hands. It grows in as the emote starts
   * and shrinks away as it ends.
   */
  private holdProp(): void {
    const prop = this.prop!;
    const r = this.arms.R;
    const l = this.arms.L;
    const act = this.act;
    const g = act ? gestureOf(act.e) : null;
    if (!r || !l || !act || !g || !this.model) {
      prop.mesh.visible = false;
      return;
    }
    const mesh = prop.mesh;
    mesh.visible = true;
    mesh.scale.setScalar(Math.max(0.001, smooth(Math.min(1, act.t / 0.3, (g.dur - act.t) / 0.25, act.fade))));
    // (in the root's own frame, which the prop hangs in: on a ride the posing frame is the model's)
    const at = (o: THREE.Object3D, out: THREE.Vector3) => this.root.worldToLocal(o.getWorldPosition(out));
    if (prop.id === 'bills') {
      const q = r.wrist.getWorldQuaternion(_qa).premultiply(this.root.getWorldQuaternion(_qb).invert());
      const palm = _pn.copy(r.palm).applyQuaternion(q);
      const along = _fn.copy(r.along).applyQuaternion(q);
      at(r.wrist, mesh.position).addScaledVector(along, 0.06).addScaledVector(palm, 0.028);
      _fx.crossVectors(along, palm);
      mesh.quaternion.setFromRotationMatrix(_basis.makeBasis(_fx, along, palm));
    } else {
      // (its handles in the hands, not at the wrists: v1.10, it used to hang in front of the face)
      at(r.wrist, mesh.position).add(at(l.wrist, _v)).multiplyScalar(0.5);
      const root = this.root.getWorldQuaternion(_qb).invert();
      for (const a of [r, l]) mesh.position.addScaledVector(_fn.copy(a.along).applyQuaternion(a.wrist.getWorldQuaternion(_qa).premultiply(root)), 0.045);
      mesh.quaternion.copy(this.model.quaternion).multiply(_qa.copy(this.modelQ).invert());
    }
  }

  /**
   * v7: hold a gun (world/arms/models.ts builds it; its muzzle is on its +z, its grip at its
   * origin): 1 in the right hand held out, 2 at the shoulder in both hands, 0 put away (the arms
   * ease back and the model goes when they're down). The model is the caller's to dispose.
   */
  holdGun(kind: 0 | 1 | 2, mesh: THREE.Object3D | null): void {
    const g = this.gun;
    if (mesh !== g.mesh) {
      g.mesh?.removeFromParent();
      g.mesh = mesh;
      if (mesh) {
        mesh.visible = false;
        this.root.add(mesh);
      }
    }
    g.kind = mesh ? kind : 0;
  }

  /**
   * v7: where the gun points, radians up (+) or down. 1.8: through your own `eye` (world space) it's
   * held in sight of it, and `aim` (0-1) brings its sights up onto its line; `dip` (0-1) lowers it
   * to load, `sway` is how much it moves as you walk. v1.10: `yaw` (rotation.y in the world) is which
   * way: on a ride, or on the ground, the body doesn't always face where you look.
   */
  aimGun(pitch: number, own?: { eye: THREE.Vector3 | null; aim: number; dip: number; sway: number }, yaw?: number): void {
    const g = this.gun;
    g.pitch = Math.max(-1.1, Math.min(1.1, pitch));
    g.mine = !!own?.eye;
    g.aim = own?.eye ? own.aim : 0;
    g.dip = own?.dip ?? 0;
    g.sway = own?.sway ?? 1;
    g.own = yaw !== undefined;
    if (yaw !== undefined) g.yaw = yaw;
    // (the camera's own place, kept and not copied: it moves before the body is posed, and a copy would
    // leave the sights a frame behind the eye, low, for anyone moving fast)
    if (own?.eye) g.eye = own.eye;
  }

  /** v7: a shot's kick (the hands jump up and back, and settle). v1.10: the gun comes up for it, `yaw` the way it went (someone else's), and stays up a moment. */
  kick(yaw?: number): void {
    const g = this.gun;
    g.recoil = 1;
    g.hot = HOT_S;
    if (yaw !== undefined && !g.own) g.yaw = yaw;
    if (g.mesh) firedGun(g.mesh);
  }

  /** 1.8: the gun in hand, if one is (its model, GunRig on it). */
  get gunMesh(): THREE.Object3D | null {
    return this.gun.mesh;
  }

  /** v7: the gun's muzzle in world space (its model's +z tip), or null with none in hand. */
  muzzle(out: THREE.Vector3): THREE.Vector3 | null {
    const m = this.gun.mesh;
    if (!m || !m.visible) return null;
    // (fired from the low carry: it's on its way up, and the shot goes from where it's going)
    if (this.gun.up < 0.8 && this.gun.near < 0.5 && this.gun.right > 0.5) return out.copy(this.gun.tip);
    m.updateWorldMatrix(true, false);
    const rig = m.userData as Partial<GunRig>;
    return out.set(0, rig.bore ?? 0, rig.length ?? 0.25).applyMatrix4(m.matrixWorld);
  }

  /** v7.1: the look's height and build on the body (the model scaled from its own size). */
  private readonly baseScale = new THREE.Vector3(1, 1, 1);
  private shape(): void {
    const m = this.model;
    if (!m) return;
    const h = this.look.height ?? 1;
    const b = this.look.build ?? 1;
    m.scale.set(this.baseScale.x * b, this.baseScale.y * h, this.baseScale.z * b);
  }

  /** Turn the head (and a little of the neck) toward a point in world space; null looks ahead. */
  lookAt(p: THREE.Vector3 | null): void {
    if (p) (this.gaze ??= new THREE.Vector3()).copy(p);
    else this.gaze = null;
  }

  /** Which idles are taken when, out of step with anyone given another seed (null: moving, nothing to choose). */
  sway(seed: number | null): void {
    if (seed !== null) this.idleRand = fract(seed * 0.7391);
  }

  /**
   * Sit on a seat whose top is `seatTop` above the feet (the root's own units: metres unless the
   * root is scaled): hips and knees bend until the shins hang onto the floor, the character drops
   * onto the seat (its name tag and bubbles with it) and the forearms come forward onto the
   * table's rail, or the hands to the lap on a seat got onto by itself (`ease`). Null stands up
   * again.
   */
  sit(seatTop: number | null, ease = false): void {
    this.seatTop = seatTop;
    if (seatTop !== null) {
      this.sitAt = seatTop;
      this.lap = ease;
    }
    this.sitEase = ease;
  }

  /** v7.4: down into a crouch (knees bent, hips low, leaning in), or up again. */
  crouch(on: boolean): void {
    this.crouchOn = on;
  }


  /**
   * A still copy of the character as posed now, in its root's frame: skinned on the CPU, for a
   * far-away stand-in (people/far.ts) or a statue. It has the character's own two groups (body,
   * head) and images' coordinates; `lod` 1 is the lighter mesh. Null until its model has loaded.
   */
  bake(lod: 0 | 1 = 1): THREE.BufferGeometry | null {
    const mesh = this.mesh;
    const tpl = this.template;
    if (!mesh || !tpl) return null;
    this.root.updateWorldMatrix(true, false);
    this.root.updateMatrixWorld(true);
    return still(mesh, lod ? tpl.far : tpl.geometry, this.root);
  }

  /** The images this character's two materials read (a statue is cast with their relief). */
  get model3d(): Template | null {
    return this.template;
  }

  /** The idle clip's speed (1 = as made) and where in it to start (0-1), so a crowd breathes out of step. */
  setPace(rate: number, phase: number): void {
    this.pace = { rate, phase };
    this.applyPace();
  }

  update(dt: number): void {
    // (not drawn last frame: whatever it was doing meanwhile is where it is now, not eased into)
    const fresh = this.seen < this.factory.frame - 1;
    this.seen = this.factory.frame;
    if (!this.mixer) {
      // still loading: a gesture made meanwhile runs out rather than playing late
      if (this.act && (this.act.t += dt) > (gestureOf(this.act.e)?.dur ?? 0)) this.act = null;
      return;
    }
    // the mixer only rewrites bones its clips move: undo last frame's gesture first
    for (const [bone, q] of this.posed) bone.quaternion.copy(q);
    this.posed.clear();
    for (const [bone, p] of this.moved) bone.position.copy(p);
    this.moved.clear();
    // the posing works on the body standing where it stands; a flip is put on at the end (and a
    // ride's stance, which ridePose() puts on again, below)
    if (this.model) {
      this.model.position.copy(this.modelAt);
      this.model.quaternion.copy(this.modelQ);
    }
    const riding = this.rideOn(dt);
    const sitting = this.seatTop !== null;
    this.sitK = riding ? 0 : fresh || !(dt > 0) || !this.sitEase ? (sitting ? 1 : 0) : stepToward(this.sitK, sitting ? 1 : 0, dt / SIT_S);
    // (a throne is sat on too, with nothing to ease)
    const sat = riding && this.ride?.spec.stance === 'seat' ? 1 : smooth(this.sitK);
    // idle -> walk -> run, eased so starts and stops cross-fade (a rider stands still on it): with
    // the feet planted where the model's strides are known, else by weight alone
    const s = riding ? 0 : this.speed;
    this.nextIdle();
    this.wayOff(dt, !riding && !sitting && this.speed > 0.02);
    const gait = this.template?.gait;
    if (gait) this.stride(this.wayBack ? -dt : dt, s, gait, 1 - sat, dt);
    else this.blend(dt, Math.min(2, s), 1 - sat);
    this.seat?.setEffectiveWeight(sat);
    this.mixer.update(dt);
    // then the hand posing, each layer on top of the last: legs, body, head, arms
    this.root.updateWorldMatrix(true, false);
    this.root.getWorldQuaternion(_rootQ).invert();
    _frame.copy(this.root.matrixWorld);
    _rootInv.copy(_frame).invert();
    this.gun.frameQ.identity();
    this.gun.frameP.set(0, 0, 0);
    let drop = 0;
    this.legsDone = false;
    if (Math.abs(this.wayYaw) > 0.01) this.faceWay();
    const armed = this.gun.kind > 0 || this.gun.k > 0;
    if (armed) this.aimLayer(dt, riding);
    const act = this.act;
    this.actK = act ? this.actEase(act.t + dt) : 0;
    if (this.sitK > 0) drop = this.sitPose(sat);
    else if (riding) this.model!.position.y = this.modelAt.y + this.ridePose(dt);
    this.lean(dt, this.sitK === 0 && !riding && this.crouchK === 0);
    if (this.crouchOn || this.crouchK > 0) {
      this.crouchK += ((this.crouchOn ? 1 : 0) - this.crouchK) * (1 - Math.exp(-dt * 9));
      if (this.crouchK < 0.005) this.crouchK = 0;
    }
    // (an act of the arms is done crouched; one that moves the legs stands you up into it)
    const down = act && !gestureOf(act.e)?.soft ? 1 - this.actK : 1;
    if (this.crouchK > 0 && this.sitK === 0 && !riding && down > 0) this.crouchPose(down);
    if (armed || this.brace > 0.01) this.bracePose(dt, !act && !riding && this.sitK === 0 && this.crouchK < 0.1);
    this.lookPose(dt);
    this.held = undefined;
    const whole = this.act ? this.perform(dt, riding) : this.stance && !riding ? this.holdStance(dt) : null;
    if (armed) this.gunPose(dt, riding);
    if (!this.legsDone) this.tieLegs();
    this.detail(dt);
    this.carried.q.identity();
    this.carried.p.set(0, 0, 0);
    if (whole) this.carry(whole);
    if (this.cutFrom && this.cutFrom.t < 1) this.easeCut(dt);
    if (this.prop) this.holdProp();
    if (this.gun.mesh) this.placeGun(dt);
    this.settle(drop);
  }

  /**
   * The idles in turn: each starts and ends standing the same way, so when one runs out another
   * takes over without a seam, the first more often than the rest. With something in the hand only
   * the first plays (what holds it is posed on top of that one).
   */
  private nextIdle(): void {
    const now = this.actions[0];
    if (!now || this.idles.length < 2) return;
    const wrapped = now.time < this.idleAt;
    this.idleAt = now.time;
    if (!wrapped) return;
    this.idleRand = (this.idleRand * 9301.7 + 0.2113) % 1;
    const i = this.look.held || this.idleRand < 0.45 ? 0 : 1 + (Math.floor(this.idleRand * 997) % (this.idles.length - 1));
    const next = this.idles[i]!;
    if (next === now) return;
    now.setEffectiveWeight(0);
    next.time = now.time;
    next.timeScale = now.timeScale;
    this.idleAt = next.time;
    this.actions[0] = next;
  }

  /** Idle, walk and run by weight alone, eased (a model whose strides weren't measured); `up` how far from sat down. */
  private blend(dt: number, s: number, up: number): void {
    const target = s <= 1 ? [1 - s, s, 0] : [0, 2 - s, s - 1];
    const k = 1 - Math.exp(-dt * 9);
    for (let i = 0; i < Math.min(3, this.actions.length); i++) {
      this.weights[i] = this.weights[i]! + (target[i]! - this.weights[i]!) * k;
      this.actions[i]?.setEffectiveWeight(this.weights[i]! * up);
    }
    const walk = this.actions[1];
    if (walk) walk.timeScale = 0.85 + 0.3 * Math.min(1, s);
  }

  /**
   * Walking and running with the feet planted. Each clip is played alone about the pace it was
   * recorded at, quickening a little with the speed, and between two of them they're blended and
   * played in step (the same foot forward at the same moment). At every speed the cadence is the
   * one at which the blend's stride covers the ground the body does, so a foot on the floor stays
   * where it was put down. Under a walk, the walk comes in over the idle at its slowest.
   */
  private stride(dt: number, s: number, gait: Gait, up: number, real = dt): void {
    this.ground += (speedOf(s) - this.ground) * (1 - Math.exp(-real * 9));
    const v = this.ground;
    // (the steps grow with the model: its build widens it, the root's scale sizes it all)
    const k = this.root.scale.z * (this.look.build ?? 1);
    const pace = (g: Stride) => (g.length * k) / g.dur;
    const walk = gait[0]!;
    const slowest = walk.alone[0] / walk.dur;
    let i = 0;
    let mix = 0;
    let on = 1;
    let hz = slowest;
    if (v < pace(walk) * walk.alone[0]) {
      // (a blend with the idle shortens the steps more than its weight would say: the walk comes
      // in sooner, so the feet still keep up)
      on = Math.sqrt(v / (pace(walk) * walk.alone[0]));
    } else {
      while (i < gait.length - 1 && v >= pace(gait[i + 1]!) * gait[i + 1]!.alone[0]) i++;
      const now = gait[i]!;
      const next = gait[i + 1];
      const a = pace(now) * now.alone[1];
      if (next && v > a) mix = smooth((v - a) / (pace(next) * next.alone[0] - a));
      hz = Math.min(SPRINT_HZ, v / (k * (now.length + ((next?.length ?? 0) - now.length) * mix)));
    }
    // (`dt` runs backwards for someone walking backwards)
    this.gaitPhase = fract(this.gaitPhase + hz * dt);
    this.weights[0] = 1 - on;
    this.actions[0]!.setEffectiveWeight((1 - on) * up);
    // the clips are posed at the phase by hand (the mixer only blends them)
    gait.forEach((g, n) => {
      const w = n === i ? on * (1 - mix) : n === i + 1 ? mix : 0;
      this.weights[n + 1] = w;
      const act = this.actions[n + 1]!;
      act.setEffectiveWeight(w * up);
      act.timeScale = 0;
      act.time = fract(this.gaitPhase + g.at) * g.dur;
    });
  }

  /**
   * v1.10: which way the ground goes by under someone who faces another way (backing off with a gun
   * up, sidestepping through their own eyes): `wayYaw` is how far the hips turn off the heading to
   * walk along it, `wayBack` that the walk runs backwards. Straight ahead, both are nothing.
   */
  private wayOff(dt: number, on: boolean): void {
    const p = this.root.position;
    const last = this.wayLast;
    let want = 0;
    if (last && dt > 0 && on) {
      const dx = p.x - last.x;
      const dz = p.z - last.z;
      const step = Math.hypot(dx, dz);
      if (step > 0.35 * dt && step < 0.6) {
        const rel = wrap(Math.atan2(dx, dz) - this.root.rotation.y);
        this.wayBack = Math.abs(rel) > (this.wayBack ? 1.65 : 1.95);
        want = this.wayBack ? wrap(rel - Math.PI) : rel;
        want = Math.abs(want) < 0.12 ? 0 : THREE.MathUtils.clamp(want, -1.25, 1.25);
      } else if (step < 0.05 * dt) this.wayBack = false;
    } else this.wayBack = false;
    if (last) {
      last.x = p.x;
      last.z = p.z;
    } else this.wayLast = { x: p.x, z: p.z };
    this.wayYaw += (want - this.wayYaw) * (1 - Math.exp(-dt * 9));
  }

  /** The hips and legs turned to the way it walks, the chest back to the way it faces. */
  private faceWay(): void {
    const m = this.model!;
    m.quaternion.premultiply(_turnQ.setFromEuler(_euler.set(0, this.wayYaw, 0, 'YXZ')));
    m.updateMatrixWorld(true);
    this.turn('torso', [0, -this.wayYaw * 0.5, 0]);
    this.turn('chest', [0, -this.wayYaw * 0.42, 0]);
  }

  /** Keep the pose as drawn, for what's drawn next to ease over from in `dur` seconds. */
  private cut(dur: number): void {
    const bones = this.mesh?.skeleton.bones;
    if (!bones || !this.model) return;
    const c = (this.cutFrom ??= { t: 1, dur, q: [], p: [], mq: new THREE.Quaternion(), mp: new THREE.Vector3() });
    bones.forEach((b, i) => {
      (c.q[i] ??= new THREE.Quaternion()).copy(b.quaternion);
      (c.p[i] ??= new THREE.Vector3()).copy(b.position);
    });
    c.mq.copy(this.model.quaternion);
    c.mp.copy(this.model.position);
    c.t = 0;
    c.dur = dur;
  }

  private easeCut(dt: number): void {
    const c = this.cutFrom!;
    const bones = this.mesh?.skeleton.bones;
    const m = this.model;
    c.t += dt / c.dur;
    if (!bones || !m || c.t >= 1) return;
    const w = smooth(c.t);
    bones.forEach((b, i) => {
      const q = c.q[i];
      const p = c.p[i];
      if (!q || !p) return;
      if (!this.posed.has(b)) this.posed.set(b, this.spareOf(b).copy(b.quaternion));
      b.quaternion.slerpQuaternions(q, _qa.copy(b.quaternion), w);
      if (p.distanceToSquared(b.position) < 1e-8) return;
      this.keepAt(b);
      b.position.lerpVectors(p, _pt.copy(b.position), w);
    });
    m.quaternion.slerpQuaternions(c.mq, _qa.copy(m.quaternion), w);
    m.position.lerpVectors(c.mp, _pt.copy(m.position), w);
    m.updateMatrixWorld(true);
  }

  /** Room for a bone's pose before this frame's posing. */
  private spareOf(bone: THREE.Object3D): THREE.Quaternion {
    let p = this.spare.get(bone);
    if (!p) this.spare.set(bone, (p = new THREE.Quaternion()));
    return p;
  }

  /** Remember where the mixer has a bone, once a frame, before it's moved. */
  private keepAt(bone: THREE.Object3D): void {
    if (this.moved.has(bone)) return;
    let p = this.spareAt.get(bone);
    if (!p) this.spareAt.set(bone, (p = new THREE.Vector3()));
    this.moved.set(bone, p.copy(bone.position));
  }

  /**
   * v8: into a turn the body leans (more the faster it goes), as anyone running round a corner
   * does; the turn rate is read off the root's own heading, so it's the same for you, everyone else
   * and the staff. `on` false eases it out (sitting, riding, crouched: those lean their own way).
   */
  private lean(dt: number, on: boolean): void {
    const yaw = this.root.rotation.y;
    if (!(dt > 0) || Number.isNaN(this.leanYaw)) {
      this.leanYaw = yaw;
      return;
    }
    const d = Math.atan2(Math.sin(yaw - this.leanYaw), Math.cos(yaw - this.leanYaw));
    this.leanYaw = yaw;
    // (a snap round, someone placed somewhere new, isn't a turn)
    const rate = Math.abs(d) < 0.8 ? d / dt : 0;
    this.leanRate += (rate - this.leanRate) * (1 - Math.exp(-dt * 6));
    const want = on ? THREE.MathUtils.clamp(-this.leanRate * this.ground * LEAN, -LEAN_MAX, LEAN_MAX) : 0;
    this.leanK += (want - this.leanK) * (1 - Math.exp(-dt * 8));
    if (Math.abs(this.leanK) > 1e-3) this.turn('body', [0, 0, this.leanK]);
  }

  /**
   * v7.4: the crouch: the hips down, the body leaning in over the knees, the head up. Standing
   * still the feet take a crouching stance; walking, they stay where the walk puts them and the
   * knees bend to reach (a crouched walk).
   */
  private crouchPose(share = 1): void {
    const k = smooth(this.crouchK) * share;
    const lens = this.legLengths();
    const body = this.bones.body;
    if (!lens || !body) return;
    const moving = Math.min(1, this.speed * 2);
    // v1.10: still, with a gun out, it's down onto the right knee, the back straighter behind the sights
    const g = this.gun;
    const knee = (g.kind || g.k > 0 ? g.k * g.right : 0) * (1 - moving);
    const drop = 0.34 - 0.08 * moving + 0.13 * knee;
    this.shift(body, _v.set(0, -drop * k, (-0.05 + 0.02 * knee) * k).add(local(body, _w)));
    this.turn('body', [0.34 + 0.08 * moving - 0.2 * knee, 0, 0], k);
    this.turn('chest', [0.1 - 0.04 * knee, 0, 0], k);
    this.turn('head', [-0.36 + 0.2 * knee, 0, 0], k);
    if (knee > 0) {
      const mixed = (a: Foot, b: Foot): Foot => {
        const m = (x: number, y: number) => x + (y - x) * knee;
        return { at: [m(a.at[0], b.at[0]), m(a.at[1], b.at[1]), m(a.at[2], b.at[2])], toe: m(a.toe ?? 0, b.toe ?? 0), heel: m(a.heel ?? 0, b.heel ?? 0), knee: [m(a.knee![0], b.knee![0]), m(a.knee![1], b.knee![1]), m(a.knee![2], b.knee![2])], free: b.free === undefined ? undefined : b.free * knee };
      };
      this.plant({ footR: mixed(CROUCH.footR!, KNEEL.footR!), footL: mixed(CROUCH.footL!, KNEEL.footL!) }, k * (1 - moving), lens);
    } else this.plant(CROUCH, k * (1 - moving), lens);
  }

  /**
   * Pose the body for the emote being acted out; returns what it does to the whole body. On a ride
   * it's done as rideAct() chose: stepped off beside it (the legs and the whole body the emote's as
   * the step is made), standing on the deck (the arms and head; a hop takes the ride up too), or
   * the seated version, the upper body only on top of the stance.
   */
  private perform(dt: number, riding = false): Whole | null {
    const act = this.act!;
    const g = gestureOf(act.e);
    act.t += dt;
    if (!g || act.t >= g.dur || !this.model) {
      this.act = null;
      this.dropProp();
      return null;
    }
    const mode = riding ? (act.ride ?? 'upper') : null;
    const seated = this.seatTop !== null || mode === 'upper';
    // (on the deck, the upper-body version: the feet are on the ride)
    const deck = mode === 'on' || mode === 'ollie';
    const pose = g.pose(act.t, seated || deck, act.how);
    // how much the legs are the emote's: stepping off a ride, they come to it as the step is made
    // (v1.10: an emote of the arms has them only while you stand; a running jump gives them back to the run)
    // (far off, nobody sees the knees give: a crowd that claps costs what it did)
    const still = g.soft ? (this.afar ? 0 : (1 - smooth(Math.min(1, this.ground))) * (1 - this.crouchK)) : 1;
    const ground = (deck ? 0 : mode === 'off' ? smooth(this.rideStep) : 1) * still * (pose.legs ?? 1);
    const legs = !seated && ground > 0 && movesLegs(pose);
    // walking off ends a dance: it fades from wherever it had got to (not in mid-air)
    if (act.fade < 1 || (legs && !g.soft && this.speed > DANCE_WALK && !pose.flip)) {
      act.fade -= dt / 0.3;
      if (act.fade <= 0) {
        this.act = null;
        this.dropProp();
        return null;
      }
    }
    // ease into the pose and back out of it
    const k = this.actEase(act.t);
    const kl = k * ground;
    this.held = pose.gun;
    this.strike(pose, k, kl, seated, seated || deck);
    if (g.prop && this.prop?.id !== g.prop) this.takeProp(g.prop);
    if (seated) return { y: 0, z: 0, flip: 0, spin: 0 };
    if (deck) {
      // an ollie: the ride goes up with you (never down through the floor)
      const y = (pose.hop ?? 0) * k;
      this.ride?.raise(Math.max(0, y));
      // (v1.10: the knees go with it, down before it and drawn up under you at the top)
      this.rideDip = (-(pose.pelvis?.[1] ?? 0) + 0.3 * (pose.hop ?? 0)) * k;
      return { y, z: 0, flip: 0, spin: 0 };
    }
    return { y: (pose.hop ?? 0) * kl, z: (pose.glide ?? 0) * kl, flip: (pose.flip ?? 0) * kl, spin: (pose.spin ?? 0) * kl };
  }

  /** How much of the body the act has `t` seconds in: eased into, eased out of, faded if it's walked off. */
  private actEase(t: number): number {
    const act = this.act!;
    const g = gestureOf(act.e);
    if (!g) return 0;
    const [into, out] = g.ease ?? EASE;
    return smooth(Math.min(1, t / into)) * smooth(THREE.MathUtils.clamp((g.dur - t) / out, 0, 1)) * smooth(Math.max(0, act.fade));
  }

  /**
   * v1.10: what the gun is doing, before the body is posed round it (a rider turns to it first): the
   * arms on it or off it, up on the aim (yours while you look down it, anyone's for a moment after a
   * shot) or carried low, slung for an emote, and which way it points off the body's heading.
   */
  private aimLayer(dt: number, riding: boolean): void {
    const g = this.gun;
    const ease = (r: number) => 1 - Math.exp(-dt * r);
    g.k += ((g.kind ? 1 : 0) - g.k) * ease(10);
    if (!g.kind && g.k < 0.02) g.k = 0;
    g.recoil = Math.max(0, g.recoil - dt * 7);
    g.hot = Math.max(0, g.hot - dt);
    if (!g.own && !g.hot && g.up < 0.05) g.yaw = Number.NaN;
    const act = this.act?.e;
    const emote = act !== undefined && act in GESTURES;
    const free = act === undefined || act === 'jump' || act === 'hit' || act === 'knock';
    // (a knock says for itself what each hand does: `held`, once it's posed)
    if (act !== 'knock') {
      g.right += ((free ? 1 : 0) - g.right) * ease(14);
      g.left += ((free ? 1 : 0) - g.left) * ease(14);
    }
    g.slung += ((emote ? 1 : 0) - g.slung) * ease(emote ? 11 : 9);
    if (g.slung < 0.004) g.slung = 0;
    g.near += ((g.mine ? 1 : 0) - g.near) * ease(12);
    // (up fast, down slowly)
    const up = g.hot > 0 || g.aim > 0.02;
    g.up += ((up ? 1 : 0) - g.up) * ease(up ? 18 : 5);
    const turn = Number.isNaN(g.yaw) ? 0 : wrap(g.yaw - this.root.rotation.y);
    if (g.mine) g.turn = turn;
    else g.turn = wrap(g.turn + wrap(turn - g.turn) * ease(18));
    const run = riding ? 0 : smooth(THREE.MathUtils.clamp((this.speed - 1.15) / 0.5, 0, 1));
    g.port += (run * (1 - Math.max(g.up, g.near)) - g.port) * ease(8);
    // one hand for a pistol: the other's on the bar, or free to run with
    const bar = riding && this.ride!.spec.stance !== 'side' && this.rideStep < 0.5;
    const one = g.kind === 1 && !g.mine && (bar || g.port > 0.3) ? 1 : 0;
    g.one += (one - g.one) * ease(9);
  }

  /**
   * v7: the arms holding a gun, eased in by gun.k: a pistol out in both hands, or a long gun's
   * stock at the right shoulder (the rotary at the hip); raised or lowered with the aim, jumping
   * with a shot's kick. 1.8: the gun is placed first and both hands are put on it, the right round
   * its grip and the left where the model says (GunRig.grip2): under the fore-end, going with the
   * pump, or round an upright grip. Aiming in, its sights come up onto the line from your eye.
   * v1.10: it points where it's aimed whichever way the body faces (a rider's stands across the
   * board): the waist and the chest turn to it, the left shoulder first, and the head looks along it.
   * Not firing it's carried: low across the body with both hands on it, up across the chest at a run.
   */
  private gunPose(dt: number, riding: boolean): void {
    const g = this.gun;
    if (this.held) {
      g.right = this.held.right;
      g.left = this.held.left;
    }
    if (g.k <= 0 || this.seatTop !== null) return;
    const onGun = g.k * Math.max(g.right, 0);
    if (onGun <= 0.001 && g.left <= 0.001) return;
    const rig = g.mesh?.userData as GunRig | undefined;
    const r = this.arms.R;
    const l = this.arms.L;
    if (!r || !l) return;
    if (!rig) {
      // (put away: the hands let go of where they last held it)
      if (g.pose) this.gunHands(g.pose, onGun, g.k * g.left * (1 - g.one));
      return;
    }
    const long = g.kind === 2;
    const hip = long && rig.butt === null;
    const up = Math.max(smooth(g.up), g.near, this.held?.up ?? 0);
    // the way it points, off the way the hips face
    if (riding) {
      g.frameQ.copy(this.model!.quaternion);
      g.frameP.copy(this.model!.position);
    }
    const a = wrap(g.turn - (riding ? this.rideTurn : 0));
    // --- the body behind it
    const twist = g.k * Math.max(g.right, g.left) * (this.held?.twist ?? 1);
    const blade = hip ? 0.3 : long ? 0.52 : 0.1 + 0.3 * g.one;
    const own = a - (long ? 0.28 : 0.1) * (1 - g.aim * 0.5);
    const raised = THREE.MathUtils.lerp(THREE.MathUtils.clamp(a - blade, -1.15, 1.25), THREE.MathUtils.clamp(own, -1.3, 1.3), g.near);
    const carried = THREE.MathUtils.clamp(a, -1.3, 1.5) * 0.55 - (long ? 0.1 : 0);
    const chest = (carried + (raised - carried) * up) * twist;
    const lean = up * (1 - g.near) * (this.held ? 0 : 0.07) - g.pitch * up * 0.2;
    this.turn('torso', [lean * twist, chest * 0.45, 0]);
    this.turn('chest', [lean * 0.6 * twist, chest * 0.55, 0]);
    // the head stays on what it's aimed at, down to the stock behind a long gun's sights
    const face = (THREE.MathUtils.clamp(a, -2, 2) - 0) * (riding ? 1 : Math.max(up, 0.5)) * twist - chest;
    const look = THREE.MathUtils.clamp(face, -1.25, 1.25);
    const cheek = long && !hip ? up * (1 - g.near) * twist : 0;
    this.turn('neck', [0.1 * cheek - lean * 0.6, look * 0.4, 0]);
    this.turn('head', [0.06 * cheek - lean * 0.6 - g.pitch * 0.35 * up * (1 - g.near), look * 0.6, 0.17 * cheek]);
    // --- the gun's place
    const right = local(r.upper, _sh);
    const mid = _gm0.copy(local(l.upper, _mid)).add(right).multiplyScalar(0.5);
    const len = right.distanceTo(local(r.lower, _el)) + _el.distanceTo(local(r.wrist, _wr));
    const size = len / 0.56;
    const S = _gs.copy(right);
    // held up: the stock in the shoulder, a pistol out on the eye's line, the rotary at the hip
    const lift = g.pitch + (g.kind === 1 ? 0.17 : 0.05) * g.recoil * (1 - 0.55 * g.aim) - 0.5 * g.dip - (1 - Math.min(1, g.k * 1.05)) * 1.1;
    gunBasis(a, lift, _gx, _gy, _gf);
    const at = g.at;
    if (hip) at.copy(S).addScaledVector(_gf, 0.13 * size).addScaledVector(_gy, -0.33 * size).addScaledVector(_gx, 0.03);
    else if (long) at.copy(S).addScaledVector(_gf, 0.055 * size - rig.butt!).addScaledVector(_gy, 0.012 * size).addScaledVector(_gx, 0.05 * size);
    else {
      at.copy(mid).addScaledVector(_gf, 0.47 * size).addScaledVector(_gy, 0.09 * size).addScaledVector(_gx, -0.02 * size);
      if (g.one > 0) at.lerp(_ga.copy(S).addScaledVector(_gf, 0.5 * size).addScaledVector(_gy, 0.08 * size).addScaledVector(_gx, 0.07 * size), g.one);
    }
    g.tip.copy(at).addScaledVector(_gf, rig.length).addScaledVector(_gy, rig.bore).applyMatrix4(_frame);
    if (g.near > 0.01) {
      // through your own eyes: low on the right of what you see
      const eye = _ge.copy(g.eye).applyMatrix4(_rootInv);
      const [ex, ey, ez] = !long ? [-0.085, -0.135, 0.43] : hip ? [-0.15, -0.31, 0.3] : [-0.1, -0.205, 0.27];
      at.lerp(_ga.copy(eye).addScaledVector(_gy, ey).addScaledVector(_gf, ez).addScaledVector(_gx, ex), g.near);
      if (g.aim > 0) at.lerp(_ga.copy(eye).addScaledVector(_gf, rig.eye).addScaledVector(_gy, -rig.sight), g.aim);
      // (further off than this arm is long, it comes back along its own line till the hand is on it)
      const w = _ga.copy(at).addScaledVector(_gf, GRIP_AT[0]).addScaledVector(_gy, GRIP_AT[1]).addScaledVector(_gx, GRIP_AT[2]).sub(S);
      const b = w.dot(_gf);
      const c = w.lengthSq() - (len * 0.985) ** 2;
      if (c > 0 && b > 0) at.addScaledVector(_gf, -g.near * Math.min(0.16, b - Math.sqrt(Math.max(0, b * b - c))));
    }
    if (up < 0.999) {
      // carried: the muzzle down across the body, or up across the chest at a run
      const p = long && !hip ? g.port : 0;
      const m = THREE.MathUtils.lerp;
      const yaw = chest + (hip ? 0.22 : long ? m(0.72, 1.0, p) : 0.12 * (1 - g.one));
      const pitch = hip ? -0.34 : long ? m(-0.72, 0.62, p) : m(-0.95, -1.05, g.one);
      gunBasis(chest, 0, _cx, _cy, _cf);
      const to = _ga;
      if (hip) to.copy(S).addScaledVector(_cf, 0.16 * size).addScaledVector(_cy, -0.4 * size).addScaledVector(_cx, 0.06 * size);
      else if (long) to.copy(S).addScaledVector(_cf, m(0.17, 0.2, p) * size).addScaledVector(_cy, m(-0.2, -0.36, p) * size).addScaledVector(_cx, m(-0.01, 0.05, p) * size);
      else to.copy(mid).addScaledVector(_cf, 0.27 * size).addScaledVector(_cy, -0.36 * size).lerp(_ge.copy(S).addScaledVector(_cf, 0.2 * size).addScaledVector(_cy, -0.42 * size).addScaledVector(_cx, -0.05 * size), g.one);
      at.lerpVectors(to, at, up);
      gunBasis(yaw + wrap(a - yaw) * up, m(pitch, lift, up), _gx, _gy, _gf);
    }
    // it goes with your steps, and breathes when you stand; steady when you aim
    g.beat += dt * (1.6 + this.speed * 6);
    const loose = g.near * g.sway * (1 - g.aim) * (0.0022 + 0.0065 * Math.min(1, this.speed));
    at.addScaledVector(_gx, Math.sin(g.beat) * loose);
    at.addScaledVector(_gy, -Math.abs(Math.cos(g.beat)) * loose - 0.07 * g.dip);
    if (g.near < 1) {
      const step = this.gaitPhase * Math.PI * 2;
      const go = riding ? 0 : (1 - g.near) * Math.min(1.6, this.speed) * (1 - 0.65 * up);
      at.y += (Math.sin(step * 2) * 0.011 + (1 - Math.min(1, this.speed)) * Math.sin(g.beat) * 0.003) * (1 - g.near) * Math.max(go, 0.3);
      at.addScaledVector(_gx, Math.sin(step) * 0.012 * go);
    }
    at.addScaledVector(_gf, -0.035 * g.recoil * (1 - 0.4 * g.aim));
    // --- both hands on it: a point off the grip (ahead, up, to its left), as the hands are given
    // (the left's mirrored)
    const place = (side: number, ahead: number, high: number, left: number): Vec => {
      const q = _ga.copy(at).addScaledVector(_gf, ahead).addScaledVector(_gy, high).addScaledVector(_gx, left);
      return [q.x * side, q.y, q.z];
    };
    // (a direction made of the gun's left, up and ahead)
    const way = (side: number, x: number, y: number, z: number): Vec => {
      const q = _ga.set(0, 0, 0).addScaledVector(_gx, x).addScaledVector(_gy, y).addScaledVector(_gf, z);
      return [q.x * side, q.y, q.z];
    };
    // (elbows hang: down and out, whichever way the gun points)
    const elbow = (side: number, x: number, y: number, back = 0): Vec => {
      const h = Math.hypot(_gx.x, _gx.z) || 1;
      return [((_gx.x * x + _gx.z * back) / h) * side, y, (_gx.z * x - _gx.x * back) / h];
    };
    const low = 1 - up;
    const [ga, gu, gl] = GRIP_AT;
    const handR: Hand = { place: place(1, ga, gu, gl), elbow: elbow(1, -1 + 0.45 * low, (long ? -0.5 : -0.7) - 0.4 * low, (long ? 0.5 : 0.8 * g.one + 0.2) * low), palm: way(1, 1, 0, 0), fingers: way(1, 0, 0, 1), fist: 0.86, thumb: 'tuck' };
    const hold = rig.grip2;
    let handL: Hand;
    if (!hold) handL = { place: place(-1, ga + 0.018, gu - 0.022, 0.034), elbow: elbow(-1, 1, -0.8), palm: way(-1, -1, 0.1, 0.1), fingers: way(-1, -0.35, 0, 1), fist: 0.72, thumb: 'tuck' };
    else if (hold.upright) handL = { place: place(-1, hold.z - 0.078, hold.y, -gl), elbow: elbow(-1, 1, -0.9), palm: way(-1, -1, 0, 0), fingers: way(-1, 0, 0, 1), fist: 0.86, thumb: 'tuck' };
    // (the palm up under it, the fingers up its far side)
    else handL = { place: place(-1, hold.z - g.pump - 0.055, hold.y - 0.03, 0.058), elbow: elbow(-1, 0.8, -1), palm: way(-1, -0.12, 1, 0), fingers: way(-1, -0.72, 0, 0.7), fist: 0.52 };
    g.pose = { r: handR, l: handL };
    this.gunHands(g.pose, onGun, g.k * g.left * (1 - g.one));
  }

  /** Each hand onto the gun by its own share. */
  private gunHands(pose: { r: Hand; l: Hand }, kr: number, kl: number): void {
    const r = this.arms.R!;
    const l = this.arms.L!;
    const right = local(r.upper, _sh);
    const mid = local(l.upper, _mid).add(right).multiplyScalar(0.5);
    const len = right.distanceTo(local(r.lower, _el)) + _el.distanceTo(local(r.wrist, _wr));
    if (kr > 0.001) this.arm(r, 1, pose.r, mid, len, kr);
    if (kl > 0.001) this.arm(l, -1, pose.l, mid, len, kl);
  }

  /**
   * v7: the gun in the right hand. v1.10: it's rigid in it, whatever the arm is doing (thrown out
   * in a fall, half way up), and exactly on the aim once the arms are on it; slung across the back,
   * or in the holster at the hip, while an emote has the hands.
   */
  private placeGun(dt: number): void {
    const g = this.gun;
    const mesh = g.mesh!;
    g.pump = animateGun(mesh, dt);
    const r = this.arms.R;
    if (!r || !this.model || g.k < 0.3) {
      mesh.visible = false;
      return;
    }
    // (not drawn while you look through its scope: the view through it is the screen's, arms/)
    mesh.visible = !(mesh.userData as GunRig).scoped;
    const at = (o: THREE.Object3D, out: THREE.Vector3) => this.root.worldToLocal(o.getWorldPosition(out));
    const turnOf = (o: THREE.Object3D, out: THREE.Quaternion) => o.getWorldQuaternion(out).premultiply(_qb.copy(_rootW).invert());
    this.root.getWorldQuaternion(_rootW);
    const wrist = at(r.wrist, _gw);
    // as the hand has it: its left is the palm's way, its muzzle the way the fingers point
    turnOf(r.wrist, _qc);
    _gx.copy(r.palm).applyQuaternion(_qc);
    _gf.copy(r.along).applyQuaternion(_qc);
    _gy.crossVectors(_gf, _gx).normalize();
    const [ga, gu, gl] = GRIP_AT;
    mesh.position.copy(wrist).addScaledVector(_gf, -ga).addScaledVector(_gy, -gu).addScaledVector(_gx, -gl);
    mesh.quaternion.setFromRotationMatrix(_gm.makeBasis(_gx, _gy, _gf));
    // (aimed in it's exactly on the eye's line, though a short arm stops a little before it)
    if (g.near > 0.5 && g.aim > 0 && !this.act) {
      gunBasis(g.turn, g.pitch + (g.kind === 1 ? 0.17 : 0.05) * g.recoil * (1 - 0.55 * g.aim) - 0.5 * g.dip, _gx, _gy, _gf);
      mesh.quaternion.slerp(_qc.setFromRotationMatrix(_gm.makeBasis(_gx, _gy, _gf)), g.aim);
      _ga.copy(g.at).applyQuaternion(g.frameQ).add(g.frameP).applyQuaternion(this.carried.q).add(this.carried.p);
      mesh.position.lerp(_ga, g.aim);
    }
    const slung = smooth(g.slung);
    if (slung <= 0) return;
    const back = this.bones.chest;
    const hips = this.bones.hips;
    if (!back || !hips) return;
    if (g.kind === 2) {
      // across the back, the muzzle up over the left shoulder, flat against it
      turnOf(back, _qc).multiply(_qd.copy(this.chestRest).invert());
      _gf.set(0.5, 0.86, 0.04).normalize().applyQuaternion(_qc);
      _gx.set(0, 0, 1).applyQuaternion(_qc);
      _gx.addScaledVector(_gf, -_gx.dot(_gf)).normalize();
      _ga.set(-0.07, -0.06, (mesh.userData as GunRig).butt === null ? -0.27 : -0.2).applyQuaternion(_qc).add(at(back, _gw));
    } else {
      turnOf(hips, _qc).multiply(_qd.copy(this.hipsRest).invert());
      _gf.set(0, -1, 0.12).normalize().applyQuaternion(_qc);
      _gx.set(1, 0, 0).applyQuaternion(_qc);
      _ga.set(-0.19, 0.03, 0.01).applyQuaternion(_qc).add(at(hips, _gw));
    }
    _gy.crossVectors(_gf, _gx);
    mesh.position.lerp(_ga, slung);
    mesh.quaternion.slerp(_qc.setFromRotationMatrix(_gm.makeBasis(_gx, _gy, _gf)), slung);
  }

  /** v1.10: standing with a gun up to fire: the left foot ahead, the right set back and turned out, the knees soft. */
  private bracePose(dt: number, on: boolean): void {
    const g = this.gun;
    const want = on ? Math.max(smooth(g.up), g.near * g.aim) * g.k * (1 - Math.min(1, this.speed * 2.5)) : 0;
    this.brace += (want - this.brace) * (1 - Math.exp(-dt * 11));
    if (this.brace < 0.01) return;
    const lens = this.legLengths();
    const body = this.bones.body;
    if (!lens || !body) return;
    this.shift(body, _v.set(0, -0.045 * this.brace, 0.02 * this.brace).add(local(body, _w)));
    this.plant(BRACE, this.brace, lens);
  }

  /** Lift, glide, flip and spin the whole model (about PIVOT, the middle of the body). */
  private carry(w: Whole): void {
    const m = this.model;
    if (!m) return;
    if (w.flip || w.spin) {
      _turnQ.setFromEuler(_euler.set(w.flip, w.spin, 0, 'YXZ'));
      _pv.fromArray(PIVOT);
      m.position.sub(_pv).applyQuaternion(_turnQ).add(_pv);
      m.quaternion.premultiply(_turnQ);
      this.carried.q.copy(_turnQ);
      this.carried.p.copy(_pv).sub(_pv.applyQuaternion(_turnQ));
    }
    m.position.y += w.y;
    m.position.z += w.z;
    this.carried.p.y += w.y;
    this.carried.p.z += w.z;
  }

  /** Move a bone's joint to `to` (the character's frame); the mixer's place for it comes back next frame. */
  private shift(bone: THREE.Object3D, to: THREE.Vector3): void {
    if (!bone.parent) return;
    this.keepAt(bone);
    bone.parent.updateWorldMatrix(true, false);
    bone.position.copy(bone.parent.worldToLocal(_pt.copy(to).applyMatrix4(_frame)));
  }

  /** Each leg's thigh and shin (knee to the foot's joint), at this character's size. */
  private legLengths(): Record<'R' | 'L', [number, number]> | null {
    const tpl = this.template;
    if (!tpl || !this.legsIK.R || !this.legsIK.L || !this.model) return null;
    const s = this.model.scale.y;
    const len: [number, number] = [tpl.leg[0] * s, tpl.leg[1] * s];
    return { R: len, L: len };
  }

  /**
   * The legs onto the feet, where nothing else has put them there: the thigh and the shin turned so
   * that they meet the ankle where the clips (or a blend of them, or a turn of the hips) left it,
   * the knee bending the way it was. A foot further off than the leg is long comes up to it.
   */
  private tieLegs(): void {
    const lens = this.legLengths();
    if (!lens) return;
    for (const side of ['R', 'L'] as const) {
      const leg = this.legsIK[side]!;
      const [a, b] = lens[side];
      const H = local(leg.thigh, _sh);
      const K0 = local(leg.shin, _el);
      const F = local(leg.foot, _wr);
      const u = _u.subVectors(F, H);
      const far = u.length();
      const d = THREE.MathUtils.clamp(far, Math.abs(a - b) + 1e-4, (a + b) * 0.9995);
      u.normalize();
      const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
      // the way the knee points now; a leg gone straight bends ahead, over the toes
      const out = _hint.subVectors(K0, H);
      out.addScaledVector(u, -out.dot(u));
      const ahead = _fn.set(0, 1, 0).applyQuaternion(spin(leg.foot, _qa));
      ahead.addScaledVector(u, -ahead.dot(u)).normalize();
      out.addScaledVector(ahead, 0.02).normalize();
      const K = _e1.copy(H).addScaledVector(u, a * cos).addScaledVector(out, a * Math.sqrt(1 - cos * cos));
      this.rotate(leg.thigh, _qa.setFromUnitVectors(_d0.subVectors(K0, H).normalize(), _d1.subVectors(K, H).normalize()));
      const end = _t.copy(H).addScaledVector(u, d);
      this.point(leg.shin, _d0.subVectors(end, local(leg.shin, _el)).normalize());
      if (Math.abs(far - d) > 1e-4) this.shift(leg.foot, end);
    }
  }

  /**
   * Put the feet where the pose wants them and bend the legs to reach: each thigh points at a
   * knee found where both bones' lengths meet (out toward Foot.knee), turned about its length so
   * the knee's own hinge lies square to the bend; the shin then points at the foot. A foot out of
   * reach comes up to the leg instead. Each foot is laid flat, turned to its toe angle and rocked
   * onto its ball for a raised heel.
   */
  private plant(pose: Pose, k: number, lens: Record<'R' | 'L', [number, number]>): void {
    this.legsDone = true;
    for (const [side, m] of [['R', 1], ['L', -1]] as const) {
      const leg = this.legsIK[side]!;
      const f: Foot = (side === 'R' ? pose.footR : pose.footL) ?? { at: [-0.1, 0, 0.05], toe: 0.14 };
      const [a, b] = lens[side];
      // where the heel goes: from where the mixer stands it, `k` of the way to the pose's place
      const now = local(leg.foot, _wr);
      const heel = (f.heel ?? 0) * k;
      const toe = (f.toe ?? 0) * m;
      const fwd = _fn.set(-Math.sin(toe), 0, Math.cos(toe));
      const T = _t.set(f.at[0] * m, leg.footY + f.at[1], f.at[2]);
      // (a heel up off the ball of the foot, unless it's the ankle's own place that's given)
      const ball = BALL * (1 - (f.free ?? 0));
      if (heel > 0 && ball > 0) T.addScaledVector(fwd, ball * (1 - Math.cos(heel))).setY(T.y + ball * Math.sin(heel));
      // (and wherever it's put, neither its toes nor its heel go through the floor)
      if (f.free !== undefined) T.y = Math.max(T.y, leg.footY * Math.cos(heel) + (heel > 0 ? TIP * Math.sin(heel) : -0.075 * Math.sin(heel)));
      T.lerpVectors(now, T, k);
      // the knee
      const H = local(leg.thigh, _sh);
      const u = _u.subVectors(T, H);
      const d = THREE.MathUtils.clamp(u.length(), Math.abs(a - b) + 1e-4, (a + b) * 0.999);
      u.normalize();
      T.copy(H).addScaledVector(u, d);
      const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
      const out = mirrored(f.knee ?? KNEE, m, _hint);
      out.addScaledVector(u, -out.dot(u));
      if (out.lengthSq() < 1e-8) out.set(0, 0, 1);
      out.normalize();
      if (f.free !== undefined) {
        // (nor does a knee: one that would is swung out to the side, as far as it takes)
        const flat = Math.sqrt(Math.max(1e-6, 1 - u.y * u.y));
        const least = (KNEE_R - (H.y + u.y * a * cos)) / (a * Math.sqrt(1 - cos * cos) + 1e-6) / flat;
        if (out.y / flat < least) {
          const c = Math.min(1, least);
          const up = _e1.set(0, 1, 0).addScaledVector(u, -u.y).divideScalar(flat);
          out.crossVectors(u, up);
          out.multiplyScalar((out.x * m < 0 ? 1 : -1) * Math.sqrt(1 - c * c)).addScaledVector(up, c);
        }
      }
      const K = _e1.copy(H).addScaledVector(u, a * cos).addScaledVector(out, a * Math.sqrt(1 - cos * cos));
      // the thigh onto the knee, its hinge square to the bend
      const dir0 = _y.set(0, 1, 0).applyQuaternion(spin(leg.thigh, _qa));
      const dir1 = _d1.subVectors(K, H).normalize();
      frame(dir0, _h0.copy(leg.hinge).applyQuaternion(_qa), _qb);
      this.rotate(leg.thigh, frame(dir1, _h1.crossVectors(out, u), _qa).multiply(_qb.invert()));
      // the shin onto the foot
      this.point(leg.shin, _d0.subVectors(T, local(leg.shin, _el)).normalize());
      // the foot: to the ankle, laid flat (the idle may have its heel up just now), turned to face its
      // way and rocked onto its ball
      this.shift(leg.foot, T);
      _qc.setFromUnitVectors(_h0.copy(leg.sole).applyQuaternion(spin(leg.foot, _qa)).normalize(), _y.set(0, 1, 0));
      this.rotate(leg.foot, _qb.identity().slerp(_qc, k));
      const f0 = _dir.set(0, 1, 0).applyQuaternion(spin(leg.foot, _qa)).setY(0);
      if (f0.lengthSq() < 1e-6) continue;
      _qb.setFromUnitVectors(f0.normalize(), fwd);
      _qc.identity().slerp(_qb, k);
      if (heel !== 0) _qc.premultiply(_qd.setFromAxisAngle(_ax.crossVectors(_y.set(0, 1, 0), fwd).normalize(), heel));
      this.rotate(leg.foot, _qc);
    }
  }

  /**
   * Turn one bone about the character's own axes (x left, y up, z forward) on top of its pose
   * now, by Euler angles (see Turn) scaled by `k`.
   */
  private turn(key: BoneKey, t: Turn, k = 1): void {
    const bone = this.bones[key];
    if (bone) this.rotate(bone, _turnQ.setFromEuler(_euler.set(t[0] * k, t[1] * k, t[2] * k, 'YXZ')));
  }

  /**
   * Turn a bone about its joint by `q`, a rotation in the character's own frame, on top of its
   * pose now: the turn is carried into the bone's parent frame and put in front of its local
   * rotation. The pose before the frame's first turn is kept; update() puts it back.
   *
   * v1.10: nothing under it is brought up to date here (seventy bones for every turn): whoever asks
   * where a bone is asks with getWorld...(), which works its way down to that one bone, and the
   * frame's own render does them all once.
   */
  private rotate(bone: THREE.Object3D, q: THREE.Quaternion): void {
    if (!bone.parent) return;
    bone.parent.getWorldQuaternion(_parentQ).premultiply(_rootQ);
    _localQ.copy(q).premultiply(_invQ.copy(_parentQ).invert()).multiply(_parentQ);
    if (!this.posed.has(bone)) this.posed.set(bone, this.spareOf(bone).copy(bone.quaternion));
    bone.quaternion.premultiply(_localQ);
  }

  /** Turn a bone about its joint until it points along `dir` (the character's frame, unit length). */
  private point(bone: THREE.Object3D, dir: THREE.Vector3): void {
    // every bone of these rigs runs along its own +y
    const y = _y.set(0, 1, 0).applyQuaternion(spin(bone, _qd));
    this.rotate(bone, _qd.setFromUnitVectors(y, dir));
  }

  /** Both hands of an emote's pose, measured from the middle of the shoulders in arm lengths. */
  private hands(pose: Pose, k: number): void {
    const r = this.arms.R;
    const l = this.arms.L;
    if (!r || !l) return;
    const right = local(r.upper, _sh);
    const mid = local(l.upper, _mid).add(right).multiplyScalar(0.5);
    const len = right.distanceTo(local(r.lower, _el)) + _el.distanceTo(local(r.wrist, _wr));
    // the chest's turn from the idle pose, for hands that go with it
    const chest = this.bones.chest;
    if (chest) spin(chest, _qChest).multiply(_qa.copy(this.chestRest).invert());
    else _qChest.identity();
    if (pose.handR) this.arm(r, 1, pose.handR, mid, len, k);
    if (pose.handL) this.arm(l, -1, pose.handL, mid, len, k);
  }

  /** One arm to a hand, or to a mix of two (each solved in full, then blended), eased in by `k`. */
  private arm(arm: Arm, m: number, h: Hand | HandMix, mid: THREE.Vector3, len: number, k: number): void {
    arm.bones.forEach((b, i) => arm.from[i]!.copy(b.quaternion));
    if ('w' in h) {
      this.reach(arm, m, h.a, mid, len);
      arm.bones.forEach((b, i) => {
        arm.mixed[i]!.copy(b.quaternion);
        b.quaternion.copy(arm.from[i]!);
      });
      this.reach(arm, m, h.b, mid, len);
      arm.bones.forEach((b, i) => b.quaternion.slerpQuaternions(arm.mixed[i]!, _qa.copy(b.quaternion), h.w));
    } else {
      this.reach(arm, m, h, mid, len);
    }
    if (k < 1) {
      arm.bones.forEach((bone, i) => bone.quaternion.slerpQuaternions(arm.from[i]!, _qa.copy(bone.quaternion), k));
    }
  }

  /**
   * Put one arm where an emote wants it (see Hand): the elbow and the wrist first, then the palm,
   * then the fingers. The upper arm turns about its length until the elbow's own hinge lies square
   * to the plane the arm now bends in, so the forearm swings into place as an elbow bends; the turn
   * of the hand is shared between the forearm (as a forearm turns) and the wrist. `m` is 1 for
   * the right arm and -1 for the left, which mirrors the hand's numbers.
   */
  private reach(arm: Arm, m: number, h: Hand, mid: THREE.Vector3, len: number): void {
    // a hand in the chest's frame: every direction turned as the chest has turned
    const q = h.frame === 'chest' ? _qChest : null;
    const dir = (v: Vec, out: THREE.Vector3) => (q ? mirrored(v, m, out).applyQuaternion(q) : mirrored(v, m, out));
    const S = local(arm.upper, _sh);
    const E = local(arm.lower, _el);
    const W = local(arm.wrist, _wr);
    const a = S.distanceTo(E);
    const b = E.distanceTo(W);
    // where the elbow and the wrist go
    const elbow = _e1;
    const wrist = _t;
    if (h.at || h.knee || h.place) {
      if (h.place) mirrored(h.place, m, wrist);
      else if (h.knee) {
        const shin = this.bones[m > 0 ? 'shinR' : 'shinL'];
        if (shin) local(shin, wrist).add(mirrored(h.knee, m, _hint));
        else wrist.copy(W);
      } else {
        dir(h.at!, wrist).multiplyScalar(len).add(mid);
        wrist.x -= (h.out ?? 0) * m;
      }
      const u = _u.subVectors(wrist, S);
      const d = THREE.MathUtils.clamp(u.length(), Math.abs(a - b) + 1e-4, (a + b) * 0.999);
      u.normalize();
      wrist.copy(S).addScaledVector(u, d);
      // the elbow sits where both bones' lengths meet, out toward the side it was given
      const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
      const out = dir(h.elbow ?? DOWN, _hint);
      out.addScaledVector(u, -out.dot(u));
      if (out.lengthSq() < 1e-8) out.set(-m, 0, 0).addScaledVector(u, u.x * m);
      out.normalize();
      elbow.copy(S).addScaledVector(u, a * cos).addScaledVector(out, a * Math.sqrt(1 - cos * cos));
    } else {
      elbow.copy(S).addScaledVector(dir(h.upper ?? DOWN, _hint).normalize(), a);
      wrist.copy(elbow).addScaledVector(dir(h.fore ?? DOWN, _hint).normalize(), b);
    }
    // 1. the upper arm onto the elbow (when the arm is straight, any turn about its length will do)
    const dir0 = _d0.subVectors(E, S).normalize();
    const dir1 = _d1.subVectors(elbow, S).normalize();
    const fore = _fore.subVectors(wrist, elbow).normalize();
    const hinge = _h1.crossVectors(dir1, fore);
    if (hinge.lengthSq() > 1e-4) {
      frame(dir0, _h0.copy(arm.hinge).applyQuaternion(spin(arm.upper, _qa)), _qb);
      this.rotate(arm.upper, frame(dir1, hinge, _qa).multiply(_qb.invert()));
    } else {
      this.rotate(arm.upper, _qa.setFromUnitVectors(dir0, dir1));
    }
    // 2. the forearm onto the wrist
    local(arm.lower, E);
    local(arm.wrist, W);
    this.rotate(arm.lower, _qa.setFromUnitVectors(_d0.subVectors(W, E).normalize(), fore));
    // 3. the hand: half its turn about the forearm's length is the forearm's, the rest the wrist's
    const palm = dir(h.palm, _pt).normalize();
    const along = h.fingers ? dir(h.fingers, _ft) : _ft.copy(fore);
    along.addScaledVector(palm, -along.dot(palm)).normalize();
    frame(palm, along, _qt);
    _qa.copy(_qt).multiply(this.handFrame(arm, _qb).invert());
    this.rotate(arm.lower, _qc.identity().slerp(twist(_qa, fore, _qb), 0.5));
    this.rotate(arm.wrist, _qa.copy(_qt).multiply(this.handFrame(arm, _qb).invert()));
    // 4. the fingers closed into a fist, and the thumb up along its top
    if (h.fist) {
      // turning the fingers' way about this axis curls them toward the palm
      const curl = _ax.crossVectors(along, palm);
      for (const chain of arm.fingers) {
        let angle = 0;
        chain.forEach((bone, i) => {
          angle += FIST[i]! * h.fist!;
          this.point(bone, _dir.copy(along).applyAxisAngle(curl, angle));
        });
      }
    }
    if (h.thumb === 'tuck') {
      // v6 law6: folded across the front of the curled fingers, from the index side toward the little finger's
      const across = _dir.crossVectors(along, palm).multiplyScalar(-m).addScaledVector(palm, 0.6).addScaledVector(along, 0.15).normalize();
      for (const bone of arm.thumb) this.point(bone, across);
    } else if (h.thumb) {
      // the index finger's side of the hand
      const up = _dir.crossVectors(along, palm).multiplyScalar(m).addScaledVector(along, 0.12).normalize();
      for (const bone of arm.thumb) this.point(bone, up);
    }
  }

  /** The hand's palm and fingers, as a rotation from the x and y axes (the character's frame). */
  private handFrame(arm: Arm, out: THREE.Quaternion): THREE.Quaternion {
    const q = spin(arm.wrist, _qd);
    return frame(_pn.copy(arm.palm).applyQuaternion(q), _fn.copy(arm.along).applyQuaternion(q), out);
  }

  /**
   * Both arms' bones and what reach() needs to know about them, measured in the idle pose: the
   * elbow's hinge (in the upper arm's own frame) and the palm and fingers (in the wrist's), from
   * where the knuckles are. An arm without every bone is left alone by the emotes.
   */
  private measureArms(model: THREE.Object3D): void {
    this.arms = {};
    const find = (n: string) => boneOf(model, n);
    for (const [side, m] of [['R', 1], ['L', -1]] as const) {
      const upper = find(`UpperArm.${side}`);
      const lower = find(`LowerArm.${side}`);
      const wrist = find(`Wrist.${side}`);
      const fingers = FINGERS.map((f) => [2, 3, 4].map((i) => find(`${f}${i}.${side}`)));
      const thumb = [2, 3].map((i) => find(`Thumb${i}.${side}`));
      if (!upper || !lower || !wrist || fingers.some((c) => c.includes(null)) || thumb.includes(null)) continue;
      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
      const S = at(upper);
      const E = at(lower);
      const hinge = E.clone().sub(S).cross(at(wrist).sub(E));
      const knuckle = (o: THREE.Object3D) => wrist.worldToLocal(at(o));
      const across = knuckle(fingers[0]![0]!).sub(knuckle(fingers[3]![0]!));
      const along = knuckle(fingers[1]![0]!);
      const palm = across.cross(along).multiplyScalar(m);
      if (hinge.lengthSq() < 1e-12 || palm.lengthSq() < 1e-12) continue;
      palm.normalize();
      along.addScaledVector(palm, -along.dot(palm)).normalize();
      hinge.normalize().applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion()).invert());
      const all = [upper, lower, wrist, ...fingers.flat(), ...thumb] as THREE.Object3D[];
      this.arms[side] = {
        upper,
        lower,
        wrist,
        fingers: fingers as THREE.Object3D[][],
        thumb: thumb as THREE.Object3D[],
        hinge,
        palm,
        along,
        bones: all,
        from: all.map(() => new THREE.Quaternion()),
        mixed: all.map(() => new THREE.Quaternion()),
      };
    }
  }

  /**
   * The legs and the chest in the idle pose, for the emotes that move the feet and the hands that
   * go with the chest: each knee's hinge (the character's x axis, in the thigh's own frame) and the
   * foot's height off the floor. A leg without every bone leaves the feet to the mixer.
   */
  private measureStance(model: THREE.Object3D): void {
    this.legsIK = {};
    const find = (n: string) => boneOf(model, n);
    const rootQ = this.root.getWorldQuaternion(new THREE.Quaternion());
    const toRoot = rootQ.clone().invert();
    const chest = this.bones.chest;
    if (chest) this.chestRest.copy(chest.getWorldQuaternion(new THREE.Quaternion()).premultiply(toRoot));
    if (this.bones.hips) this.hipsRest.copy(this.bones.hips.getWorldQuaternion(new THREE.Quaternion()).premultiply(toRoot));
    const hips = [find('UpperLeg.R'), find('UpperLeg.L')];
    if (hips[0] && hips[1]) this.root.worldToLocal(hips[0].getWorldPosition(this.hipStand).add(hips[1].getWorldPosition(_v)).multiplyScalar(0.5));
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(rootQ);
    for (const side of ['R', 'L'] as const) {
      const thigh = find(`UpperLeg.${side}`);
      const shin = find(`LowerLeg.${side}`);
      const foot = find(`Foot.${side}`);
      if (!thigh || !shin || !foot) continue;
      const hinge = x.clone().applyQuaternion(thigh.getWorldQuaternion(new THREE.Quaternion()).invert());
      hinge.y = 0;
      if (hinge.lengthSq() < 1e-8) continue;
      const at = this.root.worldToLocal(foot.getWorldPosition(new THREE.Vector3()));
      const sole = new THREE.Vector3(0, 1, 0).applyQuaternion(rootQ).applyQuaternion(foot.getWorldQuaternion(new THREE.Quaternion()).invert());
      this.legsIK[side] = { thigh, shin, foot, hinge: hinge.normalize(), footY: at.y, sole };
    }
  }

  /** Head and neck toward the gaze point, within a comfortable reach, eased. */
  private lookPose(dt: number): void {
    let yaw = 0;
    let pitch = 0;
    let seen = false;
    if (this.gaze) {
      const p = this.root.worldToLocal(_v.copy(this.gaze));
      const flat = Math.hypot(p.x, p.z);
      yaw = Math.atan2(p.x, p.z);
      pitch = Math.atan2((this.template?.eyeY ?? EYE_Y) * (this.model?.scale.y ?? 1) - p.y, flat);
      // nobody turns their head right round: past this, look ahead again
      seen = Math.abs(yaw) <= LOOK_GIVE_UP && flat >= 0.2;
      if (!seen) yaw = pitch = 0;
      yaw = THREE.MathUtils.clamp(yaw, -LOOK_YAW, LOOK_YAW);
      pitch = THREE.MathUtils.clamp(pitch, -0.3, 0.6);
    }
    this.want.yaw = yaw;
    this.want.pitch = pitch;
    const k = 1 - Math.exp(-dt * 3.2);
    this.aim.yaw += (yaw - this.aim.yaw) * k;
    this.aim.pitch += (pitch - this.aim.pitch) * k;
    this.looking += ((seen ? 1 : 0) - this.looking) * k;
    if (this.looking < 0.002) this.looking = 0;
    let { yaw: y, pitch: x } = this.aim;
    if (this.looking > 0 && this.bones.head) {
      // (which way the clip has the face by itself: most of that comes off, or it looks past them)
      const f = _w.set(0, 0, 1).applyQuaternion(this.faceIn).applyQuaternion(spin(this.bones.head, _qd));
      y -= THREE.MathUtils.clamp(Math.atan2(f.x, f.z), -0.9, 0.9) * 0.75 * this.looking;
      x -= THREE.MathUtils.clamp(Math.atan2(-f.y, Math.hypot(f.x, f.z)), -0.4, 0.4) * 0.5 * this.looking;
    }
    if (Math.abs(y) + Math.abs(x) < 1e-4) return;
    this.turn('neck', [x * 0.35, y * 0.4, 0]);
    this.turn('head', [x * 0.65, y * 0.6, 0]);
  }

  /**
   * What only shows up close: the lighter mesh further off, the eyes turned on what the head turns
   * toward (and never quite still), and a blink every few seconds.
   */
  private detail(dt: number): void {
    const mesh = this.mesh;
    const tpl = this.template;
    if (!mesh || !tpl) return;
    const eye = this.factory.eye;
    const d = eye ? this.root.getWorldPosition(_v).distanceTo(eye) : 0;
    const near = d < (mesh.geometry === tpl.geometry ? LOD_M + 0.7 : LOD_M);
    this.afar = !near;
    mesh.geometry = near ? tpl.geometry : tpl.far;
    mesh.castShadow = d < SHADOW_M;
    if (!near || this.finish) return;
    this.eyeT += dt;
    if (this.eyeT > this.eyeNext) {
      this.eyeNext = this.eyeT + 0.5 + Math.random() * 2.2;
      const wide = this.gaze ? 0.02 : 0.09;
      this.dart[0] = (Math.random() - 0.5) * wide * 2;
      this.dart[1] = (Math.random() - 0.5) * wide;
    }
    if (this.eyeT > this.blinkAt + BLINK_S) this.blinkAt = this.eyeT + 1.6 + Math.random() * 4.4;
    const { eyeR, eyeL, lidR, lidL } = this.face;
    if (!eyeR || !eyeL) return;
    // (the head has turned part of the way to what it looks at: the eyes go the rest, and stay on it
    // while the head moves, which is what makes a look meet yours)
    let yaw = (this.want.yaw - this.aim.yaw) * 0.8 + this.aim.yaw * 0.12;
    let pitch = (this.want.pitch - this.aim.pitch) * 0.8 + this.aim.pitch * 0.12;
    if (this.gaze && this.looking > 0 && eyeR.parent) {
      eyeR.parent.updateWorldMatrix(true, false);
      const p = eyeR.parent.worldToLocal(_w.copy(this.gaze)).sub(_v.addVectors(eyeR.position, eyeL.position).multiplyScalar(0.5)).applyQuaternion(this.faceOut);
      if (p.z > 0) {
        yaw += (Math.atan2(p.x, p.z) - yaw) * this.looking;
        pitch += (Math.atan2(-p.y, Math.hypot(p.x, p.z)) - pitch) * this.looking;
      }
    }
    yaw = THREE.MathUtils.clamp(yaw, -0.46, 0.46) + this.dart[0];
    pitch = THREE.MathUtils.clamp(pitch, -0.28, 0.32) + this.dart[1];
    eyeR.quaternion.setFromEuler(_euler.set(pitch, yaw, 0, 'YXZ')).premultiply(this.faceIn).multiply(this.faceOut);
    eyeL.quaternion.copy(eyeR.quaternion);
    // the lids ride with the eyes a little, and close for a blink
    const b = (this.eyeT - this.blinkAt) / BLINK_S;
    const shut = b > 0 && b < 1 ? Math.min(1, Math.sin(b * Math.PI) * 1.35) : 0;
    const lid = Math.max(0, pitch) * 0.6 * (1 - shut) + LID_SHUT * shut;
    _qd.setFromEuler(_euler.set(lid, 0, 0)).premultiply(this.faceIn).multiply(this.faceOut);
    lidR?.quaternion.copy(_qd);
    lidL?.quaternion.copy(_qd);
  }

  /**
   * Lower the whole character onto its seat, so its name tag and anything else hung on the root
   * (speech and emote bubbles) drop with it, while its shadow stays on the floor. The caller owns
   * the root's height: whatever it last set is the floor this works from.
   */
  private settle(drop: number): void {
    const p = this.root.position;
    if (p.y !== this.rootSet) this.rootFloor = p.y;
    p.y = this.rootFloor - drop * this.root.scale.y;
    this.rootSet = p.y;
    if (this.blobMesh) this.blobMesh.position.y = 0.012 + drop;
  }

  /**
   * 2.2.1: the floor under it is at `y` now, told after this frame's pose was made (the seat of a car
   * moves once everyone has been updated): the root goes there less what it's dropped onto its seat.
   * Set on the root itself, a driver sat half a metre over the cushion.
   */
  floorAt(y: number): void {
    const drop = Number.isNaN(this.rootSet) ? 0 : this.rootFloor - this.rootSet;
    this.rootFloor = y;
    this.rootSet = this.root.position.y = y - drop;
  }

  /**
   * The sitting pose (see sit()), `k` of the way into it (v8: eased as you sit and get up); returns
   * how far the character drops (root units). The sitting clip has the body, arms and head; here
   * the hips go over the seat, whatever its height, and the feet onto the floor under the knees (a
   * high stool leaves them hanging at its rail).
   */
  private sitPose(k = 1): number {
    const tpl = this.template;
    const lens = this.legLengths();
    const body = this.bones.body;
    const { thighR, thighL } = this.bones;
    if (!tpl || !lens || !body || !thighR || !thighL) return 0;
    const m = this.model!;
    const [a, b] = lens.R;
    const stand = this.hipStand;
    // (the clip's own small shifts of weight stay in: only where it sits is moved)
    const lift = _v.set(-tpl.sitHip.x * m.scale.x, stand.y - tpl.sitHip.y * m.scale.y, stand.z - tpl.sitHip.z * m.scale.z);
    this.shift(body, local(body, _w).addScaledVector(lift, k));
    const hipY = this.sitAt + HIP_OVER_SEAT;
    const drop = stand.y - hipY;
    const ankle = this.legsIK.R!.footY;
    // the thigh tips until the shin under it stands on the floor
    const tip = Math.acos(THREE.MathUtils.clamp((hipY - ankle - b * 0.985) / a, Math.cos(SIT_BEND_MAX), Math.cos(SIT_BEND_MIN)));
    const knee = hipY - a * Math.cos(tip);
    const foot = Math.max(ankle, knee - b * 0.985);
    const z = stand.z + a * Math.sin(tip) + 0.03;
    SEATED.footR!.at = [-0.125 * m.scale.x, drop + foot - ankle, z];
    SEATED.footL!.at = [-0.115 * m.scale.x, drop + foot - ankle, z + 0.045];
    this.plant(SEATED, k, lens);
    if (this.lap && this.look.body === 'm') {
      // (the men's clip has its hands on a table; the women's are in the lap already)
      for (const s of ['R', 'L'] as const) {
        const turn = (t: Turn) => (s === 'R' ? t : mirror(t));
        this.turn(`upper${s}`, turn(LAP_UPPER), k);
        this.turn(`lower${s}`, turn(LAP_LOWER), k);
      }
    }
    return drop * k;
  }

  private applyPace(): void {
    const idle = this.actions[0];
    if (!this.pace || !idle) return;
    idle.timeScale = this.pace.rate;
    idle.time = this.pace.phase * idle.getClip().duration;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer?.stopAllAction();
    if (this.model) this.mixer?.uncacheRoot(this.model);
    // (three keeps the pose of every joint in a texture of its own, made for this body)
    this.mesh?.skeleton.dispose();
    for (const m of this.mats) m.dispose();
    this.wear.dispose();
    this.dropProp();
    this.ride?.dispose();
    this.tag.element.remove();
    this.root.removeFromParent();
    this.factory.forget(this);
  }

  private show(tpl: Template, key: string): void {
    if (this.model) {
      this.mixer?.stopAllAction();
      this.mixer?.uncacheRoot(this.model);
      this.model.removeFromParent();
      this.mesh?.skeleton.dispose();
    }
    const model = SkeletonUtils.clone(tpl.root);
    let mesh: THREE.SkinnedMesh | null = null;
    model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    if (!mesh) return;
    const m = mesh as THREE.SkinnedMesh;
    m.geometry = tpl.geometry;
    // skinned bounds don't follow the animation; the character is small, so never cull it alone
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
    this.model = model;
    this.modelAt.copy(model.position);
    this.modelQ.copy(model.quaternion);
    this.baseScale.copy(model.scale);
    this.shape();
    this.bones = {};
    this.posed.clear();
    for (const [key, name] of Object.entries(BONE_NAMES) as [BoneKey, string][]) {
      // GLTFLoader drops the dots from node names ("UpperArm.R" becomes "UpperArmR")
      const b = model.getObjectByName(name) ?? model.getObjectByName(name.replace('.', ''));
      if (b) this.bones[key] = b;
    }
    this.face = {};
    for (const [key, name] of [['eyeR', 'EyeR'], ['eyeL', 'EyeL'], ['lidR', 'LidR'], ['lidL', 'LidL']] as const) {
      const b = model.getObjectByName(name);
      if (b) this.face[key] = b;
    }
    const at = m.skeleton.bones.indexOf(this.bones.head as THREE.Bone);
    if (at >= 0) m.skeleton.boneInverses[at]!.decompose(_v, this.faceIn, _w);
    else this.faceIn.identity();
    this.faceOut.copy(this.faceIn).invert();
    this.mesh = m;
    this.matKey = '';
    this.shownKey = key;
    this.template = tpl;
    this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const play = (name: string): THREE.AnimationAction => {
      const a = this.mixer!.clipAction(tpl.clips.find((c) => c.name === name) ?? tpl.clips[0]!);
      a.play().setEffectiveWeight(0);
      return a;
    };
    this.actions = ['Idle', ...GAITS.map(([n]) => n).filter((n) => tpl.clips.some((c) => c.name === n))].map(play);
    this.idles = [this.actions[0]!, play('Idle2'), play('Idle3')];
    this.idleAt = 0;
    this.seat = play('Sit');
    this.weights = this.actions.map((_, i) => (i ? 0 : 1));
    // (idle alone: every action starts at full weight until update() eases them)
    this.actions.forEach((a, i) => a.setEffectiveWeight(this.weights[i]!));
    this.spare.clear();
    // the arms and legs are measured in the idle pose, before anything else has turned them, and at its
    // start, where both feet stand flat (further on it shifts its weight and lifts a heel)
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
    this.measureArms(model);
    this.measureStance(model);
    this.applyPace();
    this.paint();
    this.update(0);
  }

  /** Put this character's colours, clothes and pieces on from its Look. */
  private paint(): void {
    const tpl = this.template;
    if (!tpl) return;
    setTints(this.tints, this.look);
    this.dressUp(tpl);
    this.wear.dress(this.kart ? { ...this.look, hat: undefined } : this.look, tpl, this.model!, this.mesh!, this.mixer);
  }

  /** This character's own two materials: made again when what goes on them changes (special clothes, hair tucked under a hat). */
  private dressUp(tpl: Template): void {
    const cut = this.wear.cut(this.look, tpl, this.kart);
    const body = [...cut.body, ...(this.finish ? [this.finish.body] : [])];
    const head = [...cut.head, ...(this.finish ? [this.finish.head] : [])];
    const key = `${this.shownKey}|${this.factory.level}|${[...body, ...head].map((p) => p.key).join('|')}`;
    if (key === this.matKey) return;
    this.matKey = key;
    for (const m of this.mats) m.dispose();
    this.mats = [personMaterial('body', tpl.body, this.factory.level, this.tints, body), personMaterial('head', tpl.head, this.factory.level, this.tints, head)];
    this.mesh!.material = this.mats;
  }

  // --- riding (v6 looks6) ---------------------------------------------------------------------

  /** The ride this character stands on right now (not while sitting), for the walker's speeds. */
  get riding(): string | null {
    return this.ride && this.seatTop === null ? this.ride.id : null;
  }

  private mountRide(id: string | undefined): void {
    const spec = rideSpec(id);
    if ((this.ride?.id ?? null) === (spec ? id : null)) return;
    const had = !!this.ride;
    this.ride?.dispose();
    this.ride = spec ? new Ride(id!, spec) : null;
    if (this.ride) this.root.add(this.ride.outer);
    this.rideLast = null;
    // getting on (B) in view: the ride comes down beside you and you hop onto it
    this.rideStep = this.ride && !had && this.model && this.root.visible ? 1 : 0;
    this.rideFace = 0;
  }

  /**
   * How an emote starting now is done on the ride you're on (null: not on one). A jump is an
   * ollie, the ride going up with you; an emote of the arms and head is done standing on the deck
   * (on a board, turned with it to face ahead while it's slow); a dance, a backflip or a knock
   * steps off beside the ride for it and back on after, unless you're going too fast to (then the
   * upper body does it on the deck, as it does on a throne).
   */
  private rideAct(e: EmoteId | StaffGesture | LawGesture): RideAct {
    const ride = this.riding ? this.ride : null;
    if (!ride) return null;
    if (e === 'jump') return 'ollie';
    if (ride.spec.stance === 'seat') return 'upper';
    if (!dances(e)) return 'on';
    // (v1.10: a knock throws you off it, however fast it's going)
    if (e === 'knock') return 'off';
    return this.rideSpeed < STEP_OFF_SPEED ? 'off' : 'upper';
  }

  /**
   * The ride rolls on under the character (it's parked out of sight while they sit): its wheels
   * and lean from how fast the root moves and turns. True while it's stood on.
   */
  private rideOn(dt: number): boolean {
    const ride = this.ride;
    // (2.2: nor while something is being played: a board stays by the lane)
    const on = !!ride && this.seatTop === null && !!this.model && !this.stance;
    if (ride) ride.outer.visible = on;
    if (ride && on) {
      const p = this.root.position;
      const yaw = this.root.rotation.y;
      const last = this.rideLast;
      let v = 0;
      let w = 0;
      if (last && dt > 0) {
        const step = Math.hypot(p.x - last.x, p.z - last.z);
        // a jump (a teleport, someone drawn again after a while) isn't speed
        if (step < 1.5) {
          v = step / dt;
          w = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw)) / dt;
        }
      }
      this.rideLast = { x: p.x, z: p.z, yaw };
      const k = 1 - Math.exp(-dt * 8);
      this.rideSpeed += (v - this.rideSpeed) * k;
      this.rideYaw += (w - this.rideYaw) * k;
      ride.update(dt, this.rideSpeed, this.rideYaw);
      ride.raise(0);
      // off the deck for a dance and back on after it; a board turned to face ahead for an emote
      const a = this.act;
      if (a?.ride !== 'ollie') this.rideDip = 0;
      const step = a?.ride === 'off' ? 1 : 0;
      const face = a?.ride === 'on' && ride.spec.stance === 'side' && this.rideSpeed < STEP_OFF_SPEED ? 1 : 0;
      const e = dt / STEP_S;
      this.rideStep += THREE.MathUtils.clamp(step - this.rideStep, -e, e);
      this.rideFace += THREE.MathUtils.clamp(face - this.rideFace, -e, e);
    } else if (this.tag.position.y !== NAME_Y) {
      // (the model's own turn is put back every frame in update())
      this.tag.position.y = NAME_Y;
    }
    return on;
  }

  /**
   * Stand on the ride: the model up on its deck, turned sideways across a board, leaning with the
   * ride. From here on the posing works in the rider's own frame (so the stance and any emote on
   * top of it read the same on a board as on the floor). The hips come down, each foot goes to its
   * place on the deck with the leg solved to reach it, the knees forward; on a board the arms
   * hang out for balance and the head looks where it's going, on a bar the hands grip it. Returns
   * how high the model stands.
   */
  private ridePose(dt: number): number {
    const ride = this.ride!;
    const spec = ride.spec;
    const model = this.model!;
    const side = spec.stance === 'side';
    // stepped off for a dance (the ride beside you), or turned with a board to face ahead
    const step = smooth(this.rideStep);
    const face = smooth(this.rideFace);
    const on = 1 - step;
    ride.outer.position.x = -STEP_ASIDE * step;
    ride.outer.rotation.y = side ? (face * Math.PI) / 2 : 0;
    if (spec.stance === 'seat') ride.outer.rotation.y = this.rideRound;
    // stepping off or back on is a little hop between the deck and the floor
    const lift = (spec.deck + ride.bob) * on + STEP_HOP * Math.sin(Math.PI * step);
    // v1.10: with a gun out the hips open toward the way it's aimed, the feet staying where they
    // stand on the deck; for a shot behind, past what the waist can turn, the rider turns round on it
    const g = this.gun;
    const armed = g.k * g.right * on * (1 - face);
    const base = stanceYaw(spec);
    const off = wrap(g.turn - base);
    const past = armed > 0.1 ? off - THREE.MathUtils.clamp(off, -0.9, side ? 2.2 : 1.6) : 0;
    this.rideRound = wrap(this.rideRound + wrap(past - this.rideRound) * (1 - Math.exp(-dt * 7)));
    const open = armed * THREE.MathUtils.clamp(wrap(off - this.rideRound) * 0.3, -0.45, 0.5);
    const round = this.rideRound * on;
    const yaw = (this.rideTurn = base * (1 - Math.max(face, step)) + open + round);
    model.position.y = this.modelAt.y + lift;
    model.quaternion.copy(this.modelQ).multiply(_rq.setFromEuler(_reu.set((side ? ride.lean : ride.pitch) * on, yaw, (side ? 0 : ride.lean) * on, 'YXZ')));
    model.updateMatrixWorld(true);
    model.getWorldQuaternion(_rootQ).invert();
    // (the rider's own frame, in metres: a taller or broader build doesn't stretch the deck)
    _frame.compose(model.position, model.quaternion, ONE).premultiply(this.root.matrixWorld);
    _rootInv.copy(_frame).invert();
    this.tag.position.y = NAME_Y + lift;
    if (spec.stance === 'seat') {
      // A throne: sat on as on any chair, the seat's height over the footrest the feet stand on, and
      // the forearms along the arms with the hands over their scrolls.
      const was = this.sitAt;
      this.sitAt = spec.seat ?? 0.45;
      const drop = this.sitPose();
      this.sitAt = was;
      this.rideHands(ride, { palm: [0, -1, 0.1], fingers: [0.05, -0.15, 1], fist: 0.35, elbow: [-1, -0.8, -0.6] }, 1, drop);
      return lift - drop;
    }
    const find = (n: string) => boneOf(model, n);
    const body = find('Body');
    // the hips down: the knees take it
    if (body?.parent && on > 0) {
      this.moved.set(body, body.position.clone());
      // (the knees never quite still: they give with the deck, more in a turn, and deeper behind a gun)
      this.rideClock += dt;
      const give = side ? 0.012 * Math.sin(this.rideClock * 2.3) + 0.03 * Math.min(1, Math.abs(this.rideYaw) * 0.4) : 0;
      const down = spec.crouch + give + armed * (side ? 0.05 + 0.05 * g.up : 0.035) + this.rideDip;
      const at = local(body, _rv).add(_rw.set(0, -down * on, 0)).applyMatrix4(_frame);
      body.position.copy(body.parent.worldToLocal(at));
      body.updateMatrixWorld(true);
    }
    this.rideLegs(spec, on, open, round, yaw);
    this.turn('torso', [side ? 0.12 : 0.06, side ? 0.12 * (1 - armed) : 0, 0], on);
    if (side) {
      // looking along the board, arms out a little for balance (facing ahead for an emote: square on)
      // (v1.10: a gun turns them its own way: gunPose)
      const k = on * (1 - face) * (1 - armed);
      this.turn('chest', [0, 0.14, 0], k);
      this.turn('neck', [0, 0.42, 0], k);
      this.turn('head', [0.08, 0.62, 0], k);
      this.turn('upperR', [-0.2, 0, -0.32], on);
      this.turn('upperL', [-0.12, 0, 0.36], on);
      this.turn('lowerR', [-0.35, 0, 0], on);
      this.turn('lowerL', [-0.3, 0, 0], on);
      return lift;
    }
    // both hands on the bar (let go of as you step off)
    this.rideHands(ride, { palm: [0, -1, 0.25], fingers: [0.15, -0.2, 1], fist: 0.75, elbow: [-1, -0.6, -0.5] }, on);
    return lift;
  }

  /**
   * Each foot to its place on the deck (the ride's `feet`), the leg solved to reach it: the thigh
   * turned to where the knee must be, the shin to the foot, the foot moved there (it is a target of
   * its own, not the shin's child) and its toes turned. The knees bend forward.
   */
  private rideLegs(spec: RideSpec, w: number, open = 0, round = 0, yaw = 0): void {
    if (w <= 0) return;
    this.legsDone = true;
    const model = this.model!;
    const find = (n: string) => boneOf(model, n);
    for (const [i, s] of [
      ['L', 1],
      ['R', -1],
    ] as const) {
      const thigh = this.bones[s === 1 ? 'thighL' : 'thighR'];
      const shin = this.bones[s === 1 ? 'shinL' : 'shinR'];
      const foot = find(`Foot.${i}`);
      if (!thigh || !shin || !foot?.parent) continue;
      const H = local(thigh, _rh);
      const K0 = local(shin, _rk);
      const A0 = local(foot, _ra);
      const a = H.distanceTo(K0);
      const b = this.legLengths()?.[i][1] ?? K0.distanceTo(A0);
      // where the shin ends, in its own frame: it stays that way as the leg turns
      const end = shin.worldToLocal(foot.getWorldPosition(_re));
      // (the hips open over the feet, which stay: undone here)
      const [px, pz] = spec.feet[s === 1 ? 0 : 1];
      const co = Math.cos(-open);
      const so = Math.sin(-open);
      let fx = px * co + pz * so;
      let fz = -px * so + pz * co;
      if (Math.abs(round) > 0.05) {
        // (turned round on it, they come in over the middle of the deck rather than off its edge)
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        const across = THREE.MathUtils.clamp(fx * cy + fz * sy, -0.1, 0.1);
        const along = THREE.MathUtils.clamp(-fx * sy + fz * cy, -0.3, 0.3);
        fx = across * cy - along * sy;
        fz = across * sy + along * cy;
      }
      // (`w` of the way from where the animation has the foot: stepping off, it comes back to it)
      const want = _rv.set(fx, A0.y, fz).lerp(A0, 1 - w);
      const reached = kneeFor(H, want, a, b, _rw.set(0.25 * s, 0, 1), _rn);
      const knee = _rn;
      this.rotate(thigh, _rq.setFromUnitVectors(_rd.subVectors(K0, H).normalize(), _rd2.subVectors(knee, H).normalize()));
      const K = local(shin, _rk);
      const E = shin.localToWorld(end.clone()).applyMatrix4(_rootInv);
      this.rotate(shin, _rq.setFromUnitVectors(_rd.subVectors(E, K).normalize(), _rd2.subVectors(reached, K).normalize()));
      this.moved.set(foot, foot.position.clone());
      foot.position.copy(foot.parent.worldToLocal(reached.clone().applyMatrix4(_frame)));
      foot.updateMatrixWorld(true);
      this.rotate(foot, _rq.setFromAxisAngle(_rw.set(0, 1, 0), (spec.toes[s === 1 ? 0 : 1] * s - open * 0.6) * w));
    }
  }

  /** Both hands to the ride's grips (a bar, a throne's arms), shaped by `hand` (given for the right; the left mirrors); `up`: how far the model has yet to come down. */
  private rideHands(ride: Ride, hand: Omit<Hand, 'at'>, k = 1, up = 0): void {
    const r = this.arms.R;
    if (k <= 0) return;
    const l = this.arms.L;
    if (!r || !l) return;
    const right = local(r.upper, _sh);
    const mid = local(l.upper, _mid).add(right).multiplyScalar(0.5);
    const len = right.distanceTo(local(r.lower, _el)) + _el.distanceTo(local(r.wrist, _wr));
    for (const [arm, m] of [
      [r, 1],
      [l, -1],
    ] as const) {
      const g = ride.grip(m === 1 ? 1 : -1, _rg);
      if (!g) continue;
      g.applyMatrix4(_rootInv).sub(mid);
      g.y += up;
      g.divideScalar(len);
      this.arm(arm, m, { ...hand, at: [g.x * m, g.y, g.z] }, mid, len, k);
    }
  }
}

const _rv = new THREE.Vector3();
const _rw = new THREE.Vector3();
const _rh = new THREE.Vector3();
const _rk = new THREE.Vector3();
const _ra = new THREE.Vector3();
const _re = new THREE.Vector3();
const _rn = new THREE.Vector3();
const _rd = new THREE.Vector3();
const _rd2 = new THREE.Vector3();
const _rg = new THREE.Vector3();
const _rq = new THREE.Quaternion();
const _reu = new THREE.Euler();

// --- gestures ---------------------------------------------------------------------------------

const BONE_NAMES: Record<BoneKey, string> = {
  body: 'Body',
  shoulderR: 'Shoulder.R',
  upperR: 'UpperArm.R',
  lowerR: 'LowerArm.R',
  shoulderL: 'Shoulder.L',
  upperL: 'UpperArm.L',
  lowerL: 'LowerArm.L',
  head: 'Head',
  neck: 'Neck',
  hips: 'Hips',
  torso: 'Torso',
  chest: 'Chest',
  thighR: 'UpperLeg.R',
  shinR: 'LowerLeg.R',
  thighL: 'UpperLeg.L',
  shinL: 'LowerLeg.L',
};
/** Parents before children, so each turn starts from its parent's new pose. */
const BONE_ORDER: BoneKey[] = ['body', 'hips', 'thighR', 'shinR', 'thighL', 'shinL', 'torso', 'chest', 'shoulderR', 'upperR', 'lowerR', 'shoulderL', 'upperL', 'lowerL', 'neck', 'head'];
const LEG_BONES = new Set<BoneKey>(['thighR', 'shinR', 'thighL', 'shinL']);

/** Where the eyes are above the feet, for aiming the head (until the model says). */
const EYE_Y = 1.64;
/** How far the head turns toward what it looks at, and past which it gives up and looks ahead. */
const LOOK_YAW = 1.15;
const LOOK_GIVE_UP = 1.9;
/** v8: seconds to sit down onto a seat, or to get up off it. */
const SIT_S = 0.35;
/** Sitting: the hip joint's height over the seat top, and how far the thighs tip from straight down. */
const HIP_OVER_SEAT = 0.1;
const SIT_BEND_MIN = 1.2;
const SIT_BEND_MAX = 1.62;
/** From hands on a table to hands on the thighs. */
const LAP_UPPER: Turn = [0.2, 0, 0];
const LAP_LOWER: Turn = [0.22, 0, 0];
/** Sitting: the feet flat, a little apart (sitPose puts them under the knees), knees out over the toes. */
const SEATED: Pose = { footR: { at: [-0.12, 0, 0.4], toe: 0.16, knee: [-0.16, 0.7, 1] }, footL: { at: [-0.12, 0, 0.4], toe: 0.2, knee: [-0.16, 0.7, 1] } };
/** Nearer than this (m) a person is drawn with all their triangles, and casts a real shadow within SHADOW_M. */
const LOD_M = 6;
const SHADOW_M = 11;
/** A blink's length (s), and how far the lid turns about the eye to close. */
const BLINK_S = 0.17;
const LID_SHUT = 0.62;
/** Heel to the tips of the toes, metres: a raised heel turns the (unbending) foot about them. */
const BALL = 0.18;
/** And from the ankle to the front of the shoe. */
const TIP = 0.215;
/** A knee's own thickness: how near the floor its joint comes. */
const KNEE_R = 0.075;
/** A walk faster than this ends a dance (it eases out from wherever it had got to). */
const DANCE_WALK = 0.3;
/** v7.4: the crouching stance: feet a little apart, one ahead, knees out over the toes. */
const CROUCH: Pose = { footR: { at: [-0.14, 0, 0.14], toe: 0.3, knee: [-0.3, 0, 1] }, footL: { at: [-0.13, 0, -0.08], toe: 0.3, heel: 0.5, knee: [-0.3, 0, 1] } };
/** v1.10: down on the right knee behind a gun. */
const KNEEL: Pose = { footR: { at: [-0.15, 0, -0.42], toe: 0.2, heel: 1.05, knee: [-0.2, -1, 0.6], free: 1 }, footL: { at: [-0.12, 0, 0.2], toe: 0.12, heel: 0, knee: [-0.15, 0.3, 1] } };
/** v1.10: stood to fire. */
const BRACE: Pose = { footR: { at: [-0.15, 0, -0.13], toe: 0.6, knee: [-0.3, 0, 1] }, footL: { at: [-0.1, 0, 0.2], toe: 0.12, knee: [-0.05, 0, 1] } };
/** Seconds into an act and out of it, unless it says otherwise (Gesture.ease). */
const EASE = [0.22, 0.3] as const;
/** v1.10: how long a gun stays up after a shot (seconds). */
const HOT_S = 1.5;

/** v7.2: each body part's bone, and where the part is from its joint (metres, the character's frame). */
const PARTS: Record<BodyPart, [bone: string, dx: number, dy: number, dz: number]> = {
  wrist: ['Wrist.L', 0, 0, 0],
  face: ['Head', 0, 0.07, 0.11],
  chest: ['Neck', 0, -0.05, 0.05],
  crown: ['Head', 0, 0.15, 0.03],
  hand: ['Wrist.R', 0, 0.04, 0.04],
};

/**
 * v7.2: how an emote is done on a ride (Person.rideAct): stepped off beside it ('off'), standing
 * on the deck ('on'), a jump with the ride going up too ('ollie'), or the seated upper-body version
 * ('upper'); null when it began off a ride.
 */
type RideAct = 'off' | 'on' | 'ollie' | 'upper' | null;

/** A bone of the model by its name, as the model spells it (without the dot) or as written. */
function boneOf(model: THREE.Object3D, name: string): THREE.Object3D | null {
  return model.getObjectByName(name.replace('.', '')) ?? model.getObjectByName(name) ?? null;
}
/** Slower than this (m/s) a ride stops for an emote: you step off it for a dance, a board turns to face ahead. */
const STEP_OFF_SPEED = 0.8;
/** Seconds to step off a ride or back on (or turn a board to face ahead). */
const STEP_S = 0.28;
/** Where the ride waits while you dance (metres to your right), and how high the step off it goes. */
const STEP_ASIDE = 0.62;
const STEP_HOP = 0.1;

/** An arm's bones and how they're built (Person.measureArms). */
interface Arm {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  wrist: THREE.Object3D;
  /** Index, middle, ring and little finger, knuckle to tip. */
  fingers: THREE.Object3D[][];
  /** The thumb's two outer bones. */
  thumb: THREE.Object3D[];
  /** The elbow's hinge, in the upper arm's own frame. */
  hinge: THREE.Vector3;
  /** The palm's normal and the way the fingers point, in the wrist's own frame. */
  palm: THREE.Vector3;
  along: THREE.Vector3;
  /** Every bone above, and room for their poses before an emote turned them (for the blend), and for a second pose (a mix). */
  bones: THREE.Object3D[];
  from: THREE.Quaternion[];
  mixed: THREE.Quaternion[];
}

/** A leg's bones for the emotes that move the feet (Person.plant). */
interface Leg {
  thigh: THREE.Object3D;
  shin: THREE.Object3D;
  foot: THREE.Object3D;
  /** The knee's hinge (the character's x axis in the idle pose), in the thigh's own frame. */
  hinge: THREE.Vector3;
  /** The foot's height off the floor standing. */
  footY: number;
  /** Straight up from the sole as it stands flat, in the foot's own frame. */
  sole: THREE.Vector3;
}

/** What an emote does to the whole body this frame: its hop and glide, flip and spin. */
interface Whole {
  y: number;
  z: number;
  flip: number;
  spin: number;
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
/** A fist: each finger joint's bend, knuckle first (radians). */
const FIST = [1.5, 1.65, 0.95];
/** A knee bends ahead. */
const KNEE: Vec = [0, 0, 1];

// The posing works in the character's own frame: update() sets these from its root each frame.
const _rootQ = new THREE.Quaternion();
const _gw = new THREE.Vector3();
const _gf = new THREE.Vector3();
const _gx = new THREE.Vector3();
const _gy = new THREE.Vector3();
const _gm = new THREE.Matrix4();
const _gm0 = new THREE.Vector3();
const _ga = new THREE.Vector3();
const _gs = new THREE.Vector3();
const _ge = new THREE.Vector3();
const _cx = new THREE.Vector3();
const _cy = new THREE.Vector3();
const _cf = new THREE.Vector3();
const _rootW = new THREE.Quaternion();
/** A gun's left, up and muzzle for a yaw (to the left of ahead) and a pitch (up). */
function gunBasis(yaw: number, pitch: number, left: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3): void {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  left.set(c, 0, -s);
  up.set(-s * sp, cp, -c * sp);
  fwd.set(s * cp, sp, c * cp);
}
/** 1.8: the right wrist from a gun's own place: behind it, below, and to the right (its palm is on the grip). */
const GRIP_AT = [-0.102, -0.024, -0.024] as const;
/** The frame a pose is given in (the character's root, or a rider's model up on the deck), and its inverse. */
const _frame = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);
const _rootInv = new THREE.Matrix4();

/** Where a bone's joint is, in the character's frame. */
function local(o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  return o.getWorldPosition(out).applyMatrix4(_rootInv);
}

/** A bone's rotation, in the character's frame. */
function spin(o: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  return o.getWorldQuaternion(out).premultiply(_rootQ);
}

/** A hand's point or direction for the arm on side `m` (1 right, -1 left: x mirrors). */
function mirrored(v: Vec, m: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(v[0] * m, v[1], v[2]);
}

/** The rotation taking the x axis onto `a` and the y axis onto `b` (made square to `a`). */
function frame(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _fx.copy(a).normalize();
  _fy.copy(b).addScaledVector(_fx, -b.dot(_fx));
  if (_fy.lengthSq() < 1e-10) {
    // b along a: any square direction will do
    _fy.set(-_fx.y, _fx.x, 0);
    if (_fy.lengthSq() < 1e-10) _fy.set(0, -_fx.z, _fx.y);
  }
  _fy.normalize();
  _fz.crossVectors(_fx, _fy);
  return out.setFromRotationMatrix(_basis.makeBasis(_fx, _fy, _fz));
}

/** The part of rotation `q` that turns about `axis` (unit length): swing-twist's twist. */
function twist(q: THREE.Quaternion, axis: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  out.set(axis.x * d, axis.y * d, axis.z * d, q.w);
  return out.lengthSq() < 1e-12 ? out.identity() : out.normalize();
}

const _parentQ = new THREE.Quaternion();
const _invQ = new THREE.Quaternion();
const _localQ = new THREE.Quaternion();
const _turnQ = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _qd = new THREE.Quaternion();
const _qt = new THREE.Quaternion();
const _sh = new THREE.Vector3();
const _el = new THREE.Vector3();
const _wr = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _hint = new THREE.Vector3();
const _d0 = new THREE.Vector3();
const _d1 = new THREE.Vector3();
const _fore = new THREE.Vector3();
const _h0 = new THREE.Vector3();
const _h1 = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _ft = new THREE.Vector3();
const _pn = new THREE.Vector3();
const _fn = new THREE.Vector3();
const _ax = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _y = new THREE.Vector3();
const _fx = new THREE.Vector3();
const _fy = new THREE.Vector3();
const _fz = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _qChest = new THREE.Quaternion();
const _pv = new THREE.Vector3();

/** Whether an object would be drawn: it and everything it hangs from shown, up to a scene. */
function drawn(o: THREE.Object3D): boolean {
  let top: THREE.Object3D | null = o;
  for (; top; top = top.parent) {
    if (!top.visible) return false;
    if ((top as THREE.Scene).isScene) return true;
  }
  return false;
}

/** Every outfit id per body, for pickers and checks. */
export const ALL_OUTFITS = OUTFITS;

// --- strides, and a still copy (v8) -----------------------------------------------------------------

/** The middle of the hips (the two leg joints) in a clip's first frame, in the model's frame. */
function hipsIn(root: THREE.Object3D, clip: THREE.AnimationClip | undefined): THREE.Vector3 {
  const mixer = new THREE.AnimationMixer(root);
  if (clip) mixer.clipAction(clip).play();
  mixer.update(0);
  root.updateMatrixWorld(true);
  const at = (n: string) => root.worldToLocal(root.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()));
  const mid = at('UpperLegR').add(at('UpperLegL')).multiplyScalar(0.5);
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  root.updateMatrixWorld(true);
  return mid;
}

/** `src`'s triangles as `mesh`'s bones hold them now, in `frame`'s own frame: positions and normals, with the images' coordinates and groups. */
export function still(mesh: THREE.SkinnedMesh, src: THREE.BufferGeometry, frameOf: THREE.Object3D): THREE.BufferGeometry {
  const toFrame = new THREE.Matrix4().copy(frameOf.matrixWorld).invert();
  const { bones, boneInverses } = mesh.skeleton;
  const turns = bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(toFrame, b.matrixWorld).multiply(boneInverses[i]!));
  const P = src.getAttribute('position');
  const N = src.getAttribute('normal');
  const J = src.getAttribute('skinIndex');
  const W = src.getAttribute('skinWeight');
  const used = src.getIndex()!;
  // only the vertices these triangles use
  const to = new Int32Array(P.count).fill(-1);
  const from: number[] = [];
  const index = new Uint32Array(used.count);
  for (let k = 0; k < used.count; k++) {
    const i = used.getX(k);
    if (to[i]! < 0) {
      to[i] = from.length;
      from.push(i);
    }
    index[k] = to[i]!;
  }
  const pos = new Float32Array(from.length * 3);
  const nor = new Float32Array(from.length * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  from.forEach((i, k) => {
    const e = m.elements.fill(0);
    for (let c = 0; c < 4; c++) {
      const w = W.getComponent(i, c);
      if (!w) continue;
      const t = turns[J.getComponent(i, c)]!.elements;
      for (let x = 0; x < 16; x++) e[x]! += t[x]! * w;
    }
    p.fromBufferAttribute(P, i).applyMatrix4(m).toArray(pos, k * 3);
    n.fromBufferAttribute(N, i);
    v.set(e[0]! * n.x + e[4]! * n.y + e[8]! * n.z, e[1]! * n.x + e[5]! * n.y + e[9]! * n.z, e[2]! * n.x + e[6]! * n.y + e[10]! * n.z).normalize().toArray(nor, k * 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const uv = src.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (uv) {
    const out = new Float32Array(from.length * 2);
    from.forEach((i, k) => {
      out[k * 2] = uv.getX(i);
      out[k * 2 + 1] = uv.getY(i);
    });
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  }
  g.setIndex(new THREE.BufferAttribute(from.length < 65536 ? Uint16Array.from(index) : index, 1));
  for (const x of src.groups) g.addGroup(x.start, x.count, x.materialIndex);
  g.computeBoundingSphere();
  return g;
}

/** A foot this near the lowest either foot gets in a clip is down on the floor (metres). */
const FOOT_DOWN = 0.03;

/**
 * The walks' and runs' strides. A clip says how far the body went while it was recorded (the rig's
 * files carry it, scripts/people/mesh.mjs); one that doesn't is measured on the model itself: it is
 * stepped through, and while a foot is down (near the floor) it slides back under the body as fast
 * as the body goes, so how far it slides in the steps it's down gives the clip's speed, and over
 * the whole cycle its stride. Where the right foot is furthest ahead of the left is noted too, so
 * the clips can be played in step. Null if the model has no feet, or no walk or run to measure.
 */
export function measureGait(root: THREE.Object3D, clips: THREE.AnimationClip[]): Gait | null {
  const footR = root.getObjectByName('FootR') ?? root.getObjectByName('Foot.R');
  const footL = root.getObjectByName('FootL') ?? root.getObjectByName('Foot.L');
  if (!footR || !footL || !['Walk', 'Run'].every((n) => clips.some((c) => c.name === n))) return null;
  const mixer = new THREE.AnimationMixer(root);
  const v = new THREE.Vector3();
  const N = 48;
  const one = (clip: THREE.AnimationClip, alone: Stride['alone']): Stride | null => {
    const action = mixer.clipAction(clip);
    action.play();
    const z = [new Float32Array(N), new Float32Array(N)];
    const y = [new Float32Array(N), new Float32Array(N)];
    for (let k = 0; k < N; k++) {
      action.time = (k / N) * clip.duration;
      mixer.update(0);
      root.updateMatrixWorld(true);
      [footR, footL].forEach((foot, s) => {
        root.worldToLocal(foot.getWorldPosition(v));
        z[s]![k] = v.z;
        y[s]![k] = v.y;
      });
    }
    action.stop();
    mixer.uncacheAction(clip);
    const low = Math.min(...y[0]!, ...y[1]!) + FOOT_DOWN;
    let slid = 0;
    let down = 0;
    let ahead = -Infinity;
    let at = 0;
    for (let k = 0; k < N; k++) {
      const next = (k + 1) % N;
      let step = 0;
      let feet = 0;
      for (let s = 0; s < 2; s++) {
        if (y[s]![k]! > low || y[s]![next]! > low) continue;
        step += z[s]![k]! - z[s]![next]!;
        feet++;
      }
      if (feet) {
        slid += step / feet;
        down++;
      }
      const d = z[0]![k]! - z[1]![k]!;
      if (d > ahead) {
        ahead = d;
        at = k / N;
      }
    }
    // (in the air between strides the body keeps the pace it had)
    const length = Number(clip.userData.stride) || (down ? (slid / down) * N : 0);
    return length > 0.2 ? { length, dur: clip.duration, at, alone } : null;
  };
  try {
    const gait: Gait = [];
    for (const [name, alone] of GAITS) {
      const clip = clips.find((c) => c.name === name);
      if (!clip) continue;
      const g = one(clip, alone);
      if (!g) return null;
      gait.push(g);
    }
    return gait;
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    root.updateMatrixWorld(true);
  }
}
