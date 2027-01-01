// The elevator's panel (the floors, this one lit; their letters or the arrows and Enter; Esc keeps the
// doors open), and what the ride shows: where you and the camera stand in the car, and the picture that
// covers the change from one floor's car to the other's. What moves in the car is in liftface.ts.

import type * as THREE from 'three';
import { el } from '../../ui/kit.ts';
import { focusFirst, holdKeyboard } from '../../ui/keyboard.ts';
import { FLOORS, floorOf, levelLabel } from '../../../../shared/src/lifts.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';
import type { Lift } from './bank.ts';
import './city.css';

export interface PanelHandle {
  close(): void;
}

/** How long the apartments' page waits for the residents' list before saying it didn't come (ms). */
const RESIDENTS_MS = 5000;

/** The car's panel. `pick` hears the floor chosen; closing without one calls `onClose`. */
export function openPanel(
  ui: HTMLElement,
  here: ZoneId,
  pick: (to: ZoneId) => void,
  onClose: () => void,
  shows: (zone: ZoneId) => boolean = () => true,
  /** v7.1: the apartments' residents (asked for when that button is pressed), and the choice of one. */
  residents?: (done: (list: { id: number; name: string; floor: number }[], me: number | null) => void) => void,
  choose?: (apt: number) => void,
  /** v7.2: your own id if you own an apartment (its button shows before the list comes), else null. */
  own: () => number | null = () => null,
  /** 2.2: the apartment you're in, the one you're off to visit (its page opens first), and how many are in one. */
  apts: { in: number | null; first: number | null; there: (apt: number) => number } = { in: null, first: null, there: () => 0 },
): PanelHandle {
  // v7: "Your Apartment" is on an owner's panel only
  const floors = FLOORS.filter((f) => f.zone === here || shows(f.zone));
  const root = el('div', 'lift-panel');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Elevator panel');
  root.tabIndex = -1;
  const cur = floorOf(here);
  const head = el('div', 'lift-head');
  const display = el('div', 'lift-display');
  display.append(el('span', 'lift-display-floor', cur.key));
  head.append(display, el('div', 'lift-here', 'Where to?'));
  const list = el('ol', 'lift-floors');
  const buttons: HTMLButtonElement[] = [];
  let closed = false;
  const close = (chosen: ZoneId | null) => {
    if (closed) return;
    closed = true;
    release();
    removeEventListener('pointerdown', outside, true);
    root.classList.add('closing');
    setTimeout(() => root.remove(), 160);
    if (chosen) pick(chosen);
    else onClose();
  };
  const rows: HTMLLIElement[] = [];
  for (const f of floors) {
    const li = el('li');
    const b = el('button', 'lift-btn');
    b.type = 'button';
    b.dataset.zone = f.zone;
    b.append(el('span', 'lift-key', f.key), el('span', 'lift-name', f.name), el('span', 'lift-about', f.zone !== here ? f.about : here === 'home' && residents ? 'You’re on one. Visit another' : 'You’re here'), el('span', 'lift-level', levelLabel(f.level) === f.key ? '' : levelLabel(f.level)));
    if (f.zone === here) {
      b.classList.add('here');
      b.setAttribute('aria-current', 'true');
    }
    b.addEventListener('click', () => {
      // v7.1: the apartments: a second page, the residents' floors (yours first)
      if (f.zone === 'home' && residents && choose) {
        showResidents(residents, choose);
        return;
      }
      if (f.zone === here) return;
      b.classList.add('lit');
      setTimeout(() => close(f.zone), 140);
    });
    li.append(b);
    rows.push(li);
    buttons.push(b);
  }
  const showFloors = () => {
    list.classList.remove('residents');
    list.replaceChildren(...rows);
    back.hidden = true;
  };
  const back = el('button', 'lift-stay', 'All floors');
  back.type = 'button';
  back.addEventListener('click', () => {
    showFloors();
    buttons[floors.findIndex((f) => f.zone === 'home')]?.focus();
  });
  // v7.1: the apartments: a second page, the residents' floors (yours first). v7.2: yours is there
  // at once (you needn't wait for the list), and a list that doesn't come says so, with a retry.
  const aboutApt = (id: number, mine: boolean) => {
    const n = apts.there(id);
    return n ? `${n === 1 ? 'Somebody is' : `${n} people are`} there now` : mine ? 'Your own floor' : 'Anyone can walk in';
  };
  const residentButton = (r: { id: number; name: string; floor: number | null }, me: number | null, pick: (apt: number) => void) => {
    const li = el('li');
    const rb = el('button', 'lift-btn');
    rb.type = 'button';
    rb.append(el('span', 'lift-key', r.floor === null ? '★' : String(r.floor)), el('span', 'lift-name', r.id === me ? 'Your apartment' : `${r.name}’s apartment`), el('span', 'lift-about', r.id === apts.in ? 'You’re here' : aboutApt(r.id, r.id === me)));
    rb.dataset.apt = String(r.id);
    if (r.id === apts.in) {
      rb.classList.add('here');
      rb.setAttribute('aria-current', 'true');
    }
    rb.addEventListener('click', () => {
      if (r.id === apts.in) return;
      pick(r.id);
      rb.classList.add('lit');
      setTimeout(() => close('home'), 180);
    });
    li.append(rb);
    return li;
  };
  function showResidents(ask: NonNullable<typeof residents>, pick: (apt: number) => void): void {
    list.classList.add('residents');
    back.hidden = false;
    const me = own();
    const mine = me !== null ? [residentButton({ id: me, name: '', floor: null }, me, pick)] : [];
    list.replaceChildren(...mine, el('li', 'lift-note', 'Finding the residents…'));
    (list.querySelector('.lift-btn') as HTMLButtonElement | null)?.focus();
    let answered = false;
    const late = setTimeout(() => {
      if (answered || closed || !list.classList.contains('residents')) return;
      const retry = el('button', 'lift-retry', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => showResidents(ask, pick));
      const note = el('li', 'lift-note', 'The other residents’ floors didn’t come through. ');
      note.append(retry);
      list.replaceChildren(...mine, note);
    }, RESIDENTS_MS);
    ask((people, meNow) => {
      answered = true;
      clearTimeout(late);
      if (closed || !list.classList.contains('residents')) return;
      const you = meNow ?? me;
      const ordered = [...people.filter((r) => r.id === you), ...people.filter((r) => r.id !== you)];
      // (2.2.1: where to get one: the Residences desk sells them, not Maison Home)
      const sold = me === null ? [el('li', 'lift-note', `${ordered.length ? 'Want one of your own?' : 'Nobody lives here yet.'} The Residences desk sells them, in the lobby on the ground floor.`)] : [];
      if (!ordered.length) {
        list.replaceChildren(...mine, ...sold);
        return;
      }
      list.replaceChildren(...ordered.map((r) => residentButton(r, you, pick)), ...sold);
      const go = list.querySelector<HTMLButtonElement>(`[data-apt="${apts.first}"]`) ?? list.querySelector<HTMLButtonElement>('.lift-btn:not(.here)');
      go?.focus();
      go?.scrollIntoView?.({ block: 'nearest' });
    });
  }
  const stay = el('button', 'lift-stay');
  stay.type = 'button';
  stay.append(el('span', 'kc', 'Esc'), 'Doors open');
  stay.addEventListener('click', () => close(null));
  showFloors();
  const foot = el('div', 'lift-foot');
  foot.append(stay, back);
  root.append(head, list, foot);
  root.addEventListener('keydown', (e) => {
    const k = e.key.toUpperCase();
    const byKey = list.classList.contains('residents') ? undefined : (floors.find((f) => f.key === k) ?? floors[Number(k) - 1]);
    if (byKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      buttons[floors.indexOf(byKey)]!.click();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const now = [...list.querySelectorAll<HTMLButtonElement>('.lift-btn')];
      if (!now.length) return;
      const at = now.indexOf(document.activeElement as HTMLButtonElement);
      now[(at + (e.key === 'ArrowDown' ? 1 : now.length - 1) + now.length) % now.length]!.focus();
    }
  });
  ui.append(root);
  const release = holdKeyboard(root, () => close(null));
  // v7.2: a tap or click anywhere off the panel closes it (the doors stay open), as Esc does
  function outside(e: PointerEvent): void {
    if (!root.contains(e.target as Node)) close(null);
  }
  addEventListener('pointerdown', outside, true);
  // the first floor that isn't this one takes the focus, so Enter goes there
  const first = buttons.find((b) => b.dataset.zone !== here);
  if (first) first.dataset.autofocus = '';
  focusFirst(root);
  // (2.2: on your way to visit somebody: the residents' page, them first)
  if (apts.first !== null && residents && choose) showResidents(residents, choose);
  return { close: () => close(null) };
}

