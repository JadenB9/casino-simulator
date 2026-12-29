// The small menu by a player's name, in the chat and in the list of who's online: a few plain
// rows (reply, message, block, report), by the thing that opened it and always on the screen. It
// holds the keyboard while it's up (ui/keyboard.ts): the arrows move, Esc or a press anywhere else
// puts it away and gives focus back.

import { el } from '../kit.ts';
import { holdKeyboard } from '../keyboard.ts';
import { siteLink } from '../menu/parts.ts';
import { uiArea } from '../area.ts';

export interface MenuItem {
  label: string;
  run?(): void;
  /** A page of the site instead, in a new tab. */
  href?: string;
  /** What it does, for the tip. */
  title?: string;
}

const GAP = 4;
const EDGE = 8;

/** Open the menu by `anchor`, inside `root` (which it leaves again when it closes). Returns the close. */
export function openMenu(root: HTMLElement, anchor: HTMLElement, label: string, items: readonly MenuItem[], onClose?: () => void): () => void {
  const menu = el('div', 'chat-menu');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const at = anchor.getBoundingClientRect();
  let closed = false;
  const close = (back = true) => {
    if (closed) return;
    closed = true;
    release();
    removeEventListener('pointerdown', outside, true);
    removeEventListener('resize', gone);
    if (back && before?.isConnected) before.focus({ preventScroll: true });
    menu.remove();
    onClose?.();
  };
  const gone = () => close();
  // (a press on what's behind only puts the menu away, as a press beside any menu does)
  const outside = (e: PointerEvent) => {
    if (!(e.target instanceof Node && menu.contains(e.target))) close(false);
  };
  const rows = items.map((it) => {
    const row: HTMLElement = it.href ? siteLink(it.label, it.href, 'chat-menu-item') : el('button', 'chat-menu-item', it.label);
    if (row instanceof HTMLButtonElement) row.type = 'button';
    row.setAttribute('role', 'menuitem');
    if (it.title) row.title = it.title;
    row.addEventListener('click', () => {
      close();
      it.run?.();
    });
    return row;
  });
  menu.append(...rows);
  menu.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement as HTMLElement);
    rows[(i + step + rows.length) % rows.length]!.focus();
  });
  root.append(menu);
  place(menu, at);
  const release = holdKeyboard(menu, () => close());
  addEventListener('pointerdown', outside, true);
  addEventListener('resize', gone);
  rows[0]?.focus({ preventScroll: true });
  return () => close();
}

/**
 * Under the anchor, or over it where there's no room below, inside the part of the screen the
 * interface uses. What `position: fixed` counts from depends on what it stands in (#ui is inset on
 * an iPhone), so it is put at the corner first and moved from where that turned out to be.
 */
function place(menu: HTMLElement, at: DOMRect): void {
  menu.style.left = '0px';
  menu.style.top = '0px';
  const r = menu.getBoundingClientRect();
  const a = uiArea();
  const x = Math.max(a.left + EDGE, Math.min(a.right - EDGE - r.width, at.left));
  const below = at.bottom + GAP;
  const y = below + r.height <= a.bottom - EDGE ? below : Math.max(a.top + EDGE, at.top - GAP - r.height);
  menu.style.left = `${Math.round(x - r.left)}px`;
  menu.style.top = `${Math.round(y - r.top)}px`;
}
