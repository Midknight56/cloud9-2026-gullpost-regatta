# Task 07: the "Tiny Harbour" look for the booth web pages

Repo: Gullpost Regatta. The game is getting a new bright toy diorama look. This task restyles ONLY the web pages in `booth/`: `site.css` (shared), `board.html` with `board.js` (the second screen board, shown full screen on a booth display), `postcard.html` with `postcard.js` (the page a guest opens on a phone from the QR code), `booth-guide.html` (staff page) and `shell.html` with `launch.js` (the host page around the game canvas). The Godot game itself is NOT part of this task.

Reference picture of the look: `docs/design/tiny-harbour-mock.html` (a static mock; copy its CSS patterns: sticker panels, pills, jelly numbers, pins). Do not link to it from the pages.

## New files already in `booth/` (use them, do not rename)
`LilitaOne.woff2`, `Fredoka-500.woff2`, `Fredoka-600.woff2`, `Fredoka-700.woff2` (fonts), `mascot-cheer.png`, `mascot-wink.png`, `mascot-gasp.png` (a gull mascot in three moods), `gull-stand.png`, `harbor-plate.jpg` (a 1920 by 1080 harbour picture), `FONT-LICENSES.txt`.

## The look (tokens)
- Colours: ink navy `#1B2B5A`, sky `#7CD3FF`, sun `#FFD23F`, tomato `#FF5A4D`, mint `#5DE0B2`, cream `#FFF6D6`, white, deep mint text `#1E9B7A`, steel text `#3E5C92`. Put them in CSS variables at the top of `site.css`.
- Fonts: `Lilita One` for titles and big numbers. `Fredoka` (500, 600, 700) for all other text. Declare with `@font-face` pointing at the local files, `font-display: block`. No network.
- Panels ("stickers"): white, 8 px navy border, radius 44 px, a hard navy shadow `0 12px 0 navy` plus a soft one. Pills: 4 px navy border, radius 30 px, bold. Buttons (`.action` and others that exist): chunky pills with a hard shadow, sun yellow fill, navy text, clearly visible keyboard focus (3 px navy outline plus a white ring).
- Big numbers: "jelly" style, a gold gradient fill with a thick navy outline and a dark shadow (see `.jelly` in the mock; the outline is a second copy behind the gold text, not `-webkit-text-stroke` on the gold text).
- Page background: the sky blue with `harbor-plate.jpg` as a full width picture, with a white wash over it so text stays readable.

## Pages
1. **board.html** (second screen, 1920 by 1080 and also readable at 1280 by 720): a header sticker with the `mascot-cheer.png` picture (decorative, `alt=""`), the booth name as the title in Lilita One, "Daily standings", the booth date and the route. The standings are rows that look like pills: rank (gold, silver and bronze round badges for 1 to 3, a plain badge after that), guest name, points as jelly numbers, total miss, centered, caught. Keep the existing table or list structure, ids, classes and ARIA that `board.js` and the tests use. The tie-break note and "N completed mail run(s) today" stay, in a sticker footer. Large text: row text at least 28 px at 1920 wide.
2. **postcard.html** (phone first, 390 px wide up to desktop): a header band cropped from `harbor-plate.jpg` with `mascot-wink.png` overlapping it, the card as a sticker, stats as a 2 by 2 grid of pills with jelly numbers (points of 800, centered, caught, total miss), the eight stamps as round "pins": sealed gold, caught silver, missed dashed grey, each with its word (Sealed, Caught, Missed) so colour is never the only signal. Keep the QR page logic untouched.
3. **booth-guide.html** (staff page): the same stickers and fonts. Readable, calm, no new content.
4. **shell.html**: the area around the game canvas gets the sky and plate background instead of dark navy; footer links become pills; the canvas box, bridge scripts and every id stay as they are.

## Rules that must not break
- No change to any `.js` logic except class names it sets, and only where the CSS needs a hook. `booth-logic.js`, `score-bridge.js`, `qrcodegen.js` stay untouched.
- No remote font or image, no CDN, no inline remote URL. `node tests/host.cjs`, `booth*.cjs`, `logic.cjs` must still pass.
- Text contrast at least 4.5 to 1 for normal text and 3 to 1 for large text (24 px and up, or bold 19 px and up), measured from the computed colours. Colour is never the only signal.
- Honour `prefers-reduced-motion` (no animation at all in this task is fine) and `forced-colors` (keep borders visible).
- Public text rules: no new words except what the pages already say. No dashes between words. No words about how the art was made.
- Add every new file to `$boothFiles` in `tools/package.ps1` (the package copies files flat from `booth/`) and to any test that checks the package file list. Add a short notice for the two fonts (SIL Open Font License 1.1, see `booth/FONT-LICENSES.txt`) to `THIRD-PARTY-NOTICES.md`, in the existing style.

## Tests first (write them, show them fail, then pass)
Add `tests/look-pages.cjs` in the style of the existing `tests/booth*.cjs` (headless Chrome with `--mute-audio`, no window, a local static server like the other tests). For `board.html`, `postcard.html` (with a valid hash link made the way `tests/booth.cjs` makes one), `booth-guide.html` and `shell.html`, at widths 390, 1280 and 1920:
- the fonts load: `document.fonts.check('700 24px "Lilita One"')` and `document.fonts.check('600 24px "Fredoka"')` are true, and the title's computed `font-family` starts with `Lilita One`;
- no horizontal scroll (`document.documentElement.scrollWidth <= clientWidth`);
- every `<img>` has `naturalWidth > 0`;
- zero console errors, zero page errors, zero failed requests, zero requests to any host other than the local server;
- computed text colour against its nearest solid background has contrast at least 4.5 (3 for large text) for the title, the row text, the stat numbers and the buttons;
- `document.styleSheets[0].cssRules.length > 0`.
The test must fail now (no fonts yet) and pass at the end.

## Done when
`node tests/look-pages.cjs`, `node tests/host.cjs`, `node tests/logic.cjs` and the `booth*.cjs` tests pass. Do not touch `ui/`, `art/`, `sim/`, `audio/`. Do not commit, do not run git, do not edit `tests/e2e.cjs` unless a selector it uses was renamed.
