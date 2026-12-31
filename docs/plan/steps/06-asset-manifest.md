# Asset manifest (step 06)

Source of truth for what gets modeled vs. stays procedural. Vertex colors only (no textures/UVs) until MVP; textures are post-MVP. Procedural fallbacks remain for every GLB.

## Naming

- Location: `public/models/`
- Format: `snake_case.glb` (e.g. `figure_mary.glb`)
- Suggested prefixes: `figure_*` (characters), `prop_*` (task/set props), `scene_*` (set pieces) — confirm before first GLB lands.
- Current asset: `player_avatar.glb` (keep; accepted for now).

## Class/budget mapping (game override)

Game classes (user decision): hero / prop / background. Agent-modeling `pipeline/budgets.json` classes are `hero/prop/background` but its defaults assume textures and `vertex_colors_ok: false`; for this game override to **vertex colors only, no textures/UVs** and ignore texture gates. Binding budgets confirmed 2026-12-13, superseding the step-06 proposal “figures ≤1k” (it starved the first figure: Mary shipped 934 tris, faceted veil, box eyes).

| Class      | Game budget (confirmed) | Pipeline cap (budgets.json) | Notes                                        |
| ---------- | ----------------------: | --------------------------: | -------------------------------------------- |
| hero       |               ≤ 6k tris |           15k tris / 1.5 MB | figures; Mary = 6,000 total, parts sum 5,170 |
| prop       |               ≤ 2k tris |            3k tris / 300 KB | task/set props                               |
| background |            (TBD, small) |            800 tris / 80 KB | houses/gate/star                             |

> Binding numbers recorded 2026-12-13. Mary's part split + rework path: `docs/mary-model-brief.md` §13. Joseph/baby inherit hero ≤6k; donkey stays prop ≤2k — unless a spec says otherwise.

## Models to consider

| Asset                                              | Class      | Delivery                          | Fallback                                            | Status                   | Notes / touchpoints                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | ---------- | --------------------------------- | --------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `figure_villager.glb` (`player_avatar.glb` exists) | hero       | GLB (existing)                    | procedural toy figure (`src/villager/toyFigure.ts`) | keep/review              | Loaded by `src/villager/avatarFigure.ts`; rig names `Arm_L/Arm_R/Foot_L/Foot_R`.                                                                                                                                                                                                  |
| `figure_mary.glb`                                  | hero       | GLB                               | procedural figure                                   | hero pass done           | Finale traveler (`src/finale/finale.ts`). 2026-12-11 prop-budget pass (934 tris) superseded by the 2026-12-13 hero pass: 3,234 tris / 61.2 kB, front IoU 0.968, left 0.927 (incl. the user-requested pregnant belly), `check_asset.py` ship (`docs/mary-model-brief.md` §13–§14). |
| `figure_joseph.glb`                                | hero       | GLB                               | procedural figure                                   | TODO                     | Finale traveler.                                                                                                                                                                                                                                                                  |
| `figure_baby.glb`                                  | hero       | GLB                               | procedural swaddled baby (`src/finale/cast.ts`)     | TODO                     | Finale card portrait only (not staged in the manger). Procedural fallback renders until the GLB lands.                                                                                                                                                                            |
| `figure_donkey.glb`                                | prop       | GLB                               | procedural figure/shape                             | TODO                     | Finale traveler; quadruped rig differs from humanoid - decide rig/animation.                                                                                                                                                                                                      |
| `prop_torch.glb` (optional)                        | prop       | **procedural for now** (was lamp) | procedural torch                                    | TODO                     | Task kind is `lamp` in code (`src/tasks/types.ts`, store, scatter, effects, meshes). Visual must become a **flame torch** (no lamps in Jesus' day). Flame effect later. Keep kind/id stable; only change visuals/name.                                                            |
| `prop_snow_pile.glb` (optional)                    | prop       | procedural                        | procedural snow pile                                | keep procedural          | `src/tasks/taskMeshes.ts` `snowPileGeometry()`.                                                                                                                                                                                                                                   |
| `prop_brambles.glb` (optional)                     | prop       | procedural                        | procedural brambles                                 | TODO (procedural rework) | Rework to **clustered hexagonal prisms** per pile (`src/tasks/taskMeshes.ts` `brambleGeometry()`).                                                                                                                                                                                |
| `scene_stable.glb`                                 | prop       | procedural for now                | procedural stable                                   | procedural for now       | `src/world/renderWorld.ts` `addStable()`.                                                                                                                                                                                                                                         |
| `scene_gate.glb`                                   | background | procedural for now                | procedural gate                                     | procedural for now       | `src/world/renderWorld.ts` `addGate()`.                                                                                                                                                                                                                                           |
| `scene_star.glb`                                   | background | procedural for now                | procedural star/sprite                              | procedural for now       | `src/world/renderWorld.ts` `addStar()`.                                                                                                                                                                                                                                           |
| `scene_house.glb` / house props                    | background | procedural for now                | procedural house                                    | procedural for now       | `src/world/renderWorld.ts` `addHouse()`. Decide if houses become tile GLBs or stay instanced/procedural.                                                                                                                                                                          |
| Tileset (road/field/house tiles)                   | background | procedural                        | procedural tiles                                    | keep procedural          | Step 01 inventory; vertex-colored merged meshes.                                                                                                                                                                                                                                  |
| Trees / snow mounds                                | background | procedural                        | instanced procedural                                | keep procedural          | `src/world/renderWorld.ts`.                                                                                                                                                                                                                                                       |

> 2026-12-30: user direction — house tiles now read via a procedural canvas
> **texture atlas** (`src/world/buildingTextures.ts`) on a deliberately simple
> mesh (`src/world/buildingGeometry.ts`), resembling
> `src/models/concepts/village-orthographic.jpeg`. This supersedes the
> "vertex colors only" rule for house tiles (camera is too distant for mesh
> detail); window panes glow through an emissive map into the bloom pass.
> Same-day follow-up: the stable was restyled to `concepts/stable.jpeg` on the
> same atlas (plank walls whose gaps leak lantern light, king-post truss,
> stone bases, hay, eave straw tufts, hanging lantern). Its procedural crib
> was removed — the manger ships inside `baby-jesus.glb`, which the finale
> now rests on the straw bed (`MANGER_LOCAL` y 0.16 → 0.062). Gate remains
> vertex-coloured.

## Not-a-model / code changes needed

- [ ] Rename lamp visuals to torch (procedural) while keeping task kind `lamp` stable (or migrate deliberately). Touch: `taskMeshes.ts`, `effects.ts` (burst color/name), any labels.
- [ ] Rework bramble procedural to clustered hexagonal prisms.
- [ ] Drop stale `/models/cheese.glb` comment in `src/main.ts`.
- [ ] When a GLB lands: load through `GLTFLoader`/loading manager path, keep procedural fallback on missing/error; swap behind existing pattern.
- [ ] Record AI mesh tool + exact settings when chosen (step 06 open item).
- [ ] Human review checkpoint per asset batch before marking accepted.

## Review checkpoints (step 06)

1. Tileset meshes — N/A (procedural, kept).
2. Figures: villager, Mary, Joseph, donkey, baby.
3. Task props: snow pile, bramble, torch (lamp replacement).
4. Scene set pieces: stable/manger, town gate, star, house props.

User handles model generation; agent handles procedural modeling/swaps. Update this file when a GLB is reviewed and copied into `public/models/`.
