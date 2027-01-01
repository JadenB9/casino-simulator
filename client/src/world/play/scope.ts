// Looking through a telescope: the one in an apartment (home/things.ts) and the coin telescope on the
// roof's rail (city/roof-company.ts). Only whoever looks through it knows: nothing goes to the floor.

import * as THREE from 'three';
import type { Game, PlayHost } from './index.ts';
import { Stage } from './stage.ts';
import { el } from '../../ui/kit.ts';

const _v = new THREE.Vector3();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Scope {
  private readonly st: Stage;
  private readonly was: number;
  private fov = 16 * 0.18 ** 0.1;

  constructor(
    private readonly host: PlayHost,
    private readonly owner: Game,
    private readonly from: THREE.Vector3,
    private yaw: number,
    done: () => void,
    /** Between which headings it turns (rad); down as far as `low`. */
    private readonly span: readonly [number, number] = [-Infinity, Infinity],
    private readonly low = -0.7,
    private pitch = 0.03,
  ) {
    this.was = host.camera.fov;
    host.take(owner);
    const st = (this.st = new Stage(host.ui, 'Telescope', done));
    st.root.append(el('div', 'play-scope'));
    st.root.classList.add('play-scoped');
    st.say('Drag to look about the city.');
    st.onDrag = (dx, dy) => this.turn(dx * 0.00005 * this.fov, dy * 0.00005 * this.fov);
    const zoom = st.slider('Closer', ['KeyQ', 'KeyE'], { min: 0, max: 100, value: 10, step: 60 }, (v) => (this.fov = 16 * 0.18 ** (v / 100)));
    st.onWheel = (dy) => zoom.set(clamp(zoom.value - dy * 0.05, 0, 100));
    host.player.character.root.visible = false;
  }

  private turn(yaw: number, pitch: number): void {
    this.yaw = clamp(this.yaw + yaw, this.span[0], this.span[1]);
    this.pitch = clamp(this.pitch + pitch, this.low, 0.6);
  }

  update(dt: number): void {
    this.st.update(dt);
    const keys = this.st.keys;
    const x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    const y = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
    this.turn(-x * dt * 0.03 * this.fov, y * dt * 0.025 * this.fov);
    const cam = this.host.camera;
    cam.position.copy(this.from);
    if (cam.fov !== this.fov) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
    const flat = Math.cos(this.pitch);
    cam.lookAt(_v.set(this.from.x + Math.sin(this.yaw) * flat, this.from.y + Math.sin(this.pitch), this.from.z + Math.cos(this.yaw) * flat));
  }

  close(): void {
    this.st.close();
    const cam = this.host.camera;
    cam.fov = this.was;
    cam.updateProjectionMatrix();
    this.host.player.character.root.visible = true;
    this.host.free(this.owner);
  }
}
