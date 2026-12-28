// v7: the guns as models, in the gun's finish: its grip at the origin, the barrel along +z (the
// muzzle at `userData.length`, `userData.bore` up), about the size of the real thing.
// 1.8: modelled over again. Every part is a side view with rounded corners, given its width and
// bevelled edges (plate()), or a profile turned round (turned()); walnut and stippled grips are drawn
// textures. What moves on the real thing moves here (`userData.parts`): a slide, a pump,
// a bolt, a cylinder, six barrels (rig.ts). The sights stand on a line (`userData.sight` up) the eye comes to
// when you aim, and a scope and a red dot are hollow, so you look through them.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GunItem, GunModel } from '../../../../shared/src/arms.ts';
import type { GunRig } from './rig.ts';

type Kind = 'body' | 'frame' | 'grip' | 'dark' | 'steel' | 'rubber' | 'brass' | 'inlay' | 'glass' | 'sight';

const mats = new Map<string, THREE.Material>();
const textures = new Map<string, THREE.Texture>();

/** Walnut's grain (its lines along the gun), or a grip's stippling, drawn once. UVs are in metres. */
function drawn(kind: 'walnut' | 'stipple'): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  let t = textures.get(kind);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  // (its own small random numbers: the same grain every time)
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === 'walnut') {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const y = rnd() * 256;
      const a = 1 + rnd() * 3;
      g.strokeStyle = `rgba(${40 + rnd() * 30},${18 + rnd() * 12},6,${0.05 + rnd() * 0.2})`;
      g.lineWidth = 0.4 + rnd() * 1.5;
      g.beginPath();
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin((x / 256) * Math.PI * 2 + i * 0.2) * a);
      g.stroke();
    }
  } else {
    g.fillStyle = '#777';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        g.fillStyle = rnd() > 0.5 ? '#fff' : '#ccc';
        g.beginPath();
        g.arc(x * 8 + 4 + rnd() * 1.6 + (y % 2 ? 4 : 0), y * 8 + 4 + rnd() * 1.6, 2.6, 0, 7);
        g.fill();
      }
  }
  t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (kind === 'walnut') t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.setScalar(kind === 'walnut' ? 5 : 26);
  t.anisotropy = 4;
  textures.set(kind, t);
  return t;
}

const SIGHT: Record<GunItem['finish'], string> = { black: '#3cff7a', steel: '#ffb23c', wood: '#ffd9a0', gold: '#ff3c5a', chrome: '#ff5a3c' };

/** A finish's metal; `frame` the part under it. */
const METAL: Record<GunItem['finish'], { body: [string, number, number]; frame: [string, number, number]; grip: 'polymer' | 'walnut' | 'ivory' | 'black' }> = {
  black: { body: ['#4a4d55', 0.72, 0.42], frame: ['#33353a', 0.05, 0.6], grip: 'polymer' },
  steel: { body: ['#969ba3', 1, 0.3], frame: ['#7d828a', 1, 0.36], grip: 'black' },
  wood: { body: ['#434a59', 0.85, 0.3], frame: ['#434a59', 0.85, 0.3], grip: 'walnut' },
  gold: { body: ['#e0a93f', 1, 0.2], frame: ['#cf9835', 1, 0.24], grip: 'ivory' },
  chrome: { body: ['#d6d9de', 1, 0.14], frame: ['#c6cad0', 1, 0.18], grip: 'walnut' },
};

function material(g: GunItem, kind: Kind, light: boolean): THREE.Material {
  const f = METAL[g.finish];
  const key = `${kind === 'body' || kind === 'frame' || kind === 'grip' || kind === 'sight' ? g.finish : ''}|${kind}|${light}`;
  let m = mats.get(key);
  if (m) return m;
  // (Low has no reflections, where a bare metal is black: less of one there)
  const std = (color: string, metalness: number, roughness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness: light ? metalness * 0.45 : metalness, roughness, ...more });
  switch (kind) {
    case 'body':
      m = std(...f.body);
      break;
    case 'frame':
      m = std(...f.frame);
      break;
    case 'grip':
      if (f.grip === 'walnut') m = std('#6b3d20', 0, 0.42, { map: drawn('walnut') });
      else if (f.grip === 'ivory') m = std('#efe6d0', 0, 0.3);
      else m = std(f.grip === 'black' ? '#2b2927' : '#303236', 0, 0.7, light ? {} : { bumpMap: drawn('stipple'), bumpScale: 1.2 });
      break;
    case 'dark':
      m = std('#1d1f22', 0.25, 0.55);
      break;
    case 'steel':
      m = std('#b4b8be', 1, 0.24);
      break;
    case 'rubber':
      m = std('#222120', 0, 0.9);
      break;
    case 'brass':
      m = std('#c99a3e', 1, 0.28);
      break;
    case 'inlay':
      m = std('#241704', 0.6, 0.45);
      break;
    case 'glass':
      m = new THREE.MeshStandardMaterial({ color: '#6f8fc8', metalness: 0, roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false });
      break;
    case 'sight':
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(SIGHT[g.finish]).multiplyScalar(1.6) });
      break;
  }
  mats.set(key, m);
  return m;
}

/** Which hold a model takes: one hand out (1) or both at the shoulder (2). */
export function holdOf(model: GunModel): 1 | 2 {
  return model === 'pistol' || model === 'revolver' || model === 'cannon' ? 1 : 2;
}

/** A corner of a side view: along the gun, up, and how round it is. */
type Pt = readonly [z: number, y: number, r?: number];

/** A path through the corners, each rounded by its own radius. */
function through<T extends THREE.Path>(path: T, corners: readonly Pt[]): T {
  // (a corner on top of the one before it has no direction)
  const pts = corners.filter((p, i) => i === 0 || Math.hypot(p[0] - corners[i - 1]![0], p[1] - corners[i - 1]![1]) > 1e-6);
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n]!;
    const b = pts[(i + 1) % n]!;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(p[2] ?? 0, la * 0.49, lb * 0.49);
    const x0 = p[0] + ((a[0] - p[0]) / la) * r;
    const y0 = p[1] + ((a[1] - p[1]) / la) * r;
    if (i === 0) path.moveTo(x0, y0);
    else path.lineTo(x0, y0);
    if (r > 0) path.quadraticCurveTo(p[0], p[1], p[0] + ((b[0] - p[0]) / lb) * r, p[1] + ((b[1] - p[1]) / lb) * r);
  });
  path.closePath();
  return path;
}

/** One gun being put together: its still parts by material, and its moving ones apart. */
class Maker {
  readonly group = new THREE.Group();
  private lists = new Map<THREE.Object3D, Map<Kind, THREE.BufferGeometry[]>>();
  private into: THREE.Group = this.group;

