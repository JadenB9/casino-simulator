# client/src/world/city: the elevators, the ground floor and the roof

The casino's lobby has an elevator. It goes down to the ground floor (a valet lobby, the valet's
parking, the street, and across it the jail and the garage) and up to a terrace on the roof over
the city at sunset. `createWorld` builds a `City` (`world.city`) and hands it the floor socket
through `world.useFloor(link)` (app/boot.ts).

## Zones

`shared/src/zones.ts` puts the casino, the ground floor and the roof in one scene, far apart
(`ZONES`, centimetres). `world.zone` is the zone the walker stands in; only it is drawn:

- In the casino nothing of the city exists until you first go there. `city.prepare(zone)` builds a
  zone (ground.ts, roof.ts) and compiles its shaders; the ride does it once its doors are shut.
- Out of the casino its own pieces (the building's batch and glows, signs, directories, furniture,
  props, stations, staff, mannequins, the floor's crew) are hidden, its doorway culling and its
  rooms' lights stand still, and the zone's light replaces the rooms' (`City.light`: the lobby's
  warm light inside the valet lobby, the night outside, the low sun on the roof). The camera's far
  plane goes out to 700 m for the skyline and comes back to the engine's 200 in the casino.
- Other players in another zone aren't drawn (`world.canSee` asks `city.sees`), and tall
  neighbouring towers stand between each zone and the casino, so nothing of one shows in another.
- The map (N, or the HUD's button) shows the zone you're in (map.ts through wayfinding.ts's
  `elsewhere`).

## The elevators

`shared/src/lifts.ts` says where each zone's bank is (`LIFTS`: the middle of its front, the way
its doors face, how many cars) and where a ride arrives (the middle of the bank's first car,
facing the doors). Moving the casino's elevator is that one line.

bank.ts builds a bank: black marble (granite on the roof) with a bronze portal round each door,
a display over each door, a call plate, and cars panelled in the wainscot with a mirror, a
rail and a lit ceiling. The static pieces go into the zone's batch (the casino's into the lobby's,
so they're drawn and hidden with the lobby). The doors (2.2.2) are one instanced mesh, two brushed
leaves in the hall and two to the car, with a frosted window each, parting from the middle; their
far edges are in behind the jambs, so nothing shows past them.

- Where the cars are is cars.ts, with nothing drawn: a car stands at a floor, goes up and down by
  itself (by the server's clock, so the same on everyone's screen), and comes when it's called.
  What the hall shows of it is landing.ts: the display counts it in floor by floor with an arrow,
  the lamp over it lights and the bell rings when it's there, the button you pressed stays lit
  until then. One mesh and one material, nothing redrawn as it counts.
- In front of a closed car: `E · Call the elevator` sends for it. Walk in: `E · Choose a floor`
  opens the car's panel (ride.ts): the floors top to bottom with what there is to do on each, this
  one lit; their letters (or 1-8, the arrows and Enter) go. A phone on its side gets two columns.
  In a car the camera looks over your shoulder instead of following you: there's no room behind you.
