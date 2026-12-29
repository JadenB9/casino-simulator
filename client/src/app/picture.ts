// The picture coming back. A phone takes a page's graphics away when it needs the memory (iPhones do
// it to a page left in the background), and a page that has lost them stays black: the floor's baked
// light and a good part of its models are let go once the GPU has them, so there is nothing left to
// draw again from. So the page loads afresh, by itself, once it is in view, and puts you back where
// you were: on the floor where you stood, or at the table you had, whose seat the server holds for
// two minutes. Should it keep happening, it stops and says so rather than going round and round.

import type { TableChoice } from '../ui/lobby/index.ts';

/** Where the player was when the picture went. */
export interface Spot {
  x: number;
  z: number;
  yaw: number;
  table?: { station: string; choice: TableChoice };
}

const SPOT_KEY = 'casino.back';
const LOST_KEY = 'casino.lost';
/** A spot older than this is no longer where you are: the menu, as on any visit. */
const SPOT_MS = 10 * 60_000;
/** This many losses in this long, and the next one waits for the player. */
export const LOST_MAX = 3;
export const LOST_MS = 4 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function tabStore(): Store | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

function read<T>(store: Store | null, key: string): T | null {
  try {
    return JSON.parse(store?.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(store: Store | null, key: string, value: unknown): boolean {
  try {
    store?.setItem(key, JSON.stringify(value));
    return store !== null;
  } catch {
    return false;
  }
}

/** Note where the player was, for the page that comes next. */
export function leaveSpot(spot: Spot, now = Date.now(), store = tabStore()): void {
  write(store, SPOT_KEY, { ...spot, at: now });
}

/** The spot the last page left, once only; null on an ordinary visit. */
export function takeSpot(now = Date.now(), store = tabStore()): Spot | null {
  const s = read<Spot & { at: number }>(store, SPOT_KEY);
  store?.removeItem(SPOT_KEY);
  if (!s || ![s.x, s.z, s.yaw, s.at].every(Number.isFinite) || now - s.at > SPOT_MS || s.at > now) return null;
  const { at: _, ...spot } = s;
  return spot;
}

/** Count a loss. True if the page may load itself again; false when it has been round too often. */
export function countLoss(now = Date.now(), store = tabStore()): boolean {
  const before = read<number[]>(store, LOST_KEY);
  const recent = (Array.isArray(before) ? before : []).filter((t) => now - t < LOST_MS && t <= now);
  // with nowhere to count, one reload could follow another for ever
  return write(store, LOST_KEY, [...recent, now]) && recent.length < LOST_MAX;
}

export interface PictureOpts {
  canvas: HTMLCanvasElement;
  /** Where the player is, or null in the menu and at the login (where a fresh page lands anyway). */
  spot: () => Spot | null;
  /** The graphics are gone: stop drawing, and put the loading screen up. */
  onLost: () => void;
  /** Gone too many times in a row: say so. */
  onGiveUp: () => void;
  reload?: () => void;
}

/** Watch for the graphics being taken away, and bring them back. */
export function keepPicture(opts: PictureOpts): void {
  let lost = false;
  const back = () => {
    if (!lost || document.visibilityState === 'hidden') return;
    document.removeEventListener('visibilitychange', back);
    if (!countLoss()) return opts.onGiveUp();
    const spot = opts.spot();
    if (spot) leaveSpot(spot);
    (opts.reload ?? (() => location.reload()))();
  };
  opts.canvas.addEventListener('webglcontextlost', () => {
    if (lost) return;
    lost = true;
    opts.onLost();
    document.addEventListener('visibilitychange', back);
    back();
  });
}
