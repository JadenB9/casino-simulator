// The staff the floor's life brings (waiters, bankers, the shopkeeper, the bartender): characters
// like the dealers (npcs.ts), dressed in the same made-in-code uniforms, drawn with the characters'
// one shared material as one mesh each. Waiters wear a deep teal waistcoat (the bar's colour), the
// bartender wine red, bankers a navy blazer and the shopkeeper a black one.
//
// Each member is placed by whoever runs it (a waiter's round, a banker's window) and the crew gives
// it life: the idle clip at its own pace, weight shifts while standing, a head that turns to whoever
// comes near, and motions laid over the clips (motions.ts: a nod, a drink handed over, notes
// counted), with a held pose under them (a tray on the left hand).
//
// Cost, as npcs.ts: a member out of the camera's view is hidden and not animated; past LIVE_M it
// gives way to a still copy of itself, drawn with everyone in the same uniform as one instanced
// mesh. Every shadow is one instanced mesh. Each stands on a collision post that goes where they go.

import * as THREE from 'three';
import { SKIN_TONES, type Body, type Look } from '../../../../shared/src/look.ts';
import { StandIns } from '../people/far.ts';
import { uniformOutfit, type Characters, type Person, type UniformId } from '../characters.ts';
import type { Collider, Post } from '../collision.ts';
import { turnToward } from '../npcs.ts';
import { Poser, blend, type Pose } from './pose.ts';
import { MOTIONS, type Motion, type MotionId } from './motions.ts';

/** 2.1: the concierge, the pianist and the guests come with a crew of their own (guests.ts); a guest brings their own look. */
export type CrewRole = 'waiter' | 'bartender' | 'banker' | 'shopkeeper' | 'concierge' | 'pianist' | 'guest';

/** Drawn live out to here (metres from the camera), a still copy beyond (back in 1 m nearer). */
export const LIVE_M = 22;
/** How near someone must be for a head to turn their way. */
const NOTICE_M = 3.6;
const POST_R = 0.28;
const POST_TOP = 1.9;

const DRESS: Record<Exclude<CrewRole, 'guest'>, { uniform: UniformId; top: string; bottom: string }> = {
  waiter: { uniform: 'vest', top: '#0f3a36', bottom: '#15161a' },
  bartender: { uniform: 'vest', top: '#5a1a26', bottom: '#1a1b20' },
  banker: { uniform: 'blazer', top: '#1d2a44', bottom: '#1a1b20' },
  shopkeeper: { uniform: 'blazer', top: '#18181c', bottom: '#141417' },
  concierge: { uniform: 'blazer', top: '#4a1a24', bottom: '#17171b' },
  pianist: { uniform: 'blazer', top: '#121215', bottom: '#121215' },
};

const HAIR_LIGHT = ['#2b1d14', '#4a3020', '#1b1512', '#6b4226', '#8f6a3e', '#7a3b22', '#b89660', '#8c8a86', '#0e0c0b'];
const HAIR_DARK = ['#0e0c0b', '#1b1512', '#2b1d14', '#3a2618', '#6f6c68'];
const HEIGHTS = [1.0, 0.975, 1.03, 0.99, 1.045, 0.965, 1.015];

/** A small deterministic generator: the same crew on every visit and every client. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The crew's looks and heights, one each, none alike: skin tones and heights walk their lists at
 * different strides from a start of their own (not the dealers'), hair and body vary on top.
 */
export function crewLooks(roles: CrewRole[], seed = 4242): { look: Look; scale: number; face: number }[] {
  const r = rng(seed);
  const skinStart = Math.floor(r() * SKIN_TONES.length);
  const heightStart = Math.floor(r() * HEIGHTS.length);
  const faces: Record<Body, number> = { f: 2, m: 3 };
  return roles.map((role, i) => {
    const body: Body = r() < 0.5 ? 'f' : 'm';
    const skin = (skinStart + i * 3) % SKIN_TONES.length;
    const hairs = skin >= 5 ? HAIR_DARK : HAIR_LIGHT;
    const hair = hairs[(i * 5 + Math.floor(r() * hairs.length)) % hairs.length]!;
    const d = DRESS[role === 'guest' ? 'banker' : role];
    const look: Look = { v: 1, body, outfit: uniformOutfit(d.uniform), skin, hair, top: d.top, bottom: d.bottom, shoes: '#0c0c0e' };
    const scale = HEIGHTS[(heightStart + i) % HEIGHTS.length]! * (body === 'f' ? 0.975 : 1);
    // (the faces in turn, from a start of their own too)
    return { look, scale, face: faces[body]++ };
  });
}

