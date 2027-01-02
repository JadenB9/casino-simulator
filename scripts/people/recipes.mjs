// Which avatars dress the game's people, and what each island of their textures is.
//
// Island numbers are the ones fbx.mjs islands() gives (biggest first); a body's lists say which of
// the Look's colours tints each. What isn't listed keeps the texture's own colours.

/** The bodies: one per outfit of the Look (`m-suit` ...), and the women's staff shirt and waistcoat. */
export const BODIES = {
  'm-suit': {
    from: 'Business_Male_03',
    top: [0, 3, 4, 9, 10, 20, 21, 23, 24, 25, 26, 27],
    bottom: [1, 2],
    shoes: [7, 8, 18, 19],
    skin: [5, 6],
    white: [11, 13, 14, 16, 17],
    paint: [{ islands: [12, 15, 22], color: '#4a1420', keep: 0.6 }],
  },
  'm-casual': {
    from: 'Male_Adult_08',
    top: [0, 3, 4, 7, 11, 12, 15, 16, 17, 18],
    bottom: [1, 2],
    shoes: [8, 9, 13, 14],
    skin: [5, 6],
    white: [10],
  },
  'm-hoodie': {
    from: 'Male_Adult_20',
    top: [0, 3, 4, 7, 12, 13, 14],
    bottom: [1, 2],
    shoes: [8, 9],
    soles: true,
    skin: [5, 6],
  },
  'm-punk': {
    from: 'Male_Adult_12',
    top: [0, 3, 4, 5, 13, 14],
    bottom: [1, 2],
    shoes: [9, 10],
    skin: [6, 7],
    // (his hands are dark with pale palms: the tone's own evened out, so a light skin's palms don't glow)
    even: 0.8,
  },
  'm-beach': {
    from: 'Sports_Male_04',
    top: [0, 15, 16],
    bottom: [5, 6],
    skin: [1, 2, 3, 4, 7, 8],
    shoes: [9, 10],
    soles: true,
  },
  'm-vest': {
    from: 'Business_Male_04',
    top: [2, 5, 6, 16, 17, 21],
    white: [3, 4, 11, 12, 13, 14, 15, 22, 23],
    bottom: [0, 1, 20, 24, 25],
    shoes: [9, 10, 18, 19],
    skin: [7, 8],
    bow: true,
  },
  'f-dress': {
    from: 'Female_Party_02',
    top: [0, 7, 8, 9, 10, 21, 22, 27, 46],
    skin: [1, 2, 3, 4, 5, 6, 11, 12],
    // the sandals' straps are drawn on the feet
    straps: [11, 12],
    shoes: [13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 47, 48],
  },
  'f-smart': {
    from: 'Business_Female_01',
    top: [2, 3, 4, 5, 6, 11, 12, 20, 21, 22, 23, 24, 25],
    bottom: [0, 1, 28, 29],
    white: [9, 10, 13, 16, 17, 32, 33, 36, 37, 42],
    skin: [7, 8, 18, 19, 34, 35, 45, 46, 47, 48],
    shoes: [14, 15, 26, 27, 30, 31, 38, 39, 40, 41, 43, 44, 49, 50, 51, 52, 53, 54, 55, 56],
  },
  'f-punk': {
    from: 'Female_Adult_04',
    top: [0, 5, 13, 14, 20, 21],
    bottom: [1, 2],
    shoes: [9, 10, 11, 12, 15, 16],
    skin: [3, 4, 17, 18, 19],
  },
  'f-vest': {
    from: 'Pilot_Female_01',
    white: [0, 5],
    drop: [10, 11],
    bottom: [1, 2],
    shoes: [6, 7, 8, 9],
    skin: [3, 4],
    waistcoat: 0,
    bow: true,
  },
};

/**
 * The heads. One named for an outfit is the players' face in it; the staff deal round them all.
 * `necklace`: one is painted on the neck, to take off; `drop`: islands to leave out
 * (`dropCards`: of the hair cards); `eyes`: one of face.mjs IRIS; `face`: how far that face goes into
 * the pose at rest there (atRest); `crown`: above this on the map it is all hair; `open`: the outline of what a fringe
 * and hanging hair leave of the face, on the map; `hoops`: how big her
 * earrings are (m); `neck`: how much thicker than it was scanned, to fill a collar.
 */
export const HEADS = {
  'm-suit': { from: 'Business_Male_03', eyes: 'blue' },
  'm-casual': { from: 'Male_Adult_08', eyes: 'green', face: { InnerEyebrow: 2.2, OuterEyebrow: 0.4 } },
  'm-hoodie': { from: 'Male_Adult_20', eyes: 'hazel' },
  'm-punk': { from: 'Male_Adult_09', eyes: 'dark', dropCards: [0, 6, 7, 9, 10] },
  'm-beach': { from: 'Sports_Male_04', eyes: 'grey' },
  'm-bald': { from: 'Business_Male_04', bald: true, eyes: 'brown' },
  'm-fade': { from: 'Business_Male_05', eyes: 'dark', neck: 1.05, face: { InnerEyebrow: 2.4, OuterEyebrow: 0.2 } },
  'm-crop': { from: 'Business_Male_02', eyes: 'dark', neck: 1.08 },
  'm-wave': { from: 'Business_Male_01', eyes: 'brown', neck: 1.12 },
  'm-beard': { from: 'Police_Male_07', eyes: 'green', face: { InnerEyebrow: 2.2, OuterEyebrow: 0.4 } },
  'f-dress': { from: 'Female_Party_02', eyes: 'dark', hoops: 0.11, face: { EyeBlinkTop: 2.2 } },
  'f-smart': { from: 'Business_Female_01', eyes: 'brown' },
  'f-punk': {
    from: 'Female_Adult_03',
    eyes: 'dark',
    necklace: true,
    open: [[0.37, 0.325], [0.395, 0.288], [0.418, 0.262], [0.45, 0.245], [0.5, 0.215], [0.56, 0.187], [0.595, 0.195], [0.606, 0.24], [0.615, 0.29], [0.634, 0.35], [0.65, 0.42], [0.69, 0.5], [0.8, 0.56], [1, 0.58], [1, 1], [0, 1], [0, 0.58], [0.12, 0.59], [0.35, 0.56], [0.375, 0.5], [0.34, 0.43], [0.315, 0.36]],
  },
  // (her lashes are mapped onto a lock of hair)
  'f-tail': { from: 'Business_Female_04', eyes: 'hazel', necklace: true, dropCards: [8, 9, 10, 11] },
  'f-long': { from: 'Female_Adult_08', eyes: 'hazel', necklace: true },
  'f-updo': { from: 'Female_Adult_11', eyes: 'dark' },
  'f-bob': {
    from: 'Business_Female_03',
    eyes: 'blue',
    open: [[0.345, 0.29], [0.385, 0.25], [0.45, 0.235], [0.52, 0.215], [0.6, 0.23], [0.645, 0.28], [0.67, 0.36], [0.7, 0.42], [0.73, 0.46], [0.73, 0.54], [1, 0.57], [1, 1], [0, 1], [0, 0.57], [0.29, 0.54], [0.28, 0.47], [0.27, 0.42], [0.32, 0.34]],
  },
};
