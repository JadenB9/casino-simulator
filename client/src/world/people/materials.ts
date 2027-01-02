// How people take the light.
//
// A person's images hold the detail of real skin, hair and cloth with their average colour taken
// out wherever one of the Look's colours goes (scripts/people/texture.mjs), and a mask says which
// goes where. The shader puts them back together: detail times the Look's colour, so a jacket keeps
// its folds and a face its lips and shadows in any colour. On High the relief image adds the weave,
// pores and creases, and how rough each part is; light wraps a little past the edge of its shadow on
// skin and comes through warm there; cloth and hair catch the room's light along their edges. An eye
// has a lamp's glint on it wherever it stands: one without looks at nobody.
//
// Two kinds of material share the code: a character's own (its colours are uniforms, a clone each,
// one program for all of them) and the far stand-ins' (instanced, the colours an attribute each).
// Special clothes, a hat's tuck and the boutique's forms are patches on top (wearables.ts).

import * as THREE from 'three';
import { SKIN_TONES, type Look } from '../../../../shared/src/look.ts';
import type { Quality } from '../../render/engine3d.ts';
import type { PieceMaps } from './pieces.ts';

export interface Tints {
  skin: THREE.Color;
  hair: THREE.Color;
  top: THREE.Color;
  bottom: THREE.Color;
  shoes: THREE.Color;
}

/** Each tint's uniform (a character's own) or varying (the stand-ins'), and the instance attribute behind it. */
export const TINTS = [
  ['skin', 'tSkin', 'iSkin'],
  ['hair', 'tHair', 'iHair'],
  ['top', 'tTop', 'iTop'],
  ['bottom', 'tBottom', 'iBottom'],
  ['shoes', 'tShoes', 'iShoes'],
] as const;

export function makeTints(): Tints {
  return { skin: new THREE.Color(), hair: new THREE.Color(), top: new THREE.Color(), bottom: new THREE.Color(), shoes: new THREE.Color() };
}

const _grey = new THREE.Color();

/** The Look's colours, written into `out`. */
export function setTints(out: Tints, look: Look): Tints {
  out.skin.set(SKIN_TONES[look.skin] ?? SKIN_TONES[2]);
  // The tones were picked for flat colour. Real skin gives back at most half the light (the palest
  // would burn out under a lamp), and the darkest a little more than its swatch, or a face is lost
  // in a dim room.
  const grey = out.skin.r * 0.2126 + out.skin.g * 0.7152 + out.skin.b * 0.0722;
  out.skin.lerp(_grey.setRGB(grey, grey, grey), 0.08);
  out.skin.multiplyScalar((1 + 0.45 * (1 - THREE.MathUtils.smoothstep(grey, 0.02, 0.12))) / (1 + 0.42 * grey * grey));
  // (a head of hair is shade between strands: darker, and duller, than one lock of it)
  out.hair.set(look.hair);
  const g = out.hair.r * 0.2126 + out.hair.g * 0.7152 + out.hair.b * 0.0722;
  out.hair.lerp(_grey.setRGB(g, g, g), 0.18).multiplyScalar(0.72);
  out.top.set(look.top);
  out.bottom.set(look.bottom);
  out.shoes.set(look.shoes);
  return out;
}

export type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

/**
 * More on top of a person's material. In the fragment shader it can read what the texel is made of
 * (pTop, pBottom, pShoes, pSkin, pHair, pFixed: shares that add to one) and where it is on the body
 * at rest (vRest, vRestN); see `rest`.
 */
export interface Patch {
  /** Names the shader this patch makes (materials alike but for uniforms share a program). */
  key: string;
  /** Needs MeshPhysicalMaterial (a sheen). */
  physical?: boolean;
  /** Needs the full lighting even on Low (metal, satin). */
  standard?: boolean;
  /** Reads vRest and vRestN. */
  rest?: boolean;
  setup?(m: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial | THREE.MeshLambertMaterial): void;
  patch(s: Shader): void;
}

