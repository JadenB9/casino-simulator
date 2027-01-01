// Neon Runner's cabinets: the machines play themselves till somebody comes, and yours is drawn
// sharp on its own screen.

import * as THREE from 'three';
import type { Pose } from '../../gestures.ts';
import type { Stage } from '../stage.ts';
import { near } from '../sounds.ts';
import { Room, atControls, fill, lookFrom, screenTexture, type Arc, type Bay, type Slot } from './bay.ts';
import { Runner, SCREEN, Scene } from './runner.ts';
import { TUBE } from './machines.ts';

export class RunnerBay implements Bay {
  readonly front = 0.78;
  readonly name = 'Neon Runner';
  private readonly demo = screenTexture(SCREEN.w / 2, SCREEN.h / 2);
  private readonly demoScene = new Scene(0.5);
  private readonly demoMat = new THREE.MeshBasicMaterial({ map: this.demo.t, color: new THREE.Color(1.4, 1.4, 1.4) });
  private readonly meshes: THREE.Mesh[] = [];
  private readonly glass = new THREE.PlaneGeometry(TUBE.w, TUBE.h);
  private show = new Runner();
  private showT = 0;
  private mine: { c: Slot; st: Stage; room: Room; run: Runner; on: boolean; pic: ReturnType<typeof screenTexture>; scene: Scene; mat: THREE.MeshBasicMaterial; coins: number } | null = null;
  private best = 0;

  constructor(
    private readonly a: Arc,
    readonly slots: Slot[],
  ) {
    this.demoMat.name = 'own-arcade-demo';
    for (const s of slots) {
      const m = new THREE.Mesh(this.glass, this.demoMat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(s.m).multiply(new THREE.Matrix4().makeRotationX(-TUBE.lean).setPosition(0, TUBE.y, TUBE.z));
      this.meshes.push(m);
      a.group.add(m);
    }
    for (let i = 0; i < 120; i++) this.playSelf(1 / 30);
    this.drawDemo();
  }

  private playSelf(dt: number): void {
    if (this.show.over) this.show = new Runner();
    for (let i = 0; i < 4; i++) {
      this.show.auto();
      this.show.step(dt / 4);
    }
    this.show.heard.length = 0;
  }
  private drawDemo(): void {
    this.show.draw(this.demo.g, this.demoScene, this.demo.c.width, 'INSERT CHIP', Math.max(5000, this.best), 'NEON RUNNER');
    this.demo.t.needsUpdate = true;
  }

  begin(c: Slot, st: Stage): void {
    const k = this.a.high ? 1.5 : 1;
    const pic = screenTexture(SCREEN.w * k, SCREEN.h * k);
    const mat = new THREE.MeshBasicMaterial({ map: pic.t, color: new THREE.Color(1.45, 1.45, 1.45) });
    mat.name = 'own-arcade-screen';
    this.meshes[this.slots.indexOf(c)]!.material = mat;
    this.mine = { c, st, room: new Room(st), run: new Runner(), on: false, pic, scene: new Scene(k), mat, coins: 0 };
    lookFrom(this.a.host.camera);
    const go = (on: boolean) => {
      const m = this.mine;
      if (!m) return;
      if (m.on) m.run.jump(on);
      else if (on) this.start();
    };
    st.hold('Slide', ['ArrowDown', 'KeyS'], (on) => this.mine?.on && this.mine.run.duck(on));
    st.hold('Jump', ['Space', 'ArrowUp', 'KeyW', 'Enter'], go, 'primary');
    st.onPress = (_, on) => go(on);
    st.say('Jump, and jump again in the air. Hold for higher.');
  }

  private start(): void {
    const m = this.mine!;
    if (m.run.over && m.room.k < 1) return;
    if (!this.a.host.send(m.c.at, { k: 'start' })) return;
    m.run = new Runner();
    m.on = true;
  }

  update(dt: number, _now: number, seen: (c: Slot) => number): void {
    const close = Math.min(...this.slots.filter((s) => s !== this.mine?.c).map(seen));
    if (close < 14 && (this.showT += dt) > (close < 5 ? 1 / 30 : 1 / 12)) {
      this.playSelf(Math.min(0.1, this.showT));
      this.showT = 0;
      this.drawDemo();
    }
    const m = this.mine;
    if (!m) return;
    const S = this.a.host.sounds;
    if (m.on) {
      // in even steps, so a slow frame doesn't carry you through anything
      const n = Math.max(1, Math.ceil(Math.min(dt, 0.1) * 120));
      for (let i = 0; i < n; i++) m.run.step(Math.min(dt, 0.1) / n);
      for (const h of m.run.heard.splice(0)) {
        if (h === 'jump') S.jump(0.8);
        else if (h === 'chip') S.coin(0.8, Math.min(12, m.run.combo % 13));
        else if (h === 'hit') S.ouch(0.9);
        else if (h === 'seven') S.bells(1);
        else if (h === 'land') S.tick(0.5);
      }
      if (m.run.over) {
        m.on = false;
        const v = Math.floor(m.run.score);
        this.a.host.send(m.c.at, { k: 'over', v });
        S.chime(0.8, v > this.best);
        this.best = Math.max(this.best, v);
        m.st.say(`${v.toLocaleString('en-US')} points, ${m.run.chips} chips.`);
      }
    } else m.run.step(Math.min(dt, 0.05) * (m.run.over ? 1 : 0));
    m.run.draw(m.pic.g, m.scene, m.pic.c.width, 'PLAYER 1', this.best, m.on ? '' : m.run.over ? 'GAME OVER' : 'NEON RUNNER', m.run.over ? 'JUMP TO GO AGAIN' : 'JUMP TO START');
    m.pic.t.needsUpdate = true;
  }

  view(cam: THREE.PerspectiveCamera, dt: number): void {
    const m = this.mine!;
    fill(cam, m.c.m, [0, TUBE.y, TUBE.z], [0, Math.sin(TUBE.lean), Math.cos(TUBE.lean)], TUBE.w + 0.05, TUBE.h + 0.03, m.room.update(dt));
  }

  pose(_: Slot, t: number): Pose {
    return atControls(t, 0.16);
  }

  /** Heard from beside it. */
  hum(d: number): number {
    return near(d);
  }

  end(): void {
    const m = this.mine;
    if (!m) return;
    this.meshes[this.slots.indexOf(m.c)]!.material = this.demoMat;
    if (m.on && m.run.score > 50) this.a.host.send(m.c.at, { k: 'over', v: Math.floor(m.run.score) });
    m.mat.dispose();
    m.pic.t.dispose();
    this.mine = null;
  }

  dispose(): void {
    this.end();
    this.glass.dispose();
    this.demoMat.dispose();
    this.demo.t.dispose();
  }
}
