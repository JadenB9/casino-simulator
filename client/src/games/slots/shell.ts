// What every slot cabinet is dressed in, whichever machine it is: the lacquered body with its shade,
// chrome moulding and a line of light up both front corners, the round chrome nose of the button deck
// with raised, lit buttons in chrome bezels, a framed window over the reels, and the lower door with
// its belly glass between a speaker and the bill validator, over a chrome coin tray.
//
// All of it goes into the four meshes a cabinet already had (body, trim, printed glass, light), so a
// machine costs the draw calls it always did. The shade under the deck and the blacks among the
// chrome are colours a corner; the pictures (speaker cloth, validator) are in the machine's atlas.
//
// Designed from a picture made with Z-Image-Turbo (Tongyi-MAI, Apache 2.0); drawn here by hand.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Quality } from '../../render/engine3d.ts';
import { ATLAS_H, ATLAS_W, REGIONS, type Rect } from './glass.ts';

type ZY = [z: number, y: number];

/** What the shell needs to know of a cabinet: a part of both kinds of layout (cabinet.ts, skin.ts). */
export interface ShellLayout {
  width: number;
  profile: ZY[];
  bevel: number;
  plate: { w: number; h: number; cy: number; zBack: number; depth: number };
  window: { w: number; h: number; cy: number };
  meters: { w: number; h: number; cy: number };
  pay: { bottom: ZY; top: ZY; w: number; h: number };
  belly: { w: number; h: number; cy: number; z: number };
  deck: { front: ZY; back: ZY; xs: number[]; bw: number; bh: number };
  top: number;
  candle: [x: number, y: number, z: number];
  lever: boolean;
}

export interface Shell {
  body: THREE.BufferGeometry[];
  trim: THREE.BufferGeometry[];
  printed: THREE.BufferGeometry[];
  leds: THREE.BufferGeometry;
}

/** How dark the black parts among the chrome are (a colour over the trim's own). */
const BLACK = 0.035;

// ---------------------------------------------------------------------------------------------
// geometry helpers

export const M = () => new THREE.Matrix4();
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  M().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

export function roundedRect(path: THREE.Path, x: number, y: number, w: number, h: number, r: number): void {
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
}

/** A slab extruded toward +z from zBack, with optional holes. */
export function slab(outline: THREE.Shape, depth: number, bevel: number, zBack: number, curveSegments = 8, bevelSegments = 2): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(outline, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments, curveSegments });
  g.translate(0, 0, zBack + bevel);
  return g;
}

/** A side profile (z, y) extruded across the cabinet, centred, its edges eased. */
export function extrudeProfile(points: ZY[], width: number, bevel: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = width - 2 * bevel;
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 4 });
  // shape x is world z; the extrusion runs along world x, centred
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, 0);
  return g;
}

/** Point every uv of a flat (x, y) shape into an atlas rectangle, by position within its bounds. */
export function uvFromBounds(g: THREE.BufferGeometry, rect: Rect): void {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - b.min.x) / (b.max.x - b.min.x);
    const v = (pos.getY(i) - b.min.y) / (b.max.y - b.min.y);
    uv.setXY(i, (rect.x + u * rect.w) / ATLAS_W, 1 - (rect.y + (1 - v) * rect.h) / ATLAS_H);
  }
}

/** A flat printed panel of size w x h, its uvs covering `rect` of the atlas. */
export function panel(w: number, h: number, rect: Rect, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
  uvFromBounds(g, rect);
  g.applyMatrix4(m);
  return g;
}

export function solid(g: THREE.BufferGeometry, rect: Rect): THREE.BufferGeometry {
  const uv = g.getAttribute('uv');
  const u = (rect.x + rect.w / 2) / ATLAS_W;
  const v = 1 - (rect.y + rect.h / 2) / ATLAS_H;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u, v);
  return g;
}

export function box(w: number, h: number, d: number, m: THREE.Matrix4): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).toNonIndexed().applyMatrix4(m);
}

