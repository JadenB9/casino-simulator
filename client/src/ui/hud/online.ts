// v7: who is online. The HUD's "12 online" is a button: it opens this list of everyone connected
// to the floor right now, you first, then by name, each with where they are (the room, the table
// they sit at, the street, the jail, the roof), and a private message or a block a press away. The
// list keeps itself current while it's open.

import { el } from '../kit.ts';
import { openSheet, type Sheet } from '../menu/sheet.ts';
import { openMenu, type MenuItem } from '../chat/menu.ts';
import { icon } from '../chat/icons.ts';

export interface OnlineRow {
  id: number;
  name: string;
  /** Where they are, in a few words ("At Blackjack", "The Pit", "On the street"). */
  where: string;
  you?: boolean;
  /** v7: something to do for them (bail them out). */
  action?: { label: string; run(): void };
  /** Write to them privately; null for someone you've blocked. */
  message?: (() => void) | null;
  /** The rest of what a name's menu has (block, report), asked for as it opens. */
  more?: () => MenuItem[];
}

export interface OnlineOpts {
  root: HTMLElement;
  /** Everyone connected now (you included, marked). */
  rows: () => OnlineRow[];
  onClose?: () => void;
}

/** Open the list; it refreshes itself every second until it's closed. */
export function openOnline(o: OnlineOpts): Sheet {
  const sheet = openSheet(o.root, { title: 'Online now', cls: 'online-sheet', onClose: () => {
    clearInterval(timer);
    o.onClose?.();
  } });
  const list = el('ol', 'online-list');
  sheet.body.append(list);
  let last = '';
  const paint = () => {
    const rows = o.rows().sort((a, b) => Number(!!b.you) - Number(!!a.you) || a.name.localeCompare(b.name));
    const key = rows.map((r) => `${r.id}:${r.name}:${r.where}:${r.action?.label ?? ''}:${r.message === null}`).join('|');
    if (key === last) return;
    last = key;
    sheet.sub.textContent = rows.length === 1 ? 'Just you right now' : `${rows.length.toLocaleString('en-US')} players on the floor`;
    sheet.sub.hidden = false;
    list.replaceChildren(
      ...rows.map((r) => {
        const li = el('li', `online-row${r.you ? ' you' : ''}`);
        li.append(el('i', 'dot'), el('span', 'online-name', r.name), el('span', 'online-where', r.you ? `${r.where} · you` : r.where));
        const acts = el('span', 'online-acts');
        const act = (label: string, run: () => void, says = label) => {
          const b = el('button', 'btn online-act', label);
          b.type = 'button';
          b.setAttribute('aria-label', says);
          b.addEventListener('click', run);
          acts.append(b);
        };
        if (r.action) act(r.action.label, r.action.run);
        if (r.message) act('Message', r.message, `Message ${r.name}`);
        else if (r.message === null) acts.append(el('span', 'online-blocked', 'Blocked'));
        if (r.more) {
          const b = el('button', 'btn online-more');
          b.type = 'button';
          b.title = r.message === null ? 'Unblock or report' : 'Block or report';
          b.setAttribute('aria-label', `${b.title}: ${r.name}`);
          b.append(icon('more'));
          b.addEventListener('click', () => openMenu(sheet.root, b, r.name, r.more!()));
          acts.append(b);
        }
        if (acts.childElementCount) {
          li.append(acts);
          li.classList.add('has-act');
        }
        return li;
      }),
    );
  };
  paint();
  const timer = setInterval(paint, 1000);
  return sheet;
}
