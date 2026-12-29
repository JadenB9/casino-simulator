// A canvas on an online game's board, sized in the page's design pixels and drawn at the screen's
// own: the page is scaled to fit its monitor (or a phone), so the backing store follows how big the
// canvas really comes out, up to twice its design size.

const LOOK_MS = 1_000;

export class BoardCanvas {
  readonly canvas = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  private scale = 0;
  private lookAt = 0;

  constructor(cls: string) {
    this.canvas.className = cls;
    this.g = this.canvas.getContext('2d')!;
  }

  /** Ready the canvas for a frame: cleared, in design pixels. False while it has no size. */
  begin(): boolean {
    const now = performance.now();
    if (now >= this.lookAt || this.w === 0) {
      this.lookAt = now + LOOK_MS;
      this.measure();
    }
    if (this.w === 0) return false;
    this.g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    this.g.clearRect(0, 0, this.w, this.h);
    return true;
  }

  private measure(): void {
    const w = this.canvas.offsetWidth;
    const h = this.canvas.offsetHeight;
    if (w === 0 || h === 0) return;
    const wide = this.canvas.getBoundingClientRect().width || w;
    const scale = Math.min(2, Math.max(0.75, (wide / w) * (window.devicePixelRatio || 1)));
    if (w === this.w && h === this.h && Math.abs(scale - this.scale) < 0.06) return;
    this.w = w;
    this.h = h;
    this.scale = scale;
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
  }
}
