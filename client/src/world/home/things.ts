// 2.2: the things in an apartment that anybody there can work (shared/src/play/home.ts): the
// television's channels, the jukebox, the piano (played on its keys, heard by everyone over), a pinch
// of food for the fish; and the telescope, which is only for whoever looks through it.

import * as THREE from 'three';
import type { HomeSlot } from '../../../../shared/src/estate.ts';
import type { PlayEvent } from '../../../../shared/src/play/protocol.ts';
import { CHANNELS, PIANO, RECORDS, noteOut, notesIn, type MusicState, type PianoState, type TvState } from '../../../../shared/src/play/home.ts';
import { Piano } from '../../audio/piano.ts';
import { jukeboxAt, type Jukebox } from '../../audio/records.ts';
import { el } from '../../ui/kit.ts';
import { serverNow } from '../../net/clock.ts';
import type { Person } from '../characters.ts';
import type { Spot } from '../interact.ts';
import type { Pose } from '../gestures.ts';
import type { Game, Placed, PlayHost } from '../play/index.ts';
import { Stage } from '../play/stage.ts';
import type { Furnished } from './furnish.ts';
import { APT, type SlotPlace } from './plan.ts';
import './home.css';

const KINDS = ['tv', 'music', 'piano', 'tank'] as const;
type Kind = (typeof KINDS)[number];
/** The bench, before the keys (the piano's frame). */
const BENCH = { z: 1.2, top: 0.5 };
/** The computer's keys for the piano's, from its lowest: the white ones along A, the black ones over them. */
const KEYS: Record<string, number> = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyR: 5, KeyF: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, BracketLeft: 17, Quote: 18 };
const BLACK = new Set([1, 3, 6, 8, 10]);
/** How long the notes you strike are gathered before they're sent (ms). */
const GATHER = 420;

/** At the keys: each hand wandering over its half of them, the fingers coming down. */
function atKeys(t: number, busy: boolean): Pose {
  const k = busy ? 1 : 0;
  const hand = (side: 1 | -1, w: number, p: number) => ({
    at: [side * (0.17 + k * 0.07 * Math.sin(t * w + p)), -0.31 + k * 0.022 * Math.max(0, Math.sin(t * w * 4.1 + p)), 0.4] as [number, number, number],
    elbow: [side * 0.55, -0.85, -0.25] as [number, number, number],
    palm: [0, -1, 0.05] as [number, number, number],
    fingers: [-side * 0.08, -0.22, 1] as [number, number, number],
    fist: 0.28 + k * 0.1 * Math.sin(t * w * 4.1 + p),
  });
  return { handL: hand(1, 1.3, 0.4), handR: hand(-1, 1.9, 2.1), torso: [0.06 + k * 0.02 * Math.sin(t * 1.4), 0, k * 0.03 * Math.sin(t * 0.9)], head: [0.24, k * 0.1 * Math.sin(t * 0.7), 0] };
}

const at = (p: SlotPlace, x: number, z: number) => ({ x: p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw), z: p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw) });

export class HomeThings implements Game {
  private apt = 0;
  private flat: Furnished | null = null;
  private tv = 1;
  private music: MusicState = { t: 0, at: 0 };
  private keys: PianoState = { p: null, tune: 0 };
  private juke: Jukebox | null = null;
  private piano: { sound: Piano; pan: PannerNode; x: number; z: number } | null = null;
  private joining = 0;
  /** You at the piano: the notes not sent yet. */
  private mine: { st: Stage; notes: string; from: number; last: number; struck: number; keys: HTMLButtonElement[]; tune: HTMLButtonElement } | null = null;
  private scope: { st: Stage; yaw: number; pitch: number; fov: number; was: number; from: THREE.Vector3 } | null = null;
  /** When whoever's at the piano last struck a key (their hands follow). */
  private heard = 0;
  private t = 0;

  constructor(private readonly host: PlayHost) {}

  /** The apartment you're in, as it's furnished. */
  furnish(apt: number, flat: Furnished): void {
    if (apt !== this.apt) this.reset();
    this.apt = apt;
    this.flat = flat;
    flat.channel?.tune(this.tv);
  }

  private reset(): void {
    this.quit();
    this.tv = 1;
    this.music = { t: 0, at: 0 };
    this.keys = { p: null, tune: 0 };
    this.juke?.dispose();
    this.juke = null;
    this.piano?.sound.dispose();
    this.piano?.pan.disconnect();
    this.piano = null;
  }

