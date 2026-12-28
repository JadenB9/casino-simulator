// What the street, its buildings and the roof terrace take from Poly Haven (all CC0 1.0): the one
// list scripts/street/fetch.mjs downloads by, scripts/assets-street.mjs builds from and both asset
// scripts credit by.

/**
 * Walls and ground that repeat, in the order they lie in the texture array: client/src/world/city/
 * street/surfaces.ts has the same list with each one's size in metres. `mean` moves the picture's
 * brightness (sRGB 0-1), `grey` takes that share of its colour out (so a wall can be tinted).
 */
export const SURFACES = [
  { name: 'asphalt', id: 'asphalt_pit_lane', by: 'Dimitrios Savva', what: 'road', mean: 0.3, grey: 0.7, q: 66, qn: 66 },
  { name: 'cracked', id: 'asphalt_02', by: 'Rob Tuytel', what: 'worn, cracked road', mean: 0.31, grey: 0.6, q: 66, qn: 66 },
  { name: 'sidewalk', id: 'concrete_pavement', by: 'Charlotte Baglioni', what: 'sidewalk', mean: 0.5, grey: 0.55 },
  { name: 'pavers', id: 'pavement_06', by: 'Jan Martens', what: 'plaza paving', mean: 0.44, grey: 0.42 },
  { name: 'brick', id: 'red_brick', by: 'Rob Tuytel', what: 'red brick', mean: 0.46, grey: 0.22 },
  { name: 'pale-brick', id: 'white_sandstone_bricks_03', by: 'Rob Tuytel', what: 'pale brick', mean: 0.68, grey: 0.6 },
  { name: 'stone', id: 'rectangular_paving', by: 'Dimitrios Savva', what: 'stone cladding', mean: 0.68, grey: 0.68, qn: 86 },
  { name: 'plaster', id: 'painted_plaster_wall', by: 'Amal Kumar', what: 'stucco, sills and cornices', mean: 0.78, grey: 0.8, q: 70, qn: 80 },
  { name: 'concrete', id: 'concrete_wall_008', by: 'Dario Barresi, Charlotte Baglioni', what: 'concrete', mean: 0.64, grey: 0.7, q: 70, qn: 86 },
  { name: 'granite', id: 'granite_tile_03', by: 'Charlotte Baglioni', what: 'kerbs and planters', mean: 0.46, grey: 0.6, q: 60, qn: 76 },
  { name: 'deck', id: 'wood_floor_deck', by: 'Dimitrios Savva', what: 'roof deck', mean: 0.52, grey: 0.72, q: 70, qn: 80 },
  { name: 'shutter', id: 'painted_metal_shutter', by: 'Dario Barresi, Rico Cilliers, Charlotte Baglioni', what: 'rolling shutters', mean: 0.6, grey: 0.7, q: 70, qn: 74 },
];

/** The scanned pieces' pictures, in their own array's order (`file`: the picture's name in the model). */
export const PROPS = [
  { name: 'aircon', id: 'exterior_aircon_unit', file: 'exterior_aircon_unit_01' },
  { name: 'hydrant', id: 'fire_hydrant', file: 'fire_hydrant_aged' },
  { name: 'util-a', id: 'utility_box_01', file: 'utility_box_01' },
  { name: 'util-b', id: 'utility_box_02', file: 'utility_box_02' },
  { name: 'manhole', id: 'water_manhole_cover', file: 'water_manhole_cover', grey: 0.4 },
  { name: 'cafe-chair', id: 'outdoor_table_chair_set_01', file: 'outdoor_table_chair_set_01_chair', grey: 0.25 },
  { name: 'cafe-table', id: 'outdoor_table_chair_set_01', file: 'outdoor_table_chair_set_01_table', grey: 0.25 },
  { name: 'timber', id: 'modular_street_seating', file: 'modular_street_seating_timber', grey: 0.2 },
  { name: 'leaf', id: 'shrub_04' },
  { name: 'bark', texture: 'bark_brown_02', grey: 0.4 },
];

const MODELS = [
  { id: 'modular_fire_escape', by: 'Juniix', what: 'fire escape' },
  { id: 'exterior_aircon_unit', by: 'Monsta3D', what: 'air conditioner', files: 'aircon-*.webp' },
  { id: 'fire_hydrant', by: 'Gonçalo Felício', what: 'hydrant', files: 'hydrant-*.webp' },
  { id: 'modular_street_seating', by: 'Stuart Attenborrow', what: 'bench', files: 'timber-*.webp' },
  { id: 'street_lamp_01', by: 'Josh Dean', what: 'plaza lamp' },
  { id: 'utility_box_01', by: 'James Ray Cock', what: 'utility box', files: 'util-a-*.webp' },
  { id: 'utility_box_02', by: 'James Ray Cock', what: 'wide utility box', files: 'util-b-*.webp' },
  { id: 'water_manhole_cover', by: 'Raunox', what: 'manhole cover', files: 'manhole-*.webp' },
  { id: 'outdoor_table_chair_set_01', by: 'James Ray Cock', what: 'cafe table and chair', files: 'cafe-*.webp' },
  { id: 'shrub_04', by: 'Rico Cilliers', what: "the trees' and hedges' leaves", files: 'leaf-*.webp' },
];

const MAPS = { Diffuse: 'color', nor_gl: 'normal', Rough: 'rough', AO: 'ao' };

export const SOURCES = [
  ...SURFACES.map((s) => ({ id: s.id, kind: 'texture', by: s.by, what: s.what, maps: MAPS, files: `textures/street/${s.name}-*.webp` })),
  { id: 'bark_brown_02', kind: 'texture', by: 'Rob Tuytel', what: "the trees' bark", maps: { Diffuse: 'color', nor_gl: 'normal', Rough: 'rough' }, files: 'textures/street/bark-*.webp' },
  // (the leaves' cut-out isn't among the model's own files: `also` fetches it beside them)
  ...MODELS.map((m) => ({ ...m, kind: 'model', files: m.files ? `textures/street/${m.files}` : 'models/street-*.glb', ...(m.id === 'shrub_04' ? { also: { Alpha: 'alpha' } } : {}) })),
];

/** Their rows for client/public/assets/models/credits.json (paths from that folder, as its others). */
export const streetCredits = () =>
  SOURCES.map((s) => ({
    file: s.files.startsWith('models/') ? s.files.slice(7) : `../${s.files}`,
    from: `${s.kind === 'model' ? 'ph-models' : 'ph-textures'}/${s.id}`,
    author: `${s.by} (Poly Haven)`,
    license: 'CC0 1.0',
    url: `https://polyhaven.com/a/${s.id}`,
    what: `Street: ${s.what}${s.kind === 'model' && s.id !== 'shrub_04' ? ' (model, in street-*.glb)' : ''}`,
  }));
