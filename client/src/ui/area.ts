// The part of the screen the interface may use. #ui is inset by the safe area (ui/mobile.css): on
// an iPhone on its side that's 59 px off each end for the notch and 21 px off the bottom for the
// home bar. A `position: fixed` panel inside #ui is placed from #ui's edges, while pointers,
// getBoundingClientRect() and the camera all speak screen coordinates from the window's own corner.
// Code that puts a panel somewhere by numbers goes between the two with uiArea(), so a tip lands at
// the finger and a panel at the edge it was meant for. On a computer the two are the same.
//
// In the stylesheets: --screen-w and --screen-h (styles/theme.css) for 100vw and 100vh.

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

let host: HTMLElement | null = null;
let kept: Area | null = null;
let keptFor = '';
let keptAt = -Infinity;
/** Kept between reads for this long, ms: some callers ask every frame, and a read can force a layout. */
const KEEP_MS = 400;

/** #ui's box in screen coordinates: the window less the safe area. */
export function uiArea(): Area {
  const size = `${innerWidth},${innerHeight}`;
  const now = performance.now();
  if (kept && size === keptFor && now - keptAt < KEEP_MS) return kept;
  if (!host?.isConnected) host = document.getElementById('ui');
  const r = host?.getBoundingClientRect();
  keptFor = size;
  keptAt = now;
  if (!r || r.width < 2 || r.height < 2) kept = { left: 0, top: 0, right: innerWidth, bottom: innerHeight, width: innerWidth, height: innerHeight };
  else kept = { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  return kept;
}

/** A CSS `bottom` that puts a panel's foot at this height on the screen. */
export function bottomAt(y: number): number {
  return Math.round(uiArea().bottom - y);
}

/**
 * Put a tip that follows a pointer at this point of the screen, kept `gap` px inside the usable
 * part (its foot too, when `foot`).
 */
export function putTip(e: HTMLElement, w: number, h: number, left: number, top: number, foot = false, gap = 8): void {
  const a = uiArea();
  const x = Math.max(gap, Math.min(a.width - w - gap, left - a.left));
  const y = Math.max(gap, foot ? Math.min(a.height - h - gap, top - a.top) : top - a.top);
  e.style.left = `${x}px`;
  e.style.top = `${y}px`;
}

/**
 * The strips of the screen the safe area keeps the interface off, as screen rectangles (none on a
 * computer): the table's fit keeps the board out from under them as it does the controls.
 */
export function safeStrips(w = innerWidth, h = innerHeight): { left: number; top: number; right: number; bottom: number }[] {
  const a = uiArea();
  const out = [];
  if (a.left > 1) out.push({ left: 0, top: 0, right: a.left, bottom: h });
  if (a.right < w - 1) out.push({ left: a.right, top: 0, right: w, bottom: h });
  if (a.top > 1) out.push({ left: 0, top: 0, right: w, bottom: a.top });
  if (a.bottom < h - 1) out.push({ left: 0, top: a.bottom, right: w, bottom: h });
  return out;
}
