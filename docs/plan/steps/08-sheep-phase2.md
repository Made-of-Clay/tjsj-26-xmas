# Step 08 — Sheep (Phase 2, ONLY if time permits)

Goal: optional sheep collection with follow-the-leader charm. Build only after steps 01–07 are done and shipped-safe.

## Context (all you need)

- Sheep are a dev-phase feature, NOT a gameplay gate by phase — but **required-when-present**: if sheep are in the shipped build, ALL must be found before the finale triggers (step 05 must check).
- ≈6 sheep (config). Spawn near brambles/snow patches (exact spawn rule: decide here).
- Found sheep join a follow-the-leader trail behind the villager.
- All humans/animals: toy-like motion.

## Tasks

- [ ] Sheep placeholder mesh (toy proportions, vertex colors).
- [ ] Scatter ≈6 near brambles/snow per config; rule documented here.
- [ ] Discovery: villager adjacent + click → bleat placeholder + join trail.
- [ ] Follow-the-leader: trail queue behind villager with spacing + waddle motion.
- [ ] HUD sheep counter (slot reserved in step 04).
- [ ] Wire gating: `all-tasks-complete` now requires sheep complete too (only when sheep feature is enabled in config — feature flag).

## Done when

- Sheep trail reads adorable, never tangles or clips through the villager.
- Feature flag OFF reproduces exact MVP behavior.
- Lint/fmt pass.
