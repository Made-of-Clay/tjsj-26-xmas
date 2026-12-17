# Lessons Learned — WebGPU Screen Corruption (2026-12-17)

## TL;DR

- **Bisect before patching.** Minimal repro ladder beats guessing.
- **8px tile blocks = presentation/shared-image bug**, not shader or geometry math.
- **Headless clean ≠ real browser clean.** Test the real display path.
- **Clean up every test browser immediately.** Fresh profile per test; kill after.

## What happened

- User saw full-screen 8px "chopped" strips on the WebGPU canvas; DOM/lil-gui was normal.
- Our app **and** a minimal Three `WebGPURenderer` scene reproduced it in Wayland Chromium.
- Raw WebGPU clear/draw and the WebGL2 backend rendered cleanly.
- Fresh browsers later rendered cleanly → intermittent Chromium/Mesa/Vulkan presentation fault.
- GPU logs showed `SharedImage` / `wgpu::Texture` errors, `DRM_NOUVEAU_EXEC failed`, `VK_ERROR_DEVICE_LOST`, allocation-size mismatches.
- Ruled out: TSL, MRT selective bloom, `alpha` mode, MSAA, canvas size, and postprocessing.

## Repro ladder (stop at the first failing rung)

1. Raw WebGPU clear only.
2. Raw WebGPU full-screen draw.
3. Same + MSAA resolve.
4. Minimal Three `WebGPURenderer` scene.
5. App with postprocessing bypassed.
6. Full app.

- Also test `forceWebGL: true` (WebGL2 backend) as the control.
- A long-lived browser tab can keep a wedged GPU process. Test a fresh profile before changing app code.

## Rules

- **Tile/stride artifacts point at layout/modifiers**, not fragment shaders.
- **Don't claim a fix if the symptom vanished on its own.** Repeat fresh launches; change one thing.
- **`alpha: false` only makes transparent holes black.** It does not fix corruption.
- **Let node passes size themselves.** `PassNode.updateBefore()` and `BloomNode.updateBefore()` already use `renderer.getDrawingBufferSize()`; manual `scenePass.setSize()` / `post.setSize()` are redundant and can trigger allocation mismatch / device-lost bugs.
- **Keep WebGL2 fallback verified.** TSL `RenderPipeline` + bloom should still work with `forceWebGL: true`.

## Cleanup checklist

- Back up any file before a temporary debug edit; restore it after.
- Delete temporary test pages from the repo before finishing.
- Use one temp browser profile per test; record its port/PID; kill it right after.
- Never leave Chrome/Chromium/Brave/Vite test processes running; never touch the user's own browser process.
- Kill by explicit PIDs or `/proc` cmdline prefix. Do not `grep` a pattern that also matches your own shell command line.
- Remove temp profile directories after stopping the browser.

## Environment notes

- Real Wayland repro: Playwright Chromium with `--ozone-platform=wayland --remote-debugging-port=92xx --user-data-dir=/tmp/...`.
- Headless Intel WebGPU: `--headless=new --enable-unsafe-webgpu --enable-features=Vulkan --use-angle=vulkan --force-device-scale-factor=2`.
- Vite on this machine: `/usr/bin/node-22 node_modules/vite/bin/vite.js` (the `.bin/vite` shim fails).