/** 2.1: how a crew is drawn, where it isn't the staff's way: live out to `live` metres, at most `cap` of them at once. */
export interface CrewOptions {
  name?: string;
  live?: number;
  cap?: number;
  seed?: number;
}

/** 2.1: someone who isn't simply standing on the floor in their uniform. */
export interface MemberOptions {
  /** A guest's own clothes and face. */
  look?: Look;
  /** Sitting: the seat's top, and whether it's a seat of its own (hands in the lap) or one at a machine. */
  sit?: { top: number; lap: boolean };
  /** What they stand on (the bar's stage). */
  y?: number;
  /** No collision post (someone on a seat: the seat has its own). */
  ghost?: boolean;
}

export interface Member {
  readonly role: CrewRole;
  readonly ch: Person;
  readonly poser: Poser;
  readonly scale: number;
  /** Where to draw them this frame, and which way they face (rotation.y). */
  x: number;
  z: number;
  yaw: number;
  /** 0 standing, 1 a full walk (Character.setMotion). */
  motion: number;
  /** A pose held under the motions (a tray on the left hand). */
  hold: Pose | null;
  /** Where the eyes go; null lets them look at whoever comes near. */
  look: THREE.Vector3 | null;
  /** Shown live this frame (in view and near enough). */
  shown: boolean;
  /** 2.1: the height they stand at, the seat they sit on, and not here at all just now. */
  y: number;
  readonly sit: { top: number; lap: boolean } | null;
  gone: boolean;
  /** internal */
  act: { m: Motion; t: number } | null;
  col: Post | null;
  gazeWho: THREE.Object3D | null;
  gazeUntil: number;
  gaze: THREE.Vector3;
  /** Weight shifts while standing (their own seed), and whether they're on now. */
  sway: number;
  swaying: boolean;
}

export class Crew {
  readonly group = new THREE.Group();
  readonly members: Member[] = [];
  private blobs: THREE.InstancedMesh | null = null;
  /** Still copies, one lot for each way of standing or sitting there is. */
  private readonly far = new Map<string, StandIns>();
  private readonly ranks: number[] = [];
  /** How far out they're drawn live, and how many at once (guests.ts changes them with the quality). */
  live: number;
  cap: number;
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  private readonly cam = new THREE.Vector3();
  private readonly people: THREE.Vector3[] = [];
  private readonly peopleWho: THREE.Object3D[] = [];
  private readonly pool: THREE.Vector3[] = [];
  private readonly rand = rng(733);
  private clock = 0;
  private readonly looks: ReturnType<typeof crewLooks>;

  /** `roles` in the order members will be added (their looks are dealt out up front). */
  constructor(
    private readonly characters: Characters,
    private readonly col: Collider | null,
    roles: CrewRole[],
    private readonly opts: CrewOptions = {},
  ) {
    this.group.name = opts.name ?? 'floor-life';
    this.live = opts.live ?? LIVE_M;
    this.cap = opts.cap ?? Infinity;
    this.looks = crewLooks(roles, opts.seed);
  }

  private standIn(m: Member): StandIns | undefined {
    return this.far.get(postureOf(m));
  }

  /** A new member, standing at (x, z) facing `yaw`. */
  add(role: CrewRole, x: number, z: number, yaw: number, o: MemberOptions = {}): Member {
    const i = this.members.length;
    const { look, scale: tall, face } = this.looks[i] ?? crewLooks([role], 9000 + i)[0]!;
    const d = role === 'guest' ? null : DRESS[role];
    // (a guest's height is in their look: their seat's is measured in metres)
    const scale = d ? tall : 1;
    const wears: Look = d ? { ...look, top: d.top, bottom: d.bottom, outfit: uniformOutfit(d.uniform, face) } : (o.look ?? look);
    const ch = this.characters.create(wears, '', { blob: false, staff: true });
    ch.root.scale.setScalar(scale);
    ch.root.visible = false;
    ch.root.position.set(x, o.y ?? 0, z);
    ch.root.rotation.y = yaw;
    if (o.sit) ch.sit(o.sit.top / scale, o.sit.lap);
    const r = rng(i * 7919 + 101);
    ch.setPace(0.88 + r() * 0.24, r());
    const sway = r() * 10;
    this.group.add(ch.root);
    const m: Member = {
      role,
      ch,
      poser: new Poser(ch.root),
      scale,
      x,
      z,
      yaw,
      motion: 0,
      hold: null,
      look: null,
      shown: false,
      act: null,
      col: this.col && !o.ghost ? this.col.post(x, z, POST_R, POST_TOP, { cam: false }) : null,
      y: o.y ?? 0,
      sit: o.sit ?? null,
      gone: false,
      gazeWho: null,
      gazeUntil: 0,
      gaze: new THREE.Vector3(),
      sway,
      swaying: false,
    };
    this.members.push(m);
    return m;
  }