  constructor(
    private readonly gun: GunItem,
    private readonly light: boolean,
    private readonly scale = 1,
  ) {}

  /** What `fn` makes goes in a part of its own, turning or sliding about (x, y, z). */
  part(at: [number, number, number], fn: () => void): THREE.Group {
    const g = new THREE.Group();
    g.position.set(...at).multiplyScalar(this.scale);
    this.group.add(g);
    this.into = g;
    fn();
    this.into = this.group;
    return g;
  }

  add(kind: Kind, geo: THREE.BufferGeometry, crease = 0.72): void {
    let g = geo;
    if (crease) g = toCreasedNormals(geo, crease);
    else if (geo.index) g = geo.toNonIndexed();
    if (g !== geo) geo.dispose();
    if (this.scale !== 1) g.scale(this.scale, this.scale, this.scale);
    if (this.into !== this.group) g.translate(-this.into.position.x, -this.into.position.y, -this.into.position.z);
    let by = this.lists.get(this.into);
    if (!by) this.lists.set(this.into, (by = new Map()));
    const list = by.get(kind);
    if (list) list.push(g);
    else by.set(kind, [g]);
  }

  /** A side view given its width, its edges bevelled by `b`. */
  plate(kind: Kind, pts: readonly Pt[], w: number, b = 0.002, o: { hole?: readonly Pt[]; x?: number } = {}): void {
    const shape = through(new THREE.Shape(), pts);
    if (o.hole) shape.holes.push(through(new THREE.Path(), o.hole));
    const bevel = Math.min(b, w * 0.49);
    const depth = Math.max(1e-4, w - 2 * bevel);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: this.light ? 1 : bevel > 0.005 ? 4 : 2, curveSegments: this.light ? 2 : 5 });
    geo.translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
    this.add(kind, geo.translate(o.x ?? 0, 0, 0));
  }

  /** A profile ([z, radius] along it) turned round the barrel's way, at (x, y). */
  turned(kind: Kind, prof: readonly (readonly [number, number])[], y: number, x = 0, seg = 24): void {
    const n = this.light ? Math.max(8, Math.round(seg * 0.5)) : seg;
    const geo = new THREE.LatheGeometry(prof.map(([z, r]) => new THREE.Vector2(Math.max(r, 1e-5), z)), n);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const len = Math.abs(prof[prof.length - 1]![0] - prof[0]![0]);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len, uv.getX(i) * 0.12);
    this.add(kind, geo.rotateX(Math.PI / 2).translate(x, y, 0));
  }

  /** A bar round along z from z0 to z1, its ends closed. */
  rod(kind: Kind, r: number, z0: number, z1: number, y: number, x = 0, seg = 16): void {
    const e = Math.min(r * 0.2, 0.0015);
    this.turned(kind, [[z0, 0], [z0, r - e], [z0 + e, r], [z1 - e, r], [z1, r - e], [z1, 0]], y, x, seg);
  }

  box(kind: Kind, w: number, h: number, d: number, x: number, y: number, z: number): void {
    this.add(kind, new THREE.BoxGeometry(w, h, d).translate(x, y, z), 0);
  }

  /** A pin or a button across the gun. */
  pin(kind: Kind, r: number, w: number, y: number, z: number, x = 0): void {
    this.add(kind, new THREE.CylinderGeometry(r, r, w, this.light ? 8 : 14).rotateZ(Math.PI / 2).translate(x, y, z));
  }

  /** The hole at a muzzle: a bright crown and the dark inside it. */
  crown(z: number, y: number, r: number, x = 0): void {
    this.turned('steel', [[z - 0.004, r * 1.45], [z, r * 1.45], [z + 0.0008, r * 1.25], [z + 0.0004, r], [z - 0.012, r]], y, x, 16);
    this.turned('dark', [[z - 0.011, r], [z - 0.0112, 0]], y, x, 12);
  }

  /** Fine ridges across the sides, from z0 to z1. */
  ridges(kind: Kind, w: number, h: number, y: number, z0: number, z1: number, n: number): void {
    if (this.light) return;
    for (let i = 0; i < n; i++) this.box(kind, w, h, ((z1 - z0) / n) * 0.45, 0, y, z0 + ((i + 0.5) * (z1 - z0)) / n);
  }

  /** A rail for sights, from z0 to z1 with its foot at y. */
  rail(z0: number, z1: number, y: number): void {
    this.box('body', 0.0155, 0.005, z1 - z0, 0, y + 0.0025, (z0 + z1) / 2);
    const n = Math.floor((z1 - z0) / (this.light ? 0.02 : 0.01));
    for (let i = 0; i < n; i++) this.box('body', 0.021, 0.0035, 0.0052, 0, y + 0.0066, z0 + ((i + 0.5) * (z1 - z0)) / n);
  }

  /** Open sights with their three dots, the line between them at `y`. */
  sights(rear: number, front: number, y: number, base: number): void {
    const h = y - base + 0.0012;
    for (const s of [1, -1]) {
      this.box('dark', 0.0072, h, 0.007, s * 0.0062, base + h / 2 - 0.0005, rear);
      this.dot(s * 0.0062, y - 0.0012, rear - 0.0036, 0.0013);
    }
    this.box('dark', 0.0036, h, 0.007, 0, base + h / 2 - 0.0005, front);
    this.dot(0, y - 0.0012, front - 0.0036, 0.0014);
  }

  /** A lit dot facing the eye. */
  dot(x: number, y: number, z: number, r: number): void {
    this.add('sight', new THREE.CircleGeometry(r, 10).rotateY(Math.PI).translate(x, y, z), 0);
  }

  /** The guard round the trigger, and the trigger, `z` on from the grip's own place. */
  trigger(kind: Kind, z = 0, y = 0): void {
    const at = (p: readonly Pt[]): Pt[] => p.map(([a, b, r]) => [a + z, b + y, r] as Pt);
    this.plate(kind, at([[-0.006, 0.018], [0.064, 0.018], [0.063, -0.006, 0.012], [0.05, -0.0165, 0.01], [0.012, -0.0175, 0.01], [-0.004, -0.006, 0.006]]), 0.011, 0.002, {
      hole: at([[0.006, 0.013, 0.003], [0.057, 0.013, 0.004], [0.056, -0.004, 0.009], [0.046, -0.0125, 0.008], [0.014, -0.0132, 0.008], [0.005, -0.003, 0.005]]),
    });
    this.plate('dark', at([[0.022, 0.016], [0.029, 0.016], [0.0305, 0.005, 0.005], [0.036, -0.0075, 0.002], [0.0315, -0.0085, 0.002], [0.0245, 0.002, 0.006]]), 0.0062, 0.0014);
  }

  /** An upright grip for the right hand. */
  pistolGrip(kind: Kind = 'grip'): void {
    this.plate(kind, [[0.01, 0.018], [0.007, -0.008, 0.01], [-0.012, -0.083, 0.006], [-0.056, -0.077, 0.009], [-0.041, -0.014, 0.02], [-0.044, 0.018]], 0.03, 0.0095);
  }

  finish(rig: Omit<GunRig, 'since' | 'turning'>): THREE.Group {
    for (const [to, by] of this.lists)
      for (const [kind, list] of by) {
        const geo = list.length > 1 ? mergeGeometries(list, false) : list[0]!;
        if (list.length > 1) for (const g of list) g.dispose();
        if (geo) to.add(new THREE.Mesh(geo, material(this.gun, kind, this.light)));
      }
    const k = this.scale;
    const g2 = rig.grip2;
    const full: GunRig = {
      ...rig,
      length: rig.length * k,
      bore: rig.bore * k,
      sight: rig.sight * k,
      grip2: g2 && { ...g2, z: g2.z * k, y: g2.y * k },
      port: rig.port && [rig.port[0] * k, rig.port[1] * k, rig.port[2] * k],
      since: 9,
      turning: 0,
    };
    Object.assign(this.group.userData, full);
    this.group.name = `gun:${this.gun.id}`;
    return this.group;
  }
}

