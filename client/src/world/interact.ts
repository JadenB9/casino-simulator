// Walking up to things. The nearest station within 1.6 m in front of the player gets a prompt
// ("Press E · Blackjack · $5–$5,000"); E sits down there: the camera flies to the game's play pose
// and onEnter fires. Leaving (Esc, or exitTable() from the app) flies back behind the player (or,
// in first person, to their eyes).
// The cashier works the same way but only fires onCashier; the app opens the bank over the floor.
// Other things to walk up to (a seat, a waiter, a teller window) come from spot providers (the
// floor's life, world/life/): the nearest of everything gets the prompt, and E uses it.

import * as THREE from 'three';
import { el } from '../ui/kit.ts';
import { isTyping, overlayCount } from '../ui/keyboard.ts';
import type { Player } from './player.ts';
import type { WorldStation } from './stations.ts';
import { playPoseWorld } from './stations.ts';
import type { CashierPoint } from './contract.ts';
import { isKey, keyLabel } from '../ui/keys.ts';

const REACH = 1.6;
/** In front: the cosine of the widest angle off the facing or the camera's look (about 75 degrees). */
const FACING = 0.26;
/**
 * A station within this much (m) of the nearest spot wins the prompt: at a video poker machine set
 * into the bar the bartender's Order would otherwise always win (the counter is right there), and
 * at a computer the desk chair's Sit took the place of playing it.
 */
const STATION_FIRST = 0.5;
const FLY_IN = 0.9;
/**
 * Flying in to a seat and back out, the path rises this much per metre in the middle (at most
 * ARC_MAX): a straight line from behind the player to a computer's screen went through the gaming
 * chair's headrest for a frame.
 */
const ARC = 0.12;
const ARC_MAX = 0.6;
const FLY_OUT = 0.75;
const AIM = 0.6;

/** Something else to walk up to, offered by a spot provider. */
export interface Spot {
  /** The same while it's the same thing (the prompt isn't redrawn while it stays). */
  key: string;
  /** Its point nearest the player, and how far the player is from it. */
  x: number;
  z: number;
  d: number;
  /** What E does there, for the prompt ("Sit", "Bank", "Order a drink"). */
  label: string;
  /** Offered whichever way the player faces (the seat they're sitting on). */
  any?: boolean;
  /** Only when there's nothing else here to do (your furniture's own sheet, after sitting on it). */
  last?: boolean;
  use(): void;
}

export type SpotProvider = (player: THREE.Vector3, heading: number) => Iterable<Spot>;

type Target = { kind: 'station'; station: WorldStation; d: number } | { kind: 'cashier'; d: number } | { kind: 'spot'; spot: Spot; d: number };

/**
 * v8: what the prompt says for something in reach: what E does (a verb first) and what that's
 * about, or '' for nothing more. A spot's label carries its own second part after a ' · '
 * ("Browse · Fur Coat").
 */
export function promptText(t: { kind: 'station'; station: { name: string; limits: string } } | { kind: 'cashier' } | { kind: 'spot'; spot: { label: string } }): [string, string] {
  if (t.kind === 'station') return [`Play ${t.station.name}`, t.station.limits];
  if (t.kind === 'cashier') return ['Visit the cashier', ''];
  const cut = t.spot.label.indexOf(' · ');
  return cut < 0 ? [t.spot.label, ''] : [t.spot.label.slice(0, cut), t.spot.label.slice(cut + 3)];
}

export class Interact {
  private prompt = el('div', 'world-prompt');
  private enterCbs = new Set<(s: WorldStation) => void>();
  private cashierCbs = new Set<() => void>();
  private current: Target | null = null;
  private readonly providers = new Set<SpotProvider>();
  /** The cage's own prompt; off while tellers at its windows take the customers (world/life/). */
  cashierPrompt = true;
  /** 2.1: a machine one of the casino's guests is playing (world/life/guests.ts): not offered meanwhile. */
  held: (station: string) => boolean = () => false;
  seated: WorldStation | null = null;
  private fly: { from: THREE.Vector3; fromT: THREE.Vector3; to: THREE.Vector3; toT: THREE.Vector3; t: number; dur: number; lift: number; done: () => void } | null = null;
  private readonly look = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();

