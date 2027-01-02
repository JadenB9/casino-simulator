// Rooms of their own (2.2.5): the boutique's showroom, the valet's studio and the dressing room are
// built under the floor and drawn by the game's one renderer. They used to be lit together with the
// casino, and a shader is made for the lamps it's drawn under: opening the boutique gave everybody's
// shaders nine more lamps, and the page stood still for the seconds it took to make them all again.
//
// So a room is on a layer of its own, and while it's open the camera sees nothing else: not the
// casino, which then isn't drawn either, nor its lamps. What a room needs is then always the same,
// and is made ahead while you walk the floor (`warmApart`). Someone quicker than that isn't held up
// either: each thing in the room shows as soon as it's ready, and the page goes on in the meantime.

import * as THREE from 'three';
import { alone, card, shadersAhead } from './ready.ts';
import { SLICE_MS, breath } from './slices.ts';
import { uploadPictures } from './upload.ts';

/** The rooms' layer (everything else is on 0). */
export const APART = 5;
const ONLY = 1 << APART;

/** Every room has this many lamps, dark ones making up the number, so they share their shaders. */
const LAMPS = { spots: 3, points: 6 };

/** Dark lamps to make up the rooms' number (call it on a room with its own lamps in it). */
export function evenLamps(group: THREE.Group): void {
  let spots = 0;
  let points = 0;
  group.traverse((o) => {
    if ((o as THREE.SpotLight).isSpotLight) spots++;
    if ((o as THREE.PointLight).isPointLight) points++;
  });
  for (; spots < LAMPS.spots; spots++) group.add(new THREE.SpotLight('#000000', 0, 1));
  for (; points < LAMPS.points; points++) group.add(new THREE.PointLight('#000000', 0, 1));
}

const drawn = (o: THREE.Object3D): o is THREE.Mesh => !!(o as THREE.Mesh).material;
const isLamp = (o: THREE.Object3D): boolean => (o as THREE.Light).isLight === true;
const matsOf = (o: THREE.Mesh): THREE.Material[] => (Array.isArray(o.material) ? o.material : [o.material]);

interface Program {
  usedTimes: number;
  isReady(): boolean;
}
/** What the renderer keeps of a material: the shaders made for it, and the one it's drawn with. */
const kept = (r: THREE.WebGLRenderer, m: THREE.Material) => r.properties.get(m) as { programs?: Map<string, Program>; currentProgram?: Program };

/** The room as the renderer will see it: its own lamps, and the casino's air. */
function stageOf(group: THREE.Object3D, scene: THREE.Scene): THREE.Scene {
  const s = new THREE.Scene();
  s.environment = scene.environment;
  s.environmentIntensity = scene.environmentIntensity;
  s.environmentRotation.copy(scene.environmentRotation);
  s.fog = scene.fog;
  // (only to be looked through: the room stays where it is)
  s.children.push(group);
  return s;
}

/**
 * What one draw holds for everybody, wherever they are (the shadows under their feet, the sparks and
 * the smoke of what they're having): the rooms see these as well as the casino.
 */
const everywhere = new Set<THREE.Object3D>();
export function seenApart(o: THREE.Object3D): void {
  everywhere.add(o);
}
export function notApart(o: THREE.Object3D): void {
  everywhere.delete(o);
}

const show = (o: THREE.Object3D): void => (everywhere.has(o) ? o.layers.enable(APART) : o.layers.set(APART));

/** How many rooms a camera is in: it goes back to the casino with the last of them. */
const open = new WeakMap<THREE.Camera, number>();

/** A room before the camera, from when it's made until `leave`. */
export class RoomApart {
  private readonly stage: THREE.Scene;
  private readonly asked = new WeakSet<THREE.Object3D>();
  private left = false;

  constructor(
    scene: THREE.Scene,
    private readonly camera: THREE.Camera,
    private readonly group: THREE.Group,
  ) {
    scene.add(group);
    this.stage = stageOf(group, scene);
    open.set(camera, (open.get(camera) ?? 0) + 1);
    camera.layers.set(APART);
    // (the lamps first: what's shared is drawn under them too)
    this.take();
    const shared = [...everywhere].filter((o): o is THREE.Mesh => drawn(o) && !o.layers.isEnabled(APART));
    if (shared.length) void this.bring(shared);
  }

  /**
   * What has come into the room since the last look (a model that was loading, the next piece tried
   * on): shown right away when its shaders are there, as soon as they are when not. Every frame.
   */
  take(): void {
    const fresh: THREE.Mesh[] = [];
    this.group.traverse((o) => {
      if (o.layers.mask === ONLY || this.asked.has(o)) return;
      if (isLamp(o)) o.layers.set(APART);
      else if (drawn(o)) {
        this.asked.add(o);
        fresh.push(o);
      }
    });
    if (fresh.length) void this.bring(fresh);
  }

  private async bring(fresh: THREE.Mesh[]): Promise<void> {
    if (!card) return fresh.forEach(show);
    const { renderer } = card;
    const late: THREE.Mesh[] = [];
    let t = performance.now();
    for (const o of fresh) {
      let ready = true;
      try {
        alone(o, () => renderer.compile(o, this.camera, this.stage));
        ready = matsOf(o).every((m) => kept(renderer, m).currentProgram?.isReady() ?? true);
      } catch {
        /* made when it's drawn, then */
      }
      if (ready) show(o);
      else late.push(o);
      if (performance.now() - t < SLICE_MS * 2) continue;
      await breath();
      t = performance.now();
    }
    while (late.length && !this.left) {
      await breath();
      for (let i = late.length - 1; i >= 0; i--) {
        if (!matsOf(late[i]!).every((m) => kept(renderer, m).currentProgram?.isReady() ?? true)) continue;
        show(late[i]!);
        late.splice(i, 1);
      }
    }
  }

  leave(): void {
    if (this.left) return;
    this.left = true;
    this.group.removeFromParent();
    const n = open.get(this.camera)! - 1;
    open.set(this.camera, n);
    if (n === 0) this.camera.layers.set(0);
  }
}

const pinned = new WeakSet<Program>();

/**
 * Make ready what a room will need, before anybody opens it: a few milliseconds a frame, and the
 * graphics card's own work beside the page's. `group` is a room that isn't in the scene, with one of
 * everything that may stand in it. It can be thrown away afterwards: its shaders are kept.
 */
export async function warmApart(group: THREE.Object3D): Promise<void> {
  if (!card) return;
  const { renderer, scene } = card;
  const camera = card.camera.clone();
  camera.layers.set(APART);
  const stage = stageOf(group, scene);
  const mats = new Set<THREE.Material>();
  const all: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (isLamp(o)) o.layers.set(APART);
    if (drawn(o)) all.push(o);
  });
  for (const o of everywhere) if (drawn(o)) all.push(o);
  for (const o of all) for (const m of matsOf(o)) mats.add(m);
  await shadersAhead(renderer, all, camera, stage);
  // three throws a shader away with the last material that uses it: these stay for the next time
  for (const m of mats) {
    for (const p of kept(renderer, m).programs?.values() ?? []) {
      if (pinned.has(p)) continue;
      pinned.add(p);
      p.usedTimes++;
    }
  }
  await uploadPictures(renderer, group, true);
}
