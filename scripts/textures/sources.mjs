// The scans the casino's surfaces are made from (build.py), all CC0 1.0, for the credits.

const haven = (id, author) => ({ from: `polyhaven-textures/${id}`, author: `${author} (Poly Haven)`, url: `https://polyhaven.com/a/${id}` });
const ambient = (id) => ({ from: `ambientcg/${id}`, author: 'ambientCG', url: `https://ambientcg.com/view?id=${id}` });

export const surfaceCredits = () =>
  [
    { file: 'marble-tiles*.webp', what: 'Marble floor', ...ambient('Marble014') },
    { file: 'marble-black.webp', what: 'Black marble (and the floor\'s insets)', ...ambient('Marble006') },
    { file: 'wood-*.webp', what: 'Walnut: tables and wall panelling', ...haven('black_walnut_veneer_02', 'Jenelle van Heerden') },
    { file: 'parquet*.webp', what: 'Herringbone oak floor', ...haven('herringbone_parquet', 'Jenelle van Heerden, Sergej Majboroda') },
    { file: 'concrete*.webp', what: 'Worn concrete floor', ...haven('concrete_floor_worn_001', 'Dimitrios Savva, Rico Cilliers') },
    { file: 'rust*.webp', what: 'Rusted corrugated sheet', ...haven('rusty_corrugated_iron', 'Charlotte Baglioni') },
    { file: 'planks*.webp', what: 'Rough planks', ...haven('old_planks_02', 'Rob Tuytel') },
    { file: 'plaster-normal.webp', what: 'Ceiling plaster', ...haven('ceiling_interior', 'Dimitrios Savva') },
    { file: 'leather-normal.webp', what: 'Leather grain', ...ambient('Leather030') },
    { file: 'ceiling-tile*.webp', what: 'Office ceiling tile', ...ambient('OfficeCeiling001') },
  ].map((c) => ({ ...c, file: `../textures/${c.file}`, license: 'CC0 1.0' }));