/** How far light wraps round skin (a share of a quarter turn), and the colour it comes through. */
const SKIN_WRAP = 0.42;
const SKIN_THROUGH = 'vec3( 0.66, 0.34, 0.26 )';
/** How much of the room's light cloth and hair catch along their edges. */
const CLOTH_EDGE = 0.55;
const HAIR_EDGE = 0.35;
/** What a lamp straight behind a head still gives its skin and hair, and how much of its shine hair keeps. */
const BEHIND = 0.12;
const HAIR_SHINE = 0.5;
/** How much of the light's colour a face gives up. */
const SKIN_BALANCE = 0.36;
/** Where the lamp in an eye's glint stands, seen from the camera. */
const GLINT = 'vec3( -0.2300, 0.1000, 0.9680 )';

const PARS = /* glsl */ `
uniform sampler2D uMask;
#ifdef PERSON_COPIES
  varying vec3 tSkin; varying vec3 tHair; varying vec3 tTop; varying vec3 tBottom; varying vec3 tShoes;
#else
  uniform vec3 tSkin; uniform vec3 tHair; uniform vec3 tTop; uniform vec3 tBottom; uniform vec3 tShoes;
#endif
float pSkin = 0.0; float pHair = 0.0; float pTop = 0.0; float pBottom = 0.0; float pShoes = 0.0; float pFixed = 0.0;
float pEye = 0.0; float pIris = 0.0;
vec4 pRelief = vec4( 0.5, 0.5, 0.8, 1.0 );
`;

/** The mask read back into shares, and the texel in the Look's colours. */
const MAP = {
  body: /* glsl */ `
	vec4 pTexel = texture2D( map, vMapUv );
	vec3 pMask = texture2D( uMask, vMapUv ).rgb;
	pSkin = min( pMask.r, min( pMask.g, pMask.b ) );
	pTop = pMask.r - pSkin; pBottom = pMask.g - pSkin; pShoes = pMask.b - pSkin;
	pFixed = max( 0.0, 1.0 - pSkin - pTop - pBottom - pShoes );
	diffuseColor.rgb *= pTexel.rgb * ( pFixed + 2.0 * ( pSkin * tSkin + pTop * tTop + pBottom * tBottom + pShoes * tShoes ) );`,
  head: /* glsl */ `
	vec4 pTexel = texture2D( map, vMapUv );
	vec3 pMask = texture2D( uMask, vMapUv ).rgb;
	pSkin = pMask.r; pHair = pMask.g;
	pFixed = max( 0.0, 1.0 - pSkin - pHair );
	pEye = smoothstep( 0.2, 0.42, pMask.b ); pIris = smoothstep( 0.55, 0.9, pMask.b );
	// (a face keeps its own eyes in the lighter tones; dark skin has brown ones)
	float pDeep = 1.0 - smoothstep( 0.07, 0.27, dot( tSkin, vec3( 0.2126, 0.7152, 0.0722 ) ) );
	pTexel.rgb = mix( pTexel.rgb, dot( pTexel.rgb, vec3( 0.34 ) ) * vec3( 0.66, 0.36, 0.2 ), pIris * pDeep );
	pTexel.rgb *= 1.0 - 0.2 * pEye * ( 1.0 - pIris ) * pDeep;
	diffuseColor.rgb *= pTexel.rgb * ( pFixed + 2.0 * ( pSkin * tSkin + pHair * tHair ) );
	// (a strand averages away as the image shrinks with distance: its cut-out is kept as wide)
	vec2 pStep = max( abs( dFdx( vMapUv ) ), abs( dFdy( vMapUv ) ) ) * vec2( textureSize( map, 0 ) );
	diffuseColor.a = min( 1.0, pTexel.a * ( 1.0 + 0.3 * max( 0.0, log2( max( max( pStep.x, pStep.y ), 1.0 ) ) ) ) );`,
};

