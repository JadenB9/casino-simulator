// Dev page for the chat, served by Vite in development only:
//   /casino/src/ui/chat/dev.html?state=<open|quiet|unread|table|typing|muted|hidden|dms|dm|dmpeek>
//   (dms: the list of private conversations; dm: one of them open; dmpeek: one coming in)
//   &bar=1: a table's bottom row as the games mount it (the kit's chip tray, the tip panel on its
//   end, baccarat's meters in the corner), for the chat to keep clear of; window.dev.overlaps()
//   says what the chat covers, the HUD included.
// No server: a stand-in floor socket hands your lines back as the server would, and two stand-in
// players by a dev room's table talk on a script. It is also a worked example of the wiring
// app/boot.ts needs (createChat, setVisible, setTable, tableMessage).

import type { Character } from '../../world/contract.ts';
import { Engine3D, savedQuality } from '../../render/engine3d.ts';
import { Sfx } from '../../audio/sfx.ts';
import { devRoom } from '../../world/dev-room.ts';
import { GAMES } from '../../games/index.ts';
import { CapsuleFactory } from '../../world/remote-players.ts';
import { FloorLink } from '../../net/presence.ts';
import { session } from '../../app/session.ts';
import { el } from '../kit.ts';
import { regular } from '../menu/fixtures.ts';
import { mountHud } from '../menu/index.ts';
import { cleanChat, type ChatLine, type ChatServerMsg, type DmClientMsg, type DmServerMsg, type PlayerInfo } from '../../../../shared/src/protocol.ts';
import type { Look } from '../../../../shared/src/look.ts';
import { createChat } from './index.ts';
import { ChipTray } from '../kit.ts';
import { TipControl } from '../../table/tip.ts';
import '../../games/baccarat/baccarat.css';
import { sceneWanted, stillBackdrop } from '../social/dev-backdrop.ts';

const q = new URLSearchParams(location.search);
const state = q.get('state') ?? 'open';
const ui = document.getElementById('ui')!;

// (?scene=0: a still backdrop and no one standing about, for quick screenshots of the panel)
const engine = sceneWanted() ? new Engine3D(document.getElementById('scene') as HTMLCanvasElement, document.getElementById('labels')!, savedQuality()) : null;
const sfx = new Sfx();
if (engine) {
  devRoom(engine, GAMES.blackjack, '');
  engine.camera.position.set(0.2, 2.35, 6.4);
  engine.camera.lookAt(0, 1.45, 0);
} else stillBackdrop(document.getElementById('scene') as HTMLCanvasElement);

const look = (top: string, bottom: string, skin: number, hair: string, body: 'm' | 'f' = 'm'): Look => ({ v: 1, body, outfit: 'casual', skin, hair, top, bottom, shoes: '#1a1a1a' });
const profile = regular();
const cast = [
  { id: profile.id, name: profile.name, look: look('#1f2430', '#1f2430', 3, '#2b1d14'), at: [0.25, 2.3, Math.PI] as const },
  { id: 21, name: 'Lucky_Lou', look: look('#7a2430', '#2a2a30', 1, '#c9a063'), at: [-1.35, 1.2, 0.5] as const },
  { id: 22, name: 'Rosa_M', look: look('#2f5d50', '#1d1d24', 5, '#1a1310', 'f'), at: [1.45, 1.0, -0.45] as const },
];
const factory = new CapsuleFactory();
const chars = new Map<number, Character>();
for (const p of engine ? cast : []) {
  const ch = factory.create(p.look, p.id === profile.id ? '' : p.name);
  ch.root.position.set(p.at[0], 0, p.at[1]);
  ch.root.rotation.y = p.at[2];
  engine!.scene.add(ch.root);
  chars.set(p.id, ch);
}
engine?.onFrame((dt) => chars.forEach((ch) => ch.update(dt)));

// The stand-in floor socket.
let n = 0;
const line = (id: number, text: string, ago = 0): ChatLine => ({ n: ++n, id, name: cast.find((p) => p.id === id)!.name, text, at: Date.now() - ago });
const you: PlayerInfo = { id: profile.id, name: profile.name, look: cast[0]!.look, x: 0, z: 0, r: 0, at: null };
const backlog: ChatLine[] = [
  line(21, 'evening all', 300_000),
  line(22, 'is the roulette wheel in the pit American or European?', 240_000),
  line(21, 'both, the one by the Big Six is single zero', 230_000),
  line(profile.id, 'thanks, heading there after this shoe', 200_000),
  line(22, 'nice hand earlier Lou', 90_000),
];
let feed: (m: unknown) => void = () => {};

