# Step 07 — Polish: VFX, Bloom, Performance, Audio (after 04+05)

Goal: make the night feel warm — snowfall, glow, performance floor, optional audio.

## Context (all you need)

- Lighting: TSL node materials + a `bloom()` node in `RenderPipeline` (full migration 2026-12-15); one directional moonlight + ambient.
- VFX chosen: GPU sprite snowfall, glow motes near lit lamps and task-clear bursts, all drawn with instanced `SpriteNodeMaterial`. Lit lamps registered as emitters in step 04.
- Performance floor: 60fps desktop, ≥30fps mobile (checked, not the priority). `stats.js` is wired.
- Audio roadmap: MVP silent → minimal SFX → ambient loop + finale carol. Decision 2026-12-15: stage 2 SFX are synthesized in Web Audio (`src/audio/sfx.ts`, no sampled assets, no attribution); stage 3 (wind + carol) deferred.
- Deploy decision 2026-12-15: Firebase Hosting is its own later step; the user handles the real site ID and deploy. No deploy in this step.
- Visual decision 2026-12-15: warm but restrained bloom, gradient night dome with a star field; all knobs in `src/config.ts` + lil-gui.
- Renderer decision 2026-12-15: full TSL migration — `WebGPURenderer` (WebGL2 fallback), node materials for sky/snow/motes/bursts/flame and node-based bloom.
- GPU/browser debugging lessons from the WebGPU corruption investigation: `docs/lessons-learned.md`.

## Tasks

- [x] GPU sprite snowfall across the scene (~1 draw call), gentle drift, respects zoom range.
- [x] Glow motes rising/drifting near each lit lamp emitter.
- [x] Task-clear burst particles (snow poof, bramble snap, lamp chime sparkle).
- [x] Bloom tuning: threshold/strength tuned so lit torch flames glow warmly; the dark body and cool snow stay crisp.
- [x] Night sky: gradient/dome + brightening star hook from step 05.
- [x] Mobile perf pass: pixel ratio cap, draw call audit, shadow settings, stats.js profile.
- [x] Audio stage 2: minimal SFX (click, lamp chime, sheep bleat) — synthesized Web Audio; bleat is ready for step 08's sheep.
- [ ] Audio stage 3 (only if time): ambient wind loop + finale carol — deferred.
- [ ] Firebase Hosting deploy + preview channel sanity check on a phone — separate user-owned step.

## Fixes folded in

- Torch clicks: the thin torch mesh was easy to miss, so a click on its tile now resolves to the pending task; arriving on a task tile also clears it. Verified in headless Chromium: an off-mesh tile click lights the torch and increments the counter.
- Torch glow: body and flame head are separate meshes, so only the head receives the TSL flame material and bloom; the stake stays dark. Verified in headless Chromium.
- Full TSL migration: sky dome, stars, snow, motes, task bursts and torch flames now use `three/webgpu` + `three/tsl`; bloom runs as a `RenderPipeline` node. Verified under the WebGL2 fallback in headless Chromium (no runtime errors).
- Instanced VFX buffers: snow, stars, motes and bursts now use `InstancedBufferAttribute`. Plain `BufferAttribute` gave WebGL divisor 0, so each sprite vertex sampled a different flake and six snowflakes stretched into a giant glowing half-circle; the regression is gone in headless Chromium.

## Done when

- Scene reads warm-glow-on-cold-night like `town.jpg` at 60fps desktop / ≥30fps mid mobile.
- Deployed build playable on phone via Firebase preview.
- Lint/fmt pass.
