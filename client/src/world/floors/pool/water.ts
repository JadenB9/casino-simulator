// 2.2: the Pool Deck's water. The basin is tiled and lit from lamps in its walls, its floor and
// sides in one mesh whose shader lays the tiles, the light falling off with the distance and the
// depth, and the net of light the ripples throw down. Over it the surface: nearly clear looking
// down, a mirror of the night looking along it, moved by a few waves and by rings that spread from
// whoever is in it. Splashes are a handful of drops in one draw.

import * as THREE from 'three';
import { calmUniform } from '../../../app/comfort.ts';
import { POOL, poolDepth } from '../../../../../shared/src/play/deck.ts';
import { canvas, own, textureOf } from '../common.ts';

/** The hot tub: its middle, its water's edge, how high the water, the bench and the rim are (m). */
export const TUB = { x: -193.4, z: 61.4, r: 1.5, water: 0.68, bench: 0.3, rim: 0.78, wall: 1.78 } as const;

/** The lamps in the pool's walls: x, z, how strong. */
const LAMPS: readonly [number, number, number][] = [
  [-202.5, 61.5, 1], [-206.5, 61.5, 1.25], [-211, 61.5, 1.25],
  [-202.5, 79.5, 1], [-206.5, 79.5, 1], [-211, 79.5, 1],
  [-214.8, 66, 1.1], [-214.8, 75, 1],
];

const WAVES = /* glsl */ `
vec2 wSlope( vec2 p, float t ) {
  vec2 s = vec2( cos( p.x * 1.7 + p.y * 0.6 + t ), cos( p.y * 1.9 - p.x * 0.5 + t * 1.2 ) ) * 0.03;
  s += vec2( cos( p.x * 3.9 - p.y * 2.3 - t * 1.7 ), cos( p.y * 4.3 + p.x * 2.9 + t * 1.5 ) ) * 0.022;
  s += vec2( cos( p.x * 9.7 + p.y * 5.1 + t * 2.6 ), cos( p.y * 10.1 - p.x * 6.3 - t * 2.4 ) ) * 0.012;
  return s;
}
float wNet( vec2 p, float t ) {
  vec2 c = p * 2.3 + wSlope( p * 1.3, t ) * 9.0;
  float a = abs( sin( c.x * 1.1 + sin( c.y * 0.9 + t ) ) * sin( c.y * 1.2 + sin( c.x * 0.8 - t ) ) );
  return pow( 1.0 - a, 6.0 );
}`;

/** Bubbles on the tub, one to a cell: each swells from nothing where it comes up, and is gone. */
const BUBBLES = /* glsl */ `
float bubbles( vec2 p, float t ) {
  vec2 i = floor( p );
  float h = fract( sin( dot( i, vec2( 41.3, 289.1 ) ) ) * 43758.5 );
  float k = fract( h * 91.7 );
  float life = fract( h + t * ( 0.45 + 0.6 * k ) );
  vec2 c = ( vec2( k, fract( h * 37.3 ) ) - 0.5 ) * 0.4;
  float r = 0.06 + 0.24 * life;
  float d = length( fract( p ) - 0.5 - c );
  return smoothstep( r, r - 0.09, d ) * ( 0.45 + 0.55 * smoothstep( r - 0.16, r, d ) ) * ( 1.0 - life * life );
}`;