/** The pocket 9 mm, the .45, and (`big`) the hand cannon. */
function autoPistol(g: GunItem, light: boolean): THREE.Group {
  const big = g.model === 'cannon';
  const steel = g.finish !== 'black';
  const m = new Maker(g, light, big ? 1.16 : 1);
  const L = big ? 0.178 : steel ? 0.158 : 0.134;
  const w = big ? 0.0285 : 0.0255;
  const top = big ? 0.0585 : 0.056;
  // the frame: under the slide, back to the web of the hand
  m.plate('frame', [[-0.052, 0.0318], [L - 0.008, 0.0318], [L - 0.012, 0.0185, 0.005], [0.066, 0.0165, 0.003], [0.03, 0.013], [-0.03, 0.011], [-0.064, 0.0215, 0.005], [-0.062, 0.027, 0.003]], w - 0.0025, 0.0022);
  m.trigger('frame');
  const grip: Pt[] = [[0.01, 0.018], [0.0065, -0.006, 0.008], [-0.011, -0.083, 0.004], [-0.061, -0.0775, 0.006], [-0.0425, -0.012, 0.022], [-0.052, 0.016, 0.006]];
  if (steel) {
    m.plate('frame', grip, 0.026, 0.005);
    m.plate('grip', [[-0.0015, 0.01, 0.004], [-0.003, -0.01, 0.006], [-0.0175, -0.078, 0.004], [-0.0535, -0.0735, 0.005], [-0.0375, -0.012, 0.02], [-0.041, 0.01, 0.005]], 0.0325, 0.0045);
    for (const z of [-0.0205, -0.034]) m.pin('steel', 0.0028, 0.0332, z < -0.03 ? -0.066 : 0.002, z);
  } else m.plate('grip', grip, 0.0305, 0.0095);
  m.plate('dark', [[-0.009, -0.0825], [-0.0125, -0.0915, 0.003], [-0.0665, -0.0855, 0.004], [-0.0625, -0.077]], 0.0305, 0.003);
  // its controls
  for (const s of [1, -1]) {
    m.pin('dark', 0.0032, 0.0025, 0.004, 0.0085, s * (steel ? 0.0135 : 0.0128));
    m.box('dark', 0.0022, 0.0042, 0.026, s * (w / 2), 0.0275, 0.018);
    m.pin('dark', 0.0024, 0.0016, 0.0245, 0.052, s * (w / 2 - 0.0006));
  }
  if (!steel) for (let i = 0; i < 3; i++) m.box('dark', 0.0205, 0.0035, 0.0042, 0, 0.0182, L - 0.022 - i * 0.011);
  // the hammer
  if (steel) m.plate('dark', [[-0.05, 0.036], [-0.058, 0.05, 0.004], [-0.068, 0.0535, 0.002], [-0.066, 0.0465, 0.004], [-0.057, 0.034, 0.003]], 0.007, 0.0015);
  const bore = big ? 0.0475 : 0.0465;
  const slideTo = big ? 0.074 : L;
  if (big) {
    // a fixed barrel under its rib, ported at the front
    m.plate('body', [[slideTo + 0.0008, 0.0318], [slideTo + 0.0008, top + 0.001], [L, top + 0.001, 0.003], [L + 0.001, 0.036, 0.004], [L - 0.006, 0.0318, 0.003]], w - 0.001, 0.0065);
    m.box('body', 0.012, 0.0035, L - slideTo - 0.012, 0, top + 0.0022, (L + slideTo) / 2);
    for (let i = 0; i < 4; i++) m.box('dark', 0.0128, 0.001, 0.0035, 0, top + 0.0038, L - 0.018 - i * 0.008);
    m.crown(L + 0.0012, bore, 0.0066);
  }
  const slide = m.part([0, 0, 0], () => {
    m.plate('body', [[-0.052, 0.0322], [-0.052, top - 0.005, 0.004], [-0.047, top, 0.003], [slideTo - (big ? 0 : 0.014), top, 0.002], [slideTo, top - (big ? 0 : 0.0055), 0.003], [slideTo, 0.0322, big ? 0 : 0.002]], w, 0.0034);
    m.ridges('body', w + 0.0009, 0.0175, 0.043, -0.0475, -0.019, big ? 8 : 9);
    if (!big) m.ridges('body', w + 0.0009, 0.0135, 0.0425, L - 0.036, L - 0.017, 6);
    // the chamber through its port, on the right
    m.box('steel', 0.0155, 0.0125, 0.03, -w / 2 + 0.0073, top - 0.0058, 0.03);
    m.box('dark', 0.0012, 0.0028, 0.016, -w / 2 - 0.0002, 0.0435, 0.005);
    if (!big) {
      m.crown(L + 0.0012, bore, 0.0045);
      m.turned('dark', [[L + 0.0004, 0.0034], [L + 0.0006, 0]], 0.0368, 0, 12);
    }
    if (g.finish === 'gold') {
      // engraving down the side, inlaid
      for (const s of [1, -1]) for (let i = 0; i < (light ? 3 : 9); i++) m.pin('inlay', i % 2 ? 0.0022 : 0.0036, 0.0008, 0.0435, -0.013 + i * (light ? 0.02 : 0.0066), s * (w / 2));
    }
  });
  if (g.finish === 'gold') for (const s of [1, -1]) m.plate('inlay', [[slideTo + 0.012, 0.04, 0.002], [slideTo + 0.016, 0.05, 0.003], [L - 0.024, 0.05, 0.003], [L - 0.014, 0.045, 0.002], [L - 0.024, 0.04, 0.003]], 0.0008, 0, { x: s * (w / 2 - 0.0004) });
  // the sights ride on the slide (the cannon's front one on its rib)
  const line = top + (big ? 0.0085 : 0.0062);
  m.sights(-0.042, big ? slideTo - 0.005 : L - 0.018, line, top);
  return m.finish({ length: L, bore, sight: line, eye: 0.4, butt: null, grip2: null, port: [-0.016, 0.053, 0.03], parts: { slide } });
}