  /**
   * Resolves when every uniform's model is ready; then the far copies are baked (`idle`, 2.1: a
   * quiet moment waited for between one lot of them and the next, for a crew that comes late).
   */
  async load(idle?: () => Promise<void>): Promise<void> {
    const seen = new Set<string>();
    const waits: Promise<void>[] = [];
    for (const m of this.members) {
      const look = m.ch.currentLook;
      const key = `${look.body}/${look.outfit}`;
      if (seen.has(key)) continue;
      seen.add(key);
      waits.push(this.characters.load(look));
    }
    await Promise.all(waits.map((w) => w.catch((err) => console.warn('crew uniform failed to load', err))));
    // (room for a few more: a shopkeeper can arrive with a boutique later)
    this.blobs = new THREE.InstancedMesh(this.characters.blobGeometry, this.characters.blob, this.members.length + 4);
    this.blobs.name = 'crew-shadows';
    this.blobs.renderOrder = 1;
    this.blobs.frustumCulled = false;
    this.blobs.count = 0;
    this.group.add(this.blobs);
    // the cage's tellers and the boutique's keeper stand in corners behind bars and counters: from
    // across the floor they simply aren't drawn
    const lots = new Map<string, Member[]>();
    for (const m of this.members) {
      if (m.role === 'banker' || m.role === 'shopkeeper') continue;
      // (settled on their seat, for the copy to be made of)
      if (m.sit) m.ch.update(1 / 60);
      const key = postureOf(m);
      lots.set(key, [...(lots.get(key) ?? []), m]);
    }
    for (const [key, ms] of lots) {
      const far = new StandIns(this.characters, this.group, this.opts.name ? `${this.opts.name}-far` : 'crew-far');
      far.build(ms.map((m) => m.ch));
      this.far.set(key, far);
      await idle?.();
    }
  }

  /** Play a motion over whatever they're doing (a new one replaces one still playing). */
  play(m: Member, motion: MotionId | Motion): void {
    m.act = { m: typeof motion === 'string' ? MOTIONS[motion] : motion, t: 0 };
  }

  /** Seconds left of the motion playing, 0 when none. */
  playing(m: Member): number {
    return m.act ? Math.max(0, m.act.m.dur - m.act.t) : 0;
  }

  /** Stop a motion that is playing. */
  still(m: Member): void {
    m.act = null;
  }

