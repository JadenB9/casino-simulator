// How the pictures painted in code (felts, chips, signs, slot reels, woods) are painted: once, on the
// processor, then handed to the graphics card as a texture.

/**
 * For `getContext('2d', ONCE)` on a canvas that is painted once and becomes a texture. Without it the
 * browser keeps each of the floor's three hundred on the graphics card, and fetching them back from
 * there one by one to upload them held the loading screen up for a second and more. Not for a picture
 * redrawn as you play (a meter, a screen).
 */
export const ONCE: CanvasRenderingContext2DSettings = { willReadFrequently: true };
