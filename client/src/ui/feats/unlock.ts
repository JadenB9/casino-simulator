// The moment you earn one: a card slides in at the right, under the HUD's buttons, clear of the
// dealer's line and the table's own banners in the middle. The medallion lights with a ring of
// brass light going out from it once, the feat's name in the house serif, what came with it under
// that, and a hairline along the bottom running down while it's up. One at a time; a round that
// earned three shows them in turn. At a table the caller waits until the round has been shown.

import './feats.css';
import { featOf } from '../../../../shared/src/feats.ts';
import { el } from '../kit.ts';
import type { SfxLike } from '../menu/deps.ts';
import { medal } from './icons.ts';
import { unlockKind, unlockSub } from './lines.ts';
import { keyLabel } from '../keys.ts';

const SHOW_MS = 5200;
const OUT_MS = 380;
/** More than this waiting and the oldest go unshown (the sheet still lists them). */
const QUEUE_MAX = 4;

export class UnlockCards {
  private box: HTMLElement | null = null;
  private queue: { feat: string; paid?: number }[] = [];
  private busy = false;
  private timer = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly sfx?: SfxLike,
    /** Called when a card is clicked (open the sheet). */
    private readonly onOpen?: (feat: string) => void,
  ) {}

  /** `paid`: the cash it paid (from the table), when known. */
  show(feat: string, paid?: number): void {
    if (!featOf(feat)) return;
    this.queue.push({ feat, paid });
    while (this.queue.length > QUEUE_MAX) this.queue.shift();
    if (!this.busy) this.next();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.queue = [];
    this.busy = false;
    this.box?.remove();
    this.box = null;
  }

  private next(): void {
    const next = this.queue.shift();
    const id = next?.feat;
    const f = id ? featOf(id) : null;
    if (!id || !f) {
      this.busy = false;
      return;
    }
    this.busy = true;
    if (!this.box) {
      this.box = el('div', 'ft-cards pass');
      this.box.setAttribute('role', 'status');
      this.box.setAttribute('aria-live', 'polite');
      // (a passing card: the table or the screen in view doesn't make room for it, table/fit.ts)
      this.box.dataset.fit = 'ignore';
      this.root.append(this.box);
    }
    const card = el('button', `ft-card panel ${f.kind}`);
    card.type = 'button';
    card.title = `Achievements (${keyLabel('feats')})`;
    const text = el('div', 'ft-card-text');
    text.append(
      el('div', 'ft-card-kind', unlockKind(f)),
      el('div', 'ft-card-name', f.name),
      el('div', 'ft-card-sub', unlockSub(f, next?.paid)),
    );
    const mark = el('span', 'ft-card-medal');
    mark.append(medal(true));
    // how long it stays: a hairline running down (CSS, over SHOW_MS)
    const time = el('span', 'ft-card-time');
    card.append(mark, text, time);
    card.addEventListener('click', () => this.onOpen?.(id));
    this.box.replaceChildren(card);
    if (this.sfx && !this.sfx.muted) {
      this.sfx.play('ui-switch', { volume: 0.55 });
      if ((next?.paid ?? f.reward.cash ?? 0) > 0) this.sfx.play('chips-stack', { volume: 0.5, delay: 0.22 });
    }
    this.timer = window.setTimeout(() => {
      card.classList.add('out');
      this.timer = window.setTimeout(() => {
        card.remove();
        this.next();
      }, OUT_MS);
    }, SHOW_MS);
  }
}
