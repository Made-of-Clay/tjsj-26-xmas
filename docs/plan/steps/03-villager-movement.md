# Step 03 — Villager Avatar & Movement

Goal: a villager the player clicks-to-move anywhere, with a slow-off-road feel and toy-like motion.

## Context (all you need)

- Player avatar = villager (concept: `src/models/concepts/player-avatar.jpg` — bearded innkeeper, welcoming gesture, apron). All humans use simple toy-like arm movements.
- Movement: click ANY tile → pathfind there. Deep-snow/off-road tiles slow the walk (fields), roads are brisk.
- Clicking a distant TASK object auto-paths adjacent to it, then performs it (the "perform" hook lands in step 04; this step provides the pathing + arrival + facing API).
- Grid data model comes from step 01. GLTF swap of the placeholder happens in step 06.

## Tasks

- [ ] Placeholder villager mesh (toy proportions per concept: big head, robe, apron) with vertex colors.
- [ ] Pathfinding on the grid (BFS/A*) over walkable tiles from step 01's data model.
- [ ] Speed modifier by surface underfoot (road brisk, field/deep-snow slower) — value in config.
- [ ] Smooth tile-to-tile motion with corner easing.
- [ ] Toy motion placeholder: gentle bob + simple arm swing while moving; idle sway when still.
- [ ] Public API: `moveTo(tile)`, `moveAdjacentTo(object)` + `arrived` / `facing` events.
- [ ] Queue clicks gracefully (new click replaces current destination).

## Done when

- Clicking anywhere sends the villager on a sensible path; off-road visibly trundles.
- Arriving next to an object fires the hook step 04 needs (arrived + facing).
- Lint/fmt pass.
