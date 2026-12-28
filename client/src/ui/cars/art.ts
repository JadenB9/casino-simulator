// The valet's pictures: every car photographed from its own model (scripts/car-pictures.mjs), cut
// out with its shadow, so it stands on whatever the card is.

/** A car's picture, `w` x `h` CSS pixels (the CSS size comes from `cls`). */
export function carPicture(id: string, w = 200, h = 100, cls = 'vl-art'): HTMLImageElement {
  const img = document.createElement('img');
  img.className = cls;
  img.alt = '';
  img.width = w;
  img.height = h;
  img.decoding = 'async';
  img.loading = 'lazy';
  img.draggable = false;
  img.src = `${import.meta.env.BASE_URL}assets/cars/${id}.webp`;
  return img;
}
