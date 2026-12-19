# Task 10b: fixes after the gate on task 10

Repo: Gullpost Regatta, branch `task/look-hud` (task 10 is in the tree, uncommitted: keep it). The browser suites and the 36 row table pass. Four things are wrong. Fix only these.

## 1. `tests/scene.gd` and `tests/hud.gd` hang in headless mode
Both end in `await RenderingServer.frame_post_draw`, which never arrives with `--headless` (the dummy renderer draws nothing). The README, the package gate and the lane gate run every suite with `--headless`, so each hangs forever (stopped by hand after 5 minutes, exit 127). It worked for you only because you ran Godot with a window.
Fix:
- Make both suites headless-safe: geometry, constants and fallback decisions only. No await on a draw signal. If `DisplayServer.get_name() == "headless"` the rendered part is skipped with the printed line `pixel checks need a renderer: run tools/test_pixels.ps1`.
- Move every rendered-pixel assertion (sky and sea colours, the old vector colours absent, the deck line at y 545, each single-picture fallback case, HUD colours on screen, the mascot bubble, the stamps) into new suites `tests/scene_pixels.gd` and `tests/hud_pixels.gd` (same checks, same names). They render with a `SubViewport` and `RenderingServer.force_draw()` (no await on a draw signal) and carry a watchdog: no frame within 15 seconds prints `NO RENDERER` and exits 2. They must never hang.
- New `tools/test_pixels.ps1`: runs both with a REAL renderer but a tiny window placed far off every screen (`--resolution 64x64 --position -6000,-6000`), with its own `APPDATA` in the system temp folder, then deletes that folder. Nothing may appear on the screen and no sound. Show the output of the script.
- Prove all four suites end by themselves: `scene.gd` and `hud.gd` with `--headless` in under 10 seconds, the pixel suites through the script in under 60 seconds.

## 2. Stray Godot data folder
A run of yours created `tests/Godot/` (editor settings, user data). Never write Godot data inside the repo. Put `tests/Godot/` into `.gitignore` too.

## 3. The links row is STILL clipped at the bottom edge
In the 1920x1080 viewport picture from `tests/evidence.cjs` the two link pills under the game window ("Open score board", "Booth guide") are still cut off by the bottom edge: their lower border and shadow are outside the window. The check from task 09 and the one you added in task 10 did not catch it. Find the cause (measure the pill's bounding box plus its 3 px border and its shadow with `getBoundingClientRect` in the real page at 1280x720, 1366x768, 1440x900 and 1920x1080, and take a real viewport screenshot; find the navy border pixels at the bottom of each pill). Fix the layout so the whole pill is inside the viewport at all four sizes and nothing scrolls (`tests/host.cjs` and `tests/e2e.cjs` row 3 still hold). Make the check fail first on the current tree, then pass.

## 4. HUD pictures
The task asked for HUD pictures in `docs/evidence/0.5.0/hud-*.png` and none were saved. Make `tools/test_pixels.ps1` write one frame per state (held, flying, sealed 100, caught 60, missed 0, practice) into `docs/evidence/0.5.0/hud-*.png`.

## Done when
`node tests/look-pages.cjs`, `host.cjs`, `booth.cjs`, `booth-faults.cjs`, `booth-portrait.cjs`, `booth-repeat.cjs`, `logic.cjs` exit 0; `tools/package.ps1` passes; `node tests/e2e.cjs` shows 36 PASS; all Godot suites pass with `--headless` (run, controls, difficulty, booth_godot, action, look, scene, hud) each in under 20 seconds; `tools/test_pixels.ps1` passes. Do not commit, do not run git.
