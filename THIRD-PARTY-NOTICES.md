# Gullpost asset and dependency notices

- The gull, bay, timber pier and hull were drawn for this project. The shipped artwork is built from SVG paths and live Godot drawings.
- The crane, mailbags, tide markers and score postcard use Godot paths and shapes. The static postmark icon is in `booth/postmark.svg` in the source and `postmark.svg` in the offline folder.
- The eight landmark masks in `art/landmarks.svg` and the mast seal in `booth/postmark.svg` are original vector drawings. The same stop masks mark the shoreline and the postcard.
- The original 16-bar plucked melody, reed replies, surf loop and crossing cues are synthesized locally by `audio/HarborAudio.gd` in the game source. No voice, track or sample is imported.
- The Godot application uses the installed engine's bundled fallback typeface. The engine and third-party notices, including the embedded typefaces, are in `booth/GODOT-NOTICES.txt` in the source and `GODOT-NOTICES.txt` in the offline folder. Browser HTML uses system UI typefaces, which are supplied by the browser platform.
- Godot 4.7.2 is MIT-licensed. Run `godot --headless --path . --script res://tools/export_notices.gd` to regenerate the notices from the exact installed engine when changing versions.
- Packaging adapts the bundled WebGL object registry in `index.js` to reuse released names within each of the buffer, vertex array and sync tables. The source adjustment is in `tools/gl-pool.cjs`. The engine installation and WebAssembly binary are unchanged.
- The optional Playwright automation uses a separate development dependency. Playwright and its browser binaries are outside the delivered game folder.