export function cyl(r: number, h: number, m: THREE.Matrix4, seg = 20): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r, r, h, seg).toNonIndexed().applyMatrix4(m);
}

/** A thin frame of four bars around a w x h panel. */
export function frame(w: number, h: number, t: number, d: number, m: THREE.Matrix4): THREE.BufferGeometry[] {
  return [
    box(w + 2 * t, t, d, M().multiplyMatrices(m, at(0, h / 2 + t / 2, 0))),
    box(w + 2 * t, t, d, M().multiplyMatrices(m, at(0, -h / 2 - t / 2, 0))),
    box(t, h, d, M().multiplyMatrices(m, at(w / 2 + t / 2, 0, 0))),
    box(t, h, d, M().multiplyMatrices(m, at(-w / 2 - t / 2, 0, 0))),
  ];
}

/** Every part coloured: a grey (or a colour) a corner from where it is and which way it faces. */
export function shaded(g: THREE.BufferGeometry, f: number | ((p: THREE.Vector3, n: THREE.Vector3) => number)): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const out = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const k = typeof f === 'number' ? f : f(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i));
    out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** One geometry of many, unindexed. Where any of them has colours the rest are plain white. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const coloured = parts.some((p) => p.getAttribute('color'));
  // every part must carry the same attributes, unindexed
  const clean = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') g.deleteAttribute(name);
    if (coloured && !g.getAttribute('color')) shaded(g, 1);
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(clean, false);
  if (!merged) throw new Error('slot cabinet: geometry merge failed');
  return merged;
}

/** A closed section ([across, out]) swept along a path that lies in one plane, whose side is `side`. */
function sweep(path: THREE.Vector3[], side: THREE.Vector3, section: [number, number][], closed = false): THREE.BufferGeometry {
  const n = path.length;
  const m = section.length;
  const rings = path.map((p, i) => {
    const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!;
    const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const t1 = i === 0 && !closed ? b.clone().sub(p) : p.clone().sub(a);
    const t2 = i === n - 1 && !closed ? t1.clone() : b.clone().sub(p);
    t1.normalize();
    t2.normalize();
    const o1 = new THREE.Vector3().crossVectors(side, t1);
    const o2 = new THREE.Vector3().crossVectors(side, t2);
    // mitred: out along the corner's middle, further the sharper it is
    const out = o1.clone().add(o2).normalize();
    out.multiplyScalar(1 / Math.max(0.5, out.dot(o1)));
    return section.map(([x, y]) => p.clone().addScaledVector(side, x).addScaledVector(out, y));
  });
  const pos: number[] = [];
  const nor: number[] = [];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const nn = e1.subVectors(c, a).clone().cross(e2.subVectors(d, b)).normalize();
    for (const v of [a, b, c, a, c, d]) {
      pos.push(v.x, v.y, v.z);
      nor.push(nn.x, nn.y, nn.z);
    }
  };
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < m; k++) face(rings[i]![k]!, rings[(i + 1) % n]![k]!, rings[(i + 1) % n]![(k + 1) % m]!, rings[i]![(k + 1) % m]!);
  if (!closed) {
    for (const [r, flip] of [[rings[0]!, true], [rings[n - 1]!, false]] as const) for (let k = 1; k + 1 < m; k++) face(r[0]!, r[flip ? k + 1 : k]!, r[flip ? k : k + 1]!, r[flip ? k : k + 1]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}

/** A moulding's section: `w` across, `h` proud, its front corners eased (`round`) or square. */
const strip = (w: number, h: number, round: boolean): [number, number][] =>
  round
    ? [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.55], [w * 0.28, h], [-w * 0.28, h], [-w / 2, h * 0.55]]
    : [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];

/** A turned part (profile [radius, along]), its axis along x. */
const turnedX = (profile: [number, number][], seg: number, m: THREE.Matrix4) =>
  new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg).toNonIndexed().rotateZ(-Math.PI / 2).applyMatrix4(m);

