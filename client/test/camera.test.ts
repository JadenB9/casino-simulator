// First person's arithmetic and the camera setting: how far each view lets you look up and down,
// where the eyes are over the head bone as the look nods, and the choice kept for next time.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HEAD_Y, chorded, clampPitch, eyeOffset, headHeight, jabPull, showsFromFront, spring, stepToward } from '../src/world/player.ts';
import { Collider } from '../src/world/collision.ts';
import { EMOTES } from '../../shared/src/protocol.ts';

/** The walker's circle (player.ts RADIUS) and the near plane's reach from the camera (0.05 m out, under 0.09 m across). */
const WALKER = 0.3;
const NEAR_REACH = 0.09;

describe('pitch', () => {
  it('keeps the follow camera between a little under the head and high above', () => {
    expect(clampPitch(0.26, 'third')).toBe(0.26);
    expect(clampPitch(-1, 'third')).toBe(-0.3);
    expect(clampPitch(2, 'third')).toBe(1.1);
  });

  it('lets the eyes look much further: down past the chest to the shoes, up to the chandeliers', () => {
    expect(clampPitch(1.3, 'first')).toBe(1.3);
    expect(clampPitch(-1.3, 'first')).toBe(-1.3);
    expect(clampPitch(3, 'first')).toBe(1.4);
    expect(clampPitch(-3, 'first')).toBe(-1.35);
    // about 80 degrees down and 77 up
    expect((clampPitch(9, 'first') * 180) / Math.PI).toBeGreaterThan(79);
    expect((-clampPitch(-9, 'first') * 180) / Math.PI).toBeGreaterThan(76);
  });

  it('never lets a broken input through', () => {
    for (const view of ['first', 'third'] as const) {
      expect(Number.isFinite(clampPitch(Number.NaN, view))).toBe(true);
      expect(Number.isFinite(clampPitch(Number.POSITIVE_INFINITY, view))).toBe(true);
    }
  });
});

describe('a click while you aim', () => {
  it('counts the left button with the right one held, and nothing a pointerdown already told of', () => {
    // (buttons: 1 left, 2 right, 4 middle)
    expect(chorded({ button: 0, buttons: 3 })).toBe(true);
    expect(chorded({ button: 0, buttons: 5 })).toBe(true);
    // the left alone comes as a pointerdown too: counted here as well, it would fire twice
    expect(chorded({ button: 0, buttons: 1 })).toBe(false);
    expect(chorded({ button: 2, buttons: 3 })).toBe(false);
    expect(chorded({ button: 2, buttons: 2 })).toBe(false);
  });
});

describe('the eyes', () => {
  it('stand over the head bone as drawn, whatever the body', () => {
    // both bodies' head joints measure 1.55 m standing; a taller model's would be higher
    expect(headHeight(1.547, 0)).toBeCloseTo(1.547, 9);
    expect(headHeight(1.7, 0)).toBeCloseTo(1.7, 9);
    // before the model has loaded
    expect(headHeight(null, 0)).toBe(HEAD_Y);
  });

  it('sink with the body onto a seat and rise with anything that lifts the walker', () => {
    // on a bench the drawn head is about 0.4 m lower
    expect(headHeight(1.15, 0)).toBeLessThan(headHeight(1.547, 0) - 0.3);
    // a ride 0.2 m up lifts the eyes the same
    expect(headHeight(1.547, 0.2) - headHeight(1.547, 0)).toBeCloseTo(0.2, 9);
    expect(headHeight(null, 0.2) - headHeight(null, 0)).toBeCloseTo(0.2, 9);
  });

  it('are where the face is looking level: over the joint and a little ahead', () => {
    const o = eyeOffset(0);
    expect(o.up).toBeCloseTo(0.11, 9);
    expect(o.ahead).toBeCloseTo(0.16, 9);
    // about 1.66 m up on a standing body
    expect(headHeight(1.547, 0) + o.up).toBeCloseTo(1.657, 3);
  });

  it('tip forward over the chest looking down and back looking up, as a head nods', () => {
    const level = eyeOffset(0);
    const down = eyeOffset(1.4);
    const up = eyeOffset(-1.35);
    expect(down.ahead).toBeGreaterThan(level.ahead);
    expect(down.up).toBeLessThan(level.up);
    expect(up.ahead).toBeLessThan(level.ahead);
    expect(up.up).toBeGreaterThan(level.up);
    // past the limits the head nods no further
    expect(eyeOffset(3)).toEqual(down);
  });

  it('stay inside the walker at every pitch, so no wall or column comes within the near plane', () => {
    for (let p = -1.5; p <= 1.5; p += 0.01) {
      const o = eyeOffset(p);
      expect(o.ahead).toBeGreaterThanOrEqual(0);
      expect(o.ahead + NEAR_REACH).toBeLessThanOrEqual(WALKER);
    }
  });
});

describe('your own gestures in first person', () => {
  it('swings out in front for every emote, free, bought or earned', () => {
    for (const e of EMOTES) expect(showsFromFront(e)).toBe(true);
  });

  it('keeps the eyes put for a punch thrown or taken, and anything else', () => {
    for (const g of ['punch', 'hit', 'brush', 'deal', 'sweep', 'pay', '']) expect(showsFromFront(g)).toBe(false);
  });

  it('draws the eyes back for a punch you throw, so the fist goes out to arm\'s length, and forward again', () => {
    for (const t of [0, -1, Number.NaN, 0.62, 5]) expect(jabPull(t)).toBe(0);
    // all the way back before the fist starts out (the wind-up is 0.12 s), held while it's out
    expect(jabPull(0.12)).toBe(1);
    expect(jabPull(0.3)).toBe(1);
    expect(jabPull(0.06)).toBeGreaterThan(0);
    expect(jabPull(0.06)).toBeLessThan(1);
    // and forward again as it comes home
    expect(jabPull(0.55)).toBeLessThan(jabPull(0.45));
  });
});

