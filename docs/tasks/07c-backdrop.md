# Task 07c: the fixed harbour backdrop does not show

Repo: Gullpost Regatta. Branch `task/look-pages` (keep all uncommitted work). Fix only this. Do not touch `Controls.gd`, `art/*`, `sim/*`.

## Fault (proved with a debug page)
`booth/site.css` `body::before` draws the harbour picture as a fixed layer at `z-index: -1`, but it never shows: pages are flat blue (#7CD3FF) below the header. Cause: the `:root { ... }` block (first rule of `site.css`) has `background: var(--sky);`. With a background on `html`, the `body` background is no longer passed up to the page canvas; it paints as a normal box above the negative layer and hides the picture. (`getComputedStyle(document.documentElement).backgroundColor` is `rgb(124, 211, 255)`.)

## Fix
Remove the `background: var(--sky);` line from `:root` and keep `body { background-color: var(--sky) }` (it then fills the canvas and the fixed layer shows above it). Check `forced-colors` and any print rules still work.

## Check first (it must fail before the fix)
In `tests/look-pages.cjs` replace the weak "bottom 100 rows" backdrop check. For `board.html`, `postcard.html` and `booth-guide.html` at 1920x1080 and 1280x720 (viewport screenshot, not full page) crop a 200x200 square in the bottom left corner of the window, where no content sits. Assert both: (a) the standard deviation of its luminance is above 4, and (b) its mean colour is more than 12 away from #7CD3FF in at least one channel (the picture under a white veil is not flat sky). Show that the new check fails on the current tree and passes after the fix. On 390 px wide phone widths skip the corner check, run only (b) on the top 200x200 below the header.

## Done when
`node tests/look-pages.cjs`, `node tests/host.cjs`, `node tests/booth-faults.cjs`, `node tests/booth-portrait.cjs` exit 0 and `tools/package.ps1` ends with the release checks passing. Do not commit, do not run git.
