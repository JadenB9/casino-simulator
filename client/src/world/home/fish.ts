// What lives in the aquariums: a reef's fish (clownfish, tangs, a shoal of chromis), and in the big
// tank a pair of grey reef sharks. Each swims its own long figure of eight, slowing into its turns
// as fish do, its body bending from the shoulders back in the vertex shader. All of them and the
// bubbles are one draw call. The tank is only a couple of feet deep, so a shark turning is drawn
// foreshortened to fit between the glass and the back, which from in front is how a turn looks.

import * as THREE from 'three';
import { rng } from '../city/sky.ts';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => new THREE.Color(hex).toArray() as Rgb;

/** Loose triangles gathering into a fish, nose at +x, its middle at the origin, one long. */
class Shape {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly nrm: number[] = [];

  tri(a: number[], b: number[], c: number[], ca: Rgb, cb: Rgb, cc: Rgb, n?: number[][]): void {
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ca, ...cb, ...cc);
    const v = (p: number[]) => new THREE.Vector3(...(p as Rgb));
    const f = v(b).sub(v(a)).cross(v(c).sub(v(a))).normalize().toArray();
    this.nrm.push(...(n ? n.flat() : [...f, ...f, ...f]));
  }

  /**
   * The body: rings of `seg` corners at each station [x, half height, half width, middle's height],
   * coloured by where along (0 nose, 1 tail) and how high (-1..1) a corner is.
   */
  body(st: readonly [number, number, number, number][], seg: number, paint: (t: number, up: number) => Rgb): this {
    const x0 = st[0]![0];
    const len = x0 - st[st.length - 1]![0];
    const ring = st.map(([x, h, w, y]) =>
      Array.from({ length: seg }, (_, k) => {
        const a = (k / seg) * Math.PI * 2;
        const up = Math.cos(a);
        return { p: [x, y + up * h, Math.sin(a) * w], n: new THREE.Vector3(0.1, up / Math.max(h, 0.001), Math.sin(a) / Math.max(w, 0.001)).normalize().toArray(), c: paint((x0 - x) / len, up) };
      }),
    );
    for (let i = 0; i + 1 < ring.length; i++) {
      for (let k = 0; k < seg; k++) {
        const [a, b, c, d] = [ring[i]![k]!, ring[i]![(k + 1) % seg]!, ring[i + 1]![(k + 1) % seg]!, ring[i + 1]![k]!];
        this.tri(a.p, c.p, b.p, a.c, c.c, b.c, [a.n, c.n, b.n]);
        this.tri(a.p, d.p, c.p, a.c, d.c, c.c, [a.n, d.n, c.n]);
      }
    }
    return this;
  }

  /** A fin: an outline of [x, y, z] fanned from its first corner, its edge in `tip`. */
  fin(o: number[][], root: Rgb, tip: Rgb): this {
    for (let i = 1; i + 1 < o.length; i++) this.tri(o[0]!, o[i]!, o[i + 1]!, root, tip, tip);
    return this;
  }

  /** `bend`: how far its tail swings, a share of its length; `beat`: how fast. */
  done(len: number, bend: number, beat: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos.map((v) => v * len), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('swim', new THREE.Float32BufferAttribute(Array.from({ length: this.pos.length / 3 }, () => [len, bend * len, beat]).flat(), 3));
    return g;
  }
}

const eye = (s: Shape, x: number, y: number, z: number, r: number) => {
  for (const side of [-1, 1]) {
    s.body([[x + r, 0, 0, y], [x + r * 0.6, r * 0.8, r * 0.5, y], [x, r, r * 0.7, y], [x - r * 0.6, r * 0.8, r * 0.5, y], [x - r, 0, 0, y]], 6, () => [0.004, 0.004, 0.005]);
    // (each eye its own lump, moved out to its cheek)
    for (let i = s.pos.length - 6 * 4 * 18; i < s.pos.length; i += 3) s.pos[i + 2]! += side * z;
  }
};