/**
 * A hair card is drawn from both sides with the outer side's normals, and a crease can point its
 * normal past the edge: turned to just face the eye again, so neither shines like the rim of a glass.
 */
const FACING = /* glsl */ `
	{
		vec3 toEye = normalize( vViewPosition );
		float away = dot( normal, toEye );
		if ( away < 0.12 ) normal = normalize( normal + toEye * ( 0.12 - away ) );
	}`;

const NORMAL = /* glsl */ `
	#ifdef USE_NORMALMAP_TANGENTSPACE
		vec3 mapN = vec3( pRelief.xy * 2.0 - 1.0, 0.0 );
		mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
		mapN.xy *= normalScale;
		normal = normalize( tbn * mapN );
	#endif`;

const WRAP = /* glsl */ `
void RE_Direct_Person( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 diffuseWas = reflectedLight.directDiffuse; vec3 specularWas = reflectedLight.directSpecular;
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	// a lamp behind somebody has their own head in its way, which casts no shadow here: without this
	// it lights the side of a nose and turns brown hair to steel
	float own = mix( 1.0, mix( ${BEHIND.toFixed(2)}, 1.0, smoothstep( -0.75, 0.1, dot( geometryViewDir, directLight.direction ) ) ), max( pSkin, pHair ) );
	// (and a strand's shine has the hair's colour in it, a sheet of them less of it than a smooth surface;
	// an eye has the one glint drawn below, and no grey veil over its pupil)
	vec3 shine = own * own * mix( vec3( 1.0 ), ${HAIR_SHINE.toFixed(2)} * ( 0.35 + 1.3 * tHair ), pHair ) * ( 1.0 - pEye );
	reflectedLight.directDiffuse = diffuseWas + ( reflectedLight.directDiffuse - diffuseWas ) * own;
	reflectedLight.directSpecular = specularWas + ( reflectedLight.directSpecular - specularWas ) * shine;
	float d = dot( geometryNormal, directLight.direction );
	float w = pSkin * ${SKIN_WRAP.toFixed(2)};
	float through = max( 0.0, saturate( ( d + w ) / ( 1.0 + w ) ) - saturate( d ) );
	reflectedLight.directDiffuse += own * directLight.color * through * ${SKIN_THROUGH} * BRDF_Lambert( material.diffuseContribution );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Person
`;

