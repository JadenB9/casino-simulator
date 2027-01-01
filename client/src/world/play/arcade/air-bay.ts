// Air hockey tables: you at one end, the house at the other. Where nobody plays, the puck lies still.

import * as THREE from 'three';
import type { Look as BodyLook } from '../../../../../shared/src/look.ts';
import { AIR, AirHockey } from '../../../../../shared/src/play/air.ts';
import type { Person } from '../../characters.ts';
import type { Pose } from '../../gestures.ts';
import { el } from '../../../ui/kit.ts';
import type { Stage } from '../stage.ts';
import { near } from '../sounds.ts';
import { Room, fill, lookFrom, type Arc, type Bay, type Slot } from './bay.ts';
import { airArt } from './machines.ts';

const RIVAL: BodyLook = { v: 1, body: 'm', outfit: 'street', skin: 4, hair: '#2a1c12', top: '#2b6cb0', bottom: '#1f2937', shoes: '#e5e7eb', height: 1.0 };
const NAME = 'Ice';

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class AirBay implements Bay {
  readonly front = AIR.l + 0.42;
  readonly name = 'air hockey';
  private readonly sims: AirHockey[];
  private readonly rivals: (Person | null)[];
  private readonly pucks: THREE.InstancedMesh;
  private readonly mallets: THREE.InstancedMesh;
  private readonly tops: THREE.Mesh[] = [];
  private readonly art: THREE.CanvasTexture;
  private readonly mats: THREE.Material[] = [];
  private readonly ray = new THREE.Vector3();
  private mine: { c: Slot; i: number; st: Stage; room: Room; on: boolean; board: HTMLElement; shown: string } | null = null;

  constructor(
    private readonly a: Arc,
    readonly slots: Slot[],
  ) {
    const n = slots.length;
    const high = a.high;
    this.sims = slots.map(() => new AirHockey());
    this.rivals = slots.map(() => null);
    this.art = airArt(high);
    const top = new THREE.MeshBasicMaterial({ map: this.art, color: new THREE.Color(0.8, 0.84, 0.95) });
    const shiny = (color: string, emissive: string, name: string) => {
      const m = high ? new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.3 }) : new THREE.MeshLambertMaterial({ color, emissive });
      m.name = `own-${name}`;
      this.mats.push(m);
      return m;
    };
    top.name = 'own-air-top';
    this.mats.push(top);
    const plane = new THREE.PlaneGeometry(AIR.w * 2, AIR.l * 2).rotateX(-Math.PI / 2);
    for (const s of slots) {
      const m = new THREE.Mesh(plane, top);
      m.matrixAutoUpdate = false;
      m.matrix.copy(s.m).multiply(_m.makeTranslation(0, AIR.y, 0));
      a.group.add(m);
      this.tops.push(m);
    }
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, count: number) => {
      const i = new THREE.InstancedMesh(g, m, count);
      i.frustumCulled = false;
      a.group.add(i);
      return i;
    };
    this.pucks = inst(new THREE.CylinderGeometry(AIR.puck, AIR.puck, 0.009, high ? 32 : 18).translate(0, 0.0065, 0), shiny('#e0283c', '#5a0c16', 'air-puck'), n);
    const r = AIR.mallet;
    const turned = [[0, 0.002], [r, 0.002], [r, 0.02], [r - 0.006, 0.026], [0.024, 0.026], [0.017, 0.032], [0.015, 0.06], [0.01, 0.07], [0, 0.072]].map(([x, y]) => new THREE.Vector2(x, y));
    this.mallets = inst(new THREE.LatheGeometry(turned, high ? 28 : 16), shiny('#ffffff', '#1c1c20', 'air-mallet'), n * 2);
    for (let i = 0; i < n * 2; i++) this.mallets.setColorAt(i, new THREE.Color(i % 2 ? '#e08a1e' : '#1f5fe0'));
    slots.forEach((_, i) => this.place(i));
  }

  begin(c: Slot, st: Stage): void {
    const i = this.slots.indexOf(c);
    this.sims[i] = new AirHockey();
    const board = el('div', 'play-sheet-box');
    st.top.append(board);
    this.mine = { c, i, st, room: new Room(st), on: true, board, shown: '' };
    lookFrom(this.a.host.camera);
    this.a.host.send(c.at, { k: 'start' });
    st.onMove = (e) => this.point(e);
    st.onPress = (e, on) => on && this.point(e);
    st.say(`First to ${AIR.to}. Move the mallet; it stays on your side.`);
  }

  /** The mallet goes where you point on the table. */
  private point(e: PointerEvent): void {
    const m = this.mine;
    if (!m) return;
    const cam = this.a.host.camera;
    this.ray.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position);
    _m.copy(m.c.m).invert();
    const from = _v.copy(cam.position).applyMatrix4(_m);
    this.ray.transformDirection(_m);
    if (this.ray.y > -0.02) return;
    const k = (AIR.y + 0.02 - from.y) / this.ray.y;
    const w = this.sims[m.i]!.want;
    // (a finger covers what's under it: the mallet keeps a little ahead of one)
    w.x = from.x + this.ray.x * k;
    w.z = from.z + this.ray.z * k - (e.pointerType === 'touch' ? 0.1 : 0);
  }

  update(dt: number, _now: number, seen: (c: Slot) => number): void {
    const S = this.a.host.sounds;
    this.slots.forEach((c, i) => {
      const own = this.mine?.i === i ? this.mine : null;
      const d = own ? 0 : seen(c);
      const busy = own !== null || c.s?.p != null;
      this.rival(i, busy && d < 18, dt);
      if (d > 18) return;
      let g = this.sims[i]!;
      if (own) {
        const k = own.st.keys;
        const x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
        const z = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
        if (x || z) {
          g.want.x = Math.max(-AIR.w, Math.min(AIR.w, g.want.x + x * dt * 1.9));
          g.want.z = Math.max(0, Math.min(AIR.l, g.want.z + z * dt * 1.9));
        }
        g.step(dt);
      } else if (busy) {
        // somebody else's game, as it may be going
        if (g.over) g = this.sims[i] = new AirHockey();
        const p = g.puck;
        g.want.x = p.z > 0 ? p.x : p.x * 0.4;
        g.want.z = p.z > 0.2 && p.vz < 0.6 ? p.z - 0.02 : AIR.l * 0.78;
        g.step(dt);
      }
      const vol = own ? 1 : near(d, 3) * 0.5;
      for (const h of g.heard.splice(0)) {
        if (h.k === 'goal') {
          S.pocket(vol);
          if (own) this.goal(h.by);
        } else S.puck(vol * Math.min(1, 0.25 + h.v / 3) * (h.k === 'wall' ? 0.6 : 1));
      }
      this.place(i);
      if (own) this.score(g);
    });
    this.pucks.instanceMatrix.needsUpdate = true;
    this.mallets.instanceMatrix.needsUpdate = true;
  }

  private goal(by: 0 | 1): void {
    const m = this.mine!;
    const g = this.sims[m.i]!;
    this.a.host.sounds.chime(0.7, by === 0);
    if (!g.over) return m.st.shout(by === 0 ? 'Goal!' : `${NAME} scores`, by === 0 ? 'win' : 'plain', 1.1);
    m.st.shout(by === 0 ? 'You win!' : `${NAME} wins`, by === 0 ? 'win' : 'plain', 2.4);
    this.rivals[m.i]?.gesture(by === 0 ? 'clap' : 'cheer');
    this.a.host.send(m.c.at, { k: 'over', v: g.goals[0] });
    m.st.say(`${g.goals[0]} to ${g.goals[1]}.`);
    m.st.button('Play again', 'Space', () => {
      m.st.clear();
      this.sims[m.i] = new AirHockey();
      this.a.host.send(m.c.at, { k: 'start' });
      m.st.say(`First to ${AIR.to}.`);
    }, 'primary wide');
  }

  private score(g: AirHockey): void {
    const m = this.mine!;
    const key = g.goals.join();
    if (key === m.shown) return;
    m.shown = key;
    const box = el('div', 'pool-score');
    (['You', NAME] as const).forEach((n, i) => {
      const r = el('div', 'pool-side');
      r.append(el('b', '', n), el('b', 'air-goals', String(g.goals[i])));
      box.append(r);
    });
    m.board.replaceChildren(box);
  }

  /** The one at the far end, while somebody plays. */
  private rival(i: number, on: boolean, dt: number): void {
    let p = this.rivals[i]!;
    if (!on) {
      if (p) {
        p.root.removeFromParent();
        p.dispose();
        this.rivals[i] = null;
      }
      return;
    }
    const c = this.slots[i]!;
    const g = this.sims[i]!;
    if (!p) {
      p = this.rivals[i] = this.a.host.characters.create(RIVAL, `${NAME} (bot)`) as Person;
      this.a.group.add(p.root);
    }
    const x = g.m[1].x;
    _v.set(x * 0.5, 0, -this.front).applyMatrix4(c.m);
    p.root.position.copy(_v);
    p.root.rotation.y = c.ry;
    p.hold(reach(x - x * 0.5, g.m[1].z + this.front, -1), 0.06);
    p.update(dt);
  }

  private place(i: number): void {
    const g = this.sims[i]!;
    const m = this.slots[i]!.m;
    const show = Math.abs(g.puck.z) < AIR.l + AIR.puck;
    this.pucks.setMatrixAt(i, show ? _m.makeTranslation(g.puck.x, AIR.y, g.puck.z).premultiply(m) : HIDE);
    for (const k of [0, 1] as const) this.mallets.setMatrixAt(i * 2 + k, _m.makeTranslation(g.m[k].x, AIR.y, g.m[k].z).premultiply(m));
  }

  view(cam: THREE.PerspectiveCamera, dt: number): void {
    const m = this.mine!;
    const tall = innerWidth < innerHeight;
    const a = tall ? 1.02 : 0.86;
    fill(cam, m.c.m, [0, AIR.y, tall ? 0.02 : 0.13], [0, Math.sin(a), Math.cos(a)], AIR.w * 2 + (tall ? 0.24 : 0.5), tall ? 2.15 : 2.02, m.room.update(dt));
  }

  pose(c: Slot): Pose {
    const g = this.sims[this.slots.indexOf(c)]!;
    return reach(g.m[0].x, this.front - g.m[0].z, 1);
  }

  end(): void {
    const m = this.mine;
    if (!m) return;
    this.sims[m.i] = new AirHockey();
    this.place(m.i);
    this.mine = null;
  }

  dispose(): void {
    this.end();
    this.slots.forEach((_, i) => this.rival(i, false, 0));
    for (const m of [this.pucks, this.mallets]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.tops[0]?.geometry.dispose();
    for (const m of this.mats) m.dispose();
    this.art.dispose();
  }
}

/** A hand on the mallet, `across` the table to the right as they face it (times `s`) and `out` before them. */
function reach(across: number, out: number, s: 1 | -1): Pose {
  return {
    handR: { at: [-s * across - 0.02, -0.56, Math.min(0.82, Math.max(0.3, out))], elbow: [-0.7, -0.5, -0.2], palm: [0, -1, 0.1], fingers: [0, -0.2, 1], fist: 0.6 },
    handL: { at: [0.26, -0.56, 0.42], elbow: [0.7, -0.6, -0.2], palm: [0, -1, 0.1], fingers: [0, -0.1, 1], fist: 0.1 },
    torso: [0.2 + Math.max(0, out - 0.5) * 0.3, 0, 0],
    chest: [0.12, 0, 0],
    head: [0.1, 0, 0],
    pelvis: [0, -0.02, -0.06],
    legs: 0,
  };
}
