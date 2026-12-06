# Step 05 — Finale Cutscene (MVP scope)

Goal: after all tasks complete, the holy family walks the cleared, lamp-lit path to the manger.

## Context (all you need)

- Trigger: `all-tasks-complete` from step 04. If sheep shipped (step 08), they gate this — see step 08.
- Cast: Mary, Joseph, donkey (baby revealed at the manger). Spawn at town gate.
- Path: follow road sockets gate→manger (guaranteed by step 01). Cutscene walks the CLEARED road.
- All humans: simple toy-like arm movements. Same motion system as villager (step 03).
- Camera: player controls are zoom-only, but a SCRIPTED drift is allowed here — gentle zoom toward the stable.
- Star brightens at the end; banner appears. All text is `TODO(copy)` until user-approved.

## Tasks

- [ ] Placeholder figures: Mary, Joseph, donkey, baby-in-manger (vertex colors, toy proportions).
- [ ] Compute cleared road path gate→manger from step 01 grid.
- [ ] Auto-walk the path with toy arm movements; donkey walks beside/behind.
- [ ] On arrival: baby reveal at manger, warm emissive pulse from stable.
- [ ] Star brighten (emissive intensity ramp); scripted camera drift toward stable (respect zoom-only rule for player input).
- [ ] Finale banner + verse + credits slots (from step 04) revealed; all `TODO(copy)`.

## Done when

- From task completion to banner plays hands-free, feels warm and quiet, ~15–30s.
- Cutscene is skippable OR gracefully re-runnable on refresh (no persistence).
- Lint/fmt pass.
