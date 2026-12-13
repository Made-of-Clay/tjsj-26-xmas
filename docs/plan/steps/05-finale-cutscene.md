# Step 05 — Finale Cutscene (MVP scope)

Goal: after all tasks complete, the holy family walks the cleared, lamp-lit path to the manger.

## Context (all you need)

- Trigger: `all-tasks-complete` from step 04. If sheep shipped (step 08), they gate this — see step 08.
- Cast: Mary, Joseph, donkey. The birth is not staged in the manger — the family arrives and the ending card shows the swaddled baby. Spawn at town gate.
- Path: follow road sockets gate→manger (guaranteed by step 01). Cutscene walks the CLEARED road.
- All humans: simple toy-like arm movements. Same motion system as villager (step 03).
- Camera: player controls are zoom-only, but a SCRIPTED drift is allowed here — gentle zoom toward the stable.
- Star brightens at the end; the ending card shows the swaddled-baby portrait with Isaiah 9:6.

## Tasks

- [x] Placeholder figures: Mary, Joseph, donkey (vertex colors, toy proportions).
- [x] Compute cleared road path gate→manger from step 01 grid.
- [x] Auto-walk the path with toy arm movements; donkey walks beside/behind.
- [x] On arrival: warm emissive pulse from the stable (no crib mesh; the card carries the baby).
- [x] Star brighten (emissive intensity ramp); scripted camera drift toward stable (respect zoom-only rule for player input).
- [x] Finale card: procedural swaddled-baby portrait + Isaiah 9:6 + credits slots (from step 04).

## Done when

- From task completion to banner plays hands-free, feels warm and quiet, ~15–30s.
- Cutscene is skippable OR gracefully re-runnable on refresh (no persistence).
- Lint/fmt pass.