  private place(slot: HomeSlot): SlotPlace | null {
    return this.flat?.stands.get(slot)?.at ?? null;
  }
  private id(kind: Kind): string {
    return `apt:${this.apt}:${kind}`;
  }
  private kind(id: string): Kind | undefined {
    return KINDS.find((k) => id === this.id(k));
  }

  fits(id: string): boolean {
    return this.kind(id) !== undefined;
  }

  set(id: string, s: unknown | null): void {
    const k = this.kind(id);
    if (k === 'tv') {
      this.tv = (s as TvState | null)?.c ?? 1;
      this.flat?.channel?.tune(this.tv);
    } else if (k === 'music') this.music = (s as MusicState | null) ?? { t: 0, at: 0 };
    else if (k === 'piano') this.seat((s as PianoState | null) ?? { p: null, tune: 0 });
  }

  on(id: string, who: number, ev: PlayEvent[], s: unknown): void {
    this.set(id, s);
    const k = this.kind(id);
    for (const e of ev) {
      if (e.k === 'feed') this.flat?.tank?.feed();
      // (your own notes you heard as you struck them)
      else if (e.k === 'keys' && e.by !== this.host.me) {
        let wait = 0;
        for (const n of notesIn(e.s) ?? []) this.sound()?.strike(n.key, (wait += n.wait) / 1000);
        this.heard = this.t;
      }
    }
    if (k === 'tv' || k === 'music') this.host.sounds.click(0.5);
    if (k !== 'piano') return;
    if (this.keys.p?.id === this.host.me && !this.mine && this.joining && who === this.host.me) this.sit();
    else if (this.mine && this.keys.p?.id !== this.host.me) this.getUp();
  }

  private seat(s: PianoState): void {
    const was = this.keys.p?.id;
    this.keys = s;
    if (was && was !== s.p?.id && was !== this.host.me) this.host.body(was)?.hold(null);
    this.mine?.tune.setAttribute('aria-pressed', String(s.tune > 0));
  }

