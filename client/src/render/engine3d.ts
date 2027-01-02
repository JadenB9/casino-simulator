// The one renderer, scene and camera the whole game draws with. The floor, every table view and
// the dev harness add to this scene; nothing creates a second WebGL context.

import * as THREE from 'three';
import { prefilter } from './prefilter.ts';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Labels } from './labels.ts';
import { framePass } from './matrices.ts';
import { followGraphicsPrefs } from './graphics.ts';
import { installGI } from './gi.ts';
import { installSoftShadows } from './softshadow.ts';

export type Quality = 'high' | 'low';

const QUALITY_KEY = 'casino.quality';

/**
 * Phones and tablets: a touch screen is the main pointer. They start on Low graphics, at up to two
 * device pixels per CSS pixel, and draw fewer when their frames run slow (world/bloom.ts PixelRatio).
 */
export function isMobile(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}

/**
 * The most device pixels per CSS pixel the renderer ever uses. A 3x phone's own would be more than
 * twice the pixels of two, for a difference you'd need a magnifying glass to see.
 */
export const MAX_PIXEL_RATIO = 2;

export function savedQuality(): Quality {
  try {
    const q = localStorage.getItem(QUALITY_KEY);
    if (q === 'high' || q === 'low') return q;
  } catch {
    /* storage blocked */
  }
  return isMobile() ? 'low' : 'high';
}

export function saveQuality(q: Quality): void {
  try {
    localStorage.setItem(QUALITY_KEY, q);
  } catch {
    /* storage blocked */
  }
}

export type FrameFn = (dt: number, time: number) => void;

/** Vertical field of view on a landscape or square screen, degrees. */
export const FOV = 55;

/**
 * A phone held upright would see a narrow slot of the room at 55 degrees (27 across). The view
 * opens up as the screen narrows, by the square root of the aspect so it never bulges at the
 * edges: 75 degrees tall (39 across) on a 390 x 844 phone. Landscape keeps 55.
 */
export function fovFor(aspect: number): number {
  if (!(aspect > 0) || aspect >= 1) return FOV;
  const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / Math.sqrt(aspect);
  return THREE.MathUtils.radToDeg(2 * Math.atan(half));
}

/** The battery saver's frame (ms): thirty a second, a little early so a 60 Hz screen draws every other one. */
const SAVER_MS = 1000 / 30 - 4;

/** The studio room's light panels, as a share of three's, and the environment's strength. */
const ENV_PANELS = 0.3;
const ENV_INTENSITY = 0.45;

/** How long the film is exposed: AgX keeps its middle greys a stop under where the scene has them. */
export const EXPOSURE = 1.5;

