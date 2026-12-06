# Step 07 — Polish: VFX, Bloom, Performance, Audio (after 04+05)

Goal: make the night feel warm — snowfall, glow, performance floor, optional audio.

## Context (all you need)

- Lighting: emissive + `UnrealBloomPass` (decided in main plan); one directional moonlight + ambient.
- VFX chosen: GPU-point snowfall + glow motes near lit lamps + task-clear bursts. Lit lamps registered as emitters in step 04.
- Performance floor: 60fps desktop, ≥30fps mobile (checked, not the priority). `stats.js` is wired.
- Audio roadmap: MVP silent → minimal SFX → ambient loop + finale carol. Sourcing/license: open — resolve here.

## Tasks

- [ ] GPU-point snowfall across the scene (~1 draw call), gentle drift, respects zoom range.
- [ ] Glow motes rising/drifting near each lit lamp emitter.
- [ ] Task-clear burst particles (snow poof, bramble snap, lamp chime sparkle).
- [ ] Bloom tuning: threshold/strength so lamp windows + star bloom, snow stays cool.
- [ ] Night sky: gradient/dome + brightening star hook from step 05.
- [ ] Mobile perf pass: pixel ratio (already capped at 2), draw call audit, shadow settings, stats.js profile.
- [ ] Audio stage 2: minimal SFX (click, lamp chime, sheep bleat) with chosen source + license noted.
- [ ] Audio stage 3 (only if time): ambient wind loop + finale carol.
- [ ] Firebase Hosting deploy + preview channel sanity check on a phone.

## Done when

- Scene reads warm-glow-on-cold-night like `town.jpg` at 60fps desktop / ≥30fps mid mobile.
- Deployed build playable on phone via Firebase preview.
- Lint/fmt pass.
