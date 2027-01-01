// 2.2: what the floors to play on share: a room built with the city's kit turned into a zone
// (city/zone.ts), its lamps worked out into a light map, neon lettering, textures drawn here, and
// the wall that shows a score board.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import { LampLight, type Region } from '../city/street/lamplight.ts';
import { loadSurfaces, surfaceMaterial } from '../city/street/surfaces.ts';
import type { Kit } from '../city/kit.ts';
import type { Bank } from '../city/bank.ts';
import type { ZonePlan } from '../city/map.ts';
import type { ZoneBuild, ZoneSky } from '../city/zone.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import { BOARDS, type ScoreRow } from '../../../../shared/src/play/protocol.ts';
import { Props } from '../props.ts';
import type { Game, PlayHost } from '../play/index.ts';

export const sky = (top: string, ground: string, k: number, sun: string, sunK: number, dir: [number, number, number] = [-0.3, 0.9, 0.3]): ZoneSky => ({
  sky: new THREE.Color(top),
  ground: new THREE.Color(ground),
  k,
  sun: new THREE.Color(sun),
  sunK,
  dir: new THREE.Vector3(...dir),
});

export interface FloorParts {
  id: ZoneId;
  kit: Kit;
  group: THREE.Group;
  bank: Bank;
  quality: Quality;
  sky: { outside: ZoneSky; inside: ZoneSky };
  plan: ZonePlan;
  /** What the light map covers, its roofed places, metres a texel. */
  site: { x0: number; x1: number; z0: number; z1: number };
  regions?: Region[];
  step?: number;
  light?(x: number, z: number): 'inside' | 'outside';
  ceilingAt(x: number, z: number): number | null;
  groundAt?(x: number, z: number): number;
  games?(host: PlayHost): Game[];
  /** Every frame while you're here. */
  tick?(dt: number, calm: boolean, people: { x: number; z: number }[], eye?: { x: number; z: number }): void;
  quality2?(q: Quality): void;
  /** Made here, thrown away with the floor. */
  own?: { dispose(): void }[];
  /** How high its contact shadows lie. */
  shadowY?: number;
}

/** Everything in the kit built, lit and wrapped up as a zone. */
export function finishFloor(p: FloorParts): ZoneBuild {
  const { kit, group, quality } = p;
  const meshes = kit.batch.build(group, p.id);
  const glow = kit.glow.build(group);
  const walls = kit.skin?.build(group, p.id, quality) ?? null;
  group.add(kit.pieces.group);
  const lamps = new LampLight(p.site, p.regions ?? [], p.step ?? (quality === 'high' ? 0.25 : 0.5));
  for (const l of kit.lights) lamps.add(l);
  lamps.build();
  const shadows = kit.shadows(p.shadowY);
  if (shadows) group.add(shadows);
  const props = new Props(quality);
  group.add(props.group);
  const ready = props.build(kit.props, kit.chandeliers).catch((err) => console.warn(`${p.id}: props failed`, err));
  let renderer: THREE.WebGLRenderer | null = null;
  const dress = async (q: Quality) => {
    if (!renderer || !walls) return;
    await Promise.all([loadSurfaces(q, renderer), kit.pieces.build(q, p.id)]);
    walls.material = surfaceMaterial(q);
  };
  return {
    id: p.id,
    group,
    bank: p.bank,
    seats: kit.seats,
    ready,
    sky: p.sky,
    plan: p.plan,
    groundAt: p.groundAt,
    games: p.games,
    async load(r) {
      renderer = r;
      await Promise.all([dress(quality), ready]);
    },
    enter() {
      lamps.use();
    },
    light: p.light ?? (() => 'inside'),
    ceilingAt: p.ceilingAt,
    update(dt, people, calm, _me, _cars, eye) {
      if (eye) {
        lamps.update(eye);
        kit.pieces.update(eye);
      }
      p.tick?.(dt, calm, people, eye);
    },
    setQuality(q) {
      void props.setQuality(q);
      void dress(q).catch((err) => console.warn(`${p.id}: assets failed`, err));
      p.quality2?.(q);
    },
    dispose() {
      p.bank.dispose();
      lamps.dispose();
      kit.pieces.clear();
      walls?.dispose();
      for (const m of [...meshes.meshes, ...glow.meshes]) m.dispose();
      for (const o of p.own ?? []) o.dispose();
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.Material & { map?: THREE.Texture | null };
        if (mat.name?.startsWith('sky-') || mat.name?.startsWith('own-') || mat.name === 'city-below' || mat.name === 'contact-shadow' || mat.name === 'lift-panels') {
          mat.map?.dispose();
          mat.dispose();
          mesh.geometry.dispose();
        }
      });
      group.removeFromParent();
    },
  };
}