/** The basin: its floor by the depth, the steps' risers, the four walls, and the tub's inside. */
function basin(high: boolean): THREE.BufferGeometry {
  const P = POOL;
  const pos: number[] = [];
  const nor: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    for (const v of [a, b, c, a, c, d]) pos.push(...v);
    for (let i = 0; i < 6; i++) nor.push(...n);
  };
  const eps = 1e-3;
  const xs: number[] = [0, 0.5, 1, 1.5];
  const fine = high ? 0.5 : 0.9;
  for (let u = P.from + fine; u < P.x1 - P.x0 - 0.2; u += fine) xs.push(u);
  xs.push(P.x1 - P.x0);
  const zs: number[] = [];
  const nz = Math.round((P.z1 - P.z0) / (high ? 0.6 : 1));
  for (let i = 0; i <= nz; i++) zs.push(P.z0 + ((P.z1 - P.z0) * i) / nz);
  const inZ = (z: number) => Math.min(P.z1 - eps, Math.max(P.z0 + eps, z));
  for (let i = 0; i + 1 < xs.length; i++) {
    const xa = P.x1 - xs[i]!;
    const xb = P.x1 - xs[i + 1]!;
    for (let k = 0; k < nz; k++) {
      const [za, zb] = [zs[k]!, zs[k + 1]!];
      const d = (x: number, z: number) => -poolDepth(x, inZ(z));
      const [aa, ab, ba, bb] = [d(xa - eps, za), d(xa - eps, zb), d(xb + eps, za), d(xb + eps, zb)];
      const nx = (aa - ba) / (xa - xb);
      const nzz = (aa - ab) / (zb - za);
      const l = Math.hypot(nx, 1, nzz);
      quad([xb, ba, za], [xb, bb, zb], [xa, ab, zb], [xa, aa, za], [-nx / l, 1 / l, nzz / l]);
      // a step's riser, facing down the pool
      const before = i === 0 ? 0 : -poolDepth(xa + eps, inZ(za));
      if (before - aa > 0.02) quad([xa, aa, za], [xa, aa, zb], [xa, before, zb], [xa, before, za], [-1, 0, 0]);
    }
    for (const [z, n] of [[P.z0, 1], [P.z1, -1]] as const) {
      const ya = -poolDepth(xa - eps, inZ(z));
      const yb = -poolDepth(xb + eps, inZ(z));
      if (n > 0) quad([xb, yb, z], [xa, ya, z], [xa, 0, z], [xb, 0, z], [0, 0, 1]);
      else quad([xa, ya, z], [xb, yb, z], [xb, 0, z], [xa, 0, z], [0, 0, -1]);
    }
  }
  for (let k = 0; k < nz; k++) {
    const [za, zb] = [zs[k]!, zs[k + 1]!];
    const [ya, yb] = [-poolDepth(P.x0 + eps, inZ(za)), -poolDepth(P.x0 + eps, inZ(zb))];
    quad([P.x0, yb, zb], [P.x0, ya, za], [P.x0, P.water - 0.02, za], [P.x0, P.water - 0.02, zb], [1, 0, 0]);
  }
  // the tub: a wall, the bench round it and the well for the feet
  const n = high ? 32 : 20;
  const T = TUB;
  const well = 0.8;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const at = (r: number, t: number, y: number) => [T.x + Math.cos(t) * r, y, T.z + Math.sin(t) * r];
    const mid = (a + b) / 2;
    const into = [-Math.cos(mid), 0, -Math.sin(mid)];
    quad(at(T.r, a, T.bench), at(T.r, b, T.bench), at(T.r, b, T.rim - 0.02), at(T.r, a, T.rim - 0.02), into);
    quad(at(well, b, T.bench), at(T.r, b, T.bench), at(T.r, a, T.bench), at(well, a, T.bench), [0, 1, 0]);
    quad(at(well, a, 0.02), at(well, b, 0.02), at(well, b, T.bench), at(well, a, T.bench), into);
    quad(at(0, b, 0.02), at(well, b, 0.02), at(well, a, 0.02), at(0, a, 0.02), [0, 1, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

function surface(high: boolean): THREE.BufferGeometry {
  const P = POOL;
  const T = TUB;
  const plane = new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0).rotateX(-Math.PI / 2).translate((P.x0 + P.x1) / 2, P.water, (P.z0 + P.z1) / 2).toNonIndexed();
  const disc = new THREE.CircleGeometry(T.r, high ? 32 : 20).rotateX(-Math.PI / 2).translate(T.x, T.water, T.z).toNonIndexed();
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal'] as const) g.setAttribute(k, new THREE.Float32BufferAttribute([...plane.getAttribute(k).array, ...disc.getAttribute(k).array], 3));
  plane.dispose();
  disc.dispose();
  return g;
}

interface Drop {
  life: number;
  v: THREE.Vector3;
}

export class Water {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly rings: THREE.Vector4[];
  private next = 0;
  private readonly drops: Drop[] = [];
  private readonly spray: THREE.Points;
  private readonly at: THREE.BufferAttribute;
  private nextDrop = 0;
  private live = 0;
  private readonly trash: { dispose(): void }[] = [];

  constructor(private readonly high: boolean) {
    const count = high ? 16 : 8;
    this.rings = Array.from({ length: count }, () => new THREE.Vector4(0, 0, -100, 0));
    const lamps = LAMPS.map(([x, z, k]) => new THREE.Vector4(x, -0.75, z, k));

    // --- the basin ----------------------------------------------------------------------------------
    const tiles = own(new THREE.MeshBasicMaterial(), 'pool-tiles');
    tiles.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: this.time, uLamps: { value: lamps }, uCalm: calmUniform });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\nvarying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;\nvNo = normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vP;\nvarying vec3 vNo;\nuniform float uTime;\nuniform float uCalm;\nuniform vec4 uLamps[ ${lamps.length} ];\n${WAVES}`)
        .replace(
          '#include <color_fragment>',
          /* glsl */ `{
            float t = uTime * mix( 0.9, 0.3, uCalm );
            bool tub = vP.y > 0.01;
            float deep = max( 0.0, ( tub ? ${TUB.water.toFixed(2)} : ${POOL.water.toFixed(2)} ) - vP.y );
            vec2 bend = wSlope( vP.xz, t ) * min( deep, 1.5 ) * 0.9;
            vec3 P = vP + vec3( bend.x, 0.0, bend.y );
            vec3 n = abs( vNo );
            vec2 uv = n.y > 0.6 ? P.xz : ( n.x > 0.6 ? P.zy : P.xy );
            float band = smoothstep( 0.34, 0.33, deep ) * step( n.y, 0.6 );
            vec2 c = uv * mix( 6.6667, 20.0, band );
            vec2 q = abs( fract( c ) - 0.5 );
            float w = max( fwidth( c.x ), fwidth( c.y ) );
            float far = smoothstep( 0.9, 0.3, w );
            float groove = smoothstep( 0.455 - w, 0.465 + w, max( q.x, q.y ) ) * far;
            float one = fract( sin( dot( floor( c ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
            vec3 tile = mix( vec3( 0.50, 0.86, 0.88 ), vec3( 0.62, 0.93, 0.92 ), one * far );
            tile = mix( tile, mix( vec3( 0.03, 0.20, 0.42 ), vec3( 0.10, 0.55, 0.66 ), one ), band );
            // the edge of each step, in dark tile, so you see them
            float u = ${POOL.x1.toFixed(2)} - vP.x;
            if ( ! tub && n.y > 0.6 && u < 1.55 ) tile = mix( tile, vec3( 0.04, 0.22, 0.42 ), step( 0.4, fract( u * 2.0 + 0.001 ) * 0.5 ) );
            tile *= mix( 1.0, 0.72, groove );
            float lit = tub ? 0.95 : 0.16;
            if ( ! tub ) for ( int i = 0; i < ${lamps.length}; i ++ ) {
              vec3 d = uLamps[ i ].xyz - vP;
              float r2 = dot( d, d );
              lit += uLamps[ i ].w * 1.5 / ( 1.0 + r2 * 0.34 );
            }
            float net = wNet( vP.xz + vP.y * 0.4, t * 1.4 );
            vec3 glow = vec3( 0.34, 0.92, 1.0 ) * lit * ( 0.62 + net * 0.85 );
            // what the water takes out of the light on its way to you
            vec3 gone = exp( - deep * vec3( 0.62, 0.13, 0.075 ) );
            diffuseColor.rgb = tile * glow * gone + vec3( 0.0, 0.055, 0.085 ) * min( deep, 2.0 ) * lit;
          }`,
        );
    };
    const g = basin(high);
    const floor = new THREE.Mesh(g, tiles);
    floor.name = 'pool:basin';

    // --- the surface ------------------------------------------------------------------------------------
    const skin = own(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), 'pool-water');
    skin.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime: this.time, uRings: { value: this.rings }, uCalm: calmUniform });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vP;\nuniform float uTime;\nuniform float uCalm;\nuniform vec4 uRings[ ${count} ];\n${WAVES}\n${BUBBLES}`)
        .replace(
          '#include <color_fragment>',
          /* glsl */ `{
            float t = uTime * mix( 0.9, 0.3, uCalm );
            bool tub = vP.y > 0.0;
            vec2 s = wSlope( vP.xz * ( tub ? 3.0 : 1.0 ), t * ( tub ? 2.6 : 1.0 ) ) * ( tub ? 2.6 : 1.0 );
            float foam = 0.0;
            for ( int i = 0; i < ${count}; i ++ ) {
              float age = uTime - uRings[ i ].z;
              if ( age < 0.0 || age > 3.2 ) continue;
              vec2 d = vP.xz - uRings[ i ].xy;
              float r = length( d );
              float edge = r - age * 1.15;
              float k = uRings[ i ].w * exp( - age * 1.3 ) * exp( - edge * edge * 7.0 );
              s += d / max( r, 0.05 ) * sin( edge * 17.0 ) * k * 0.34;
              foam += k * smoothstep( 0.45, 1.0, sin( edge * 17.0 + 1.2 ) ) * 0.5;
              foam += uRings[ i ].w * exp( - age * 3.4 ) * exp( - r * r * 5.0 ) * 0.8;
            }
            vec3 n = normalize( vec3( - s.x, 1.0, - s.y ) );
            vec3 v = normalize( cameraPosition - vP );
            float facing = clamp( dot( n, v ), 0.0, 1.0 );
            float f = 0.03 + 0.97 * pow( 1.0 - facing, 5.0 );
            vec3 r = reflect( - v, n );
            float up = clamp( r.y, 0.0, 1.0 );
            vec3 night = mix( vec3( 0.19, 0.13, 0.13 ), vec3( 0.022, 0.035, 0.075 ), smoothstep( 0.0, 0.35, up ) );
            // the lights strung over it, as sparks on the ripples
            float spark = pow( max( 0.0, dot( r, normalize( vec3( 0.25, 0.8, 0.3 ) ) ) ), 2200.0 ) * 1.1;
            spark += pow( max( 0.0, dot( r, normalize( vec3( - 0.45, 0.6, - 0.4 ) ) ) ), 3000.0 ) * 1.0;
            vec3 body = vec3( 0.06, 0.42, 0.5 );
            if ( tub ) {
              // round bubbles coming up and bursting, in drifts of froth over the jets
              vec2 q = vP.xz + s * 0.5;
              float froth = 0.5 + 0.5 * sin( q.x * 3.1 + sin( q.y * 2.7 + t * 0.9 ) * 1.4 + t * 0.5 ) * sin( q.y * 3.4 - sin( q.x * 2.3 - t * 0.7 ) * 1.3 );
              foam += 0.05 + 0.2 * froth * froth + ( 0.34 + 0.66 * froth ) * ( bubbles( q * 13.0, t ) * 0.5 + bubbles( q * 25.0 + 7.3, t * 1.3 ) * 0.4 );
            }
            foam = clamp( foam, 0.0, 0.85 );
            float a = mix( 0.13, 0.92, f );
            vec3 col = mix( body, night, clamp( f * 1.6, 0.0, 1.0 ) ) + vec3( 1.0, 0.82, 0.6 ) * spark;
            col = mix( col, vec3( 0.72, 0.95, 0.98 ), foam );
            diffuseColor = vec4( col, clamp( a + foam + spark, 0.0, 1.0 ) );
          }`,
        );
    };
    const sg = surface(high);
    const top = new THREE.Mesh(sg, skin);
    top.name = 'pool:water';
    top.renderOrder = 3;

    // --- the splashes ------------------------------------------------------------------------------------
    const many = high ? 220 : 110;
    for (let i = 0; i < many; i++) this.drops.push({ life: 0, v: new THREE.Vector3() });
    const dots = new THREE.BufferGeometry();
    this.at = new THREE.BufferAttribute(new Float32Array(many * 3).fill(-50), 3);
    this.at.setUsage(THREE.DynamicDrawUsage);
    dots.setAttribute('position', this.at);
    const [c, pen] = canvas(32, 32);
    const grad = pen.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(225,248,255,0.8)');
    grad.addColorStop(1, 'rgba(200,240,255,0)');
    pen.fillStyle = grad;
    pen.fillRect(0, 0, 32, 32);
    const dot = textureOf(c);
    const spray = own(new THREE.PointsMaterial({ map: dot, color: '#d8f6ff', size: 0.085, transparent: true, opacity: 0.85, depthWrite: false }), 'pool-spray');
    this.spray = new THREE.Points(dots, spray);
    this.spray.frustumCulled = false;
    this.spray.visible = false;
    this.spray.renderOrder = 4;
    this.group.add(floor, top, this.spray);
    this.trash.push(g, tiles, sg, skin, dots, dot, spray);
  }

  /** A ring spreading from a point, `k` 0-1. */
  ring(x: number, z: number, k: number): void {
    this.rings[this.next]!.set(x, z, this.time.value, k);
    this.next = (this.next + 1) % this.rings.length;
  }

  /** Something goes in: `k` 0-1 (a hand, a wade, a cannonball). */
  splash(x: number, z: number, k: number, y: number = POOL.water): void {
    this.ring(x, z, Math.min(1, 0.35 + k));
    const n = Math.round((this.high ? 90 : 45) * k) + 3;
    for (let i = 0; i < n; i++) {
      const d = this.drops[this.nextDrop]!;
      const a = Math.random() * Math.PI * 2;
      const out = (0.3 + Math.random() * 1.5) * (0.35 + k);
      d.v.set(Math.cos(a) * out, (1.4 + Math.random() * 3.6) * (0.3 + k * 0.85), Math.sin(a) * out);
      d.life = 1.6;
      this.at.setXYZ(this.nextDrop, x + Math.cos(a) * 0.15, y, z + Math.sin(a) * 0.15);
      this.nextDrop = (this.nextDrop + 1) % this.drops.length;
    }
    this.live = 1.7;
  }

  update(dt: number): void {
    this.time.value += dt;
    this.spray.visible = this.live > 0;
    if (this.live <= 0) return;
    this.live -= dt;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i]!;
      if (d.life <= 0) continue;
      d.life -= dt;
      d.v.y -= 9.2 * dt;
      const y = this.at.getY(i) + d.v.y * dt;
      if (y < POOL.water - 0.02 || d.life <= 0) {
        d.life = 0;
        this.at.setXYZ(i, 0, -50, 0);
      } else this.at.setXYZ(i, this.at.getX(i) + d.v.x * dt, y, this.at.getZ(i) + d.v.z * dt);
    }
    this.at.needsUpdate = true;
  }

  dispose(): void {
    for (const t of this.trash) t.dispose();
  }
}
