// The boutique, the valet's showroom and the dressing room (render/apart.ts): each is on a layer of
// its own, lit by its own lamps only and always the same number of them, and the camera gets the
// casino back when the last one closes. That's what lets their shaders be made before they open.

import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { APART, RoomApart, evenLamps, seenApart, warmApart } from '../src/render/apart.ts';
import { drawnBy } from '../src/render/ready.ts';
import { firstUse } from '../src/render/slices.ts';

const lamps = (g: THREE.Object3D) => {
  let spots = 0;
  let points = 0;
  g.traverse((o) => {
    if ((o as THREE.SpotLight).isSpotLight) spots++;
    if ((o as THREE.PointLight).isPointLight) points++;
  });
  return { spots, points };
};

/** A renderer that makes a shader a material and lamp count, each `ready` when told. */
function fake() {
  const programs: { key: string; usedTimes: number; done: boolean; looked: number; isReady(): boolean; getUniforms(): void }[] = [];
  const kept = new WeakMap<object, { programs: Map<string, unknown>; currentProgram?: unknown }>();
  const state = { instant: false };
  const r = {
    info: { programs },
    properties: { get: (m: object) => kept.get(m) ?? (kept.set(m, { programs: new Map() }), kept.get(m)!) },
    initTexture() {},
    compile(o: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
      let n = 0;
      scene.traverseVisible((l) => void ((l as THREE.Light).isLight && l.layers.test(camera.layers) && n++));
      o.traverse((x) => {
        const m = (x as THREE.Mesh).material as THREE.Material | undefined;
        if (!m) return;
        const key = `${m.type} ${n}`;
        let p = programs.find((q) => q.key === key);
        if (!p) programs.push((p = { key, usedTimes: 0, done: state.instant, looked: 0, isReady: () => p!.done, getUniforms: () => void p!.looked++ }));
        const k = r.properties.get(m);
        if (!k.programs.has(key)) p.usedTimes++;
        k.programs.set(key, p);
        k.currentProgram = p;
      });
      return new Set();
    },
    async compileAsync(o: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
      r.compile(o, camera, scene);
      for (const p of programs) p.done = true;
      return o;
    },
  };
  return { r: r as unknown as THREE.WebGLRenderer, programs, state };
}

const tick = () => new Promise((done) => setTimeout(done, 300));
const room = () => {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  g.add(box, new THREE.SpotLight(), new THREE.PointLight());
  evenLamps(g);
  return { g, box };
};

beforeAll(() => void vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 16)));
afterAll(() => void vi.unstubAllGlobals());
afterEach(() => drawnBy(null));

describe('rooms of their own', () => {
  it('all have the same number of lamps', () => {
    const a = room().g;
    const b = new THREE.Group();
    b.add(new THREE.SpotLight(), new THREE.SpotLight());
    evenLamps(b);
    expect(lamps(a)).toEqual(lamps(b));
  });

  it('show the camera nothing of the casino, and give it back when the last one closes', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const table = new THREE.Mesh();
    const sun = new THREE.DirectionalLight();
    scene.add(table, sun);
    const one = room();
    const two = room();
    const a = new RoomApart(scene, camera, one.g);
    expect(camera.layers.test(table.layers)).toBe(false);
    expect(camera.layers.test(sun.layers)).toBe(false);
    expect(camera.layers.test(one.box.layers)).toBe(true);
    const b = new RoomApart(scene, camera, two.g);
    a.leave();
    a.leave();
    expect(camera.layers.test(table.layers)).toBe(false);
    b.leave();
    expect(camera.layers.test(table.layers)).toBe(true);
    expect(one.g.parent).toBeNull();
  });

  it('show each thing as soon as its shader is there, and never wait for it', async () => {
    const { r, programs } = fake();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    drawnBy({ renderer: r, camera, scene });
    const { g, box } = room();
    const apart = new RoomApart(scene, camera, g);
    expect(camera.layers.test(box.layers)).toBe(false);
    await tick();
    expect(camera.layers.test(box.layers)).toBe(false);
    programs[0]!.done = true;
    await tick();
    expect(camera.layers.test(box.layers)).toBe(true);
    // the next thing of the same kind is there at once
    const hat = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    g.add(hat);
    apart.take();
    expect(camera.layers.test(hat.layers)).toBe(true);
    apart.leave();
  });

  it('made ready ahead, open with nothing left to make', async () => {
    const { r, programs } = fake();
    const scene = new THREE.Scene();
    scene.add(new THREE.DirectionalLight());
    const camera = new THREE.PerspectiveCamera();
    drawnBy({ renderer: r, camera, scene });
    const shadows = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    scene.add(shadows);
    seenApart(shadows);
    await warmApart(room().g);
    const made = programs.length;
    // (the camera itself stayed in the casino, and the shaders outlive the room they were made for)
    expect(camera.layers.mask).toBe(1);
    expect(programs.every((p) => p.usedTimes >= 2)).toBe(true);
    const { g, box } = room();
    const apart = new RoomApart(scene, camera, g);
    expect(programs.length).toBe(made);
    expect(camera.layers.test(box.layers)).toBe(true);
    // what one draw holds for everybody is seen here and in the casino
    expect(camera.layers.test(shadows.layers)).toBe(true);
    apart.leave();
    expect(camera.layers.test(shadows.layers)).toBe(true);
  });

  it('a shader still being made is not looked into', async () => {
    const { r, programs } = fake();
    const scene = new THREE.Scene();
    r.compile(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.PerspectiveCamera(), scene);
    await firstUse(r, true);
    expect(programs[0]!.looked).toBe(0);
    programs[0]!.done = true;
    await firstUse(r, true);
    await firstUse(r, true);
    expect(programs[0]!.looked).toBe(1);
  });
});

it('the rooms are on a layer nothing else uses', () => {
  expect(APART).toBeGreaterThan(0);
});