  // --- what E offers ----------------------------------------------------------------------------------------

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    const offer = (slot: HomeSlot, x: number, z: number, reach: number, key: string, label: string, use: () => void) => {
      const s = this.place(slot);
      if (!s) return;
      const q = at(s, x, z);
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (d < reach) out.push({ key: `home:use:${key}`, x: s.x, z: s.z, d: d * 0.5, label, use });
    };
    const next = (this.tv + 1) % CHANNELS.length;
    offer('tv', 0, 0.8, 1.5, 'tv', next ? `${this.tv ? 'Change the channel' : 'Turn on the television'} · ${CHANNELS[next]}` : 'Turn off the television', () => void this.host.send(this.id('tv'), { k: 'tune', c: next }));
    const rec = (this.music.t + 1) % RECORDS.length;
    offer('jukebox', 0, 0.8, 1.2, 'music', rec ? `Play a record · ${RECORDS[rec]}` : 'Stop the music', () => void this.host.send(this.id('music'), { k: 'put', t: rec }));
    offer('aquarium', 0, 1.1, 1.5, 'tank', 'Feed the fish', () => void this.host.send(this.id('tank'), { k: 'feed' }));
    if (!this.keys.p)
      offer('piano', 0, BENCH.z, 1.3, 'piano', 'Play the piano', () => {
        if (this.host.send(this.id('piano'), { k: 'join' })) this.joining = this.t + 4;
      });
    offer('telescope', 0, -0.5, 1.2, 'scope', 'Look through the telescope', () => this.look());
    return out;
  }

  // --- the piano ----------------------------------------------------------------------------------------------

  private sound(): Piano | null {
    const s = this.place('piano');
    const sfx = this.host.sfx;
    if (!s || !sfx) return null;
    if (this.piano && (this.piano.x !== s.x || this.piano.z !== s.z)) {
      this.piano.sound.dispose();
      this.piano.pan.disconnect();
      this.piano = null;
    }
    if (!this.piano) {
      const ctx = sfx.audio;
      const pan = ctx.createPanner();
      pan.panningModel = 'equalpower';
      pan.distanceModel = 'inverse';
      pan.refDistance = 2.5;
      pan.rolloffFactor = 1.1;
      pan.positionX.value = s.x;
      pan.positionY.value = 1.1;
      pan.positionZ.value = s.z;
      pan.connect(sfx.out);
      this.piano = { sound: new Piano(ctx, pan, () => (serverNow() - this.keys.tune) / 1000), pan, x: s.x, z: s.z };
    }
    return this.piano.sound;
  }

  private sit(): void {
    this.joining = 0;
    const s = this.place('piano');
    if (!s) return;
    this.host.take(this);
    const st = new Stage(this.host.ui, 'Piano', () => this.leave(), 'Get up');
    const board = el('div', 'home-keys');
    const keys: HTMLButtonElement[] = [];
    let white = 0;
    const whites = Array.from({ length: PIANO.keys }, (_, i) => i).filter((i) => !BLACK.has((PIANO.low + i) % 12)).length;
    for (let i = 0; i < PIANO.keys; i++) {
      const dark = BLACK.has((PIANO.low + i) % 12);
      const b = el('button', `home-key${dark ? ' dark' : ''}`);
      b.type = 'button';
      b.tabIndex = -1;
      b.setAttribute('aria-label', `Key ${i + 1}`);
      const w = 100 / whites;
      b.style.setProperty('left', `${dark ? white * w - w * 0.3 : white * w}%`);
      b.style.setProperty('width', `${dark ? w * 0.6 : w}%`);
      const code = Object.keys(KEYS).find((k) => KEYS[k] === i);
      if (code) b.append(el('span', 'kc', { Semicolon: ';', BracketLeft: '[', Quote: "'" }[code] ?? code.slice(3)));
      if (!dark) white++;
      keys.push(b);
      board.append(b);
    }
    // (a finger slid along the keys plays each it comes to)
    const held = new Map<number, number>();
    const under = (e: PointerEvent) => keys.indexOf(document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('.home-key') as HTMLButtonElement);
    board.addEventListener('pointerdown', (e) => {
      const i = under(e);
      if (i < 0) return;
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      held.set(e.pointerId, i);
      this.strike(i);
    });
    board.addEventListener('pointermove', (e) => {
      const was = held.get(e.pointerId);
      if (was === undefined) return;
      const i = under(e);
      if (i >= 0 && i !== was) {
        held.set(e.pointerId, i);
        this.strike(i);
      }
    });
    for (const k of ['pointerup', 'pointercancel'] as const) board.addEventListener(k, (e) => held.delete(e.pointerId));
    const down = new Set<string>();
    st.onKey = (code, on) => {
      const i = KEYS[code];
      if (i === undefined) return;
      if (!on) down.delete(code);
      else if (!down.has(code)) {
        down.add(code);
        this.strike(i);
      }
    };
    st.row.classList.add('home-keys-row');
    st.row.append(board);
    const tune = st.button('Play a tune', 'Space', () => this.host.send(this.id('piano'), { k: 'tune', on: this.keys.tune ? 0 : 1 }), 'play-pick');
    const fingers = matchMedia('(pointer: coarse)').matches;
    st.say(fingers ? 'Tap the keys, or slide along them.' : 'The keys are A to ’ along the middle row, the black ones above them.');
    this.mine = { st, notes: '', from: 0, last: 0, struck: -9, keys, tune };
    this.host.stand(this.benched(s));
    this.host.player.character.setMotion(0);
    this.sound()?.warm();
  }

  private benched(s: SlotPlace): Placed {
    const q = at(s, 0, BENCH.z);
    return { x: q.x, y: 0, z: q.z, yaw: s.yaw + Math.PI, sit: BENCH.top };
  }

  private strike(i: number): void {
    const m = this.mine;
    if (!m) return;
    if (this.keys.tune) this.host.send(this.id('piano'), { k: 'tune', on: 0 });
    this.sound()?.strike(PIANO.low + i);
    const now = performance.now();
    if (!m.notes) m.from = m.last = now;
    if (m.notes.length < PIANO.batch * 2) m.notes += noteOut(PIANO.low + i, now - m.last);
    m.last = now;
    m.struck = this.heard = this.t;
    const key = m.keys[i]!;
    key.classList.remove('hit');
    void key.offsetWidth;
    key.classList.add('hit');
  }

  private leave(): void {
    if (this.scope) return this.lookAway();
    if (!this.mine) return;
    this.getUp();
    this.host.send(this.id('piano'), { k: 'leave' });
  }

  private getUp(): void {
    const m = this.mine;
    this.mine = null;
    this.joining = 0;
    if (!m) return;
    m.st.close();
    const s = this.place('piano');
    if (s) {
      // (off the end of the bench, clear of the keys)
      const q = at(s, 0.75, BENCH.z + 0.35);
      this.host.stand({ x: q.x, y: 0, z: q.z, yaw: s.yaw + Math.PI });
    }
    this.host.free(this);
  }

  // --- the telescope ---------------------------------------------------------------------------------------------

  private look(): void {
    const s = this.place('telescope');
    if (!s || this.scope) return;
    this.host.take(this);
    const cam = this.host.camera;
    const st = new Stage(this.host.ui, 'Telescope', () => this.leave());
    st.root.append(el('div', 'home-scope'));
    st.root.classList.add('home-scoped');
    st.say('Drag to look about the city.');
    const e = at(s, 0, 0.5);
    // (by the window it looks out past the glass)
    const from = new THREE.Vector3(e.x, 1.75, e.z);
    if (Math.abs(from.x - APT.x1) < 2.2 && Math.sin(s.yaw) > 0.5) from.x = APT.x1 + 0.3;
    if (Math.abs(from.z - APT.z0) < 2.2 && Math.cos(s.yaw) < -0.5) from.z = APT.z0 - 0.3;
    const o = { st, yaw: s.yaw, pitch: 0.03, fov: 9, was: cam.fov, from };
    this.scope = o;
    st.onDrag = (dx, dy) => {
      o.yaw += dx * 0.00005 * o.fov;
      o.pitch = Math.max(-0.7, Math.min(0.6, o.pitch + dy * 0.00005 * o.fov));
    };
    st.onWheel = (dy) => zoom.set(Math.max(0, Math.min(100, zoom.value - dy * 0.05)));
    const zoom = st.slider('Closer', ['KeyQ', 'KeyE'], { min: 0, max: 100, value: 10, step: 60 }, (v) => (o.fov = 16 * 0.18 ** (v / 100)));
    o.fov = 16 * 0.18 ** 0.1;
    this.host.player.character.root.visible = false;
  }

  private lookAway(): void {
    const o = this.scope;
    this.scope = null;
    if (!o) return;
    o.st.close();
    const cam = this.host.camera;
    cam.fov = o.was;
    cam.updateProjectionMatrix();
    this.host.player.character.root.visible = true;
    this.host.free(this);
  }

  // --- every frame ---------------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.t += dt;
    if (this.joining && this.t > this.joining) this.joining = 0;
    const box = this.place('jukebox');
    if (this.music.t && box && this.host.sfx) {
      this.juke ??= jukeboxAt(this.host.sfx, box, () => serverNow() / 1000);
      this.juke?.move(box);
      this.juke?.put(this.music.t, this.music.at / 1000);
    } else this.juke?.put(0, 0);
    this.juke?.update();
    // the piano: its strings drawn while somebody's at it, its tune if it's playing one
    const who = this.keys.p;
    if (who) {
      const sound = this.sound();
      if (this.keys.tune) sound?.update();
      else sound?.warm();
      const body = this.host.body(who.id) as Person | undefined;
      const busy = this.keys.tune > 0 || this.t - this.heard < 0.7;
      if (who.id !== this.host.me || this.mine) body?.hold(atKeys(this.t, busy), 0.2);
    }
    const m = this.mine;
    if (m) {
      m.st.update(dt);
      if (m.notes && performance.now() - m.from > GATHER) {
        this.host.send(this.id('piano'), { k: 'keys', s: m.notes });
        m.notes = '';
      }
      const s = this.place('piano');
      if (s) {
        // over your shoulder: the keys, the strings and the room
        const c = at(s, -1.15, BENCH.z + 1.25);
        const l = at(s, 0.1, 0.35);
        const cam = this.host.camera;
        const k = 1 - Math.exp(-dt * 5);
        cam.position.lerp(_v.set(c.x, 1.85, c.z), k);
        this.gaze.lerp(_v.set(l.x, 0.85, l.z), this.gaze.lengthSq() ? k : 1);
        cam.lookAt(this.gaze);
      }
    }
    const o = this.scope;
    if (o) {
      o.st.update(dt);
      const keys = o.st.keys;
      const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      const y = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
      o.yaw -= x * dt * 0.03 * o.fov;
      o.pitch = Math.max(-0.7, Math.min(0.6, o.pitch + y * dt * 0.025 * o.fov));
      const cam = this.host.camera;
      cam.position.copy(o.from);
      if (cam.fov !== o.fov) {
        cam.fov = o.fov;
        cam.updateProjectionMatrix();
      }
      cam.lookAt(_v.set(o.from.x + Math.sin(o.yaw) * Math.cos(o.pitch), o.from.y + Math.sin(o.pitch), o.from.z + Math.cos(o.yaw) * Math.cos(o.pitch)));
    }
  }
  private readonly gaze = new THREE.Vector3();

  placed(id: number): Placed | null {
    const s = this.place('piano');
    return s && this.keys.p?.id === id ? this.benched(s) : null;
  }

  quit(): void {
    this.leave();
  }
  left(): void {
    this.reset();
    this.flat = null;
  }
  dispose(): void {
    this.reset();
  }
}

const _v = new THREE.Vector3();
