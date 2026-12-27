# Gullpost asset and dependency notices

- The pictures (harbour, crane and pier, ferry, gulls and mascots) were made for this project. The older vector layers in `art/*.svg` are drawn in code and stay as the fallback if a picture fails to load.
- The crane, mailbags, tide markers and score postcard use Godot paths and shapes. The static postmark icon is in `booth/postmark.svg` in the source and `postmark.svg` in the offline folder.
- The eight landmark masks in `art/landmarks.svg` and the mast seal in `booth/postmark.svg` are original vector drawings. The same stop masks mark the shoreline and the postcard.
- The original 16-bar plucked melody, reed replies, surf loop and crossing cues are synthesized locally by `audio/HarborAudio.gd` in the game source. No voice, track or sample is imported.
- The Godot application uses locally bundled Lilita One and Fredoka fonts under the SIL Open Font License 1.1, see `art/fonts/FONT-LICENSES.txt`. The engine and third-party notices, including the embedded typefaces, are in `booth/GODOT-NOTICES.txt` in the source and `GODOT-NOTICES.txt` in the offline folder. Browser pages use locally bundled Lilita One and Fredoka fonts.
- Godot 4.7.2 is MIT-licensed. Run `godot --headless --path . --script res://tools/export_notices.gd` to regenerate the notices from the exact installed engine when changing versions.
- Packaging adapts the bundled WebGL object registry in `index.js` to reuse released names within each of the buffer, vertex array and sync tables. The source adjustment is in `tools/gl-pool.cjs`. The engine installation and WebAssembly binary are unchanged.
- The optional Playwright automation uses a separate development dependency. Playwright and its browser binaries are outside the delivered game folder.

## QR code encoder

- The booth pages bundle Lilita One by Juan Montoreano and Fredoka by The Fredoka Project Authors under the SIL Open Font License 1.1. The full license texts are in `booth/FONT-LICENSES.txt` in the source and `FONT-LICENSES.txt` in the offline folder.

- `booth/qrcodegen.js` is the QR Code generator library by Project Nayuki, version from the public repository `nayuki/QR-Code-generator` (`typescript-javascript/qrcodegen.ts`), compiled to plain JavaScript with TypeScript 5.9.3 and no other change. Licence: MIT. Copyright (c) Project Nayuki. The full licence text is the header of that file. It runs in the browser with no network call.