// --- the ride's pictures ----------------------------------------------------------------------------

/**
 * How the car looks while it's ridden (m): you stand a little left of its middle, the camera over your
 * right shoulder (through your own eyes you stand further back, or you'd see nothing but
 * the doors).
 */
const STAND = { side: -0.27, ahead: 0.1, eyes: -0.5 } as const;
/** The places in a car, the first one free taken: that one, then beside it and behind (m from it). */
const PLACES: readonly (readonly [number, number])[] = [[0, 0], [0.78, 0.12], [-0.28, -0.62], [0.9, -0.5]];
const BACK = { side: 0.4, behind: 0.76, y: 1.74, look: 1.79 } as const;

/** Where you stand in a car of `bank`, and the camera's place behind you (or your own eyes at `eyes` m up). */
export function ridePose(bank: Lift, car: number, eyes: number | null, at: { x: number; z: number }, cam: THREE.PerspectiveCamera, place = 0): void {
  const c = bank.centre(car);
  const w = bank.doorway(car);
  const len = Math.hypot(w.x - c.x, w.z - c.z) || 1;
  const nx = (w.x - c.x) / len;
  const nz = (w.z - c.z) / len;
  // (right of someone facing out)
  const rx = -nz;
  const rz = nx;
  // (a tall narrow screen: closer together, so you're still in the picture)
  const wide = Math.min(1, 0.42 + cam.aspect * 0.45);
  const ahead = eyes === null ? STAND.ahead : STAND.eyes;
  const [over, on] = PLACES[place]!;
  const side = STAND.side * wide + over * (place ? Math.max(0.8, wide) : 1);
  at.x = c.x + rx * side + nx * (ahead + on * (eyes === null ? 1 : 0.3));
  at.z = c.z + rz * side + nz * (ahead + on * (eyes === null ? 1 : 0.3));
  if (eyes !== null) {
    cam.position.set(at.x + nx * 0.1, eyes, at.z + nz * 0.1);
    cam.lookAt(w.x + rx * side * 0.4, eyes + 0.16, w.z + rz * side * 0.4);
    return;
  }
  cam.position.set(c.x - nx * BACK.behind + rx * BACK.side * wide, BACK.y, c.z - nz * BACK.behind + rz * BACK.side * wide);
  cam.lookAt(w.x + rx * 0.02, BACK.look, w.z + rz * 0.02);
}

