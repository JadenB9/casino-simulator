// 2.2.1: the shooting range in Ace Arms: a ringed paper target to a lane, holes where the shots went,
// ten shots to a sheet and a score for it. (The targets were blank boards that flipped back.) Only
// for fun and only on your screen: the floor decides what a shot hits anywhere else.

import * as THREE from 'three';
import { RANGE, STORES } from '../../../../shared/src/stores.ts';

/** The paper's size (m), its middle's height, and how wide each ring is. */
const PAPER = { w: 0.7, h: 1.02, y: 1.45, x: RANGE.x1 - 0.55 } as const;
const RING = 0.032;
/** Shots to a sheet. */
export const SHEET_SHOTS = 10;
const PX = 460; // px a metre
const W = Math.round(PAPER.w * PX);
const H = Math.round(PAPER.h * PX);
/** How long a full sheet stays up to be read, and how long the next takes to come (s). */
const READ_S = 2.2;
const SWAP_S = 0.5;
const BEST_KEY = 'casino.range.best';

/** What a hole this far from the middle scores (m): 10 in the bull, one less a ring out, 0 off the rings. */
export function ringScore(d: number): number {
  return Math.max(0, 10 - Math.floor(d / RING));
}

interface Lane {
  z: number;
  mesh: THREE.Mesh;
  pen: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  shots: number[];
  /** Seconds since the sheet was full (null: it isn't), and how far it shakes from the last hit. */
  full: number | null;
  shake: number;
}

export interface RangeShot {
  lane: number;
  score: number;
  shots: number;
  total: number;
  /** With the sheet's last shot: whether it's your best yet, and the best before or now. */
  done: { best: number; isBest: boolean } | null;
}

export class ShootingRange {
  readonly group = new THREE.Group();
  private readonly lanes: Lane[] = [];
  private readonly beam: THREE.Mesh;

