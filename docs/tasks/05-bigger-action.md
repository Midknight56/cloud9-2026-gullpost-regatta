# Task 05: bigger action (bag, score pop-up, splash, hit shake)

Repo: Gullpost Regatta (Godot 4.7.2). Read `art/Harbor.gd` (`_draw`, `mailbag`, `landing`, `still`, `motion`, `outcome`, `local_time`), `ui/Controls.gd` (`_process` sets the stage fields), `tests/controls.gd`, `tests/run.gd`.

## Rules that must not break
- The physics bag radius `Flight.BAG_RADIUS` (15) and every score stay as they are. Only the DRAWING gets bigger. `tests/run.gd` (57,697 checks) must pass unchanged.
- Reduced motion (`motion == false`) must turn off the shake, the rising of the pop-up and the flying spray. The static meaning stays (a still score label and a still ring). No flashing.
- No new words on screen except the numbers `+100`, `+60`, `0`.

## Changes in `art/Harbor.gd`
1. `const BAG_DRAW_SCALE := 1.6`. `mailbag(at, translucent)` draws the bag 1.6 times larger, scaled about the bag's BOTTOM centre so the bag never sinks into the deck at contact: the drawn bag's bottom stays at `at.y + Flight.BAG_RADIUS`. (The polygon spans y -15 to +15; scale about (0, +15), that is translate by `Vector2(0, 15 * (1 - BAG_DRAW_SCALE))`.) Also scale the rope/hook ring at the crane so the carried bag still hangs from its rope at the right place (the rope ends at the pendulum point; the bag's top must meet the rope end). The projected arc dots in practice stay as they are.
2. `landing(hit)`: the landing marker ring around the bag (radius 15) uses the drawn size (24), still anchored to the deck.
3. Score pop-up: while `still`, draw the points text (`+100`, `+60`, or `0`) in the grade colour with a dark outline, font size 40, centred over the ferry hatch (`hit["ferry"]`, y about 440), rising 36 px over 0.6 s from the moment of contact (`local_time - hit["at"]`) and fading out in the last 0.2 s. With `motion == false` it stays put at the final position, no fade. Use the existing heavy font used by `say` or `centered` (see `art/Wayfinding.gd`). It must not overlap the HUD panels (`surface` rectangles at x 36..303 y 84..227, x 968..1245 y 82..231).
4. Splash: at the landing point (`hit["bag"]`, deck y): for 0 points a large water splash (two rings and 10 drops falling), for 60 a small one, for 100 a short bright spray. Use the existing `ink_disc` and `ink_arc` helpers. Progress from `(local_time - hit["at"]) / 0.5`. With `motion == false`, draw only one static ring.
5. Shake: for a hit (points > 0), shake the whole harbor drawing for 0.18 s after contact: a decaying offset of at most 5 px using `draw_set_transform` at the start of `_draw` and a reset at the end. Use a fixed formula (a sine of `local_time`) so it is deterministic. None when `motion == false` or when `outcome` is empty.
6. Ghost demonstration on the title screen uses the same code and must look right too.

## Tests first (write them, show them fail, then pass)
Add `tests/action.gd` (a `SceneTree` script, `--headless --path . --script res://tests/action.gd`, prints `N checks, 0 failures`, `quit(1)` on failure). Move the pure maths into small static functions on `Harbor.gd` so they can be tested without drawing, for example `static func bag_anchor_offset() -> Vector2`, `static func popup_offset(progress: float, motion: bool) -> float`, `static func popup_alpha(progress, motion)`, `static func shake_offset(since_contact: float, hit: bool, motion: bool) -> Vector2`. Check:
- the drawn bag bottom equals `at.y + 15` for any `at` (anchor offset is `(0, -9)`);
- pop-up rises 36 px at progress 1 with motion, 0 px without; alpha is 1 before 0.8 and 0 at 1.0 with motion, always 1 without;
- shake: zero when `motion` is false, zero when not a hit, zero after 0.18 s, at most 5 px at any time, deterministic (same input, same output);
- pop-up rectangle at its highest point (hatch x from the course, for every slot and every ferry x between 455 and 825) does not intersect the two HUD rectangles above;
- an instantiated `Harbor` (load `res://ui/Harbor.tscn`, or the script) draws one frame for each of: held bag, flying bag, still 100, still 60, still 0, motion on and off, without an error (call `paint()` and `_draw` through the scene tree for one frame if you can; otherwise skip this check and say so).
Extend `tests/controls.gd` only if a control test breaks.

## Done when
`run.gd` 57,697 checks 0 failures, `controls.gd`, `difficulty.gd`, `booth_godot.gd`, `action.gd` pass. Run Godot with its own `APPDATA`. Do not commit, do not run git, do not edit `booth/*`.