/** The place in the car nobody else (`people`: where they stand) has taken. */
export function freePlace(bank: Lift, car: number, eyes: number | null, cam: THREE.PerspectiveCamera, people: { x: number; z: number }[]): number {
  const at = { x: 0, z: 0 };
  const keep = { p: cam.position.clone(), q: cam.quaternion.clone() };
  let found = 0;
  for (let i = 0; i < PLACES.length; i++) {
    ridePose(bank, car, eyes, at, cam, i);
    if (people.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 0.5)) continue;
    found = i;
    break;
  }
  cam.position.copy(keep.p);
  cam.quaternion.copy(keep.q);
  return found;
}

/**
 * The last picture of one floor's car, laid over the view and let go once the other's is drawn:
 * the two look alike, so the change goes by unseen, and a slow first frame stands behind a picture.
 */
export class Dissolve {
  private readonly c = document.createElement('canvas');
  private frames = 0;

  /** Draws the view (`draw`) and keeps it, in front of the canvas and under everything else. */
  constructor(canvas: HTMLCanvasElement, draw: () => void) {
    draw();
    // (the picture has to be taken in the same breath: the canvas is cleared after the frame)
    const k = Math.min(1, 1920 / canvas.width);
    this.c.width = Math.max(1, Math.round(canvas.width * k));
    this.c.height = Math.max(1, Math.round(canvas.height * k));
    this.c.className = 'lift-dissolve';
    this.c.setAttribute('aria-hidden', 'true');
    this.c.getContext('2d', { alpha: false })?.drawImage(canvas, 0, 0, this.c.width, this.c.height);
    canvas.after(this.c);
  }

  /** Every frame: after two of the new floor's the picture fades; true while it's there. */
  update(): boolean {
    if (++this.frames === 3) {
      this.c.classList.add('going');
      setTimeout(() => this.drop(), 420);
    }
    return this.c.isConnected;
  }

  drop(): void {
    this.c.remove();
  }
}
