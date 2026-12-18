# Task 01: "booth" difficulty setting

Repo: this Godot 4.7.2 project (GDScript). Read `sim/Course.gd`, `sim/Regatta.gd`, `ui/Controls.gd` (`_settings`, `_load_preferences`, `_build_buttons`, `_draw_panel`), `art/Harbor.gd` lines 170 to 260, and `tests/run.gd`.

## Goal
Add a difficulty setting with two values: `"pro"` (exactly as built now) and `"booth"`. In `"booth"`, ferries 5 to 8 (slot index 4 to 7) get a catch tolerance 1.4 times larger. Ferries 1 to 4 do not change. `"booth"` is the default for a new install. The "pro" results must stay identical.

## Design (follow it)
- `sim/Course.gd`: add `const BOOTH_WIDEN := 1.4`, `const BOOTH_FIRST_SLOT := 4`. Add `static func tolerance(slot: int, practice: bool, difficulty: String) -> float`. Practice keeps `PRACTICE_HALF - Flight.BAG_RADIUS` (90 is for the normal deck: `DECK_HALF - BAG_RADIUS`). For a non-practice turn: `(DECK_HALF - BAG_RADIUS) * BOOTH_WIDEN` when `difficulty == "booth"` and `slot >= BOOTH_FIRST_SLOT`, else `DECK_HALF - BAG_RADIUS`. Add `static func deck_half(slot, practice, difficulty) -> float` = `tolerance + Flight.BAG_RADIUS`. Practice is never narrower than the booth deck: use `maxf(...)` of the two.
- `Course.contact(slot, flight, before, after, practice, difficulty := "pro")`: add the new last parameter with default `"pro"` so every old call and test still works. Use `tolerance(...)`.
- `sim/Regatta.gd`: add `var difficulty := "pro"` and pass it to `Course.contact`. `begin(now_us, practice_mode, level := "pro")` stores it. Keep old calls working.
- `ui/Controls.gd`: add `var difficulty := "booth"`. Load and save it in the prefs file (`staff`, `difficulty`). Add a settings button "difficulty" (label "Difficulty  ·  Booth" or "Difficulty  ·  Pro") and move the settings panel rows so five buttons fit (the panel is 487 px tall; buttons are 52 px high with 11 px gaps; keep every button inside the panel with 16 px margin). Pass `difficulty` to `clock.begin`. Allow the web bridge command `"difficulty"` like the other setting commands. Settings text: "Booth widens the last four ferries." under the buttons. Do not add words like sample or demo.
- `art/Harbor.gd`: the deck drawing and the hatch band must use `Course.deck_half(...)` for the current slot, practice flag and difficulty, so what the player sees equals what scores. Add a `var difficulty` on the stage that `Controls.gd` sets each frame.
- Never change `Flight.score`, `Swing`, `STOPS`, `ferry`.

## Tests first (write them, show them fail, then make them pass)
Add `tests/difficulty.gd` (a `SceneTree` script like `tests/run.gd`, run with `--headless --path . --script res://tests/difficulty.gd`). It must print `N checks, 0 failures` at the end and `quit(1)` on any failure. Checks:
1. For slots 0 to 3, every release tick 1..420: booth and pro give the same grade and the same error.
2. For slots 4 to 7: the number of release ticks that grade above 0 in booth is at least 1.25 times and at most 1.6 times the number in pro, for each slot. Same for the centered (100) count.
3. For slots 4 to 7: every tick that scores above 0 in pro scores at least the same in booth.
4. `Course.tolerance(4, false, "booth")` equals 126.0 and `Course.tolerance(3, false, "booth")` equals 90.0 and `Course.tolerance(7, false, "pro")` equals 90.0.
5. Practice tolerance is at least the booth tolerance for every slot.
6. A full `Regatta` run in "booth" with a fixed release tick per slot gives the same total as the same run through `Course.contact` called by hand.
Do not edit the numbers in `tests/run.gd` (57,697 checks must pass unchanged) or `tests/controls.gd`. If `tests/controls.gd` fails because a settings button moved, fix the test's coordinates and say so in your final answer.

## Done when
- `Godot_v4.7.2-stable_win64_console.exe --headless --path . --script res://tests/run.gd` prints `57697 checks, 0 failures`.
- Same for `res://tests/controls.gd` (431 checks, or more if you added some) and `res://tests/difficulty.gd`.
- No file outside this repo is touched. Do not commit. Do not run git. Do not add any sponsor logo.
