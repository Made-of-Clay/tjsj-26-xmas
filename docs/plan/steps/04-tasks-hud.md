# Step 04 — Task Objects, Completion & HUD

Goal: scatter tasks, complete them with one adjacent click, track state, show counters.

## Context (all you need)

- Counts in config: ≈10 snow piles, ≈8 brambles, ≈8 lamps.
- Placement rules: snow on road + field tiles; brambles ONLY off-road; lamps along roads.
- Single click completes a task (villager already adjacent via step 03's auto-path).
- Completion order is free — no phases in gameplay. Win = all core tasks (snow, brambles, lamps) done → triggers step 05 finale.
- Lighting: lit lamp = emissive material swap (bloom makes it glow; see step 02/07). Register each lit lamp as a glow-mote emitter for step 07.
- UI: HUD counters now; full framing (title/verse/credits) is part of this step's slots.
- **CONSTRAINT: no copy without the user.** Every string is a visibly marked `TODO(copy)` placeholder until approved.

## Tasks

- [ ] Random scatter per config counts, respecting placement rules (seeded — reuse world seed source).
- [ ] Placeholder meshes: snow pile, bramble patch, unlit lamp post (vertex colors).
- [ ] Task interaction: villager arrives adjacent → single click (or click-while-arriving) clears/lights.
- [ ] Clear feedback: small particle burst placeholder + mesh removal / emissive swap for lamps.
- [ ] Task registry + game state machine; emit `all-tasks-complete` for step 05.
- [ ] HUD (DOM overlay): counters for snow x/y, lamps lit x/y (sheep counter added in step 08 if built).
- [ ] Title card, finale banner, credits: structural slots only, all text `TODO(copy)`.

## Done when

- A full run: scatter → clear everything → `all-tasks-complete` fires, counters hit zero/complete.
- No user-facing string exists that isn't `TODO(copy)`.
- Lint/fmt pass.
