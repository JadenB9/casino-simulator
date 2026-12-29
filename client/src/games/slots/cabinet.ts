// The first three cabinets, built in code: a side profile extruded to the cabinet's width, a bezel plate
// with the reel window cut out of it, printed glass (pay glass, belly, topper face, deck buttons)
// from one atlas, the reels, the meters, a bulb ring and a candle. Geometry is merged by material
// and cached per machine, so a bank of twenty machines on the floor costs about a dozen draw
// calls each and shares every buffer and texture. The geometry helpers are exported for the
// later machines' cabinets (build.ts).

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import type { TableStage } from '../../table/stage.ts';
import { MACHINES, type MachineId } from '../../../../shared/src/games/slots/machines.ts';
import { ATLAS_H, ATLAS_W, BUTTONS, COIN_COLUMNS, REGIONS, paintAtlas, paintMeters, paintOverlay, type DeckButton } from './glass.ts';
import { at, box, merge, panel, payMatrix, rim, roundedRect, shell, slab, uvFromBounds } from './shell.ts';
import { stripArt, type StripArt } from './symbols.ts';
import { reelGeometry, reelMaterial, stripTexture, type ReelLook, type ReelMaterial } from './reels.ts';
import { calmUniform } from '../../app/comfort.ts';

export { at, box, cyl, extrudeProfile, frame, M, merge, panel, roundedRect, slab, solid, uvFromBounds } from './shell.ts';

type ZY = [z: number, y: number];

interface Layout {
  width: number;
  profile: ZY[];
  bevel: number;
  /** `coat`: how much clear lacquer the paint has (High quality only), 0 to 1. */
  body: { color: string; metalness: number; roughness: number; coat?: number };
  trim: { color: string; metalness: number; roughness: number };
  /** The bezel plate that frames the reels and meters; the window is cut through it. */
  plate: { w: number; h: number; cy: number; zBack: number; depth: number };
  window: { w: number; h: number; cy: number };
  reels: { count: number; pitch: number; look: ReelLook; zFront: number };
  meters: { w: number; h: number; cy: number };
  /** The top box's front face, bottom and top edge as (z, y). */
  pay: { bottom: ZY; top: ZY; w: number; h: number };
  belly: { w: number; h: number; cy: number; z: number };
  deck: { front: ZY; back: ZY; xs: number[]; bw: number; bh: number };
  topper: 'arch' | 'sign' | 'disc';
  top: number;
  candle: [number, number, number];
  lever: boolean;
  /** The colour of the light down each front corner. */
  glow: [left: string, right: string];
}

const SEVENS_LOOK: ReelLook = { width: 0.155, radius: 0.19, stopAngle: (Math.PI * 2) / 22, arcHalf: 0.75, curve: 1.6 };
const NEON_LOOK: ReelLook = { width: 0.104, radius: 0.8, stopAngle: 0.086 / 0.8, arcHalf: 0.19, curve: 0.6 };

const STEPPER_PROFILE: ZY[] = [
  [-0.3, 0], [0.24, 0], [0.24, 0.05], [0.215, 0.075], [0.232, 0.1], [0.232, 0.7], [0.37, 0.765], [0.395, 0.79],
  [0.395, 0.81], [0.255, 0.875], [0.25, 0.9], [0.25, 1.4], [0.268, 1.425], [0.268, 1.445], [0.215, 1.86], [0.19, 1.885], [-0.3, 1.885],
];