function revolver(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.0448;
  const L = 0.215;
  m.plate('frame', [[-0.046, 0.014, 0.004], [-0.0455, 0.05, 0.01], [-0.012, 0.0585, 0.006], [0.0665, 0.0585, 0.002], [0.0665, 0.012, 0.005], [0.05, 0.0035, 0.006], [-0.03, 0.003, 0.004]], 0.0205, 0.0035, {
    hole: [[0.0015, 0.0535, 0.002], [0.0515, 0.0535, 0.002], [0.0515, 0.0085, 0.003], [0.0015, 0.0085, 0.003]],
  });
  m.trigger('frame', -0.004, -0.012);
  // barrel and lug in one, under a ventilated rib
  m.plate('body', [[0.066, 0.02, 0.006], [0.066, 0.0555], [L - 0.002, 0.0555, 0.002], [L, 0.052, 0.003], [L, 0.035, 0.007], [L - 0.018, 0.0225, 0.01], [0.09, 0.02, 0.006]], 0.0195, 0.0068);
  m.box('body', 0.0075, 0.0055, L - 0.076, 0, 0.0575, (0.066 + L - 0.01) / 2);
  for (let i = 0; i < 5; i++) m.box('dark', 0.0079, 0.0026, 0.016, 0, 0.0573, 0.084 + i * 0.0255);
  m.crown(L + 0.0006, bore, 0.0048);
  m.rod('steel', 0.0032, 0.07, 0.075 + 0.05, 0.0268, 0, 10);
  // six chambers, fluted in front
  const R = 0.0218;
  const cyl = m.part([0, 0.031, 0.026], () => {
    const ring = (flute: number) => {
      const s = new THREE.Shape();
      const n = light ? 36 : 96;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = R - flute * Math.max(0, Math.cos(a * 6 + Math.PI)) ** 0.7;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      return s;
    };
    const rear = new THREE.ExtrudeGeometry(ring(0), { depth: 0.016, bevelEnabled: false, curveSegments: 4 });
    m.add('body', rear.translate(0, 0.031, 0.0035));
    const front = new THREE.ExtrudeGeometry(ring(0.0052), { depth: 0.028, bevelEnabled: true, bevelSize: 0.0012, bevelOffset: -0.0012, bevelThickness: 0.0014, bevelSegments: 1, curveSegments: 4 });
    m.add('body', front.translate(0, 0.031, 0.0195));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * 0.0135;
      const y = 0.031 + Math.sin(a) * 0.0135;
      m.rod('brass', 0.0058, 0.002, 0.0036, y, x, 12);
      m.turned('dark', [[0.0494, 0.0046], [0.0495, 0]], y, x, 12);
    }
  });
  m.plate('frame', [[-0.0445, 0.038], [-0.051, 0.055, 0.005], [-0.0655, 0.0605, 0.002], [-0.064, 0.0535, 0.004], [-0.0545, 0.036, 0.004]], 0.0085, 0.0018);
  // walnut, with a gold medallion
  m.plate('grip', [[-0.0125, 0.0115, 0.004], [-0.018, -0.012, 0.014], [-0.026, -0.078, 0.012], [-0.074, -0.0845, 0.014], [-0.0615, -0.032, 0.03], [-0.052, 0.012, 0.012], [-0.044, 0.0215, 0.006]], 0.035, 0.0125);
  m.pin('brass', 0.0052, 0.0355, -0.004, -0.034);
  m.sights(-0.036, L - 0.022, 0.0665, 0.058);
  return m.finish({ length: L, bore, sight: 0.0665, eye: 0.4, butt: null, grip2: null, port: null, parts: { cylinder: cyl } });
}

function shotgun(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.0455;
  m.plate('body', [[-0.036, 0.01, 0.004], [-0.04, 0.043, 0.012], [-0.012, 0.0605, 0.01], [0.168, 0.0605, 0.002], [0.168, 0.006, 0.004], [0.075, 0.003, 0.004], [-0.01, 0.003, 0.004]], 0.0365, 0.0055);
  m.box('dark', 0.0014, 0.0185, 0.062, -0.0181, 0.0425, 0.104);
  m.rod('steel', 0.0088, 0.076, 0.133, 0.0425, -0.0108, 14);
  m.box('dark', 0.02, 0.0012, 0.07, 0, 0.0028, 0.115);
  for (const z of [0.012, 0.06]) m.pin('steel', 0.0024, 0.0372, 0.011, z);
  m.trigger('body', 0, -0.012);
  m.turned('body', [[0.166, 0.0135], [0.19, 0.0135], [0.24, 0.0112], [0.636, 0.0105], [0.64, 0.01], [0.64, 0.0088], [0.61, 0.0088]], bore, 0, 26);
  m.turned('dark', [[0.612, 0.0088], [0.6119, 0]], bore, 0, 14);
  m.box('body', 0.0075, 0.0032, 0.44, 0, bore + 0.0125, 0.4);
  // the tube under it, its cap and the ring that ties them
  m.turned('body', [[0.166, 0.0128], [0.512, 0.0128], [0.513, 0.0148], [0.53, 0.0148], [0.536, 0.0118], [0.536, 0]], 0.0178, 0, 22);
  m.plate('body', [[0.494, 0.0035, 0.004], [0.494, 0.0565, 0.006], [0.506, 0.0565, 0.006], [0.506, 0.0035, 0.004]], 0.0275, 0.004);
  const pump = m.part([0, 0, 0], () => {
    const prof: [number, number][] = [[0.262, 0.0135], [0.264, 0.0185], [0.274, 0.0218]];
    const n = light ? 6 : 13;
    for (let i = 0; i < n; i++) {
      const z = 0.284 + (i * 0.114) / n;
      prof.push([z, 0.0228], [z + 0.0045, 0.0228], [z + 0.0056, 0.0212], [z + 0.0076, 0.0212]);
    }
    prof.push([0.41, 0.0222], [0.42, 0.0185], [0.422, 0.0135]);
    m.turned('grip', prof, 0.0178, 0, 24);
  });
  // half a pistol grip, then the comb
  m.plate('grip', [[-0.03, 0.05, 0.01], [-0.026, 0.004, 0.006], [-0.029, -0.042, 0.018], [-0.062, -0.052, 0.018], [-0.1, -0.026, 0.05], [-0.342, -0.083, 0.004], [-0.349, 0.031, 0.004], [-0.14, 0.042, 0.04], [-0.074, 0.034, 0.03]], 0.0405, 0.0145);
  m.plate('rubber', [[-0.343, -0.084], [-0.35, 0.032], [-0.366, 0.026, 0.01], [-0.36, -0.081, 0.01]], 0.0405, 0.008);
  // a brass bead to aim by
  m.box('dark', 0.004, 0.004, 0.006, 0, bore + 0.0155, 0.612);
  m.dot(0, bore + 0.0195, 0.61, 0.0024);
  m.add('brass', new THREE.SphereGeometry(0.0026, 10, 8).translate(0, bore + 0.0195, 0.613));
  return m.finish({ length: 0.64, bore, sight: bore + 0.0215, eye: 0.27, butt: -0.35, grip2: { z: 0.35, y: -0.005, upright: false }, port: [-0.022, 0.044, 0.1], parts: { pump } });
}

