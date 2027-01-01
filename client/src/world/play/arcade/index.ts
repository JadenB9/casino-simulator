// 2.2: the arcade: walk up to a machine and play it. At Lucky Lanes and in the apartments. Who is at
// which machine comes from the server; each kind of machine draws and plays itself (the bays).

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { PlayEvent } from '../../../../../shared/src/play/protocol.ts';
import { BOARD_OF, type ArcadeState } from '../../../../../shared/src/play/arcade.ts';
import type { Person } from '../../characters.ts';
import type { Spot } from '../../interact.ts';
import type { RecordWall } from '../../floors/common.ts';
import { signFonts } from '../../floors/common.ts';
import type { Game, Placed, PlayHost, Records } from '../index.ts';
import { Stage } from '../stage.ts';
import type { Arc, Bay, Cab, Slot } from './bay.ts';
import { AirBay } from './air-bay.ts';
import { HoopsBay } from './hoops-bay.ts';
import { PinballBay } from './pinball-bay.ts';
import { RunnerBay } from './runner-bay.ts';
import { Faces, artSheet, buildAir, buildHoops, buildPinball, buildRunner, type Add } from './machines.ts';

export type { Cab } from './bay.ts';
export { FOOT } from './machines.ts';

const TITLE = { runner: 'Neon Runner', pinball: 'High Roller pinball', hoops: 'Lucky Hoops', air: 'Air hockey' } as const;
const ASK = { runner: 'Play Neon Runner', pinball: 'Play pinball', hoops: 'Shoot hoops', air: 'Play air hockey' } as const;

const place = (c: Cab) => new THREE.Matrix4().makeRotationY(c.ry).setPosition(c.x, c.y ?? 0, c.z);

/** The machines themselves, into the zone's own geometry; the faces that wear artwork come back. */
export function buildMachines(add: Add, cabs: readonly Cab[], high: boolean): Faces {
  const faces = new Faces();
  for (const c of cabs) {
    const m = place(c);
    if (c.g === 'runner') buildRunner(add, faces, m, high);
    else if (c.g === 'pinball') buildPinball(add, faces, m, high);
    else if (c.g === 'hoops') buildHoops(add, faces, m, high);
    else buildAir(add, faces, m);
  }
  return faces;
}

/** The machines' faces on their own, where nobody plays them (a store's, one being carried). */
export function artMesh(cabs: readonly Omit<Cab, 'at'>[], high: boolean): { mesh: THREE.Mesh; dispose(): void } {
  const art = artSheet(high);
  const mat = new THREE.MeshBasicMaterial({ map: art.texture, vertexColors: true });
  mat.name = 'own-arcade-art';
  const mesh = new THREE.Mesh(buildMachines(() => {}, cabs.map((c) => ({ at: '', ...c })), high).geometry(), mat);
  void signFonts().then(() => art.redraw());
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      art.texture.dispose();
    },
  };
}

export class Arcade implements Game {
  private readonly bays: Bay[] = [];
  private readonly slots: Slot[];
  private readonly group = new THREE.Group();
  private readonly arc: Arc;
  private readonly art: ReturnType<typeof artSheet>;
  private readonly skin: THREE.Mesh;
  private mine: { bay: Bay; c: Slot; st: Stage } | null = null;
  private joining: { at: string; until: number } | null = null;
  private clock = 0;

  constructor(
    private readonly host: PlayHost,
    parent: THREE.Object3D,
    cabs: readonly Cab[],
    faces: Faces,
    quality: Quality,
    private readonly walls: readonly RecordWall[] = [],
  ) {
    const high = quality === 'high';
    this.art = artSheet(high);
    const sheet = new THREE.MeshBasicMaterial({ map: this.art.texture, vertexColors: true });
    sheet.name = 'own-arcade-art';
    this.group.name = 'arcade';
    parent.add(this.group);
    this.skin = new THREE.Mesh(faces.geometry(), sheet);
    this.skin.matrixAutoUpdate = false;
    this.group.add(this.skin);
    this.arc = { host, group: this.group, quality, high, sheet };
    this.slots = cabs.map((c) => ({ ...c, m: place(c), s: null }));
    const of = (g: Cab['g']) => this.slots.filter((s) => s.g === g);
    const kinds = { runner: RunnerBay, pinball: PinballBay, hoops: HoopsBay, air: AirBay } as const;
    for (const g of ['runner', 'pinball', 'hoops', 'air'] as const) if (of(g).length) this.bays.push(new kinds[g](this.arc, of(g)));
    void signFonts().then(() => {
      this.art.redraw();
      for (const b of this.bays) if (b instanceof PinballBay) b.redraw();
    });
  }

  private find(at: string): { bay: Bay; c: Slot } | null {
    for (const bay of this.bays) {
      const c = bay.slots.find((s) => s.at === at);
      if (c) return { bay, c };
    }
    return null;
  }