// Private messages, kept here as the floor keeps them.
const HOUR = 3_600_000;
const dmLine = (n: number, id: number, text: string, ago: number): ChatLine => ({ n, id, name: cast.find((p) => p.id === id)?.name ?? 'Night_Owl', text, at: Date.now() - ago });
const dms = new Map<number, { name: string; unread: number; lines: ChatLine[] }>([
  [21, { name: 'Lucky_Lou', unread: 2, lines: [dmLine(1, 21, 'good run at the craps table last night', 26 * HOUR), dmLine(2, profile.id, 'thanks! I should have left an hour earlier', 26 * HOUR - 60_000), dmLine(3, 21, 'are you on later?', 9 * 60_000), dmLine(4, 21, 'I am opening a private blackjack table around nine, the PIN is on its way', 8 * 60_000)] }],
  [22, { name: 'Rosa_M', unread: 0, lines: [dmLine(1, 22, 'which table is the single zero one?', 3 * HOUR), dmLine(2, profile.id, 'the one by the Big Six', 3 * HOUR - 40_000)] }],
  [40, { name: 'Night_Owl', unread: 0, lines: [dmLine(1, 40, 'see you Friday', 6 * 24 * HOUR)] }],
]);
const blocked = new Map<number, string>([[41, 'loud_larry']]);
function dmAnswer(m: DmClientMsg): void {
  const tell = (out: DmServerMsg) => setTimeout(() => feed(out), 80);
  if (m.t === 'dm.open') {
    const t = dms.get(m.id);
    tell({ t: 'dm.thread', id: m.id, name: t?.name ?? null, lines: t?.lines ?? [] });
  } else if (m.t === 'dm.block') {
    const name = dms.get(m.id)?.name ?? blocked.get(m.id) ?? cast.find((p) => p.id === m.id)?.name ?? '';
    if (m.on) blocked.set(m.id, name);
    else blocked.delete(m.id);
    tell({ t: 'dm.block', id: m.id, name, on: m.on });
  } else if (m.t === 'dm') {
    const t = dms.get(m.to) ?? { name: cast.find((p) => p.id === m.to)?.name ?? '', unread: 0, lines: [] };
    dms.set(m.to, t);
    const l = dmLine((t.lines.at(-1)?.n ?? 0) + 1, profile.id, cleanChat(m.text) ?? '', 0);
    t.lines.push(l);
    tell({ t: 'dm', id: m.to, name: t.name, line: l });
  }
}
const whisper = (id: number, text: string) => {
  const t = dms.get(id)!;
  const l = dmLine(t.lines.at(-1)!.n + 1, id, text, 0);
  t.lines.push(l);
  feed({ t: 'dm', id, name: t.name, line: l } satisfies DmServerMsg);
};
const link = new FloorLink({
  open: (onMessage, onState) => {
    feed = onMessage;
    queueMicrotask(() => {
      onState('open');
      const here = state === 'quiet' ? [] : cast.slice(1).map((p): PlayerInfo => ({ ...you, id: p.id, name: p.name, look: p.look }));
      feed({ t: 'hello', v: 1, you, players: here, online: 3, now: Date.now() });
      feed({ t: 'chat', lines: [], backlog: true } satisfies ChatServerMsg);
      if (state !== 'quiet') feed({ t: 'chat', lines: backlog } satisfies ChatServerMsg);
      const talks = state === 'quiet' ? [] : [...dms].map(([id, t]) => ({ id, name: t.name, unread: t.unread, last: t.lines.at(-1)! }));
      feed({ t: 'dms', talks, blocked: state === 'quiet' ? [] : [...blocked].map(([id, name]) => ({ id, name })) } satisfies DmServerMsg);
    });
    return {
      send: (m) => {
        const msg = m as { t?: string; text?: string };
        if (msg.t?.startsWith('dm')) dmAnswer(m as DmClientMsg);
        const text = msg.t === 'say' ? cleanChat(msg.text ?? '') : null;
        if (text) setTimeout(() => feed({ t: 'chat', lines: [line(profile.id, text)] } satisfies ChatServerMsg), 80);
        return true;
      },
      close: () => {},
    };
  },
});
const say = (id: number, text: string) => feed({ t: 'chat', lines: [line(id, text)] } satisfies ChatServerMsg);