function smg(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.044;
  m.plate('body', [[-0.108, 0.018, 0.004], [-0.108, 0.0655, 0.006], [0.192, 0.0655, 0.003], [0.192, 0.026, 0.003]], 0.035, 0.005);
  m.plate('frame', [[-0.1, 0.028], [-0.092, 0.011, 0.006], [0.046, 0.011], [0.052, -0.03, 0.003], [0.108, -0.03, 0.004], [0.112, 0.028]], 0.0285, 0.003);
  m.pistolGrip();
  m.trigger('frame');
  // the magazine, its round holes and its floor
  m.plate('dark', [[0.058, -0.02], [0.101, -0.02], [0.106, -0.17, 0.002], [0.063, -0.172, 0.002]], 0.021, 0.0028);
  m.plate('frame', [[0.06, -0.17], [0.109, -0.168], [0.11, -0.178, 0.003], [0.0605, -0.18, 0.003]], 0.0245, 0.0025);
  for (let i = 0; i < (light ? 0 : 5); i++) m.pin('brass', 0.0024, 0.0213, -0.05 - i * 0.023, 0.082 + i * 0.0008);
  // the hand guard, slotted, and the shroud in front of it
  m.plate('frame', [[0.118, 0.012, 0.004], [0.118, 0.03], [0.214, 0.03], [0.216, 0.016, 0.006], [0.206, 0.006, 0.006], [0.128, 0.004, 0.006]], 0.034, 0.007);
  m.ridges('dark', 0.0346, 0.003, 0.0165, 0.134, 0.204, 7);
  m.turned('body', [[0.19, 0.0165], [0.276, 0.0165], [0.279, 0.0145], [0.279, 0.009]], bore, 0, 24);
  for (let k = 0; k < 4; k++) for (const s of [1, -1]) m.pin('dark', 0.0045, 0.0014, bore, 0.206 + k * 0.019, s * 0.0162);
  for (let k = 0; k < 4; k++) m.add('dark', new THREE.CylinderGeometry(0.0045, 0.0045, 0.0014, 12).translate(0, bore + 0.0162, 0.206 + k * 0.019));
  m.turned('body', [[0.276, 0.0088], [0.312, 0.0088], [0.312, 0.0104], [0.322, 0.0104], [0.322, 0.0066]], bore, 0, 18);
  m.crown(0.3224, bore, 0.0046);
  m.box('steel', 0.0016, 0.0125, 0.04, -0.0172, 0.0525, 0.03);
  m.pin('dark', 0.0036, 0.018, 0.053, 0.128, 0.024);
  m.rail(-0.095, 0.185, 0.065);
  // the stock, folded out: two arms and a plate
  for (const y of [0.054, 0.027]) m.rod('body', 0.0044, -0.292, -0.1, y, 0, 12);
  m.box('body', 0.024, 0.046, 0.014, 0, 0.0405, -0.112);
  m.plate('body', [[-0.288, 0.068, 0.006], [-0.288, -0.045, 0.006], [-0.303, -0.052, 0.006], [-0.303, 0.072, 0.006]], 0.027, 0.004, { hole: [[-0.2925, 0.02, 0.001], [-0.2985, 0.02, 0.001], [-0.2985, -0.03, 0.001], [-0.2925, -0.03, 0.001]] });
  m.plate('rubber', [[-0.302, 0.07, 0.006], [-0.302, -0.05, 0.006], [-0.31, -0.05, 0.004], [-0.31, 0.07, 0.004]], 0.028, 0.003);
  // a ring to look through, a post in its hood
  const line = 0.0905;
  for (const [z, r] of [[-0.078, 0.0075], [0.168, 0.0095]] as const) {
    m.add('dark', new THREE.TorusGeometry(r, 0.0017, light ? 5 : 8, light ? 12 : 22).translate(0, line, z));
    m.box('dark', 0.013, 0.012, 0.01, 0, line - r - 0.0055, z);
  }
  m.box('dark', 0.0022, 0.0088, 0.003, 0, line - 0.0052, 0.168);
  m.dot(0, line - 0.0009, 0.1664, 0.0011);
  return m.finish({ length: 0.322, bore, sight: line, eye: 0.25, butt: -0.305, grip2: { z: 0.165, y: 0.004, upright: false }, port: [-0.02, 0.053, 0.03], parts: {} });
}

/** A hollow round sight, its glass and its dot. */
function redDot(m: Maker, y: number, z0: number, z1: number, foot: number): void {
  m.turned('dark', [[z0, 0.0168], [z0, 0.0195], [z0 + 0.004, 0.0205], [z1 - 0.004, 0.0205], [z1, 0.0195], [z1, 0.0168], [z0, 0.0168]], y, 0, 28);
  m.box('dark', 0.022, y - 0.019 - foot, z1 - z0 - 0.014, 0, (y - 0.019 + foot) / 2, (z0 + z1) / 2);
  m.pin('dark', 0.0065, 0.008, y, (z0 + z1) / 2, -0.0235);
  m.add('dark', new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 14).translate(0, y + 0.0225, (z0 + z1) / 2));
  m.add('glass', new THREE.CircleGeometry(0.0168, 24).rotateY(Math.PI).translate(0, y, z1 - 0.004), 0);
  m.dot(0, y, z1 - 0.0055, 0.0008);
}