  // --- what the server says ------------------------------------------------------------------------------

  fits(at: string): boolean {
    return this.slots.some((s) => s.at === at);
  }

  set(at: string, s: unknown | null): void {
    const f = this.find(at);
    if (f) this.seat(f.bay, f.c, s as ArcadeState | null);
  }

  on(at: string, id: number, ev: PlayEvent[], s: unknown): void {
    const f = this.find(at);
    if (!f) return;
    this.seat(f.bay, f.c, s as ArcadeState | null);
    for (const e of ev) {
      f.bay.event?.(f.c, e);
      if (e.k === 'score') for (const w of this.walls) if (w.board === BOARD_OF[f.c.g]) w.soon();
    }
    const me = this.host.me;
    if (f.c.s?.p?.id === me && !this.mine && this.joining?.at === at && id === me) this.start(f.bay, f.c);
    else if (this.mine?.c === f.c && f.c.s?.p?.id !== me) this.stop();
  }

  private seat(bay: Bay, c: Slot, s: ArcadeState | null): void {
    const was = c.s?.p?.id;
    c.s = s?.p ? s : null;
    if (was && was !== c.s?.p?.id && was !== this.host.me) this.host.body(was)?.hold(null);
    void bay;
  }

  records(r: Records): void {
    for (const w of this.walls) w.hear(r);
  }

  // --- you --------------------------------------------------------------------------------------------------

  private stand(bay: Bay, c: Slot, out: THREE.Vector3): THREE.Vector3 {
    return out.set(0, 0, bay.front).applyMatrix4(c.m);
  }

  spots(p: THREE.Vector3): Spot[] {
    const out: Spot[] = [];
    for (const bay of this.bays)
      for (const c of bay.slots) {
        if (c.s?.p) continue;
        const d = this.stand(bay, c, _v).distanceTo(_w.set(p.x, _v.y, p.z));
        if (d > 0.95) continue;
        out.push({ key: c.at, x: c.x, z: c.z, d: d * 0.6, label: ASK[c.g], use: () => this.join(c) });
      }
    return out;
  }

  private join(c: Slot): void {
    if (this.host.send(c.at, { k: 'join' })) this.joining = { at: c.at, until: this.host.now() + 4000 };
  }

  private start(bay: Bay, c: Slot): void {
    this.joining = null;
    this.host.take(this);
    const st = new Stage(this.host.ui, TITLE[c.g], () => this.leave());
    this.mine = { bay, c, st };
    this.stand(bay, c, _v);
    this.host.stand({ x: _v.x, y: _v.y, z: _v.z, yaw: c.ry + Math.PI });
    this.host.player.character.setMotion(0);
    bay.begin(c, st);
  }

  private leave(): void {
    const m = this.mine;
    this.stop();
    if (m) this.host.send(m.c.at, { k: 'leave' });
  }

  private stop(): void {
    const m = this.mine;
    this.mine = null;
    this.joining = null;
    if (!m) return;
    m.bay.end();
    m.st.close();
    this.host.player.character.root.visible = true;
    this.host.free(this);
  }

  quit(): void {
    this.leave();
  }

  // --- every frame --------------------------------------------------------------------------------------------

  update(dt: number, now: number): void {
    this.clock += dt;
    if (this.joining && now > this.joining.until) this.joining = null;
    const eye = this.host.camera.position;
    const seen = (c: Slot) => Math.hypot(eye.x - c.x, eye.z - c.z);
    const near = this.slots.some((c) => seen(c) < 24);
    if (near) for (const w of this.walls) w.update(dt, this.host);
    this.mine?.st.update(dt);
    if (near) for (const b of this.bays) b.update(Math.min(dt, 0.1), now, seen);
    for (const bay of this.bays)
      for (const c of bay.slots) {
        const id = c.s?.p?.id;
        // (you, on your way off it: the word from the server is still coming)
        if (!id || (id === this.host.me && this.mine?.c !== c)) continue;
        const body = this.host.body(id) as Person | undefined;
        if (!body) continue;
        body.hold(bay.pose(c, this.clock + c.x), 0.2);
      }
    const m = this.mine;
    if (!m) return;
    m.bay.view(this.host.camera, dt);
    // (your head is where the camera is)
    this.host.player.character.root.visible = false;
  }

  placed(id: number): Placed | null {
    for (const bay of this.bays)
      for (const c of bay.slots) {
        if (c.s?.p?.id !== id) continue;
        this.stand(bay, c, _v);
        return { x: _v.x, y: _v.y, z: _v.z, yaw: c.ry + Math.PI };
      }
    return null;
  }

  dispose(): void {
    this.stop();
    for (const b of this.bays) b.dispose();
    this.skin.geometry.dispose();
    this.arc.sheet.dispose();
    this.art.texture.dispose();
    this.group.removeFromParent();
  }
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