  constructor() {
    this.group.name = 'range';
    const geo = new THREE.BoxGeometry(0.012, PAPER.h, PAPER.w);
    // (the picture on the side that faces the shelf, -x; the other sides take the paper's blank corner)
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) if (Math.floor(i / 4) !== 1) uv.setXY(i, 0.01, 0.99);
    for (const z of RANGE.lanes) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const pen = c.getContext('2d')!;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.34 }));
      mesh.position.set(PAPER.x, PAPER.y, z);
      mesh.name = 'range-target';
      this.group.add(mesh);
      const lane: Lane = { z, mesh, pen, tex, shots: [], full: null, shake: 0 };
      this.blank(lane);
      this.lanes.push(lane);
    }
    this.beam = this.numbers();
    this.group.add(this.beam);
  }

  /** The lanes' numbers, on the beam over the shelf (city/stores.ts). */
  private numbers(): THREE.Mesh {
    const R = STORES.guns.room;
    const wide = R.z1 - R.z0;
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 88;
    const g = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const draw = () => {
      g.fillStyle = '#0e0d0e';
      g.fillRect(0, 0, c.width, c.height);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 66px "Barlow Condensed", Arial, sans-serif';
      RANGE.lanes.forEach((z, i) => {
        // (seen from the shop, looking +x: larger z is to the right)
        const x = ((z - R.z0) / wide) * c.width;
        g.fillStyle = '#f4ede0';
        g.fillText(`LANE ${i + 1}`, x, c.height / 2 + 4);
      });
      tex.needsUpdate = true;
    };
    draw();
    void document.fonts?.ready.then(draw);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, 0.4), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.y = -Math.PI / 2;
    m.position.set(RANGE.wall - 0.056, 3.08, (R.z0 + R.z1) / 2);
    m.name = 'range-lanes';
    return m;
  }

  /** A fresh sheet: cream paper, the rings, their numbers. */
  private blank(l: Lane): void {
    const g = l.pen;
    g.fillStyle = '#efe7d4';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b9ae95';
    g.lineWidth = 2;
    g.strokeRect(9, 9, W - 18, H - 18);
    const x = W / 2;
    const y = H / 2;
    const r = RING * PX;
    for (let n = 1; n <= 10; n++) {
      const black = n >= 6;
      g.beginPath();
      g.arc(x, y, r * (11 - n), 0, Math.PI * 2);
      g.fillStyle = n === 10 ? '#c8281e' : black ? '#1c1a19' : '#efe7d4';
      g.fill();
      g.strokeStyle = black ? '#d8d0bd' : '#3a3633';
      g.lineWidth = 1.4;
      g.stroke();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 12px Arial, sans-serif';
    for (let n = 1; n <= 9; n++) {
      g.fillStyle = n >= 6 ? '#efe7d4' : '#3a3633';
      const d = r * (10.5 - n);
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) g.fillText(String(n), x + sx * d, y + sy * d + 1);
    }
    g.fillStyle = '#3a3633';
    g.font = '700 24px "Barlow Condensed", Arial, sans-serif';
    g.fillText('ACE ARMS', x, 34);
    l.tex.needsUpdate = true;
  }

  private hole(l: Lane, dz: number, dy: number): void {
    const g = l.pen;
    // (from the shelf, looking +x, larger z is to the right)
    const x = W / 2 + dz * PX;
    const y = H / 2 - dy * PX;
    g.fillStyle = 'rgba(240, 232, 214, 0.9)';
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const k = 5.4 + Math.random() * 2.4;
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#0a0909';
    g.beginPath();
    g.arc(x, y, 4.3, 0, Math.PI * 2);
    g.fill();
    l.tex.needsUpdate = true;
  }

  /**
   * A shot along `dir` from `eye` (where the sights point, so the hole is where you aimed), `spread`
   * metres of wander at the paper. Null when it meets no sheet.
   */
  shoot(eye: THREE.Vector3, dir: THREE.Vector3, spread: number): RangeShot | null {
    const s = STORES.guns.room;
    if (eye.x < s.x0 || eye.x > PAPER.x || eye.z < s.z0 || eye.z > s.z1 || dir.x < 0.2) return null;
    const t = (PAPER.x - eye.x) / dir.x;
    const a = Math.random() * Math.PI * 2;
    const k = Math.sqrt(Math.random()) * spread;
    const y = eye.y + dir.y * t + Math.sin(a) * k;
    const z = eye.z + dir.z * t + Math.cos(a) * k;
    const i = this.lanes.findIndex((l) => Math.abs(z - l.z) < PAPER.w / 2 && Math.abs(y - PAPER.y) < PAPER.h / 2);
    const l = this.lanes[i];
    if (!l || l.full !== null) return null;
    const dz = z - l.z;
    const dy = y - PAPER.y;
    this.hole(l, dz, dy);
    l.shake = 1;
    const score = ringScore(Math.hypot(dz, dy));
    l.shots.push(score);
    const total = l.shots.reduce((n, v) => n + v, 0);
    let done: RangeShot['done'] = null;
    if (l.shots.length >= SHEET_SHOTS) {
      l.full = 0;
      const was = this.best();
      if (total > was) this.keep(total);
      done = { best: Math.max(was, total), isBest: total > was };
    }
    return { lane: i + 1, score, shots: l.shots.length, total, done };
  }

  private best(): number {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch {
      return 0;
    }
  }

  private keep(n: number): void {
    try {
      localStorage.setItem(BEST_KEY, String(n));
    } catch {
      // (nowhere to keep it: it's a best for today)
    }
  }

  update(dt: number, seen: boolean): void {
    if (this.group.visible !== seen) this.group.visible = seen;
    if (!seen) return;
    for (const l of this.lanes) {
      l.shake = Math.max(0, l.shake - dt * 4);
      let tilt = Math.sin(l.shake * 18) * 0.05 * l.shake;
      if (l.full !== null) {
        const was = l.full;
        l.full += dt;
        // turned up out of sight, a fresh one in its place, and down again
        const k = (l.full - READ_S) / SWAP_S;
        if (k > 0) tilt -= Math.sin(Math.min(1, k / 2) * Math.PI) * 1.5;
        if (was - READ_S < SWAP_S && l.full - READ_S >= SWAP_S) {
          l.shots = [];
          this.blank(l);
        }
        if (k >= 2) l.full = null;
      }
      l.mesh.rotation.z = tilt;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of [...this.lanes.map((l) => l.mesh), this.beam]) {
      m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  }
}