  constructor(
    private readonly stations: WorldStation[],
    private readonly cashier: CashierPoint,
    private readonly player: Player,
    private readonly camera: THREE.PerspectiveCamera,
    ui: HTMLElement,
    private readonly onEscape: (() => void) | undefined,
  ) {
    this.prompt.hidden = true;
    this.prompt.setAttribute('role', 'status');
    ui.append(this.prompt);
    addEventListener('keydown', this.onKey);
  }

  onEnter(cb: (s: WorldStation) => void): () => void {
    this.enterCbs.add(cb);
    return () => this.enterCbs.delete(cb);
  }

  onCashier(cb: () => void): () => void {
    this.cashierCbs.add(cb);
    return () => this.cashierCbs.delete(cb);
  }

  /** The station the player would enter with E right now (null when none). */
  get focus(): WorldStation | null {
    return this.current?.kind === 'station' ? this.current.station : null;
  }

  /** What E would do at a provider's spot right now ("Sit"), or null. */
  get spot(): string | null {
    return this.current?.kind === 'spot' ? this.current.spot.label : null;
  }

  /** Offer more things to walk up to; the returned function takes them back. */
  spots(fn: SpotProvider): () => void {
    this.providers.add(fn);
    return () => this.providers.delete(fn);
  }

  /** What E at the cashier does (a teller window's own E comes through here). */
  useCashier(): void {
    for (const cb of this.cashierCbs) cb();
  }