function carbine(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.05;
  m.plate('body', [[-0.095, 0.03, 0.002], [-0.095, 0.062, 0.006], [-0.085, 0.0685, 0.003], [0.152, 0.0685, 0.002], [0.152, 0.03]], 0.033, 0.0045);
  m.plate('body', [[-0.095, 0.036, 0.004], [-0.088, 0.012, 0.008], [0.046, 0.01], [0.049, -0.024, 0.003], [0.112, -0.026, 0.004], [0.118, 0.032]], 0.0255, 0.003);
  m.pistolGrip();
  m.trigger('body');
  // the port and its brass deflector, the button behind it, the pins
  m.box('dark', 0.0014, 0.0145, 0.052, -0.0163, 0.052, 0.058);
  m.box('steel', 0.0018, 0.008, 0.044, -0.0163, 0.054, 0.056);
  m.plate('body', [[0.018, 0.04, 0.002], [0.018, 0.058, 0.004], [0.028, 0.058, 0.002], [0.03, 0.04]], 0.006, 0.0015, { x: -0.0175 });
  m.pin('dark', 0.0055, 0.01, 0.052, -0.012, -0.0175);
  for (const [z, y] of [[-0.082, 0.026], [0.108, 0.026], [-0.012, 0.022], [0.012, 0.024]] as const) m.pin('steel', 0.0028, 0.0262, y, z);
  m.box('dark', 0.024, 0.006, 0.02, 0, 0.066, -0.1);
  // a curved magazine, ribbed
  m.plate('dark', [[0.054, -0.016], [0.106, -0.018], [0.111, -0.078, 0.06], [0.133, -0.156, 0.003], [0.083, -0.17, 0.003], [0.06, -0.088, 0.06]], 0.0215, 0.003);
  if (!light) for (let i = 0; i < 4; i++) m.plate('dark', [[0.064 + i * 0.011, -0.04], [0.068 + i * 0.011, -0.04], [0.074 + i * 0.011, -0.085, 0.05], [0.094 + i * 0.011, -0.152], [0.09 + i * 0.011, -0.152], [0.07 + i * 0.011, -0.085, 0.05]], 0.0228, 0.0008);
  // the tube and the stock on it
  m.rod('body', 0.0145, -0.25, -0.092, 0.0465, 0, 22);
  m.turned('dark', [[-0.106, 0.0145], [-0.106, 0.0185], [-0.097, 0.0185], [-0.097, 0.0145]], 0.0465, 0, 20);
  m.plate('frame', [[-0.142, 0.064, 0.01], [-0.142, 0.027, 0.008], [-0.222, 0.012, 0.04], [-0.262, -0.064, 0.006], [-0.292, -0.066, 0.006], [-0.292, 0.069, 0.006]], 0.036, 0.0095, { hole: [[-0.236, 0.006, 0.006], [-0.28, 0.006, 0.006], [-0.28, -0.044, 0.004], [-0.264, -0.044, 0.004]] });
  m.plate('rubber', [[-0.29, 0.068, 0.006], [-0.29, -0.067, 0.006], [-0.302, -0.062, 0.006], [-0.302, 0.064, 0.006]], 0.036, 0.005);
  // an eight-sided fore-end, slotted, over the gas tube
  m.turned('body', [[0.152, 0.02], [0.152, 0.0255], [0.156, 0.026], [0.368, 0.026], [0.372, 0.0255], [0.372, 0.0125]], bore, 0, light ? 16 : 8);
  for (let i = 0; i < 6; i++) {
    const z = 0.182 + i * 0.0325;
    for (const s of [1, -1]) m.plate('dark', [[z - 0.012, bore - 0.0035, 0.0035], [z - 0.012, bore + 0.0035, 0.0035], [z + 0.012, bore + 0.0035, 0.0035], [z + 0.012, bore - 0.0035, 0.0035]], 0.0012, 0, { x: s * 0.0242 });
    m.box('dark', 0.007, 0.0012, 0.022, 0, bore - 0.0243, z);
  }
  m.turned('body', [[0.37, 0.0088], [0.41, 0.0088], [0.41, 0.0125], [0.43, 0.0125], [0.43, 0.0085], [0.462, 0.0085]], bore, 0, 18);
  m.turned('dark', [[0.46, 0.0085], [0.462, 0.0112], [0.476, 0.0112], [0.477, 0.0096], [0.482, 0.0096], [0.483, 0.0112], [0.49, 0.0112], [0.491, 0.0096], [0.496, 0.0096], [0.497, 0.0112], [0.519, 0.0112], [0.521, 0.0098], [0.521, 0.0056]], bore, 0, 18);
  m.crown(0.5214, bore, 0.0044);
  m.rail(-0.085, 0.366, 0.068);
  const line = 0.112;
  redDot(m, line, 0.02, 0.082, 0.077);
  return m.finish({ length: 0.52, bore, sight: line, eye: 0.23, butt: -0.298, grip2: { z: 0.262, y: 0.024, upright: false }, port: [-0.02, 0.053, 0.058], parts: {} });
}

