// 1.8: what a gun model (models.ts) says about itself to whoever holds it (world/characters.ts):
// where its grip, sights and fore-end are, and the parts of it that move when it's fired.

import type * as THREE from 'three';

/** What a gun's group carries for whoever holds it (world/characters.ts). */
export interface GunRig {
  length: number;
  bore: number;
  /** The line of sight over the origin, and how far ahead of the eye the grip is when aiming. */
  sight: number;
  eye: number;
  /** A long gun's butt (z), or null: held out, or (the rotary) at the hip. */
  butt: number | null;
  /** Where the left hand holds: under the fore-end, or round an upright grip. */
  grip2: { z: number; y: number; upright: boolean } | null;
  /** Spent cases fly out here. */
  port: [number, number, number] | null;
  parts: { slide?: THREE.Group; pump?: THREE.Group; bolt?: THREE.Group; cylinder?: THREE.Group; barrels?: THREE.Group };
  /** Seconds since its last shot, and how fast the barrels turn. */
  since: number;
  turning: number;
  /** You're looking through its scope: it isn't drawn (arms/index.ts). */
  scoped?: boolean;
}

const ease = (t: number) => t * t * (3 - 2 * t);
/** 0, up to 1 at `mid` and back to 0 at `to`, from `from`. */
const there = (t: number, from: number, mid: number, to: number) => (t <= from || t >= to ? 0 : ease(t < mid ? (t - from) / (mid - from) : (to - t) / (to - mid)));

/** Its moving parts, `dt` on. Returns how far back the pump is (the hand goes with it). */
export function animateGun(mesh: THREE.Object3D, dt: number): number {
  const u = mesh.userData as GunRig;
  if (!u.parts) return 0;
  u.since += dt;
  const { slide, pump, bolt, cylinder, barrels } = u.parts;
  if (slide) slide.position.z = -0.026 * there(u.since, 0, 0.03, 0.11);
  if (bolt) {
    const back = there(u.since, 0.4, 0.68, 0.95);
    bolt.rotation.z = -0.9 * Math.min(1, there(u.since, 0.24, 0.68, 1.12) * 3);
    bolt.position.z = -0.03 - 0.055 * back;
  }
  if (cylinder) cylinder.rotation.z = (Math.PI / 3) * ease(Math.min(1, u.since / 0.14));
  if (barrels) {
    u.turning *= Math.exp(-dt * 1.6);
    barrels.rotation.z += u.turning * dt;
  }
  const back = pump ? 0.075 * there(u.since, 0.16, 0.32, 0.54) : 0;
  if (pump) pump.position.z = -back;
  return back;
}

/** It fired: the parts start round again. */
export function firedGun(mesh: THREE.Object3D): void {
  const u = mesh.userData as GunRig;
  if (!u.parts) return;
  u.since = 0;
  u.turning = 34;
}
