# Guidelines for Junie in this repo (Gullpost Regatta)

- Stage named files only. Never `git add -A` and never `git add .`.
- Commit messages are plain: one line that says what changed. No `Co-authored-by` lines and no signatures.
- Write the failing test first, show it fail, then make it pass. Keep old tests green.
- Match data is not used by this game. Never add secrets, keys or logo files.
- Public text: short plain sentences, no dashes between words, no hype.
- Do not change `Flight.score`, `Swing` or the `pro` difficulty results.

## Test commands (run Godot with its own APPDATA folder)

- `Godot_v4.7.2-stable_win64_console.exe --headless --path . --script res://tests/run.gd` must print `57700 checks, 0 failures`.
- Same for `res://tests/controls.gd`, `res://tests/difficulty.gd`, `res://tests/booth_godot.gd`.
- `node tests/logic.cjs` (booth logic).
- `node tests/host.cjs` (headless Chrome, full loop with every booth feature on; run `cd tests && npm install` once).
- `node tests/slow-pc.cjs` (a ranked run on a processor four times slower must reach the board).
- The browser flow must also check that the stylesheet parses (`document.styleSheets[0].cssRules.length > 0`).
