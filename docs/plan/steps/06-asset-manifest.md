# Asset manifest (step 06)

Source of truth for what gets modeled vs. stays procedural. Vertex colors only (no textures/UVs) until MVP; textures are post-MVP. Procedural fallbacks remain for every GLB.

## Naming

- Location: `public/models/`
- Format: `snake_case.glb` (e.g. `figure_mary.glb`)
- Suggested prefixes: `figure_*` (characters), `prop_*` (task/set props), `scene_*` (set pieces) — confirm before first GLB lands.
- Current asset: `player_avatar.glb` (keep; accepted for now).

## Class/budget mapping (game override)

Game classes (user decision): hero / prop / background. Agent-modeling `pipeline/budgets.json` classes are `hero/prop/background` but its defaults assume textures and `vertex_colors_ok: false`; for this game override to **vertex colors only, no textures/UVs** and ignore texture gates. Bind budgets to game intent (step 06 proposed props ≤2k / figures ≤1k) but confirm against pipeline caps before export.

| Class      | Game budget (proposal) | Pipeline cap (budgets.json) | Notes                        |
| ---------- | ---------------------: | --------------------------: | ---------------------------- |
| hero       |              ≤ 1k tris |           15k tris / 1.5 MB | figures; keep well under cap |
| prop       |              ≤ 2k tris |            3k tris / 300 KB | task/set props               |
| background |           (TBD, small) |            800 tris / 80 KB | houses/gate/star             |

> Confirm the binding budget (proposal vs pipeline cap) before modeling; record the chosen numbers here.

## Models to consider

| Asset                                              | Class      | Delivery                          | Fallback                                            | Status                   | Notes / touchpoints                                                                                                                                                                                                    |
| -------------------------------------------------- | ---------- | --------------------------------- | --------------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `figure_villager.glb` (`player_avatar.glb` exists) | hero       | GLB (existing)                    | procedural toy figure (`src/villager/toyFigure.ts`) | keep/review              | Loaded by `src/villager/avatarFigure.ts`; rig names `Arm_L/Arm_R/Foot_L/Foot_R`.                                                                                                                                       |
| `figure_mary.glb`                                  | hero       | GLB                               | procedural figure                                   | TODO                     | Finale traveler (`src/finale/finale.ts`).                                                                                                                                                                              |
| `figure_joseph.glb`                                | hero       | GLB                               | procedural figure                                   | TODO                     | Finale traveler.                                                                                                                                                                                                       |
| `figure_baby.glb`                                  | hero       | GLB                               | procedural/simple prop                              | TODO                     | Manger/ finale; scale small.                                                                                                                                                                                           |
| `figure_donkey.glb`                                | prop       | GLB                               | procedural figure/shape                             | TODO                     | Finale traveler; quadruped rig differs from humanoid - decide rig/animation.                                                                                                                                           |
| `prop_torch.glb` (optional)                        | prop       | **procedural for now** (was lamp) | procedural torch                                    | TODO                     | Task kind is `lamp` in code (`src/tasks/types.ts`, store, scatter, effects, meshes). Visual must become a **flame torch** (no lamps in Jesus' day). Flame effect later. Keep kind/id stable; only change visuals/name. |
| `prop_snow_pile.glb` (optional)                    | prop       | procedural                        | procedural snow pile                                | keep procedural          | `src/tasks/taskMeshes.ts` `snowPileGeometry()`.                                                                                                                                                                        |
| `prop_brambles.glb` (optional)                     | prop       | procedural                        | procedural brambles                                 | TODO (procedural rework) | Rework to **clustered hexagonal prisms** per pile (`src/tasks/taskMeshes.ts` `brambleGeometry()`).                                                                                                                     |
| `scene_stable.glb`                                 | prop       | procedural for now                | procedural stable                                   | procedural for now       | `src/world/renderWorld.ts` `addStable()`.                                                                                                                                                                              |
| `scene_gate.glb`                                   | background | procedural for now                | procedural gate                                     | procedural for now       | `src/world/renderWorld.ts` `addGate()`.                                                                                                                                                                                |
| `scene_star.glb`                                   | background | procedural for now                | procedural star/sprite                              | procedural for now       | `src/world/renderWorld.ts` `addStar()`.                                                                                                                                                                                |
| `scene_house.glb` / house props                    | background | procedural for now                | procedural house                                    | procedural for now       | `src/world/renderWorld.ts` `addHouse()`. Decide if houses become tile GLBs or stay instanced/procedural.                                                                                                               |
| Tileset (road/field/house tiles)                   | background | procedural                        | procedural tiles                                    | keep procedural          | Step 01 inventory; vertex-colored merged meshes.                                                                                                                                                                       |
| Trees / snow mounds                                | background | procedural                        | instanced procedural                                | keep procedural          | `src/world/renderWorld.ts`.                                                                                                                                                                                            |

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
