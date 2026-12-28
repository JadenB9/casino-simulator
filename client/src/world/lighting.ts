// The light rig. Every lit fragment pays for every light, and changing the number of lights
// recompiles every material, so the count is fixed: a warm hemisphere and one directional light
// always, plus (High only) three spots and a focus spot that glides to whichever table the player
// is nearest or playing. The three spots light the room you're in (the pit's two rows of tables,
// the poker room, the salon): walking into another room they fade out, move and fade up there.
// The hemisphere takes the colour of the room you're in, a little at a time. Warm pools on the
// floor under tables, banks and lamps are additive decals, not lights.
//
// The shop's effects (fx/) change the light at run time without adding a light: a tint pulls the
// ambient toward a colour and dims or brightens the room (the disco's dark violet, golden hour's
// gold), and a follow spot borrows the focus spot while no table has it.
//
// The spots are set so the brightest lit surface in the pit (white printing, a white chip in the
// rack) stays under about 1.5: past the floor's bloom threshold (bloom.ts) only real light
// sources go, and those are all brighter than 2 (the GLOW colours here, the signs, the LEDs).

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import { Batch, type RoomMeshes } from './batch.ts';
import type { Mats } from './materials.ts';
import { PIT_CEILING, inRect, type FloorPlan, type PlannedRoom } from './layout.ts';
import type { SpotItem } from './rooms.ts';
import { canvasTexture } from './carpet.ts';
import { giUniforms } from '../render/gi.ts';
import { LAMP } from '../render/softshadow.ts';

/** How many spots light the room you're in. */
const SPOTS = 3;
/** Candela of the pit's two wide spots and the focus spot (the other rooms' spots are in rooms.ts). */
const PIT_SPOT = 50;
const FOCUS_SPOT = 11;
/**
 * The same lamp once you sit at the table: brighter, so it models the cards and chips and throws
 * their shadows (the camera's exposure comes down to match, bloom.ts TABLE_BLOOM). It hangs over
 * the dealer's right, high and a little behind the felt, where its glints fall toward you.
 */
const TABLE_LAMP = 30;
/**
 * How brightly each room is lit on the whole (the bake's mean, scripts/bake-light.mjs prints it),
 * against a bright room's (4.5): in a dim room the lamp comes down and the camera opens up, so the cloth is as
 * bright on the screen but the room behind it isn't lost in the dark.
 */
const LEVEL: Record<string, number> = { pit: 0.76, slots: 0.7, poker: 0.7, yard: 0.5, cardroom: 0.48, salon: 0.72, online: 0.26, lounge: 0.5 };
/** How far the camera opens over a bright room's stop at a table in `room`. */
export const tableStop = (room: string): number => (LEVEL[room] ?? 1) ** -0.5;
const LAMP_AT = new THREE.Vector3(-0.62, 3.05, -0.3);

/** The rooms' spots, unless a room asks for its own colour. */
const SPOT_COLOR = '#ffcf94';
/** A follow spot (fx/spotlight.ts) on the focus light: a tight beam, bright on the one it follows. */
const FOLLOW_SPOT = 42;
const FOLLOW_ANGLE = 0.2;

/** An effect's tint (Lighting.setTint). */
export interface Tint {
  color: THREE.ColorRepresentation;
  /** How far toward `color` the ambient goes, 0-1. */
  k: number;
  /** The room's light scaled by this (default 1). */
  dim?: number;
}

const _c = new THREE.Color();
const _at = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const NO_SPOTS: SpotItem[] = [];
const _sky = new THREE.Color();
const _ground = new THREE.Color();

