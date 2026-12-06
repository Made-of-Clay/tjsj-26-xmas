# Step 01 — World Generation (WFC town)

Goal: generate an 11×11 town via WFC from a 6–8 tile prototype set, rendered as placeholder meshes. Everything downstream reads the same grid data model.

## Context (all you need)

- Full-map WFC, Carcassonne-style tiles. Connectivity gate→manger must be inherent to tile sockets — no regenerate-until-valid loop.
- Fixed seed by default; all tunables in one config module (`src/config.ts`); expose seed + reroll via lil-gui (dev only).
- Vertex colors only. Materials: emissive + bloom pipeline comes later (step 02/07); keep tiles simple lambert/vertex-color now.
- Remove the dummy box from `src/main.ts` as part of introducing the real scene.

## Tasks

- [x] Create `src/config.ts`: seed, grid size (11), task counts, zoom values, speeds. Single source of truth for all tunables.
- [x] Define tile inventory + socket spec (see Decisions).
- [x] Decide uniqueness constraints: exactly one stable tile, exactly one gate tile per map.
- [x] Decide gate placement rule (resolved: random non-corner rim cell, stable ≥2 cells from the rim).
- [x] Implement WFC solver (small hand-rolled solver: AC-3 propagation, weighted min-entropy observation, chronological backtracking).
- [x] Emit grid data model: per-cell tile type, road sockets, surface class (road / field), walkable.
- [x] Render placeholder tiles: colored low boxes/primitives with vertex colors; roads visually distinct from fields.
- [x] lil-gui "reroll" button (dev) — reseed + regenerate live; plus a seed validator button.

## Decisions

### Tileset (8 types, 32 variants)

| type            | variants                                     | notes                                                                                     |
| --------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `field`         | 1                                            | empty snow, props (pines/mounds) added at render time                                     |
| `house`         | 4 standalone + 4 paired halves + 4 lane-ends | 2-cell buildings use `building` sockets on both halves                                    |
| `road-straight` | 2                                            | N–S, E–W                                                                                  |
| `road-corner`   | 4                                            | one per turn                                                                              |
| `road-t`        | 4                                            | one per missing side                                                                      |
| `road-cross`    | 1                                            | only when a cell meets 4 paved edges (incl. lane-house driveways); not guaranteed per map |
| `stable`        | 4                                            | one per road-approach direction                                                           |
| `gate`          | 4                                            | one per road-approach direction                                                           |

### Sockets

- Edge alphabet: `field` | `road` | `building`. Opposite edges match only when equal.
- Free WFC pool is field + house. Roads, stable and gate have weight 0 and exist only as pins, so free roads can never appear (no orphan roads, no repair pass).
- A house pins nothing: houses are only offered on cells orthogonally adjacent to a paved cell, and lane-end houses carry exactly one road edge.
- Because road sockets only ever point at pinned road cells, free field/house cells cannot contradict a pin. The solver is therefore a weighted per-cell sampler today, but the propagation/backtracking machinery supports richer socket alphabets later.

### Connectivity and placement (before WFC)

1. Gate: random non-corner rim cell; its road edge is the outward side.
2. Stable: random interior cell ≥2 cells from the rim and ≥11 Manhattan from the gate, so the road tree stretches across the map.
3. Grow a thick, self-avoiding road trunk gate→stable; add bounded side lanes (attempts/length capped in config) ending in lane-end houses.
4. Pin every committed cell (road tile masks, lane house, stable, gate) as its single variant, then let WFC fill the remaining field/house cells.
5. Trunk is re-derived with `findRoadPath` after assembly and stored on the grid; a map that fails is retried with a derived seed (max 60 attempts).

Uniqueness of gate and stable is by construction, not a constraint in the solver.

### Determinism

- `mulberry32` RNG; per-attempt derived seeds (`seed + attempt·0x9e3779b1`).
- The effective seed is reported back on `WorldGrid.seed`, so a rerolled map is reproducible from its own number.

### Data model (the API later steps consume)

`WorldGrid` (`src/world/types.ts`): `seed`, `size`, `tileSize`, `cells[]` (`tile`, `roads`, `buildings`, `rotation`, `surface`, `walkable`, `building`), `gate`+`gateDir`, `stable`, `trunk`.
`grid.ts` helpers: `cellAt`, `neighboursOf`, `cellToWorld`, `worldToCell`, `findRoadPath`, `findWalkPath`.
`worldStore.ts`: `getWorld`/`setWorld`/`hasWorld` so steps 02–08 never import the generator directly.

### Rendering (placeholder)

- Vertex colors only, one shared `MeshLambertMaterial` per group, geometry cached per variant/shade key, one merged mesh per cell.
- Props: instanced pines and snow mounds on ~34% of field cells (pines ~24%, mounds ~10%), placed from the cell hash (stable across frames). Pines are sized to stand just above a house roof so clusters read from the default camera.
- Landmarks read at a glance: the stable is an open timber shelter with a hay floor, warm manger and guiding star above the straw roof; the gate has stone pillars, caps, two lanterns per pillar and a wider arch. Both carry a snow ridge cap, as do house roofs.
- Lighting is one cool directional moonlight plus a cool ambient fill (config-driven, shadow frustum ±9). The old template point light and the large ground plane are gone, so there is no hotspot and no oversized board shadow; tile meshes still cast and receive shadows.
- Camera is a temporary perspective nudge only; the isometric orthographic camera is step 02.

## Verification

- Headless 300-seed run (`validateSeeds`, also exposed as the dev-GUI "✅ validate seeds" button), seeds 20261224–20261323: 0 failures. Road cells 19–36 (p50 35), houses 5–27 (p50 17), trunk 12–28 nodes (p50 14), `road-cross` 0–3 (p50 0), gate→stable Manhattan distance 11–15 (p50 11).
- Default seed 20261228 places gate `(4,0)` and stable `(8,7)` with a road path between them; the town spans rows 0–10 and columns 1–10 and uses all four quadrants `[11,8,11,17]`, so no quadrant is empty.
- Render smoke test (headless Chromium, seed 20261228): no console errors; sampling projected cell centres shows warm road surfaces on every road variant and cool snow on field cells; gate and stable are both in frame and their crops differ from house crops in hue and brightness (gate peak ~171 luminance, stable ~177).
- `pnpm lint`, `pnpm fmt:check` and `pnpm exec tsc --noEmit` pass.

## Done when

- Fixed seed reliably yields a town with exactly one stable + one gate and an inherent walkable road path between them.
- Grid data model is the API other steps consume (no rendering knowledge in it).
- `pnpm lint` + `pnpm fmt:check` pass.
