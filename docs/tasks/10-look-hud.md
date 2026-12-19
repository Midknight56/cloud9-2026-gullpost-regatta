# Task 10: the play screen HUD in the Tiny Harbour look (Godot), plus review fixes from task 09

## Part A: fixes from the Junie review of task 09 (do these first, tests first)
1. **Gull cropped** (see "Also fix" below): scale about 0.12, perch near x 450 on the jib, whole bird on screen.
2. **Partial picture fallback**: if only `harbor.png` fails to load (or has a wrong size) while `crane-pier.png` loads, the old drawn quay is painted over the new pier. Fix `art/Harbor.gd` and `art/Scenery.gd` so each picture falls back on its own, and no two piers or two ferries can layer. Add a test for each single-picture failure (plate only, crane only, ferry only, gull only): one frame is rendered and the pixels are checked (see 3).
3. **Scene tests check nodes, not pixels.** `tests/scene.gd` and the fallback tests must render one frame to an `Image` (as `tests/action.gd` does) and sample pixels: the harbour sky and sea colours are present when the plate is on; the old vector colours are absent; the deck line row at y 545 has the new ferry deck colours; each fallback case shows the old drawing for that part only.
4. `tests/look-pages.cjs` printed a note that a postcard mascot was not loaded (without failing). Find out why (a blocked route, a hidden image at phone width, or a wrong name) and either fix it or make the note an assertion with the reason in a comment.

## Part B: the HUD

Repo: Gullpost Regatta (Godot 4.7.2). Tasks 07 to 09 are merged: web pages, fonts and palette (`StageInk.display_font()`, `StageInk.text_font(w)`, `Palette`, thick `Wayfinding.surface`), and the harbour pictures. This task restyles what is drawn during a turn. Do NOT change `sim/*`, the scoring, any button rectangle, or the HUD card rectangles (36,84,267,143) and (968,82,277,149) (tests/action.gd:36 copies them). Read first: `ui/Controls.gd` `_draw_run` :726 (cards :729 and :733, wind label and arrow :738, delivery card :760, countdown bar :765, eight stamps :769, hints :785-787), the mascot inputs :532-546 (`stage.outcome`, `still`, `wing_fold`, `motion`), `art/Harbor.gd` pop-up, splash and landing marker :298-356, and the target look in `docs/design/tiny-harbour-mock.html`.

New pictures in `art/` (300x300 RGBA, feet at the bottom edge): `mascot-cheer.png`, `mascot-wink.png`, `mascot-gasp.png`. Run `godot --headless --path . --import`.

## Changes
1. **Cards**: both HUD cards use the sticker `Wayfinding.surface` (white, thick navy border, hard shadow) with navy text in `StageInk.text_font(700)`; big numbers in `display_font()`. Rectangles stay.
2. **Stop badge**: a round badge (SUN fill, navy border) with the stop number in `display_font()`, inside the left card's top left; the ferry name beside it.
3. **Wind**: a pill (white, navy border) holding the arrow and the number. The arrow is TOMATO against you, MINT with you (same facts the old HUD showed; no new information).
4. **Countdown bar**: a chunky rounded bar, navy outline, fill MINT then SUN then TOMATO as time runs down. Same timing as before.
5. **Eight stamps**: round postage stamps with a scalloped edge (draw with `draw_circle` dots or a polygon): pending = dashed outline on CREAM, sealed (100) = MINT with a check, caught = SUN with a check, missed or overboard = TOMATO with a cross. Same data and order as before.
6. **Hints and tap prompt**: pills at the bottom, text 18 px or more, navy on white or cream. A key or tap shown is what the player needs now (keep the existing text strings that tests read: see tests/e2e.cjs:654 practice hint, Controls.gd `_web_update` labels).
7. **Mascot bubble**: after each drop the mascot picture for the outcome (sealed = cheer, caught or low = wink, missed or overboard = gasp) shows for 1.4 s in a speech bubble (sticker `surface` with a small tail) at the lower left (x 40..210, y 470..640), above the bottom bar. It never covers the ferry (x 455..825), the bag or any button. Reduced motion: no bounce, static.
8. **Confetti** on a sealed (100) result: 28 small squares (SUN, MINT, TOMATO, SKY) falling for 1.0 s from the bag's landing point; deterministic from the time (no random call in the sim). Reduced motion: none.
9. All text sizes stay readable at 1280x720 (smallest 14 px, body 18 px or more).

## Tests first (write them, show them fail, then pass)
Add `tests/hud.gd` (SceneTree script, prints `N checks, 0 failures`): one frame of `_draw_run` draws without error for held, flying, sealed (100), caught (60), missed (0), practice, motion on and off; every string drawn in a card fits inside its card (measure with the font; fail with the string and the width); contrast of HUD text on its fill is at least 4.5 (`Palette.contrast`); the three mascot pictures load at 300x300; the mascot bubble rectangle does not intersect the ferry rectangle, the 17 button rectangles or the HUD card rectangles, in any state.
Keep green: `run.gd` (57,697), `controls.gd`, `difficulty.gd`, `booth_godot.gd`, `action.gd`, `look.gd`, `scene.gd`, `node tests/logic.cjs`, `node tests/host.cjs`.

## Also fix (found by looking at the task 09 pictures)
The standing gull on the jib is too tall for the space above it: its head is cut off by the top edge of the screen (feet on the jib at y 66, bird 130 px tall at scale 0.20). Use scale about 0.12 and perch it on the jib near x 450, where the jib is lower, so the whole bird is visible; keep the envelope in its beak. Add a check to `tests/scene.gd`: the gull's drawn rectangle lies fully inside the 1280x720 canvas and does not overlap the HUD card rectangles (36,84,267,143) and (968,82,277,149).

## Also fix: the links row is still clipped at 1920x1080
In the 1920x1080 evidence picture (`tests/evidence.cjs`, viewport screenshot) the two link pills under the game window ("Open score board", "Booth guide") are still cut off by the bottom edge of the window: the lower part of each pill and its border are outside the picture. The check from task 09 did not catch it (it passed). Find why (probably it measured at 1280x720 or measured the text box, not the pill with its border and shadow) and fix both the layout and the check: at 1280x720, 1366x768, 1440x900 and 1920x1080 the full pill including its 3 px border and its shadow lies inside the viewport, proved from a real viewport screenshot (find the navy border pixels at the bottom of each pill).

## Done when
Also: `tools/package.ps1` ends with its release checks passing, then `node tests/e2e.cjs` shows 36 PASS (18 at each size), and `node tests/look-pages.cjs`, `host.cjs`, `booth.cjs`, `booth-faults.cjs`, `booth-portrait.cjs`, `booth-repeat.cjs` exit 0. A layout test is not a visibility test: for the stamps, the wind pill, the countdown bar and the mascot bubble add pixel checks that the colour is really on screen in a rendered frame (not only that the draw call ran). Show each new check fail first.

Original done-when follows:

All pass. Save one frame of each HUD state to `docs/evidence/0.5.0/hud-*.png` (same headless render the evidence test uses). Run Godot with its own `APPDATA`. Do not touch `booth/*` or `sim/*`. Do not commit, do not run git.