export class Lighting {
  readonly group = new THREE.Group();
  readonly hemi = new THREE.HemisphereLight('#ffd6a6', '#3a1810', 1.35);
  readonly sun = new THREE.DirectionalLight('#ffe2bc', 0.55);
  private spots: THREE.SpotLight[] = [];
  readonly focus: THREE.SpotLight;
  private focusTo = new THREE.Vector3();
  private focusFrom = new THREE.Vector3();
  private readonly lampAt = new THREE.Vector3(0.3, 3.2, 0.9);
  private focusOn = false;
  /** The table you sit at (its anchor), whose lamp the focus spot is. */
  private table: THREE.Object3D | null = null;
  private quality: Quality;
  /** Each room's spots (the pit's from its rows), and where the rig is heading. */
  private readonly roomSpots = new Map<string, SpotItem[]>();
  private readonly ambient = new Map<string, { sky: THREE.Color; ground: THREE.Color; k: number }>();
  private room = '';
  private fade = 1;
  private pending: string | null = null;
  /** The effects' tints by name, and the one blended in now (eased toward, so nothing snaps). */
  private readonly tints = new Map<string, Tint>();
  private readonly tintNow = { color: new THREE.Color(), k: 0, dim: 1 };
  private readonly tintColor = new THREE.Color();
  /** Where a follow spot wants the focus light (its fixture and its target), while no table has it. */
  private followAt: { from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private followOn = false;
  /**
   * The casino's light is baked (world/light/): inside it the hemisphere, the sun and the rooms'
   * spots stand down, and the effects' tint goes to the bake. The focus spot stays, for the table
   * you're at. The other zones keep the hemisphere and the sun (city.light sets them).
   */
  baked = false;

  constructor(plan: FloorPlan, quality: Quality) {
    this.group.name = 'lights';
    this.quality = quality;
    this.sun.position.set(-6, 10, 8);
    this.sun.target.position.set(0, 0, 0);
    this.group.add(this.hemi, this.sun, this.sun.target);
    for (const r of plan.rooms) {
      this.roomSpots.set(r.id, spotsOf(plan, r));
      const a = r.style.ambient;
      this.ambient.set(r.id, { sky: new THREE.Color(a.sky), ground: new THREE.Color(a.ground), k: a.k });
    }
    for (let i = 0; i < SPOTS; i++) {
      const s = new THREE.SpotLight(SPOT_COLOR, 0, 16, 1, 0.7, 1.6);
      this.spots.push(s);
    }
    this.focus = new THREE.SpotLight('#fff0dc', 0, 9, 0.62, 0.55, 1.5);
    this.focus.position.set(0, 3.2, 0);
    this.spots.push(this.focus);
    this.setQuality(quality);
    this.setRoom('pit', true);
  }

  setQuality(q: Quality): void {
    this.quality = q;
    for (const s of this.spots) {
      if (q === 'high') this.group.add(s, s.target);
      else this.group.remove(s, s.target);
    }
    const a = this.ambient.get(this.room);
    this.hemi.intensity = (a?.k ?? 1.35) * (q === 'high' ? 1 : 1.4);
    this.sun.intensity = q === 'high' ? 0.55 : 0.8;
  }

  /** The room the camera is in: its spots and its ambient light. */
  setRoom(room: string, now = false): void {
    if (room === this.room && !now) return;
    if (now) {
      this.room = room;
      this.place(room);
      this.fade = 1;
      const a = this.ambient.get(room);
      if (a) {
        this.hemi.color.copy(a.sky);
        this.hemi.groundColor.copy(a.ground);
      }
      return;
    }
    this.pending = room;
  }

  /**
   * An effect's tint (fx/): pull the ambient `k` of the way (0-1) toward `color` and scale the
   * room's light by `dim` (below 1 darker, above brighter). Several at once blend in the order
   * they were set. Null lifts it; either way the light eases there over a second or so.
   */
  setTint(id: string, tint: Tint | null): void {
    if (tint) this.tints.set(id, tint);
    else this.tints.delete(id);
  }

  /**
   * A follow spot: the focus light, from `from` (the fixture on the ceiling) onto `to`, whenever no
   * table has it (High only; on Low the effect's beam and pool stand in). Null gives it back.
   */
  follow(from: THREE.Vector3 | null, to?: THREE.Vector3): void {
    if (!from || !to) {
      this.followAt = null;
      return;
    }
    if (!this.followAt) this.followAt = { from: new THREE.Vector3(), to: new THREE.Vector3() };
    this.followAt.from.copy(from);
    this.followAt.to.copy(to);
  }

  /** Aim the focus spot at a table (null lets it fade out). */
  setFocus(p: THREE.Vector3 | null): void {
    if (!p) {
      this.focusOn = false;
      return;
    }
    if (!this.focusOn && this.focus.intensity < 1) {
      this.focusFrom.copy(p);
      this.focus.target.position.copy(p);
    }
    this.focusOn = true;
    this.focusTo.copy(p);
  }

  /** The table you sit at, or null: the focus spot becomes its lamp (setFocus still aims it). */
  sitAt(table: THREE.Object3D | null): void {
    this.table = table;
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 3);
    // the effects' tints, eased: several blend one over the other
    const tk = 1 - Math.exp(-dt * 2);
    let tintK = 0;
    let dim = 1;
    this.tintColor.setRGB(0, 0, 0);
    for (const t of this.tints.values()) {
      this.tintColor.lerp(_c.set(t.color), tintK === 0 ? 1 : t.k / (tintK + t.k));
      tintK = Math.min(1, tintK + t.k * (1 - tintK));
      dim *= t.dim ?? 1;
    }
    const now = this.tintNow;
    if (tintK > 0) now.color.lerp(this.tintColor, now.k < 0.01 ? 1 : tk);
    now.k += (tintK - now.k) * tk;
    now.dim += (dim - now.dim) * tk;

    // the focus spot: a table's, or a follow spot's while no table has it
    const following = !this.focusOn && this.followAt !== null;
    if (following !== this.followOn) {
      this.followOn = following;
      // the light fades out where it was and comes up where it's going
      if (following && this.focus.intensity < 1) this.focusFrom.copy(this.followAt!.to);
    }
    if (following) {
      const f = this.followAt!;
      this.focusFrom.lerp(f.to, 1 - Math.exp(-dt * 6));
      this.focus.position.copy(f.from);
      this.focus.target.position.set(this.focusFrom.x, 0.9, this.focusFrom.z);
      this.focus.angle = FOLLOW_ANGLE;
      this.focus.penumbra = 0.3;
      this.focus.distance = f.from.distanceTo(this.focus.target.position) + 3;
    } else {
      this.focusFrom.lerp(this.focusTo, k);
      this.focus.target.position.set(this.focusFrom.x, 0.78, this.focusFrom.z);
      _at.set(0.3, 3.2, 0.9);
      if (this.table) _at.copy(LAMP_AT).applyAxisAngle(UP, this.table.rotation.y);
      this.lampAt.lerp(_at, k);
      this.focus.position.set(this.focusFrom.x + this.lampAt.x, this.lampAt.y, this.focusFrom.z + this.lampAt.z);
      this.focus.angle = LAMP.angle;
      this.focus.penumbra = 0.55;
      this.focus.distance = 9;
    }
    // Bright enough to lift the table out of the room, not so bright that gold felt printing and
    // brass pass the bloom threshold when the camera is a metre away.
    const want = this.focusOn ? (this.table ? TABLE_LAMP / tableStop(this.room) : FOCUS_SPOT) : following ? FOLLOW_SPOT : 0;
    this.focus.intensity += (want - this.focus.intensity) * (1 - Math.exp(-dt * 4));

    // the room's spots: fade out, move to the new room, fade up
    if (this.pending !== null) {
      this.fade = Math.max(0, this.fade - dt / 0.25);
      if (this.fade === 0) {
        this.room = this.pending;
        this.pending = null;
        this.place(this.room);
      }
    } else {
      this.fade = Math.min(1, this.fade + dt / 0.35);
    }
    const list = this.roomSpots.get(this.room) ?? NO_SPOTS;
    for (let i = 0; i < SPOTS; i++) this.spots[i]!.intensity = this.baked ? 0 : (list[i]?.k ?? 0) * this.fade * now.dim;
    // the bake under an effect's tint: pulled toward its colour at the same brightness, and dimmed
    const lum = Math.max(0.2, 0.2126 * now.color.r + 0.7152 * now.color.g + 0.0722 * now.color.b);
    giUniforms.giTint.value.setRGB(1, 1, 1).lerp(_c.copy(now.color).multiplyScalar(0.8 / lum), now.k).multiplyScalar(now.dim);
    // the ambient drifts to the room's colour (and whatever an effect has tinted it)
    const a = this.ambient.get(this.pending ?? this.room);
    if (a) {
      const t = 1 - Math.exp(-dt * 2.5);
      this.hemi.color.lerp(_sky.copy(a.sky).lerp(now.color, now.k), t);
      this.hemi.groundColor.lerp(_ground.copy(a.ground).lerp(_c.copy(now.color).multiplyScalar(0.3), now.k * 0.6), t);
      const target = a.k * (this.quality === 'high' ? 1 : 1.4) * now.dim;
      this.hemi.intensity += (target - this.hemi.intensity) * t;
    }
    this.sun.intensity = this.baked ? 0 : (this.quality === 'high' ? 0.55 : 0.8) * Math.min(1, now.dim);
  }

