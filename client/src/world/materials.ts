// Every material the floor uses, by name, in a High and a Low version: scanned stone, wood, metal
// and leather, woven carpets and silk (carpet.ts). High uses MeshStandardMaterial where a surface
// shines (brass, marble, lacquer, silk, polished wood) with its scanned relief, and Lambert for the
// matte ones (carpet, plaster). Low is Lambert and Basic throughout, colour maps only. No surface
// has light painted on it: what lights them is the bake (light/). Lit signs, LED strips and lamps are Basic materials pushed past 1.0 so the bloom
// pass picks them up; on Low they just read as bright.
//
// Switching quality swaps each mesh's material for its counterpart; nothing is rebuilt.

import * as THREE from 'three';
import { SHEET } from './wall-art.ts';
import type { Quality } from '../render/engine3d.ts';
import { canvasTexture, drawAisle, drawCarpet, drawDamask, PALETTES } from './carpet.ts';
import { drawAcoustic, drawPanels, drawTiles } from './textures.ts';
import { drawBingoCarpet, drawLacquerCoffer, drawLandscape, drawSeigaiha, drawSlats, drawVendingFace } from './textures-themes.ts';
import { ONCE } from '../render/paint.ts';

/** The scanned maps (scripts/textures/build.py): what both qualities draw with, and the relief and
 * polish only High shows. */
const TEXTURES = {
  marbleTiles: 'marble-tiles',
  marbleBlack: 'marble-black',
  woodDark: 'wood-dark',
  woodPanel: 'wood-panel',
  velvet: 'velvet',
  parquet: 'parquet',
  concrete: 'concrete',
  rust: 'rust',
  /** 2.1: the Tin Yard's walls (same corrugations as `rust`). */
  tin: 'tin',
  planks: 'planks',
  ceilingTile: 'ceiling-tile',
  panelPaint: 'panel-paint',
} as const;
const DETAIL = {
  pile: 'carpet-normal',
  marbleTilesRough: 'marble-tiles-rough',
  woodPanelNormal: 'wood-panel-normal',
  parquetNormal: 'parquet-normal',
  parquetRough: 'parquet-rough',
  concreteNormal: 'concrete-normal',
  rustNormal: 'rust-normal',
  planksNormal: 'planks-normal',
  leatherNormal: 'leather-normal',
  plasterNormal: 'plaster-normal',
  ceilingTileNormal: 'ceiling-tile-normal',
} as const;

/** 2.1: the pictures on the walls, one sheet of them (wall-art.ts). */
export type Tex = Partial<Record<keyof typeof TEXTURES | keyof typeof DETAIL | 'wallArt', THREE.Texture>>;

export const TEXTURE_BASE = `${import.meta.env.BASE_URL}assets/textures/`;

async function load(names: Record<string, string>, srgb: boolean, anisotropy: number, out: Tex): Promise<void> {
  const loader = new THREE.TextureLoader();
  await Promise.all(
    Object.entries(names).map(async ([k, file]) => {
      try {
        // (the pictures' sheet grows, and where each one is in it is in the code: a browser's old copy
        // would hang pieces of the wrong ones)
        const t = await loader.loadAsync(`${TEXTURE_BASE}${file}.webp${k === 'wallArt' ? `?v=${SHEET.h}` : ''}`);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = anisotropy;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        out[k as keyof Tex] = t;
      } catch {
        /* keep the flat colour */
      }
    }),
  );
}

/** Load the floor's texture maps (`detail`: High's relief too). A missing map leaves that material on its flat colour. */
export async function loadTextures(anisotropy: number, detail = true): Promise<Tex> {
  const out: Tex = {};
  await Promise.all([load(TEXTURES, true, anisotropy, out), load({ wallArt: 'wall-art-low' }, true, anisotropy, out), detail ? load(DETAIL, false, anisotropy, out) : null]);
  return out;
}

/**
 * The pictures on the walls at their full size, on High: half a megabyte nobody has to wait for at the
 * doors, so it comes once the floor is up and takes the small sheet's place in the same texture.
 */
