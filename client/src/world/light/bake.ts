// The baker (dev only: scripts/bake-light.mjs runs it, nothing in the published game imports it).
//
// It takes the floor as the game builds it, every wall, table, chair and lamp of it, and traces
// light through it on the graphics card: from each point of the volume and each texel of the
// surface map (atlas.ts), paths go out, bounce off what they meet in its own colour, and at every
// stop gather what the lamps give there. What shines in the game shines here (the coves, the
// downlights, the machines' screens, the signs), and the fixtures that are only a glowing disc in
// the game (a downlight, a lamp over a table) are real spotlights here.
//
// Run it again whenever the floor changes: rooms.ts, the furniture, the materials, the lamps.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { MeshBVH, MeshBVHUniformStruct, BVHShaderGLSL, SAH } from 'three-mesh-bvh';
import type { FloorPlan } from '../layout.ts';
import { LAYERS, PER_M, TEXELS, WALL_SKIN, ceilingHeight, lightAtlas, packLight, wallStart, type LightAtlas } from './atlas.ts';
import type { Fixture } from './fixtures.ts';

export interface BakeInput {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Object3D;
  plan: FloorPlan;
  fixtures: Fixture[];
  /** Paths from each point (each path gathers light at up to four stops). */
  samples?: number;
  log?: (s: string) => void;
}

export interface BakeOutput {
  /** The volume, packed (load.ts unpacks it). */
  volume: Uint8Array;
  /** The surface map as RGBA, packed on the log scale. */
  surface: Uint8ClampedArray;
  width: number;
  height: number;
  /** The light on the floor under each room, for a look at the levels: [room, mean, p95]. */
  levels: [string, number, number][];
}

// --- the scene, as triangles ------------------------------------------------------------------------

interface Tris {
  pos: Float32Array;
  /** Per triangle: how much of each colour it gives back. */
  albedo: Uint8Array;
  /** The shining ones: 9 floats of corners, 3 of radiance. */
  lights: number[];
}

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _s = new THREE.Vector3();

/** A texture's average colour (linear), its transparent parts left out. */
function averager(): (t: THREE.Texture | null) => THREE.Color {
  const seen = new Map<THREE.Texture, THREE.Color>();
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  return (t) => {
    const white = new THREE.Color(1, 1, 1);
    if (!t?.image) return white;
    const had = seen.get(t);
    if (had) return had;
    let out = white;
    try {
      g.clearRect(0, 0, 16, 16);
      g.drawImage(t.image as CanvasImageSource, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      let n = 0;
      const sum = new THREE.Color(0, 0, 0);
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]! / 255;
        _c.setRGB(d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255, t.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
        sum.r += _c.r * a;
        sum.g += _c.g * a;
        sum.b += _c.b * a;
        n += a;
      }
      if (n > 0) out = sum.multiplyScalar(1 / n);
    } catch {
      /* not an image a canvas can draw: white */
    }
    seen.set(t, out);
    return out;
  };
}

/** How much brighter the game's glowing things are as lamps than as the camera sees them (their picture is held down so it doesn't glare). */
const GLOW_GAIN = 22;
const PANEL_GAIN = 5;
const SCREEN_GAIN = 1.6;