export class Engine3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly labels: Labels;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);
  readonly timer = new THREE.Timer();
  private frames = new Set<FrameFn>();
  private frameTimes: number[] = [];
  /**
   * Draw nothing (and run no frame callbacks) while set: behind a loading screen there is nothing
   * to see, and drawing a scene still being built compiles each new material's shaders on the spot,
   * holding up the build, where the floor's compileAsync would compile them all in parallel.
   */
  paused = false;

  /** The ceiling on the pixel ratio. */
  readonly maxPixelRatio = MAX_PIXEL_RATIO;

  /** Whether the scene is drawn into a picture that is then graded onto the canvas (world/bloom.ts sets it). */
  offscreen: () => boolean = () => false;
  private compileRT: THREE.WebGLRenderTarget | null = null;

  /** The battery saver (render/graphics.ts): the least time between two drawn frames (ms), 0 for every frame. */
  private minFrameMs = 0;
  /** When the last frame was drawn (the animation loop's clock, ms). */
  private drawnAt = -Infinity;

  /**
   * `antialias`: multisample the canvas itself (on High unless told otherwise). The floor passes
   * false: on High its bloom (world/bloom.ts) draws the scene into a multisampled target of its own
   * and puts only a full-screen picture on the canvas, so a multisampled canvas would be a second
   * copy of the frame four samples deep, doing nothing but costing memory and making every resize
   * (the pixel ratio stepping down) freeze the page.
   */
  constructor(canvas: HTMLCanvasElement, labelRoot: HTMLElement, readonly quality: Quality, opts: { antialias?: boolean } = {}) {
    const high = quality === 'high';
    // every lit material can read the casino's baked light (off until the floor loads it)
    installGI();
    installSoftShadows();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: opts.antialias ?? high, powerPreference: 'high-performance' });
    // (published, every shader has been through the tests: asking each one for its errors made the
    // page wait for the graphics process once a shader, a second in all while it loads)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // A shader drawn into a picture of ours is not the one drawn to the canvas (that one tone-maps
    // and encodes as well), and three compiles for whichever it is set to draw to.
    // (compileAsync goes through compile)
    const compile = this.renderer.compile.bind(this.renderer);
    this.renderer.compile = (scene, camera, target) => {
      const before = this.renderer.getRenderTarget();
      if (this.offscreen() && !before) this.renderer.setRenderTarget((this.compileRT ??= new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })));
      try {
        return compile(scene, camera, target);
      } finally {
        this.renderer.setRenderTarget(before);
      }
    };
    // Everything that sets the ratio later (the floor's adaptive step-down on High) goes through
    // the same ceiling, so a phone never renders at its full 3x.
    const setPixelRatio = this.renderer.setPixelRatio.bind(this.renderer);
    this.renderer.setPixelRatio = (value: number) => setPixelRatio(Math.min(value, this.maxPixelRatio));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high || isMobile() ? 2 : 1));
    // the film the game is shot on (world/bloom.ts develops it): bright light rolls off to white
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.shadowMap.enabled = false;
    const pmrem = prefilter(this.renderer);
    // three's studio room with its light panels dimmed: at full strength a chrome trim or a brass
    // foot ring catches a panel as a white-hot line that blooms like a light tube
    const room = new RoomEnvironment();
    room.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      if (m && m.emissiveIntensity > 1) m.emissiveIntensity *= ENV_PANELS;
    });
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = ENV_INTENSITY;
    this.scene.background = new THREE.Color('#0b0908');

    this.labels = new Labels({ element: labelRoot });
    this.timer.connect(document);
    addEventListener('resize', this.resize);
    this.resize();
    this.watchDpr();
    followGraphicsPrefs((p) => (this.minFrameMs = p.fps === 'saver' ? SAVER_MS : 0));
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }

  onFrame(fn: FrameFn): () => void {
    this.frames.add(fn);
    return () => this.frames.delete(fn);
  }

  /**
   * Hear the device pixel ratio change: the window dragged to a screen of another density, or
   * the browser zoomed (no resize event comes for either, and the canvas would keep its old
   * ratio, blurred or four times the pixels). The floor's adaptive ratio (world/bloom.ts) listens
   * to start over from the new ceiling.
   */
  onDpr(fn: (dpr: number) => void): () => void {
    this.dprs.add(fn);
    return () => this.dprs.delete(fn);
  }

  private readonly dprs = new Set<(dpr: number) => void>();
  private dprQuery: MediaQueryList | null = null;

  /** A media query that matches only the current ratio: it fires once, when the ratio changes. */
  private watchDpr(): void {
    if (typeof matchMedia !== 'function') return;
    this.dprQuery?.removeEventListener('change', this.dprChanged);
    this.dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    this.dprQuery.addEventListener('change', this.dprChanged);
  }

  private dprChanged = (): void => {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'high' || isMobile() ? 2 : 1));
    this.resize();
    for (const fn of this.dprs) fn(window.devicePixelRatio);
    this.watchDpr();
  };

  /** Recent average frame time in ms (for the quality probe and the stats overlay). */
  frameMs(): number {
    if (this.frameTimes.length === 0) return 16.7;
    return this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
  }

  private tick(t: number): void {
    // the battery saver skips this screen refresh altogether: the clock, the frame callbacks and
    // the draw wait for the next one, which then sees the whole time gone by
    if (this.minFrameMs > 0 && !this.paused && t - this.drawnAt < this.minFrameMs) return;
    this.drawnAt = t;
    this.timer.update(t);
    if (this.paused) return;
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.frameTimes.push(dt * 1000);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    for (const fn of this.frames) fn(dt, t / 1000);
    // hidden characters and far-off tables' models sit out the frame's matrix update (matrices.ts);
    // the labels go straight after, on the same matrices
    framePass(this.draw);
    this.labels.render(this.scene, this.camera);
  }

  private draw = (): void => this.renderer.render(this.scene, this.camera);

  private resize = (): void => {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.labels.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = fovFor(w / h);
    this.camera.updateProjectionMatrix();
  };
}