/** Chrome's banded look a corner: bright above, a dark line where it turns under. */
const chrome = (_p: THREE.Vector3, n: THREE.Vector3) => 0.62 + 0.38 * THREE.MathUtils.smoothstep(n.y, -0.75, 0.55);

// ---------------------------------------------------------------------------------------------
// where things sit

/** The pay glass plane: centred on the top box face, leaning back with it. */
export function payMatrix(l: Pick<ShellLayout, 'pay'>, lift: number): THREE.Matrix4 {
  const [z0, y0] = l.pay.bottom;
  const [z1, y1] = l.pay.top;
  const tilt = Math.atan2(z0 - z1, y1 - y0);
  return at(0, (y0 + y1) / 2 + Math.sin(tilt) * lift, (z0 + z1) / 2 + Math.cos(tilt) * lift, -tilt);
}

/** The button deck's slope at x, `lift` off it. */
export function deckMatrix(l: Pick<ShellLayout, 'deck'>, x: number, lift: number): THREE.Matrix4 {
  const [z0, y0] = l.deck.front;
  const [z1, y1] = l.deck.back;
  const slope = Math.atan2(y1 - y0, z0 - z1);
  return at(x, (y0 + y1) / 2 + Math.cos(slope) * lift, (z0 + z1) / 2 + Math.sin(slope) * lift, -(Math.PI / 2 - slope));
}

/** The belly glass as it hangs in the lower door: its own shape, smaller, over the coin tray. */
function bellyOf(l: ShellLayout): { w: number; h: number; cy: number; z: number } {
  const w = l.width - 0.22;
  const h = (w * l.belly.h) / l.belly.w;
  const top = l.belly.cy + l.belly.h / 2 - 0.006;
  return { w, h, cy: top - h / 2, z: l.belly.z + l.bevel };
}

/** How open to the room's light a point on the cabinet is: dark under the deck and at the foot. */
function openness(l: ShellLayout) {
  const under = l.deck.front[1] - 0.02;
  const face = l.belly.z + l.bevel;
  return (p: THREE.Vector3, n: THREE.Vector3): number => {
    let k = 1;
    // under the deck's overhang, darkest up in the corner
    if (p.y < under + 0.001 && p.z < l.deck.front[0] - 0.01) k *= 1 - 0.66 * THREE.MathUtils.smoothstep(p.y, under - 0.34, under) * (Math.abs(n.x) > 0.8 ? 0 : 1);
    // the foot
    k *= 0.5 + 0.5 * THREE.MathUtils.smoothstep(p.y, 0, 0.2);
    // where the deck meets the plate, and the plate the pay glass's box
    if (p.y > under && p.y < l.deck.back[1] + 0.07 && Math.abs(n.x) < 0.8) k *= 1 - 0.4 * THREE.MathUtils.smoothstep(-p.z, -l.deck.back[0] - 0.05, -l.deck.back[0]);
    if (p.y > l.plate.cy && p.y < l.pay.bottom[1] - 0.01 && p.z > face - 0.05 && Math.abs(n.x) < 0.8) k *= 0.72;
    return k;
  };
}

/** The profile's front, from the kick to the top, `out` off the body's eased face. */
function frontPath(l: ShellLayout, x: number, out: number): THREE.Vector3[] {
  const pts = l.profile.filter(([z, y], i) => i > 1 && z > 0 && !(y < 0.09)).map(([z, y]) => new THREE.Vector3(x, y, z));
  const side = new THREE.Vector3(1, 0, 0);
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const t1 = (i ? p.clone().sub(a) : b.clone().sub(p)).normalize();
    const t2 = (i + 1 < pts.length ? b.clone().sub(p) : t1.clone()).normalize();
    const o1 = new THREE.Vector3().crossVectors(side, t1);
    const m = o1.clone().add(new THREE.Vector3().crossVectors(side, t2)).normalize();
    return p.clone().addScaledVector(m, out / Math.max(0.5, m.dot(o1)));
  });
}

