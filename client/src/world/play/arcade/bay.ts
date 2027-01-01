// What every kind of arcade machine has in common: where it stands, and what index.ts asks of it.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { ArcadeState, Machine } from '../../../../../shared/src/play/arcade.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import type { Pose } from '../../gestures.ts';
import type { PlayHost } from '../index.ts';
import type { Stage } from '../stage.ts';

/** A machine in the world: its station, its middle on the floor, its turn (its front is its +z). */
export interface Cab {
  at: string;
  g: Machine;
  x: number;
  z: number;
  ry: number;
  y?: number;
}

export interface Slot extends Cab {
  m: THREE.Matrix4;
  /** Who's on it and how it stands, as the server has it. */
  s: ArcadeState | null;
}

/** All the machines of one kind. */
export interface Bay {
  readonly slots: Slot[];
  /** How far before its middle you stand, and what to call it. */
  readonly front: number;
  readonly name: string;
  /** You're at it: its controls go on the stage. */
  begin(c: Slot, st: Stage): void;
  end(): void;
  /** Every frame; `seen` whether anyone could make anything of it from where the camera is. */
  update(dt: number, now: number, seen: (c: Slot) => number): void;
  view(cam: THREE.PerspectiveCamera, dt: number): void;
  event?(c: Slot, e: PlayEvent): void;
  /** How somebody at it holds themselves; `mine` when it's you. */
  pose(c: Slot, t: number): Pose;
  dispose(): void;
}

export interface Arc {
  host: PlayHost;
  group: THREE.Group;
  quality: Quality;
  high: boolean;
  /** The artwork's sheet, lit as it is. */
  sheet: THREE.MeshBasicMaterial;
}

export const local = (m: THREE.Matrix4, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);

const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _u = new THREE.Vector3();
const _r = new THREE.Vector3();
const _to = new THREE.Vector3();

/**
 * The camera square before something w by h (m) so that it fills what's free of the view: under the
 * heads-up line, over the controls. `c` its middle, `n` toward the eye, `u` up, in the machine's frame.
 */
export function fill(cam: THREE.PerspectiveCamera, m: THREE.Matrix4, c: [number, number, number], n: [number, number, number], w: number, h: number, room: { top: number; bottom: number; left: number; right: number; k: number }): void {
  const H = innerHeight;
  const free = H - room.top - room.bottom;
  const ppm = Math.min(free / h, (innerWidth - room.left - room.right - 20) / w);
  const d = H / (2 * Math.tan((cam.fov * Math.PI) / 360) * ppm);
  _c.set(...c).applyMatrix4(m);
  _n.set(...n).transformDirection(m);
  _u.set(0, 1, 0).addScaledVector(_n, -_n.y).normalize();
  // its middle goes where the free part's is
  _c.addScaledVector(_u, -(H / 2 - (room.top + free / 2)) / ppm);
  _c.addScaledVector(_r.crossVectors(_u, _n), (room.right - room.left) / 2 / ppm);
  _to.copy(_c).addScaledVector(_n, d);
  cam.position.lerp(_to, room.k);
  _look.lerp(_c, room.k);
  cam.lookAt(_look);
}
const _look = new THREE.Vector3();
/** Where the camera looked before it comes here. */
export function lookFrom(cam: THREE.PerspectiveCamera): void {
  cam.getWorldDirection(_look).multiplyScalar(1.5).add(cam.position);
}

/** How much of the view the controls take at the foot (css px), looked at now and then. */
export class Room {
  top = 60;
  bottom = 120;
  /** On a phone held sideways the view goes between your balance and the menu. */
  left = 0;
  right = 0;
  k = 1;
  private t = 0;
  private age = 0;
  constructor(private readonly st: Stage) {
    this.look();
  }
  private look(): void {
    const r = this.st.card.getBoundingClientRect();
    this.bottom = Math.max(0, innerHeight - r.top) + 8;
    const menu = innerHeight < 480 ? document.querySelector('.hud-online')?.getBoundingClientRect().left : undefined;
    const between = !!menu && menu > 380;
    this.top = between ? 8 : 62;
    this.left = between ? 128 : 0;
    this.right = between ? innerWidth - menu : 0;
  }
  update(dt: number): this {
    this.age += dt;
    if ((this.t -= dt) <= 0) {
      this.t = 0.5;
      this.look();
    }
    // quickly there, then held
    this.k = this.age > 1 ? 1 : 1 - Math.exp(-dt * 9);
    return this;
  }
}

/** At a cabinet's controls: one hand on the stick, one over the buttons. */
export function atControls(t: number, wide = 0.15, low = 0): Pose {
  const a = Math.sin(t * 7.3) * 0.012;
  const b = Math.max(0, Math.sin(t * 5.1)) * 0.02;
  return {
    handL: { at: [wide + a, -0.42 - low, 0.43], elbow: [0.6, -0.8, -0.2], palm: [0, -1, 0.1], fingers: [-0.1, -0.1, 1], fist: 0.55 },
    handR: { at: [-wide, -0.42 - low + b, 0.43], elbow: [-0.6, -0.8, -0.2], palm: [0, -1, 0.1], fingers: [0.1, -0.15, 1], fist: 0.3 },
    torso: [0.07, Math.sin(t * 0.9) * 0.05, 0],
    chest: [0.05, 0, 0],
    head: [0.2, Math.sin(t * 1.7) * 0.05, 0],
    legs: 0,
  };
}

/** A canvas as a texture that's drawn to again and again. */
export function screenTexture(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D; t: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return { c, g: c.getContext('2d')!, t };
}
