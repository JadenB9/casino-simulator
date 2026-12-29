// What the game knows about each car besides its model (models.ts) and its size (sizes.ts): the
// paint it's sold in, where its driver sits, and its neon. The models are made from openly licensed
// ones (docs/CREDITS.md); none is offered as a real make.

export interface CarSpec {
  paint: string;
  /** Where the driver's seat cushion is (metres, the car's own frame: +x its left, +z its nose). */
  seat: readonly [x: number, y: number, z: number];
  /** Where the driver's eyes are, over that seat: clear of the roof lining, looking out over the dash. */
  eye: readonly [y: number, z: number];
  /** An open car: how many it seats, and its driver is seen at the wheel. */
  open?: number;
  /** A closed car tall enough inside to show who's driving. */
  roomy?: boolean;
  /** v7: neon under the sills, this colour, lit when it's driven or on show. */
  underglow?: string;
}

/** Each catalog car (items.ts CARS). */
export const CAR_SPECS: Readonly<Record<string, CarSpec>> = {
  'halden-roadster': { paint: '#0f3524', seat: [0.33, 0.45, -0.36], eye: [1.1, -0.36], open: 2 },
  'brenner-rally': { paint: '#eceef0', seat: [0.38, 0.45, -0.1], eye: [1.3, 0.05] },
  'stallard-440': { paint: '#14264d', seat: [0.4, 0.42, -0.2], eye: [1.17, -0.12] },
  'solenne-cabriolet': { paint: '#e9dcb8', seat: [0.33, 0.38, -0.3], eye: [1.09, -0.18], open: 2 },
  'ardent-overland': { paint: '#0d0e10', seat: [0.42, 0.52, 0.2], eye: [1.42, 0.3], roomy: true },
  'aurelian-saloon': { paint: '#14203c', seat: [0.4, 0.42, 0.1], eye: [1.2, 0.2] },
  'aurelian-stretch': { paint: '#0b0c0e', seat: [0.4, 0.42, 0.75], eye: [1.2, 0.85] },
  'raffica-v10': { paint: '#cb3500', seat: [0.38, 0.3, 0.05], eye: [1.08, 0.1] },
  'strale-gt': { paint: '#a3a8ae', seat: [0.36, 0.38, -0.25], eye: [1.08, -0.2] },
  'ombra-hyper': { paint: '#26303b', seat: [0.38, 0.25, 0.05], eye: [1.04, 0.1] },
  'halden-boattail': { paint: '#8fa9bf', seat: [0.36, 0.46, -0.58], eye: [1.26, -0.5], open: 2 },
  'ombra-oro': { paint: '#c99a36', seat: [0.38, 0.25, 0.05], eye: [1.04, 0.1] },
  // v7
  'kodiak-monster': { paint: '#a82a04', seat: [0.34, 1.08, -0.04], eye: [2.2, 0.06], roomy: true },
  'vanta-wedge': { paint: '#f2efe6', seat: [0.38, 0.24, -0.2], eye: [0.96, -0.05], underglow: '#ff3b8a' },
  'nocturne-v16': { paint: '#0b0b0d', seat: [0.36, 0.7, 0.1], eye: [1.5, 0.15] },
  'lumen-lm': { paint: '#0e2f6e', seat: [0.2, 0.25, 0.1], eye: [1.05, 0.15] },
  'spectre-ev': { paint: '#17132a', seat: [0.4, 0.5, 0], eye: [1.3, 0.1], underglow: '#b44dff' },
  'aerion-concept': { paint: '#8f9ba8', seat: [0.4, 0.3, 0], eye: [1.08, 0.15], underglow: '#2fb5ff' },
};

/** How far over their feet the driver's cushion is (characters.ts sit()). */
export const CUSHION = 0.34;

/** Where the driver stands, in the car's frame, to be sitting on its seat. */
export const seated = (s: CarSpec): [number, number, number] => [s.seat[0], s.seat[1] - CUSHION, s.seat[2]];

/** Whether whoever drives it is seen in it. */
export const driverSeen = (s: CarSpec): boolean => !!s.open || !!s.roomy;

/** Colours a parked car might be, for the valet lot (real paint colours, mostly quiet). */
export const LOT_PAINTS = ['#101113', '#e9eaec', '#8d949b', '#2d3138', '#1b2b4a', '#5a0f16', '#1f3a2c', '#c9c3b6', '#34414f', '#6d1f1f', '#d8d2c4', '#0f1a2a'];