/** A canvas of this size and its pen. */
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** A canvas as a texture; repeated over a surface, or as it is. */
export function textureOf(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export const own = <T extends THREE.Material>(m: T, name: string): T => {
  m.name = `own-${name}`;
  return m;
};

/** The sign fonts, in hand before anything is lettered with them. */
export async function signFonts(): Promise<void> {
  if (!document.fonts) return;
  await Promise.all(['400 64px "Tilt Neon"', '700 64px Rubik', '800 italic 64px Kanit'].map((f) => document.fonts.load(f, 'ABCabc123').catch(() => [])));
}

export interface NeonWord {
  text: string;
  color: string;
  /** Its middle, how tall its letters are (m), which way it faces. */
  x: number;
  y: number;
  z: number;
  h: number;
  ry: number;
  font?: string;
}

/**
 * Words bent in glass tube: a pale hot core in a coloured halo, every word on one sheet and the lot
 * one mesh. Lettered again once the fonts are in.
 */
export function neon(words: NeonWord[], k = 1.9): THREE.Mesh {
  const ROW = 160;
  const W = 1024;
  const [c, g] = canvas(W, THREE.MathUtils.ceilPowerOfTwo(ROW * words.length));
  const tex = textureOf(c);
  const geo = new THREE.BufferGeometry();
  const mat = own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 'neon');
  mat.color.setScalar(k);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'neon';
  mesh.renderOrder = 2;
  const draw = () => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    const pos: number[] = [];
    const uv: number[] = [];
    words.forEach((w, i) => {
      const cy = i * ROW + ROW / 2;
      let size = 96;
      const face = w.font ?? '400 @px "Tilt Neon", Rubik, sans-serif';
      const set = () => (g.font = face.replace('@', String(size)));
      set();
      const room = W - 70;
      const wide = g.measureText(w.text).width;
      if (wide > room) {
        size *= room / wide;
        set();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.save();
      g.beginPath();
      g.rect(0, i * ROW, W, ROW);
      g.clip();
      for (const [blur, a] of [[34, 0.55], [16, 0.7], [6, 1]] as const) {
        g.shadowColor = w.color;
        g.shadowBlur = blur;
        g.globalAlpha = a;
        g.fillStyle = w.color;
        g.fillText(w.text, W / 2, cy);
      }
      g.shadowBlur = 0;
      g.globalAlpha = 0.85;
      g.lineWidth = Math.max(1.5, size * 0.03);
      g.strokeStyle = '#fff';
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillText(w.text, W / 2, cy);
      g.restore();
      const half = Math.min(W, g.measureText(w.text).width + 70) / 2;
      const m = w.h / (size * 0.72);
      const p = new THREE.PlaneGeometry(half * 2 * m, ROW * m).toNonIndexed();
      const u = p.getAttribute('uv') as THREE.BufferAttribute;
      for (let q = 0; q < u.count; q++) u.setXY(q, (W / 2 - half + u.getX(q) * half * 2) / W, 1 - (i * ROW + (1 - u.getY(q)) * ROW) / c.height);
      p.rotateY(w.ry);
      p.translate(w.x, w.y, w.z);
      pos.push(...(p.getAttribute('position').array as Float32Array));
      uv.push(...(u.array as Float32Array));
      p.dispose();
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    tex.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return mesh;
}

/** A tube of neon along a line of points (m). */
export function tube(kit: Kit, color: THREE.Color, pts: [number, number, number][], r = 0.014): void {
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1]!), new THREE.Vector3(...pts[i]!)));
  kit.glow.add(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, (pts.length - 1) * 2, r, 6), color, {});
}

