// What the home pack (models/home-*.bin, textures/home/) takes from elsewhere, all CC0 1.0: Poly
// Haven's textures and models, and two of the Cleveland Museum of Art's open-access pictures. scripts/furniture/fetch.mjs downloads by this list and the credits are made
// from it. A model with `files` wears its own pictures; the others are thinned and carry their
// colours in their corners, so they bring no picture along.

const model = (id, by, what, files = null) => ({ id, kind: 'model', by, what, files });
const texture = (id, by, what, files) => ({ id, kind: 'texture', by, what, maps: { Diffuse: 'diff', nor_gl: 'nor' }, files });

export const HOME_SOURCES = [
  texture('oak_veneer_01', 'Jenelle van Heerden', 'oak veneer', 'textures/home/oak-*.webp'),
  texture('walnut_veneer_02', 'Jenelle van Heerden', 'walnut veneer', 'textures/home/walnut-*.webp'),
  texture('rough_linen', 'colormass, Rico Cilliers', 'linen', 'textures/home/linen-*.webp'),
  texture('waffle_pique_cotton', 'colormass, Rico Cilliers', 'waffle throw', 'textures/home/waffle-*.webp'),
  texture('terry_cloth', 'colormass, Rico Cilliers', "towels and the rugs' pile", 'textures/home/pile-*.webp'),
  texture('stacked_stone_wall', 'Dimitrios Savva', 'stacked stone', 'textures/home/stone-*.webp'),
  { id: '125093', kind: 'cleveland', by: 'Claude Lorrain (French, 1604-1682)', what: 'Italian Landscape, about 1630', files: 'textures/home/master-c.webp', page: '1946.73' },
  { id: '154908', kind: 'cleveland', by: 'the Caucasus, Kazakh region', what: 'Carpet, 1800-1850', files: 'textures/home/persian-c.webp', page: '1989.473' },
  model('gothic_statue', 'Benny Weimer', 'bronze figure', 'textures/home/statue-*.webp'),
  model('sofa_02', 'Kirill Sannikov', "the Chesterfield (the casino's own, longer)"),
  model('horse_statue_01', 'Rico Cilliers', 'rearing horse'),
  model('marble_bust_01', 'Rico Cilliers', 'marble bust'),
  model('chess_set', 'Riley Queen', 'chess set'),
  model('electric_stove', 'Kuutti Siitonen', 'old stove'),
  model('lemon', 'Kuutti Siitonen', 'lemons'),
  model('food_apple_01', 'Oliver Harries', 'apples'),
  model('brass_pan_01', 'Rico Cilliers', 'copper pan'),
  model('brass_pot_02', 'Rico Cilliers', 'copper pot'),
  model('vintage_microwave', 'Adam Nekola', 'old microwave'),
  model('vintage_electric_kettle', 'SV Garip', 'old kettle'),
  model('mantel_clock_01', 'Yann Kervran, Rico Cilliers', 'mantel clock'),
  model('lambis_shell', 'Kuutti Siitonen', 'shell'),
  model('wooden_bowl_01', 'Oliver Harries', 'fruit bowl'),
  model('potted_plant_04', 'James Ray Cock', 'succulent'),
  model('brass_candleholders', 'Tina', 'candlesticks'),
];

/** Their rows for client/public/assets/models/credits.json (paths from that folder, as its others). */
export const homeCredits = () =>
  HOME_SOURCES.map((s) => {
    const museum = s.kind === 'cleveland';
    return {
      file: s.files ? `../${s.files}` : 'home-*.bin',
      from: museum ? `cleveland/${s.id}` : `${s.kind === 'model' ? 'ph-models' : 'ph-textures'}/${s.id}`,
      author: museum ? `${s.by} (Cleveland Museum of Art, open access)` : `${s.by} (Poly Haven)`,
      license: 'CC0 1.0',
      url: museum ? `https://www.clevelandart.org/art/${s.page}` : `https://polyhaven.com/a/${s.id}`,
      what: `Apartment: ${s.what}${s.kind === 'model' ? ' (model, in home-*.bin)' : ''}`,
    };
  });
