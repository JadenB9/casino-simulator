// The online lounge's screens (2.0): a video wall down its west side, two rows of the House
// Originals' own pictures drifting past each other, and a four-sided screen hung over the middle
// of the room that tells what the games are.
//
// The wall costs next to nothing: its two rows are drawn once, from the pictures the desks'
// monitors already have, and move by sliding their textures. The hung screen is one small canvas
// on four faces, painted when its message changes (and a few times a second while the rocket flies).

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import { CATALOG } from '../../../shared/src/games/catalog.ts';
import { formatMoney, type Cents } from '../../../shared/src/money.ts';
import { calm } from '../app/comfort.ts';
import type { FloorPlan } from './layout.ts';
import type { WorldStation } from './stations.ts';

/** A picture's shape on the wall (the monitors' 512 x 320), and how fast the rows drift, metres a second. */
const CARD = 1.6;
const DRIFT = 0.16;
/** The gap between the wall's two rows. */
const SEAM = 0.05;
/** The hung screen's canvas, its seconds a message, and how often a moving one is painted. */
const PX = { w: 704, h: 208 };
const HOLD_S = 6;
const STEP_S = 1 / 15;
const SWAP_S = 0.45;

interface Slide {
  moving?: boolean;
  draw(g: CanvasRenderingContext2D, t: number): void;
}

export class LoungeScreens {
  readonly meshes: THREE.Mesh[] = [];
  private readonly rows: { tex: THREE.Texture; per: number; way: number }[] = [];
  private readonly g: CanvasRenderingContext2D;
  private readonly face: THREE.CanvasTexture;
  private readonly slides: Slide[];
  private today: Cents = 0;
  private at = 0;
  private t = 0;
  private painted = -1;

  constructor(plan: FloorPlan, stations: readonly WorldStation[], quality: Quality, anisotropy: number) {
    const pictures = new Map<string, CanvasImageSource>();
    for (const s of stations) {
      if (!CATALOG[s.game].online || pictures.has(s.game)) continue;
      const glass = s.anchor.getObjectByName('pc-screen') as THREE.Mesh | undefined;
      const map = (glass?.material as THREE.MeshBasicMaterial | undefined)?.map;
      if (map?.image) pictures.set(s.game, map.image as CanvasImageSource);
    }
    const all = [...pictures.values()];
    for (const wall of plan.screenWalls) {
      const high = (wall.h - SEAM) / 2;
      [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2 === 1)].forEach((row, r) => {
        if (row.length === 0) return;
        const tex = strip(row, quality === 'high' ? 512 : 256, anisotropy);
        const long = row.length * high * CARD;
        tex.repeat.x = wall.w / long;
        tex.offset.x = r * 0.07;
        this.rows.push({ tex, per: 1 / long, way: r === 0 ? 1 : -1 });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wall.w, high), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(0.92, 0.92, 0.92) }));
        mesh.position.set(wall.x + Math.sin(wall.ry) * 0.085, wall.y + ((r === 0 ? 1 : -1) * (high + SEAM)) / 2, wall.z + Math.cos(wall.ry) * 0.085);
        mesh.rotation.y = wall.ry;
        this.add(mesh, 'lounge-wall', wall.room);
      });
    }

    const c = document.createElement('canvas');
    c.width = PX.w;
    c.height = PX.h;
    this.g = c.getContext('2d')!;
    this.face = new THREE.CanvasTexture(c);
    this.face.colorSpace = THREE.SRGBColorSpace;
    this.face.anisotropy = anisotropy;
    for (const s of plan.hungScreens) {
      const mesh = new THREE.Mesh(fourFaces(s.w, s.h), new THREE.MeshBasicMaterial({ map: this.face, toneMapped: false }));
      mesh.position.set(s.x, s.y, s.z);
      this.add(mesh, 'lounge-hung', s.room);
    }
    this.slides = this.write(all.length);
    this.paint();
    void Promise.all(['700 100px "Barlow Condensed"', '60px "Tilt Neon"', '700 30px "Figtree"'].map((f) => document.fonts?.load(f).catch(() => null))).then(() => this.paint());
  }

  /** What the house has paid winners today, for the hung screen (0 leaves it out). */
  setToday(total: Cents): void {
    this.today = total;
  }

  /** Every frame; nothing moves while nobody can see the room. */
  update(dt: number, visible: boolean): void {
    if (!visible) return;
    const pace = calm() ? 0.35 : 1;
    for (const r of this.rows) r.tex.offset.x = (((r.tex.offset.x + dt * DRIFT * pace * r.per * r.way) % 1) + 1) % 1;
    this.t += dt;
    if (this.t >= HOLD_S) {
      this.t = 0;
      this.painted = -1;
      do this.at = (this.at + 1) % this.slides.length;
      while (this.at === this.slides.length - 1 && this.today <= 0);
    }
    const slide = this.slides[this.at]!;
    if (this.painted < 0 || ((slide.moving || this.painted < SWAP_S) && this.t - this.painted >= STEP_S)) this.paint();
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.Material).dispose();
    }
  }

  private add(mesh: THREE.Mesh, name: string, room: string): void {
    mesh.name = name;
    mesh.userData.room = room;
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
    this.meshes.push(mesh);
  }

  private paint(): void {
    const g = this.g;
    this.painted = this.t;
    g.save();
    g.fillStyle = '#06121a';
    g.fillRect(0, 0, PX.w, PX.h);
    // the new message comes up from under the old one's place
    const k = calm() ? 1 : Math.min(1, this.t / SWAP_S);
    g.globalAlpha = k;
    g.translate(0, (1 - k) ** 3 * 46);
    this.slides[this.at]!.draw(g, this.t);
    g.restore();
    this.face.needsUpdate = true;
  }

  private write(games: number): Slide[] {
    const two = (big: string, small: string, color: string, size = 104): Slide => ({
      draw(g) {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        g.fillStyle = color;
        g.fillText(big, PX.w / 2, 82);
        g.font = '700 31px Figtree, system-ui, sans-serif';
        g.fillStyle = '#d5dee8';
        g.fillText(small, PX.w / 2, 164);
      },
    });
    const today: Slide = { draw: (g, t) => two(formatMoney(this.today), 'Paid to winners today', '#ffc53a').draw(g, t) };
    return [
      two(`${games} House Originals`, 'Take any desk to play', '#3ce07a', 92),
      two('99.00%', 'What every game here returns, at every bet', '#eef3f8', 124),
      { moving: true, draw: rocket },
      two('Crossing · Pump · Snakes', 'New, with Rock Paper Scissors', '#7cc4ff', 84),
      // (last: left out until something has been paid)
      today,
    ];
  }
}