  /**
   * Every frame, after the owners have placed their members. `rooms` are the rooms the camera can
   * see into (visibility.ts) and `roomOf` says which one a point is in: anyone elsewhere isn't
   * drawn, not even as a still copy.
   */
  update(dt: number, camera: THREE.Camera, rooms: ReadonlySet<string> | null = null, sees: ((room: string, box: THREE.Box3) => boolean) | null = null, roomOf: ((x: number, z: number) => string | null) | null = null): void {
    this.clock += dt;
    camera.updateMatrixWorld();
    camera.getWorldPosition(this.cam);
    const cam = camera as THREE.PerspectiveCamera;
    this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProj);
    this.gatherPeople();
    let blobs = 0;
    const most = this.reach(rooms, roomOf);
    for (const m of this.members) {
      const root = m.ch.root;
      const moved = root.position.x !== m.x || root.position.z !== m.z || root.rotation.y !== m.yaw;
      root.position.x = m.x;
      root.position.y = m.y;
      root.position.z = m.z;
      root.rotation.y = m.yaw;
      if (m.col) {
        m.col.cx = m.x;
        m.col.cz = m.z;
        m.col.walk = !m.gone;
      }
      const d = Math.hypot(m.x - this.cam.x, m.z - this.cam.z);
      const near = (m.shown ? d < this.live : d < this.live - 1) && rank(m, d) <= most;
      this.sphere.center.set(m.x, m.y + 0.95, m.z);
      const room = rooms && roomOf ? roomOf(m.x, m.z) : null;
      _box.min.set(m.x - 0.4, 0, m.z - 0.4);
      _box.max.set(m.x + 0.4, 1.9, m.z + 0.4);
      const seen = !m.gone && (!rooms || !room || (rooms.has(room) && (!sees || sees(room, _box))));
      const show = seen && near && this.frustum.intersectsSphere(this.sphere);
      const farShow = seen && !show && !near;
      this.standIn(m)?.show(m.ch, farShow, moved);
      if (show !== m.shown) {
        m.shown = show;
        root.visible = show;
      }
      if (m.act) {
        m.act.t += dt;
        if (m.act.t >= m.act.m.dur) m.act = null;
      }
      if (!show) continue;
      // (someone sitting is over their seat's own shadow)
      if (this.blobs && !m.sit && blobs < this.blobs.instanceMatrix.count) {
        _mat.makeScale(m.scale, 1, m.scale).setPosition(m.x, m.y + 0.012, m.z);
        this.blobs.setMatrixAt(blobs++, _mat);
      }
      m.ch.setMotion(m.motion);
      // weight from foot to foot while standing still, not on the move
      const standing = m.motion < 0.05;
      if (standing !== m.swaying) {
        m.swaying = standing;
        m.ch.sway(standing ? m.sway : null);
      }
      m.poser.restore();
      m.ch.lookAt(this.gazeFor(m));
      m.ch.update(dt);
      const act = m.act ? m.act.m.pose(m.act.t) : null;
      if (m.hold || act) m.poser.apply(blend([m.hold ?? {}, 1], [act ?? {}, 1]));
    }
    if (this.blobs) {
      this.blobs.count = blobs;
      this.blobs.instanceMatrix.needsUpdate = true;
    }
    for (const f of this.far.values()) f.update();
  }

  /** How near the furthest of the ones drawn live may be, with no more than `cap` of them (Infinity: all). */
  private reach(rooms: ReadonlySet<string> | null, roomOf: ((x: number, z: number) => string | null) | null): number {
    if (this.members.length <= this.cap) return Infinity;
    const r = this.ranks;
    r.length = 0;
    for (const m of this.members) {
      const d = Math.hypot(m.x - this.cam.x, m.z - this.cam.z);
      if (m.gone || d > this.live) continue;
      const room = rooms && roomOf ? roomOf(m.x, m.z) : null;
      if (room && !rooms!.has(room)) continue;
      this.sphere.center.set(m.x, m.y + 0.95, m.z);
      if (this.frustum.intersectsSphere(this.sphere)) r.push(rank(m, d));
    }
    if (r.length <= this.cap) return Infinity;
    r.sort((a, b) => a - b);
    return r[this.cap - 1]!;
  }

  dispose(): void {
    for (const m of this.members) {
      m.ch.dispose();
      if (m.col && this.col) {
        const i = this.col.posts.indexOf(m.col);
        if (i >= 0) this.col.posts.splice(i, 1);
      }
    }
    this.blobs?.dispose();
    for (const f of this.far.values()) f.dispose();
    this.group.removeFromParent();
  }

  /** Where the eyes go: what the owner asked for, else whoever is near and in front, else ahead. */
  private gazeFor(m: Member): THREE.Vector3 | null {
    if (m.look) return m.look;
    let best = -1;
    let bestD = NOTICE_M;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i]!;
      const dd = Math.hypot(p.x - m.x, p.z - m.z);
      if (dd > NOTICE_M || dd < 0.3) continue;
      if (Math.abs(turnToward(m.yaw, m.x, m.z, p.x, p.z)) > 1.6) continue;
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    const who = best >= 0 ? this.peopleWho[best]! : null;
    const keep = m.gazeWho !== null && this.clock < m.gazeUntil && this.peopleWho.includes(m.gazeWho);
    if (who && !keep && who !== m.gazeWho) {
      m.gazeWho = who;
      m.gazeUntil = this.clock + 1.5 + this.rand() * 2;
    } else if (!who && !keep) {
      m.gazeWho = null;
    }
    if (!m.gazeWho) return null;
    const i = this.peopleWho.indexOf(m.gazeWho);
    return i >= 0 ? m.gaze.copy(this.people[i]!) : null;
  }

  /** Where everyone who isn't staff is, heads up. */
  private gatherPeople(): void {
    this.people.length = 0;
    this.peopleWho.length = 0;
    let n = 0;
    for (const p of this.characters.people()) {
      const r = p.root;
      let shown = r.parent !== null;
      for (let o: THREE.Object3D | null = r; o && shown; o = o.parent) shown = o.visible || (o === r && r.userData.offscreen === true);
      if (!shown) continue;
      const head = this.pool[n] ?? (this.pool[n] = new THREE.Vector3());
      n++;
      this.people.push(head.set(r.position.x, r.position.y + 1.55 * r.scale.y, r.position.z));
      this.peopleWho.push(r);
    }
  }
}

/** How a member is posed at rest: those alike can share a still copy. */
const postureOf = (m: Member): string => (m.sit ? `${m.sit.top.toFixed(2)}${m.sit.lap ? 'l' : ''}` : '');
/** Their place in the queue to be drawn live: by distance, whoever is drawn already half a metre ahead. */
const rank = (m: Member, d: number): number => (m.shown ? d - 0.5 : d);

const _mat = new THREE.Matrix4();
const _box = new THREE.Box3();
