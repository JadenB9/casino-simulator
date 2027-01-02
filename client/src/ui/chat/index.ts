// Live chat, for app/boot.ts: the floor's room, while you're at a lobby table that table's room,
// and private messages between two players. One object per session, made when the floor socket is (so the floor's backlog is caught
// even while the menu is up) and shown once you're on the floor:
//   panel.ts    the dock and box in the bottom-right corner, tabs, unread counts, typing
//   bubbles.ts  a floor line over whoever said it, for a few seconds
//   model.ts    each room's lines and unread count, the client's copy of the send limit
//   dms.ts      the Messages tab: the conversations and an open one (dm-model.ts: what they hold)
//   menu.ts     the menu by a player's name (the list of who's online has it too)
// The floor socket is FloorLink (say and dm, and their events); the table's is the app's TableSession,
// which hands chat messages over through setTable/tableMessage.

import type * as THREE from 'three';
import type { ChatServerMsg } from '../../../../shared/src/protocol.ts';
import type { FloorLink } from '../../net/presence.ts';
import type { Character } from '../../world/contract.ts';
import { ChatPanel, type RoomLink } from './panel.ts';
import { session } from '../../app/session.ts';
import { SayBubbles } from './bubbles.ts';
import { doNotDisturb } from '../lobby/invite-model.ts';
import { helloMoney } from './egg.ts';
import { fortune } from '../../../../shared/src/money.ts';

export type { RoomLink } from './panel.ts';
export type { RoomId } from './model.ts';

export interface ChatDeps {
  /** Where the panel goes (#ui). */
  root: HTMLElement;
  /** The floor socket: floor chat goes out and comes in on it. */
  floor: FloorLink;
  /**
   * The character drawn for a floor id, yours included, for the speech bubbles; undefined when
   * that player isn't drawn.
   */
  character?(id: number): Character | undefined;
  /**
   * Draw a floor line over its speaker some other way (a world.showSay, say) instead of the
   * bubbles here. Called for each new floor line while chat is shown and not hidden.
   */
  showSay?(id: number, text: string): void;
  /** Per-frame time for the bubbles (Engine3D.onFrame). */
  onFrame?(fn: (dt: number) => void): () => void;
  /** Bubbles far from this camera are hidden. */
  camera?: THREE.Camera;
  /** For the sound of a private message. */
  sfx?: { play(name: string, opts?: { volume?: number }): void; readonly muted: boolean };
}

export interface Chat {
  readonly panel: ChatPanel;
  /** Show the chat (on the floor, at a table) or hide it (the menu). */
  setVisible(on: boolean): void;
  /** The lobby table you're at, for its room; null when you leave it (or at a solo table). */
  setTable(table: RoomLink | null): void;
  /** A chat message from the table's socket ({ t: 'chat' } or { t: 'chat.no' }). */
  tableMessage(msg: ChatServerMsg): void;
  /** Open it and start typing. */
  focus(): void;
  /** Open the private conversation with a player, ready to write in. */
  message(id: number, name: string): void;
  dispose(): void;
}

export function createChat(deps: ChatDeps): Chat {
  const me = () => deps.floor.you?.id ?? null;
  const bubbles = new SayBubbles(deps.camera);
  const panel = new ChatPanel({
    root: deps.root,
    floor: { say: (text) => deps.floor.say(text) },
    dm: { send: (m) => deps.floor.dm(m), online: (id) => deps.floor.players.has(id) },
    quiet: () => doNotDisturb(),
    chime: () => deps.sfx && !deps.sfx.muted && deps.sfx.play('ui-switch', { volume: 0.5 }),
    me,
    myName: () => deps.floor.you?.name ?? null,
    // the quick emotes: yours, through the floor like the wheel's
    emote: (e) => deps.floor.emote(e),
    owned: () => session.profile?.owned,
    onOwned: (fn) => session.on(() => fn()),
    onMute: (muted) => muted && bubbles.clearAll(),
  });
  /** 2.0: the easter egg paid: the money, and a fuss to go with it. */
  const paid = (m: Extract<ChatServerMsg, { t: 'egg' }>) => {
    const amount = fortune(m.amount, m.amountBlocks);
    session.balance(m, amount);
    helloMoney(deps.root, amount, deps.sfx);
  };
  let shown = false;
  const offs = [
    deps.floor.on('chat', (msg) => {
      if (msg.t === 'egg') paid(msg);
      const fresh = panel.receive('floor', msg);
      // Only lines said just now: a backlog is old news, and nothing floats while chat is hidden.
      if (msg.t !== 'chat' || msg.backlog || !shown || panel.muted) return;
      for (const line of fresh) {
        if (deps.showSay) {
          deps.showSay(line.id, line.text);
          continue;
        }
        const ch = deps.character?.(line.id);
        if (ch) bubbles.show(ch, line.text, line.id === me());
      }
    }),
    deps.floor.on('dm', (msg) => panel.receiveDm(msg)),
    deps.floor.on('join', () => panel.presence()),
    deps.floor.on('leave', () => panel.presence()),
    deps.floor.on('emote', (id) => {
      const ch = deps.character?.(id);
      if (ch) bubbles.lift(ch);
    }),
    deps.onFrame?.((dt) => bubbles.update(dt)) ?? (() => {}),
  ];
  return {
    panel,
    setVisible(on) {
      shown = on;
      if (!on) bubbles.clearAll();
      panel.setVisible(on);
    },
    setTable: (table) => panel.setTable(table),
    tableMessage(msg) {
      if (msg.t === 'egg') paid(msg);
      panel.receive('table', msg);
    },
    focus: () => panel.focus(),
    message: (id, name) => panel.message(id, name),
    dispose() {
      for (const off of offs) off();
      bubbles.dispose();
      panel.dispose();
    },
  };
}
