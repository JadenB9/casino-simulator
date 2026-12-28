# Credits

Everything in this game that wasn't written for it, with its licence. Code is MIT (see LICENSE).
Anything not listed here (chips, tables, the roulette wheel, slot machines, felt layouts, the
carpet, neon signs, the LED sign over the pit and its 5x7 dot font, the day's meter, the
pachinko machines, the boutique's pieces and rides, the statues, the cars, the fountain, the
street, the jail and the skyline) is drawn in code in this repo.

| What | Where | By | Licence | Source |
|---|---|---|---|---|
| Playing cards (52 faces + 2 backs) | `assets/cards/` | Adrian Kennard (RevK) | CC0 / public domain | https://www.me.uk/cards/ |
| Barlow Condensed font | `fonts/barlowcondensed/` | Jeremy Tribby | SIL Open Font License 1.1 | https://fonts.google.com/ |
| Cinzel font | `fonts/cinzel/` | Natanael Gama | SIL Open Font License 1.1 | https://fonts.google.com/ |
| DSEG7 Classic font | `fonts/dseg/` | Keshikan | SIL Open Font License 1.1 | https://fonts.google.com/ |
| Limelight font | `fonts/limelight/` | Nicole Fally / Sorkin Type | SIL Open Font License 1.1 | https://fonts.google.com/ |
| Tilt Neon font | `fonts/tiltneon/` | Andy Clymer | SIL Open Font License 1.1 | https://fonts.google.com/ |
| Casino and UI sound effects | `assets/sfx/` | Kenney (kenney.nl) | CC0 1.0 | https://kenney.nl/assets/casino-audio |
| The room's sound: room tone, crowd murmur, slot chimes, big-win bells | synthesized in `client/src/audio/ambience.ts` (no files) | this repo | MIT, with the code | |
| Everything else heard: the dances' beats, claps, the shop's effects, the elevator's chime and hum, rides, punches and the jail's buzzer, the bar's cork pops and clinks, a celebrity photo's shutter, the gift box chime, pachinko | synthesized in `client/src/audio/` (beat, claps, fx), `client/src/world/` (city, law, consumables, celebs sound files, rides.ts) and `client/src/games/*/sound.ts` (no files) | this repo | MIT, with the code | |
| Distant chips in the room's sound | the chip sounds above, played again from the tables' spots | Kenney (kenney.nl) | CC0 1.0 | https://kenney.nl/assets/casino-audio |
| People: bodies, heads and mocap (each file's avatar is in `assets/models/credits.json`) | `assets/models/person-*.glb` | Microsoft (Rocketbox) | MIT (notice below, and in `assets/models/LICENSE-rocketbox.txt`) | https://github.com/microsoft/Microsoft-Rocketbox |
| palm | `assets/models/palm.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/A6cKJYFsIb |
| plant a | `assets/models/plant-a.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/IBLX2Jz90O |
| plant b | `assets/models/plant-b.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/bfLOqIV5uP |
| stool | `assets/models/stool.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/TvaOenUAni |
| couch | `assets/models/couch.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/6MoOyPtetL |
| lamp floor | `assets/models/lamp-floor.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/sRBBvofo58 |
| door | `assets/models/door.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/blrNJIEdns |
| chandelier low | `assets/models/chandelier-low.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/q3k8I8YYX9 |
| bottle tall | `assets/models/bottle-tall.glb` | Quaternius | CC0 1.0 | https://poly.pizza/m/FAHsHFXfTf |
| bottle red | `assets/models/bottle-red.glb` | Kenney | CC0 1.0 | https://kenney.nl/assets/food-kit |
| bottle white | `assets/models/bottle-white.glb` | Kenney | CC0 1.0 | https://kenney.nl/assets/food-kit |
| glass cocktail | `assets/models/glass-cocktail.glb` | Kenney | CC0 1.0 | https://kenney.nl/assets/food-kit |
| chandelier high | `assets/models/chandelier-high.glb` | Poly Haven | CC0 1.0 | https://polyhaven.com/a/Chandelier_02 |
| marble tiles | `assets/textures/marble-tiles.webp` | Poly Haven | CC0 1.0 | https://polyhaven.com/a/marble_01 |
| marble black | `assets/textures/marble-black.webp` | ambientCG | CC0 1.0 | https://ambientcg.com/view?id=Marble006 |
| wood dark | `assets/textures/wood-dark.webp` | Poly Haven | CC0 1.0 | https://polyhaven.com/a/dark_wood |
| wood panel | `assets/textures/wood-panel.webp` | Poly Haven | CC0 1.0 | https://polyhaven.com/a/dark_paneled_wood |
| velvet | `assets/textures/velvet.webp` | Poly Haven | CC0 1.0 | https://polyhaven.com/a/velour_velvet |
| carpet normal | `assets/textures/carpet-normal.webp` | ambientCG | CC0 1.0 | https://ambientcg.com/view?id=Carpet013 |

The staff's uniforms, badges and bow ties, the hats, chains and special clothes are made in code on
the people above (scripts/people/, client/src/world/wearables.ts); they add no files.

## Microsoft Rocketbox

The people in this folder (person-*.glb) are made from the Microsoft Rocketbox avatar library,
https://github.com/microsoft/Microsoft-Rocketbox, used under this licence:

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
