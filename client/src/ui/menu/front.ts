// The frame the login screen and the main menu share: one card on the left with the casino's name
// at the top, over the floor's slow camera pass (or the painted backdrop before there
// is one). The card has its own surface, so the room around it keeps its colours in either theme
// and the text on it keeps its contrast; going from login to the menu only changes what is under
// the name. On a short, wide screen (a phone on its side) the card turns into two columns.

import { el } from '../kit.ts';
import { paintedBackdrop } from './backdrop.ts';
import { themeButton } from '../hud/theme-button.ts';

export interface FrontShell {
  root: HTMLElement;
  /** The card: the brand is in it already; the screen adds its own parts. */
  col: HTMLElement;
  close(): void;
}

const NS = 'http://www.w3.org/2000/svg';

/** The name as the loading screen draws it (index.html): a chip, and the two words. */
function brandMark(): (SVGSVGElement | HTMLElement)[] {
  const chip = document.createElementNS(NS, 'svg');
  chip.setAttribute('class', 'brand-chip');
  chip.setAttribute('viewBox', '0 0 48 48');
  chip.setAttribute('aria-hidden', 'true');
  chip.setAttribute('focusable', 'false');
  const ring = (rad: number, attrs: Record<string, string>) => {
    const c = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: '24', cy: '24', r: String(rad), ...attrs })) c.setAttribute(k, v);
    chip.append(c);
  };
  ring(23.5, { fill: '#0ea14b' });
  ring(20, { fill: 'none', stroke: '#1fdc6e', 'stroke-width': '6.4' });
  ring(20, { fill: 'none', stroke: '#fff', 'stroke-width': '6.4', 'stroke-dasharray': '8.80 12.15' });
  ring(16.4, { fill: '#0d1728' });
  const spade = document.createElementNS(NS, 'path');
  spade.setAttribute('d', 'M24 12.5c-1.1 3.6-8.6 7.2-8.6 12.4 0 2.9 2.2 4.8 4.7 4.8 1.2 0 2.2-.4 2.9-1.1-.2 2.1-1 3.8-2.6 5.1h7.2c-1.6-1.3-2.4-3-2.6-5.1.7.7 1.7 1.1 2.9 1.1 2.5 0 4.7-1.9 4.7-4.8 0-5.2-7.5-8.8-8.6-12.4z');
  spade.setAttribute('fill', '#fff');
  chip.append(spade);
  const words = el('span', 'brand-words');
  words.append(el('span', 'brand-casino', 'Casino'), ' ', el('span', 'brand-simulator', 'Simulator'));
  return [chip, words];
}

/** A name's first letter on a coloured disc: the remembered player, the menu's "who". */
export function monogram(name: string, cls = ''): HTMLElement {
  const m = el('span', `monogram ${cls}`.trim(), (name.trim()[0] ?? '?').toUpperCase());
  m.setAttribute('aria-hidden', 'true');
  return m;
}

export function frontShell(parent: HTMLElement, cls: string, backdrop?: () => (() => void) | void): FrontShell {
  const root = el('div', `front ${cls}`);
  let stop: (() => void) | void;
  let painted: ReturnType<typeof paintedBackdrop> | null = null;
  if (backdrop) {
    // The 3D floor shows through; only its edges are dimmed, to set the card off.
    root.classList.add('over-scene');
    stop = backdrop();
  } else {
    painted = paintedBackdrop();
    root.append(painted.root);
  }
  root.append(el('div', 'front-shade'));
  // light or dark, in the corner, before anyone has logged in (app/theme.ts)
  const theme = themeButton('front-theme');
  root.append(theme.root);
  // The card only fades in with the screen (its parts rise inside it), so the title holds still
  // from the login to the menu.
  const col = el('div', 'front-col');
  const brand = el('div', 'front-brand');
  const title = el('h1', 'front-title');
  title.append(...brandMark());
  brand.append(title);
  col.append(brand);
  root.append(col);
  parent.append(root);

  let closed = false;
  return {
    root,
    col,
    close() {
      if (closed) return;
      closed = true;
      root.classList.add('closing');
      theme.dispose();
      painted?.dispose();
      if (typeof stop === 'function') stop();
      setTimeout(() => root.remove(), 240);
    },
  };
}