const LAYOUTS: Record<MachineId, Layout> = {
  sevens: {
    width: 0.66,
    profile: STEPPER_PROFILE,
    bevel: 0.008,
    body: { color: '#6e0d14', metalness: 0.35, roughness: 0.32, coat: 0.8 },
    trim: { color: '#d7dbe0', metalness: 1, roughness: 0.2 },
    plate: { w: 0.6, h: 0.45, cy: 1.15, zBack: 0.25, depth: 0.07 },
    window: { w: 0.51, h: 0.215, cy: 1.17 },
    reels: { count: 3, pitch: 0.168, look: SEVENS_LOOK, zFront: 0.312 },
    meters: { w: 0.54, h: 0.072, cy: 0.99 },
    pay: { bottom: [0.268, 1.445], top: [0.215, 1.86], w: 0.6, h: 0.39 },
    belly: { w: 0.56, h: 0.54, cy: 0.4, z: 0.232 },
    deck: { front: [0.395, 0.81], back: [0.255, 0.875], xs: [-0.22, -0.075, 0.075, 0.22], bw: 0.11, bh: 0.052 },
    topper: 'arch',
    top: 1.885,
    candle: [0, 1.885 + 0.285, 0.085],
    lever: true,
    glow: ['#ffdca0', '#ffdca0'],
  },
  wild: {
    width: 0.66,
    profile: STEPPER_PROFILE,
    bevel: 0.008,
    body: { color: '#141216', metalness: 0.3, roughness: 0.28, coat: 0.7 },
    trim: { color: '#c9a24b', metalness: 1, roughness: 0.28 },
    plate: { w: 0.6, h: 0.45, cy: 1.15, zBack: 0.25, depth: 0.07 },
    window: { w: 0.51, h: 0.215, cy: 1.17 },
    reels: { count: 3, pitch: 0.168, look: SEVENS_LOOK, zFront: 0.312 },
    meters: { w: 0.54, h: 0.072, cy: 0.99 },
    pay: { bottom: [0.268, 1.445], top: [0.215, 1.86], w: 0.6, h: 0.39 },
    belly: { w: 0.56, h: 0.54, cy: 0.4, z: 0.232 },
    deck: { front: [0.395, 0.81], back: [0.255, 0.875], xs: [-0.22, -0.075, 0.075, 0.22], bw: 0.11, bh: 0.052 },
    topper: 'disc',
    top: 1.885,
    candle: [0.24, 1.885, -0.18],
    lever: true,
    glow: ['#ffb648', '#ffb648'],
  },
  neon: {
    width: 0.74,
    profile: [
      [-0.32, 0], [0.26, 0], [0.26, 0.05], [0.235, 0.075], [0.25, 0.1], [0.25, 0.64], [0.4, 0.73], [0.43, 0.76],
      [0.43, 0.785], [0.28, 0.845], [0.27, 0.87], [0.27, 1.47], [0.285, 1.495], [0.285, 1.52], [0.22, 1.9], [0.19, 1.925], [-0.32, 1.925],
    ],
    bevel: 0.01,
    body: { color: '#1a1b22', metalness: 0.55, roughness: 0.38, coat: 0.45 },
    trim: { color: '#0b0b0f', metalness: 0.2, roughness: 0.14 },
    plate: { w: 0.7, h: 0.54, cy: 1.17, zBack: 0.27, depth: 0.062 },
    window: { w: 0.66, h: 0.258, cy: 1.2 },
    // pitch matches the overlay's five columns between its 64 px marker strips
    reels: { count: 5, pitch: (0.66 * (1 - 128 / 1024)) / 5, look: NEON_LOOK, zFront: 0.322 },
    meters: { w: 0.62, h: 0.075, cy: 0.985 },
    pay: { bottom: [0.285, 1.52], top: [0.22, 1.9], w: 0.66, h: 0.36 },
    belly: { w: 0.62, h: 0.5, cy: 0.37, z: 0.25 },
    deck: { front: [0.43, 0.785], back: [0.28, 0.845], xs: [-0.24, -0.08, 0.08, 0.24], bw: 0.12, bh: 0.055 },
    topper: 'sign',
    top: 1.925,
    candle: [-0.29, 1.925, -0.22],
    lever: false,
    glow: ['#ff4fd8', '#40d6ff'],
  },
};

/**
 * A cabinet's painted body. On High it's lacquered: a clear coat over the paint that catches the
 * room, the way a real cabinet's does (same draw calls, a little more work per pixel); Low keeps
 * the plain paint.
 */
export function bodyMaterial(body: { color: string; metalness: number; roughness: number; coat?: number }, quality: Quality): THREE.MeshStandardMaterial {
  const { coat = 0, ...paint } = body;
  if (quality !== 'high' || coat <= 0) return new THREE.MeshStandardMaterial({ ...paint, vertexColors: true });
  return new THREE.MeshPhysicalMaterial({ ...paint, vertexColors: true, clearcoat: coat, clearcoatRoughness: 0.14 });
}