export async function sharpenPictures(tex: Tex, anisotropy: number, ready: (t: THREE.Texture) => void): Promise<void> {
  const small = tex.wallArt;
  if (!small || small.userData.full) return;
  const got: Tex = {};
  await load({ wallArt: 'wall-art' }, true, anisotropy, got);
  if (!got.wallArt || small.userData.full || tex.wallArt !== small) return;
  small.dispose();
  small.image = got.wallArt.image as TexImageSource;
  small.userData.full = true;
  small.needsUpdate = true;
  ready(small);
}

/** High's relief, for a floor that opened on Low. */
export async function loadDetail(tex: Tex, anisotropy: number): Promise<boolean> {
  if (tex.pile) return false;
  await load(DETAIL, false, anisotropy, tex);
  return true;
}

type Make = (q: Quality) => THREE.Material;

/** A colour pushed into HDR so it blooms (and still reads bright without bloom). */
export function hdr(hex: string, k: number): THREE.Color {
  return new THREE.Color(hex).multiplyScalar(k);
}

export class Mats {
  private makers = new Map<string, Make>();
  private made = new Map<string, Partial<Record<Quality, THREE.Material>>>();
  private owner = new Map<THREE.Material, string>();
  readonly textures: Tex;
  readonly canvases: THREE.Texture[] = [];

  constructor(
    public quality: Quality,
    tex: Tex,
    private anisotropy: number,
  ) {
    this.textures = tex;
    this.define();
  }

  /** The material called `name` at the current quality. */
  get(name: string): THREE.Material {
    let per = this.made.get(name);
    if (!per) {
      per = {};
      this.made.set(name, per);
    }
    let m = per[this.quality];
    if (!m) {
      const make = this.makers.get(name);
      if (!make) throw new Error(`no material "${name}"`);
      m = make(this.quality);
      m.name = name;
      per[this.quality] = m;
      this.owner.set(m, name);
    }
    return m;
  }

  /** Register an extra material (signs, LED colours) built by other parts of the world. */
  define1(name: string, make: Make): void {
    if (!this.makers.has(name)) this.makers.set(name, make);
  }