describe('the swing between views', () => {
  it('steps toward its end and stops there', () => {
    expect(stepToward(0, 1, 0.3)).toBeCloseTo(0.3, 9);
    expect(stepToward(0.9, 1, 0.3)).toBe(1);
    expect(stepToward(1, 0, 0.25)).toBe(0.75);
    expect(stepToward(0.1, 0, 0.25)).toBe(0);
    expect(stepToward(0.5, 1, 0)).toBe(0.5);
    expect(stepToward(0.5, 1, Number.NaN)).toBe(0.5);
  });
});

describe('the camera setting', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('starts in third person', async () => {
    const m = await import('../src/world/mouse.ts');
    expect(m.loadMouse().view).toBe('third');
  });

  it('is saved and read back on the next load, next to the mouse settings', async () => {
    let m = await import('../src/world/mouse.ts');
    m.setMouseSettings({ sensitivity: 1.5 });
    m.setMouseSettings({ view: 'first' });
    expect(store.get('casino.camera.view')).toBe('first');
    // the next page load
    vi.resetModules();
    m = await import('../src/world/mouse.ts');
    expect(m.loadMouse()).toEqual({ sensitivity: 1.5, capture: true, view: 'first' });
    m.setMouseSettings({ view: 'third' });
    vi.resetModules();
    m = await import('../src/world/mouse.ts');
    expect(m.loadMouse().view).toBe('third');
  });

  it('tells the walking player at once, and changing it leaves the mouse settings alone', async () => {
    const m = await import('../src/world/mouse.ts');
    m.setMouseSettings({ capture: false, sensitivity: 0.5 });
    const heard: string[] = [];
    const off = m.onMouseChange((s) => heard.push(s.view));
    m.setMouseSettings({ view: 'first' });
    off();
    m.setMouseSettings({ view: 'third' });
    expect(heard).toEqual(['first']);
    expect(m.loadMouse()).toEqual({ sensitivity: 0.5, capture: false, view: 'third' });
  });

  it('ignores anything but the two views, stored or given', async () => {
    store.set('casino.camera.view', 'sideways');
    const m = await import('../src/world/mouse.ts');
    expect(m.loadMouse().view).toBe('third');
    m.setMouseSettings({ view: 'first' });
    m.setMouseSettings({ view: 'overhead' as never });
    expect(m.loadMouse().view).toBe('first');
  });

  it('lasts the page when storage is blocked', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const m = await import('../src/world/mouse.ts');
    expect(m.loadMouse().view).toBe('third');
    m.setMouseSettings({ view: 'first' });
    expect(m.loadMouse().view).toBe('first');
  });
});

describe('the follow camera (v8)', () => {
  it('springs to where it is going without overshooting, from rest or on the move', () => {
    for (const v of [0, 5, -5]) {
      const s = { x: 0, v };
      let past = false;
      for (let i = 0; i < 240; i++) {
        spring(s, 1, 16, 1 / 60);
        // (a start moving away comes back, but never beyond the target)
        if (s.x > 1 + 1e-9) past = true;
      }
      expect(past).toBe(false);
      expect(s.x).toBeCloseTo(1, 6);
      expect(Math.abs(s.v)).toBeLessThan(1e-4);
    }
  });

  it('starts and stops smoothly: no jolt in the first frame, half way in under a fifth of a second', () => {
    const s = { x: 0, v: 0 };
    spring(s, 1, 16, 1 / 60);
    // the first frame moves a little (a first-order ease would jump 23% of the way at once)
    expect(s.x).toBeLessThan(0.05);
    for (let i = 1; i < 10; i++) spring(s, 1, 16, 1 / 60);
    expect(s.x).toBeGreaterThan(0.5);
  });

  it('comes to the same place whatever the frame rate', () => {
    const a = { x: 0, v: 0 };
    const b = { x: 0, v: 0 };
    for (let i = 0; i < 30; i++) spring(a, 2, 10, 1 / 30);
    for (let i = 0; i < 120; i++) spring(b, 2, 10, 1 / 120);
    expect(a.x).toBeCloseTo(b.x, 4);
  });

  it('tells walls from columns: the probe asks the boxes or the posts alone', () => {
    const col = new Collider();
    col.box(0, 2, 4, 0.2, 0, 3);
    col.post(0, 1, 0.2, 3);
    const o = { x: 0, y: 1.5, z: 0 };
    const dir = { x: 0, y: 0, z: 1 };
    expect(col.raycast(o, dir, 5)).toBeCloseTo(0.8, 6);
    expect(col.raycast(o, dir, 5, 'boxes')).toBeCloseTo(1.9, 6);
    expect(col.raycast(o, dir, 5, 'posts')).toBeCloseTo(0.8, 6);
    // nothing in the way, and a ray over a low box
    expect(col.raycast(o, { x: 0, y: 0, z: -1 }, 5)).toBe(5);
    col.box(0, -2, 2, 0.2, 0, 1);
    expect(col.raycast(o, { x: 0, y: 0, z: -1 }, 5)).toBe(5);
  });
});