function gather(scene: THREE.Object3D, log: (s: string) => void): Tris {
  const average = averager();
  const pos: number[][] = [];
  const albedo: number[] = [];
  const lights: number[] = [];
  let count = 0;
  const skip = new Set<string>();

  const push = (mesh: THREE.Mesh, geo: THREE.BufferGeometry, start: number, n: number, world: THREE.Matrix4, tint: THREE.Color | null) => {
    const groups = Array.isArray(mesh.material) && geo.groups.length ? geo.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const P = geo.getAttribute('position');
    const C = geo.getAttribute('color');
    const idx = geo.index;
    const flip = world.determinant() < 0;
    for (const grp of groups) {
      const mat = (Array.isArray(mesh.material) ? mesh.material[grp.materialIndex ?? 0] : mesh.material) as THREE.MeshStandardMaterial | undefined;
      if (!mat || !mat.visible || mat.transparent || mat.blending === THREE.AdditiveBlending || mat.colorWrite === false) continue;
      if ((mat as unknown as THREE.ShaderMaterial).isShaderMaterial) continue;
      const basic = (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial;
      const col = (mat.color?.clone() ?? new THREE.Color(0.5, 0.5, 0.5)).multiply(average(mat.map ?? null));
      if (tint) col.multiply(tint);
      const glow = basic ? col.clone() : (mat.emissive?.clone().multiplyScalar(mat.emissiveIntensity ?? 1).multiply(average(mat.emissiveMap ?? null)) ?? new THREE.Color(0, 0, 0));
      const strips = mesh.name === 'floor:glow';
      const from = Math.max(start, grp.start);
      const to = Math.min(start + n, grp.start + grp.count);
      const out: number[] = [];
      for (let i = from; i + 2 < to; i += 3) {
        const tri: number[] = [];
        let vr = 0;
        let vg = 0;
        let vb = 0;
        for (let j = 0; j < 3; j++) {
          const k = i + (flip ? 2 - j : j);
          const q = idx ? idx.getX(k) : k;
          _v.fromBufferAttribute(P as THREE.BufferAttribute, q).applyMatrix4(world);
          tri.push(_v.x, _v.y, _v.z);
          if (C && mat.vertexColors) {
            vr += C.getX(q) / 3;
            vg += C.getY(q) / 3;
            vb += C.getZ(q) / 3;
          }
        }
        if (!C || !mat.vertexColors) vr = vg = vb = 1;
        const e = [tri[3]! - tri[0]!, tri[4]! - tri[1]!, tri[5]! - tri[2]!];
        const h = [tri[6]! - tri[0]!, tri[7]! - tri[1]!, tri[8]! - tri[2]!];
        const area = 0.5 * Math.hypot(e[1]! * h[2]! - e[2]! * h[1]!, e[2]! * h[0]! - e[0]! * h[2]!, e[0]! * h[1]! - e[1]! * h[0]!);
        if (area < 1e-8) continue;
        // a strip or a bulb is far brighter than it's drawn; a broad lit panel about as bright
        const thin = (2 * area) / Math.max(Math.hypot(...e), Math.hypot(...h), Math.hypot(e[0]! - h[0]!, e[1]! - h[1]!, e[2]! - h[2]!));
        const gain = strips ? (thin < 0.08 ? GLOW_GAIN : PANEL_GAIN) : SCREEN_GAIN;
        out.push(...tri);
        const lum = Math.max(glow.r * vr, glow.g * vg, glow.b * vb);
        const lit = lum > (basic ? 0.25 : 0.3);
        albedo.push(basic ? 0 : Math.min(230, col.r * vr * 255), basic ? 0 : Math.min(230, col.g * vg * 255), basic ? 0 : Math.min(230, col.b * vb * 255), 255);
        if (lit && area > 2e-6) lights.push(...tri, glow.r * vr * gain, glow.g * vg * gain, glow.b * vb * gain);
        count++;
      }
      pos.push(out);
    }
  };

  const seen = (o: THREE.Object3D): boolean => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (skip.has(p.uuid)) return false;
    return true;
  };
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    // people, what floats over things and what only the camera sees aren't part of the building
    if (/^(staff|mannequins|character|fx|route|floor-life|celebs|shadows|directory|bulletin|cashier|lifts?-doors?)$/.test(o.name) || /^(far:|prop:(chandelier|lamp))/.test(o.name) || o.userData.noBake) skip.add(o.uuid);
  });
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !seen(mesh) || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (/contact-shadows|far-(solid|glow)|lod/.test(mesh.name)) return;
    const geo = mesh.geometry;
    if (!geo.getAttribute('position')) return;
    const n = geo.index?.count ?? geo.getAttribute('position').count;
    const batched = mesh as unknown as THREE.BatchedMesh;
    if (batched.isBatchedMesh) {
      for (let id = 0; id < batched.instanceCount; id++) {
        const g = batched.getGeometryRangeAt(batched.getGeometryIdAt(id))!;
        batched.getMatrixAt(id, _m).premultiply(mesh.matrixWorld);
        push(mesh, geo, g.start, g.count, _m.clone(), null);
      }
      return;
    }
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const r = geo.boundingSphere!.radius;
    const inst = mesh as unknown as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, _m);
        _m.premultiply(mesh.matrixWorld);
        if (r * _m.getMaxScaleOnAxis() < 0.03) continue;
        const tint = inst.instanceColor ? new THREE.Color().fromBufferAttribute(inst.instanceColor, i) : null;
        push(mesh, geo, 0, n, _m.clone(), tint);
      }
      return;
    }
    // the size of a chip or less: nothing to the light in a room
    if (r * _s.setFromMatrixScale(mesh.matrixWorld).length() / Math.sqrt(3) < 0.04) return;
    push(mesh, geo, 0, n, mesh.matrixWorld, null);
  });
  const flat = new Float32Array(count * 9);
  let at = 0;
  for (const p of pos) {
    flat.set(p, at);
    at += p.length;
  }
  log(`${count} triangles, ${lights.length / 12} of them lamps`);
  return { pos: flat, albedo: new Uint8Array(albedo), lights };
}

