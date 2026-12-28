// The flat's plan, as client/src/world/home/plan.ts has it (client/test/home-pack.test.ts holds the
// two together): the rooms are modelled here in metres from the middle, ROOMS.

export const APT = { x0: -154, x1: -130, z0: 58, z1: 84, height: 3.8 };
export const LIFT = { z0: 68.65, z1: 71.35 };
export const BEDROOM = { x1: -143, z1: 65.8, door: { x0: -153.5, x1: -152 } };
export const BATH = { x0: -147.3, x1: -143, z0: 61.2, z1: 65.68, door: { x0: -146.9, x1: -146 }, wall: 0.1 };
export const SOUTH_SOLID_TO = -137.6;
export const TERRACE = { x0: -130, x1: -121.4, z0: 60, z1: 82, door: { z0: 70.2, z1: 73.8 } };
/** Where the rooms' pieces are laid out from (furnish.ts ROOMS). */
export const ROOMS = { x: -140, z: 70 };
export const BATH_AT = { x: -145.15, z: 63.44 };
export const KITCHEN_AT = { x: -136.4, z: 60.2 };
/** The ceiling's lamps (look.ts DOWNLIGHTS). */
export const DOWNLIGHTS = { x0: -152.5, z0: 59.4, step: 2.65, nx: 9, nz: 10 };
