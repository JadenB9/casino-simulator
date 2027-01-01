// 2.2: who and what else is about on the Pool Deck: the floating rings, which drift a little on the
// water with whoever sits in them, and a few of the house's own guests (one on a lounger, one in the
// hot tub, one at the bar, one swimming lengths) so the deck is never empty. They keep places of
// their own and never take one of yours.

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import type { Look as BodyLook } from '../../../../../shared/src/look.ts';
import type { Seatable } from '../../life-points.ts';
import type { Person } from '../../characters.ts';
import type { Game, PlayHost } from '../../play/index.ts';
import { settle } from '../../repose.ts';
import { BAR_STOOL } from '../../furniture-spec.ts';
import { FLOATS, POOL } from '../../../../../shared/src/play/deck.ts';
import { own } from '../common.ts';
import type { Water } from './water.ts';
import { TUB } from './water.ts';
import { swim } from './motions.ts';

/** The rings: where each is moored, and what it is. */
export const RINGS = [
  { kind: 'flamingo', x: -207.2, z: 76.9, yaw: 2.4 },
  { kind: 'donut', x: -204.3, z: 74.4, yaw: -2.2 },
  { kind: 'duck', x: -211.4, z: 75.6, yaw: 1.6 },
] as const;

export interface Ring {
  mesh: THREE.Mesh;
  seat: Omit<Seatable, 'room'> & { x: number; z: number; yaw: number };
  at: (typeof RINGS)[number];
  wake: number;
}

/** One colour over a whole geometry, so a ring and its bird are one mesh. */
function tinted(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  const c = new THREE.Color(hex);
  const a = new Float32Array(n.getAttribute('position').count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  n.deleteAttribute('uv');
  return n;
}
function joined(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color'] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(list.flatMap((x) => [...x.getAttribute(k).array]), 3));
  for (const x of list) x.dispose();
  return g;
}

/** The three rings, each facing +z: a neck and a head in front where it has one. */
export function buildRings(high: boolean): Ring[] {
  const [a, b] = high ? [16, 36] : [10, 22];
  const ring = (hex: string) => tinted(new THREE.TorusGeometry(0.46, 0.18, a, b).rotateX(Math.PI / 2), hex);
  const ball = (hex: string, x: number, y: number, z: number, r: number, s: [number, number, number] = [1, 1, 1]) => tinted(new THREE.SphereGeometry(r, high ? 18 : 12, high ? 12 : 8).scale(...s).translate(x, y, z), hex);
  const tube = (hex: string, pts: [number, number, number][], r: number) => tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), high ? 20 : 12, r, high ? 12 : 8), hex);
  const build = (kind: (typeof RINGS)[number]['kind']): THREE.BufferGeometry => {
    if (kind === 'donut') {
      const list = [ring('#c98a4b'), tinted(new THREE.TorusGeometry(0.46, 0.168, a, b).rotateX(Math.PI / 2).scale(1, 0.72, 1).translate(0, 0.075, 0), '#ff86b8')];
      const tints = ['#ffffff', '#ffd23c', '#35c9e0', '#7a4bd0', '#ffffff'];
      for (let i = 0; i < 46; i++) {
        const t = i * 2.399;
        const s = 0.46 + 0.1 * Math.sin(i * 1.7);
        const y = 0.075 + 0.72 * Math.sqrt(Math.max(0, 0.168 ** 2 - (s - 0.46) ** 2));
        list.push(tinted(new THREE.CapsuleGeometry(0.008, 0.03, 2, 6).rotateZ(Math.PI / 2).rotateY(i * 1.1).translate(Math.cos(t) * s, y + 0.003, Math.sin(t) * s), tints[i % tints.length]!));
      }
      return joined(list);
    }
    if (kind === 'duck')
      return joined([ring('#ffcf2e'), ball('#ffcf2e', 0, 0.42, 0.5, 0.2), tube('#ffcf2e', [[0, 0.1, 0.5], [0, 0.22, 0.52], [0, 0.34, 0.5]], 0.13), ball('#ff8a1e', 0, 0.39, 0.71, 0.085, [1.15, 0.42, 1.2]), ball('#15151a', -0.11, 0.48, 0.645, 0.026), ball('#15151a', 0.11, 0.48, 0.645, 0.026), ball('#ffcf2e', 0, 0.12, -0.62, 0.12, [0.9, 0.8, 1.1])]);
    return joined([
      ring('#ff7fb0'),
      tube('#ff7fb0', [[0, 0.06, 0.52], [0, 0.34, 0.66], [0, 0.66, 0.6], [0, 0.86, 0.5], [0, 0.98, 0.58]], 0.068),
      ball('#ff7fb0', 0, 0.99, 0.62, 0.1, [0.9, 0.92, 1.1]),
      ball('#fff4f6', 0, 0.965, 0.735, 0.05, [0.9, 0.85, 1.2]),
      ball('#16161a', 0, 0.92, 0.79, 0.034, [0.9, 1.3, 1]),
      ball('#15151a', -0.085, 1.02, 0.65, 0.016),
      ball('#15151a', 0.085, 1.02, 0.65, 0.016),
      ball('#ff9cc4', 0, 0.16, -0.6, 0.14, [1.2, 0.7, 1]),
    ]);
  };
  const mat = own(high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#123036' }) : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#123036' }), 'rings');
  return RINGS.map((at, i) => {
    const mesh = new THREE.Mesh(build(at.kind), mat);
    mesh.name = `pool:ring-${at.kind}`;
    return { mesh, at, wake: i, seat: { id: `pool.ring.${i + 1}`, x: at.x, z: at.z, yaw: at.yaw, top: 0.4, y: POOL.water - 0.34, kind: 'chair', repose: 'float', say: 'Float' } };
  });
}