  update(dt: number): void {
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.from, f.to, k);
      // over whatever stands between (a gaming chair's back, a table's chair): an arc, not a line
      this.camera.position.y += 4 * k * (1 - k) * f.lift;
      this.look.lerpVectors(f.fromT, f.toT, k);
      this.camera.lookAt(this.look);
      if (f.t >= 1) {
        this.fly = null;
        f.done();
      }
      return;
    }
    if (this.seated || !this.player.isEnabled) {
      this.show(null);
      return;
    }
    this.show(this.pick());
  }

  /** Sit down at a station: fly the camera in and tell the app. */
  enter(s: WorldStation, seat: number | null = null): void {
    if (this.seated) return;
    this.seated = s;
    this.show(null);
    this.player.setEnabled(false);
    this.player.character.root.visible = false;
    const pose = playPoseWorld(s, seat);
    this.flyTo(pose.position, pose.target, FLY_IN, () => {}, ARC);
    for (const cb of this.enterCbs) cb(s);
  }

  /**
   * Point the camera at a seat's own view of the table you're at (craps looks at its end, the
   * arc tables at their spot). Starts from wherever the camera is, so it can take over the
   * fly-in halfway.
   */
  aim(seat: number): void {
    if (!this.seated) return;
    const pose = playPoseWorld(this.seated, seat);
    this.flyTo(pose.position, pose.target, AIM, () => {});
  }

  /**
   * Leave the table: fly back behind the player, or in first person to their eyes, and hand the
   * controls back. Flying to the eyes the camera would meet the character face on, so it stays
   * out of sight until the camera is in its head.
   */
  exit(): Promise<void> {
    if (!this.seated) return Promise.resolve();
    this.seated = null;
    const eyes = this.player.view === 'first';
    this.player.character.root.visible = !eyes;
    const back = this.player.followPose();
    return new Promise((resolve) =>
      this.flyTo(
        back.position,
        back.target,
        FLY_OUT,
        () => {
          this.player.character.root.visible = true;
          this.player.setEnabled(true);
          resolve();
        },
        ARC,
      ),
    );
  }

  dispose(): void {
    removeEventListener('keydown', this.onKey);
    this.prompt.remove();
  }

  /** Fly the camera to a pose; `arc` (m per metre flown, at most ARC_MAX) lifts the middle of the path. */
  private flyTo(to: THREE.Vector3, toT: THREE.Vector3, dur: number, done: () => void, arc = 0): void {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const from = this.camera.position.clone();
    const fromT = from.clone().addScaledVector(dir, from.distanceTo(toT));
    const lift = Math.min(ARC_MAX, from.distanceTo(to) * arc);
    this.fly = { from, fromT, to: to.clone(), toT: toT.clone(), t: 0, dur, lift, done };
  }

  /**
   * The closest thing within reach and roughly in front of the player: in front of the way they
   * face, or of the way the camera looks (you walk along a counter and look at it with the mouse;
   * the body still faces the way you were walking).
   */
  private pick(): Target | null {
    const p = this.player.position;
    const fx = Math.sin(this.player.heading);
    const fz = Math.cos(this.player.heading);
    this.camera.getWorldDirection(this.ahead);
    const cl = Math.hypot(this.ahead.x, this.ahead.z) || 1;
    const cx = this.ahead.x / cl;
    const cz = this.ahead.z / cl;
    let best: Target | null = null;
    const consider = (qx: number, qz: number, d: number, t: Target, any = false) => {
      if (d > REACH) return;
      const dx = qx - p.x;
      const dz = qz - p.z;
      const len = Math.hypot(dx, dz);
      // in front: within about 75 degrees of where the player faces or the camera looks (or
      // practically touching)
      if (!any && len > 0.5 && (dx * fx + dz * fz) / len < FACING && (dx * cx + dz * cz) / len < FACING) return;
      if (!best || rank(t) < rank(best)) best = t;
    };
    const rank = (t: Target) => (t.kind === 'spot' ? t.d + STATION_FIRST + (t.spot.last ? REACH : 0) : t.d);
    for (const s of this.stations) {
      const a = s.anchor.position;
      const c = Math.cos(s.yaw);
      const sn = Math.sin(s.yaw);
      const rx = p.x - a.x;
      const rz = p.z - a.z;
      const lx = rx * c - rz * sn;
      const lz = rx * sn + rz * c;
      const hx = s.footprint.width / 2;
      const hz = s.footprint.depth / 2;
      const qx = Math.max(-hx, Math.min(hx, lx));
      const qz = Math.max(-hz, Math.min(hz, lz));
      const d = Math.hypot(lx - qx, lz - qz);
      if (d > REACH || this.held(s.id)) continue;
      // nearest point back in world space
      const wx = a.x + qx * c + qz * sn;
      const wz = a.z - qx * sn + qz * c;
      consider(wx, wz, d, { kind: 'station', station: s, d });
    }
    if (this.cashierPrompt) {
      const cd = Math.max(0, Math.hypot(p.x - this.cashier.position.x, p.z - this.cashier.position.z) - 0.6);
      consider(this.cashier.position.x, this.cashier.position.z - 0.6, cd, { kind: 'cashier', d: cd });
    }
    for (const provide of this.providers) {
      for (const spot of provide(p, this.player.heading)) consider(spot.x, spot.z, spot.d, { kind: 'spot', spot, d: spot.d }, spot.any);
    }
    return best;
  }

  private show(t: Target | null): void {
    const cur = this.current;
    const same =
      t &&
      cur &&
      t.kind === cur.kind &&
      (t.kind === 'cashier' || (t.kind === 'station' && cur.kind === 'station' && t.station === cur.station) || (t.kind === 'spot' && cur.kind === 'spot' && t.spot.key === cur.spot.key && t.spot.label === cur.spot.label));
    this.current = t;
    if (same) return;
    this.prompt.replaceChildren();
    if (!t) {
      this.prompt.hidden = true;
      return;
    }
    // v8: the key, what it does there ("Play Blackjack", "Sit", "Order a drink") and, quieter on a
    // line of its own, what that's about ("$5–$5,000"); read out (and seen by the checks) as the
    // one line it always was: "Press E · Play Blackjack · $5–$5,000"
    const [act, what] = promptText(t);
    this.prompt.append(el('span', 'world-prompt-vh', 'Press '), el('span', 'world-key', keyLabel('interact')), el('span', 'world-prompt-vh', ' · '), el('span', 'world-prompt-act', act));
    if (what) this.prompt.append(el('span', 'world-prompt-vh', ' · '), el('span', 'world-prompt-what', what));
    this.prompt.classList.toggle('two', !!what);
    this.prompt.hidden = false;
  }

  private onKey = (e: KeyboardEvent): void => {
    if (isTyping(e)) return;
    // (a key typed into an open panel, the map say, still bubbles up to here: not for us)
    if (isKey(e, 'interact') && !e.repeat && !this.seated && !this.fly && this.player.isEnabled && this.current && overlayCount() === 0) {
      // (the press is used up here: whatever it starts mustn't hear it too, or E into a car would be
      // E out of it in the same moment: the car's own E gets you out)
      e.preventDefault();
      e.stopImmediatePropagation();
      const t = this.current;
      if (t.kind === 'station') this.enter(t.station);
      else if (t.kind === 'spot') t.spot.use();
      else this.useCashier();
      return;
    }
    if (e.code === 'Escape' && this.seated && !this.fly) {
      if (this.onEscape) this.onEscape();
      else void this.exit();
    }
  };
}