  /** Switch every mesh under `root` that uses one of these materials to the other quality. */
  swap(root: THREE.Object3D, q: Quality): void {
    if (q === this.quality) return;
    this.quality = q;
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const name = this.owner.get(mesh.material as THREE.Material);
      if (name) mesh.material = this.get(name);
    });
  }

  /** Make High's materials again, its relief maps having arrived after the floor opened on Low. */
  remake(root: THREE.Object3D): void {
    const old: THREE.Material[] = [];
    for (const per of this.made.values()) {
      if (per.high) old.push(per.high);
      delete per.high;
    }
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const name = mesh.isMesh && this.owner.get(mesh.material as THREE.Material);
      if (name) mesh.material = this.get(name);
    });
    for (const m of old) m.dispose();
  }

  dispose(): void {
    for (const per of this.made.values()) for (const m of Object.values(per)) m?.dispose();
    for (const t of this.canvases) t.dispose();
    for (const t of Object.values(this.textures)) t?.dispose();
  }

  private canvasTex(c: HTMLCanvasElement): THREE.CanvasTexture {
    const t = canvasTexture(c, this.anisotropy);
    this.canvases.push(t);
    return t;
  }

  /** A map repeated `k` times for each repeat of the surface's own (a carpet's pile under its pattern). */
  private every(t: THREE.Texture | undefined, k: number): THREE.Texture | null {
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(k, k);
    this.canvases.push(c);
    return c;
  }

  private define(): void {
    const t = this.textures;
    const hi = (q: Quality) => q === 'high';
    const lambert = (p: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(p);
    const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
    // v8: High's finishes that a plain standard material can't show: a lacquered clear coat over
    // the wood, the sheen velvet catches along its folds and edges
    const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p);
    const v2 = (k: number) => new THREE.Vector2(k, k);
    const set = (name: string, make: Make) => this.makers.set(name, make);
    // canvases drawn once, when a room first asks, shared by both qualities
    const lazy = (draw: () => HTMLCanvasElement) => {
      let tex: THREE.Texture | null = null;
      return () => (tex ??= this.canvasTex(draw()));
    };
    const size = this.quality === 'high' ? 2048 : 1024;
    const small = size / 2;

    // --- carpets: the woven pattern, over a scanned pile (about half a metre of it to a repeat)
    const carpet = (name: string, draw: () => HTMLCanvasElement, pile = 6) => {
      const map = lazy(draw);
      set(name, (q) => lambert({ map: map(), normalMap: hi(q) ? this.every(t.pile, pile) : null, normalScale: v2(0.9) }));
    };
    carpet('carpet', () => drawCarpet(size, PALETTES.floor, 7));
    carpet('carpet-poker', () => drawCarpet(small, PALETTES.poker, 11), 5);
    carpet('carpet-aisle', () => drawAisle(512, 3), 3);
    carpet('carpet-slots', () => drawCarpet(size, PALETTES.slots, 13));
    carpet('carpet-salon', () => drawCarpet(small, PALETTES.salon, 17), 5);
    carpet('carpet-lounge', () => drawCarpet(small, PALETTES.lounge, 19), 5);
    carpet('carpet-online', () => drawTiles(512, 23), 4);
    carpet('carpet-parlour', () => drawCarpet(small, PALETTES.parlour, 67), 5);
    carpet('carpet-jade', () => drawCarpet(small, PALETTES.jade, 71), 5);
    carpet('carpet-bingo', () => drawBingoCarpet(small, 83), 5);

    // --- walls: silk damask, one weave in each room's colour, its motif a satin on a matt ground
    let silk: { colour: THREE.Texture; rough: THREE.Texture } | null = null;
    const damask = () => {
      if (!silk) {
        const d = drawDamask(small);
        silk = { colour: this.canvasTex(d.colour), rough: this.canvasTex(d.rough) };
        silk.rough.colorSpace = THREE.NoColorSpace;
      }
      return silk;
    };
    for (const [name, color] of Object.entries(SILKS))
      set(name, (q) => (hi(q) ? std({ map: damask().colour, roughnessMap: damask().rough, roughness: 1, color }) : lambert({ map: damask().colour, color })));
    const acousticTex = lazy(() => drawAcoustic(256, 43));
    const panelTex = lazy(() => drawPanels(256, 47));
    const waveTex = lazy(() => drawSeigaiha(512, 79));
    const slatTex = lazy(() => drawSlats(512, 89));
    set('wall-dark', () => lambert({ map: acousticTex(), color: '#ffffff' }));
    set('wall-cream', () => lambert({ map: panelTex() }));
    set('wall-parlour', (q) => (hi(q) ? std({ map: waveTex(), roughness: 0.6 }) : lambert({ map: waveTex() })));
    set('wall-bingo', (q) => (hi(q) ? std({ map: slatTex(), roughness: 0.55 }) : lambert({ map: slatTex() })));
    // the panelling under the chair rail: polished walnut, or painted in the room's own colour (2.1:
    // the same orange wood ran through every room, the blue one and the green one too)
    const panels = (name: string, map: 'woodPanel' | 'panelPaint', color: string, roughness: number, plain: string) =>
      set(name, (q) =>
        hi(q)
          ? std({ map: t[map] ?? null, color: t[map] ? color : plain, normalMap: t.woodPanelNormal ?? null, roughness })
          : lambert({ map: t[map] ?? null, color: t[map] ? color : plain }),
      );
    panels('wainscot', 'woodPanel', '#ffffff', 0.42, '#5a3a28');
    panels('wainscot-dark', 'woodPanel', '#a88a7c', 0.36, '#3a2418');
    for (const [name, color] of Object.entries(PAINTS)) panels(name, 'panelPaint', color, 0.3, color);

    // --- hard floors
    const marble = (color: string) => (q: Quality) =>
      hi(q)
        ? // polished: a waxed stone gives back more of the room than bare stone would
          phys({ map: t.marbleTiles ?? null, color, roughnessMap: t.marbleTilesRough ?? null, roughness: t.marbleTilesRough ? 0.75 : 0.15, ior: 1.9 })
        : lambert({ map: t.marbleTiles ?? null, color });
    set('marble-floor', marble('#d9d1c6'));
    set('marble-light', marble('#f6f2ea'));
    set('marble-black', (q) =>
      hi(q) ? std({ map: t.marbleBlack ?? null, color: t.marbleBlack ? '#ffffff' : '#141213', roughness: 0.12 }) : lambert({ map: t.marbleBlack ?? null, color: t.marbleBlack ? '#ffffff' : '#141213' }),
    );
    set('floor-wood', (q) =>
      hi(q)
        ? std({ map: t.parquet ?? null, color: t.parquet ? '#ffffff' : '#6e4a31', normalMap: t.parquetNormal ?? null, normalScale: v2(0.5), roughness: 0.36 })
        : lambert({ map: t.parquet ?? null, color: t.parquet ? '#ffffff' : '#6e4a31' }),
    );
    set('concrete', (q) =>
      hi(q)
        ? std({ map: t.concrete ?? null, color: t.concrete ? '#ffffff' : '#6f6a64', normalMap: t.concreteNormal ?? null, normalScale: v2(0.6), roughness: 0.62 })
        : lambert({ map: t.concrete ?? null, color: t.concrete ? '#ffffff' : '#6f6a64' }),
    );
    set('planks', (q) => lambert({ map: t.planks ?? null, color: t.planks ? '#d8c4b0' : '#5a4a3a', normalMap: hi(q) ? t.planksNormal ?? null : null }));
    // the earth in the planters, under the palms and plants
    set('soil', () => lambert({ map: t.concrete ?? null, color: '#6a4830' }));
    // the yard's sheeting
    const sheet = (map: THREE.Texture | undefined, color: string, metalness: number) => (q: Quality) =>
      hi(q)
        ? std({ map: map ?? null, color, normalMap: t.rustNormal ?? null, metalness, roughness: 0.66 })
        : lambert({ map: map ?? null, color });
    set('corrugated', sheet(t.tin, '#e4e0d8', 0.25));
    set('rust', sheet(t.rust, '#f0dccb', 0.4));

    // --- ceilings: plaster, so a lamp's light comes back off them
    const cofferTex = lazy(() => drawCoffer(512));
    const ceilTex = lazy(() => drawCeiling(512));
    const cofferRedTex = lazy(() => drawLacquerCoffer(256));
    const plaster = (color: string, map: (() => THREE.Texture) | null = null) => (q: Quality) =>
      lambert({ color, map: map?.() ?? null, normalMap: hi(q) ? this.every(t.plasterNormal, 2) : null, normalScale: v2(0.12) });
    set('ceiling', plaster('#ffffff', ceilTex));
    set('ceiling-pit', () => lambert({ map: cofferTex() }));
    set('fascia', plaster('#c9b799'));
    set('ceiling-light', plaster('#ddd2bf'));
    set('ceiling-parlour', plaster('#d8d0d4'));
    set('ceiling-dark', () => lambert({ color: '#26262c' }));
    set('ceiling-jade', (q) => (hi(q) ? std({ map: cofferRedTex(), color: '#ffffff', roughness: 0.35 }) : lambert({ map: cofferRedTex() })));
    // mineral-fibre tiles, 60 cm (six to a repeat of the scan, over the ceilings' 2.4 m)
    set('ceiling-bingo', (q) => lambert({ map: this.every(t.ceilingTile, 2 / 3), color: '#e2dccf', normalMap: hi(q) ? this.every(t.ceilingTileNormal, 2 / 3) : null }));

    // --- wood
    set('wood', (q) =>
      hi(q)
        ? phys({ map: t.woodDark ?? null, color: t.woodDark ? '#d8c8bc' : '#4a2616', roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.14 })
        : lambert({ map: t.woodDark ?? null, color: t.woodDark ? '#d8c8bc' : '#4a2616' }),
    );
    set('beam', (q) => (hi(q) ? std({ map: t.woodDark ?? null, color: '#b8a498', roughness: 0.46 }) : lambert({ map: t.woodDark ?? null, color: '#b8a498' })));

    // --- metal
    // brass set flush into a floor (the runners' edging, the lobby's compass rose): rough and dull,
    // so looking along it toward the lights it reads as an inlay, never as a strip of light
    set('brass-inlay', (q) => (hi(q) ? std({ color: '#a5824a', metalness: 0.85, roughness: 0.5 }) : lambert({ color: '#8a6a30', emissive: '#1e1405' })));
    set('brass', (q) => (hi(q) ? std({ color: '#cda763', metalness: 1, roughness: 0.3 }) : lambert({ color: '#9c7632', emissive: '#2b1c07' })));
    set('cage', (q) => (hi(q) ? std({ color: '#c09a56', metalness: 1, roughness: 0.32 }) : lambert({ color: '#8c6a2c', emissive: '#1e1405' })));
    set('lacquer-gold', (q) => (hi(q) ? std({ color: '#c49a50', metalness: 0.95, roughness: 0.36 }) : lambert({ color: '#8c6424', emissive: '#241806' })));
    set('chrome', (q) => (hi(q) ? std({ color: '#d5d7db', metalness: 1, roughness: 0.14 }) : lambert({ color: '#8e8f96', emissive: '#1a1a1c' })));
    set('steel', (q) => (hi(q) ? std({ color: '#5a5d62', metalness: 0.85, roughness: 0.42 }) : lambert({ color: '#34363a' })));
    // (High mirrors the room as captured, which is soft: with a palm in the way that alone is a dark
    // green board, so the room's lamps out of focus lie over it)
    set('mirror', (q) => (hi(q) ? std({ color: '#a8a4a2', metalness: 1, roughness: 0.03, emissive: '#ffffff', emissiveMap: dimRoom(), emissiveIntensity: 0.8 }) : new THREE.MeshBasicMaterial({ map: dimRoom() })));

    // --- lacquer, enamel, stone, glass
    set('lacquer', (q) => (hi(q) ? std({ color: '#161211', roughness: 0.16 }) : lambert({ color: '#161211' })));
    set('lacquer-red', (q) => (hi(q) ? std({ color: '#6e1a1e', roughness: 0.18 }) : lambert({ color: '#5e161a' })));
    set('banker-green', (q) => (hi(q) ? std({ color: '#1d3a2c', roughness: 0.35 }) : lambert({ color: '#1d3a2c' })));
    set('enamel', (q) => (hi(q) ? std({ color: '#e0dbd0', roughness: 0.3 }) : lambert({ color: '#d8d4cc' })));
    set('porcelain', (q) => (hi(q) ? std({ color: '#e8eaec', roughness: 0.14 }) : lambert({ color: '#e0e4ea' })));
    set('jade', (q) => (hi(q) ? std({ color: '#4c9377', roughness: 0.2 }) : lambert({ color: '#2e8a6a' })));
    set('glass', (q) =>
      hi(q)
        ? std({ color: '#b8c8c8', metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false })
        : new THREE.MeshBasicMaterial({ color: '#8a9a9a', transparent: true, opacity: 0.12, depthWrite: false }),
    );

    // --- cloth and leather
    set('velvet', (q) =>
      hi(q)
        ? phys({ map: t.velvet ?? null, color: t.velvet ? '#a8484f' : '#7a1020', roughness: 0.82, sheen: 1, sheenRoughness: 0.4, sheenColor: '#c0606c' })
        : lambert({ map: t.velvet ?? null, color: t.velvet ? '#a8484f' : '#7a1020' }),
    );
    set('velvet-green', (q) => (hi(q) ? phys({ color: '#2a5642', roughness: 0.82, sheen: 1, sheenRoughness: 0.4, sheenColor: '#6a9a80' }) : lambert({ color: '#2a5642' })));
    set('fabric', () => lambert({ color: '#38322c' }));
    set('silk-red', () => lambert({ color: '#a82a26', emissive: '#4a0c08', side: THREE.DoubleSide }));
    const hide = (name: string, color: string, roughness: number, coat: number) =>
      set(name, (q) => {
        const m = hi(q)
          ? phys({ color, normalMap: t.leatherNormal ?? null, normalScale: v2(0.55), roughness, clearcoat: coat, clearcoatRoughness: 0.4 })
          : lambert({ color });
        // (metres to a repeat of the grain, where the batch lays it)
        m.userData.uv = 0.45;
        return m;
      });
    // leather: a soft waxed gloss over its grain
    hide('leather', '#3d221a', 0.54, 0.25);
    hide('vinyl', '#7c2a2e', 0.46, 0.2);

    // --- lamps, lit faces, pictures
    const cansTex = lazy(() => drawVendingFace(256, 320, 101));
    const paintingTex = lazy(() => drawLandscape(512, 103));
    const basic = (p: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial(p);
    set('vending-face', () => basic({ map: cansTex(), color: hdr('#ffffff', 1.1) }));
    set('painting', () => lambert({ map: paintingTex(), emissive: '#1a1206' }));
    // the pictures on the walls, behind glass (dressing.ts); without their sheet, plain card
    set('wall-art', (q) =>
      hi(q)
        ? std({ map: t.wallArt ?? null, color: t.wallArt ? '#ffffff' : '#6a5a48', roughness: 0.34 })
        : lambert({ map: t.wallArt ?? null, color: t.wallArt ? '#ffffff' : '#6a5a48' }),
    );
    set('shade-green', (q) => (hi(q) ? std({ color: '#0f5a3c', emissive: '#0c3a26', roughness: 0.25, side: THREE.DoubleSide }) : lambert({ color: '#1a5c42', emissive: '#0c3a26', side: THREE.DoubleSide })));
    set('case-light', () => basic({ color: hdr('#fff2dc', 2.0) }));
    set('fire', () => basic({ color: hdr('#ff8a2a', 3.0) }));
    set('shade', () => lambert({ color: '#e8d2a8', emissive: '#6a4a22', side: THREE.DoubleSide }));
    set('glow-warm', () => basic({ color: hdr('#ffd39a', 2.6) }));
    set('glow-soft', () => basic({ color: hdr('#ffc98a', 1.25) }));
    set('glow-bulb', () => basic({ color: hdr('#fff0d0', 1.12) }));
    set('glow-shelf', () => basic({ color: hdr('#ffb266', 2.2) }));
    const clamped = (draw: () => HTMLCanvasElement) => {
      const tex = lazy(draw);
      return () => {
        const c = tex();
        c.wrapS = c.wrapT = THREE.ClampToEdgeWrapping;
        return c;
      };
    };
    const poolTex = clamped(() => drawRadial(128, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]));
    const blobTex = clamped(() => drawRadial(64, [[0, 'rgba(0,0,0,0.62)'], [0.55, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']]));
    set('pool', () => basic({ map: poolTex(), color: new THREE.Color('#ffb46a').multiplyScalar(0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    set('blob', () => basic({ map: blobTex(), transparent: true, depthWrite: false }));
  }
}

/** Each room's silk: what the damask is dyed. */
const SILKS: Record<string, string> = {
  /** The pit: charcoal, so the red carpet and the tables are what's red in it. */
  wall: '#4f474a',
  /** The slots hall: aubergine, under the machines' own light. */
  'wall-slots': '#5d3f6c',
  /** The lobby: warm ivory. */
  'wall-lobby': '#e0cfae',
  /** The cashier: a banker's sage. */
  'wall-bank': '#8c9c80',
  'wall-navy': '#4a5f86',
  'wall-salon': '#4b7a64',
  /** The bar: petrol, against its amber wood. */
  'wall-bar': '#3d6470',
  /** The lounge: a library's green-black, behind the books and the fire. */
  'wall-library': '#4d5a4a',
  'wall-crimson': '#94393a',
};

/** Painted panelling, by room. */
const PAINTS: Record<string, string> = {
  'wainscot-ivory': '#d8cbb2',
  'wainscot-black': '#26211f',
  'wainscot-navy': '#17223a',
  'wainscot-green': '#16271f',
  'wainscot-plum': '#33233f',
  'wainscot-mint': '#7f9a8c',
};

/**
 * What a mirror shows on Low, where nothing is reflected, and a part of what it shows on High: a
 * lit room out of focus (its ceiling, a row of lamps, the dark of the floor), so it reads as glass
 * and not as a grey board.
 */
function dimRoom(): THREE.DataTexture {
  const [w, h] = [48, 48];
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = [(x + 0.5) / w, (y + 0.5) / h];
      const ceiling = THREE.MathUtils.smoothstep(v, 0.5, 1);
      const wall = Math.exp(-(((v - 0.48) / 0.16) ** 2));
      let lamps = 0;
      for (const [lx, ly, r] of [[0.16, 0.7, 0.07], [0.42, 0.66, 0.05], [0.63, 0.68, 0.06], [0.88, 0.72, 0.08]] as const) lamps += Math.exp(-((u - lx) ** 2 + (v - ly) ** 2) / (r * r));
      const sheen = 0.06 * Math.max(0, 1 - Math.abs(u + v * 0.6 - 0.85) * 5);
      const k = 0.1 + 0.2 * ceiling + 0.1 * wall + 0.42 * Math.min(1, lamps) + sheen;
      px.set([k * 268, k * 238, k * 204, 255].map((c) => Math.min(255, Math.round(c))), (y * w + x) * 4);
    }
  }
  const t = new THREE.DataTexture(px, w, h);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** One coffer, seen from below: ivory plaster stepping up to a gilt rosette. (Its light is the bake's.) */
function drawCoffer(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', ONCE)!;
  const rect = (inset: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(size * inset, size * inset, size * (1 - 2 * inset), size * (1 - 2 * inset));
  };
  // steps: a shade under each, a gilt bead on the inner one
  rect(0, '#a8977b');
  rect(0.07, '#8d7c62');
  rect(0.078, '#c4b394');
  rect(0.135, '#93743f');
  rect(0.147, '#c6b596');
  rect(0.155, '#d0c0a3');
  ctx.translate(size / 2, size / 2);
  for (const [n, len, wid, col] of [[8, 0.2, 0.05, '#7d6538'], [8, 0.185, 0.038, '#b0905a'], [8, 0.12, 0.034, '#8c7040'], [8, 0.105, 0.024, '#c4a56c']] as const) {
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate(((i + (len < 0.15 ? 0.5 : 0)) * Math.PI * 2) / n);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * wid, size * len * 0.3, size * wid * 1.1, size * len * 0.8, 0, size * len);
      ctx.bezierCurveTo(-size * wid * 1.1, size * len * 0.8, -size * wid, size * len * 0.3, 0, 0);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#d2b67c';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.028, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** Low ceilings: ivory plaster panels, a shadow gap and a thin gilt line round each (two 1.2 m panels a side). */
function drawCeiling(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', ONCE)!;
  const h = size / 2;
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    ctx.fillStyle = '#4f4333';
    ctx.fillRect(i * h, j * h, h, h);
    ctx.fillStyle = (i + j) % 2 ? '#bfae90' : '#c4b395';
    ctx.fillRect(i * h + 1.5, j * h + 1.5, h - 3, h - 3);
    ctx.strokeStyle = '#9a7d4c';
    ctx.lineWidth = size * 0.005;
    ctx.strokeRect((i + 0.055) * h, (j + 0.055) * h, h * 0.89, h * 0.89);
  }
  return c;
}

function drawRadial(size: number, stops: [number, string][]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', ONCE)!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [k, col] of stops) g.addColorStop(k, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}
