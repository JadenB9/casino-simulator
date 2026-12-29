// A blurred stroke or fill on a 2D canvas. Safari's canvas has no `filter`; there it is the shadow of
// the same thing drawn off the canvas's edge, which the browser blurs itself.

let has: boolean | null = null;

function filters(g: CanvasRenderingContext2D): boolean {
  if (has !== null) return has;
  if (!('filter' in CanvasRenderingContext2D.prototype)) return (has = false);
  const was = g.filter;
  g.filter = 'blur(1px)';
  has = g.filter === 'blur(1px)';
  g.filter = was;
  return has;
}

/** Run `draw` (strokes and fills, all in `colour`) blurred by `px` pixels of the canvas. */
export function blurred(g: CanvasRenderingContext2D, px: number, colour: string, draw: () => void): void {
  g.save();
  if (filters(g)) {
    g.filter = `blur(${px}px)`;
    g.fillStyle = g.strokeStyle = colour;
  } else {
    // (a shadow's offset is in the canvas's own pixels whatever the transform, so the shift goes on the outside)
    const off = g.canvas.width * 2;
    const m = g.getTransform();
    g.setTransform(m.a, m.b, m.c, m.d, m.e - off, m.f);
    g.shadowOffsetX = off;
    g.shadowBlur = px * 2;
    g.shadowColor = colour;
    g.fillStyle = g.strokeStyle = '#000';
  }
  draw();
  g.restore();
}
