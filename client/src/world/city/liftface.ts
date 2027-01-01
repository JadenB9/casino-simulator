// 2.2: what moves in an elevator, shared by every car (bank.ts, and the casino's entrance.ts): the
// frosted glass in its doors, with the light of the floors gliding by behind it; the display over
// the doors inside, counting; and the plates with the floors' buttons. Only one zone's cars are
// ever drawn, so one glass and one display serve them all.

import * as THREE from 'three';
import { FLOORS, floorOf, levelLabel } from '../../../../shared/src/lifts.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import { calmUniform } from '../../app/comfort.ts';
import { FAST, STOREY } from './travel.ts';

/** The light of each floor's hall, as it comes through frosted glass. */
const HALL: Record<ZoneId, string> = {
  casino: '#ffcf96',
  ground: '#ffe4c4',
  roof: '#ffb58e',
  home: '#ffdcb4',
  pool: '#8fd6ec',
  golf: '#c8f0a8',
  lanes: '#c3a4ff',
  karts: '#ffbe84',
};

const U = {
  /** How far up the shaft the car is from a floor (m), and how fast it goes (0-1). */
  uRise: { value: 0 },
  uPace: { value: 0 },
  uHall: { value: new THREE.Color(HALL.casino) },
};

/** The glass shows this: where the car is in the shaft, how fast it goes, the halls' light. */
export function glassAt(rise: number, v: number, from: ZoneId, to: ZoneId, k: number): void {
  U.uRise.value = rise;
  U.uPace.value = v / FAST;
  U.uHall.value.set(HALL[from]).lerp(_c.set(HALL[to]), Math.min(1, Math.max(0, k)));
}
const _c = new THREE.Color();

let glass: THREE.MeshBasicMaterial | null = null;
/** Frosted, reeded glass in a bronze rim. Its colour attribute: r 1 on the car's side; g 1 on the rim. */
export function glassMaterial(): THREE.MeshBasicMaterial {
  if (glass) return glass;
  const m = new THREE.MeshBasicMaterial();
  m.name = 'lift-glass';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uCalm: calmUniform });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGlass;\nvarying vec3 vGlass;\nvarying vec2 vPane;\nvarying float vHigh;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlass = aGlass;\nvPane = uv;\nvHigh = aGlass.z;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlass;\nvarying vec2 vPane;\nvarying float vHigh;\nuniform float uRise;\nuniform float uPace;\nuniform float uCalm;\nuniform vec3 uHall;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `{
          if ( vGlass.g > 0.5 ) diffuseColor.rgb = mix( vec3( 0.16, 0.14, 0.12 ), vec3( 0.34, 0.3, 0.25 ), vPane.y );
          else {
            // the reeds: each bends the light its own way, so what goes by is a little out of step
            float reed = fract( vPane.x * 9.0 );
            float id = floor( vPane.x * 9.0 );
            float lens = 0.5 + 0.5 * cos( ( reed - 0.5 ) * 6.2832 );
            float y = vHigh + uRise + ( reed - 0.5 ) * 0.03 * sin( id * 2.4 );
            float soft = 0.06 + 0.42 * uPace;
            // (how far from the middle of a hall's light: dark only where the slab between two floors is)
            float at = abs( mod( y - 1.4 + ${(STOREY / 2).toFixed(1)}, ${STOREY.toFixed(1)} ) - ${(STOREY / 2).toFixed(1)} );
            float lit = 1.0 - smoothstep( 1.28 - soft, 1.34 + soft, at );
            // some floors are busier than others
            float n = floor( ( y + 0.4 ) / ${STOREY.toFixed(1)} );
            lit *= mix( 1.0, 0.72 + 0.28 * fract( sin( n * 12.9898 ) * 43758.5453 ), min( 1.0, uPace * 3.0 ) );
            // (Reduce flashing: the floors go by as no more than a shade)
            lit = mix( lit, 0.72 + 0.12 * lit, uCalm * min( 1.0, uPace * 4.0 ) );
            vec3 inside = uHall * ( 0.07 + 0.78 * lit ) * ( 0.74 + 0.34 * lens );
            // from the hall: the car's own lamp, steady
            vec3 outside = vec3( 1.0, 0.9, 0.76 ) * ( 0.34 + 0.34 * vPane.y ) * ( 0.74 + 0.34 * lens );
            vec2 e = min( vPane, 1.0 - vPane );
            float edge = smoothstep( 0.0, 0.1, e.x ) * smoothstep( 0.0, 0.018, e.y );
            diffuseColor.rgb = mix( outside, inside, vGlass.r ) * mix( 0.45, 1.0, edge );
          }
        }`,
      );
  };
  return (glass = m);
}

