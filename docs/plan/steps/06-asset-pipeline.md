# Step 06 — Asset Pipeline (parallel with 01–05)

Goal: replace placeholders with AI-generated low-poly vertex-colored GLTF assets.

## Context (all you need)

- Pipeline: AI concept (`src/models/concepts/*.jpg`) → AI mesh gen → **human review checkpoints** → light optimization → vertex-color bake → GLTF → `/public/models`.
- Modeling skills/agents will be imported later — until then this step blocks nothing; game ships on placeholders if needed (confirmed acceptable).
- Vertex colors ONLY — no textures/UVs. Poly budget (confirmed 2026-12-13): figures = hero ≤6k tris each, props ≤2k, background TBD-small. The earlier “figures ≤1k” proposal starved the first figure — Mary shipped 934 tris (faceted veil, 12-tri box eyes). Binding numbers: 06-asset-manifest.md; Mary's part split + rework path: docs/mary-model-brief.md §13.
- GLTF loading via `GLTFLoader` + `getLoadingManager` (stub pattern already in `src/main.ts`).

## Tasks

- [ ] Confirm AI mesh tool (Meshy/Tripo/etc.) and record the choice + settings here.
- [ ] Finalize prop list from `town.jpg` (trees, fences, houses, well…) + asset naming conventions.
- [ ] Generate tileset meshes (from step 01's final inventory) — first review checkpoint with user.
- [ ] Generate figures: villager, Mary, Joseph, donkey, baby — review checkpoint (style must match `player-avatar.jpg` toy look).
- [ ] Generate task props: snow pile, bramble, lamp post — review checkpoint.
- [ ] Generate scene set pieces: stable/manger, town gate, star, house props — review checkpoint.
- [ ] Optimize + bake vertex colors + export GLTF into `/public/models` with consistent naming.
- [ ] Swap placeholders out in steps 01–05 behind the existing loading manager.

## Done when

- All shipped meshes are vertex-colored, on budget, and user-reviewed.
- Placeholders remain as instant fallback if any asset is missing at load time.
- Lint/fmt pass.