// --- the lamps ----------------------------------------------------------------------------------------

/** Texels per lamp in the lamps' texture. */
const LAMP = 4;
const WIDE = 2048;

interface Lamps {
  /** corner|origin, edge|aim, edge|cone, light + kind. */
  data: THREE.DataTexture;
  /** Per room, an alias table over all the lamps, weighted toward the room's own: (chance, other, probability of this one). */
  pick: THREE.DataTexture;
  count: number;
}

function dataTexture(data: Float32Array | Uint8Array, texels: number, width = WIDE): THREE.DataTexture {
  const h = Math.max(1, Math.ceil(texels / width));
  const full = data instanceof Float32Array ? new Float32Array(width * h * 4) : new Uint8Array(width * h * 4);
  full.set(data as never);
  const t = new THREE.DataTexture(full as never, width, h, THREE.RGBAFormat, data instanceof Float32Array ? THREE.FloatType : THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

function lamps(tris: Tris, fixtures: Fixture[], atlas: LightAtlas): Lamps {
  const nt = tris.lights.length / 12;
  const n = nt + fixtures.length;
  const data = new Float32Array(n * LAMP * 4);
  const power = new Float32Array(n);
  const at: [number, number][] = [];
  for (let i = 0; i < nt; i++) {
    const t = tris.lights.slice(i * 12, i * 12 + 12);
    const e1 = [t[3]! - t[0]!, t[4]! - t[1]!, t[5]! - t[2]!];
    const e2 = [t[6]! - t[0]!, t[7]! - t[1]!, t[8]! - t[2]!];
    const area = 0.5 * Math.hypot(e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!);
    data.set([t[0]!, t[1]!, t[2]!, area, ...e1, 0, ...e2, 0, t[9]!, t[10]!, t[11]!, 0], i * LAMP * 4);
    power[i] = area * Math.PI * (t[9]! + t[10]! + t[11]!);
    at.push([(t[0]! + t[3]! + t[6]!) / 3, (t[2]! + t[5]! + t[8]!) / 3]);
  }
  fixtures.forEach((f, k) => {
    const i = nt + k;
    const c = new THREE.Color(f.color);
    const dir = new THREE.Vector3(...f.aim).sub(new THREE.Vector3(...f.at)).normalize();
    // (past half a turn: every way)
    const all = f.angle > Math.PI;
    const cos0 = all ? -2 : Math.cos(f.angle);
    const cos1 = all ? -1.5 : Math.cos(f.angle * (1 - f.soft));
    data.set([...f.at, f.size, dir.x, dir.y, dir.z, cos0, cos1, 0, 0, 0, c.r * f.candela, c.g * f.candela, c.b * f.candela, 1], i * LAMP * 4);
    power[i] = f.candela * (c.r + c.g + c.b) * 2 * Math.PI * (1 - Math.max(-1, (cos0 + cos1) / 2));
    at.push([f.at[0], f.at[2]]);
  });
  const pick = new Float32Array(atlas.rooms.length * n * 4);
  for (const r of atlas.rooms) {
    const w = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const [x, z] = at[i]!;
      const d = Math.hypot(Math.max(r.x0 - x, x - r.x1, 0), Math.max(r.z0 - z, z - r.z1, 0));
      // the square root: small lamps near by matter as much as big ones far off
      w[i] = Math.sqrt(power[i]!) * (d < 0.2 ? 1 : 0.12 * Math.exp(-d / 2.5));
      sum += w[i]!;
    }
    // Vose's alias method
    const small: number[] = [];
    const large: number[] = [];
    const scaled = w.map((x) => (x * n) / sum);
    scaled.forEach((x, i) => (x < 1 ? small : large).push(i));
    const chance = new Float32Array(n).fill(1);
    const other = new Uint32Array(n);
    while (small.length && large.length) {
      const s = small.pop()!;
      const l = large.pop()!;
      chance[s] = scaled[s]!;
      other[s] = l;
      scaled[l] = scaled[l]! + scaled[s]! - 1;
      (scaled[l]! < 1 ? small : large).push(l);
    }
    for (let i = 0; i < n; i++) pick.set([chance[i]!, other[i]!, w[i]! / sum, 0], (r.index * n + i) * 4);
  }
  return { data: dataTexture(data, n * LAMP), pick: dataTexture(pick, atlas.rooms.length * n), count: n };
}

// --- the tracer -----------------------------------------------------------------------------------------

const VERTEX = /* glsl */ `
void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp isampler2D;
precision highp usampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH bvh;
uniform sampler2D uAlbedo;
uniform sampler2D uLamps;
uniform sampler2D uPick;
uniform int uCount;
uniform int uFrame;
uniform sampler2D uPoint;
uniform sampler2D uFacing;
#ifdef VOLUME
layout( location = 0 ) out vec4 oR;
layout( location = 1 ) out vec4 oG;
layout( location = 2 ) out vec4 oB;
#else
layout( location = 0 ) out vec4 oR;
#endif

uvec4 seed;
void start( ivec2 px ) { seed = uvec4( uint( px.x ), uint( px.y ), uint( uFrame ), uint( px.x * 7919 + px.y * 104729 ) ); }
// pcg4d
vec4 rnd() {
  seed = seed * 1664525u + 1013904223u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
  seed ^= seed >> 16u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
  return vec4( seed ) * ( 1.0 / 4294967296.0 );
}

vec4 at( sampler2D t, int i ) { return texelFetch( t, ivec2( i % ${WIDE}, i / ${WIDE} ), 0 ); }

bool blocked( vec3 o, vec3 d, float far ) {
  uvec4 f; vec3 n; vec3 b; float side; float dist;
  if ( ! bvhIntersectFirstHit( bvh, o, d, f, n, b, side, dist ) ) return false;
  return dist < far;
}

// one lamp's light toward a point: its direction and distance, and what arrives (before the surface's own angle)
vec3 lampAt( int i, vec4 u, vec3 p, out vec3 dir, out float dist ) {
  vec4 a = at( uLamps, i * ${LAMP} );
  vec4 b = at( uLamps, i * ${LAMP} + 1 );
  vec4 c = at( uLamps, i * ${LAMP} + 2 );
  vec4 e = at( uLamps, i * ${LAMP} + 3 );
  if ( e.w < 0.5 ) {
    float s = sqrt( u.x );
    vec3 q = a.xyz + b.xyz * ( 1.0 - s ) + c.xyz * ( u.y * s );
    vec3 v = q - p;
    float d2 = max( dot( v, v ), 0.0025 );
    dist = sqrt( d2 );
    dir = v / dist;
    vec3 n = normalize( cross( b.xyz, c.xyz ) );
    return e.rgb * abs( dot( n, dir ) ) * a.w / d2;
  }
  // a fixture: a small disc, so its shadows are soft
  float r = a.w * sqrt( u.x );
  vec3 q = a.xyz + vec3( cos( u.y * 6.2831853 ) * r, 0.0, sin( u.y * 6.2831853 ) * r );
  vec3 v = q - p;
  float d2 = max( dot( v, v ), 0.01 );
  dist = sqrt( d2 );
  dir = v / dist;
  return e.rgb * smoothstep( b.w, c.x, dot( - dir, b.xyz ) ) / d2;
}

int choose( int room, vec2 u, out float p ) {
  int i = min( int( u.x * float( uCount ) ), uCount - 1 );
  vec4 t = at( uPick, room * uCount + i );
  if ( u.y >= t.x ) { i = int( t.y ); t = at( uPick, room * uCount + i ); }
  p = t.z;
  return i;
}

// the lamps' light at a point: M of them drawn, one kept by how much it would give here, and its way checked
vec3 direct( int room, vec3 p, vec3 n, bool sided, int M, out vec3 dir ) {
  float total = 0.0; float kept = 0.0;
  vec3 light = vec3( 0.0 ); vec3 d = vec3( 0.0, 1.0, 0.0 ); float far = 0.0;
  for ( int k = 0; k < M; k ++ ) {
    vec4 u = rnd(); vec4 w = rnd();
    float pi; int i = choose( room, u.xy, pi );
    vec3 dd; float dist;
    vec3 l = lampAt( i, w, p, dd, dist );
    if ( sided ) l *= max( dot( n, dd ), 0.0 );
    float want = max( l.r, max( l.g, l.b ) );
    if ( want <= 0.0 || pi <= 0.0 ) continue;
    float weight = want / pi;
    total += weight;
    if ( u.z * total < weight ) { light = l; d = dd; far = dist; kept = want; }
  }
  dir = d;
  if ( kept <= 0.0 ) return vec3( 0.0 );
  if ( blocked( p, d, far - 0.02 ) ) return vec3( 0.0 );
  // a sample can't be brighter than anything in the room could be: no fireflies
  return min( light * ( total / float( M ) / kept ), vec3( 60.0 ) );
}

vec3 around( vec2 u ) { float z = 1.0 - 2.0 * u.x; float r = sqrt( max( 0.0, 1.0 - z * z ) ); return vec3( r * cos( 6.2831853 * u.y ), z, r * sin( 6.2831853 * u.y ) ); }
vec3 over( vec3 n, vec2 u ) { return normalize( n + around( u ) * 0.9999 ); }

// what comes along a ray: bounce by bounce. inside: met the back of something first
vec3 along( int room, vec3 o, vec3 d, out bool inside ) {
  vec3 sum = vec3( 0.0 ); vec3 through = vec3( 1.0 );
  inside = false;
  for ( int b = 0; b < BOUNCES; b ++ ) {
    uvec4 f; vec3 n; vec3 bc; float side; float dist;
    if ( ! bvhIntersectFirstHit( bvh, o, d, f, n, bc, side, dist ) ) break;
    if ( b == 0 && side < 0.0 ) { inside = true; }
    vec4 a = at( uAlbedo, int( f.x ) / 3 );
    n = normalize( n ) * ( dot( n, d ) > 0.0 ? -1.0 : 1.0 );
    o = o + d * dist + n * 0.004;
    through *= a.rgb * 0.92;
    if ( max( through.r, max( through.g, through.b ) ) < 0.004 ) break;
    vec3 ld;
    sum += through * direct( room, o, n, true, 6, ld ) * 0.31830989;
    vec4 u = rnd();
    d = over( n, u.xy );
  }
  return sum;
}

void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  start( px );
  vec4 P = texelFetch( uPoint, px, 0 );
  #ifdef VOLUME
  oR = oG = oB = vec4( 0.0 );
  #else
  oR = vec4( 0.0 );
  #endif
  if ( P.w < 0.0 ) return;
  int room = int( P.w );
  bool inside;
  #ifdef VOLUME
    // a quarter of the light, and a quarter of it times its direction (render/gi.ts, giSide)
    vec3 ld;
    vec3 L = direct( room, P.xyz, vec3( 0.0 ), false, 12, ld ) * 0.25;
    oR += vec4( L.r, L.r * ld ); oG += vec4( L.g, L.g * ld ); oB += vec4( L.b, L.b * ld );
    vec4 u = rnd();
    vec3 d = around( u.xy );
    L = min( along( room, P.xyz, d, inside ), vec3( 40.0 ) ) * 3.14159265;
    oR += vec4( L.r, L.r * d ); oG += vec4( L.g, L.g * d ); oB += vec4( L.b, L.b * d );
  #else
    vec3 n = texelFetch( uFacing, px, 0 ).xyz;
    vec3 ld;
    vec3 E = direct( room, P.xyz, n, true, 16, ld );
    vec4 u = rnd();
    vec3 d = over( n, u.xy );
    E += min( along( room, P.xyz, d, inside ), vec3( 40.0 ) ) * 3.14159265;
    oR = vec4( E, inside ? 1.0 : 0.0 );
  #endif
}`;

// Is a point of the volume inside something? Six ways out: met from behind means yes.
const INSIDE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp isampler2D;
precision highp usampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
uniform BVH bvh;
uniform sampler2D uPoint;
layout( location = 0 ) out vec4 oR;
void main() {
  vec4 P = texelFetch( uPoint, ivec2( gl_FragCoord.xy ), 0 );
  float back = 0.0; float near = 1e3;
  if ( P.w >= 0.0 ) for ( int i = 0; i < 6; i ++ ) {
    vec3 d = vec3( i == 0 ? 1.0 : i == 1 ? -1.0 : 0.013, i == 2 ? 1.0 : i == 3 ? -1.0 : 0.017, i == 4 ? 1.0 : i == 5 ? -1.0 : 0.011 );
    uvec4 f; vec3 n; vec3 b; float side; float dist;
    if ( bvhIntersectFirstHit( bvh, P.xyz, normalize( d ), f, n, b, side, dist ) ) { if ( side < 0.0 ) back += 1.0; near = min( near, dist ); }
  }
  oR = vec4( back, near, 0.0, 1.0 );
}`;

interface Points {
  w: number;
  h: number;
  point: THREE.DataTexture;
  facing: THREE.DataTexture;
}

function pointTexture(data: Float32Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export async function bakeLight(input: BakeInput): Promise<BakeOutput> {
  const { renderer, plan } = input;
  const log = input.log ?? (() => {});
  const samples = input.samples ?? 512;
  const atlas = lightAtlas(plan);
  const t0 = performance.now();
  const tris = gather(input.scene, log);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(tris.pos, 3));
  const tree = new MeshBVH(geo, { strategy: SAH, maxLeafSize: 4 } as never);
  const bvh = new MeshBVHUniformStruct();
  bvh.updateFrom(tree);
  log(`tree built, ${Math.round(performance.now() - t0)} ms`);
  const L = lamps(tris, input.fixtures, atlas);
  log(`${L.count} lamps with ${input.fixtures.length} fixtures`);
  const common = {
    bvh: { value: bvh },
    uAlbedo: { value: dataTexture(tris.albedo, tris.albedo.length / 4) },
    uLamps: { value: L.data },
    uPick: { value: L.pick },
    uCount: { value: L.count },
    uFrame: { value: 0 },
  };
  const keep = { target: renderer.getRenderTarget(), auto: renderer.autoClear };

  const run = async (pts: Points, volume: boolean): Promise<Float32Array[]> => {
    const rt = new THREE.WebGLRenderTarget(pts.w, pts.h, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, count: volume ? 3 : 1 });
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...common, uPoint: { value: pts.point }, uFacing: { value: pts.facing } },
      defines: volume ? { VOLUME: '', BOUNCES: 4 } : { BOUNCES: 4 },
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
    const quad = new FullScreenQuad(mat);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.autoClear = false;
    const t = performance.now();
    // in bands, so no single draw holds the card long enough for the system to reset it
    const bands = volume ? 1 : 4;
    const px = new Float32Array(4);
    for (let s = 0; s < samples; s++) {
      common.uFrame.value = s + (volume ? 100000 : 0);
      for (let b = 0; b < bands; b++) {
        rt.scissorTest = true;
        rt.scissor.set(0, Math.floor((pts.h * b) / bands), pts.w, Math.ceil(pts.h / bands));
        renderer.setRenderTarget(rt);
        quad.render(renderer);
      }
      if (s % 8 === 7) {
        renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); // wait for the card
        await new Promise((r) => setTimeout(r));
      }
      if (s === 7) log(`${volume ? 'volume' : 'surfaces'}: ${((performance.now() - t) / 8).toFixed(0)} ms a pass, ${samples} passes`);
    }
    rt.scissorTest = false;
    const out: Float32Array[] = [];
    for (let i = 0; i < (volume ? 3 : 1); i++) {
      const buf = new Float32Array(pts.w * pts.h * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, pts.w, pts.h, buf, undefined, i);
      for (let j = 0; j < buf.length; j++) buf[j]! /= samples;
      out.push(buf);
    }
    log(`${volume ? 'volume' : 'surfaces'} done in ${((performance.now() - t) / 1000).toFixed(1)} s`);
    rt.dispose();
    mat.dispose();
    quad.dispose();
    return out;
  };

  // --- the volume --------------------------------------------------------------------------------
  const { nx, ny, nz } = atlas;
  const N = nx * ny * nz;
  const vw = 512;
  const vh = Math.ceil(N / vw);
  const vp = new Float32Array(vw * vh * 4).fill(-1);
  const roomOf = (x: number, z: number) => atlas.cells[Math.floor(x - atlas.x0) + Math.floor(z - atlas.z0) * atlas.w]!;
  const byIndex = plan.rooms;
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = atlas.x0 + (i + 0.5) / PER_M;
        const y = (j + 0.5) / PER_M;
        const z = atlas.z0 + (k + 0.5) / PER_M;
        const id = roomOf(x, z);
        const ok = id >= 0 && y < ceilingHeight(plan, byIndex[id]!, x, z) - 0.02;
        vp.set([x, y, z, ok ? id : -1], (i + nx * (j + ny * k)) * 4);
      }
  const vpts: Points = { w: vw, h: vh, point: pointTexture(vp, vw, vh), facing: pointTexture(new Float32Array(vw * vh * 4), vw, vh) };
  const insideMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: INSIDE_FRAGMENT, uniforms: { bvh: common.bvh, uPoint: { value: vpts.point } }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const irt = new THREE.WebGLRenderTarget(vw, vh, { type: THREE.FloatType, depthBuffer: false });
  const iq = new FullScreenQuad(insideMat);
  renderer.setRenderTarget(irt);
  iq.render(renderer);
  const within = new Float32Array(vw * vh * 4);
  renderer.readRenderTargetPixels(irt, 0, 0, vw, vh, within);
  irt.dispose();
  insideMat.dispose();
  const sh = await run(vpts, true);

  // --- the surfaces ------------------------------------------------------------------------------
  const W = atlas.width;
  const H = atlas.height;
  const sp = new Float32Array(W * H * 4).fill(-1);
  const sn = new Float32Array(W * H * 4);
  const put = (u: number, v: number, x: number, y: number, z: number, room: number, n: [number, number, number]) => {
    const i = (Math.floor(u) + Math.floor(v) * W) * 4;
    sp.set([x, y, z, room], i);
    sn.set([...n, 0], i);
  };
  const span = atlas.w * TEXELS;
  for (let v = 0; v < atlas.d * TEXELS; v++)
    for (let u = 0; u < span; u++) {
      const x = atlas.x0 + (u + 0.5) / TEXELS;
      const z = atlas.z0 + (v + 0.5) / TEXELS;
      const id = roomOf(x, z);
      if (id < 0) continue;
      put(u, v, x, 0.02, z, id, [0, 1, 0]);
      put(u + span, v, x, ceilingHeight(plan, byIndex[id]!, x, z) - 0.03, z, id, [0, -1, 0]);
    }
  for (const r of atlas.rooms) {
    for (const wall of [0, 1, 2, 3] as const) {
      const long = Math.ceil((wall < 2 ? r.x1 - r.x0 : r.z1 - r.z0) * TEXELS);
      const u0 = r.u + wallStart(r, wall);
      for (let v = 0; v < r.low * TEXELS; v++)
        for (let a = 0; a < long; a++) {
          const along = (a + 0.5) / TEXELS;
          const y = Math.min((v + 0.5) / TEXELS, r.low - 0.02);
          const off = WALL_SKIN;
          if (wall === 0) put(u0 + a, r.v + v, r.x0 + along, y, r.z0 + off, r.index, [0, 0, 1]);
          else if (wall === 1) put(u0 + a, r.v + v, r.x0 + along, y, r.z1 - off, r.index, [0, 0, -1]);
          else if (wall === 2) put(u0 + a, r.v + v, r.x0 + off, y, r.z0 + along, r.index, [1, 0, 0]);
          else put(u0 + a, r.v + v, r.x1 - off, y, r.z0 + along, r.index, [-1, 0, 0]);
        }
    }
  }
  const [surf] = await run({ w: W, h: H, point: pointTexture(sp, W, H), facing: pointTexture(sn, W, H) }, false);
  renderer.setRenderTarget(keep.target);
  renderer.autoClear = keep.auto;

  // --- tidy up ------------------------------------------------------------------------------------
  // volume points inside a counter or a cabinet take their neighbours' light
  const good = new Uint8Array(N);
  for (let i = 0; i < N; i++) good[i] = vp[i * 4 + 3]! >= 0 && within[i * 4]! < 3 && within[i * 4 + 1]! > 0.02 ? 1 : 0;
  for (let pass = 0; pass < 10; pass++) {
    const was = good.slice();
    let left = 0;
    for (let i = 0; i < N; i++) {
      if (was[i] || vp[i * 4 + 3]! < 0) continue;
      const x = i % nx;
      const y = Math.floor(i / nx) % ny;
      const z = Math.floor(i / (nx * ny));
      let n = 0;
      const sum = new Float32Array(12);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const a = x + dx;
        const b = y + dy;
        const c = z + dz;
        if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
        const j = a + nx * (b + ny * c);
        if (!was[j] || vp[j * 4 + 3] !== vp[i * 4 + 3]) continue;
        for (let q = 0; q < 12; q++) sum[q]! += sh[Math.floor(q / 4)]![j * 4 + (q % 4)]!;
        n++;
      }
      if (!n) {
        left++;
        continue;
      }
      for (let q = 0; q < 12; q++) sh[Math.floor(q / 4)]![i * 4 + (q % 4)] = sum[q]! / n;
      good[i] = 1;
    }
    if (!left) break;
  }
  // and points above a low ceiling the ones under it, so a lookup near the ceiling never reads dark
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++)
      for (let j = 1; j < ny; j++) {
        const at = i + nx * (j + ny * k);
        const under = i + nx * (j - 1 + ny * k);
        if (!good[at] && good[under]) {
          for (const c of sh) for (let q = 0; q < 4; q++) c[at * 4 + q] = c[under * 4 + q]!;
          good[at] = 1;
          vp[at * 4 + 3] = vp[under * 4 + 3]!;
        }
      }

  const volume = new Uint8Array(N * 12);
  for (let i = 0; i < N; i++)
    for (let c = 0; c < 3; c++) {
      const s = sh[c]!;
      const m = s[i * 4]!;
      volume[i + N * c * 4] = Math.round(packLight(m) * 255);
      for (let q = 1; q < 4; q++) volume[i + N * (c * 4 + q)] = Math.round(128 + (m > 1e-5 ? THREE.MathUtils.clamp(s[i * 4 + q]! / m, -1, 1) : 0) * 42);
    }

  // the surface map: a light smoothing that keeps the edges of the light's own shadows
  // (points in the wall's own thickness, past a wall's end or inside what hangs on it see nothing: the
  // room's corners and the wall round every lamp would be black. They take the light beside them.)
  const seen = sp.slice();
  for (let i = 0; i < W * H; i++) {
    const r = atlas.rooms[sp[i * 4 + 3]!];
    if (!r) continue;
    const [x, z] = [sp[i * 4]!, sp[i * 4 + 2]!];
    const out = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z) < 0.01;
    const hung = Math.floor(i / W) >= atlas.d * TEXELS && surf![i * 4 + 3]! > 0.3;
    if (out || hung) seen[i * 4 + 3] = -1;
  }
  const smooth = denoise(surf!, seen, W, H, { x: atlas.w * TEXELS, y: atlas.d * TEXELS });
  const surface = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    for (let c = 0; c < 3; c++) surface[i * 4 + c] = packLight(smooth[i * 4 + c]!) * 255 + 0.5;
    surface[i * 4 + 3] = 255;
  }
  spread(surface, seen, W, H);

  const levels: [string, number, number][] = atlas.rooms.map((r) => {
    const v: number[] = [];
    for (let y = 0; y < atlas.d * TEXELS; y++)
      for (let x = 0; x < span; x++) {
        const i = (x + y * W) * 4;
        if (sp[i + 3] === r.index) v.push(0.21 * smooth[i]! + 0.72 * smooth[i + 1]! + 0.07 * smooth[i + 2]!);
      }
    v.sort((a, b) => a - b);
    return [r.id, v.reduce((a, b) => a + b, 0) / v.length, v[Math.floor(v.length * 0.95)]!];
  });
  log(`all done in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  geo.dispose();
  return { volume, surface, width: W, height: H, levels };
}