/**
 * A pane (w by h, its foot `y` up) with a rim round it, on one face or both of a door `deep` thick
 * whose middle is at z 0. The car is on the -z side; `faces` says which to make, `floor` where the
 * floor is from the geometry's own zero.
 */
export function paneGeometry(w: number, h: number, y: number, deep: number, faces: 'both' | 'car' = 'both', floor = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const tag: number[] = [];
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, s: 1 | -1, rim: boolean) => {
    const P: [number, number][] = s > 0 ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : [[x1, y0], [x0, y0], [x0, y1], [x1, y1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [a, b] = P[i]!;
      pos.push(a, b, z);
      nor.push(0, 0, s);
      uv.push((a - x0) / (x1 - x0), (b - y0) / (y1 - y0));
      tag.push(s < 0 ? 1 : 0, rim ? 1 : 0, b - floor);
    }
  };
  const r = 0.014;
  for (const s of faces === 'both' ? ([1, -1] as const) : ([-1] as const)) {
    const z = s * (deep / 2 + 0.003);
    const zr = s * (deep / 2 + 0.007);
    quad(-w / 2, w / 2, y, y + h, z, s, false);
    quad(-w / 2 - r, -w / 2, y - r, y + h + r, zr, s, true);
    quad(w / 2, w / 2 + r, y - r, y + h + r, zr, s, true);
    quad(-w / 2, w / 2, y - r, y, zr, s, true);
    quad(-w / 2, w / 2, y + h, y + h + r, zr, s, true);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aGlass', new THREE.Float32BufferAttribute(tag, 3));
  return g;
}

// --- the display over the doors, inside ------------------------------------------------------------

const DW = 384;
const DH = 112;
/** Its shape (wide by high). */
export const LIVE_RATIO = DW / DH;

class Live {
  readonly material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(1.25) });
  /** Made with the first thing shown (the unit tests build cars with nothing to draw on). */
  private face: { pen: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null = null;
  private was = '';

  constructor() {
    this.material.name = 'lift-live';
  }

  private open(): { pen: CanvasRenderingContext2D; tex: THREE.CanvasTexture } {
    const c = document.createElement('canvas');
    c.width = DW;
    c.height = DH;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.material.map = tex;
    this.material.needsUpdate = true;
    void document.fonts?.ready.then(() => {
      const w = this.was;
      this.was = '';
      if (w) this.show(...(JSON.parse(w) as [string, string, number]));
    });
    return { pen: c.getContext('2d')!, tex };
  }

  /** The floor, its name, and which way the car goes (0 standing). */
  show(big: string, name: string, dir: number): void {
    const key = JSON.stringify([big, name, dir]);
    if (key === this.was) return;
    this.was = key;
    const { pen: g, tex } = (this.face ??= this.open());
    g.fillStyle = '#050a16';
    g.fillRect(0, 0, DW, DH);
    g.strokeStyle = '#21365c';
    g.lineWidth = 6;
    g.strokeRect(3, 3, DW - 6, DH - 6);
    g.textBaseline = 'middle';
    g.fillStyle = '#eaf4ff';
    g.textAlign = 'center';
    g.font = '700 84px "Barlow Condensed", Rubik, Arial, sans-serif';
    g.fillText(big, 112, DH / 2 + 5);
    if (dir) {
      g.fillStyle = '#4ea6ff';
      g.beginPath();
      const s = dir > 0 ? -1 : 1;
      g.moveTo(20, DH / 2 - s * 15);
      g.lineTo(58, DH / 2 - s * 15);
      g.lineTo(39, DH / 2 + s * 19);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#9ec4ea';
    g.textAlign = 'left';
    g.font = '600 36px "Barlow Condensed", Rubik, Arial, sans-serif';
    g.fillText(name, 172, DH / 2 + 3, DW - 190);
    tex.needsUpdate = true;
  }
}
let live: Live | null = null;
export const liveDisplay = (): Live => (live ??= new Live());

/** The display as it stands at a floor. */
export function displayAt(zone: ZoneId, floor?: number): void {
  const f = floorOf(zone);
  // (2.2: in the apartments, whose floor it is by its number)
  liveDisplay().show(floor === undefined ? f.key : String(floor), f.name, 0);
}
/** … and on the way to one. */
export function displayGoing(level: number, to: ZoneId, dir: number, apartments = false): void {
  liveDisplay().show(apartments ? String(level) : levelLabel(level), floorOf(to).name, dir);
}

// --- the plate with the buttons, and the sign over the doors outside ----------------------------------

const W = 512;
/** The plate takes this much of the canvas's width (all its height), the sign this much of its height. */
export const PLATE = { u: 0.4, wide: 0.2, high: 0.5 } as const;
export const SIGN = { u: 0.42, v: 0.79, wide: 0.56, high: 0.2 } as const;

const plates = new Map<ZoneId, { tex: THREE.CanvasTexture; draw(lit: ZoneId | null): void }>();

/** A zone's canvas: on the left the car's plate of buttons, top right the sign over its doors. */
export function panelTexture(zone: ZoneId): THREE.CanvasTexture {
  const had = plates.get(zone);
  if (had) return had.tex;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const here = floorOf(zone);
  const draw = (lit: ZoneId | null) => {
    g.clearRect(0, 0, W, W);
    g.fillStyle = '#050a16';
    g.fillRect(0, 0, W, W);
    // the plate: brushed steel, a button to a floor, top to bottom as the floors are
    const pw = W * PLATE.u;
    g.fillStyle = '#9a9ca2';
    g.fillRect(0, 0, pw, W);
    for (let y = 0; y < W; y += 2) {
      g.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)';
      g.fillRect(0, y, pw, 1);
    }
    g.strokeStyle = '#5a5c62';
    g.lineWidth = 5;
    g.strokeRect(2.5, 2.5, pw - 5, W - 5);
    g.textBaseline = 'middle';
    const row = (W - 40) / FLOORS.length;
    FLOORS.forEach((f, i) => {
      const y = 20 + row * (i + 0.5);
      const on = f.zone === zone || f.zone === lit;
      g.beginPath();
      g.arc(44, y, 21, 0, Math.PI * 2);
      g.fillStyle = f.zone === lit ? '#dff0ff' : '#23262c';
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = on ? '#4ea6ff' : '#d2d4d8';
      g.stroke();
      g.textAlign = 'center';
      g.fillStyle = f.zone === lit ? '#0d2b55' : '#f0f2f5';
      g.font = '700 27px "Barlow Condensed", Arial, sans-serif';
      g.fillText(f.key, 44, y + 2);
      g.textAlign = 'left';
      g.fillStyle = '#26282d';
      g.font = '600 24px "Barlow Condensed", Arial, sans-serif';
      g.fillText(f.name, 76, y + 1, pw - 86);
    });
    // the sign over the doors: the floor's letter between the arrows that have somewhere to go
    const sx = W * SIGN.u;
    const sw = W - sx;
    const sh = W * (1 - SIGN.v);
    g.fillStyle = '#050a16';
    g.fillRect(sx, 0, sw, sh);
    g.strokeStyle = '#2b426b';
    g.lineWidth = 5;
    g.strokeRect(sx + 2.5, 2.5, sw - 5, sh - 5);
    g.fillStyle = '#eaf4ff';
    g.textAlign = 'center';
    g.font = '700 84px "Barlow Condensed", Arial, sans-serif';
    g.fillText(here.key, sx + sw / 2, sh / 2 + 5);
    const arrow = (x: number, up: boolean, on: boolean) => {
      g.fillStyle = on ? '#4ea6ff' : '#14233e';
      const s = up ? -1 : 1;
      g.beginPath();
      g.moveTo(x - 20, sh / 2 - s * 14);
      g.lineTo(x + 20, sh / 2 - s * 14);
      g.lineTo(x, sh / 2 + s * 18);
      g.closePath();
      g.fill();
    };
    arrow(sx + 48, true, zone !== FLOORS[0]!.zone);
    arrow(sx + sw - 48, false, zone !== FLOORS.at(-1)!.zone);
    tex.needsUpdate = true;
  };
  draw(null);
  plates.set(zone, { tex, draw });
  void document.fonts?.ready.then(() => draw(null));
  return tex;
}

/** The button pressed in a zone's cars lights (null: none). */
export function pressed(zone: ZoneId, to: ZoneId | null): void {
  plates.get(zone)?.draw(to);
}
