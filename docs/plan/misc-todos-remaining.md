# Misc todos remaining (items 9-21)

Source: `misc-todos.md` unchecked items. Items 1-8 are done (8 confirmed as sufficient: RMB/MMB drag, 2-finger pan, WASD/arrows, wheel zoom, no tumble).

## Decisions

- **9 Favicon:** replace `public/favicon.svg` with a themed winter/star/lamp SVG.
- **10-13 Tutorial:** first-run only (`localStorage` flag). Darkened overlay mask + unmasked focus region per step. Buttons: `Next` + `Skip tutorial` (skip dismisses forever). Add a HUD button to re-open tutorial. Draft copy lives in `src/hud/copy.ts`.
- **14 New Game (post-game):** starts a new random town (same as New town).
- **15-17 Pre-game overlay:** DOM splash over the canvas (FOUC-safe shell in `index.html`), scene visible behind. Buttons: `Start` and `Start without Sound`. "Start without Sound" starts muted (mute toggle can unmute). Thematic "warming welcome" handled as DOM copy/art.
- **18 Ambient music:** no asset committed now. Code loads/loops an audio file; comment marks exact path to update. Load failure is silent.
- **19 Mute toggle:** HUD toggle; persists for session (and respected by Start-without-sound).
- **20 Follow toggle:** recenter button becomes "Stay focused on player" toggle. Manual pan/drag auto-disables follow; toggle re-enables (and recenters).
- **21 New town:** random seed + full world/score/HUD/finale/selection reset.

## Work plan

1. **Boot/audio foundation**
    - Add FOUC-safe start overlay markup in `index.html`; style in `src/style.css`.
    - Add audio state in `src/audio/sfx.ts` (or `src/audio/music.ts`): muted flag, `setMuted/isMuted`, gate SFX, ambient loop loader with `AMBIENT_MUSIC_URL` + TODO(asset) comment, start on gesture.
    - Wire Start / Start without Sound to unlock audio + set mute + hide overlay.
2. **Camera follow (20)**
    - `WorldInput` emits manual-pan/manipulation event when user pans (drag/keys). Do not emit for programmatic `setFocus`.
    - `main.ts`: follow-player state (default on), toggle button replaces recenter; auto-disable on manual pan; on follow tick recenter to villager.
3. **New town / New Game (14, 21)**
    - `newRandomTown()` => random seed, `rebuildWorld(seed)`, reset follow/overlay-independent state.
    - HUD "New town" button; finale card "New Game" button (`pointer-events:auto`).
4. **Tutorial (10-13)**
    - `src/hud/tutorial.ts`: step model, spotlight mask positioning, Next/Skip, localStorage seen flag, replay API.
    - Draft step copy in `src/hud/copy.ts`; add "?" replay button in HUD.
5. **Favicon (9)**
    - Replace `public/favicon.svg` with themed SVG.
6. **Polish/verify**
    - Confirm pointer-events for new HUD buttons, mobile layout, finale/follow interaction, no audio errors when music file missing.

## Files

- `index.html`, `src/style.css`, `src/main.ts`
- `src/input/WorldInput.ts`
- `src/audio/sfx.ts` (and/or `src/audio/music.ts`)
- `src/hud/hud.ts`, `src/hud/copy.ts`, `src/hud/tutorial.ts` (new)
- `public/favicon.svg`
