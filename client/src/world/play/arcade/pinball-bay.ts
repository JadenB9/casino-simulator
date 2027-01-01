// The High Roller tables: the ball, the flippers, the targets and the lights on each; yours to play,
// the others playing themselves while you're near enough to see.

import * as THREE from 'three';
import type { Pose } from '../../gestures.ts';
import type { Stage } from '../stage.ts';
import { near } from '../sounds.ts';
import { Room, atControls, fill, lookFrom, screenTexture, type Arc, type Bay, type Slot } from './bay.ts';
import { BARS, BUMPERS, CUP, DROPS, DROP_X, FIELD, FLIP, MID, PIVOT, Pinball, R, ROLLS, type PinEvent } from './pinball.ts';
import { FIELD_AT, SCORE, fieldArt } from './machines.ts';

/** The lamps under the field: where, how big, their colour, and when each is on. */
const LAMPS: { x: number; y: number; r: number; c: [number, number, number]; on: (p: Pinball) => number }[] = [
  ...ROLLS.map((x, i) => ({ x, y: 0.855, r: 0.012, c: [1, 0.75, 0.2] as [number, number, number], on: (p: Pinball) => (p.rolls[i] ? 1 : 0.08) })),
  ...DROPS.map((y, i) => ({ x: -0.19, y, r: 0.017, c: [1, 0.25, 0.35] as [number, number, number], on: (p: Pinball) => (p.drops[i] ? 0.9 : 0.06) })),
  ...BARS.map((y, i) => ({ x: 0.155, y, r: 0.018, c: [0.15, 0.8, 1] as [number, number, number], on: (p: Pinball) => (p.bars[i] ? 0.9 : 0.06) })),
  { x: CUP.x, y: CUP.y, r: 0.034, c: [1, 0.8, 0.2], on: (p) => (p.jackpot ? 0.5 + 0.5 * Math.sin(p.t * 12) : 0.05) },
  ...BUMPERS.map((b, i) => ({ x: b.x, y: b.y, r: b.r + 0.02, c: [1, 0.5, 0.15] as [number, number, number], on: (p: Pinball) => 0.25 + Math.max(0, 1 - (p.t - p.lit[i]!) * 5) })),
  ...[0, 1].map((i) => ({ x: i ? 2 * MID + 0.16 : -0.16, y: 0.25, r: 0.045, c: [1, 0.3, 0.4] as [number, number, number], on: (p: Pinball) => 0.12 + Math.max(0, 1 - (p.t - p.lit[3 + i]!) * 5) })),
  ...[2, 3, 4, 5, 6].map((n, i) => ({ x: MID + (i - 2) * 0.034, y: 0.262 + Math.abs(i - 2) * 0.008, r: 0.011, c: [1, 0.9, 0.5] as [number, number, number], on: (p: Pinball) => (p.mult >= n ? 1 : 0.1) })),
];