/** Crash in small: the curve drawing itself across the screen, the rocket at its end. */
function rocket(g: CanvasRenderingContext2D, t: number): void {
  const k = Math.min(1, t / (HOLD_S - 0.6));
  const x0 = 34;
  const y0 = PX.h - 26;
  const x1 = x0 + 330 * k;
  const y = (x: number) => y0 - 150 * ((x - x0) / 330) ** 2.1;
  g.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x0, 24);
  g.lineTo(x0, y0);
  g.lineTo(x0 + 350, y0);
  g.stroke();
  const trace = () => {
    g.beginPath();
    g.moveTo(x0, y0);
    for (let x = x0; x < x1; x += 6) g.lineTo(x, y(x));
    g.lineTo(x1, y(x1));
  };
  trace();
  g.lineTo(x1, y0);
  g.closePath();
  const fill = g.createLinearGradient(0, y(x1), 0, y0);
  fill.addColorStop(0, 'rgba(255, 176, 46, 0.4)');
  fill.addColorStop(1, 'rgba(255, 176, 46, 0.02)');
  g.fillStyle = fill;
  g.fill();
  trace();
  g.strokeStyle = '#ffb02e';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.stroke();
  g.save();
  g.translate(x1, y(x1));
  g.rotate(-Math.atan2(y(x1 - 4) - y(x1), 4) + Math.PI / 2);
  g.fillStyle = '#eef3f8';
  g.beginPath();
  g.moveTo(0, -24);
  g.quadraticCurveTo(12, -8, 9, 14);
  g.lineTo(-9, 14);
  g.quadraticCurveTo(-12, -8, 0, -24);
  g.fill();
  g.fillStyle = '#ff4f4f';
  g.beginPath();
  g.moveTo(9, 2);
  g.lineTo(18, 18);
  g.lineTo(9, 14);
  g.moveTo(-9, 2);
  g.lineTo(-18, 18);
  g.lineTo(-9, 14);
  g.fill();
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('Crash', 545, 82);
  g.font = '700 29px Figtree, system-ui, sans-serif';
  g.fillStyle = '#d5dee8';
  g.fillText('One rocket, everyone aboard', 512, 160, 330);
}

/** Pictures side by side on one texture that wraps round. */
function strip(row: CanvasImageSource[], w: number, anisotropy: number): THREE.Texture {
  const h = (w * 320) / 512;
  const c = document.createElement('canvas');
  c.width = w * row.length;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#05080b';
  g.fillRect(0, 0, c.width, h);
  const edge = w * 0.012;
  row.forEach((p, i) => g.drawImage(p, i * w + edge, 0, w - edge * 2, h));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Four faces looking out, each showing the whole picture. */
function fourFaces(w: number, h: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const d = w / 2 + 0.056;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const lx = (x * w) / 2;
      pos.push(lx * c + d * s, (y * h) / 2, -lx * s + d * c);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
    const o = f * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