/** Two passes of an edge-keeping blur over neighbouring texels of the same room and side. */
function denoise(src: Float32Array, pts: Float32Array, w: number, h: number, ceilings: { x: number; y: number }): Float32Array {
  let a = src;
  for (const step of [1, 2, 4, 8]) {
    // the ceilings, lit by what comes back off the floor, are the noisiest and have no sharp
    // shadows: smoothed over a metre; everywhere else, over a hand's width
    const wide = step > 2;
    const b = new Float32Array(a.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (x + y * w) * 4;
        if (pts[i + 3]! < 0) continue;
        const up = x >= ceilings.x && y < ceilings.y;
        if (wide && !up) {
          b.set(a.subarray(i, i + 3), i);
          continue;
        }
        const l = Math.log2(1 + 8 * (a[i]! + a[i + 1]! + a[i + 2]!));
        let sum = 0;
        let r = 0;
        let g = 0;
        let bl = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx * step;
            const yy = y + dy * step;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            const j = (xx + yy * w) * 4;
            if (pts[j + 3] !== pts[i + 3]) continue;
            // (a step in place is another wall, another height, another side)
            const far = Math.abs(pts[j]! - pts[i]!) + Math.abs(pts[j + 1]! - pts[i + 1]!) + Math.abs(pts[j + 2]! - pts[i + 2]!);
            if (far > 0.5 * step) continue;
            const dl = Math.log2(1 + 8 * (a[j]! + a[j + 1]! + a[j + 2]!)) - l;
            const k = Math.exp(-(dx * dx + dy * dy) / 3.2 - (dl * dl) / (up ? 0.6 : 0.12));
            sum += k;
            r += a[j]! * k;
            g += a[j + 1]! * k;
            bl += a[j + 2]! * k;
          }
        b[i] = r / sum;
        b[i + 1] = g / sum;
        b[i + 2] = bl / sum;
      }
    a = b;
  }
  return a;
}

/** Texels nothing was baked for take the colour beside them, so filtering at an edge never reads black. */
function spread(px: Uint8ClampedArray, pts: Float32Array, w: number, h: number): void {
  let has = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) has[i] = pts[i * 4 + 3]! >= 0 ? 1 : 0;
  for (let pass = 0; pass < 8; pass++) {
    const next = has.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        if (has[i]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h || !has[xx + yy * w]) continue;
          const j = xx + yy * w;
          for (let c = 0; c < 3; c++) px[i * 4 + c] = px[j * 4 + c]!;
          next[i] = 1;
          break;
        }
      }
    has = next;
  }
}

export { LAYERS };
