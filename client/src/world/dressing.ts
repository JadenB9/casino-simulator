// 2.1: what makes each room look lived in: the pictures on its walls with their lamps over them,
// mirrors, wall lamps, clocks that tell the time, the bar's stage, the poker room's cup behind its
// ropes, the car on show in the pit, bunting, and the small things that stand on others (a globe, a
// clock on the mantel, prizes). rooms.ts says what goes where (DressingItem); layout.ts turns that
// into world places and solids, checked against everything else; this draws them into the floor's
// batch, its props and its signs. The pictures are one atlas (wall-art.ts).

import * as THREE from 'three';
import type { Batch } from './batch.ts';
import type { Mats } from './materials.ts';
import type { Decor, PropKind } from './decor.ts';
import { ceilingAt, type FloorPlan } from './layout.ts';
import { CUP, FRAMES, SCONCE_Y, SHOWCAR, SHOWCAR_RAIL, STAGE, picWidth, type OnWall } from './dressing-spec.ts';
import { GLOW, type GlowMerge } from './lighting.ts';
import { carItem } from '../../../shared/src/items.ts';
import { PICS, SHEET, type PicId } from './wall-art.ts';

/** A picture's flat face, its part of the atlas on it. */
function face(pic: PicId, w: number, h: number): THREE.BufferGeometry {
  const [x, y, pw, ph] = PICS[pic];
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * pw) / SHEET.w, 1 - (y + (1 - uv.getY(i)) * ph) / SHEET.h);
  return g;
}

