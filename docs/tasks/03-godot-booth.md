# Task 03: Godot side of the booth layer (precision, booth name, QR on the postcard)

Repo: Gullpost Regatta (Godot 4.7.2, GDScript). Read `sim/Regatta.gd` (`score()`, `_deliver`), `ui/Controls.gd` (`_changed` RESULTS branch, `_poll_bridge`, `_web_update`, `_draw_title`, bridge calls), `ui/Postcard.gd`, `tests/run.gd` (ends with the checks you must keep), `tests/controls.gd`, and `booth/booth-logic.js` (already written: it is the contract for the postcard data; do not edit it).

The web host page (`booth/score-bridge.js`) is changed in the NEXT task. In this task only Godot files change. The host will provide these bridge methods (they may be missing in a plain editor run, so every call must be guarded with `bridge != null` and `bridge.has_method`-style checks like the existing code; in a headless test `bridge` is null):
- `bridge.config()` returns a JSON string `{"name":"...","accent":"#rrggbb","scoreToBeat":null or int}`.
- `bridge.finish(run, points, centered, caught, accepted, distance, stamps)` (two new arguments at the end): `distance` is a float, `stamps` is a string of 8 integers joined by commas like `"100,60,0,0,100,60,100,0"`.
- `bridge.qr(run)` returns a JSON string `{"rows":["1010...", ...]}` (square, `"1"` is dark, no quiet border) once the score is saved, or `""` before that.
- `bridge.alias(run)` returns the guest name to show (it may change to the guest's initials), or `""` when unchanged.

## Changes
1. `sim/Regatta.gd`: add `const NO_DROP_DISTANCE := 500.0` (a turn with no bag released on a ferry counts as 500 units from the hatch for the tie-break; write a one line comment saying why). `score()` returns two new keys: `"distance"` (sum over the slots played: `absf(record["error"])` when the record has an error, else `NO_DROP_DISTANCE` for a timeout; slots never played are not counted; rounded with `snappedf(value, 0.001)`) and `"stamps"` (Array of 8 ints: 100, 60 or 0 per slot; unplayed slots 0). Do not change any existing key.
2. `ui/Controls.gd`:
   - Call `bridge.finish(...)` with the two new arguments, `String` joined stamps and the float distance.
   - After the bridge exists (in `_ready`), read `bridge.config()` once, parse it with `JSON.parse_string`, and keep `booth_name` (default `"Cloud9 x JetBrains booth"`), `booth_accent` (Color, default the current gold `GOLD`), `score_to_beat` (int or -1). Ignore a bad value. Re-read it every time a new turn begins (`_begin`) because staff can edit the file.
   - Title screen (`_draw_title`): show `booth_name` as one short line under the "Lead the moving hatch." text, in the accent colour, clipped to the 388 px panel (shrink font size until it fits; never overflow the panel). Replace the line `Eight ferries. One tap each.` with the skill line `Lead the target. The same timing as a skillshot.` (it must fit the panel; wrap to two lines of 22 px text if needed and move the lines under it down so nothing overlaps; keep every item inside the 36..424 px wide panel with 16 px margin).
   - How to play panel: the line `3  Where will the hatch be when the bag lands?` stays; add the skill line as the first help sentence under the title only if it fits in the 487 px panel without moving other lines.
   - In `_poll_bridge` also read `bridge.alias(active_run)` and, when it is not empty, set `alias_text` and `postcard.alias_text`. Also read `bridge.qr(active_run)` once per result: parse JSON, store `postcard.qr_rows` (Array of String). Reset `postcard.qr_rows` when a new turn begins.
   - Pass `booth_name`, `booth_accent` and `score_to_beat` to the postcard.
3. `ui/Postcard.gd`: show these items without any overlap and with 16 px of margin inside the paper:
   - `Precision  87.4` on its own line (`summary["distance"]`, one decimal, lower is better) near the nearest miss line. Add the small words `lower wins ties` in the smaller blue style next to or under it.
   - The booth name in the footer area (small, accent colour), plus `Score to beat N` when `score_to_beat >= 0`.
   - A QR code from `qr_rows`: draw dark squares on a white square (`PAPER` colour is not enough: use pure white and pure black for scanning), 3 px per module, a 4 module white border. Its box must not overlap any text or stamp. To make room, you may shrink the 8 stamps (now 108 x 137 each) down to about 96 x 122 and move the stamp grid, the rule line and the `Tap to sail again` line; keep the stamp art readable. Draw nothing when `qr_rows` is empty. The QR box needs about 190 x 190 px at most (version 8 is 49 modules, so 49*3 + 24 = 171).
   - Keep the existing `Resets in Ns` text and the reduced motion behaviour.
   - Keep the Riot-free rule: no logos, no sponsor art. Text only.
4. Words on screen: short, plain, no dashes between words, none of the words sample, demo, invented or practice data on the default screens.

## Tests first (write them, show them fail, then pass)
- `tests/booth_godot.gd` (a `SceneTree` script, run `--headless --path . --script res://tests/booth_godot.gd`, prints `N checks, 0 failures`, `quit(1)` on a failure): build a `Regatta`, feed it a fixed list of 8 `_deliver`-style records (call `clock.slots.append` through the same path the tests in `tests/run.gd` use; if there is no public path, drive a full simulated turn with `begin` and `frame`) and check: `distance` equals the hand-summed absolute errors rounded to 3 decimals; a timeout slot adds 500.0; `stamps` equals `[100,60,0,...]` as expected and always has 8 entries; `points` still equals the sum of stamps; an unplayed turn gives distance 0.0 and 8 zeros.
- Extend `tests/controls.gd` (keep its 431 existing checks, add new ones) with: the title text contains the skill line; with a fake bridge object (a small `RefCounted` script in the test that has `config()`, `finish(...)`, `qr(run)`, `alias(run)`, `register(...)`, `start(...)`, `result(...)`, `update(...)`, `board()`), the booth name appears in the title draw data you can reach, `finish` receives 7 arguments with the right distance and stamps, and `postcard.qr_rows` is filled from the fake `qr`. If the existing controls harness cannot host a fake bridge, say so in your final answer and test through the smallest seam you can add.
- Add a QR layout check: a function in `Postcard.gd` (for example `qr_box() -> Rect2`) returns the QR rectangle for a given row count; the test asserts it lies inside the paper (140..1134, 72..584) and does not intersect any of the 8 stamp rectangles (expose them with another small function such as `stamp_rects()`).

## Done when
`--script res://tests/run.gd` prints `57697 checks, 0 failures`; `res://tests/controls.gd`, `res://tests/difficulty.gd` and the new test all pass. Run Godot with its own `APPDATA` folder. Do not commit, do not run git, do not edit `booth/*`.
