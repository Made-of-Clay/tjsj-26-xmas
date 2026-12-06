# Step 02 — Camera & Input Picking

Goal: zoom-only isometric camera tuned per screen size, and reliable tile/object picking.

## Context (all you need)

- OrthographicCamera already stubbed in `src/ProjectCamera.ts` — extend it; do not introduce rotate/pan.
- Zoom: mouse wheel + touch pinch, clamped min/max.
- Initial zoom depends on screen size: smaller screens start zoomed IN (see less map), larger screens show a wider viewport. Breakpoint values are tuned here and live in `src/config.ts`.
- No persistence anywhere; no audio here.

## Tasks

- [ ] Screen-size dependent initial zoom: compute from `min(viewport dims)`; define breakpoints; store in config.
- [ ] Wheel zoom + pinch zoom with min/max clamps (config).
- [ ] Raycast picking: map pointer position → tile + optional task object.
- [ ] Hover highlight (desktop): soft ring/tint on hovered tile or task.
- [ ] Tap highlight (mobile) + correct tap-vs-drag(=zoom) disambiguation.
- [ ] Click routing: emit semantic events (`tile-clicked`, `task-clicked`) consumed by step 03/04.
- [ ] Remove `console.log('delta', ...)` from `src/main.ts` tick loop.

## Done when

- Zoom feels right on phone-width and desktop widths; initial framing matches the town.jpg mood.
- Picking never mis-selects adjacent tiles at min/max zoom.
- Lint/fmt pass.