/** Candle colours by coin value (this casino's scheme; white above is the service light). */
const CANDLE: Record<number, string> = {
  5: '#e8412c', 25: '#f2c14a', 100: '#3d7be0', 500: '#b05ad6', 2500: '#f08a2c', 10_000: '#c9a24b',
  // the high-limit room's coins
  50_000: '#d9dde6', 100_000: '#2fb7a0', 500_000: '#e0507e', 1_000_000: '#f4f1ea',
};
export function candleColor(denom: number): string {
  return CANDLE[denom] ?? '#3d7be0';
}

// ---------------------------------------------------------------------------------------------
// bulbs: an instanced ring whose chase runs in the shader, from one shared clock

/** 0 idle chase, 1 alternate flash (free games starting), 2 slow pulse, 3 fast win chase. */
export type BulbMode = 0 | 1 | 2 | 3;

export function bulbMaterial(time: { value: number }, mode: { value: number }): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uMode = mode;
    shader.uniforms.uCalm = calmUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uMode;\nuniform float uCalm;\nvarying float vLit;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        float bulbId = float(gl_InstanceID);
        float chase = step(0.62, fract(bulbId / 3.0 - uTime * 2.4));
        float flash = step(0.5, fract(uTime * 3.0 + mod(bulbId, 2.0) * 0.5));
        float pulse = 0.5 + 0.5 * cos(uTime * 3.14159);
        float run = fract(bulbId / 7.0 - uTime * 4.2);
        float comet = 0.12 + 1.25 * run * run * run;
        vLit = uMode < 0.5 ? 0.3 + 0.7 * chase : (uMode < 1.5 ? 0.22 + 0.78 * flash : (uMode < 2.5 ? 0.15 + 0.85 * pulse : comet));
        // calm (app/comfort.ts): the ring lights evenly, brighter for a win, and a slow breath for the pulse
        float calmIdle = 0.72;
        vLit = mix(vLit, uMode < 0.5 ? calmIdle : (uMode < 1.5 ? 0.9 : (uMode < 2.5 ? 0.5 + 0.2 * cos(uTime * 1.05) : 1.05)), uCalm);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLit;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= vLit * 1.5;');
  };
  m.customProgramCacheKey = () => 'slots-bulb-chase';
  return m;
}

const clock = { value: 0 };
const idleMode = { value: 0 };

// ---------------------------------------------------------------------------------------------
// parts shared by every cabinet of one machine

interface Parts {
  layout: Layout;
  body: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  printed: THREE.BufferGeometry;
  leds: THREE.BufferGeometry;
  bodyMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  printedMat: THREE.MeshStandardMaterial;
  ledMat: THREE.MeshBasicMaterial;
  reelGeo: THREE.BufferGeometry;
  reelMats: ReelMaterial[];
  art: StripArt;
  sharp: THREE.CanvasTexture[];
  blurred: THREE.CanvasTexture[];
  meterGeo: THREE.PlaneGeometry;
  meterMat: THREE.MeshBasicMaterial;
  overlayGeo: THREE.PlaneGeometry | null;
  overlayMat: THREE.MeshBasicMaterial | null;
  paylineGeo: THREE.PlaneGeometry | null;
  paylineMat: THREE.MeshBasicMaterial;
  bulbGeo: THREE.SphereGeometry;
  bulbMat: THREE.MeshBasicMaterial;
  bulbSpots: THREE.Vector3[];
  bulbColors: THREE.Color[];
  candleGeo: THREE.CylinderGeometry;
  candleWhite: THREE.MeshBasicMaterial;
  candleTint: THREE.MeshBasicMaterial;
  atlas: THREE.CanvasTexture;
  scale: number;
}

const cache = new Map<string, Parts>();

