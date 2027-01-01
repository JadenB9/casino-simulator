// 2.2: what you see and hold while you play something (a lane, a table, a putt): a clear sheet over
// the floor that takes the drags and the keys, a card at the foot of the view with the controls, and
// room above it for a score. The same sheet works for a mouse, a finger and the keyboard: every
// control is a button or a slider, and each says its keys.

import { el } from '../../ui/kit.ts';
import { holdKeyboard } from '../../ui/keyboard.ts';
import './play.css';

export interface Slider {
  root: HTMLElement;
  value: number;
  set(v: number): void;
}

/** A spot on a ball to hit it at: x to the right, y up, each -1 to 1. */
export interface Pad {
  root: HTMLElement;
  x: number;
  y: number;
  set(x: number, y: number): void;
}

/** A word to a key's place on the keyboard, for the hints. */
const SAY: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space' };
const say = (code: string) => SAY[code] ?? code.replace(/^Key|^Digit/, '');

export class Stage {
  readonly root = el('div', 'play-stage');
  readonly top = el('div', 'play-top');
  readonly card = el('div', 'play-card panel');
  readonly row = el('div', 'play-row');
  private readonly name = el('span', 'play-title');
  private readonly tip = el('div', 'play-tip');
  private readonly big = el('div', 'play-big');
  /** The keys held now (KeyboardEvent.code). */
  readonly keys = new Set<string>();
  /** A drag over the floor, in css pixels; the wheel; a tap. */
  onDrag: ((dx: number, dy: number, e: PointerEvent) => void) | null = null;
  onWheel: ((dy: number) => void) | null = null;
  onKey: ((code: string, down: boolean) => void) | null = null;
  /** Any finger (or the mouse) down on the floor, or up again: for things played by tapping. */
  onPress: ((e: PointerEvent, on: boolean) => void) | null = null;
  /** The pointer moving over it, pressed or not. */
  onMove: ((e: PointerEvent) => void) | null = null;
  private readonly sliders: { keys: [string, string]; s: Slider; step: number }[] = [];
  private readonly release: () => void;
  private bigT = 0;
  private closed = false;
  private at: { id: number; x: number; y: number } | null = null;

