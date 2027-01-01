// 2.2: the springboard. Pick a way off it, hold to load the spring and let go near the top of the
// bar; in the air hold to roll up and spin, let go to stretch out, and go in straight. Three judges
// mark it (shared/src/play/deck.ts), their cards on the screen by the pool. You fly at once; the
// others see the dive the server tells them about a moment later.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Game, Placed, PlayHost, Records } from '../../play/index.ts';
import type { Spot } from '../../interact.ts';
import { Stage } from '../../play/stage.ts';
import { near } from '../../play/sounds.ts';
import { BOARD, DIVE, FLOATS, diveAir, diveAt, diveTurn, type BoardState, type DiveWay } from '../../../../../shared/src/play/deck.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { RecordWall, canvas, own, signFonts, textureOf } from '../common.ts';
import type { Water } from './water.ts';
import { flying, spring } from './motions.ts';

const WAYS: readonly DiveWay[] = ['front', 'back', 'bomb'];
/** The dip before the jump, and how long a diver is under before they come up (s). */
const DIP = 0.34;
const UNDER = 0.95;
/** The feet stand this far short of the tip. */
const TIP = BOARD.tip - 0.14;

interface Flight {
  id: number;
  p: number;
  way: DiveWay;
  tucks: number[];
  /** Seconds in, from the dip. */
  t: number;
  k: number;
  wet: boolean;
}

export class Springboard implements Game {
  private s: BoardState | null = null;
  private readonly flights: Flight[] = [];
  private stage: Stage | null = null;
  private way: DiveWay = 'front';
  private tuck: HTMLButtonElement | null = null;
  private tucking = false;
  private asked = 0;
  private back = 0;
  private cam = new THREE.Vector3();
  private look = new THREE.Vector3();
  private readonly screen: THREE.CanvasTexture;
  private readonly pen: CanvasRenderingContext2D;
  private readonly trash: { dispose(): void }[] = [];

  constructor(
    private readonly host: PlayHost,
    group: THREE.Group,
    private readonly water: Water,
    private readonly wall: RecordWall,
    /** The board itself, its root at the stand: it bends. */
    private readonly plank: THREE.Object3D,
    at: { x: number; y: number; z: number; w: number; ry: number },
    quality: Quality,
  ) {
    const [c, g] = canvas(quality === 'high' ? 1024 : 512, quality === 'high' ? 512 : 256);
    g.scale(c.width / 1024, c.width / 1024);
    this.pen = g;
    this.screen = textureOf(c);
    const mat = own(new THREE.MeshBasicMaterial({ map: this.screen }), 'judges');
    mat.color.setScalar(1.25);
    const geo = new THREE.PlaneGeometry(at.w, at.w / 2);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(at.x, at.y, at.z);
    m.rotation.y = at.ry;
    m.name = 'pool:judges';
    group.add(m);
    this.trash.push(this.screen, mat, geo);
    this.draw();
    void signFonts().then(() => this.draw());
  }

  fits(at: string): boolean {
    return at === 'board:1';
  }

  /** Who is off the board now: posed here, not as a swimmer. */
  has(id: number): boolean {
    return this.flights.some((f) => f.id === id) || (this.stage !== null && id === this.host.me);
  }

  records(r: Records): void {
    this.wall.hear(r);
  }

  spots(p: THREE.Vector3): Spot[] {
    if (p.y < BOARD.top - 0.5 || Math.abs(p.x - BOARD.x) > 1.2 || p.z < BOARD.stand.z0 - 0.3) return [];
    return [{ key: 'board', x: BOARD.x, z: Math.min(BOARD.tip, p.z), d: 0.2, label: 'Dive', use: () => this.up() }];
  }

  private up(): void {
    if (performance.now() - this.asked < 600) return;
    this.asked = performance.now();
    this.host.send('board:1', { k: 'up' });
  }

  on(_at: string, id: number, ev: PlayEvent[], s: unknown): void {
    this.s = s as BoardState;
    const mine = id === this.host.me;
    for (const e of ev) {
      if (e.k === 'up' && mine) this.begin();
      if (e.k === 'dive') {
        const marks = e.marks as number[];
        if (!mine) this.flights.push({ id, p: e.p as number, way: e.way as DiveWay, tucks: e.tucks as number[], t: 0, k: 0, wet: false });
        // (the cards go up once it's in the water)
        const wait = mine ? 250 : (DIP + diveAir(e.p as number)) * 1000 + 250;
        setTimeout(() => this.draw(), wait);
        if (mine) setTimeout(() => this.marked(e.dive as string, marks, e.points as number), 250);
        this.wall.soon();
      }
    }
  }