  /** How far an effect's tint has got (0: none), for the checks. */
  get tinted(): number {
    return this.tintNow.k;
  }

  private place(room: string): void {
    const list = this.roomSpots.get(room) ?? [];
    this.spots.slice(0, SPOTS).forEach((s, i) => {
      const sp = list[i];
      if (!sp) {
        s.intensity = 0;
        return;
      }
      s.angle = sp.angle;
      s.color.set(sp.color ?? SPOT_COLOR);
      s.position.set(sp.x, (sp as SpotItem & { y?: number }).y ?? 3.3, sp.z);
      s.target.position.set(sp.tx, 0.8, sp.tz);
      s.target.updateMatrixWorld();
    });
  }
}

/** A room's spots: the pit's two wide pools over its rows, or what the room asks for. */
function spotsOf(plan: FloorPlan, r: PlannedRoom): (SpotItem & { y?: number })[] {
  if (r.id === 'pit') {
    const P = plan.pit;
    const rowN = plan.stations.find((s) => s.room === 'pit' && s.zone === 'pit' && s.yaw !== 0)?.z ?? (P.z0 + P.z1) / 2 - 2;
    const rowS = plan.stations.find((s) => s.room === 'pit' && s.zone === 'pit' && s.yaw === 0)?.z ?? (P.z0 + P.z1) / 2 + 2;
    const cx = (P.x0 + P.x1) / 2;
    return [
      { x: cx, z: rowN + 0.6, tx: cx, tz: rowN, k: PIT_SPOT, angle: 1.05, y: PIT_CEILING - 0.4 },
      { x: cx, z: rowS - 0.6, tx: cx, tz: rowS, k: PIT_SPOT, angle: 1.05, y: PIT_CEILING - 0.4 },
    ];
  }
  return r.spots.map((s) => ({ ...s, y: r.style.ceiling - 0.1 }));
}

