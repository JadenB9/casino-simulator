// Every piece of the home pack by its name: the small things first, then what holds them. A piece of
// shared/src/estate.ts HOME_ITEMS goes by its slot and style (`sofa-velvet`); the client
// (client/src/world/home/) takes them from the pack by these names.

import { PLAY } from './play.mjs';
import { PROPS } from './props.mjs';
import { DINING } from './dining.mjs';
import { LIVING } from './living.mjs';
import { ROOM_PIECES } from './rooms.mjs';
import { SEA } from './sea.mjs';
import { SEATING } from './seating.mjs';
import { SHOW } from './show.mjs';
import { WET } from './wet.mjs';

export const HOME_PIECES = { ...PROPS, ...SEATING, ...LIVING, ...DINING, ...WET, ...PLAY, ...SHOW, ...SEA, ...ROOM_PIECES };