const _m = new THREE.Matrix4();
const _f = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
const Y = new THREE.Vector3(0, 1, 0);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class PinballBay implements Bay {
  readonly front = 0.98;
  readonly name = 'pinball';
  private readonly sims: Pinball[];
  private readonly flips: THREE.InstancedMesh;
  private readonly balls: THREE.InstancedMesh;
  private readonly drops: THREE.InstancedMesh;
  private readonly caps: THREE.InstancedMesh;
  private readonly rods: THREE.InstancedMesh;
  private readonly lamps: THREE.InstancedMesh;
  private readonly fields: THREE.Mesh[] = [];
  private readonly art: ReturnType<typeof fieldArt>;
  private readonly score = screenTexture(512, 118);
  private readonly idle = screenTexture(512, 118);
  private readonly scoreMat: THREE.MeshBasicMaterial;
  private readonly idleMat: THREE.MeshBasicMaterial;
  private readonly boards: THREE.Mesh[] = [];
  private readonly mats: THREE.Material[] = [];
  private mine: { c: Slot; i: number; st: Stage; room: Room; on: boolean; pulling: boolean; text: string; note: string; noteT: number } | null = null;
  private best = 0;
  private shown = '';

  constructor(
    private readonly a: Arc,
    readonly slots: Slot[],
  ) {
    const n = slots.length;
    this.sims = slots.map(() => new Pinball());
    const high = a.high;
    const lit = (o: THREE.MeshStandardMaterialParameters, name: string) => {
      const m = high ? new THREE.MeshStandardMaterial(o) : new THREE.MeshLambertMaterial({ color: o.color, emissive: o.emissive, vertexColors: o.vertexColors });
      m.name = `own-${name}`;
      this.mats.push(m);
      return m;
    };
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, count: number) => {
      const i = new THREE.InstancedMesh(g, m, count);
      i.frustumCulled = false;
      a.group.add(i);
      return i;
    };
    // a flipper lies along +x from where it turns
    const shape = new THREE.Shape();
    shape.absarc(0, 0, FLIP.r0, Math.PI / 2, Math.PI * 1.5);
    shape.absarc(FLIP.len, 0, FLIP.r1, -Math.PI / 2, Math.PI / 2);
    const flip = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, 0.004, 0);
    this.flips = inst(flip, lit({ color: '#f6f3ea', emissive: '#5a2a2a', roughness: 0.35 }, 'pin-flip'), n * 2);
    this.balls = inst(new THREE.SphereGeometry(R, high ? 24 : 14, high ? 16 : 10), lit({ color: '#e8ecf4', emissive: '#2c3038', roughness: 0.12, metalness: 0.85 }, 'pin-ball'), n);
    this.drops = inst(new THREE.BoxGeometry(0.006, 0.026, 0.034), lit({ color: '#ffcf4a', emissive: '#6a4a10', roughness: 0.4 }, 'pin-drop'), n * 4);
    const cap = new THREE.CylinderGeometry(0.027, 0.03, 0.007, high ? 24 : 12);
    this.caps = inst(cap, lit({ color: '#ff4a3a', emissive: '#a02014', roughness: 0.3 }, 'pin-cap'), n * 3);
    const rod = new THREE.CylinderGeometry(0.005, 0.005, 0.12, 10).rotateX(Math.PI / 2).translate(0, 0, 0.06);
    this.rods = inst(rod, lit({ color: '#c9ced8', emissive: '#202020', roughness: 0.2, metalness: 0.9 }, 'pin-rod'), n);
    const glow = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, alphaMap: spotOf() });
    glow.name = 'own-pin-lamps';
    this.mats.push(glow);
    this.lamps = inst(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), glow, n * LAMPS.length);
    this.lamps.renderOrder = 1;

    this.art = fieldArt(high);
    const field = new THREE.MeshBasicMaterial({ map: this.art.texture, color: new THREE.Color(0.92, 0.92, 0.92) });
    field.name = 'own-pin-field';
    this.mats.push(field);
    const plane = new THREE.PlaneGeometry(FIELD.x1 - FIELD.x0, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.scoreMat = new THREE.MeshBasicMaterial({ map: this.score.t, color: new THREE.Color(1.5, 1.5, 1.5) });
    this.idleMat = new THREE.MeshBasicMaterial({ map: this.idle.t, color: new THREE.Color(1.5, 1.5, 1.5) });
    this.scoreMat.name = this.idleMat.name = 'own-pin-score';
    this.mats.push(this.scoreMat, this.idleMat);
    const board = new THREE.PlaneGeometry(SCORE.w, SCORE.h);
    slots.forEach((s, i) => {
      const f = new THREE.Mesh(plane, field);
      const b = new THREE.Mesh(board, this.idleMat);
      f.matrixAutoUpdate = b.matrixAutoUpdate = false;
      f.matrix.multiplyMatrices(s.m, FIELD_AT);
      b.matrix.copy(s.m).multiply(_m.makeTranslation(0, SCORE.y, SCORE.z));
      a.group.add(f, b);
      this.fields.push(f);
      this.boards.push(b);
      this.pieces(i);
    });
    this.write(this.idle, 'HIGH ROLLER', 'WALK UP AND PLAY');
    void document.fonts?.load('600 60px DSEG7').catch(() => []).then(() => this.write(this.idle, 'HIGH ROLLER', 'WALK UP AND PLAY'));
  }

  /** The fonts are in: the field is painted again with them. */
  redraw(): void {
    this.art.redraw();
  }

  private write(s: ReturnType<typeof screenTexture>, big: string, small: string): void {
    const { g, c } = s;
    g.fillStyle = '#0b0610';
    g.fillRect(0, 0, c.width, c.height);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ff9a3a';
    g.font = '700 58px "Barlow Condensed", Rubik, sans-serif';
    g.fillText(big, c.width / 2, 42, c.width - 24);
    g.font = '600 30px "Barlow Condensed", Rubik, sans-serif';
    g.fillStyle = '#ffd98a';
    g.fillText(small, c.width / 2, 92, c.width - 24);
    s.t.needsUpdate = true;
  }

  // --- you ----------------------------------------------------------------------------------------------

  begin(c: Slot, st: Stage): void {
    const i = this.slots.indexOf(c);
    this.sims[i] = new Pinball();
    this.boards[i]!.material = this.scoreMat;
    this.mine = { c, i, st, room: new Room(st), on: false, pulling: false, text: '', note: '', noteT: 0 };
    this.shown = '';
    lookFrom(this.a.host.camera);
    const sim = () => this.sims[i]!;
    const flip = (k: 0 | 1, on: boolean) => this.mine?.on && sim().flip(k, on);
    st.hold('Left', ['ArrowLeft', 'KeyA', 'ShiftLeft'], (on) => flip(0, on));
    st.hold('Hold to launch', ['Space', 'ArrowDown', 'Enter'], (on) => this.plunge(on), 'primary');
    st.hold('Right', ['ArrowRight', 'KeyD', 'ShiftRight'], (on) => flip(1, on));
    // on glass: the left half of the view is the left flipper; both at once with two thumbs
    const down = new Map<number, 0 | 1>();
    st.onPress = (e, on) => {
      if (e.pointerType === 'mouse') return;
      const k = on ? (e.clientX < innerWidth / 2 ? 0 : 1) : down.get(e.pointerId);
      if (k === undefined) return;
      on ? down.set(e.pointerId, k) : down.delete(e.pointerId);
      flip(k, on || [...down.values()].includes(k));
    };
    st.say('Hold to draw the plunger back, let go to shoot.');
  }

  private plunge(on: boolean): void {
    const m = this.mine;
    if (!m) return;
    if (!m.on) {
      if (!on || !this.a.host.send(m.c.at, { k: 'start' })) return;
      if (this.sims[m.i]!.over) this.sims[m.i] = new Pinball();
      m.on = true;
    }
    const p = this.sims[m.i]!;
    if (!on && m.pulling) {
      if (p.ready && p.pull > 0.04) this.a.host.sounds.spring(0.9);
      p.launch();
    }
    m.pulling = on;
  }

  private note(text: string, secs = 1.6): void {
    const m = this.mine!;
    m.note = text;
    m.noteT = secs;
  }

  private heard(e: PinEvent, p: Pinball): void {
    const m = this.mine!;
    const S = this.a.host.sounds;
    switch (e.k) {
      case 'flip': return S.flipper(0.8);
      case 'bumper': return S.bumper(0.9);
      case 'sling': return S.flipper(1);
      case 'wall': return S.cushion(0.35);
      case 'roll': return S.coin(0.7, e.n * 4);
      case 'drop':
      case 'bar': return S.target(0.9);
      case 'launch':
        m.st.say('Flip with both sides. 777 raises every score.');
        return this.note(`BALL ${p.ball}`);
      case 'bank': S.bells(1); return this.note('FOUR SUITS  +5,000');
      case 'bars': S.bells(1); return this.note('BAR!  JACKPOT IS LIT');
      case 'rolls': S.bells(1); return this.note(`777!  ALL SCORES X${p.mult}`);
      case 'cup': S.pocket(0.8); return this.note('+1,000');
      case 'jackpot':
        S.bells(1, 12);
        m.st.shout('Jackpot!', 'win', 1.8);
        return this.note('JACKPOT  +10,000', 2.4);
      case 'eject': return S.spring(0.6);
      case 'save': S.chime(0.7); return this.note('BALL SAVED');
      case 'drain': return S.chime(0.8, false);
      case 'over': {
        m.on = false;
        this.a.host.send(m.c.at, { k: 'over', v: p.score });
        this.best = Math.max(this.best, p.score);
        m.st.say(`${p.score.toLocaleString('en-US')} points. Launch to play again.`);
      }
    }
  }

  // --- every frame ----------------------------------------------------------------------------------------

  update(dt: number, _now: number, seen: (c: Slot) => number): void {
    this.slots.forEach((c, i) => {
      const own = this.mine?.i === i ? this.mine : null;
      const d = own ? 0 : seen(c);
      if (d > 7) return;
      let p = this.sims[i]!;
      if (own) {
        if (own.pulling && p.ready) p.pull = Math.min(1, p.pull + dt * 0.9);
        p.step(dt);
        for (const e of p.events.splice(0)) this.heard(e, p);
        own.noteT -= dt;
        this.panel(p);
      } else {
        // (a table somebody else is at plays on as theirs might)
        if (p.over) p = this.sims[i] = new Pinball();
        p.auto();
        p.step(dt);
        const S = this.a.host.sounds;
        for (const e of p.events.splice(0)) if (c.s?.p && e.k === 'bumper') S.bumper(0.25 * near(d, 2));
      }
      this.pieces(i);
    });
    for (const m of [this.flips, this.balls, this.drops, this.caps, this.rods, this.lamps]) m.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }

  private panel(p: Pinball): void {
    const m = this.mine!;
    const big = m.on || p.over ? p.score.toLocaleString('en-US') : 'HIGH ROLLER';
    const small = m.noteT > 0 ? m.note : p.over ? `GAME OVER   BEST ${this.best.toLocaleString('en-US')}` : m.on ? `BALL ${p.ball}   X${p.mult}${p.jackpot ? '   JACKPOT LIT' : ''}` : 'HOLD THE PLUNGER TO START';
    if (this.shown === big + small) return;
    this.shown = big + small;
    this.write(this.score, big, small);
  }

  /** Everything that moves on table i, where it is now. */
  private pieces(i: number): void {
    const p = this.sims[i]!;
    _f.multiplyMatrices(this.slots[i]!.m, FIELD_AT);
    const at = (mesh: THREE.InstancedMesh, k: number, x: number, y: number, h: number, turn = 0) => {
      _q.setFromAxisAngle(Y, turn);
      mesh.setMatrixAt(k, _m.compose(_v.set(x, h, -y), _q, _s).premultiply(_f));
    };
    for (const k of [0, 1] as const) at(this.flips, i * 2 + k, PIVOT[k][0], PIVOT[k][1], 0.002, k ? Math.PI - p.angle[1]! : p.angle[0]!);
    if (p.y > -0.02 && !p.over) at(this.balls, i, p.x, p.y, R + 0.001);
    else this.balls.setMatrixAt(i, HIDE);
    for (let k = 0; k < 4; k++) at(this.drops, i * 4 + k, DROP_X - 0.003, DROPS[k]!, p.drops[k] ? -0.011 : 0.014);
    BUMPERS.forEach((b, k) => at(this.caps, i * 3 + k, b.x, b.y, 0.03 - Math.max(0, 0.006 - (p.t - p.lit[k]!) * 0.05)));
    at(this.rods, i, (FIELD.lane + FIELD.x1) / 2, 0.042 - p.pull * 0.05, 0.014);
    LAMPS.forEach((l, k) => {
      const n = i * LAMPS.length + k;
      _m.makeScale(l.r, 1, l.r).setPosition(l.x, 0.0024, -l.y).premultiply(_f);
      this.lamps.setMatrixAt(n, _m);
      const b = l.on(p) * 1.5;
      this.lamps.setColorAt(n, _c.setRGB(l.c[0] * b, l.c[1] * b, l.c[2] * b));
    });
  }

  view(cam: THREE.PerspectiveCamera, dt: number): void {
    const m = this.mine!;
    // looking down the table from over its front, the glass with the score above it
    const tall = innerWidth < innerHeight;
    const a = tall ? 0.95 : 1.02;
    fill(cam, m.c.m, [0, tall ? 1.16 : 1.1, tall ? -0.1 : 0.0], [0, Math.sin(a), Math.cos(a)], 0.62, tall ? 1.24 : 1.14, m.room.update(dt));
  }

  pose(_: Slot, t: number): Pose {
    return atControls(t, 0.3, 0.06);
  }

  end(): void {
    const m = this.mine;
    if (!m) return;
    this.boards[m.i]!.material = this.idleMat;
    const p = this.sims[m.i]!;
    if (m.on && p.score > 0) this.a.host.send(m.c.at, { k: 'over', v: p.score });
    this.sims[m.i] = new Pinball();
    this.mine = null;
  }

  dispose(): void {
    this.end();
    for (const m of [this.flips, this.balls, this.drops, this.caps, this.rods, this.lamps]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.fields[0]?.geometry.dispose();
    this.boards[0]?.geometry.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of [this.score.t, this.idle.t, this.art.texture]) t.dispose();
  }
}

/** A soft round spot. */
function spotOf(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  s.addColorStop(0, '#fff');
  s.addColorStop(0.32, '#ccc');
  s.addColorStop(0.6, '#3a3a3a');
  s.addColorStop(1, '#000');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