  constructor(ui: HTMLElement, title: string, readonly leave: () => void, leaveLabel = 'Leave') {
    this.root.tabIndex = -1;
    this.root.setAttribute('role', 'application');
    this.root.setAttribute('aria-label', title);
    const head = el('div', 'play-head');
    const out = el('button', 'play-out');
    out.type = 'button';
    out.append(el('span', 'kc', 'Esc'), leaveLabel);
    out.addEventListener('click', () => this.leave());
    this.name.textContent = title;
    head.append(this.name, this.tip, out);
    this.card.append(head, this.row);
    this.big.setAttribute('role', 'status');
    this.root.append(this.top, this.big, this.card);
    this.root.addEventListener('keydown', this.key);
    this.root.addEventListener('keyup', this.key);
    addEventListener('blur', this.blur);
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) this.onPress?.(e, true);
      if (e.target !== this.root || this.at) return;
      this.at = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.root.setPointerCapture(e.pointerId);
      this.root.focus({ preventScroll: true });
    });
    this.root.addEventListener('pointermove', (e) => {
      this.onMove?.(e);
      const a = this.at;
      if (!a || a.id !== e.pointerId) return;
      this.onDrag?.(e.clientX - a.x, e.clientY - a.y, e);
      a.x = e.clientX;
      a.y = e.clientY;
    });
    const up = (e: PointerEvent) => {
      this.onPress?.(e, false);
      if (this.at?.id === e.pointerId) this.at = null;
    };
    this.root.addEventListener('pointerup', up);
    this.root.addEventListener('pointercancel', up);
    this.root.addEventListener('wheel', (e) => this.onWheel?.(e.deltaY), { passive: true });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    ui.append(this.root);
    this.release = holdKeyboard(this.root, () => this.leave());
    this.root.focus({ preventScroll: true });
  }

  /** Another title on the card (the next hole). */
  title(text: string): void {
    if (this.name.textContent !== text) this.name.textContent = text;
  }

  /** The line beside the title: whose turn it is, what to do. */
  say(text: string): void {
    if (this.tip.textContent !== text) this.tip.textContent = text;
  }

  /** A word across the view for a moment ("STRIKE"). */
  shout(text: string, kind: 'win' | 'plain' = 'plain', secs = 1.8): void {
    this.big.textContent = text;
    this.big.className = `play-big on ${kind}`;
    this.bigT = secs;
  }

  /** The controls are yours to use now, or not (someone else's turn). */
  live(on: boolean): void {
    this.card.classList.toggle('waiting', !on);
    for (const b of this.row.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) b.disabled = !on && b.dataset.always === undefined;
  }

  /** Off with the controls, for others. */
  clear(): void {
    this.row.replaceChildren();
    this.sliders.length = this.meters.length = this.pads.length = this.holds.length = 0;
  }

  button(label: string, code: string | null, use: () => void, cls = ''): HTMLButtonElement {
    const b = el('button', `btn ${cls}`.trim(), label);
    b.type = 'button';
    if (code) {
      b.append(el('span', 'key', say(code)));
      b.dataset.code = code;
    }
    b.addEventListener('click', () => {
      use();
      this.root.focus({ preventScroll: true });
    });
    this.row.append(b);
    return b;
  }

  /** A slider with two keys that push it either way; `step` a second while one is held. */
  slider(label: string, keys: [string, string], o: { min: number; max: number; value: number; step: number; ends?: [string, string] }, change: (v: number) => void): Slider {
    const box = el('label', 'play-slider');
    const name = el('span', 'play-slider-name');
    name.append(el('span', 'kc', say(keys[0])), el('span', '', label), el('span', 'kc', say(keys[1])));
    const input = el('input', '');
    input.type = 'range';
    input.min = String(o.min);
    input.max = String(o.max);
    input.step = 'any';
    input.value = String(o.value);
    input.setAttribute('aria-label', label);
    box.append(name, input);
    const s: Slider = {
      root: box,
      value: o.value,
      set(v) {
        const k = Math.min(o.max, Math.max(o.min, v));
        if (k === s.value) return;
        s.value = k;
        input.value = String(k);
        change(k);
      },
    };
    input.addEventListener('input', () => {
      s.value = Number(input.value);
      change(s.value);
    });
    // (a finger let go of the slider: the keys go back to the stage)
    input.addEventListener('change', () => this.root.focus({ preventScroll: true }));
    input.addEventListener('dblclick', () => s.set((o.min + o.max) / 2));
    this.row.append(box);
    this.sliders.push({ keys, s, step: o.step });
    return s;
  }

  /**
   * A button held down to fill the meter, let go to do it with that much (0-1). Space does the same.
   * The meter runs up and back down again until it's let go.
   */
  power(label: string, go: (k: number) => void, secs = 1.15, sweet?: [number, number]): PowerButton {
    const p = new PowerButton(label, go, secs, sweet);
    this.row.append(p.root);
    this.meters.push(p);
    return p;
  }
  private readonly meters: PowerButton[] = [];

  /** A button held: told when it goes down and when it's let go. Any of its keys does the same. */
  hold(label: string, codes: string[], use: (on: boolean) => void, cls = ''): HTMLButtonElement {
    const b = el('button', `btn play-hold ${cls}`.trim(), label);
    b.type = 'button';
    b.append(el('span', 'key', say(codes[0]!)));
    let down = 0;
    const set = (d: 1 | -1) => {
      const was = down > 0;
      down = Math.max(0, down + d);
      if (down > 0 === was) return;
      b.classList.toggle('held', down > 0);
      use(down > 0);
    };
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      set(1);
    });
    b.addEventListener('pointerup', () => set(-1));
    b.addEventListener('pointercancel', () => set(-1));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    this.row.append(b);
    this.holds.push({ codes, set, off: () => down > 0 && ((down = 1), set(-1)) });
    return b;
  }
  private readonly holds: { codes: string[]; set: (d: 1 | -1) => void; off: () => void }[] = [];

  /** The cue ball's face: where to hit it. Keys: left, right, down, up. */
  pad(label: string, keys: [string, string, string, string]): Pad {
    const box = el('div', 'play-pad');
    const ball = el('div', 'play-pad-ball');
    const dot = el('i', '');
    ball.append(dot);
    box.append(el('span', 'play-pad-name', label), ball);
    box.title = `${label} (${keys.map(say).join(' ')})`;
    const p: Pad = {
      root: box,
      x: 0,
      y: 0,
      set(x, y) {
        const d = Math.hypot(x, y);
        const k = d > 1 ? 1 / d : 1;
        p.x = x * k;
        p.y = y * k;
        dot.style.transform = `translate(${p.x * 17}px, ${-p.y * 17}px)`;
      },
    };
    const at = (e: PointerEvent) => {
      if (this.card.classList.contains('waiting')) return;
      const r = ball.getBoundingClientRect();
      p.set(((e.clientX - r.left) / r.width - 0.5) * 2.5, (0.5 - (e.clientY - r.top) / r.height) * 2.5);
    };
    ball.addEventListener('pointerdown', (e) => {
      ball.setPointerCapture(e.pointerId);
      at(e);
    });
    ball.addEventListener('pointermove', (e) => ball.hasPointerCapture(e.pointerId) && at(e));
    ball.addEventListener('dblclick', () => p.set(0, 0));
    this.row.append(box);
    this.pads.push({ keys, p });
    return p;
  }
  private readonly pads: { keys: [string, string, string, string]; p: Pad }[] = [];

  /** A strip to drag along for small turns; `turn` hears each bit of the drag in css pixels. */
  fine(label: string, turn: (px: number) => void): HTMLElement {
    const box = el('div', 'play-fine');
    const strip = el('div', 'play-fine-strip');
    const name = el('span', 'play-slider-name');
    name.append(el('span', 'kc', '←'), el('span', '', label), el('span', 'kc', '→'));
    box.append(name, strip);
    let x = 0;
    let shift = 0;
    strip.addEventListener('pointerdown', (e) => {
      strip.setPointerCapture(e.pointerId);
      x = e.clientX;
    });
    strip.addEventListener('pointermove', (e) => {
      if (!strip.hasPointerCapture(e.pointerId) || this.card.classList.contains('waiting')) return;
      const d = e.clientX - x;
      x = e.clientX;
      shift += d;
      strip.style.backgroundPositionX = `${shift}px`;
      turn(d);
    });
    this.row.append(box);
    return box;
  }

  update(dt: number): void {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big.classList.remove('on');
    if (this.card.classList.contains('waiting')) return;
    for (const { keys, s, step } of this.sliders) {
      const d = (this.keys.has(keys[1]) ? 1 : 0) - (this.keys.has(keys[0]) ? 1 : 0);
      if (d) s.set(s.value + d * step * dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 0.25 : 1));
    }
    for (const { keys, p } of this.pads) {
      const held = keys.map((k) => (this.keys.has(k) ? 1 : 0)) as [number, number, number, number];
      if (held.some(Boolean)) p.set(p.x + (held[1] - held[0]) * dt * 1.4, p.y + (held[3] - held[2]) * dt * 1.4);
    }
    for (const m of this.meters) m.update(dt);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    removeEventListener('blur', this.blur);
    this.release();
    this.root.remove();
  }

  private readonly blur = () => {
    this.keys.clear();
    for (const m of this.meters) m.cancel();
    for (const h of this.holds) h.off();
  };

  private readonly key = (e: KeyboardEvent) => {
    const down = e.type === 'keydown';
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const text = (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range';
    if (text) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (down && e.repeat) return;
    if (down) this.keys.add(e.code);
    else this.keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'Enter') for (const m of this.meters) if (!m.root.disabled) down ? m.press() : m.letGo();
    if (!this.card.classList.contains('waiting')) for (const h of this.holds) if (h.codes.includes(e.code)) h.set(down ? 1 : -1);
    if (down) {
      const b = [...this.row.querySelectorAll<HTMLButtonElement>('button[data-code]')].find((x) => x.dataset.code === e.code && !x.disabled);
      b?.click();
      // (it closed the card: the same press mustn't do something on the floor too, like open the chat)
      if (this.closed) return e.stopPropagation();
    }
    this.onKey?.(e.code, down);
  };
}