export function buildDressing(plan: FloorPlan, b: Batch, m: Mats, glow: GlowMerge, out: Decor): void {
  for (const d of plan.dressing) {
    b.room = glow.room = d.room;
    const prop = (kind: PropKind, x: number, y: number, z: number, ry: number, size = 1, color?: string) => out.props.push({ kind, x, y, z, ry, size, room: d.room, ...(color ? { color } : {}) });
    // (a wall item's own frame: along the wall, up, out from it)
    const on = (p: OnWall) => {
      const [c, s] = [Math.cos(p.ry), Math.sin(p.ry)];
      const at = (a: number, up: number, o: number) => ({ x: p.x + a * c + o * s, y: p.y + up, z: p.z - a * s + o * c, ry: p.ry });
      const box = (mat: string, a: number, up: number, o: number, sx: number, sy: number, sz: number, uv?: number) => b.add(new THREE.BoxGeometry(sx, sy, sz), m.get(mat), at(a, up, o), uv);
      /** Four bars round a w x h opening, mitred by running the uprights between the other two. */
      const frame = (mat: string, w: number, h: number, bar: number, deep: number, from = 0.004, uv?: number) => {
        for (const e of [-1, 1]) {
          box(mat, 0, e * (h / 2 + bar / 2), from + deep / 2, w + 2 * bar, bar, deep, uv);
          box(mat, e * (w / 2 + bar / 2), 0, from + deep / 2, bar, h, deep, uv);
        }
      };
      return { at, box, frame };
    };
    switch (d.kind) {
      case 'art': {
        const f = FRAMES[d.frame ?? 'black'];
        const w = picWidth(d.pic, d.h);
        const o = on(d);
        if (f.w > 0) {
          o.frame(f.mat, w, d.h, f.w, f.d, 0.004, f.mat === 'wood' ? 0.6 : undefined);
          if (f.bead) o.frame(f.bead, w - 0.012, d.h - 0.012, 0.012, f.d - 0.01, 0.01);
          b.add(face(d.pic, w, d.h), m.get('wall-art'), o.at(0, 0, 0.018));
        } else {
          o.box(f.mat, 0, 0, 0.004 + f.d / 2, w, d.h, f.d);
          b.add(face(d.pic, w, d.h), m.get('wall-art'), o.at(0, 0, f.d + 0.008));
        }
        if (d.lamp) {
          const p = o.at(0, d.h / 2 + f.w, 0);
          prop('picture-light', p.x, p.y, p.z, d.ry, Math.max(0.8, Math.min(1.5, w / 0.8)));
        }
        break;
      }
      case 'mirror': {
        const o = on(d);
        o.frame('lacquer-gold', d.w, d.h, 0.06, 0.044);
        o.frame('brass', d.w - 0.016, d.h - 0.016, 0.016, 0.03, 0.012);
        b.add(new THREE.PlaneGeometry(d.w, d.h), m.get('mirror'), o.at(0, 0, 0.018));
        break;
      }
      case 'sconces':
        for (const [x, z] of d.at) prop('sconce', x, d.y ?? SCONCE_Y, z, d.ry);
        break;
      case 'clock':
        // (its face and hands: clocks.ts)
        {
          const o = on(d);
          b.add(new THREE.CylinderGeometry(d.r + 0.03, d.r + 0.03, 0.04, 40).rotateX(Math.PI / 2), m.get('brass'), o.at(0, 0, 0.024));
          if (d.name) out.signs.push({ kind: 'lit', text: d.name, color: '#ffe2a8', font: 'Cinzel', at: [o.at(0, -d.r - 0.11, 0.03).x, d.y - d.r - 0.11, o.at(0, 0, 0.03).z], ry: d.ry, w: d.r * 2.6, h: 0.1 });
        }
        break;
      case 'stage': {
        const [x0, x1, z0, z1] = [d.x - d.w / 2, d.x + d.w / 2, d.z - d.d / 2, d.z + d.d / 2];
        const H = STAGE.h;
        b.box(m.get('lacquer'), d.x, (H - 0.03) / 2, d.z, d.w - 0.06, H - 0.03, d.d - 0.06);
        b.box(m.get('floor-wood'), d.x, H - 0.016, d.z, d.w, 0.032, d.d, 1.6);
        // a brass nosing and a line of light under it, along the sides you see it from
        b.box(m.get('brass'), d.x, H - 0.018, z0 - 0.006, d.w + 0.012, 0.022, 0.012);
        b.box(m.get('brass'), x1 + 0.006, H - 0.018, d.z, 0.012, 0.022, d.d);
        glow.box(GLOW.shelf, d.x, H - 0.05, z0 + 0.022, d.w - 0.1, 0.012, 0.012);
        glow.box(GLOW.shelf, x1 - 0.022, H - 0.05, d.z, 0.012, 0.012, d.d - 0.1);
        void x0;
        // the keyboard to the east, so the lid opens to the room and the player is seen from the side
        prop('piano', d.x - 0.55, H, z1 - 1.25, Math.PI / 2);
        prop('mic-stand', x1 - 0.55, H, z0 + 0.6, -0.5);
        out.pools.push({ x: d.x, z: d.z, r: 1.9, room: d.room });
        break;
      }
      case 'cup': {
        prop('trophy', d.x, 0, d.z, 0);
        ropedOff(prop, d.x, d.z, CUP.side, CUP.side, 0, 1, 1);
        out.pools.push({ x: d.x, z: d.z, r: 2, room: d.room });
        break;
      }
      case 'showcar': {
        const [W, L, H] = [SHOWCAR.w - 0.5, SHOWCAR.l - 0.3, SHOWCAR.h];
        const c = Math.cos(d.ry);
        const s = Math.sin(d.ry);
        // (the ropes stand off its open side: local -x, the way it's seen from)
        const at = (lx: number, y: number, lz: number) => ({ x: d.x + lx * c + lz * s, y, z: d.z - lx * s + lz * c, ry: d.ry });
        const put = (mat: string, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, uv?: number) => b.add(new THREE.BoxGeometry(sx, sy, sz), m.get(mat), at(lx, y, lz), uv);
        put('lacquer', 0.22, H / 2, 0, W - 0.04, H, L - 0.04);
        put('marble-black', 0.22, H + 0.006, 0, W, 0.02, L, 1.4);
        for (const e of [-1, 1]) {
          put('brass', 0.22 + (e * W) / 2 + e * 0.004, H + 0.004, 0, 0.012, 0.02, L + 0.02);
          put('brass', 0.22, H + 0.004, (e * L) / 2 + e * 0.004, W - 0.012, 0.02, 0.012);
          const g = at(0.22 + e * (W / 2 - 0.012), 0.02, 0);
          glow.box(GLOW.shelf, g.x, g.y, g.z, 0.012, 0.014, L - 0.06, d.ry);
          const g2 = at(0.22, 0.02, e * (L / 2 - 0.012));
          glow.box(GLOW.shelf, g2.x, g2.y, g2.z, W - 0.06, 0.014, 0.012, d.ry);
        }
        for (const [i, lz] of [-2.1, -0.7, 0.7, 2.1].entries()) {
          const p = at(-SHOWCAR.w / 2 + 0.17, 0, lz);
          prop('stanchion', p.x, 0, p.z, d.ry);
          if (i < 3) {
            const q = at(-SHOWCAR.w / 2 + 0.17, 0, lz + 0.7);
            prop('rope', q.x, 0, q.z, d.ry + Math.PI / 2);
          }
        }
        out.pools.push({ x: at(0.2, 0, -1.2).x, z: at(0.2, 0, -1.2).z, r: 1.8, room: d.room }, { x: at(0.2, 0, 1.2).x, z: at(0.2, 0, 1.2).z, r: 1.8, room: d.room });
        // its own lamps, on a rail over the ropes and turned to it (light/fixtures.ts has their light),
        // and its name on the wall behind
        {
          const top = ceilingAt(plan, d.x, d.z);
          const chrome = m.get('chrome');
          b.add(new THREE.BoxGeometry(0.05, 0.035, 3.9), chrome, at(SHOWCAR_RAIL.x, top - 0.14, 0));
          for (const lz of [-1.6, 1.6]) b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.125, 8), chrome, at(SHOWCAR_RAIL.x, top - 0.0625, lz));
          for (const lz of SHOWCAR_RAIL.z) {
            // (a can's mouth is its -y: tipped over towards the car)
            const tip = Math.atan2(0.4 - SHOWCAR_RAIL.x, top - 0.9);
            const can = new THREE.CylinderGeometry(0.055, 0.062, 0.2, 20, 1, true).translate(0, -0.1, 0).rotateZ(tip);
            b.add(can, m.get('lacquer'), at(SHOWCAR_RAIL.x, top - 0.17, lz));
            glow.add(new THREE.CircleGeometry(0.052, 20).rotateX(Math.PI / 2).translate(0, -0.17, 0).rotateZ(tip), GLOW.soft, at(SHOWCAR_RAIL.x, top - 0.17, lz));
          }
          const back = at(SHOWCAR_RAIL.wall - 0.055, 0, 0);
          put('brass', SHOWCAR_RAIL.wall - 0.016, 2.42, 0, 0.03, 0.42, 2.58);
          put('lacquer', SHOWCAR_RAIL.wall - 0.025, 2.42, 0, 0.05, 0.38, 2.54);
          out.signs.push({ kind: 'lit', text: (carItem(d.car)?.name ?? '').toUpperCase(), color: '#ffe2a8', font: 'Cinzel', at: [back.x, 2.42, back.z], ry: d.ry - Math.PI / 2, w: 2.5, h: 0.34 });
        }
        break;
      }
      case 'billiard-lamp': {
        const top = ceilingAt(plan, d.x, d.z);
        const c = Math.cos(d.ry);
        const s = Math.sin(d.ry);
        const at = (a: number, y: number) => ({ x: d.x + a * c, y, z: d.z - a * s, ry: d.ry });
        const brass = m.get('brass');
        b.add(new THREE.CylinderGeometry(0.016, 0.016, 1.5, 10).rotateZ(Math.PI / 2), brass, at(0, 2.16));
        for (const e of [-0.55, 0.55]) b.add(new THREE.CylinderGeometry(0.007, 0.007, top - 2.16, 6), brass, { ...at(e, (top + 2.16) / 2) });
        for (const e of [-0.6, 0, 0.6]) {
          b.add(new THREE.CylinderGeometry(0.05, 0.19, 0.17, 28, 1, true), m.get('shade-green'), at(e, 1.99));
          b.add(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 16), brass, at(e, 2.085));
          b.add(new THREE.CylinderGeometry(0.193, 0.193, 0.01, 28, 1, true), brass, at(e, 1.905));
          glow.add(new THREE.SphereGeometry(0.05, 12, 8), GLOW.soft, at(e, 1.96));
        }
        break;
      }
      case 'bunting': {
        const len = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]);
        const n = Math.max(1, Math.round(len / 5));
        const y = Math.min(ceilingAt(plan, d.from[0], d.from[1]), ceilingAt(plan, d.to[0], d.to[1])) - 0.1;
        const ry = Math.atan2(-(d.to[1] - d.from[1]), d.to[0] - d.from[0]);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          out.props.push({ kind: 'bunting', x: d.from[0] + (d.to[0] - d.from[0]) * t, y, z: d.from[1] + (d.to[1] - d.from[1]) * t, ry, size: 1, wide: len / n / 5, room: d.room });
        }
        break;
      }
      case 'thing':
        prop(d.thing, d.x, d.y, d.z, d.ry, d.size, d.color);
        break;
    }
  }
}

/** Posts at the corners of a w x d rectangle turned `ry`, ropes along its sides. */
function ropedOff(prop: (kind: PropKind, x: number, y: number, z: number, ry: number) => void, x: number, z: number, w: number, d: number, ry: number, nx: number, nz: number): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const;
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) prop('stanchion', at((ex * w) / 2, 0)[0] + at(0, (ez * d) / 2)[0] - x, 0, at((ex * w) / 2, 0)[1] + at(0, (ez * d) / 2)[1] - z, ry);
  for (const e of [-1, 1]) {
    for (let i = 0; i < nx; i++) {
      const [px, pz] = at((((i + 0.5) / nx) * 2 - 1) * (w / 2), (e * d) / 2);
      prop('rope', px, 0, pz, ry);
    }
    for (let i = 0; i < nz; i++) {
      const [px, pz] = at((e * w) / 2, (((i + 0.5) / nz) * 2 - 1) * (d / 2));
      prop('rope', px, 0, pz, ry + Math.PI / 2);
    }
  }
}
