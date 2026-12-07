# Step 03 — Villager Avatar & Movement

Goal: a villager the player clicks-to-move anywhere, with a slow-off-road feel and toy-like motion.

## Context (all you need)

- Player avatar = villager (concept: `src/models/concepts/player-avatar.jpg` — bearded innkeeper, welcoming gesture, apron). All humans use simple toy-like arm movements.
- Movement: click ANY tile → pathfind there. Deep-snow/off-road tiles slow the walk (fields), roads are brisk.
- Clicking a distant TASK object auto-paths adjacent to it, then performs it (the "perform" hook lands in step 04; this step provides the pathing + arrival + facing API).
- Grid data model comes from step 01. GLTF swap of the placeholder happens in step 06.

## Tasks

- [x] Placeholder villager mesh (toy proportions per concept: big head, robe, apron) with vertex colors.
- [x] Pathfinding on the grid (BFS/A*) over walkable tiles from step 01's data model.
- [x] Speed modifier by surface underfoot (road brisk, field/deep-snow slower) — value in config.
- [x] Smooth tile-to-tile motion with corner easing.
- [x] Toy motion placeholder: gentle bob + simple arm swing while moving; idle sway when still.
- [x] Public API: `moveTo(tile)`, `moveAdjacentTo(object)` + `arrived` / `facing` events.
- [x] Queue clicks gracefully (new click replaces current destination).

## Decisions

### Motion and pathing

- New `src/villager/`: `toyFigure.ts` (shared toy-proportioned figure builder), `Villager.ts` (pathing + motion + animation), `villagerStore.ts` (`getVillager`, following the world/input store pattern), `devGui.ts`.
- Pathfinding reuses `findWalkPath` from step 01 (Dijkstra over walkable cells, road cost 1 / snow cost 3). Clicking an unwalkable cell (house, stable) resolves the cheapest adjacent walkable cell, walks there and faces the clicked building.
- `moveTo(cell)` walks to a tile. `moveAdjacentTo({ cell, taskId })` picks the cheapest walkable neighbour of a task, walks there, faces the task and reports the `taskId` on arrival — this is the hook step 04 consumes. A new click replaces the current route immediately.
- Routes join tile centres with short quadratic corner cuts (`config.movement.cornerRadius` = 0.22 of a tile). Speed is sampled from the surface underfoot every frame: road `2.2` units/s; snow `2.2 × 0.55 = 1.21`. Speed eases at `acceleration` (9/s) so starts/stops never snap.
- Facing is quantised to the four grid directions and emitted when it changes; yaw eases at `turnRate` (14/s). Spawn is the gate centre, facing `gateDir` (into town).
- Toy motion: walk phase advances with distance travelled; arms and legs swing in opposition (`armSwing` 0.55 rad, `legSwing` 0.5 rad), the body bobs 0.02 units, and idle keeps a small bob/sway plus breathing arms. Figure height ≈ 0.48 units (0.8 scale) so people stay toy-small against the 0.46-high cottage walls.
- Figure: merged vertex-coloured parts (5 draw calls: body, two arms, two legs), one `MeshLambertMaterial({ vertexColors: true })`, casts shadows. `createToyFigure(spec)` takes robe/trim/apron/skin/hair/hat/beard/scale, so step 05's Mary and Joseph can reuse the same rig and motion via the optional constructor spec.
- API/events: `moveTo`, `moveAdjacentTo`, `spawn`, `cell`, `facing`, `isMoving`; `arrived` (`{ cell, facing, target, taskId }`), `facing` (`{ cell, dir }`) and `path-started` (`{ path, target, taskId }`). Later steps read the instance through `villagerStore`.
- Dev GUI "Villager": road speed, snow factor, corner radius, walk-to-stable, and an "arrive beside (hook test)" button.

## Verification

- Headless Chromium (SwiftShader), fixed seed `20261228` (gate `(4,0)`, stable `(8,7)`):
    - Spawns at `(4,0)` facing `2` (= `gateDir`, into town).
    - Click at the projected centre of snow field `(0,9)`: 14-cell path (10 road + 4 snow), `arrived` exactly at `(0,9)`; median speed 1.21 on snow and up to 2.20 on the road, confirming the surface modifier; 4 `facing` changes.
    - Click at road-corner `(9,7)`: arrives exactly there; median speed 2.20.
    - Limb animation while walking: arm-swing range 1.10 rad, leg range 1.00 rad, body bob range 0.020; left/right limbs are exact opposites.
    - Click `(0,0)`, then replace with `(1,0)` mid-walk: one arrival, at `(1,0)`.
    - `moveAdjacentTo(stable, "hook-test")`: stops adjacent at `(8,6)`, faces the stable (`2`) and reports `taskId`; a plain `moveTo(stable)` also approaches `(8,6)` and targets the stable.
    - Figure renders: hiding it changes 608 px (36×36 box) at zoom 1 and 3403 px (87×83) at max zoom, matching the ~0.48-unit figure plus shadow.
    - Phone 390×844: tap on field `(10,5)` moves and arrives there (touch routing intact).
    - No console errors or exceptions.
- `pnpm lint`, `pnpm fmt:check`, `pnpm exec tsc --noEmit` and `pnpm build` pass.

## Done when

- Clicking anywhere sends the villager on a sensible path; off-road visibly trundles.
- Arriving next to an object fires the hook step 04 needs (arrived + facing).
- Lint/fmt pass.
