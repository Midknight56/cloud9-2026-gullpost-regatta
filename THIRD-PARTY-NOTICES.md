# Gullpost asset and dependency notices

- The harbor, crane, gull, ferry, mailbags, tide markers, postcard and stamp artwork were drawn in Godot with original paths and shapes. The original postmark icon is in `booth/postmark.svg` in the source and `postmark.svg` in the offline folder.
- The original surf loop and crossing cues are synthesized locally by `audio/HarborAudio.gd` in the game source. No voice, track or sample is imported.
- The Godot application uses the installed engine's bundled fallback typeface. The engine and third-party notices, including the embedded typefaces, are in `booth/GODOT-NOTICES.txt` in the source and `GODOT-NOTICES.txt` in the offline folder. Browser HTML uses system UI typefaces, which are supplied by the browser platform.
- Godot 4.7.2 is MIT-licensed. Run `godot --headless --path . --script res://tools/export_notices.gd` to regenerate the notices from the exact installed engine when changing versions.
- The optional Playwright automation uses a separate development dependency. Playwright and its browser binaries are outside the delivered game folder.
