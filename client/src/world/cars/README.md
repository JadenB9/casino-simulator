# client/src/world/cars: the valet's cars and your garage

Everything the cars slice draws on the ground floor. The city (`../city/`) lays the floor out: the
drive, the podium, the stalls, the street. This folder fills it with cars.

```ts
import { Cars, lotCars } from './world/cars/index.ts';

const cars = new Cars({ engine, world, now: serverNow, me: () => link.you?.id ?? null, onValet, onKeys });
engine.onFrame((dt) => cars.update(dt));  // hidden unless the camera is in ZONES.ground
link.subscribe((m) => cars.hear(m));      // the floor's `car` / `cars` messages
cars.setOwned(profile.owned, profile.name); // the garage shows what you own

// the city's parked cars: real models, one merged mesh per material (4 draw calls in all)
const lot = lotCars(stalls, cars.mats, { seed, collider });
```

| File | What |
|---|---|
| `specs.ts` | What the game knows about each car besides its model: its paint, where its driver sits and looks out from, its neon. |
| `sizes.ts` | Every car's size and wheels. Written by `scripts/assets-cars.mjs`; don't edit it. |
| `pack.ts` | Opens the models' files (`public/assets/models/cars/*.bin`: gzip, unpacked by the browser itself). |
| `models.ts` | The models: `loadLiteCars()` (every car's light one, with the floor), `loadCar(id)` (a full one, when it's called round, shown or driven), `carKit(id, light)`, and `MatBatch`: cars and fittings merged per material, the paint in the vertices. |
| `materials.ts` | One material per kind for every car: paint (clear coat and flake on High), glass, dark glass, lamps off and on, and one for all the rest, from a shared sheet of pictures. |
| `env.ts` | What the cars reflect: the street at night, or the showroom. |
| `valet.ts` | The attendant at the podium, and the cars called round, where drives.ts has them on the server's clock; a runner hands over the keys. `Rig` is one car that moves: light at once, full as soon as it's in. |
| `garage.ts` | The showroom across the street, drawn for the viewer from what they own, under a honeycomb of light tubes: the dearest car on the turntable, plinths and plaques, "Buy at the valet" for the rest. |
| `studio.ts` | The valet panel's turntable room (60 m below the floor, the camera borrowed while it's open). |
| `drives.ts` | How a called car drives in and out, clear of everything: in from the south lot's aisle and up the free lane to its curb space, out by the far lane into the north lot's. `timetable()` has the valet's cars wait for each other, the same for everyone (pure; `client/test/cars-drives.test.ts` sweeps every model along every path against the real floor's solids, the traffic and each other). |
| `layout.ts` | Stalls, the curb's spaces, the garage's bays and collection order (pure; `client/test/cars.test.ts`). |
| `lot.ts` | `lotCars()`: parked cars for any stalls. |
| `dev.html` | `?view=lineup`, `?car=<id>&yaw=` (`&lite`, `&on`), `?view=ground&at=stand\|lot\|garage\|street\|inside&owned=...` (window.dev.call(id), dev.back()). |

The models are made from openly licensed ones (CC BY 4.0, credited in docs/CREDITS.md):
`scripts/cars/sources.mjs` says which and how each is sorted into paint, glass, chrome and the
rest, `node scripts/assets-cars.mjs <folder of sources> [car...]` turns them into the game's files,
and `node scripts/car-pictures.mjs <dev port> [car...]` photographs them for the valet's panel
(`public/assets/cars/`). A new car needs a line in `sources.mjs`, `specs.ts` and the catalog
(shared/src/items.ts), a run of both scripts and its credit.

The server side: cars are bought with POST /shop/buy (a `casino_items` row, like any purchase), and
POST /shop/valet brings one you own round from the stand (server/src/cars.ts, floor/valet.ts,
shared/src/valet.ts). The panel is `client/src/ui/cars/valet.ts`.
