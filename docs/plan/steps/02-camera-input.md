# Step 02 — Camera & Input Picking

Goal: zoom-only isometric camera tuned per screen size, and reliable tile/object picking.

## Context (all you need)

- OrthographicCamera replaces the temporary perspective camera in `src/ProjectCamera.ts`. No rotate/pan.
- Zoom: mouse wheel + touch pinch, clamped min/max.
- Initial zoom depends on screen size: smaller screens start zoomed IN (see less map), larger screens show a wider viewport. Breakpoint values live in `src/config.ts`.
- No persistence anywhere; no audio here.

## Tasks

- [x] Screen-size dependent initial zoom: computed from `min(viewport dims)`; breakpoints live in config.
- [x] Wheel zoom + pinch zoom with min/max clamps (config).
- [x] Raycast picking: pointer position → tile + optional task object.
- [x] Hover highlight (desktop): soft ring/tint on hovered tile or task.
- [x] Tap highlight (mobile) + correct tap-vs-drag (=zoom) disambiguation.
- [x] Click routing: emit semantic events (`tile-clicked`, `task-clicked`) consumed by steps 03/04.
- [x] Remove the old tick-loop `console.log` debt (already gone from step 01).

## Decisions

### Camera

- `ProjectCamera` owns an `OrthographicCamera` at azimuth 45°, elevation 35.264° (classic isometric), distance 40, looking at the town centre. `near`/`far`/angles live in `config.camera`.
- The frustum guarantees the **smaller viewport dimension spans `baseViewSpan` (11.6) world units at zoom 1**; the larger dimension follows the aspect ratio. Standard three.js zoom applies (higher = closer), clamped to 0.7–2.6.
- Initial zoom is the first entry in `config.camera.initialZoomByViewport` whose `maxViewport` covers `min(width, height)`:

    | min viewport | initial zoom |
    | ------------ | ------------ |
    | ≤ 480 px     | 1.15         |
    | ≤ 720 px     | 1.08         |
    | ≤ 1100 px    | 1.00         |
    | wider        | 0.94         |

    Phones therefore start closer (the town is edge-to-edge at 390 px wide); zooming out to 0.7 reveals the whole 11×11 town. Desktop starts wide enough for the town to fill ~78% of the viewport height (11.6 world units at zoom 1). Resizing/orientation changes rebuild the frustum but keep the player's zoom.

- Wheel and trackpad zoom are exponential (`zoom *= exp(-deltaY * wheelZoomSpeed)`) with line/page delta normalised; ctrl+wheel trackpad pinch takes the same path. Touch pinch applies the gesture's distance ratio to the zoom captured when the second finger landed. Both go through the same clamp.

### Picking and events

- New `src/input/` modules: `WorldInput` (pointer/wheel), `TileHighlight`, typed `Emitter`, and `inputStore` (`getWorldInput`/`setWorldInput`) so steps 03+ subscribe without importing main.
- Picking convention: any clickable object sets `userData.pickable = true`. Tile meshes already carry `userData.cell`; task roots will carry `userData.taskId` **and** `userData.cell`, so any child mesh resolves to the same task. `WorldInput.setWorldRoot` rebuilds the raycast list after each reroll.
- Raycasts hit the actual tile/task meshes rather than a ground plane, so whatever is visually under the pointer wins. Task hits take precedence over tiles; the centre of a cell resolves to that cell even at max/min zoom.
- Events: `tile-clicked` (plain tile), `task-clicked` (task hit; the tile event is not also emitted), and `hover-changed`. Payloads carry the `GridCell` (and `taskId` where relevant).
- Desktop hover uses a warm ring + 10% tint on the hovered cell and survives a mouse click. A tap flashes a brighter ring for `config.input.tapFlashMs` (420 ms), then fades; hover is not used on touch.
- Tap vs drag: a tap must travel < `tapSlopPx` (10) and last < `tapMaxMs` (650). Two pointers always mean pinch and never tap; the finger left down after a pinch is disarmed, so ending a pinch cannot select a tile. `touch-action: none` and `overscroll-behavior: none` stop browser pan/zoom gestures.

## Verification

- Headless Chromium (SwiftShader) at 1600×900 and 390×844, fixed seed `20261228` (gate `(4,0)`, stable `(8,7)`):
    - Hover and click at the projected centre of field cell `(2,2)` resolve to exactly `(2,2)`; canvas centre resolves to `(5,5)`.
    - The same cell resolves correctly at max zoom 2.6 and min zoom 0.7. Two further zoom-out wheel events leave the frame pixel-identical, confirming the clamp.
    - Town bounding box: 1205×703 px at desktop zoom 1 (78% of the 900 px height), 1600×900 at max zoom, 843×492 at min zoom.
    - Phone starts at zoom 1.15 and the town spans the full 390 px width; pinch-out grows the drawn town height from 350 to 792 px. Zooming out to 0.7 fits the whole town width.
    - Phone: centre tap → `(5,5)`; projected offset tap → `(2,2)`; a 150 px drag and a pinch both emit zero clicks; a tap after pinching still resolves `(5,5)`.
    - Hover ring changes 2463 px around the target cell and flips mean R−B from −31.9 to −6.0. The tap flash was verified visible then faded with a temporarily lengthened duration (headless software rendering runs ~500 ms/frame, longer than the real 420 ms flash).
    - No console errors or exceptions.
- `pnpm lint`, `pnpm fmt:check`, `pnpm exec tsc --noEmit` and `pnpm build` pass.

## Done when

- Zoom feels right on phone-width and desktop widths; initial framing matches the town.jpg mood. Framing is measured above; eyeball `pnpm dev` for the mood check.
- Picking never mis-selects adjacent tiles at min/max zoom. Verified with centre + offset picks at 0.7 and 2.6.
- Lint/fmt pass.