/**
 * Warm pools on the floor: one additive decal mesh for all of them, per room. Under tables, banks
 * and lamps a pool with a bright middle and a long soft edge, amber like incandescent light on red
 * carpet; under the ceilings' downlights over the walkways, a small faint scallop each.
 */
export function buildPools(pools: { x: number; z: number; r: number; room: string }[], downlights: { x: number; z: number; room: string }[], plan: FloorPlan, b: Batch, m: Mats): void {
  m.define1('pool-warm', () => {
    const tex = canvasTexture(poolCanvas(128), 1);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    return new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color('#ff9f4a').multiplyScalar(0.05), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  });
  const mat = m.get('pool-warm');
  const flat = (x: number, z: number, r: number, y: number) => {
    const g = new THREE.PlaneGeometry(r * 2, r * 2);
    b.add(g, mat, new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(x, y, z)));
  };
  for (const p of pools) {
    b.room = p.room;
    flat(p.x, p.z, p.r, 0.014);
  }
  // downlights over the walkways only: over stations and furniture their scallop would land on tops
  for (const d of downlights) {
    if (!plan.aisles.some((a) => inRect(a, d.x, d.z, -0.4))) continue;
    b.room = d.room;
    flat(d.x, d.z, 0.85, 0.012);
  }
}

/** A pool's falloff: a warm middle, then a long, soft edge (no ring where it ends). */
function poolCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    // a smooth bell: bright middle, gentle shoulder, fades to nothing at the edge
    const a = Math.pow(Math.cos((t * Math.PI) / 2), 2.2);
    g.addColorStop(t, `rgba(255,255,255,${a.toFixed(3)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** The glows' colours, pushed past 1 so they bloom (and still read bright without bloom). */
export const GLOW = {
  /** The pit's cove strip, washing the fascia. */
  warm: new THREE.Color('#ffe2bb').multiplyScalar(3.0),
  /** Pendant diffusers and the cashier's window lights. */
  soft: new THREE.Color('#ffdcb2').multiplyScalar(2.2),
  /** The low ceiling's downlights. */
  bulb: new THREE.Color('#fff4e2').multiplyScalar(3.4),
  /** Shelf and counter light strips. */
  shelf: new THREE.Color('#ffcf98').multiplyScalar(2.8),
};

type GlowPlace = THREE.Matrix4 | { x?: number; y?: number; z?: number; rx?: number; ry?: number };

/**
 * The floor's glowing strips and discs (the slot islands' LED underglow and corner bars, the
 * coves, the downlights, shelf and counter lights): one unlit mesh coloured per vertex for all of
 * them, kept per room, so they cost one draw call between them instead of one per colour.
 */
export class GlowMerge {
  private readonly batch = new Batch();
  private readonly material = new THREE.MeshBasicMaterial({ vertexColors: true });

  /** Where the next pieces go. */
  set room(id: string) {
    this.batch.room = id;
  }

  get room(): string {
    return this.batch.room;
  }

  add(geo: THREE.BufferGeometry, color: THREE.Color, place: GlowPlace): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    g.applyMatrix4(place instanceof THREE.Matrix4 ? place : new THREE.Matrix4().compose(new THREE.Vector3(place.x ?? 0, place.y ?? 0, place.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(place.rx ?? 0, place.ry ?? 0, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const n = g.getAttribute('position').count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.batch.raw(g, this.material);
  }

  box(color: THREE.Color, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, ry = 0): void {
    this.add(new THREE.BoxGeometry(sx, sy, sz), color, { x: cx, y: cy, z: cz, ry });
  }

  /** One mesh of everything added, under `parent`. */
  build(parent: THREE.Object3D): RoomMeshes {
    this.material.name = 'glow';
    const out = this.batch.build(parent, 'floor');
    for (const m of out.meshes) m.name = 'floor:glow';
    return out;
  }
}