/** The profile with its long runs cut into short ones, so the shade over them is smooth. */
function fine(points: ZY[], step: number): ZY[] {
  const out: ZY[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    out.push(a);
    // (the back and the foot are never seen)
    if (a[0] < 0 || b[0] < 0) return;
    const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
  return out;
}

// ---------------------------------------------------------------------------------------------

/**
 * The parts every cabinet shares. `glow` is the colour of its light lines, left and right. The
 * topper, and whatever else a machine has of its own, is added by its builder.
 */
export function shell(l: ShellLayout, quality: Quality, glow: [string, string]): Shell {
  const high = quality === 'high';
  const open = openness(l);
  const body: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const printed: THREE.BufferGeometry[] = [];
  const P = REGIONS;
  const half = l.width / 2;
  const metal = (g: THREE.BufferGeometry) => trim.push(shaded(g, chrome));
  const black = (g: THREE.BufferGeometry, k = BLACK) => trim.push(shaded(g, k));

  body.push(shaded(extrudeProfile(high ? fine(l.profile, 0.09) : fine(l.profile, 0.2), l.width, l.bevel), open));

  // chrome up both front corners, following the deck out and back, and a line of light inside it
  const lights: THREE.BufferGeometry[] = [];
  for (const [i, s] of [-1, 1].entries()) {
    metal(sweep(frontPath(l, s * (half - 0.0055), l.bevel - 0.002), new THREE.Vector3(1, 0, 0), strip(0.012, 0.0095, high)));
    // (past white, so it blooms a little)
    const c = new THREE.Color(glow[i]!).multiplyScalar(1.7);
    const line = sweep(frontPath(l, s * (half - 0.0166), l.bevel - 0.001), new THREE.Vector3(1, 0, 0), strip(0.0102, 0.006, false));
    const n = line.getAttribute('position').count;
    line.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    lights.push(line);
  }

  // --- the bezel plate, the window's frame, the meters' ----------------------------------------
  const p = l.plate;
  const w = l.window;
  const front = p.zBack + p.depth;
  const ring = (ow: number, oh: number, iw: number, ih: number, ro: number, ri: number, cy: number) => {
    const s = new THREE.Shape();
    roundedRect(s, -ow / 2, cy - oh / 2, ow, oh, ro);
    const hole = new THREE.Path();
    roundedRect(hole, -iw / 2, cy - ih / 2, iw, ih, ri);
    s.holes.push(hole);
    return s;
  };
  const plate = new THREE.Shape();
  roundedRect(plate, -p.w / 2, -p.h / 2, p.w, p.h, 0.03);
  const hole = new THREE.Path();
  roundedRect(hole, -w.w / 2, w.cy - p.cy - w.h / 2, w.w, w.h, 0.014);
  plate.holes.push(hole);
  // (its inside edge, going back to the reels, is in its own shadow)
  trim.push(shaded(slab(plate, p.depth, 0.006, p.zBack).applyMatrix4(at(0, p.cy, 0)), (q, n) => (q.z < front - 0.012 && Math.abs(q.x) < w.w / 2 + 0.01 && Math.abs(q.y - w.cy) < w.h / 2 + 0.01 ? 0.16 : 0.74 + 0.2 * n.y)));
  // a brighter lip round the reels, a black gasket inside it
  metal(slab(ring(w.w + 0.034, w.h + 0.03, w.w + 0.008, w.h + 0.008, 0.02, 0.016, 0), 0.009, high ? 0.0028 : 0.002, front - 0.003, 6, high ? 2 : 1).applyMatrix4(at(0, w.cy, 0)));
  black(slab(ring(w.w + 0.0075, w.h + 0.0075, w.w - 0.003, w.h - 0.003, 0.015, 0.011, 0), 0.006, 0.001, front - 0.004, 4, 1).applyMatrix4(at(0, w.cy, 0)));
  black(slab(ring(l.meters.w + 0.018, l.meters.h + 0.014, l.meters.w - 0.002, l.meters.h - 0.002, 0.008, 0.003, 0), 0.0055, 0.001, front - 0.002, 3, 1).applyMatrix4(at(0, l.meters.cy, 0)), 0.09);
  // four screws hold it
  if (high) for (const x of [-1, 1]) for (const y of [-1, 1]) metal(new THREE.SphereGeometry(0.0075, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed().scale(1, 0.5, 1).rotateX(Math.PI / 2).applyMatrix4(at(x * (p.w / 2 - 0.021), p.cy + y * (p.h / 2 - 0.021), front - 0.0002)));

  // --- the pay glass in its frame ---------------------------------------------------------------
  metal(slab(ring(l.pay.w + 0.024, l.pay.h + 0.024, l.pay.w - 0.002, l.pay.h - 0.002, 0.012, 0.004, 0), 0.02, high ? 0.004 : 0.002, 0, 4, high ? 2 : 1).applyMatrix4(payMatrix(l, l.bevel - 0.006)));
  printed.push(panel(l.pay.w, l.pay.h, P.pay, payMatrix(l, l.bevel + 0.0025)));

  // --- the deck: a black panel on the slope, four lit buttons in chrome bezels, a round nose ------
  const [dz0, dy0] = l.deck.front;
  const [dz1, dy1] = l.deck.back;
  const slope = Math.hypot(dz0 - dz1, dy1 - dy0);
  const bed = new THREE.Shape();
  roundedRect(bed, -half + 0.03, -slope / 2 + 0.016, l.width - 0.06, slope - 0.03, 0.012);
  black(slab(bed, 0.008, 0.0015, -0.003, 4, 1).applyMatrix4(deckMatrix(l, 0, l.bevel)), 0.07);
  l.deck.xs.forEach((x, i) => {
    const on = deckMatrix(l, x, l.bevel);
    metal(slab(ring(l.deck.bw + 0.016, l.deck.bh + 0.016, l.deck.bw + 0.001, l.deck.bh + 0.001, 0.013, 0.008, 0), 0.011, high ? 0.0025 : 0.0015, 0.002, 4, high ? 2 : 1).applyMatrix4(on));
    // the cap: its printed face over its whole top, its sides in the face's edge colour
    const cap = new THREE.Shape();
    const [cw, ch] = [l.deck.bw - 0.005, l.deck.bh - 0.005];
    roundedRect(cap, -cw / 2, -ch / 2, cw, ch, 0.006);
    const g = slab(cap, 0.017, high ? 0.003 : 0.002, 0.003, 4, high ? 2 : 1);
    const r = P.buttons[i]!;
    uvFromBounds(g, { x: r.x + 9, y: r.y + 9, w: r.w - 18, h: r.h - 18 });
    printed.push(g.applyMatrix4(on));
  });
  // the nose: a chrome bar the width of the machine, domed at its ends
  const long = half + 0.004;
  const r = 0.0165;
  const nose: [number, number][] = high
    ? [[0, -long - 0.012], [r * 0.6, -long - 0.0105], [r * 0.92, -long - 0.006], [r, -long], [r, -long + 0.012], [r * 0.86, -long + 0.014], [r * 0.86, long - 0.014], [r, long - 0.012], [r, long], [r * 0.92, long + 0.006], [r * 0.6, long + 0.0105], [0, long + 0.012]]
    : [[0, -long - 0.008], [r, -long], [r, long], [0, long + 0.008]];
  metal(turnedX(nose, high ? 14 : 8, at(0, dy0 - 0.008, dz0 + 0.011)));

  // --- the lower door -----------------------------------------------------------------------------
  const b = bellyOf(l);
  const z = b.z;
  metal(slab(ring(b.w + 0.022, b.h + 0.022, b.w - 0.002, b.h - 0.002, 0.012, 0.004, 0), 0.014, high ? 0.004 : 0.002, 0, 4, high ? 2 : 1).applyMatrix4(at(0, b.cy, z - 0.004)));
  printed.push(panel(b.w, b.h, P.belly, at(0, b.cy, z + 0.0025)));
  const cx = (b.w / 2 + 0.011 + half - 0.02) / 2;
  const topY = b.cy + b.h / 2;
  // the speaker: cloth behind a chrome ring, and a second under it
  for (const [y, rad] of [[topY - 0.055, 0.032], [topY - 0.135, 0.032]] as const) {
    const cloth = new THREE.CircleGeometry(rad, high ? 24 : 12).toNonIndexed();
    uvFromBounds(cloth, P.grille);
    printed.push(cloth.applyMatrix4(at(-cx, y, z + 0.0022)));
    metal(new THREE.TorusGeometry(rad, 0.0042, high ? 7 : 4, high ? 28 : 12).toNonIndexed().applyMatrix4(at(-cx, y, z + 0.002)));
  }
  // the bill validator: a black snout with a lit mouth; the ticket slot and the door's lock under it
  const snout = new THREE.Shape();
  roundedRect(snout, -0.034, -0.05, 0.068, 0.1, 0.01);
  black(slab(snout, 0.026, high ? 0.006 : 0.003, 0, 4, high ? 2 : 1).applyMatrix4(at(cx, topY - 0.06, z - 0.002)), 0.09);
  printed.push(panel(0.05, 0.08, P.bill, at(cx, topY - 0.06, z + 0.0245)));
  metal(box(0.056, 0.007, 0.012, at(cx, topY - 0.118, z + 0.01)));
  black(box(0.066, 0.034, 0.01, at(cx, topY - 0.16, z + 0.003)), 0.09);
  printed.push(panel(0.052, 0.0085, P.slot, at(cx, topY - 0.16, z + 0.0088)));
  if (high) {
    for (const s of [-1, 1]) {
      metal(cyl(0.0105, 0.008, at(s * cx, b.cy - b.h / 2 + 0.02, z + 0.002, Math.PI / 2), 16));
      black(box(0.0022, 0.009, 0.002, at(s * cx, b.cy - b.h / 2 + 0.02, z + 0.0062)));
    }
  }
  // the coin tray: a chrome scoop under a hooded mouth
  const ty = 0.115;
  const mouth = new THREE.Shape();
  roundedRect(mouth, -0.13, 0, 0.26, b.cy - b.h / 2 - 0.018 - ty, 0.02);
  metal(slab(mouth, 0.012, high ? 0.004 : 0.002, 0, 5, high ? 2 : 1).applyMatrix4(at(0, ty, z - 0.003)));
  black(box(0.12, 0.03, 0.004, at(0, ty + 0.058, z + 0.0085)));
  // (under its foot, up its outside, over the lip and down into the bowl)
  const scoop: [number, number][] = high
    ? [[0, -0.008], [0.1, -0.006], [0.121, 0.012], [0.128, 0.043], [0.1235, 0.0455], [0.119, 0.043], [0.112, 0.02], [0.085, 0.004], [0, 0.004]]
    : [[0, -0.008], [0.1, -0.006], [0.128, 0.043], [0.119, 0.043], [0.1, 0.008], [0, 0.004]];
  const tray = new THREE.LatheGeometry(scoop.map(([a, y]) => new THREE.Vector2(a, y)), high ? 20 : 8, -Math.PI / 2, Math.PI);
  tray.scale(1, 1, 0.6);
  tray.computeVertexNormals();
  trim.push(shaded(tray.toNonIndexed().applyMatrix4(at(0, ty + 0.004, z + 0.008)), (q, n) => (n.y > 0.4 && q.y < ty + 0.03 ? 0.42 : 0.95)));

  // --- the candle's foot and cap, the handle ------------------------------------------------------
  const [ax, ay, az] = l.candle;
  const turned = (profile: [number, number][], m: THREE.Matrix4, seg = 20) => new THREE.LatheGeometry(profile.map(([a, y]) => new THREE.Vector2(Math.max(a, 1e-4), y)), seg).toNonIndexed().applyMatrix4(m);
  metal(turned(high ? [[0.043, 0], [0.043, 0.005], [0.036, 0.009], [0.034, 0.019], [0.031, 0.022], [0, 0.022]] : [[0.04, 0], [0.034, 0.022], [0, 0.022]], at(ax, ay, az), high ? 20 : 10));
  metal(turned(high ? [[0.031, 0], [0.035, 0.002], [0.035, 0.008], [0.028, 0.015], [0.014, 0.02], [0, 0.0215]] : [[0.034, 0], [0.034, 0.01], [0, 0.018]], at(ax, ay + 0.172, az), high ? 20 : 10));
  if (l.lever) {
    const x = half + 0.05;
    const hy = 1.02;
    // a round boss on the side, the hub in it, the arm tapering to a red (or blue) ball
    metal(turnedX(high ? [[0.05, 0], [0.05, 0.006], [0.043, 0.014], [0.03, 0.018], [0.026, 0.034], [0, 0.036]] : [[0.05, 0], [0.043, 0.014], [0, 0.03]], high ? 22 : 10, at(half - 0.002, hy, 0.06)));
    metal(turnedX(high ? [[0, 0], [0.024, 0.002], [0.026, 0.008], [0.026, 0.024], [0.022, 0.03], [0, 0.031]] : [[0, 0], [0.026, 0.004], [0.026, 0.026], [0, 0.03]], high ? 20 : 8, at(x - 0.017, hy, 0.06)));
    metal(turned(high ? [[0.015, 0], [0.0125, 0.05], [0.0095, 0.3], [0.0095, 0.35], [0.0165, 0.356], [0.018, 0.366], [0.013, 0.376]] : [[0.014, 0], [0.0095, 0.37]], at(x, hy, 0.06), high ? 14 : 7));
    body.push(shaded(new THREE.SphereGeometry(0.034, high ? 22 : 12, high ? 14 : 8).toNonIndexed().applyMatrix4(at(x, hy + 0.4, 0.06)), 1));
  }

  // the dark inside of the reel box, behind the reels
  printed.push(solid(new THREE.PlaneGeometry(w.w + 0.02, w.h + 0.06).toNonIndexed().applyMatrix4(at(0, w.cy, p.zBack + 0.016)), P.black));

  return { body, trim, printed, leds: merge(lights) };
}

/** A chrome band round a topper's face: along its outline, `z` its front. */
export function rim(outline: THREE.Vector2[], z: number, w: number, h: number, quality: Quality, closed = true): THREE.BufferGeometry {
  const pts = outline.map((q) => new THREE.Vector3(q.x, q.y, z));
  // (the band lies flat on the face: across it is in the face's plane, out of it is +z)
  return shaded(flatBand(pts, w, h, quality === 'high', closed), chrome);
}

function flatBand(pts: THREE.Vector3[], w: number, h: number, round: boolean, closed: boolean): THREE.BufferGeometry {
  const n = pts.length;
  const inOut = pts.map((_, i) => {
    const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!;
    const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const t = b.clone().sub(a).normalize();
    return new THREE.Vector3(t.y, -t.x, 0);
  });
  const sec = strip(w, h, round);
  const rings = pts.map((p, i) => sec.map(([x, y]) => p.clone().addScaledVector(inOut[i]!, x).add(new THREE.Vector3(0, 0, y))));
  const pos: number[] = [];
  const nor: number[] = [];
  const m = sec.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    for (let k = 1; k < m; k++) {
      const [a, b, c, d] = [rings[i]![k]!, rings[(i + 1) % n]![k]!, rings[(i + 1) % n]![(k + 1) % m]!, rings[i]![(k + 1) % m]!];
      const nn = c.clone().sub(a).cross(d.clone().sub(b)).normalize();
      // whichever way the outline ran, the band faces out of the cabinet
      const mid = a.clone().add(c).multiplyScalar(0.5).sub(pts[i]!);
      const flip = nn.dot(mid) < 0;
      if (flip) nn.negate();
      for (const v of flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) {
        pos.push(v.x, v.y, v.z);
        nor.push(nn.x, nn.y, nn.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