function shade(s: Shader, part: 'body' | 'head', full: boolean, relief: boolean): void {
  s.vertexShader = s.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
#ifdef PERSON_COPIES
  attribute vec3 iSkin; attribute vec3 iHair; attribute vec3 iTop; attribute vec3 iBottom; attribute vec3 iShoes;
  varying vec3 tSkin; varying vec3 tHair; varying vec3 tTop; varying vec3 tBottom; varying vec3 tShoes;
#endif`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef PERSON_COPIES
  tSkin = iSkin; tHair = iHair; tTop = iTop; tBottom = iBottom; tShoes = iShoes;
#endif`,
    );
  let f = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${PARS}`)
    .replace('#include <map_fragment>', MAP[part])
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
	{
		float edge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
		reflectedLight.indirectDiffuse *= 1.0 + edge * ( ${CLOTH_EDGE.toFixed(2)} * ( pTop + pBottom ) + ${HAIR_EDGE.toFixed(2)} * pHair );
		// eyes get used to a room's light, and a face in it looks like skin to them: some of an amber
		// room's colour taken out of it
		vec3 litSkin = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
		vec3 plain = diffuseColor.rgb * dot( litSkin / max( diffuseColor.rgb, vec3( 0.001 ) ), vec3( 0.2126, 0.7152, 0.0722 ) );
		vec3 calm = mix( litSkin, plain * 1.08, ${SKIN_BALANCE.toFixed(2)} );
		// (and a fair face right under a lamp keeps its blood: it doesn't burn out to chalk)
		float much = max( 0.0, dot( calm, vec3( 0.2126, 0.7152, 0.0722 ) ) - 0.3 );
		calm *= mix( vec3( 1.0 ), vec3( 1.0, 0.9, 0.81 ), smoothstep( 0.0, 0.4, much ) ) / ( 1.0 + 1.1 * much );
		reflectedLight.indirectDiffuse += ( calm - litSkin ) * pSkin;
		if ( pEye > 0.01 ) {
			// as bright as white paper held beside the eye, so it goes down with the room's lamps
			vec3 back = reflect( - normalize( vViewPosition ), normal );
			float glint = smoothstep( 0.976, 0.99, dot( back, ${GLINT} ) );
			vec3 paper = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) / max( diffuseColor.rgb, vec3( 0.001 ) );
			reflectedLight.indirectSpecular *= 1.0 - 0.8 * pEye;
			reflectedLight.indirectDiffuse += min( paper, vec3( 2.5 ) ) * glint * pEye * 0.75;
		}
	}`,
    );
  if (full) f = f.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${WRAP}`);
  if (full && relief) {
    f = f
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\tpRelief = texture2D( normalMap, vNormalMapUv );\n\troughnessFactor = pRelief.b;')
      .replace('#include <normal_fragment_maps>', NORMAL + FACING);
  }
  s.fragmentShader = f;
}

/** Where each texel is on the body at rest (the mesh is stored in its bind pose), for patches that draw on it. */
function restVaryings(s: Shader): void {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying vec3 vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvRestN = normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying vec3 vRestN;');
}

export type PersonMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

/**
 * One group's material: `tints` for a character's own, or null for the stand-ins' (their geometry
 * carries the instance attributes in TINTS).
 */
export function personMaterial(part: 'body' | 'head', maps: PieceMaps, quality: Quality, tints: Tints | null, patches: Patch[] = []): PersonMaterial {
  const high = quality === 'high';
  const full = high || patches.some((p) => p.standard);
  const physical = patches.some((p) => p.physical);
  const m = full ? new (physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: maps.color, normalMap: maps.relief, metalness: 0, roughness: 0.75 }) : new THREE.MeshLambertMaterial({ map: maps.color });
  m.name = `person-${part}`;
  // (a collar or a hem is one sheet of cloth: its inside shows)
  if (part === 'body') m.side = THREE.DoubleSide;
  if (part === 'head') {
    // hair cut out strand by strand: with the scene multisampled, by how much of a pixel it covers
    m.alphaTest = high ? 0.35 : 0.5;
    m.alphaToCoverage = high;
    if (high) {
      // (how much a strand covers is for the coverage alone: left in the picture, the page behind the
      // canvas shone through along every strand and lash as a pale outline)
      m.blending = THREE.CustomBlending;
      m.blendSrc = THREE.OneFactor;
      m.blendDst = THREE.ZeroFactor;
      m.blendSrcAlpha = THREE.ZeroFactor;
      m.blendDstAlpha = THREE.OneFactor;
    }
  }
  // (copies read their colours per instance. A define of our own: three tells only the vertex shader
  // that a mesh is instanced, and the colours are used in the other one)
  if (!tints) m.defines = { ...m.defines, PERSON_COPIES: '' };
  for (const p of patches) p.setup?.(m);
  const rest = patches.some((p) => p.rest);
  m.onBeforeCompile = (shader) => {
    const s = shader as unknown as Shader;
    s.uniforms.uMask = { value: maps.mask };
    if (tints) for (const [key, name] of TINTS) s.uniforms[name] = { value: tints[key] };
    // (each patch replaces the same includes and puts its own after them, so the last one applied
    // comes first: the person's own shading goes on last)
    for (const p of patches) p.patch(s);
    if (rest) restVaryings(s);
    shade(s, part, full, maps.relief !== null);
  };
  const key = `person-${part}-${full ? 'full' : 'low'}${maps.relief ? '-relief' : ''}${rest ? '-rest' : ''}${patches.map((p) => `|${p.key}`).join('')}`;
  m.customProgramCacheKey = () => key;
  return m;
}
