// Contact shading for High: ground-truth ambient occlusion (GTAO) over the finished frame. The bake
// (light/) already darkens the corners of everything built in; this does the same for what moves
// (people, cards, chips, chairs pulled out) and for the small creases the bake is too coarse for: a
// chip on the felt, fingers round a glass, the quirk of a panel.
//
// Half the frame's size, two slices of four steps a side, a fixed noise pattern smoothed by a 4 x 4
// blur that stops at depth edges: nothing shimmers. Lights keep their full brightness.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** How far round a point it looks (m), and how much of the shade it lays on. */
const REACH = 0.42;
const STRENGTH = 0.82;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth;
uniform vec2 uClip;
uniform vec2 uLens;
varying vec2 vUv;
float away( vec2 uv ) { return uClip.x * uClip.y / ( uClip.y - textureLod( tDepth, uv, 0.0 ).x * ( uClip.y - uClip.x ) ); }
vec3 spot( vec2 uv ) {
  // (at the middle of the depth texel read: a step within one would see a flat wall as stairs)
  vec2 size = vec2( textureSize( tDepth, 0 ) );
  uv = ( floor( uv * size ) + 0.5 ) / size;
  float z = away( uv );
  return vec3( ( uv * 2.0 - 1.0 ) * uLens * z, -z );
}`;

const GTAO = /* glsl */ `
#include <common>
${DEPTH}
uniform vec2 uTexel;
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  vec3 P = spot( vUv );
  if ( -P.z > uClip.y * 0.9 || -P.z > 45.0 ) { gl_FragColor = vec4( 1.0, min( -P.z, 100.0 ), 0.0, 1.0 ); return; }
  // the surface's own direction, from whichever neighbour is on the same surface
  vec3 l = P - spot( vUv - vec2( uTexel.x, 0.0 ) );
  vec3 r = spot( vUv + vec2( uTexel.x, 0.0 ) ) - P;
  vec3 b = P - spot( vUv - vec2( 0.0, uTexel.y ) );
  vec3 t = spot( vUv + vec2( 0.0, uTexel.y ) ) - P;
  vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( b.z ) < abs( t.z ) ? b : t ) );
  vec3 V = normalize( -P );
  float turn = ign( gl_FragCoord.xy );
  float step0 = ign( gl_FragCoord.yx + 17.0 );
  vec2 reach = min( ${REACH.toFixed(2)} * 0.5 / ( uLens * -P.z ), vec2( 0.16 ) );
  float sum = 0.0;
  for ( int s = 0; s < 2; s ++ ) {
    float phi = ( float( s ) + turn ) * PI * 0.5;
    vec2 dir = vec2( cos( phi ), sin( phi ) );
    vec3 D = vec3( dir, 0.0 );
    vec3 axis = normalize( cross( D, V ) );
    vec3 side = D - V * dot( D, V );
    vec3 pn = N - axis * dot( N, axis );
    float len = max( length( pn ), 1e-4 );
    float cosN = clamp( dot( pn, V ) / len, -1.0, 1.0 );
    float n = ( dot( side, pn ) < 0.0 ? -1.0 : 1.0 ) * acos( cosN );
    float low0 = cos( n - PI_HALF );
    float low1 = cos( n + PI_HALF );
    float h0 = low0;
    float h1 = low1;
    for ( int j = 0; j < 4; j ++ ) {
      float k = ( float( j ) + step0 ) * 0.25;
      vec2 off = dir * max( reach * ( k * k + 0.004 ), uTexel );
      vec3 a = spot( vUv - off ) - P;
      vec3 c = spot( vUv + off ) - P;
      float la = length( a );
      float lc = length( c );
      h0 = max( h0, mix( low0, dot( a, V ) / la, clamp( 1.0 - la * la * ${(1 / (REACH * REACH)).toFixed(3)}, 0.0, 1.0 ) ) );
      h1 = max( h1, mix( low1, dot( c, V ) / lc, clamp( 1.0 - lc * lc * ${(1 / (REACH * REACH)).toFixed(3)}, 0.0, 1.0 ) ) );
    }
    float a0 = n + max( - acos( clamp( h0, -1.0, 1.0 ) ) - n, - PI_HALF );
    float a1 = n + min( acos( clamp( h1, -1.0, 1.0 ) ) - n, PI_HALF );
    float sn = sin( n );
    sum += len * 0.25 * ( ( - cos( 2.0 * a0 - n ) + cosN + 2.0 * a0 * sn ) + ( - cos( 2.0 * a1 - n ) + cosN + 2.0 * a1 * sn ) );
  }
  gl_FragColor = vec4( clamp( sum * 0.5, 0.0, 1.0 ), -P.z, 0.0, 1.0 );
}`;

const BLUR = /* glsl */ `
uniform sampler2D tAO;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 c = texture2D( tAO, vUv ).xy;
  float sum = 0.0;
  float w = 0.0;
  for ( int y = 0; y < 4; y ++ ) for ( int x = 0; x < 4; x ++ ) {
    vec2 s = textureLod( tAO, vUv + ( vec2( float( x ), float( y ) ) - 1.5 ) * uTexel, 0.0 ).xy;
    float k = max( 0.0, 1.0 - abs( s.y - c.y ) / ( 0.03 * c.y + 0.02 ) ) + 1e-3;
    sum += s.x * k;
    w += k;
  }
  gl_FragColor = vec4( sum / w, c.y, 0.0, 1.0 );
}`;

const LAY = /* glsl */ `
${DEPTH}
uniform sampler2D tDiffuse;
uniform sampler2D tAO;
uniform vec2 uTexel;
void main() {
  vec4 c = texture2D( tDiffuse, vUv );
  float z = away( vUv );
  // the four half-size texels round this one, those at its own depth counting most
  float sum = 0.0;
  float w = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 s = textureLod( tAO, vUv + ( vec2( float( i & 1 ), float( i >> 1 ) ) - 0.5 ) * uTexel, 0.0 ).xy;
    float k = max( 0.0, 1.0 - abs( s.y - z ) / ( 0.04 * z + 0.02 ) ) + 1e-3;
    sum += s.x * k;
    w += k;
  }
  float ao = mix( 1.0, sum / w, ${STRENGTH.toFixed(2)} );
  // light sources aren't shaded, and pale things less than dark ones (their own light fills in)
  float bright = max( c.r, max( c.g, c.b ) );
  vec3 pale = clamp( c.rgb / max( 1.0, bright ), 0.0, 1.0 );
  vec3 k = mix( vec3( ao ), max( vec3( ao ), ( ( ao * ( 2.04 * pale - 0.33 ) + ( - 4.8 * pale + 0.64 ) ) * ao + ( 2.76 * pale + 0.69 ) ) * ao ), 0.6 );
  gl_FragColor = vec4( c.rgb * mix( k, vec3( 1.0 ), smoothstep( 1.8, 3.2, bright ) ), c.a );
}`;

export class ContactShade {
  private readonly a: THREE.WebGLRenderTarget;
  private readonly b: THREE.WebGLRenderTarget;
  private readonly gtao: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();

  constructor(w: number, h: number) {
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.a = rt();
    this.b = rt();
    const make = (name: string, fragmentShader: string) =>
      new THREE.ShaderMaterial({
        name,
        vertexShader: VERTEX,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: { tDepth: { value: null }, tDiffuse: { value: null }, tAO: { value: null }, uTexel: { value: new THREE.Vector2() }, uClip: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector2() } },
      });
    this.gtao = make('ContactShade', GTAO);
    this.blur = make('ContactBlur', BLUR);
    this.lay = make('ContactLay', LAY);
    this.setSize(w, h);
  }

  setSize(w: number, h: number): void {
    const hw = Math.max(1, w >> 1);
    const hh = Math.max(1, h >> 1);
    this.a.setSize(hw, hh);
    this.b.setSize(hw, hh);
    for (const m of [this.gtao, this.blur, this.lay]) m.uniforms.uTexel!.value.set(1 / hw, 1 / hh);
  }

  /** `from` (the resolved scene and its depth), shaded, into `to`. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget): void {
    const e = camera.projectionMatrix.elements;
    for (const m of [this.gtao, this.lay]) {
      m.uniforms.tDepth!.value = from.depthTexture;
      m.uniforms.uClip!.value.set(camera.near, camera.far);
      m.uniforms.uLens!.value.set(1 / e[0]!, 1 / e[5]!);
    }
    this.blur.uniforms.tAO!.value = this.a.texture;
    this.lay.uniforms.tAO!.value = this.b.texture;
    this.lay.uniforms.tDiffuse!.value = from.texture;
    for (const [m, target] of [[this.gtao, this.a], [this.blur, this.b], [this.lay, to]] as const) {
      this.quad.material = m;
      renderer.setRenderTarget(target);
      this.quad.render(renderer);
    }
  }

  dispose(): void {
    this.a.dispose();
    this.b.dispose();
    this.gtao.dispose();
    this.blur.dispose();
    this.lay.dispose();
    this.quad.dispose();
  }
}
