// 2.2.1: what says that the lobby's double doors are an elevator. Over them a lit strip with the
// arrows, and on the wall beside them the house's directory, floor by floor, as a hotel has one.
// (From the lobby the doors looked like the way out: nothing named the floors before you were in
// the car.) One canvas, one mesh.

import * as THREE from 'three';
import { FLOORS } from '../../../../shared/src/lifts.ts';

const W = 1024;
const H = 1024;
/** The strip's place in the canvas, and the directory's under it (px). */
const STRIP = { w: W, h: 136 };
const BOARD = { y: 144, w: 560, h: 880 };
/** How big they are on the wall (m). */
export const STRIP_SIZE = { w: 1.5, h: (1.5 * STRIP.h) / STRIP.w };
export const BOARD_SIZE = { w: 0.56, h: (0.56 * BOARD.h) / BOARD.w };

function part(size: { w: number; h: number }, x: number, y: number, w: number, h: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(size.w, size.h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / W, 1 - (y + (1 - uv.getY(i)) * h) / H);
  return g;
}

/** The strip and the board as planes facing +z, each round its own middle. */
export function signPlanes(): { strip: THREE.BufferGeometry; board: THREE.BufferGeometry } {
  return { strip: part(STRIP_SIZE, 0, 0, STRIP.w, STRIP.h), board: part(BOARD_SIZE, 0, BOARD.y, BOARD.w, BOARD.h) };
}

export function signTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const arrow = (x: number, y: number, up: boolean, r: number) => {
    const s = up ? -1 : 1;
    g.beginPath();
    g.moveTo(x - r, y - s * r * 0.62);
    g.lineTo(x + r, y - s * r * 0.62);
    g.lineTo(x, y + s * r * 0.86);
    g.closePath();
    g.fill();
  };
  const draw = () => {
    g.textBaseline = 'middle';
    // the strip: lit letters on black
    g.fillStyle = '#0c0907';
    g.fillRect(0, 0, W, STRIP.h + 4);
    g.fillStyle = '#ffdf9e';
    g.textAlign = 'center';
    g.font = '700 92px "Barlow Condensed", Arial, sans-serif';
    const word = 'ELEVATOR';
    const gap = 22;
    const wide = [...word].reduce((n, ch) => n + g.measureText(ch).width + gap, -gap);
    let x = W / 2 - wide / 2;
    g.textAlign = 'left';
    for (const ch of word) {
      g.fillText(ch, x, STRIP.h / 2 + 5);
      x += g.measureText(ch).width + gap;
    }
    arrow(W / 2 - wide / 2 - 96, STRIP.h / 2, true, 34);
    arrow(W / 2 + wide / 2 + 96, STRIP.h / 2, false, 34);
    // the directory: a row to a floor, top to bottom as they lie
    const { y: by, w, h } = BOARD;
    g.fillStyle = '#100c0a';
    g.fillRect(0, by - 4, w + 4, h + 4);
    const head = 84;
    g.fillStyle = '#ffdf9e';
    g.textAlign = 'center';
    g.font = '700 44px "Barlow Condensed", Arial, sans-serif';
    g.fillText('FLOORS', w / 2, by + head / 2 + 6);
    const row = (h - head - 16) / FLOORS.length;
    FLOORS.forEach((f, i) => {
      const y = by + head + row * i;
      const here = f.zone === 'casino';
      if (here) {
        g.fillStyle = '#5a1a1e';
        g.fillRect(14, y + 3, w - 28, row - 6);
      }
      g.fillStyle = 'rgba(255, 223, 158, 0.28)';
      g.fillRect(14, y, w - 28, 2);
      g.textAlign = 'center';
      g.fillStyle = '#ffdf9e';
      g.font = '700 56px "Barlow Condensed", Arial, sans-serif';
      g.fillText(f.key, 58, y + row / 2 + 4);
      g.textAlign = 'left';
      g.fillStyle = '#fff6e4';
      g.font = '600 41px "Barlow Condensed", Arial, sans-serif';
      g.fillText(f.name, 112, y + row / 2 - 16, w - 130);
      g.fillStyle = '#d8c6a4';
      g.font = '500 28px "Barlow Condensed", Arial, sans-serif';
      g.fillText(here ? 'You are here' : f.about, 112, y + row / 2 + 24, w - 130);
    });
    tex.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return tex;
}