/** What stands on top of the first three machines: an arch, a round sign, a wide one, in a chrome band. */
function topperParts(l: Layout, quality: Quality): { body: THREE.BufferGeometry[]; trim: THREE.BufferGeometry[]; printed: THREE.BufferGeometry[] } {
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const printed: THREE.BufferGeometry[] = [];
  const P = REGIONS;
  const high = quality === 'high';
  if (l.topper === 'arch') {
    const arch = (hw: number, foot: number, rise: number) => {
      const s = new THREE.Shape();
      s.moveTo(-hw, foot);
      s.lineTo(hw, foot);
      s.lineTo(hw, 0.14);
      s.absellipse(0, 0.14, hw, rise, 0, Math.PI, false);
      s.lineTo(-hw, foot);
      return s;
    };
    body.push(slab(arch(0.31, 0, 0.14), 0.13, 0.008, 0.02, 14).applyMatrix4(at(0, l.top, 0)));
    trim.push(rim(arch(0.3, 0.012, 0.13).getSpacedPoints(high ? 64 : 28).slice(0, -1), 0.149, 0.026, 0.007, quality).applyMatrix4(at(0, l.top, 0)));
    const g = new THREE.ShapeGeometry(arch(0.285, 0.02, 0.115), 24).toNonIndexed();
    uvFromBounds(g, P.topper);
    printed.push(g.applyMatrix4(at(0, l.top, 0.02 + 0.13 + 0.0026)));
  } else if (l.topper === 'sign') {
    const s = new THREE.Shape();
    roundedRect(s, -l.width / 2, 0, l.width, 0.24, 0.03);
    body.push(slab(s, 0.12, 0.008, 0.0).applyMatrix4(at(0, l.top, 0)));
    const edge = new THREE.Path();
    roundedRect(edge, -l.width / 2 + 0.012, 0.012, l.width - 0.024, 0.216, 0.02);
    trim.push(rim(edge.getSpacedPoints(high ? 72 : 36).slice(0, -1), 0.119, 0.02, 0.006, quality).applyMatrix4(at(0, l.top, 0)));
    printed.push(panel(l.width - 0.05, 0.2, P.topper, at(0, l.top + 0.12, 0.12 + 0.0026)));
  } else {
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.25, 0, Math.PI * 2, false);
    body.push(slab(s, 0.1, 0.008, 0.03, 24).applyMatrix4(at(0, l.top + 0.26, 0)));
    trim.push(box(0.13, 0.03, 0.11, at(0, l.top + 0.012, 0.08)));
    trim.push(new THREE.TorusGeometry(0.25, 0.013, high ? 10 : 6, high ? 64 : 32).toNonIndexed().applyMatrix4(at(0, l.top + 0.26, 0.13)));
    const edge = new THREE.Path();
    edge.absarc(0, 0, 0.222, 0, Math.PI * 2, false);
    trim.push(rim(edge.getSpacedPoints(high ? 64 : 32).slice(0, -1), 0.129, 0.028, 0.006, quality).applyMatrix4(at(0, l.top + 0.26, 0)));
    const g = new THREE.CircleGeometry(0.205, 48).toNonIndexed();
    uvFromBounds(g, { x: P.topper.x, y: P.topper.y, w: P.topper.h, h: P.topper.h });
    printed.push(g.applyMatrix4(at(0, l.top + 0.26, 0.03 + 0.1 + 0.0026)));
  }
  return { body, trim, printed };
}

function bulbLayout(l: Layout): { spots: THREE.Vector3[]; colors: THREE.Color[] } {
  const spots: THREE.Vector3[] = [];
  const colors: THREE.Color[] = [];
  if (l.topper === 'arch') {
    const s = new THREE.Shape();
    s.moveTo(-0.3, 0.012);
    s.lineTo(0.3, 0.012);
    s.lineTo(0.3, 0.14);
    s.absellipse(0, 0.14, 0.3, 0.13, 0, Math.PI, false);
    s.lineTo(-0.3, 0.012);
    for (const p of s.getSpacedPoints(34).slice(0, -1)) spots.push(new THREE.Vector3(p.x, l.top + p.y, 0.155));
    for (let i = 0; i < spots.length; i++) colors.push(new THREE.Color('#ffe2a8'));
  } else if (l.topper === 'sign') {
    const s = new THREE.Path();
    roundedRect(s, -l.width / 2 + 0.012, 0.012, l.width - 0.024, 0.216, 0.02);
    for (const p of s.getSpacedPoints(44).slice(0, -1)) spots.push(new THREE.Vector3(p.x, l.top + p.y, 0.124));
    spots.forEach((_, i) => colors.push(new THREE.Color(i % 2 ? '#40d6ff' : '#ff4fd8')));
  } else {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      spots.push(new THREE.Vector3(Math.cos(a) * 0.222, l.top + 0.26 + Math.sin(a) * 0.222, 0.134));
      colors.push(new THREE.Color('#ffe2a8'));
    }
  }
  return { spots, colors };
}

