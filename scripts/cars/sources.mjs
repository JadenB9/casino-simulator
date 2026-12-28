// Which model each car is made from, and how (scripts/assets-cars.mjs reads this). All of them are
// CC BY 4.0: who made each and where it is are in docs/CREDITS.md, by the ids here. Badges, number plates and makers' marks come off, and
// the paint, leather and wheels are the casino's own: no car here is offered as a real make.
//
// `sink` sets a material back (metres) where the source laid it in another's plane; `split` cuts a
// material up; `shape` changes the model before it's sorted, `extra` adds pieces of our own.
//
// A car's `map` sorts its source's materials, first match wins (then KINDS): [name, kind, colour].
//   paint    the car's colour, clear coated     accent  a painted part of a fixed colour
//   metal    chrome, polished alloy             satin   steel, cast alloy
//   trim     rubber, plastic, anything matt     leather hide, polished wood
//   window   glass you see through              glass   dark glass you don't
//   lens     a lamp with its picture            lamp    a lamp that's only a colour
//   skin     anything with its picture          plate   a number plate (the house's own)
//   gloss    black lacquer                      gold    gold leaf
//   drop     left out

import { cut, cylinder, tube } from './shapes.mjs';

/** What the sources' common material names are. */
export const KINDS = [
  [/number ?plate|^plate$/i, 'plate'],
  [/badge|logo/i, 'drop'],
  [/glass_clean|^glass$/i, 'window'],
  [/light_glass|headlights?$|_lights$|lights_glass/i, 'lens'],
  [/^(void|black|plastic)$/i, 'trim', '#121315'],
  [/^chrome$/i, 'metal', '#dfe2e6'],
];

/** Left out of the light cars: what you only see through a window. */
export const INSIDE = /interior|fabric|leather|seat|carpet|wood|brakes|stich/i;

const STRETCH = 1.3;

const gourami = {
  from: 'bf29aca0',
  turn: 180,
  length: 5.4,
  width: 2.0,
  drop: /Background|^Floor/,
  tyre: /^Tire$/,
  map: [
    [/^Paint$/, 'paint'],
    [/^Mesh$/, 'trim', '#1c1d20'],
    [/^LightGlass$/, 'window'],
    [/^material$/, 'lamp', '#fff6e6'],
    [/^Glass$/, 'glass'],
    [/^RearLightInner$/, 'lamp', '#4a0606'],
    [/^RearLED$/, 'lamp', '#c81414'],
    [/^IndicatorLED$/, 'lamp', '#c86a10'],
    [/^GlossBlack$/, 'gloss', '#08090b'],
    [/^MatteBlack$/, 'trim', '#0c0c0e'],
    [/^Tire$/, 'trim', '#17181a'],
    [/^BrakeDisc$/, 'satin', '#8d9095'],
    [/^(SilverWheel|BlackWheel)$/, 'metal', '#c3c6cb'],
    [/^Caliper$/, 'trim', '#2a2b2e'],
  ],
};

const selva = {
  from: 'e426a6e5',
  length: 4.6,
  tyre: /^tyre/,
  sink: [[/^glass$/, -0.003]],
  wheel: 2,
  tris: 42000,
  wheelTris: 2600,
  still: /leather/,
  drop: /Bugatti/,
  map: [
    [/^paint$/, 'paint'],
    [/^plastic_black$/, 'trim', '#141518'],
    [/^black_black$/, 'trim', '#060607'],
    [/^metal$/, 'satin', '#8b8f96'],
    [/^black_gloss$/, 'gloss', '#07080a'],
    [/^emission_white$/, 'lamp', '#f4f8ff'],
    [/^emission_red$/, 'lamp', '#e01616'],
    [/^brake_disk$/, 'satin', '#6d7075'],
    [/^tyre/, 'trim', '#151618'],
    [/^leather$/, 'leather', '#5b1a1a'],
    [/^stich$/, 'trim', '#b01818'],
  ],
};

