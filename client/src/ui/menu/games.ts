// The main menu's game wall: a tile for each of the floor's best-known games, photographed at its
// own table (scripts/menu-tiles.mjs), with what it pays back on its best bet. A tile goes in and
// shows the way there. It stands beside the card on a wide screen; on a tall narrow one it is a
// strip in the card that slides sideways.

import './games.css';
import { el } from '../kit.ts';

/** A game on the wall. */
export interface GameTile {
  /** Its picture, assets/menu/<id>.webp. */
  id: string;
  /** What the map calls it (wayfinding.ts gameSpots), to show the way. */
  spot: string;
  name: string;
  /** What its best bet pays back, percent, as docs/ODDS-AUDIT.md proves it; none: players against players. */
  rtp?: number;
}

export const GAME_TILES: readonly GameTile[] = [
  { id: 'blackjack', spot: 'Blackjack', name: 'Blackjack', rtp: 99.67 },
  { id: 'roulette', spot: 'American Roulette', name: 'Roulette', rtp: 94.74 },
  { id: 'slots', spot: 'Neon Nights', name: 'Slots', rtp: 95.37 },
  { id: 'holdem', spot: "Texas Hold'em", name: "Texas Hold'em" },
  { id: 'baccarat', spot: 'Baccarat', name: 'Baccarat', rtp: 98.94 },
  { id: 'craps', spot: 'Craps', name: 'Craps', rtp: 98.64 },
  { id: 'videopoker', spot: 'Video Poker', name: 'Video Poker', rtp: 99.54 },
  { id: 'bigsix', spot: 'Big Six Wheel', name: 'Big Six', rtp: 88.89 },
];

/** Room for the wall beside the card. */
const WIDE = '(min-width: 1080px) and (min-height: 600px)';

export interface GameWall {
  dispose(): void;
}

/** Put the wall up in `root`, or in `card` before its `foot` where there's no room beside it. */
export function gameWall(root: HTMLElement, card: HTMLElement, foot: HTMLElement, pick: (spot: string) => void): GameWall {
  const wall = el('section', 'game-wall front-rise');
  wall.setAttribute('aria-label', 'Games');
  wall.append(el('h2', 'game-wall-head', 'Popular games'));
  const list = el('div', 'game-tiles');
  for (const g of GAME_TILES) {
    const b = el('button', 'game-tile');
    b.type = 'button';
    b.dataset.game = g.id;
    const pic = el('img', 'game-pic');
    pic.alt = '';
    pic.decoding = 'async';
    pic.draggable = false;
    pic.width = 360;
    pic.height = 460;
    pic.addEventListener('load', () => b.classList.add('ready'), { once: true });
    pic.src = `${import.meta.env.BASE_URL}assets/menu/${g.id}.webp`;
    b.append(pic, el('span', 'game-rtp', g.rtp === undefined ? 'No house edge' : `RTP ${g.rtp.toFixed(2)}%`), el('span', 'game-name', g.name));
    b.addEventListener('click', () => pick(g.spot));
    list.append(b);
  }
  wall.append(list);

  const wide = matchMedia(WIDE);
  const place = () => {
    wall.classList.toggle('beside', wide.matches);
    if (wide.matches) root.append(wall);
    else card.insertBefore(wall, foot);
  };
  place();
  wide.addEventListener('change', place);
  return { dispose: () => wide.removeEventListener('change', place) };
}
