// The characters' planted feet. measureGait() reads how far a walk or run clip carries the body from
// its feet; motionOf() and speedOf() are the setMotion numbers' ground speeds, both ways.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { measureGait } from '../src/world/characters.ts';
import { MOTION_MAX, RUN_CYCLE, WALK_CYCLE, motionOf, speedOf } from '../src/world/contract.ts';

/**
 * Two feet stepping: each slides back from `half` ahead of the middle to `half` behind while it's
 * down (the first half of its cycle), then swings forward in the air. The right foot is furthest
 * ahead `lead` of the way into the clip, the left half a cycle on.
 */
function stepping(name: string, dur: number, half: number, lead: number): THREE.AnimationClip {
  const foot = (from: number): { times: number[]; values: number[] } => {
    const times: number[] = [];
    const values: number[] = [];
    for (let i = 0; i <= 400; i++) {
      const p = (((i / 400 - from) % 1) + 1) % 1;
      const down = p <= 0.5;
      times.push((i / 400) * dur);
      values.push(0, down ? 0 : 0.1, down ? half - 4 * half * p : -half + 4 * half * (p - 0.5));
    }
    return { times, values };
  };
  const r = foot(lead);
  const l = foot(lead + 0.5);
  return new THREE.AnimationClip(name, dur, [new THREE.VectorKeyframeTrack('FootR.position', r.times, r.values), new THREE.VectorKeyframeTrack('FootL.position', l.times, l.values)]);
}

function rig(): THREE.Object3D {
  const root = new THREE.Group();
  const r = new THREE.Object3D();
  r.name = 'FootR';
  const l = new THREE.Object3D();
  l.name = 'FootL';
  root.add(r, l);
  return root;
}

describe('measureGait', () => {
  it('reads how far each clip carries the body in a cycle, from the foot that is down', () => {
    // each foot slides 0.8 m back under the body per step: a 1.6 m stride per cycle
    const g = measureGait(rig(), [stepping('Walk', 1.333, 0.4, 0), stepping('Run', 0.8, 0.55, 0.25)])!;
    expect(g).not.toBeNull();
    expect(g[0]!.length).toBeCloseTo(1.6, 1);
    expect(g[0]!.dur).toBeCloseTo(1.333, 6);
    expect(g[1]!.length).toBeCloseTo(2.2, 1);
  });

  it('takes the clip\'s own word for its stride, and every pace it has, slowest first', () => {
    const run = stepping('Run', 0.8, 0.55, 0.25);
    run.userData.stride = 2.4;
    const g = measureGait(rig(), [stepping('Sprint', 0.6, 0.8, 0), run, stepping('Walk', 1.333, 0.4, 0), stepping('Brisk', 0.9, 0.45, 0)])!;
    expect(g).toHaveLength(4);
    expect(g[2]!.length).toBe(2.4);
    const pace = g.map((c) => c.length / c.dur);
    expect(pace).toEqual([...pace].sort((a, b) => a - b));
  });

  it('notes where the right foot leads, to play the two clips in step', () => {
    const g = measureGait(rig(), [stepping('Walk', 1.333, 0.4, 0), stepping('Run', 0.8, 0.55, 0.25)])!;
    expect(g[0]!.at).toBeCloseTo(0, 1);
    expect(g[1]!.at).toBeCloseTo(0.25, 1);
  });

  it('gives up on a model without feet or clips (the old blend by weight takes over)', () => {
    expect(measureGait(new THREE.Group(), [stepping('Walk', 1, 0.4, 0), stepping('Run', 1, 0.4, 0)])).toBeNull();
    expect(measureGait(rig(), [stepping('Walk', 1, 0.4, 0)])).toBeNull();
  });
});

describe('motion numbers', () => {
  it('are a walk at 1 and a run at 2, and nothing for standing still', () => {
    expect(motionOf(WALK_CYCLE)).toBeCloseTo(1, 9);
    expect(motionOf(RUN_CYCLE)).toBeCloseTo(2, 9);
    expect(motionOf(0)).toBe(0);
    expect(motionOf(0.01)).toBe(0);
    expect(motionOf(Number.NaN)).toBe(0);
  });

  it('turn back into the speed they were made from, up to the fastest anything goes', () => {
    for (const v of [0.3, 1, 1.75, 2.6, 4.8, 6.5]) expect(speedOf(motionOf(v))).toBeCloseTo(v, 9);
    expect(motionOf(100)).toBe(MOTION_MAX);
  });

  it('only ever grow with the speed', () => {
    let last = -1;
    for (let v = 0; v < 9; v += 0.05) {
      const m = motionOf(v);
      expect(m).toBeGreaterThanOrEqual(last);
      last = m;
    }
  });
});