  set(_at: string, s: unknown | null): void {
    this.s = s as BoardState | null;
    this.draw();
  }

  private begin(): void {
    const first = !this.stage;
    if (first) {
      this.host.take(this);
      this.stage = new Stage(this.host.ui, 'Springboard', () => this.quit(), 'Get down');
      this.cam.copy(this.host.camera.position);
      this.host.camera.getWorldDirection(this.look).multiplyScalar(4).add(this.cam);
    }
    this.back = 0;
    this.tucking = false;
    this.controls();
  }

  /** On the board: which way, and the spring. */
  private controls(): void {
    const st = this.stage!;
    st.clear();
    st.say('Let go in the light band.');
    const names: Record<DiveWay, [string, string]> = { front: ['Forward', 'Digit1'], back: ['Backward', 'Digit2'], bomb: ['Cannonball', 'Digit3'] };
    const all = WAYS.map((w) => {
      const b = st.button(names[w][0], names[w][1], () => {
        this.way = w;
        for (const [i, x] of all.entries()) x.setAttribute('aria-pressed', String(WAYS[i] === w));
      }, 'play-pick');
      b.setAttribute('aria-pressed', String(w === this.way));
      return b;
    });
    st.power('Hold to spring', (k) => this.jump(Math.round(k * 1000)), 1.15, [DIVE.best[0] / 1000, DIVE.best[1] / 1000]);
  }

  private jump(p: number): void {
    const st = this.stage;
    if (!st) return;
    this.flights.push({ id: this.host.me, p, way: this.way, tucks: [], t: 0, k: 0, wet: false });
    st.clear();
    if (this.way === 'bomb') return st.say('Hold on tight.');
    st.say('Hold to spin, let go to straighten.');
    this.tuck = st.hold('Hold to tuck', ['Space'], (on) => (this.tucking = on), 'primary');
    st.root.focus({ preventScroll: true });
  }

  /** What the judges gave you, and up again or off for a swim. */
  private marked(dive: string, marks: number[], points: number): void {
    const st = this.stage;
    if (!st) return;
    st.shout(`${points} points`, points >= 45 ? 'win' : 'plain', 2.4);
    st.say(`${dive}: ${marks.map((m) => (m / 2).toFixed(1)).join(', ')}`);
    this.host.sounds.chime(0.8, points >= 30);
    if (points >= 60) (this.host.body(this.host.me) ?? null)?.gesture?.('cheer');
    st.clear();
    st.button('Dive again', 'Space', () => {
      this.back = 1;
      this.up();
    }, 'primary');
    st.button('Swim', 'KeyS', () => this.quit());
  }

  /** Where a diver is `f.t` seconds in. */
  private where(f: Flight): Placed & { turn: number; deep: number } {
    const T = diveAir(f.p);
    const t = f.t - DIP;
    const yaw = f.way === 'back' ? Math.PI : 0;
    if (t <= 0) return { x: BOARD.x, y: BOARD.top - 0.2 * Math.sin(Math.min(1, f.t / DIP) * Math.PI), z: TIP, yaw, turn: 0, deep: 0 };
    const a = diveAt(f.p, Math.min(t, T));
    const turn = f.way === 'bomb' ? 0.35 : diveTurn(f.tucks, Math.min(t, T)) * (f.way === 'back' ? -1 : 1);
    const q = Math.min(1, Math.max(0, (t - T) / UNDER));
    // on down through the water, slowing, then up to float
    const down = q > 0 ? 1.7 * Math.sin(Math.min(1, q * 1.15) * Math.PI) : 0;
    return { x: BOARD.x, y: q > 0 ? a.y + (-FLOATS - a.y) * Math.min(1, q * 2.2) - down * 0.5 : a.y, z: TIP + a.out + 0.5 * q, yaw, turn, deep: q };
  }

  placed(id: number): Placed | null {
    if (id === this.host.me) return null;
    const f = this.flights.find((x) => x.id === id);
    return f ? this.where(f) : null;
  }

