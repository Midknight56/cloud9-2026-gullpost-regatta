# Task 07b: three fixes after the review of 07 (booth pages)

Repo: Gullpost Regatta. Branch `task/look-pages` (uncommitted work from task 07 is in the tree; keep it). Fix only the three things below. Do not restyle anything else. Do not touch `Controls.gd`, `art/*` or `sim/*`.

## 1. The shipped booth config must stay as it was
`booth/booth.json` now has `"logo":"gull-stand.png"`. `tests/host.cjs` line 66 pins the shipped default (`logo: ""`) and fails with exit 1. Restore the file to its old content (`"logo":""`, no newline at the end, exactly as in git). In `tests/look-pages.cjs`, keep the logo case covered by serving a test config: inside the existing `context.route("**/*", ...)` add a branch for `/booth.json` that fulfils the real file's JSON with `logo` set to `"gull-stand.png"`. The board must still look right with no logo (the mascot image in the header is static and stays).

## 2. The points number on the board is invisible
Seen in the 1920x1080 evidence picture (`tests/evidence.cjs`): the Points cell of a board row is an empty box with a thick border. Cause: `.jelly` (gradient clipped to text, transparent fill, drop-shadow outline) is put on the `<td>` in `booth/board.js`. A table cell has its own background, so the gradient does not reach the text, and the shadow outlines the whole box. Fix: keep the `<td>` plain and put the `jelly` class on a `<span>` inside the cell (`board.js`, the cell built for index 2). Do the same in the sample row of `tests/look-pages.cjs`. Add a check in `tests/look-pages.cjs`: on `board.html` with at least one real row (the sample row is fine), take a screenshot of the Points cell and count pixels within 24 per channel of #FFD23F: there must be at least 60. Add the same kind of check for one score number on `postcard.html` (`.jelly` inside `.postcard-stats`). The checks must fail first when the `<td>` class is put back (show it, then fix).

## 3. The harbour backdrop must cover the whole page
On a page taller than the window (the phone postcard at 1920x1080 is 1324 px tall) the picture stops and a flat blue band shows. Make the backdrop a fixed layer: in `booth/site.css` draw the picture on `body::before` with `position: fixed; inset: 0; z-index: -1; background: url(harbor-plate.jpg) center / cover no-repeat`, keep the soft white veil, and remove the picture from `body` itself. Pages keep scrolling above it. Add a check: on `postcard.html` at 1920x1080 take a full page screenshot; the bottom 100 pixel rows must not be a single flat colour (standard deviation of luminance above 6).

## Done when
`node tests/look-pages.cjs`, `node tests/host.cjs`, `node tests/logic.cjs`, `node tests/booth-input.cjs`, `node tests/booth-portrait.cjs`, `node tests/booth.cjs`, `node tests/booth-faults.cjs`, `node tests/booth-repeat.cjs` all exit 0, and `tools/package.ps1` ends with the release checks passing. Do not commit, do not run git. If Godot rewrites `art/*.svg.import` line endings, leave them (I restore them).