async function start(): Promise<void> {
  session.set(profile);
  const hud = mountHud({ root: ui, session, sfx, onMenu: () => {} });
  hud.setOnline(3);
  const chat = createChat({ root: ui, floor: link, character: (id) => chars.get(id), ...(engine ? { onFrame: (fn: (dt: number) => void) => engine.onFrame(fn), camera: engine.camera } : {}) });
  chat.setVisible(true);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const open = () => document.querySelector<HTMLButtonElement>('.chat-dock')?.click();
  await wait(300);
  switch (state) {
    case 'open':
      open();
      say(21, 'anyone want to split a shoe at bj-1?');
      await wait(400);
      say(22, 'sure, give me a minute to cash out');
      break;
    case 'unread':
      say(21, 'anyone want to split a shoe at bj-1?');
      await wait(700);
      say(22, 'sure, give me a minute to cash out');
      await wait(700);
      say(21, 'I will open a private lobby');
      break;
    case 'table': {
      let t = 0;
      const table = (id: number, text: string, ago = 0): ChatLine => ({ n: ++t, id, name: cast.find((p) => p.id === id)!.name, text, at: Date.now() - ago });
      chat.setTable({
        say: (text) => {
          setTimeout(() => chat.tableMessage({ t: 'chat', lines: [table(profile.id, text)] }), 80);
          return true;
        },
      });
      chat.tableMessage({ t: 'chat', lines: [], backlog: true });
      chat.tableMessage({ t: 'chat', lines: [table(21, 'good luck all', 30_000), table(22, 'dealer is showing a six, stand on anything', 12_000)] });
      open();
      await wait(300);
      say(21, 'meanwhile on the floor: who is at the craps table?');
      break;
    }
    case 'typing': {
      open();
      chat.focus();
      const input = document.querySelector<HTMLInputElement>('.chat-input')!;
      input.value = 'Split the aces or not? I never know with a dealer showing';
      input.dispatchEvent(new Event('input'));
      break;
    }
    case 'muted':
      open();
      feed({ t: 'chat.no', code: 'MUTED', msg: 'Muted for a minute: too many lines too fast.', until: Date.now() + 52_000, now: Date.now() } satisfies ChatServerMsg);
      break;
    case 'dms':
      open();
      document.getElementById('chat-tab-dm')!.click();
      break;
    case 'dm':
      chat.message(21, 'Lucky_Lou');
      break;
    case 'dmpeek':
      say(22, 'who has seats at craps?');
      whisper(21, 'table is open, come over');
      break;
    case 'hidden':
      open();
      chat.panel.setMuted(true);
      say(21, 'hello? anyone?');
      break;
  }
  // a table's bottom row, for the chat to rise over
  let tip: TipControl | null = null;
  if (q.get('bar') === '1') {
    const tray = new ChipTray({ undo: () => {}, clear: () => {}, rebet: () => {}, primary: { label: 'Deal', run: () => {} }, max: { mode: 'bet', run: () => {} } });
    ui.append(tray.root);
    const meters = el('div', 'bc-meters panel');
    meters.append(el('div', 'label', 'Banker 4 · Player 3 · Tie 1'));
    ui.append(meters);
    tip = new TipControl(ui, () => {});
    tip.set([500, 1000], 100_000);
    tip.place();
  }
  /** What the chat's dock or box covers: the rects it overlaps, the HUD's among them. */
  const overlaps = () => {
    const chat = document.querySelector('.chat')!;
    const mine = [...chat.querySelectorAll<HTMLElement>('.chat-dock, .chat-box')].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    const others = [...document.querySelectorAll<HTMLElement>('#ui .panel, #ui .hud')].filter((e) => !chat.contains(e) && e.getBoundingClientRect().width > 0);
    const hits: string[] = [];
    for (const r of mine) for (const o of others) {
      const b = o.getBoundingClientRect();
      if (r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom) hits.push(`${o.className.split(' ')[0]} (${Math.round(Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top))}px)`);
    }
    return hits;
  };
  (window as unknown as { dev: unknown }).dev = { engine, chat, say, whisper, feed: (m: unknown) => feed(m), overlaps, place: () => tip?.place() };
}

start().catch((err) => {
  console.error(err);
  ui.append(el('p', 'dev-error', String(err?.message ?? err)));
});
