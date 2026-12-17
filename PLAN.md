# PLAN.md — Starlight & Manger

Project-wide notes only. Work steps live in `steps/*.md`; read only the step being worked on.

## Game Overview

- **Description:** Cozy, isometric 2.5D puzzle-builder. Clear snow/brambles, lay lantern light, guide travelers to the manger.
- **Theme:** Christian origins of Christmas — hospitality, guiding light, humble gathering.
- **Aesthetic:** Warm glow against cold winter night; stylized low-poly, toy-like figures.
- **Objective:** Quiet assembly-style task completion. Zero-stress, non-competitive.
- **Concept art:** `src/models/concepts/town.jpg`, `player-avatar.jpg`, `shepherd-model.jpg`.

## Tech Stack (confirmed)

- Existing Three.js (r187) + Vite + TypeScript starter. Package manager: **pnpm**. Lint/fmt: **oxlint/oxfmt must pass**. TS strict; prefer function declarations (AGENTS.md).
- **OrthographicCamera**, fixed isometric angle. Controls: **zoom only** (wheel + pinch), no rotate/pan.
- **Screen-size dependent initial zoom** (small screens start zoomed in). Breakpoint values tuned in step 02.
- **Lighting:** emissive materials + `UnrealBloomPass` postprocessing; one directional moonlight + ambient fill. No dynamic per-lamp point lights.
- **Materials:** vertex colors on all models. No textures, no UV work.
- **Assets:** GLTF via `GLTFLoader` + `getLoadingManager` (stub already in `src/main.ts`).
- Dev tooling already wired: `stats.js`, `lil-gui` (dev-only tuning UI).
- Cleanup debt: ~~remove `console.log('delta', ...)` and dummy box in `src/main.ts`~~ — done in steps 01/02.

## World Generation (confirmed)

- **Full-map WFC** (Carcassonne-style tile constraints), **11×11 grid**.
- **6–8 unique tile types.** Gate→manger walkability guaranteed **inherently by tile socket constraints** — no post-generation repair pass.
- Exactly-one constraints needed for stable/manger tile and town-gate tile (exact tile enumeration + socket spec: step 01).
- **Fixed seed by default**; seed and every tunable live in **one config module** (`src/config.ts`), exposed via lil-gui in dev builds.

## Gameplay (confirmed)

- **Player = villager avatar** (concept: `player-avatar.jpg` — bearded innkeeper, welcoming gesture). All humans share simple toy-like arm movements.
- **Movement:** click-to-move anywhere on the map (grid pathfinding); deep-snow (off-road) tiles slow the walk.
- **Tasks:** clicking a distant task object auto-paths the villager adjacent, then performs it. **Single click completes** a task.
- **Counts (config):** ≈10 snow piles (road + field tiles), ≈8 bramble patches (off-road only), ≈8 lamps (along roads).
- **Completion order:** player's choice — dev "phases" are build milestones, not gameplay gates.
- **Win → finale (MVP):** auto-walk cutscene. Mary, Joseph & donkey spawn at town gate and walk the cleared, lamp-lit path to the manger; star brightens; camera drifts toward stable; finale card shows the swaddled baby with Isaiah 9:6. Full cutscene is **in MVP scope**.
- **Sheep (Phase 2, only if time permits):** ≈6 sheep near brambles/snow; found sheep **follow-the-leader** behind the villager. Sheep are **required-when-present**: if sheep are in the shipped build, all must be found before the finale triggers.

## UI & Copy

- Full framing: title card, finale card (swaddled baby + scripture verse), credits.
- **CONSTRAINT: no copy written without the user.** All text slots ship as visibly marked `TODO(copy)` until user-approved.

## Asset Pipeline

- AI concept → AI mesh generation → **human review checkpoints** → light optimization → vertex-color bake → GLTF into `/public/models`.
- Modeling skills/agents will be imported later; until then, gameplay ships on placeholder primitive meshes. **Shipping with placeholder art is acceptable** if the pipeline lags (gameplay first, art swaps until they land).
- Open: AI mesh tool choice (Meshy/Tripo/etc.); file naming conventions; full prop list (trees, fences per town.jpg). Poly budget resolved 2026-12-13: figures = hero ≤6k tris (Mary confirmed at 6,000, parts sum 5,170), props ≤2k — see docs/plan/steps/06-asset-manifest.md.

## Audio (roadmap)

1. MVP silent → 2. minimal SFX (click, lamp chime, sheep bleat) → 3. ambient wind loop + finale carol.
   Stage 2 shipped 2026-12-15 as synthesized Web Audio (`src/audio/sfx.ts`): no sampled assets, no attribution. Stage 3 deferred.

## Ship Target

- **Before Christmas 2026.** Desktop + mobile both usable; mobile perf is a check, not the priority (≥30fps mobile, 60fps desktop).
- Deploy: Firebase Hosting (`.firebaserc`/`firebase.json` exist).

## Step Order

1 → 2 → 3 → 4 → 5 (core chain) · 6 runs in parallel, swapping placeholders into 1–5 · 7 after 4+5 · 8 optional, last.

## Open Items

- ~~Exact tileset enumeration + socket definitions~~ — resolved in step 01, see `docs/plan/steps/01-world-wfc.md`.
- ~~Initial-zoom breakpoint values~~ — resolved in step 02, see `docs/plan/steps/02-camera-input.md`.
- AI mesh tool choice, prop list (step 06). ~~Poly budget~~ resolved 2026-12-13: figures = hero ≤6k tris, props ≤2k (docs/plan/steps/06-asset-manifest.md).
- ~~Audio sourcing + license (step 07)~~ — resolved 2026-12-15: synthesize SFX in Web Audio, no sampled assets. Stage 3 audio deferred.
- Every string of UI copy (user co-authors, step 04/05).
- Firebase Hosting deploy: user owns site ID + deploy (split out of step 07, 2026-12-15).
- Sheep spawn rule detail (step 08, only if built).
