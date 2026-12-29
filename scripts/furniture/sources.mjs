// What the furniture pack takes from Poly Haven (all CC0 1.0): the one list scripts/furniture/
// fetch.mjs downloads by and both asset scripts credit by. `maps` are a texture's files there
// under the names textures.mjs reads; `files` are the pictures they end up as in client/public/assets/
// (a model's shape goes into the two packs, models/furniture-high.bin and furniture-low.bin).

export const SOURCES = [
  { id: 'leather_red_02', kind: 'texture', by: 'Rob Tuytel', what: 'leather', maps: { coll2: 'coll2', nor_gl: 'nor', Rough: 'rough' }, files: 'textures/furniture/leather-*.webp' },
  { id: 'velour_velvet', kind: 'texture', by: 'colormass, Rico Cilliers', what: 'velvet', maps: { Diffuse: 'diff', nor_gl: 'nor' }, files: 'textures/furniture/velvet-*.webp' },
  { id: 'dark_wood', kind: 'texture', by: 'Dario Barresi, Dimitrios Savva, Rico Cilliers', what: 'polished wood', maps: { Diffuse: 'diff', nor_gl: 'nor', Rough: 'rough' }, files: 'textures/furniture/wood-*.webp' },
  { id: 'palm_bark', kind: 'texture', by: 'Charlotte Baglioni', what: 'palm bark', maps: { Diffuse: 'diff', nor_gl: 'nor' }, files: 'textures/furniture/bark-*.webp' },
  { id: 'rough_wood', kind: 'texture', by: 'Rob Tuytel', what: 'rough timber', maps: { Diffuse: 'diff', nor_gl: 'nor' }, files: 'textures/furniture/timber-*.webp' },
  { id: 'rusty_metal_04', kind: 'texture', by: 'Amal Kumar', what: 'rust', maps: { Diffuse: 'diff', nor_gl: 'nor' }, files: 'textures/furniture/rust-*.webp' },
  { id: 'dirt', kind: 'texture', by: 'Charlotte Baglioni', what: 'soil', maps: { Diffuse: 'diff', nor_gl: 'nor' }, files: 'textures/furniture/soil-*.webp' },
  { id: 'rough_linen', kind: 'texture', by: 'colormass, Rico Cilliers', what: 'lamp shade linen', maps: { Diffuse: 'diff' }, files: 'textures/furniture/shade-c.webp' },
  { id: 'sofa_02', kind: 'model', by: 'Kirill Sannikov', what: 'sofa and club chair', files: 'textures/furniture/sofa-*.webp' },
  { id: 'potted_plant_02', kind: 'model', by: 'Rico Cilliers', what: 'broad-leaved plant', files: 'textures/furniture/leaf-a-*.webp' },
  { id: 'anthurium_botany_01', kind: 'model', by: 'Rob Tuytel, Rico Cilliers', what: 'anthurium', files: 'textures/furniture/leaf-b-*.webp' },
  { id: 'Chandelier_02', kind: 'model', by: 'Kirill Sannikov', what: 'chandelier', files: 'textures/furniture/chandelier-*.webp' },
  { id: 'Barrel_01', kind: 'model', by: 'Jorge Camacho', what: 'oil drum', files: 'textures/furniture/barrel-*.webp' },
  { id: 'old_tyre', kind: 'model', by: 'MP', what: 'old tyre', files: 'textures/furniture/tyre-*.webp' },
  { id: 'bench_vice_01', kind: 'model', by: 'Yann Kervran, Antanas Kep', what: 'bench vice', files: 'textures/furniture/vice-c.webp' },
  { id: 'antique_ceramic_vase_01', kind: 'model', by: 'James Ray Cock', what: 'ceramic vase', files: 'textures/furniture/vase-c.webp' },
];

/** Their rows for client/public/assets/models/credits.json (paths from that folder, as its others). */
export const furnitureCredits = () =>
  SOURCES.map((s) => ({
    file: `../${s.files}`,
    from: `${s.kind === 'model' ? 'ph-models' : 'ph-textures'}/${s.id}`,
    author: `${s.by} (Poly Haven)`,
    license: 'CC0 1.0',
    url: `https://polyhaven.com/a/${s.id}`,
    what: s.kind === 'model' ? `Furniture: ${s.what} (model, in furniture-*.glb, and its pictures)` : `Furniture: ${s.what}`,
  }));