function clownfish(): THREE.BufferGeometry {
  const [orange, white, black] = [rgb('#f0641a'), rgb('#f6f2ea'), rgb('#0c0a0a')];
  const s = new Shape();
  const bands: [number, number][] = [[0.25, 0.05], [0.56, 0.065], [0.92, 0.035]];
  s.body([[0.42, 0.012, 0.012, 0], [0.37, 0.085, 0.055, 0], [0.27, 0.15, 0.09, 0.004], [0.2, 0.172, 0.1, 0.006], [0.12, 0.185, 0.102, 0.006], [0.02, 0.185, 0.096, 0.004], [-0.06, 0.168, 0.084, 0.002], [-0.13, 0.14, 0.066, 0], [-0.22, 0.09, 0.04, 0], [-0.28, 0.07, 0.024, 0], [-0.32, 0.068, 0.014, 0]], 12, (t) => {
    const near = Math.min(...bands.map(([m, w]) => Math.abs(t - m) - w));
    return near < 0 ? white : near < 0.03 ? black : orange;
  });
  s.fin([[0.14, 0.17, 0], [0.06, 0.27, 0], [-0.03, 0.235, 0], [-0.08, 0.25, 0], [-0.17, 0.2, 0], [-0.17, 0.09, 0]], orange, black);
  s.fin([[0.0, -0.17, 0], [-0.17, -0.09, 0], [-0.19, -0.2, 0], [-0.06, -0.26, 0]], orange, black);
  s.fin([[-0.3, 0, 0], [-0.31, 0.066, 0], [-0.4, 0.13, 0], [-0.47, 0.09, 0], [-0.49, 0, 0], [-0.47, -0.09, 0], [-0.4, -0.13, 0], [-0.31, -0.066, 0]], orange, black);
  for (const k of [-1, 1]) s.fin([[0.12, -0.03, k * 0.1], [0.05, 0.03, k * 0.18], [-0.02, -0.02, k * 0.2], [-0.02, -0.09, k * 0.17], [0.05, -0.1, k * 0.13]], orange, black);
  eye(s, 0.33, 0.035, 0.066, 0.02);
  return s.done(0.13, 0.05, 9);
}

/** A tang, deep and flat: the blue one's black palette and yellow tail, the yellow one plain. */
function tang(yellow: boolean): THREE.BufferGeometry {
  const [body, mark, tail] = yellow ? [rgb('#ffd21c'), rgb('#ffd21c'), rgb('#ffe25a')] : [rgb('#1446d8'), rgb('#060a20'), rgb('#ffd21c')];
  const s = new Shape();
  s.body([[0.42, 0.014, 0.012, -0.02], [0.37, 0.07, 0.04, -0.008], [0.3, 0.15, 0.062, 0.004], [0.2, 0.215, 0.074, 0.01], [0.08, 0.245, 0.078, 0.01], [-0.05, 0.235, 0.07, 0.006], [-0.16, 0.185, 0.054, 0.002], [-0.26, 0.1, 0.034, 0], [-0.32, 0.048, 0.02, 0], [-0.36, 0.05, 0.012, 0]], 12, (t, up) => {
    if (yellow) return body;
    const palette = Math.abs(up - 0.35 + (t - 0.5) * 0.3) < 0.24 && t > 0.24 && t < 0.86 && !(Math.hypot((t - 0.42) * 3.2, up - 0.42) < 0.16);
    return palette ? mark : body;
  });
  s.fin([[0.2, 0.2, 0], [0.12, 0.31, 0], [-0.1, 0.32, 0], [-0.26, 0.22, 0], [-0.28, 0.08, 0]], body, mark);
  s.fin([[0.1, -0.22, 0], [-0.28, -0.08, 0], [-0.26, -0.21, 0], [-0.08, -0.3, 0]], body, mark);
  s.fin([[-0.34, 0, 0], [-0.35, 0.05, 0], [-0.44, 0.17, 0], [-0.52, 0.2, 0], [-0.46, 0, 0], [-0.52, -0.2, 0], [-0.44, -0.17, 0], [-0.35, -0.05, 0]], tail, tail);
  for (const k of [-1, 1]) s.fin([[0.18, -0.02, k * 0.075], [0.06, 0.04, k * 0.16], [0.02, -0.05, k * 0.17], [0.1, -0.09, k * 0.11]], body, tail);
  eye(s, 0.32, 0.055, 0.05, 0.018);
  return s.done(0.19, 0.045, 7);
}

