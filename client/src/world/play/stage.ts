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
      if (e.target !== this.root || this.at) return;
      this.at = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.root.setPointerCapture(e.pointerId);
      this.root.focus({ preventScroll: true });
    });
    this.root.addEventListener('pointermove', (e) => {
      const a = this.at;
      if (!a || a.id !== e.pointerId) return;
      this.onDrag?.(e.clientX - a.x, e.clientY - a.y, e);
      a.x = e.clientX;
      a.y = e.clientY;
    });
    const up = (e: PointerEvent) => {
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
  power(label: string, go: (k: number) => void, secs = 1.15): PowerButton {
    const p = new PowerButton(label, go, secs);
    this.row.append(p.root);
    this.meters.push(p);
    return p;
  }
  private readonly meters: PowerButton[] = [];

  update(dt: number): void {
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) this.big.classList.remove('on');
    if (this.card.classList.contains('waiting')) return;
    for (const { keys, s, step } of this.sliders) {
      const d = (this.keys.has(keys[1]) ? 1 : 0) - (this.keys.has(keys[0]) ? 1 : 0);
      if (d) s.set(s.value + d * step * dt * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 0.25 : 1));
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
    if (down) {
      const b = [...this.row.querySelectorAll<HTMLButtonElement>('button[data-code]')].find((x) => x.dataset.code === e.code && !x.disabled);
      b?.click();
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
  ) {
    this.root.type = 'button';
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