export class PowerButton {
  readonly root = el('button', 'btn primary play-power');
  private readonly fill = el('span', 'play-power-fill');
  private held = false;
  private t = 0;
  /** How full it is now (0-1). */
  k = 0;

  constructor(
    label: string,
    private readonly go: (k: number) => void,
    private readonly secs: number,
    sweet?: [number, number],
  ) {
    this.root.type = 'button';
    if (sweet) {
      const s = el('span', 'play-power-sweet');
      s.style.setProperty('left', `${sweet[0] * 100}%`);
      s.style.setProperty('width', `${(sweet[1] - sweet[0]) * 100}%`);
      this.root.append(s);
    }
    const text = el('span', 'play-power-text', label);
    text.append(el('span', 'key', 'Space'));
    this.root.append(this.fill, text);
    this.root.addEventListener('pointerdown', (e) => {
      if (this.root.disabled) return;
      this.root.setPointerCapture(e.pointerId);
      this.press();
    });
    this.root.addEventListener('pointerup', () => this.letGo());
    this.root.addEventListener('pointercancel', () => this.cancel());
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get charging(): boolean {
    return this.held;
  }

  press(): void {
    if (this.held) return;
    this.held = true;
    this.t = 0;
  }

  letGo(): void {
    if (!this.held) return;
    const k = this.k;
    this.cancel();
    this.go(k);
  }

  cancel(): void {
    this.held = false;
    this.k = 0;
    this.fill.style.transform = 'scaleX(0)';
  }

  update(dt: number): void {
    if (!this.held) return;
    this.t += dt;
    const p = (this.t / this.secs) % 2;
    this.k = p < 1 ? p : 2 - p;
    this.fill.style.transform = `scaleX(${this.k.toFixed(3)})`;
  }
}