const unit = (board: string, v: number): string => {
  if (board === 'kart') return `${Math.floor(v / 60000) ? `${Math.floor(v / 60000)}:` : ''}${((v % 60000) / 1000).toFixed(2).padStart(v >= 60000 ? 5 : 4, '0')}`;
  return v.toLocaleString('en-US');
};
export const scoreText = unit;

/** A score board on a wall: the best ever and today's best, asked for now and then while you're near. */
export class RecordWall {
  readonly mesh: THREE.Mesh;
  private readonly c: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private askIn = 0.5;
  private last: { best: ScoreRow[]; today: ScoreRow[]; you: number | null } = { best: [], today: [], you: null };

  constructor(
    readonly board: string,
    private readonly title: string,
    private readonly tint: string,
    at: { x: number; y: number; z: number; ry: number; w: number },
    /** The frame's colour, and the board's. */
    private readonly back: readonly [string, string] = ['#080c18', '#101830'],
  ) {
    [this.c, this.g] = canvas(1024, 640);
    this.tex = textureOf(this.c);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(at.w, (at.w * 640) / 1024), own(new THREE.MeshBasicMaterial({ map: this.tex }), 'records'));
    this.mesh.position.set(at.x, at.y, at.z);
    this.mesh.rotation.y = at.ry;
    this.mesh.name = 'records';
    this.draw();
    void signFonts().then(() => this.draw());
  }

  hear(m: { board: string; best: ScoreRow[]; today: ScoreRow[]; you: number | null }): void {
    if (m.board !== this.board) return;
    this.last = m;
    this.draw();
  }

  /** Ask for the scores again soon (somebody finished something). */
  soon(s = 1): void {
    this.askIn = Math.min(this.askIn, s);
  }

  update(dt: number, host: PlayHost): void {
    if ((this.askIn -= dt) > 0) return;
    this.askIn = 60;
    host.ask(this.board);
  }

  private draw(): void {
    const { g, c } = this;
    const W = c.width;
    const H = c.height;
    g.fillStyle = this.back[0];
    g.fillRect(0, 0, W, H);
    g.fillStyle = this.back[1];
    g.fillRect(14, 14, W - 28, H - 28);
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = this.tint;
    g.font = '800 italic 62px Kanit, Rubik, sans-serif';
    g.fillText(this.title, W / 2, 66);
    const col = (x: number, head: string, rows: ScoreRow[]) => {
      g.textAlign = 'left';
      g.fillStyle = '#8fa4cc';
      g.font = '600 30px Rubik, sans-serif';
      g.fillText(head, x, 138);
      for (let i = 0; i < 7; i++) {
        const y = 190 + i * 54;
        const r = rows[i];
        g.fillStyle = i % 2 ? 'rgba(143,164,204,0.05)' : 'rgba(143,164,204,0.1)';
        g.fillRect(x - 10, y - 25, 462, 50);
        g.fillStyle = r ? (i === 0 ? this.tint : '#e9eef7') : '#4a5878';
        g.font = `${i === 0 ? 700 : 500} 30px Rubik, sans-serif`;
        g.textAlign = 'left';
        g.fillText(`${i + 1}`, x + 4, y + 2);
        g.fillText(r ? clip(g, r.name, 260) : '—', x + 46, y + 2);
        g.textAlign = 'right';
        if (r) g.fillText(unit(this.board, r.v), x + 440, y + 2);
      }
    };
    col(44, 'Best ever', this.last.best);
    col(530, 'Today', this.last.today);
    g.textAlign = 'center';
    g.fillStyle = '#b4c1d8';
    g.font = '500 28px Rubik, sans-serif';
    g.fillText(this.last.you === null ? 'Your best shows here once you’ve played' : `Your best: ${unit(this.board, this.last.you)} ${BOARDS[this.board]!.unit === 'ms' ? 'seconds' : BOARDS[this.board]!.unit}`, W / 2, H - 42);
    this.tex.needsUpdate = true;
  }
}

export function clip(g: CanvasRenderingContext2D, text: string, w: number): string {
  if (g.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t}…`;
}