/** The rings drift by the clock, the same for everyone, and their seats with them. */
export class Floats implements Game {
  constructor(
    private readonly rings: Ring[],
    private readonly water: Water,
  ) {}
  fits(): boolean {
    return false;
  }
  on(): void {}
  set(): void {}
  update(dt: number, now: number): void {
    const t = (now / 1000) % 86_400;
    this.rings.forEach((r, i) => {
      const s = r.seat;
      s.x = r.at.x + 0.24 * Math.sin(t * 0.19 + i * 2.1);
      s.z = r.at.z + 0.2 * Math.sin(t * 0.157 + i * 1.3);
      s.yaw = r.at.yaw + 0.3 * Math.sin(t * 0.11 + i);
      r.mesh.position.set(s.x, POOL.water + 0.07 + 0.018 * Math.sin(t * 1.3 + i), s.z);
      r.mesh.rotation.set(0.025 * Math.sin(t * 0.9 + i), s.yaw, 0.025 * Math.cos(t * 0.8 + i));
      if ((r.wake -= dt) <= 0) {
        r.wake = 3.4;
        this.water.ring(s.x, s.z, 0.14);
      }
    });
  }
}

const LOOKS: BodyLook[] = [
  { v: 1, body: 'f', outfit: 'casual', skin: 3, hair: '#2a1a12', top: '#ffb84a', bottom: '#f2efe6', shoes: '#e9e2d4', height: 0.98 },
  { v: 1, body: 'm', outfit: 'casual', skin: 1, hair: '#7a4a22', top: '#2a9fb0', bottom: '#203a5a', shoes: '#d8cdb8' },
  { v: 1, body: 'f', outfit: 'smart', skin: 5, hair: '#15100d', top: '#e0526a', bottom: '#221c28', shoes: '#e9e2d4', height: 1.02 },
  { v: 1, body: 'm', outfit: 'casual', skin: 4, hair: '#1a1410', top: '#e8e4da', bottom: '#2f6f88', shoes: '#c9b898', height: 1.03 },
];
/** The swimmer's lengths: from and to (z), and how fast (m/s). */
const LAP = { x: -202.9, a: 71.5, b: 78.2, v: 0.85 };

export class Guests implements Game {
  private readonly people: Person[];
  private stroke = 0;
  private splash = 0;

  constructor(
    host: PlayHost,
    group: THREE.Group,
    private readonly water: Water,
    quality: Quality,
    private readonly at: { lounger: readonly [number, number]; tub: readonly [number, number]; stool: readonly [number, number] },
  ) {
    const n = quality === 'high' ? 4 : 2;
    this.people = LOOKS.slice(0, n).map((look) => {
      const p = host.characters.create(look, '') as Person;
      p.showTag?.(false);
      group.add(p.root);
      return p;
    });
    const [sun, tub, bar] = this.people;
    sun!.root.position.set(at.lounger[0], 0, at.lounger[1]);
    sun!.root.rotation.y = Math.PI;
    tub!.root.position.set(at.tub[0], 0, at.tub[1]);
    tub!.root.rotation.y = Math.atan2(TUB.x - at.tub[0], TUB.z - at.tub[1]);
    bar?.root.position.set(at.stool[0], 0, at.stool[1]);
  }

  fits(): boolean {
    return false;
  }
  on(): void {}
  set(): void {}

  update(dt: number, now: number): void {
    const [sun, tub, bar, lap] = this.people;
    settle(sun!, 'lounge', 0.34);
    settle(tub!, 'soak', TUB.bench);
    bar?.sit?.(BAR_STOOL.h + 0.03, true);
    for (const p of [sun, tub, bar]) p?.setMotion(0);
    if (lap) this.length(lap, dt, now);
    for (const p of this.people) p.update(dt);
  }

  private length(lap: Person, dt: number, now: number): void {
    // up and down by the clock, turning at each end
    const long = (LAP.b - LAP.a) / LAP.v;
    const turn = 1.6;
    const t = (now / 1000) % (2 * (long + turn));
    const back = t >= long + turn;
    const u = back ? t - long - turn : t;
    const k = Math.min(1, u / long);
    const going = u < long ? Math.min(1, u * 1.6, (long - u) * 2.2 + 0.15) : 0;
    const z = back ? LAP.b + (LAP.a - LAP.b) * k : LAP.a + (LAP.b - LAP.a) * k;
    const yaw = (back ? Math.PI : 0) + (u > long ? (Math.PI * (u - long)) / turn : 0);
    lap.root.position.set(LAP.x, -FLOATS, z);
    lap.root.rotation.y = yaw;
    lap.setMotion(0);
    this.stroke += dt * 3.5 * going;
    lap.hold(swim(now / 1000, going, this.stroke), 0.3);
    if ((this.splash -= dt) <= 0) {
      this.splash = going > 0.5 ? 0.45 : 1.4;
      this.water.ring(LAP.x, z, going > 0.5 ? 0.5 : 0.15);
    }
  }

  dispose(): void {
    for (const p of this.people) {
      p.root.removeFromParent();
      p.dispose();
    }
  }
}