function marksman(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.047;
  // one length of walnut, butt to tip
  m.plate('grip', [[0.37, 0.036, 0.006], [0.374, 0.018, 0.014], [0.33, 0.008, 0.03], [0.15, 0.0005, 0.03], [0.02, 0.0005, 0.01], [-0.018, -0.004, 0.01], [-0.028, -0.05, 0.018], [-0.062, -0.06, 0.02], [-0.102, -0.028, 0.05], [-0.356, -0.084, 0.004], [-0.363, 0.036, 0.004], [-0.31, 0.054, 0.02], [-0.15, 0.05, 0.02], [-0.088, 0.028, 0.03], [-0.03, 0.036, 0.01]], 0.0425, 0.0145);
  m.plate('rubber', [[-0.357, -0.085], [-0.364, 0.037], [-0.382, 0.03, 0.012], [-0.375, -0.082, 0.012]], 0.042, 0.0085);
  m.plate('dark', [[0.374, 0.0375], [0.376, 0.017, 0.012], [0.394, 0.022, 0.01], [0.394, 0.0375, 0.006]], 0.0405, 0.0125);
  m.box('dark', 0.018, 0.0016, 0.075, 0, 0.0004, 0.07);
  m.trigger('body', 0, -0.013);
  // the action, its bolt and the long barrel
  m.turned('body', [[-0.05, 0.008], [-0.05, 0.0145], [-0.046, 0.0158], [0.15, 0.0158], [0.155, 0.0148]], bore, 0, 26);
  m.box('dark', 0.0014, 0.013, 0.07, -0.0153, 0.051, 0.062);
  const bolt = m.part([0, bore, -0.03], () => {
    m.rod('steel', 0.0088, -0.092, -0.048, bore, 0, 18);
    const arm = new THREE.CylinderGeometry(0.0036, 0.0046, 0.05, 12).translate(0, 0.025, 0).rotateZ(2.15).translate(-0.006, bore, -0.057);
    m.add('steel', arm);
    m.add('steel', new THREE.SphereGeometry(0.0088, light ? 8 : 16, light ? 6 : 12).translate(-0.049, bore - 0.0285, -0.057));
  });
  m.turned('body', [[0.153, 0.0148], [0.18, 0.0148], [0.25, 0.0118], [0.64, 0.0096], [0.642, 0.011], [0.659, 0.011], [0.66, 0.0102], [0.66, 0.0045]], bore, 0, 24);
  m.crown(0.6604, bore, 0.0046);
  // the scope: hollow, so the eye goes through it, with its rings and turrets
  const y = 0.1;
  const outer: [number, number][] = [[-0.135, 0.0185], [-0.135, 0.021], [-0.13, 0.0222], [-0.104, 0.0222], [-0.084, 0.0152], [0.1, 0.0152], [0.135, 0.0262], [0.196, 0.0262], [0.2, 0.0255], [0.2, 0.0235]];
  m.turned('dark', [...outer, [0.136, 0.0235], [0.1, 0.0138], [-0.084, 0.0138], [-0.104, 0.0185], [-0.135, 0.0185]], y, 0, 32);
  m.turned('dark', [[-0.128, 0.0226], [-0.128, 0.0236], [-0.114, 0.0236], [-0.114, 0.0226]], y, 0, light ? 16 : 40);
  for (const z of [-0.055, 0.07]) {
    m.turned('body', [[z - 0.0085, 0.015], [z - 0.0085, 0.0188], [z + 0.0085, 0.0188], [z + 0.0085, 0.015]], y, 0, 26);
    m.box('body', 0.019, y - 0.016 - (bore + 0.0145), 0.016, 0, (y - 0.016 + bore + 0.0145) / 2, z);
    for (const s of [1, -1]) m.pin('steel', 0.0024, 0.003, y, z, s * 0.0195);
  }
  m.add('dark', new THREE.CylinderGeometry(0.0095, 0.0105, 0.017, light ? 10 : 24).translate(0, y + 0.022, 0.008));
  m.pin('dark', 0.0098, 0.016, y, 0.008, -0.022);
  m.add('glass', new THREE.CircleGeometry(0.0235, 28).rotateY(Math.PI).translate(0, y, 0.19), 0);
  m.dot(0, y, 0.186, 0.0006);
  return m.finish({ length: 0.66, bore, sight: y, eye: 0.215, butt: -0.365, grip2: { z: 0.245, y: 0.004, upright: false }, port: [-0.02, 0.052, 0.06], parts: { bolt } });
}

function drumGun(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const bore = 0.043;
  m.plate('body', [[-0.125, 0.024, 0.006], [-0.12, 0.058, 0.01], [-0.09, 0.0635, 0.006], [0.172, 0.0635, 0.004], [0.172, 0.024, 0.003], [0.13, 0.014, 0.006], [-0.03, 0.01, 0.006]], 0.0355, 0.0055);
  m.box('dark', 0.0014, 0.013, 0.045, -0.0176, 0.052, 0.062);
  m.box('dark', 0.0075, 0.0012, 0.15, 0, 0.0637, 0.06);
  m.add('steel', new THREE.CylinderGeometry(0.0062, 0.0046, 0.013, 16).translate(0, 0.0705, 0.095));
  m.pistolGrip();
  m.trigger('body');
  // the drum, pressed ribs and a winding key
  const cy = -0.064;
  const cz = 0.092;
  const face = (s: number) => {
    const prof: [number, number][] = [[0, 0.079], [0.021, 0.079], [0.0245, 0.0755], [0.0245, 0.064], [0.0225, 0.062], [0.0225, 0.03], [0.0255, 0.028], [0.0255, 0]];
    const geo = new THREE.LatheGeometry(prof.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-5), x)), light ? 22 : 48);
    m.add('body', geo.rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2).translate(0, cy, cz));
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.BoxGeometry(0.0022, 0.028, 0.0052).translate(s * 0.0232, 0.046, 0).rotateX((i / 8) * Math.PI * 2);
      m.add('body', rib.translate(0, cy, cz), 0);
    }
  };
  face(1);
  face(-1);
  m.plate('steel', [[cz - 0.016, cy - 0.004, 0.004], [cz - 0.016, cy + 0.004, 0.004], [cz + 0.016, cy + 0.004, 0.004], [cz + 0.016, cy - 0.004, 0.004]], 0.006, 0.001, { x: 0.028 });
  // a ringed barrel, the compensator, and the walnut under it
  const fins: [number, number][] = [[0.17, 0.0165], [0.178, 0.0165]];
  const n = light ? 9 : 20;
  for (let i = 0; i < n; i++) {
    const z = 0.18 + (i * 0.14) / n;
    fins.push([z, 0.0112], [z + 0.07 / n, 0.0112], [z + 0.071 / n, 0.0152 - i * (0.003 / n)], [z + 0.139 / n, 0.0152 - i * (0.003 / n)]);
  }
  m.turned('body', [...fins, [0.322, 0.0094], [0.386, 0.0088]], bore, 0, 24);
  m.turned('body', [[0.384, 0.0088], [0.385, 0.0128], [0.43, 0.0128], [0.432, 0.0116], [0.432, 0.0066]], bore, 0, 22);
  for (let i = 0; i < 4; i++) m.box('dark', 0.013, 0.0024, 0.0038, 0, bore + 0.0118, 0.394 + i * 0.0085);
  m.crown(0.4324, bore, 0.0052);
  m.box('body', 0.013, 0.012, 0.13, 0, 0.0235, 0.226);
  const grooves: [number, number][] = [[0.021, 0.0135], [0.012, 0.0165], [0, 0.0148], [-0.013, 0.0178], [-0.025, 0.0152], [-0.037, 0.0182], [-0.049, 0.0156], [-0.062, 0.0188], [-0.076, 0.0165], [-0.082, 0.012], [-0.083, 0]];
  const fore = new THREE.LatheGeometry(new THREE.SplineCurve(grooves.reverse().map(([y, r]) => new THREE.Vector2(Math.max(r, 1e-5), y))).getPoints(light ? 16 : 40), light ? 12 : 26);
  const uv = fore.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.1, uv.getX(i) * 0.1);
  m.add('grip', fore.translate(0, 0, 0.25));
  m.plate('grip', [[-0.118, 0.052, 0.006], [-0.112, 0.018, 0.006], [-0.16, 0.002, 0.03], [-0.335, -0.078, 0.004], [-0.346, 0.024, 0.004], [-0.19, 0.038, 0.05]], 0.0385, 0.0135);
  m.plate('body', [[-0.334, -0.079], [-0.345, 0.025, 0.003], [-0.35, 0.025, 0.003], [-0.341, -0.081, 0.003]], 0.0385, 0.0018);
  const line = 0.0805;
  // a leaf with a ring at the back, a blade on the compensator
  m.add('dark', new THREE.TorusGeometry(0.0055, 0.0016, light ? 5 : 8, light ? 12 : 20).translate(0, line, -0.082));
  m.box('dark', 0.012, 0.012, 0.012, 0, 0.0685, -0.082);
  m.plate('body', [[0.396, bore + 0.012], [0.424, bore + 0.012], [0.42, line, 0.003], [0.412, line, 0.003]], 0.003, 0.0006);
  m.dot(0, line - 0.0016, 0.4105, 0.0013);
  return m.finish({ length: 0.432, bore, sight: line, eye: 0.26, butt: -0.345, grip2: { z: 0.25, y: -0.035, upright: true }, port: [-0.02, 0.052, 0.062], parts: {} });
}

