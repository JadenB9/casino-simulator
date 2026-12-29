// The computer every online game is played on: a desk with a monitor, keyboard and mouse, as it
// stands in the online lounge (its gaming chair is furniture: world/furniture-spec.ts BUILT_IN). The monitor's glass is where the game's screen
// goes: its corners are exported so the DOM screen (screen.ts) maps onto it exactly and the play
// camera sits square to it. On the floor the glass shows the game's own attract picture.
//
// The desk and everything on it is one piece of the furniture pack, shared by the lounge's two
// dozen desks; the game's picture and its coloured light are put on it here.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Quality } from '../../render/engine3d.ts';
import type { Pose } from '../../table/stage.ts';
import { pieceGroup } from '../../world/pieces.ts';
import { ONCE } from '../../render/paint.ts';

/** The monitor's glass, metres: a 27-inch panel at 16:10, the shape of the DOM screen. */
export const SCREEN_W = 0.58;
export const SCREEN_H = 0.3625;
const DESK_TOP = 0.74;
/** Desk from z = -0.65 to 0.05, chair behind it: the whole station centres on the origin. */
const DESK_Z = -0.3;
const SCREEN_CENTER = new THREE.Vector3(0, 1.06, -0.47);
/** How far the play camera sits from the glass: the screen fills about three quarters of the view. */
const VIEW_DISTANCE = 0.46;

export const PC_FOOTPRINT = { width: 1.2, depth: 1.6 };
/** The middle of the chair's seat, facing the monitor (-z); its cushion tops out at SEAT_TOP. */
export const PC_SEAT: [number, number, number] = [0, 0, 0.46];
export const SEAT_TOP = 0.515;

/**
 * v6 qa6: the glass's plane, 4 mm proud of the shell's front face (the shell is 25 mm deep): at
 * 0.1 mm the two fought in the depth buffer from across the room.
 */
const GLASS_Z = SCREEN_CENTER.z + 0.0125 + 0.004;

/** The glass's corners in station coordinates: top-left, top-right, bottom-right, bottom-left. */
export function pcScreenCorners(): THREE.Vector3[] {
  const hw = SCREEN_W / 2;
  const hh = SCREEN_H / 2;
  const z = GLASS_Z;
  return [
    new THREE.Vector3(-hw, SCREEN_CENTER.y + hh, z),
    new THREE.Vector3(hw, SCREEN_CENTER.y + hh, z),
    new THREE.Vector3(hw, SCREEN_CENTER.y - hh, z),
    new THREE.Vector3(-hw, SCREEN_CENTER.y - hh, z),
  ];
}

/** Square to the glass, at a seated eye's distance. */
export function pcPose(): Pose {
  return { position: [0, SCREEN_CENTER.y, SCREEN_CENTER.z + VIEW_DISTANCE], target: [0, SCREEN_CENTER.y, SCREEN_CENTER.z] };
}

/**
 * A canvas texture for the monitor on the floor: `draw` paints a 512 x 320 picture of the game
 * (its name and something of its board), which reads from across the lounge.
 */
export function attractTexture(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const g = c.getContext('2d', ONCE)!;
  g.fillStyle = '#0e1a24';
  g.fillRect(0, 0, c.width, c.height);
  draw(g, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

type Part = { geo: THREE.BufferGeometry; at: [number, number, number]; rot?: [number, number, number] };

const box = (w: number, h: number, d: number, at: [number, number, number], rot?: [number, number, number]): Part => ({ geo: new THREE.BoxGeometry(w, h, d), at, rot });

/** Bake parts into one geometry (one draw call for their material). */
function merged(parts: Part[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const geos = parts.map(({ geo, at, rot }) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m.makeRotationFromEuler(e.set(...(rot ?? [0, 0, 0]))).setPosition(...at));
    return g;
  });
  const out = mergeGeometries(geos, false)!;
  for (const g of geos) g.dispose();
  for (const p of parts) p.geo.dispose();
  return out;
}

const accents = new Map<string, THREE.MeshStandardMaterial>();

/** A game's light, shared by its desks: it glows a little, so a row of them reads across the dim lounge. */
function accentLight(colour: string): THREE.MeshStandardMaterial {
  let a = accents.get(colour);
  if (!a) {
    a = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6, emissive: colour, emissiveIntensity: 0.55 });
    accents.set(colour, a);
  }
  return a;
}

export interface PcOptions {
  quality: Quality;
  /** What the monitor shows on the floor (see attractTexture). */
  attract: THREE.Texture;
  /** The light strip's colour: each game has its own, so a row of desks reads at a glance. */
  accent?: string;
}

/** A plain desk and monitor, where the furniture pack isn't there. */
function plainDesk(): THREE.Object3D {
  return new THREE.Mesh(
    merged([
      box(1.2, 0.035, 0.7, [0, DESK_TOP - 0.0175, DESK_Z]),
      ...[-0.54, 0.54].map((x) => box(0.05, DESK_TOP - 0.035, 0.6, [x, (DESK_TOP - 0.035) / 2, DESK_Z])),
      box(SCREEN_W + 0.02, SCREEN_H + 0.02, 0.025, [0, SCREEN_CENTER.y, SCREEN_CENTER.z]),
      box(0.05, 0.2, 0.03, [0, DESK_TOP + 0.1, SCREEN_CENTER.z - 0.03]),
    ]),
    new THREE.MeshStandardMaterial({ color: '#24262c', roughness: 0.5 }),
  );
}

let light: THREE.BufferGeometry | null = null;

/** The desk's light: under its front edge, round the mat, behind the monitor and up the tower's front. */
function lightStrips(): THREE.BufferGeometry {
  if (light) return light;
  const mat = { x: 0.02, z: -0.115, w: 0.864, d: 0.294 };
  const ring = new THREE.TorusGeometry(0.062, 0.0035, 6, 28);
  light = merged([
    box(1.06, 0.01, 0.012, [0, DESK_TOP - 0.042, DESK_Z + 0.33]),
    ...[-1, 1].flatMap((e) => [
      box(mat.w, 0.003, 0.003, [mat.x, DESK_TOP + 0.0016, mat.z + (e * mat.d) / 2]),
      box(0.003, 0.003, mat.d - 0.003, [mat.x + (e * mat.w) / 2, DESK_TOP + 0.0016, mat.z]),
      box(0.004, 0.33, 0.004, [0.35 + e * 0.082, 0.218, DESK_Z - 0.03 + 0.192]),
    ]),
    { geo: ring, at: [0, SCREEN_CENTER.y, SCREEN_CENTER.z - 0.036] },
  ]);
  light.userData.shared = true;
  return light;
}

export function pcModel(opts: PcOptions): THREE.Group {
  const g = new THREE.Group();
  g.name = 'online-pc';
  // the desk, monitor, keyboard, mouse and tower (scripts/furniture/stations.mjs), and their light
  g.add(pieceGroup('desk-online', opts.quality) ?? plainDesk(), new THREE.Mesh(lightStrips(), accentLight(opts.accent ?? '#19d27c')));

  // The glass: the attract picture on the floor; the DOM screen covers it while you play.
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), new THREE.MeshBasicMaterial({ map: opts.attract, toneMapped: false }));
  glass.name = 'pc-screen';
  glass.position.set(0, SCREEN_CENTER.y, GLASS_Z);
  g.add(glass);
  return g;
}
