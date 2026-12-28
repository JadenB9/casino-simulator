// The lamp over the table you sit at casts real shadows (High, with Contact shading on): cards,
// chips, dice, the rail, the dealer's arms and whoever leans in beside you. The lamp is the focus
// spot (lighting.ts); this decides what stands in its light. Only the table you're at, what the
// view puts on it and the people round it cast, and the lamp's map is drawn only while you sit:
// walking the floor it costs nothing.

import * as THREE from 'three';
import { followGraphicsPrefs } from '../render/graphics.ts';
import { LAMP } from '../render/softshadow.ts';

/** People this near the table (m, from its middle) cast into its light. */
const NEAR_M = 2.6;
/** The lamp's shadow map, texels a side. */
const MAP = 2560;
/** The lamp's own size (its radius, m): how soft its shadows get with distance. */
const LAMP_R = 0.075;

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

export class TableLight {
  private table: THREE.Object3D | null = null;
  private check = 0;
  private on = true;
  private readonly off: () => void;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly lamp: THREE.SpotLight,
  ) {
    lamp.castShadow = true;
    const s = lamp.shadow;
    s.mapSize.set(MAP, MAP);
    s.camera.near = LAMP.near;
    s.focus = LAMP.sees;
    s.radius = LAMP_R;
    s.bias = 0.0022;
    s.intensity = 0;
    renderer.shadowMap.type = THREE.BasicShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.off = followGraphicsPrefs((p) => (this.on = p.shade));
  }

  /** High draws shadows, Low has none (its materials then carry no shadow code at all). */
  setQuality(high: boolean): void {
    this.renderer.shadowMap.enabled = high;
    // the first map is drawn behind the loading screen, with nothing in it
    this.renderer.shadowMap.needsUpdate = high;
  }

  /** Whether the lamp's shadows are on the table now. */
  get casting(): boolean {
    return this.table !== null && this.on && this.renderer.shadowMap.enabled;
  }

  /** Per frame: the table you sit at (its anchor), or null. */
  update(dt: number, table: THREE.Object3D | null): void {
    if (table !== this.table) {
      this.table = table;
      this.check = 0;
    }
    const s = this.lamp.shadow;
    if (!this.casting) {
      s.intensity = 0;
      return;
    }
    s.intensity = Math.min(1, s.intensity + dt * 2.5);
    // the view's own things come and go every deal: look over the table each frame, and the
    // people round it (and what the light falls on) every so often
    this.table!.traverse(caster);
    this.check -= dt;
    if (this.check <= 0) {
      this.check = 0.7;
      this.table!.getWorldPosition(_p);
      this.scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isMesh) return;
        m.receiveShadow = true;
        if (m.isSkinnedMesh) {
          m.skeleton.bones[0]?.getWorldPosition(_q);
          m.castShadow = Math.hypot(_q.x - _p.x, _q.z - _p.z) < NEAR_M && Math.abs(_q.y - _p.y) < 3 && !see(m.material);
        }
      });
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  dispose(): void {
    this.off();
  }
}

/** Glass, glows and decals let the light through. */
function see(m: THREE.Material | THREE.Material[]): boolean {
  const one = Array.isArray(m) ? m[0] : m;
  return !one || one.transparent || one.blending === THREE.AdditiveBlending || !one.depthWrite;
}

function caster(o: THREE.Object3D): void {
  const m = o as THREE.Mesh;
  if (!m.isMesh || m.userData.lampSeen) return;
  m.userData.lampSeen = true;
  if (m.userData.decor || see(m.material)) return;
  m.castShadow = m.receiveShadow = true;
}