  update(dt: number, now: number): void {
    this.wall.update(dt, this.host);
    this.stage?.update(dt);
    const me = this.host.me;
    let bend = 0;
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i]!;
      const mine = f.id === me;
      f.t += dt;
      const T = diveAir(f.p);
      const t = f.t - DIP;
      if (mine && t > 0 && t < T && f.way !== 'bomb') {
        // the button, as it's held
        const open = f.tucks.length % 2 === 1;
        if (this.tucking !== open && f.tucks.length < 6) f.tucks.push(Math.round(t * 1000));
      }
      const held = t > 0 && t < T && (f.way === 'bomb' ? t > 0.15 : mine ? f.tucks.length % 2 === 1 : tuckedAt(f.tucks, t));
      f.k += ((held ? 1 : 0) - f.k) * (1 - Math.exp(-dt * 11));
      const w = this.where(f);
      const body = this.host.body(f.id);
      const loud = near(Math.hypot(this.host.camera.position.x - w.x, this.host.camera.position.z - w.z));
      if (t <= 0) {
        bend = Math.sin(Math.min(1, f.t / DIP) * Math.PI);
        body?.hold?.(spring(now / 1000, bend), 0.08);
      } else {
        if (t - dt <= 0) this.host.sounds.spring(loud);
        bend = Math.max(0, 0.5 - t) * Math.sin(t * 34);
        const pose = flying(f.k, Math.min(1, t * 4));
        // (a turn that's done eases to straight as the water takes the body)
        pose.flip = w.deep > 0 ? w.turn * Math.max(0, 1 - w.deep * 1.6) || 1e-5 : w.turn || 1e-5;
        if (w.deep > 0 && Math.abs(w.turn) > Math.PI) pose.flip = (w.turn % (Math.PI * 2)) * Math.max(0, 1 - w.deep * 1.6) || 1e-5;
        body?.hold?.(pose, 0.1);
      }
      if (!f.wet && t >= T) {
        f.wet = true;
        const clean = f.way === 'bomb' ? 1 : Math.min(1, Math.abs(Math.sin(w.turn)) * 1.1 + 0.25);
        this.water.splash(w.x, w.z, clean);
        this.host.sounds.splash(loud * (0.5 + 0.5 * clean), true);
        if (mine) this.send(f, T);
      }
      if (mine) this.host.stand({ x: w.x, y: w.y, z: w.z, yaw: w.yaw });
      if (t > T + UNDER) {
        this.flights.splice(i, 1);
        if (!mine) body?.hold?.(null, 0.3);
        else if (!this.stage) body?.hold?.(null, 0.3);
      }
    }
    this.plank.rotation.x = bend * 0.05;
    if (!this.stage) return;
    const mine = this.flights.find((f) => f.id === me);
    const ch = this.host.body(me);
    if (!mine) {
      const p = this.host.player.position;
      if (this.s?.p?.id === me) {
        // on the end of the board
        const back = this.way === 'back';
        this.host.stand({ x: BOARD.x, y: BOARD.top, z: TIP, yaw: back ? Math.PI : 0 });
        ch?.hold?.(spring(now / 1000, 0), 0.2);
      } else ch?.hold?.({ ...floating(now / 1000), hop: 0.03 * Math.sin(now / 480) }, 0.4);
      void p;
    }
    this.film(dt, mine ?? null);
  }

  private send(f: Flight, T: number): void {
    this.tuck = null;
    this.tucking = false;
    const m: Record<string, number | string> & { k: string } = { k: 'dive', p: f.p, d: WAYS.indexOf(f.way) };
    f.tucks.forEach((v, i) => (m['abcefg'[i]!] = Math.min(v, Math.floor(T * 1000))));
    this.host.send('board:1', m);
  }

  /** From the side, far enough to have the board's end and the water in view, following a dive down. */
  private film(dt: number, f: Flight | null): void {
    const tall = innerHeight > innerWidth * 1.1;
    const p = this.host.player.position;
    const up = this.s?.p?.id === this.host.me || f !== null;
    const away = tall ? 9.4 : 6.6;
    _to.set(BOARD.x + away, up ? 3.5 : 2, BOARD.tip + 2.6);
    _look.set(BOARD.x, f ? THREE.MathUtils.clamp(p.y + 0.85, -0.1, 5) : up ? BOARD.top + 0.55 : 0.1, f ? p.z : up ? BOARD.tip + 0.5 : p.z);
    if (f) _look.y = _look.y * 0.72 + 2.1 * 0.28;
    const a = 1 - Math.exp(-dt * (this.back ? 6 : 3.2));
    this.cam.lerp(_to, a);
    this.look.lerp(_look, 1 - Math.exp(-dt * (f ? 9 : 4)));
    this.host.camera.position.copy(this.cam);
    this.host.camera.lookAt(this.look);
  }

  quit(): void {
    if (!this.stage) return;
    const up = this.s?.p?.id === this.host.me;
    if (up) this.host.send('board:1', { k: 'down' });
    this.stage.close();
    this.stage = null;
    const i = this.flights.findIndex((f) => f.id === this.host.me);
    if (i >= 0) this.flights.splice(i, 1);
    // back along the board, or in the water where you came up
    if (up && i < 0) this.host.stand({ x: BOARD.x, y: BOARD.top, z: BOARD.stand.z1 - 0.4, yaw: Math.PI });
    else {
      const z = Math.max(BOARD.tip + 1.5, this.host.player.position.z);
      this.host.stand({ x: BOARD.x, y: -FLOATS, z, yaw: 0 });
    }
    this.host.free(this);
  }

  left(): void {
    this.quit();
    for (const f of this.flights) this.host.body(f.id)?.hold?.(null);
    this.flights.length = 0;
  }

  /** The judges' screen: the last dive, its three marks and what it came to. */
  private draw(): void {
    const g = this.pen;
    const l = this.s?.last ?? null;
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#0a1838');
    bg.addColorStop(1, '#0a2c44');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 512);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#35e4f0';
    g.font = 'italic 800 54px Kanit, sans-serif';
    g.fillText('SPRINGBOARD', 44, 62);
    g.fillStyle = 'rgba(160,220,255,0.18)';
    g.fillRect(44, 102, 936, 3);
    if (!l) {
      g.fillStyle = '#e8f4ff';
      g.font = '600 46px Rubik, sans-serif';
      g.fillText('No dives yet today.', 44, 220, 930);
      g.fillStyle = '#9fc4e0';
      g.font = '500 38px Rubik, sans-serif';
      g.fillText('Up the stairs and off the end.', 44, 284, 930);
      g.fillText('Three judges, no mercy.', 44, 336, 930);
    } else {
      g.fillStyle = '#e8f4ff';
      g.font = '700 50px Rubik, sans-serif';
      g.fillText(l.name, 44, 152, 560);
      g.fillStyle = '#9fc4e0';
      g.font = '500 38px Rubik, sans-serif';
      g.fillText(l.dive, 44, 206, 560);
      l.marks.forEach((m, i) => {
        const x = 44 + i * 196;
        g.fillStyle = '#f2f6fb';
        g.beginPath();
        g.roundRect(x, 258, 176, 196, 14);
        g.fill();
        g.fillStyle = '#0a1838';
        g.textAlign = 'center';
        g.font = '700 92px "Barlow Condensed", Rubik, sans-serif';
        g.fillText((m / 2).toFixed(1), x + 88, 360);
      });
      g.textAlign = 'right';
      g.fillStyle = '#ffcf4a';
      g.font = '700 190px "Barlow Condensed", Rubik, sans-serif';
      g.fillText(String(l.points), 984, 344);
      g.font = '600 36px Rubik, sans-serif';
      g.fillText('points', 980, 448);
    }
    this.screen.needsUpdate = true;
  }

  dispose(): void {
    this.left();
    for (const t of this.trash) t.dispose();
  }
}

const tuckedAt = (tucks: readonly number[], t: number): boolean => {
  for (let i = 0; i < tucks.length; i += 2) if (t * 1000 >= tucks[i]! && t * 1000 < (tucks[i + 1] ?? Infinity)) return true;
  return false;
};
/** Back at the top, treading water for the marks. */
const floating = (t: number) => ({
  handR: { at: [-0.66, -0.45, 0.4 + 0.1 * Math.sin(t * 3)] as [number, number, number], elbow: [-0.7, -0.6, -0.6] as [number, number, number], palm: [0, -1, 0] as [number, number, number], fist: 0.05 },
  handL: { at: [-0.66, -0.45, 0.4 - 0.1 * Math.sin(t * 3)] as [number, number, number], elbow: [-0.7, -0.6, -0.6] as [number, number, number], palm: [0, -1, 0] as [number, number, number], fist: 0.05 },
  flip: 1e-5,
});
const _to = new THREE.Vector3();
const _look = new THREE.Vector3();