function rotary(g: GunItem, light: boolean): THREE.Group {
  const m = new Maker(g, light);
  const axis = 0.078;
  m.pistolGrip();
  m.trigger('body', 0, 0.004);
  m.plate('body', [[-0.06, 0.014, 0.004], [-0.06, 0.034], [0.075, 0.034], [0.07, 0.014, 0.004]], 0.03, 0.004);
  // the motor: a ribbed drum, its cap and its bolts
  const prof: [number, number][] = [[-0.222, 0], [-0.222, 0.03], [-0.212, 0.044], [-0.196, 0.05]];
  const n = light ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const z = -0.19 + (i * 0.13) / n;
    prof.push([z, 0.0525], [z + 0.075 / n, 0.0525], [z + 0.08 / n, 0.0488], [z + 0.125 / n, 0.0488]);
  }
  m.turned('body', [...prof, [-0.052, 0.0555], [0.03, 0.0555], [0.034, 0.053], [0.034, 0.045]], axis, 0, 36);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.rod('steel', 0.0032, -0.206, -0.2, axis + Math.sin(a) * 0.041, Math.cos(a) * 0.041, 6);
  }
  const barrels = m.part([0, axis, 0], () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 0.0315;
      const y = axis + Math.sin(a) * 0.0315;
      m.turned('body', [[0.03, 0.0112], [0.09, 0.0112], [0.1, 0.0092], [0.592, 0.0086], [0.6, 0.0086], [0.6, 0.0056], [0.586, 0.0056]], y, x, 14);
      m.turned('dark', [[0.588, 0.0056], [0.5879, 0]], y, x, 10);
    }
    m.rod('dark', 0.0125, 0.03, 0.55, axis, 0, 14);
    for (const [z, d] of [[0.1, 0.014], [0.34, 0.01], [0.54, 0.018]] as const) m.turned('steel', [[z, 0.02], [z, 0.0435], [z + 0.002, 0.0455], [z + d - 0.002, 0.0455], [z + d, 0.0435], [z + d, 0.02]], axis, 0, 32);
  });
  // the handle on top, the grip under the front, the box of rounds and the belt up from it
  for (const z of [-0.13, 0.012]) m.plate('body', [[z - 0.009, axis + 0.045], [z - 0.006, axis + 0.108, 0.004], [z + 0.006, axis + 0.108, 0.004], [z + 0.009, axis + 0.045]], 0.012, 0.0025);
  m.rod('grip', 0.0125, -0.145, 0.028, axis + 0.108, 0, 18);
  m.turned('body', [[0.142, 0.048], [0.142, 0.0535], [0.166, 0.0535], [0.166, 0.048]], axis, 0, 32);
  m.box('body', 0.02, 0.012, 0.13, 0, axis - 0.054, 0.085);
  m.plate('grip', [[0.137, 0.022], [0.134, -0.07, 0.012], [0.168, -0.072, 0.012], [0.171, 0.022]], 0.031, 0.0125);
  m.plate('frame', [[-0.205, 0.004, 0.012], [-0.205, 0.1, 0.012], [-0.055, 0.1, 0.012], [-0.055, 0.004, 0.012]], 0.078, 0.006, { x: 0.105 });
  m.plate('dark', [[-0.19, 0.082, 0.004], [-0.19, 0.09, 0.004], [-0.07, 0.09, 0.004], [-0.07, 0.082, 0.004]], 0.082, 0.001, { x: 0.105 });
  const rounds = light ? 6 : 13;
  for (let i = 0; i < rounds; i++) {
    const k = i / (rounds - 1);
    const a = Math.PI * (0.08 + 0.84 * k);
    const x = 0.075 + Math.cos(a) * 0.036;
    const y = 0.101 + Math.sin(a) * 0.034;
    m.turned('brass', [[-0.075, 0], [-0.075, 0.0052], [-0.036, 0.0052], [-0.03, 0.0032], [-0.016, 0.0012], [-0.014, 0]], y, x, 10);
  }
  const line = axis + 0.13;
  m.sights(-0.12, 0.02, line, axis + 0.12);
  return m.finish({ length: 0.6, bore: axis, sight: line, eye: 0.34, butt: null, grip2: { z: 0.152, y: -0.03, upright: true }, port: [-0.055, 0.05, -0.02], parts: { barrels } });
}

/** A gun's model, a new group each time (its geometries its own; materials shared). `light`: Low's. */
export function gunModel(g: GunItem, light = false): THREE.Group {
  switch (g.model) {
    case 'pistol':
    case 'cannon':
      return autoPistol(g, light);
    case 'revolver':
      return revolver(g, light);
    case 'shotgun':
      return shotgun(g, light);
    case 'smg':
      return smg(g, light);
    case 'rifle':
      return carbine(g, light);
    case 'marksman':
      return marksman(g, light);
    case 'drum':
      return drumGun(g, light);
    case 'rotary':
      return rotary(g, light);
  }
}

/** Take a gun model's geometries away (the materials are shared). */
export function disposeGun(g: THREE.Object3D): void {
  g.removeFromParent();
  g.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
}