- The ride (2.2) happens in the car, with no cut and no dark: you and the camera ease to your places
  (the first free one, if others are in it), the doors close, the floor socket is asked (`lift`),
  and the car sets off on its answer (travel.ts: gently off, past the storeys, and to a stop level
  with one, however long the other floor takes to get ready). The frosted windows in the doors show
  the floors' light go by, the display over them counts, the plate beside them has your button lit
  (liftface.ts). At speed `tp` puts you in the other bank's car: a picture of the last frame lies
  over the view and fades once the new floor's first frames are drawn (`Dissolve`). There, the chime
  rings, the doors open, you're free, and the camera comes round behind you as you walk out.
  `lift.no` (not at the doors, held by security, nobody's home) reopens the doors with the reason in
  words.
- `tp` outside a ride (security taking you to the jail, letting you go) moves you at once: off
  any seat, the camera behind you, the zone switched.
- Sounds (sound.ts) are made on the game's audio context: the chime, the doors, the ride's hum.

## The ground floor (ground.ts, plan.ts)

A hall of honey limestone and black marble: the elevators in its back wall, a concierge desk,
columns, two chandeliers, sofas on rugs, a round table of flowers, downlights and a lit cove. Glass
doors slide open onto the porte-cochere: the valet stand (`VALET_STAND`), the drive with its pickup
spot (`PICKUP`), a plaza with palms and the name in stone, the valet's stacked rows and two surface
lots (`stalls()`: 112 stalls, most with a car in them). The street has four lanes, a crosswalk,
lamps and signals, and traffic (parking.ts `Traffic`) that stops for anyone on the road ahead of
it. Across the street the jail and the garage build their own ground floors (`LOTS`), with their front
doors on the sidewalk at `ENTRANCES`; the buildings over and round them are street/across.ts's. Around it all, rows of buildings with shops at their feet,
towers behind them, a night sky with a moon, red beacons on the tallest towers (steady when calm).

`parkedCars()` is the one place parked cars are made (stand-ins until the cars slice's models).

## The roof (roof.ts)

A teak deck behind a glass rail (its middle, the walk, the tree and the café tables: roof-garden.ts; the
guests, the telescope: roof-company.ts), the elevators in a granite pavilion under a flat roof at its
east end. Loungers along the west rail, a coin telescope on the prow, two sofa groups round fire
tables under strings of bulbs, a bar with stools on the north side, planters along the south. The
sun sits low in the west-south-west (`SUN_DIR`); the sky dome paints its glow and the clouds, the
buildings catch it on their west faces and fade into the haze, lower on the sun's side so the view
is open, and the streets are a lit grid far below. The fires are flames.ts (still when calm). The
loungers, sofas and stools are sit-anywhere seats (`roof.*` ids), added to the floor's seating when
the roof is first built.

## What the street and the roof are made of (street/)

A zone's `Kit` made with `skinned = true` sends the materials named in kit.ts's `SKINNED` (asphalt,
sidewalk, pavers, limestone, deck ...) to the scanned surfaces, and has `pieces` and `lamp()` beside
`box()`. The apartments and their stores' insides still use the drawn ones, so both stay in kit.ts.

- **surfaces.ts**: a dozen tiling surfaces and ten pictures in two texture arrays, and the one material
  everything here wears. It mixes two asphalts by a noise and adds patches, wear in the paint,
  stains and puddles from where a point is in the world, so nothing repeats down the street.
- **skin.ts**: boxes and faces wearing those surfaces, one mesh in patches 44 m across.
- **pack.ts**: the furniture (trees, hydrants, meters, lounge chairs ...), one mesh of instances and
  one for leaves. A piece only a few pixels tall from where you are is left out.
- **facade.ts**: every building's walls in one draw call. The shader lays out the windows; on High
  each opens onto a room (its walls, a sofa or desks, a lamp, curtains) worked out per pixel, on Low
  it is a flat lit pane. **blocks.ts** says which buildings stand where; **front.ts** hangs real sills,
  cornices, balconies, fire escapes and air conditioners on the ones along the street; **shops.ts**
  fits out the shops under them; **dress.ts** puts the ground floor together.
- **across.ts**: the block facing the casino. The jail, the garage and the two stores are one-storey
  rooms you walk into; this puts the rest of their buildings on them (a stone hall of justice stepped
  up to a clock, two brick houses over the garage, a house over each store, and shops with homes over
  them at the plaza's end), all in the same draw calls as the street's. It starts outside the rooms'
  walls or over their roofs, and the jail's yard stays open to the sky.
- **lamplight.ts** and render/city-light.ts: the light of every lamp, window and sign, added up once
  into a map of the ground when the zone is built. Every lit material out here reads it (people and
  cars too), so a lamp costs nothing to draw. A lamp's `k` is its light a metre off; a roofed place
  is a `Region`, lit only by what is `in` it. On High the 14 nearest lamps also shine in the wet.
- **mirror.ts**: what glass and puddles reflect on High, taken once from the middle of the zone.

`City.prepare` waits (behind the dark, up to 9 s) for the pictures and pieces the first time you go to
either zone; if they fail you arrive to plain colours and no furniture, and can still walk about.

- `node scripts/street/fetch.mjs <staging>` downloads the sources from Poly Haven's API;
- `node scripts/assets-street.mjs <staging>` builds `textures/street/` and `models/street-*.glb`
  (about 4.1 MB on High and 0.5 MB on Low) and their rows in `credits.json`.

## Cost

Each zone is a batch per material that isn't skinned, the skin, two meshes of pieces, one of facades,
one glow mesh, instanced props, two instanced meshes of parked cars, three for the traffic, the sky
dome and the beacons. `node scripts/e2e/city6.mjs <port> <dir> dev` measures the views. Before the
jail, the garage and people are added:

| | draw calls | triangles | |
|---|---|---|---|
| ground, High | 48-101 (the lobby is the 101) | 195-690k | the valet lot's cars are 170k of it |
| ground, Low | 31-84 | 90-350k | the same cars, which Low draws in full |
| roof, High | 32-63 | 84-224k | |
| roof, Low | 16-46 | 31-81k | |

Low draws colour maps only, flat window panes, fewer fire escapes and shorter shelves in the shops,
plainer lamps, and leaves small pieces out from half as far; it also has a car less per lane. A zone is
built in one go (about 0.4 s for the ground floor on High, behind the dark); its shaders are
compiled with it hidden again, or the frames meanwhile would wait for every one of them.

## Checks

- `shared/test/lifts.test.ts`: the banks, cars and arrivals, the reach, the refusals, the floors.
- `server/test/lift.test.ts`: rides through the real floor object (casino, ground, roof and back,
  everyone hearing where you are), refusals (far, same floor, a made-up floor, at a table, held),
  a stale move after a ride, a reconnect in another zone.
- `client/test/city.test.ts`: the casino's elevator clear of the lobby's furniture and reachable
  from the doors; the stalls, the valet stand, the pickup and the lots' doors; the roof's deck.
- `node scripts/e2e/city6.mjs <port> <dir> [dev] [game]`: every view of both zones on High and
  Low with draw calls, a ride on the dev floor; logged in with two players, the whole trip down,
  across the street, up to the roof, a lounger, and back, with the other player's view.