export const CARS = {
  'halden-roadster': {
    from: 'f1aaf6d0',
    length: 3.95,
    tyre: /^acmat_4$/,
    sink: [[/^acmat_6$/, 0.006]],
    map: [
      [/^acmat_18$/, 'paint'],
      [/^acmat_(1|0|3|14)$/, 'metal', '#d9dce0'],
      [/^acmat_5$/, 'satin', '#55585d'],
      [/^acmat_11$/, 'leather', '#7c4a28'],
      [/^acmat_7$/, 'leather', '#5a3217'],
      [/^acmat_(12|6|17)$/, 'trim', '#0f1012'],
      [/^acmat_4$/, 'trim', '#17181a'],
      [/^acmat_2$/, 'window'],
      [/^acmat_15$/, 'lens'],
      [/^acmat_16$/, 'lamp', '#a01212'],
    ],
  },
  'brenner-rally': {
    from: 'd78bdfc3',
    turn: 90,
    length: 4.05,
    tyre: /^Material_679$/,
    map: [
      [/^body$/, 'paint'],
      [/^body_secondary$/, 'accent', '#1d4fbf'],
      [/^Material_691$/, 'accent', '#d9b04a'],
      [/^Material_1309$/, 'lens'],
    ],
    // four lamps on a bar over the windscreen
    extra(b) {
      const y = b.box.b[1] - 0.09;
      for (const x of [-0.42, -0.15, 0.15, 0.42]) {
        b.add('trim', '#111214', cylinder([x, y + 0.02, 0.36], [0, 0, 1], 0.095, 0.1, 20));
        b.add('lamp', '#fff3dc', cylinder([x, y + 0.02, 0.415], [0, 0, 1], 0.083, 0.012, 20));
      }
      b.add('trim', '#111214', tube([[-0.55, y - 0.1, 0.32], [-0.52, y - 0.02, 0.32], [0.52, y - 0.02, 0.32], [0.55, y - 0.1, 0.32]], 0.016, 8));
    },
  },
  'stallard-440': {
    from: '955edc73',
    length: 4.95,
    tyre: /^RIMMUSCLE/,
    map: [[/^body$/, 'paint']],
    // twin stripes, nose to tail, over the bonnet, the roof and the boot
    split: (g, which) => (which === 'body' && g.name === 'body' ? cut.stripes(g, [[0.07, 0.3]], '#eef0f2', (n) => n[1] > 0.3 || Math.abs(n[2]) > 0.8) : [[g, null]]),
  },
  'solenne-cabriolet': {
    from: 'd85e6f53',
    length: 4.15,
    tyre: /^lambert4SG$/,
    tris: 30000,
    wheelTris: 2200,
    map: [
      [/^blinn1SG$/, 'paint'],
      [/^blinn[23]SG$/, 'metal', '#dfe2e6'],
      [/^(blinn5SG|lambert9SG)$/, 'leather', '#8f1c1c'],
      [/^blinn6SG$/, 'leather', '#6e1414'],
      [/^lambert8SG$/, 'trim', '#141416'],
      [/^lambert6SG$/, 'trim', '#0d0d0f'],
      [/^lambert4SG$/, 'trim', '#17181a'],
      [/^lambert5SG$/, 'metal', '#a9adb3'],
      [/^lambert7SG$/, 'lens'],
      [/^blinn8SG$/, 'lamp', '#d8862a'],
      [/^lambert11SG$/, 'lamp', '#b01616'],
      [/^lambert2SG$/, 'window'],
      [/^(blinn7SG|material_0)$/, 'metal', '#dfe2e6'],
      [/^lambert10SG$/, 'trim', '#d8cdb0'],
    ],
    // whitewalls: a band of the tyre's outer side
    split: (g, which) => (which === 'wheel' && g.name === 'lambert4SG' ? cut.ring(g, 0.235, 0.29, '#efece4') : [[g, null]]),
  },
  'ardent-overland': {
    from: '2866efdf',
    turn: 90,
    length: 5.1,
    tyre: /^WX220/,
    map: [
      [/^dust_body$/, 'paint'],
      [/^WX220/, 'skin', '#2b2d31'],
      [/^dust_bottom$/, 'skin', '#6a6c72'],
      [/^dust_void$/, 'trim', '#0c0c0e'],
      [/^dust_glass_rim$/, 'trim', '#101113'],
      [/^dust_glass$/, 'glass'],
    ],
    // (the lamps' covers are clear; only the windows are dark)
    split: (g, which, { take }) => {
      if (g.name !== 'dust_glass') return [[g, null]];
      const [low, rest] = take(g, (i) => (g.p[i + 1] + g.p[i + 4] + g.p[i + 7]) / 3 < 1.12);
      return [[rest, null], [low, { kind: 'window' }]];
    },
  },
  'aurelian-saloon': { ...gourami },
  'aurelian-stretch': { ...gourami, stretch: { at: 0.45, over: 0.5, by: STRETCH }, tris: 28000 },
  'raffica-v10': {
    from: '3ab97705',
    turn: 90,
    length: 4.55,
    tyre: /^RIMSPORT/,
    map: [[/bodycolour$/, 'paint']],
  },
  'vanta-wedge': {
    from: 'ef641186',
    turn: 90,
    length: 4.35,
    tyre: /^RIMSPORT/,
    map: [[/BODYCOLOUR$/, 'paint']],
  },
  'nocturne-v16': {
    from: '152dbf04',
    length: 5.5,
    drop: /^(ground|blinn1)$/,
    tyre: /^tyre/,
    tris: 32000,
    map: [
      [/^silver ?$/, 'paint'],
      [/^paint$/, 'accent', '#0a0a0c'],
      [/^spokes$/, 'gold'],
      [/^chrome$/, 'metal', '#dfe2e6'],
      [/^headlight$/, 'lamp', '#efe6cc'],
      [/^fog.light$/, 'lamp', '#e8dcb8'],
      [/^material$/, 'lamp', '#a01414'],
      [/^orange$/, 'lamp', '#c87a1c'],
      [/^interior.paint$/, 'trim', '#3a1212'],
    ],
  },
  'strale-gt': {
    from: 'b2261c47',
    turn: 90,
    length: 4.35,
    tyre: /^tire$/,
    map: [
      [/^body$/, 'paint'],
      [/^plastic$/, 'skin'],
      [/^light$/, 'lens'],
      [/^material$/, 'metal', '#c8ccd2'],
      [/^chrome$/, 'metal', '#dfe2e6'],
    ],
  },
  'lumen-lm': {
    fine: true,
    from: '8f711f4d',
    turn: 90,
    length: 4.7,
    tyre: /^434343$/,
    sink: [[/^material$/, 0.004]],
    tris: 34000,
    map: [
      [/^255255255$/, 'paint'],
      [/^25500$/, 'accent', '#f5b82e'],
      [/^material$/, 'accent', '#0b0c0e'],
      [/^(236241239|255255255_7)$/, 'window'],
      [/^(255255255_[1-6]|818181|252525|12143191|720255)$/, 'drop'],
      [/^434343$/, 'trim', '#17181a'],
      [/^616161_1$/, 'satin', '#8d9095'],
      [/^9098102$/, 'satin', '#6d7075'],
      [/^255254246$/, 'metal', '#e4e7ea'],
      [/^19666$/, 'accent', '#f5b82e'],
      [/^(616161|404040|666666|000_1|838488)$/, 'trim', '#141518'],
      [/^255251240$/, 'lamp', '#f5f7ff'],
      [/./, 'trim', '#141518'],
    ],
    // (a team's name down the fin is painted over)
    split: (g, which, { take }) => {
      if (which !== 'body' || !/^(25500|255255255_[23])$/.test(g.name)) return [[g, null]];
      const [name, rest] = take(g, (i) => [0, 3, 6].every((k) => Math.abs(g.p[i + k]) < 0.05 && g.p[i + k + 1] > 0.6));
      return [[rest, null], [name, { kind: 'paint' }]];
    },
  },
  'ombra-hyper': { ...selva },
  'ombra-oro': {
    fine: true,
    ...selva,
    map: [[/^(paint|metal|chrome|brake_disk)$/, 'gold'], [/^leather$/, 'leather', '#0f0f11'], [/^stich$/, 'trim', '#c99a36'], ...selva.map],
  },
  'spectre-ev': {
    from: '28d9ed5a',
    length: 4.7,
    drop: /^Studio/,
    tyre: /^Material\.012$/,
    sink: [[/^Material\.005$/, 0.003]],
    tris: 34000,
    wheelTris: 2400,
    map: [
      [/^Metallic_car_paint_01\.001$/, 'paint'],
      [/^Metallic_car_paint_01$/, 'accent', '#08080b'],
      [/^Material\.004$/, 'glass'],
      [/^Material\.012$/, 'trim', '#141517'],
      [/^Rims$/, 'satin', '#2b2d33'],
      [/^sarametal$/, 'satin', '#5a5d64'],
      [/^Material\.002$/, 'metal', '#9da1a8'],
      [/^Material\.009$/, 'metal', '#7d8086'],
      [/^Material\.011$/, 'metal', '#dfe2e6'],
      [/^material$/, 'lamp', '#eef4ff'],
      [/^Material\.006$/, 'lamp', '#e88a24'],
      [/^Material\.008$/, 'lamp', '#bfe6ff'],
      [/^Material\.007$/, 'lamp', '#e01818'],
      [/./, 'trim', '#101114'],
    ],
  },
  'halden-boattail': {
    fine: true,
    from: '0f46c24f',
    length: 4.7,
    tyre: /^tire$/,
    tris: 36000,
    wheelTris: 2600,
    drop: /^(plate|yellow)$/,
    map: [
      [/^carpaint/, 'paint'],
      [/^tire$/, 'trim', '#17181a'],
      [/^metal_rough_rim$/, 'metal', '#d9dce0'],
      [/^(chrome|metal_brush)/, 'metal', '#dfe2e6'],
      [/^metal_RAD$/, 'metal', '#dfe2e6'],
      [/^metal_rough_plus$/, 'satin', '#a9adb3'],
      [/^metal_rough_dark$/, 'satin', '#4a4d52'],
      [/^glass_clear$/, 'window'],
      [/^glass_orange$/, 'lamp', '#d8862a'],
      [/^glass_red$/, 'lamp', '#b01616'],
      [/^leather/, 'leather', '#a5764a'],
      [/^fabric$/, 'trim', '#c9b89a'],
      [/^white$/, 'trim', '#1c1d20'],
      [/^(carpet|rope|seatbelt|material|texInt)$/, 'trim', '#3a2a1c'],
      [/^plastic/, 'trim', '#121315'],
    ],
    // the maker's wings come off the tail, and the rear deck is laid in teak planks
    split: (g, which, { take }) => (which === 'body' && g.name === 'chrome' ? [[take(g, (i) => g.p[i + 2] < -1.3 && Math.abs(g.p[i]) < 0.14 && g.p[i + 1] > 0.55)[1], null]] : which === 'body' && /^carpaint/.test(g.name) ? cut.planks(g, (p, n) => p[2] < -1.0 && n[1] > 0.22 && Math.abs(p[0]) < 0.52, 0.1, '#8a5a2e', '#2b1a0d') : [[g, null]]),
  },
  'aerion-concept': {
    from: 'khronos',
    length: 4.65,
    tyre: /^Tire(side|tread)$/,
    wheel: 2,
    tris: 38000,
    wheelTris: 2600,
    map: [
      [/^Paint 1/, 'paint'],
      [/^Paint 2/, 'accent', '#7f8b98'],
      [/^Glass$/, 'window'],
      [/^Tire/, 'trim', '#17181a'],
      [/^Rim1$/, 'metal', '#c5d6e4'],
      [/^Rim2$/, 'metal', '#8fb7d6'],
      [/^(Brake|Disc|Hardware)$/, 'satin', '#7d8086'],
      [/^Mirror$/, 'metal', '#dfe2e6'],
      [/^License$/, 'drop'],
      [/^Headlight$/, 'lamp', '#eaf6ff'],
      [/^Brakelight$/, 'lamp', '#e01818'],
      [/^Signallight$/, 'lamp', '#e88a24'],
      [/^Interior 3/, 'leather', '#c4ccd4'],
      [/./, 'trim', '#16191e'],
    ],
  },
  'kodiak-monster': {
    from: '67beae18',
    turn: 90,
    length: 4.9,
    width: 2.6,
    tyre: /^Wheels$/,
    ground: /^RIMOFFROAD/,
    tris: 30000,
    wheelTris: 3400,
    map: [[/_body$/, 'paint'], [/^(Axles|Chassis)_/i, 'skin'], [/^Wheels$/, 'skin']],
    pictures: { Wheels: 768 },
    // the pickup's own wheels come off, and it stands on a monster truck's running gear
    async shape(groups, { read, place, bounds, staging }) {
      for (let i = groups.length - 1; i >= 0; i--) if (/^RIMOFFROAD/.test(groups[i].name)) groups.splice(i, 1);
      place(groups, 0, 1, [0, 0.92, 0]);
      const gear = await read(`${staging}/47221822/model.glb`, /\.001$|_Red$/);
      const b = bounds(gear, (g) => g.name === 'Wheels');
      const r = (b.b[1] - b.a[1]) / 2;
      const k = 0.8 / r;
      place(gear, 0, [k * 0.76, k, k * 0.92], [0, -b.a[1] * k, 0]);
      groups.push(...gear);
    },
  },
};