function chromis(): THREE.BufferGeometry {
  const [back, belly] = [rgb('#2ab0c8'), rgb('#bff2e8')];
  const s = new Shape();
  s.body([[0.42, 0.01, 0.01, 0], [0.36, 0.07, 0.045, 0], [0.24, 0.135, 0.072, 0.002], [0.08, 0.155, 0.076, 0.002], [-0.08, 0.125, 0.058, 0], [-0.22, 0.065, 0.03, 0], [-0.3, 0.045, 0.014, 0]], 9, (_, up) => back.map((v, i) => v + (belly[i]! - v) * THREE.MathUtils.smoothstep(-up, -0.3, 0.8)) as Rgb);
  s.fin([[0.12, 0.14, 0], [0.02, 0.22, 0], [-0.14, 0.17, 0], [-0.2, 0.06, 0]], back, back);
  s.fin([[-0.02, -0.14, 0], [-0.2, -0.06, 0], [-0.16, -0.17, 0]], belly, back);
  s.fin([[-0.28, 0, 0], [-0.3, 0.044, 0], [-0.5, 0.17, 0], [-0.4, 0, 0], [-0.5, -0.17, 0], [-0.3, -0.044, 0]], back, back);
  eye(s, 0.32, 0.03, 0.05, 0.02);
  return s.done(0.085, 0.07, 11);
}

/** A grey reef shark: a pointed snout, a tall first fin, long wings, the tail's upper lobe the longer. */
function shark(): THREE.BufferGeometry {
  const [back, belly, tip] = [rgb('#5c666e'), rgb('#dfe4e4'), rgb('#22272c')];
  const s = new Shape();
  const st: [number, number, number, number][] = [
    [0.5, 0.004, 0.006, 0.006], [0.485, 0.016, 0.024, 0.004], [0.455, 0.028, 0.04, 0.001], [0.41, 0.042, 0.052, -0.002], [0.35, 0.056, 0.06, -0.003], [0.28, 0.067, 0.065, -0.002], [0.2, 0.076, 0.067, 0], [0.11, 0.08, 0.066, 0.001], [0.02, 0.077, 0.061, 0.001],
    [-0.07, 0.066, 0.051, 0.001], [-0.16, 0.051, 0.038, 0.002], [-0.24, 0.036, 0.025, 0.003], [-0.3, 0.025, 0.017, 0.004], [-0.345, 0.021, 0.013, 0.006], [-0.37, 0.02, 0.009, 0.008],
  ];
  s.body(st, 16, (t, up) => {
    // its grey back runs down its sides to a white belly, the line a little wavy
    const k = THREE.MathUtils.smoothstep(up + 0.12 * Math.sin(t * 19), -0.42, -0.12);
    // three gill slits behind the jaw
    const gill = t > 0.27 && t < 0.35 && Math.abs(((t * 38) % 1) - 0.5) > 0.38 && Math.abs(up) < 0.45 ? 0.55 : 1;
    return belly.map((v, i) => (v + (back[i]! - v) * k) * gill) as Rgb;
  });
  /** A swept fin with some thickness: its outline on both sides of a middle line. */
  const blade = (o: number[][], root: Rgb, edge: Rgb) => s.fin(o, root, edge);
  blade([[0.1, 0.074, 0], [0.13, 0.07, 0], [0.07, 0.135, 0], [0.03, 0.175, 0], [0.005, 0.185, 0], [0.0, 0.15, 0], [0.0, 0.1, 0], [-0.015, 0.072, 0]], back, back);
  blade([[-0.2, 0.044, 0], [-0.19, 0.045, 0], [-0.225, 0.07, 0], [-0.245, 0.072, 0], [-0.24, 0.05, 0], [-0.25, 0.036, 0]], back, tip);
  blade([[-0.2, -0.04, 0], [-0.25, -0.032, 0], [-0.25, -0.06, 0], [-0.225, -0.066, 0]], belly, tip);
  blade([[-0.34, 0.006, 0], [-0.33, 0.028, 0], [-0.4, 0.08, 0], [-0.47, 0.145, 0], [-0.5, 0.155, 0], [-0.475, 0.11, 0], [-0.445, 0.05, 0], [-0.42, 0.012, 0], [-0.43, -0.03, 0], [-0.435, -0.068, 0], [-0.41, -0.055, 0], [-0.365, -0.016, 0]], back, tip);
  for (const k of [-1, 1]) {
    blade([[0.23, -0.03, k * 0.06], [0.24, -0.032, k * 0.058], [0.18, -0.052, k * 0.13], [0.115, -0.072, k * 0.2], [0.09, -0.078, k * 0.215], [0.1, -0.066, k * 0.16], [0.125, -0.05, k * 0.1], [0.14, -0.04, k * 0.06]], back, tip);
    blade([[-0.09, -0.05, k * 0.03], [-0.085, -0.05, k * 0.032], [-0.13, -0.068, k * 0.07], [-0.15, -0.066, k * 0.068], [-0.14, -0.048, k * 0.03]], belly, back);
  }
  eye(s, 0.415, 0.006, 0.05, 0.0075);
  return s.done(1.7, 0.075, 2.3);
}

