// 2.1: the floor's clocks tell the real time: the longcase clock in the lounge yours, the four over
// the cashier's windows Las Vegas, New York, London and Tokyo. A room's dials and hands are two draws.

import * as THREE from 'three';
import type { Quality } from '../render/engine3d.ts';
import type { FloorPlan } from './layout.ts';

/** The longcase clock's dial in its own model (scripts/furniture/decor.mjs): how high, how far out, how wide. */
const LONGCASE = { y: 1.715, out: 0.174, r: 0.17 };
/** A dial's hands: length and width as parts of its radius. */
const HANDS = [
  { long: 0.52, wide: 0.075 },
  { long: 0.8, wide: 0.05 },
] as const;

interface Dial {
  room: string;
  at: THREE.Matrix4;
  r: number;
  zone?: string;
  roman: boolean;
}

/** Hours and minutes past midnight at a place (an IANA zone), or here. */
export function timeAt(now: Date, zone?: string): [hours: number, minutes: number] {
  if (!zone) return [now.getHours(), now.getMinutes() + now.getSeconds() / 60];
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const of = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return [of('hour') % 24, of('minute') + now.getSeconds() / 60];
}

/** The hour hand's and the minute hand's angles, clockwise from twelve. */
export function handAngles(hours: number, minutes: number): [number, number] {
  return [((hours % 12) + minutes / 60) * (Math.PI / 6), minutes * (Math.PI / 30)];
}

export class Clocks {
  readonly meshes: THREE.Mesh[] = [];
  private readonly sets: { room: string; dials: Dial[]; hands: THREE.InstancedMesh }[] = [];
  private readonly face: THREE.Texture;
  private shown = -1;

  constructor(plan: FloorPlan, quality: Quality, anisotropy: number) {
    const dials: Dial[] = [];
    const facing = (x: number, y: number, z: number, ry: number, out: number) => new THREE.Matrix4().makeRotationY(ry).setPosition(x + Math.sin(ry) * out, y, z + Math.cos(ry) * out);
    for (const d of plan.dressing) if (d.kind === 'clock') dials.push({ room: d.room, at: facing(d.x, d.y, d.z, d.ry, 0.048), r: d.r, zone: d.zone, roman: false });
    for (const f of plan.furniture) if (f.kind === 'longcase') dials.push({ room: f.room, at: facing(f.x, LONGCASE.y, f.z, f.yaw, LONGCASE.out), r: LONGCASE.r, roman: true });

    this.face = new THREE.CanvasTexture(drawDials(quality === 'high' ? 256 : 128));
    this.face.colorSpace = THREE.SRGBColorSpace;
    this.face.anisotropy = anisotropy;
    const paint = new THREE.MeshLambertMaterial({ map: this.face });
    const black = new THREE.MeshLambertMaterial({ color: '#15110f' });
    const hand = new THREE.PlaneGeometry(1, 1).translate(0, 0.5 - 0.12, 0);
    for (const room of new Set(dials.map((d) => d.room))) {
      const own = dials.filter((d) => d.room === room);
      const mesh = new THREE.Mesh(merged(own), paint);
      const hands = new THREE.InstancedMesh(hand, black, own.length * HANDS.length);
      hands.frustumCulled = false;
      for (const m of [mesh, hands]) {
        m.name = `clocks-${room}`;
        m.userData.room = room;
        m.matrixAutoUpdate = false;
        this.meshes.push(m);
      }
      this.sets.push({ room, dials: own, hands });
    }
  }

  /** Every frame: the hands move on a few times a minute, in the rooms you can see. */
  update(visible: ReadonlySet<string>, now = Date.now()): void {
    const tick = Math.floor(now / 5000);
    if (tick === this.shown) return;
    this.shown = tick;
    const date = new Date(now);
    const m = new THREE.Matrix4();
    const own = new THREE.Matrix4();
    const size = new THREE.Vector3();
    for (const s of this.sets) {
      // (a room you come back to is right again within five seconds)
      if (!visible.has(s.room) && s.hands.userData.set) continue;
      s.hands.userData.set = true;
      s.dials.forEach((d, i) => {
        handAngles(...timeAt(date, d.zone)).forEach((a, k) => {
          const h = HANDS[k]!;
          own.makeRotationZ(-a).scale(size.set(d.r * h.wide, d.r * h.long, 1)).setPosition(0, 0, 0.003 + k * 0.003);
          s.hands.setMatrixAt(i * HANDS.length + k, m.multiplyMatrices(d.at, own));
        });
      });
      s.hands.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const m of this.meshes) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.face.dispose();
  }
}

/** A room's dials as one geometry: each a disc on its half of the sheet. */
function merged(dials: readonly Dial[]): THREE.BufferGeometry {
  const N = 40;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const v = new THREE.Vector3();
  for (const d of dials) {
    const n = new THREE.Vector3(0, 0, 1).transformDirection(d.at);
    const put = (x: number, y: number) => {
      v.set(x * d.r, y * d.r, 0).applyMatrix4(d.at).toArray(pos, pos.length);
      nor.push(n.x, n.y, n.z);
      uv.push((d.roman ? 0.5 : 0) + 0.25 + x * 0.246, 0.5 + y * 0.492);
    };
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
      put(0, 0);
      put(Math.cos(a), Math.sin(a));
      put(Math.cos(b), Math.sin(b));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Two dials side by side: a plain one with bars for its hours, and a longcase clock's with numerals. */
function drawDials(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size * 2;
  c.height = size;
  const g = c.getContext('2d')!;
  const R = size / 2;
  for (const roman of [false, true]) {
    g.save();
    g.translate(roman ? size + R : R, R);
    g.fillStyle = roman ? '#efe4c8' : '#f2eee4';
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = g.strokeStyle = '#1b1613';
    if (roman) {
      g.lineWidth = R * 0.012;
      for (const r of [0.97, 0.88, 0.58]) {
        g.beginPath();
        g.arc(0, 0, R * r, 0, Math.PI * 2);
        g.stroke();
      }
    }
    for (let i = 0; i < 60; i++) {
      g.save();
      g.rotate((i * Math.PI) / 30);
      const hour = i % 5 === 0;
      if (roman) g.fillRect(-R * 0.008, -R * 0.965, R * 0.016, R * (hour ? 0.085 : 0.05));
      else g.fillRect(-R * (hour ? 0.028 : 0.009), -R * 0.92, R * (hour ? 0.056 : 0.018), R * (hour ? (i % 15 === 0 ? 0.24 : 0.17) : 0.06));
      if (roman && hour) {
        g.font = `600 ${R * 0.24}px Cinzel, Georgia, serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i / 5]!, 0, -R * 0.725);
      }
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, R * 0.05, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  return c;
}
