# Gullpost Regatta: the toy harbour

**Look 0.5.0, December 2026.** A sunny toy harbour. Every sign is big enough to read from the other side of a booth.

**Palette.** Navy #1B2B5A draws every outline and most words. Sun #FFD23F marks the hatch and the main button. Tomato #FF5A4D marks the stop number and a miss. Mint #5DE0B2 marks a catch. Sky #7CD3FF, cream #FFF6D6 and white fill the rest. [Palette.gd](../art/Palette.gd) holds them all. Navy has a contrast of 13.6 to 1 on white, 12.6 to 1 on cream and 9.4 to 1 on sun.

**Type.** Lilita One for titles and numbers, Fredoka for text. Both are bundled with the game (SIL Open Font License 1.1, see [the font license file](../art/fonts/FONT-LICENSES.txt)).

**Cards.** White and cream cards with round corners, a thick navy outline and a navy base, like toy blocks. The base also shows what can be pressed.

**Stage.** One harbour picture, a crane on its pier, a red ferry, a mail bag and a gull on the crane. The ferry is cut into three parts. Only the middle part stretches, so the deck has the true width at every stop. The code draws the rope, the scoring line, the wake, the light on the water, the landing ring and the splash.

**The scoring line.** It lies on the deck: mint for the deck, sun for the hatch. It stays level while the hull rocks, because the points come from it.

**Eight stops, eight signs.** Each stop has its own sign, drawn as a white mask in [landmarks.svg](../art/landmarks.svg). The same sign is on the stop card, on the route at the bottom and on the postcard.

| Stop | Sign |
| --- | --- |
| Breakwater | Three wave blocks and one curling crest |
| Old Lantern | A lantern under a hooked iron arch |
| Sunward Shoal | A half sun between two reef teeth |
| East Lock | Two gate towers with an open V between them |
| Salt Wharf | A salt heap under a long shed |
| Tern Channel | A tern with lifted wings above a narrow cleft |
| Signal Point | A signal mast with two arms on a crag |
| Outer Light | A beacon on a rock with two cuts of light |

**The gull answers every drop.** It cheers when the bag lands on the hatch, winks at a deck catch and gasps at a miss. The speech bubble says the result in words and gives the distance from the hatch.

**Color is never the only signal.** On the postcard each stop has a star, a check or a cross, and the word Sealed, Caught or Missed. The wind card has a word and an arrow. High contrast adds a white line and a navy frame to the scoring line.

**Reduced motion.** The shake, the splash drops, the confetti, the rocking hull and the moving light on the water stop. The landing ring, the bubble and the words stay.

**When a picture does not load.** The game draws the older vector layers in its place: `bay.svg`, `quay.svg`, `piles.svg`, `hull.svg`, `gull.svg` and `wing.svg` in [art](../art). [The picture test](../tests/scene_pixels.gd) takes the pictures out, one at a time, and checks this.
