# LAST SHELTER: ISLAND

A semi-realistic survival open-world game. You are stranded on Raven Island — a small
island town swallowed by an outbreak. Rebuild the shelter, gather supplies, repair your
van and get out.

Runs in the browser. Built with **Three.js + Vite**. No external art assets — the
entire world, architecture, characters and props are procedurally generated, so there is
nothing to license and nothing to download.

## Run

```bash
npm install
npm run dev     # play at http://localhost:5173
npm run build   # production bundle (dist/)
```

## Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Sprint (drains stamina) |
| Space | Jump |
| Mouse | Look (click the screen first to capture it) |
| F / Left Mouse | Attack (melee knife or sidearm) |
| E | Interact (pick up loot, rest at bed, open garage/workshop) |
| G | Toggle van drive mode |
| I | Inventory |
| C | Crafting |
| R | Shelter upgrades |
| V | Vehicle (van repair) |
| Q | Quest log |
| M | Big map |
| L | Toggle flashlight |
| Esc / P | Pause menu |

## Systems

- **Survival** — Health / hunger / thirst drain over time; food and water restore them.
- **Inventory** — 24 slots, stacked items, click to use/equip.
- **Crafting** — Bandages, medkits, ammo, flashlight, fuel cans.
- **Shelter** — 8 upgrades (windows, roof, door, fence, generator & lights, water tank,
  workshop, bunker) that visually change the mansion. Generator lights turn on at night.
- **Zombies** — 6 types (normal, swift, heavy, night walker, weak, infected brute) with patrol/chase/attack AI,
  distance-based culling and night-time aggression.
- **Companions** — Dane (mechanic) and Mara (doctor) follow you and rest in the shelter.
- **Vehicle** — A rusty van in the garage; repair engine/body/tires/fuel tank, then drive
  it to the airport.
- **Day / night cycle** — the sun moves, zombies get more active at night.
- **Weather** — clear / cloudy / rain / fog, with fog + rain particle effects.
- **Quests** — 7 main-story missions plus side missions (side: notes, garden, fence,
  ammo, rest).
- **Save / load** — slot-based localStorage save with autosave every 20 seconds.
- **Intro & outro cinematic** — camera-flight intro with dialogue, plus win/lose end screens.

## Map layout (9 zones)

- **Raven Mansion** (center) — your base: mansion, garage, workshop, pool, garden, bed.
- **Kestrel Crossing** (west) — city: supermarket, pharmacy (medicine), school, houses.
- **Whisperwood** (southwest) — forest: cabin, trees, rocks.
- **Ashford Yards** (east) — industrial: warehouse, machine junk, notes.
- **Raven Barracks** (southeast) — military: tank, dorms, ammo, heavy zombies.
- **Driftline Docks** (southwest coast) — beach & port: fuel, debris, loot.
- **Coral Hotel** (southwest coast) — faded hotel, interior, loot.
- **Research Center** (east) — the lab behind the outbreak: notes, samples, loot.
- **Raven Field Airport** (north) — runway, control tower, hangar, plane.

## Story & missions (v3.1)

- **5 chapters** — (1) Survive the Night, (2) The Long Repair, (3) The Outbreak, (4) Fix the Fleet, (5) Escape.
- **22 quests** — 9 main-story missions in a prerequisite-gated chain + 13 side missions.
- **Dialogue** — Dane & Mara speak at chapter changes, zone discovery, night siege, resource shortage, quest start/completion.
- **Airport endgame** — plane parts → fuel → prep → drive to the airport → ambush → escape cinematic.
- **Map & quest log** — 9 zones, discovered vs. unknown (`???`), vehicles, shelter, quest progress.
- **Save / load** — story progress (chapter, discovered zones, plane state, seen dialogues) persists with the rest.

## Story & visuals (v3.2)

- **Weather & atmosphere** — dynamic day/night cycle (clear / cloudy / rain / fog),
  drifting clouds, visible rain streaks, dust motes, stars in the night sky,
  wind-swaying tree canopies.
- **Per-zone environment dressing** — abandoned cars, wrecked tank, broken signs,
  runway lights, dock pier, hotel palm trees & sign, research antenna, barrels,
  crates, fences, rubble — one unique prop set per zone.
- **Positional audio** — wind, rain, port waves, generator hum, engine hum,
  zombie moans (distance + pan), plus footsteps, footprints and tire/tank trails.
  No background music by design.
- **3D cinematic ending** — the player and both companions run to the plane, the
  engine starts, the plane rolls, climbs out of the runway, camera pulls away, and
  the end screen appears.
- **Low / Medium / High quality tiers** — Low suppresses rain/dust/stars and shadows,
  Medium is balanced, High adds more detail (1000 streaks, 1.0 shadow map size).

All models are still procedural (Three.js primitives); no external art assets are
used, so there is nothing to license and nothing to download.

## Project layout

```
src/
  main.js       — game bootstrap, loop, state, save/load
  world.js      — terrain, water, roads, buildings, props, loot
  player.js     — character controller + camera
  zombies.js    — zombie types, spawns and AI
  companions.js — Dane & Mara AI
  combat.js     — weapons, melee & pistol
  vehicles.js   — van (repair / drive)
  shelter.js    — shelter upgrades + visual changes
  quests.js     — quest data & tracker
  weather.js    — day/night, fog & rain
  effects.js    — rain streaks, dust motes, clouds, stars (quality-aware)
  props.js      — per-zone set dressing (cars, wrecks, signs, runway, docks...)
  trails.js     — footprint trail + tire/tank marks (fades out)
  items.js      — inventory model
  quests.js     — quest system
  visibility.js — line-of-sight
  input.js      — keyboard/mouse
  ui.js         — HUD, menus, panels, minimap
  audio.js      — procedural WebAudio SFX
  util.js       — math helpers
  config.js     — items, recipes, upgrades, zones
```

## Notes

- The game is a slice of a much larger survival game: procedurally generated low-poly
  world, no characters/models beyond procedural primitives, and a small zombie roster.
  Natural next steps: swap procedural meshes for licensed external models, add more
  buildings and content, and run Low/Medium/High perf comparisons in a real browser.
  All models and props are procedural; no external art assets are included.