function bubble(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.008, 1);
  const n = g.attributes.position!.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, () => 1.6), 3));
  g.setAttribute('swim', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 0, 0]).flat(), 3));
  g.deleteAttribute('uv');
  return g;
}

interface Swimmer {
  id: number;
  len: number;
  /** How far it ranges: along the tank, across it, up and down it; where its middle is. */
  ax: number;
  az: number;
  ay: number;
  y: number;
  speed: number;
  phase: number;
}

const BUBBLES = 26;

/** Seconds the food lasts, and how many flakes of it. */
const FED_S = 9;
const FLAKES = 22;

export class Tank {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.BatchedMesh;
  private readonly time = { value: 0 };
  private readonly fish: Swimmer[] = [];
  private readonly bubbles: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();
  private readonly e = new THREE.Euler();

  /** A tank `w` by `h`, its floor's middle at the group's origin. */
  constructor(
    private readonly w: number,
    private readonly h: number,
    sharks: boolean,
  ) {
    const kinds = [clownfish(), tang(false), tang(true), chromis(), bubble(), ...(sharks ? [shark()] : [])];
    const verts = kinds.reduce((n, g) => n + g.attributes.position!.count, 0);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.name = 'home:fish';
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time;
      // `swim`: its length, how far its tail swings, how fast
      s.vertexShader = `uniform float uT;\nvarying vec3 vLit;\nattribute vec3 swim;\n${s.vertexShader}`.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // from the shoulders back, the body swings a little later and a little further
        float back = clamp( 0.3 - position.x / swim.x, 0.0, 0.85 );
        float seed = getIndirectIndex( gl_DrawID ) * 1.7;
        transformed.z += swim.y * 2.2 * back * back * sin( uT * swim.z - back * 4.2 + seed );
        vLit = vec3( 0.22, 0.42, 0.62 ) + vec3( 0.75, 0.95, 1.1 ) * max( normalize( mat3( batchingMatrix ) * normal ).y * 0.6 + 0.4, 0.0 );`,
      );
      s.fragmentShader = `varying vec3 vLit;\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vLit;');
    };
    this.mesh = new THREE.BatchedMesh(64, verts, 0, mat);
    this.mesh.name = 'home:fish';
    this.mesh.frustumCulled = false;
    // (its body swings past the shape it was measured at)
    this.mesh.perObjectFrustumCulled = false;
    const ids = kinds.map((g) => {
      const id = this.mesh.addGeometry(g);
      g.dispose();
      return id;
    });
    const rand = rng(Math.round(w * 100) + (sharks ? 7 : 3));
    const add = (kind: number, n: number, len: number, one: (i: number) => Partial<Swimmer>) => {
      for (let i = 0; i < n; i++) this.fish.push({ id: this.mesh.addInstance(ids[kind]!), len, ax: 0.62 + rand() * 0.3, az: 0.5 + rand() * 0.45, ay: 0.06 + rand() * 0.08, y: 0.25 + rand() * 0.55, speed: 0.16 + rand() * 0.12, phase: rand() * 6.28, ...one(i) });
    };
    const k = sharks ? 1.4 : 1;
    add(0, sharks ? 3 : 4, 0.13, () => ({ y: 0.2 + rand() * 0.15, ax: 0.2 + rand() * 0.2, ay: 0.05, speed: 0.3 + rand() * 0.2 }));
    add(1, sharks ? 4 : 3, 0.19 * k, () => ({}));
    add(2, sharks ? 5 : 3, 0.19 * k, () => ({}));
    // the shoal keeps together: one path, each a little behind and beside the last
    const at = rand() * 6.28;
    add(3, sharks ? 16 : 11, 0.085, (i) => ({ phase: at - i * 0.055 - rand() * 0.05, ax: 0.8, az: 0.2 + rand() * 0.7, ay: 0.09, y: 0.56 + (rand() - 0.5) * 0.16, speed: 0.2 }));
    if (sharks) add(5, 2, 1.7, (i) => ({ phase: i * 3.3, ax: 0.9, az: 0.85, ay: 0.05, y: 0.4 + i * 0.27, speed: 0.115 }));
    for (let i = 0; i < BUBBLES; i++) this.bubbles.push(this.mesh.addInstance(ids[4]!));
    this.group.add(this.mesh);
    this.update(0);
  }

  /** 2.2: a pinch of food on the water: the fish come up for it (the sharks don't). */
  feed(): void {
    this.fed = FED_S;
    if (!this.flakes) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3));
      const m = new THREE.PointsMaterial({ color: '#f0a860', size: 0.014, transparent: true });
      m.name = 'home:fish-food';
      this.flakes = new THREE.Points(g, m);
      this.flakes.frustumCulled = false;
      this.group.add(this.flakes);
    }
  }
  private fed = 0;
  private hungry = 0;
  private flakes: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null = null;

  /** The flakes sinking, each at its own pace, gone as they're eaten. */
  private sprinkle(): void {
    const f = this.flakes;
    if (!f) return;
    f.visible = this.fed > 0;
    if (!f.visible) return;
    const p = f.geometry.getAttribute('position') as THREE.BufferAttribute;
    const t = FED_S - this.fed;
    for (let i = 0; i < FLAKES; i++) {
      const a = i * 2.399;
      const sink = Math.max(0, t - 0.25 * (i % 5)) * (0.035 + 0.02 * ((i * 7) % 5) * 0.25);
      p.setXYZ(i, Math.min(this.w / 2 - 0.15, 0.1 + 0.035 * i) * Math.sin(a) * 0.55 + 0.02 * Math.sin(t * 2 + i), this.h * 0.97 - sink * (t > 0 ? 1 : 0), Math.cos(a) * 0.14);
    }
    p.needsUpdate = true;
    f.material.opacity = Math.min(1, this.fed / 2);
  }

  update(dt: number, calm = false): void {
    this.fed = Math.max(0, this.fed - dt);
    this.hungry += ((this.fed > 1.5 ? 1 : 0) - this.hungry) * (1 - Math.exp(-dt * 0.9));
    this.sprinkle();
    this.time.value += dt * (calm ? 0.35 : 1);
    const t = this.time.value;
    const deep = 0.24;
    for (const f of this.fish) {
      const u = t * f.speed + f.phase;
      const reach = Math.max(0.05, this.w / 2 - 0.12 - f.len * 0.3);
      const x = Math.sin(u) * reach * f.ax;
      const z = Math.sin(u * 2) * deep * f.az;
      const up = f.len < 1 ? this.hungry * 0.8 : 0;
      const y = this.h * (f.y + (0.84 - f.y) * up + f.ay * Math.sin(u * 1.37 + f.phase));
      const dx = Math.cos(u) * reach * f.ax;
      // (what it swims across the tank counts for more than the tank's depth allows: it's drawn shallow)
      const dz = 2 * Math.cos(u * 2) * Math.max(deep, f.len * 0.6) * f.az;
      const dy = this.h * f.ay * 1.37 * Math.cos(u * 1.37 + f.phase);
      const yaw = Math.atan2(-dz, dx);
      this.turn.makeRotationFromEuler(this.e.set(0, yaw, Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, 'YXZ'));
      const wide = f.len * (Math.abs(Math.sin(yaw)) * 0.5 + 0.16);
      this.m.makeScale(1, 1, Math.min(1, (0.3 - Math.abs(z)) / wide)).multiply(this.turn).setPosition(x, y, z);
      this.mesh.setMatrixAt(f.id, this.m);
    }
    for (let i = 0; i < BUBBLES; i++) {
      // two streams, each bubble growing as it climbs
      const k = (t * 0.17 + i / BUBBLES + (i % 5) * 0.013) % 1;
      const side = i % 2 ? 1 : -1;
      const s = 0.5 + k * 0.9;
      this.m.makeScale(s, s, s).setPosition(side * (this.w / 2 - 0.24) + Math.sin(t * 2.3 + i * 2.1) * 0.012, 0.08 + k * (this.h - 0.14), -0.16 + Math.cos(t * 1.9 + i) * 0.012);
      this.mesh.setMatrixAt(this.bubbles[i]!, this.m);
    }
  }

  dispose(): void {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.group.removeFromParent();
  }
}