function parts(machine: MachineId, quality: Quality): Parts {
  const key = `${machine}:${quality}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const l = LAYOUTS[machine];
  const scale = quality === 'low' ? 0.5 : 1;
  const atlasCanvas = document.createElement('canvas');
  paintAtlas(atlasCanvas, machine, scale);
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  const art = stripArt(machine, quality === 'low' ? 0.6 : 1);
  const sharp = art.sharp.map(stripTexture);
  const blurred = art.blurred.map(stripTexture);
  const video = machine === 'neon';
  const reelMats = sharp.map((t, i) => reelMaterial(t, blurred[i]!, art.stops, l.reels.look.curve, video ? '#ffffff' : '#fff4e2'));
  const meterCanvas = document.createElement('canvas');
  paintMeters(meterCanvas, machine, null, scale);
  const meterTex = new THREE.CanvasTexture(meterCanvas);
  meterTex.colorSpace = THREE.SRGBColorSpace;
  let overlayMat: THREE.MeshBasicMaterial | null = null;
  if (video) {
    const oc = document.createElement('canvas');
    paintOverlay(oc, null, scale);
    const ot = new THREE.CanvasTexture(oc);
    ot.colorSpace = THREE.SRGBColorSpace;
    overlayMat = new THREE.MeshBasicMaterial({ map: ot, transparent: true, depthWrite: false, toneMapped: false });
  }
  const bulbs = bulbLayout(l);
  const base = shell(l, quality, l.glow);
  const top = topperParts(l, quality);
  const p: Parts = {
    layout: l,
    body: merge([...base.body, ...top.body]),
    trim: merge([...base.trim, ...top.trim]),
    printed: merge([...base.printed, ...top.printed]),
    leds: base.leds,
    bodyMat: bodyMaterial(l.body, quality),
    trimMat: new THREE.MeshStandardMaterial({ ...l.trim, vertexColors: true }),
    // backlit glass, as on the later cabinets (build.ts): most of its light is its own, so the
    // room's warm light doesn't wash the pay glass's navy and reds out to a pale haze
    printedMat: new THREE.MeshStandardMaterial({ map: atlas, color: '#707070', emissiveMap: atlas, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.6, metalness: 0, envMapIntensity: 0.3 }),
    ledMat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    reelGeo: reelGeometry(l.reels.look),
    reelMats,
    art,
    sharp,
    blurred,
    meterGeo: new THREE.PlaneGeometry(l.meters.w, l.meters.h),
    // the meters sit on the plate's face: pulled toward the eye so the plate never shows through
    meterMat: new THREE.MeshBasicMaterial({ map: meterTex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
    overlayGeo: video ? new THREE.PlaneGeometry(l.window.w, l.window.h) : null,
    overlayMat,
    paylineGeo: video ? null : new THREE.PlaneGeometry(l.window.w - 0.01, 0.0035),
    paylineMat: new THREE.MeshBasicMaterial({ color: '#ff3326', toneMapped: false }),
    bulbGeo: new THREE.SphereGeometry(video ? 0.008 : 0.011, 10, 8),
    bulbMat: bulbMaterial(clock, idleMode),
    bulbSpots: bulbs.spots,
    bulbColors: bulbs.colors,
    candleGeo: new THREE.CylinderGeometry(0.03, 0.03, 0.075, 20),
    candleWhite: new THREE.MeshBasicMaterial({ color: '#fff8ec', toneMapped: false }),
    candleTint: new THREE.MeshBasicMaterial({ color: candleColor(MACHINES[machine].denoms[0]!), toneMapped: false }),
    atlas,
    scale,
  };
  cache.set(key, p);
  // canvases painted before a web font arrived get painted again once it has
  if (typeof document !== 'undefined' && document.fonts && document.fonts.status !== 'loaded') {
    void document.fonts.ready.then(() => repaint(p, machine));
  }
  return p;
}

function repaint(p: Parts, machine: MachineId): void {
  paintAtlas(p.atlas.image as HTMLCanvasElement, machine, p.scale);
  p.atlas.needsUpdate = true;
  paintMeters(p.meterMat.map!.image as HTMLCanvasElement, machine, null, p.scale);
  p.meterMat.map!.needsUpdate = true;
  const fresh = stripArt(machine, p.scale === 0.5 ? 0.6 : 1);
  fresh.sharp.forEach((c, i) => {
    const g = p.art.sharp[i]!.getContext('2d')!;
    g.drawImage(c, 0, 0);
    p.sharp[i]!.needsUpdate = true;
  });
  fresh.blurred.forEach((c, i) => {
    const g = p.art.blurred[i]!.getContext('2d')!;
    g.drawImage(c, 0, 0);
    p.blurred[i]!.needsUpdate = true;
  });
  if (p.overlayMat) {
    paintOverlay(p.overlayMat.map!.image as HTMLCanvasElement, null, p.scale);
    p.overlayMat.map!.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------------------
// one cabinet

/** What a table view needs to drive a cabinet. Lives on the model's userData.slots. */
export interface CabinetHandle {
  machine: MachineId;
  layout: Layout;
  root: THREE.Group;
  reels: THREE.Mesh[];
  sharp: THREE.Texture[];
  blurred: THREE.Texture[];
  stops: number;
  meters: THREE.Mesh;
  overlay: THREE.Mesh | null;
  payline: THREE.Mesh | null;
  bulbs: THREE.InstancedMesh;
  candleTint: THREE.Mesh;
  candleWhite: THREE.Mesh;
  printed: THREE.Mesh;
  scale: number;
  clock: { value: number };
}

export function buildCabinet(machine: MachineId, quality: Quality, idleStops?: readonly number[]): THREE.Group {
  const p = parts(machine, quality);
  const l = p.layout;
  const root = new THREE.Group();
  root.name = `slots-${machine}`;
  const body = new THREE.Mesh(p.body, p.bodyMat);
  const trim = new THREE.Mesh(p.trim, p.trimMat);
  const printed = new THREE.Mesh(p.printed, p.printedMat);
  root.add(body, trim, printed, new THREE.Mesh(p.leds, p.ledMat));

  const reels = p.reelMats.map((mat, i) => {
    const mesh = new THREE.Mesh(p.reelGeo, mat);
    mesh.position.set((i - (l.reels.count - 1) / 2) * l.reels.pitch, l.window.cy, l.reels.zFront);
    root.add(mesh);
    return mesh;
  });
  // the decor reels share one material per reel; show a quiet window
  const shown = idleStops ?? (machine === 'neon' ? [4, 9, 20, 1, 26] : [3, 11, 17]);
  p.reelMats.forEach((m, i) => (m.uniforms.uOffset.value = shown[i]! + (machine === 'neon' ? 1 : 0)));

  const meters = new THREE.Mesh(p.meterGeo, p.meterMat);
  meters.position.set(0, l.meters.cy, l.plate.zBack + l.plate.depth + 0.0015);
  root.add(meters);
  let overlay: THREE.Mesh | null = null;
  let payline: THREE.Mesh | null = null;
  if (p.overlayGeo && p.overlayMat) {
    overlay = new THREE.Mesh(p.overlayGeo, p.overlayMat);
    overlay.position.set(0, l.window.cy, l.reels.zFront + 0.003);
    overlay.renderOrder = 2;
    root.add(overlay);
  }
  if (p.paylineGeo) {
    payline = new THREE.Mesh(p.paylineGeo, p.paylineMat);
    payline.position.set(0, l.window.cy, l.reels.zFront + 0.003);
    root.add(payline);
  }

  const bulbs = new THREE.InstancedMesh(p.bulbGeo, p.bulbMat, p.bulbSpots.length);
  const m = new THREE.Matrix4();
  p.bulbSpots.forEach((s, i) => {
    bulbs.setMatrixAt(i, m.makeTranslation(s.x, s.y, s.z));
    bulbs.setColorAt(i, p.bulbColors[i]!);
  });
  bulbs.instanceMatrix.needsUpdate = true;
  if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  bulbs.computeBoundingSphere();
  // one clock for every cabinet: whichever bulb ring renders first advances it
  bulbs.onBeforeRender = () => {
    clock.value = performance.now() / 1000;
  };
  root.add(bulbs);

  const [cx, cy, cz] = l.candle;
  const candleTint = new THREE.Mesh(p.candleGeo, p.candleTint);
  candleTint.position.set(cx, cy + 0.022 + 0.0375, cz);
  const candleWhite = new THREE.Mesh(p.candleGeo, p.candleWhite);
  candleWhite.position.set(cx, cy + 0.022 + 0.075 + 0.0375, cz);
  root.add(candleTint, candleWhite);

  const handle: CabinetHandle = {
    machine,
    layout: l,
    root,
    reels,
    sharp: p.sharp,
    blurred: p.blurred,
    stops: p.art.stops,
    meters,
    overlay,
    payline,
    bulbs,
    candleTint,
    candleWhite,
    printed,
    scale: p.scale,
    clock,
  };
  root.userData.slots = handle;
  return root;
}

/** Which deck button (if any) a hit on the printed glass landed on. */
export function buttonAtUv(uv: THREE.Vector2 | undefined): DeckButton | null {
  if (!uv) return null;
  const x = uv.x * ATLAS_W;
  const y = (1 - uv.y) * ATLAS_H;
  const i = REGIONS.buttons.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  return i >= 0 ? BUTTONS[i]!.id : null;
}

/** The transform of the pay glass, and where its coin columns are across it (metres from centre). */
export function payGlassPlacement(l: Layout): { matrix: THREE.Matrix4; columns: number[]; w: number; h: number } {
  return {
    matrix: payMatrix(l, l.bevel + 0.004),
    columns: COIN_COLUMNS.map((px) => (px / REGIONS.pay.w - 0.5) * l.pay.w),
    w: l.pay.w,
    h: l.pay.h,
  };
}

export const FOOTPRINT = { width: 0.8, depth: 0.8 };

/** A cabinet's face as a layout gives it (the classic cabinets' and the skinned ones' alike). */
interface Face {
  pay: { bottom: ZY; top: ZY; w: number };
  plate: { zBack: number; depth: number };
  window: { w: number; h: number; cy: number };
  meters: { w: number; h: number; cy: number };
}

/**
 * What stays in view at a machine (table/fit.ts): the pay glass, the reels' window and the meters
 * under it. The deck's buttons are the control bar's too, so the bar may cover them.
 */
export function playFace(l: Face, reelsOnly = false): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const front = l.plate.zBack + l.plate.depth;
  for (const s of [-1, 1]) {
    if (!reelsOnly) for (const [z, y] of [l.pay.bottom, l.pay.top]) out.push(new THREE.Vector3((s * l.pay.w) / 2, y, z));
    for (const r of [l.window, l.meters]) for (const t of [-1, 1]) out.push(new THREE.Vector3((s * r.w) / 2, r.cy + (t * r.h) / 2, front));
  }
  return out;
}

/** A phone on its side: too low for the whole face, so the reels have the height and the pay glass is behind the Pays button. */
const LOW = '(max-height: 480px) and (min-aspect-ratio: 4/5)';

/**
 * Keep a machine's face in view, whichever way up the screen is turned. `whole(true)` shows all of it
 * on a low screen too, moving parts and all (the Cherry Wheel while it turns).
 */
export function frameFace(stage: Pick<TableStage, 'board' | 'boardNear'>, l: Face, extra: THREE.Object3D[] = []): { whole(on: boolean): void; dispose(): void } {
  const low = matchMedia(LOW);
  let all = false;
  const set = () => (low.matches && !all ? stage.boardNear(1.6, playFace(l, true)) : stage.board(playFace(l), extra));
  set();
  low.addEventListener('change', set);
  return {
    whole(on) {
      if (all === on) return;
      all = on;
      set();
    },
    dispose: () => low.removeEventListener('change', set),
  };
}
export { LAYOUTS };
