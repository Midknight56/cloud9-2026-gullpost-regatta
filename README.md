# Gullpost Regatta

In 1874, Captain J.W. Westcott began to row a small boat out to the cargo ships passing Detroit. The ships did not stop. A crew threw him a rope and lowered a bucket, and he filled the bucket while the moving ship towed him along. People called it "mail in the pail". The company still does the job today, with more than 6,000 trips a year, and its mail boat has its own ZIP code, 48222. ([Detroit Historical Society](https://detroithistorical.org/learn/encyclopedia-of-detroit/jw-westcott-company))

Gullpost Regatta 0.5.0 is a one-button booth game for visitors waiting for their next match. Time eight crane drops, stamp an illustrated harbor postcard and see your daily rank. The game runs in Godot 4.7.2 with GDScript and WebGL 2. The companion board uses browser-local IndexedDB. It reads results while the booth is offline. The game is built with Rider, WebStorm, JetBrains Air and the Junie coding agent ([workflow story](AI_SHOWCASE.md), [tool log](docs/JETBRAINS-LOG.md)).

![The gull carries a mail bag over the harbor](docs/evidence/0.5.0/hud-flying.png)

## Judging criteria at a glance

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | The 120 Hz flight model and [3,360-release audit](tests/run.gd). Three [WebStorm findings](AI_SHOWCASE.md) led to a test of what both screens show when the browser blocks score storage. [A fault hunt in JetBrains Air](docs/AIR-FAULT-HUNT.md) found that the QR code kept the old name after a guest saved initials. |
| Design | Match each of eight harbor landmarks to its postcard stamp. Distance, shape and text explain each landing, even in silence. |
| Potential Impact | A 42-second ranked round, automatic return at 57 seconds and a local spectator display. |
| Quality of the Idea | Carry the bag's momentum while predicting an independently moving ferry and a steady breeze. |
| Presentation | The running booth export, optional practice dots and a genuine score arriving on the second display. |

## Play in one minute

**Play it in the browser:** <https://midknight56.github.io/cloud9-2026-gullpost-regatta/> (no login). **Film, 2:54:** <https://youtu.be/jXe7381hiqY>. **Download:** <https://github.com/Midknight56/cloud9-2026-gullpost-regatta/releases/latest>

1. Open the game. Press **Space**, **Enter**, the bottom controller face button or tap the harbor. Release to arm the controls.
2. Press once in the first 3.5 seconds of each crossing. Lead the yellow hatch. A bag on the hatch earns 100 and a star. A bag on the deck earns 60 and a check. A miss or a late drop earns 0 and a cross.
3. After each landing the gull tells the distance, for example "58.9 units right of the hatch". After a miss it says "press sooner" or "press later": the nearest press that would have caught this ferry decides. The postcard records all eight crossings and your daily rank. A played zero counts. Idle turns stay off the board.
4. Start the next visitor with a new press. The title returns after fifteen seconds without input.

**Practice** draws the flight arc and the ferry's projected deck edges. In **Settings**, switch off Music for effects only or Sound for silence. High contrast strengthens the rail. Reduced motion stops the shake, the splash drops, the confetti and the rocking hull. The landing ring and the words stay. Pause, focus loss, a controller disconnect or a stall of more than one second suspends the attempt. Resume within ten seconds in practice or start a fresh ranked run.

## Made for a booth

- **Skill line.** Lead the target. The same timing as a skillshot.
- **Difficulty.** Settings has a Pro and a Booth setting. Pro is the course as built. Booth makes ferries 5 to 8 about 40 percent easier (the press window grows 1.2 to 1.5 times, 1.4 on average). Booth is the default.
- **Booth file.** `booth.json` sets the booth name, accent colour, an optional logo file path you supply, a score to beat, the public site the QR code opens (`siteUrl`) and a four digit staff PIN. A site address of up to 58 characters keeps the QR code at its full size. No logo file is in the repo.
- **Total miss.** A tie on points goes to the lower total miss, the distance from the hatch added over the eight drops. The postcard and the board show it.
- **Initials.** A top ten score can add up to three letters for ten seconds. Then the random name stays.
- **QR postcard.** The postcard shows a QR code. It opens `postcard.html` on the site named in `siteUrl`, which draws the same postcard from the link alone. The QR code is made in the page with no network call. When `siteUrl` is empty the link uses the booth's own address, which opens only on the booth PC itself, not on a phone.
- **Staff PIN.** The reset page asks for the PIN first. It keeps a guest from tapping the staff page by mistake. It is not security: `booth.json` is a readable file on the booth PC.
- **Clear action.** The mail bag is drawn 1.6 times larger. A ring and a splash show where it lands, and a short shake marks a hit. Reduced motion turns off the shake and the spray.

## Technological Implementation

The game follows a curated route with a two-second cue, eight five-second slots and a fifteen-second results hold. The fixed game clock uses a monotonic accumulator with 120 steps per second. It resolves accepted release bins through tick 420 and checks for the bag bottom's exact downward crossing within the last simulation interval. One picture moves the run by a quarter second at most. So a slow PC holds the run for a moment, and it skips no ferry. The same contact records feed the points, freeze-frame markers, cue and stamp. See [simulation](sim/Regatta.gd), [course](sim/Course.gd) and [landing](sim/Flight.gd).

The worked route used 3,360 accepted release boundaries. A separate bisection-based calculation in the headless tests reproduced all grades. Sampling at the next simulation frame instead would have changed 19 of those grades. The current course has a longest flight of 0.765651 seconds. See the [test command](#build-and-test) and [test sources](tests/run.gd).

The booth exports a single-threaded Compatibility build. The [versioned bridge](booth/score-bridge.js) commits only the completed score and basic display fields. IndexedDB keeps one active game window, recognizes a unique finish ID and pins each score to its date at departure. Ties share a rank, then sort by finishing order. Fourteen booth days are retained. If storage fails, the game remains playable with temporary scores.

## Design

The look is a toy harbour: a sunny bay, a yellow crane, a red ferry and a gull who carries the mail. Each stop has its own sign, one of [eight masks](art/landmarks.svg). The same sign is on the stop card, on the route at the bottom and on the postcard. The scoring line on the deck stays level while the hull rocks. On the title screen a bag drops by itself and lands on the hatch, so a guest sees the goal before the first tap.

The gull answers every drop. It cheers for the hatch, winks at a deck catch and gasps at a miss. Color is never the only signal: each stop on the postcard has a star, a check or a cross, and a word. All pictures were made for this project. If one fails to load, the game draws the older vector layers in `art/` in its place. The [look page](docs/LOOK.md) has the palette, the type and the eight signs.

The [original music](audio/HarborAudio.gd) spans 16 bars at 96 BPM. A plucked D major pentatonic phrase gets a lower reed reply, thins on stops five and six, then settles on D. It follows only the crossing clock. Impacts briefly lower the music. A missed delivery splashes and a late one earns a dry tap.

## Potential Impact

The second display lets the next visitor see the round's context before taking the controls. Judges and operators can run the same package from a loopback address without an external score service. The [booth guide](booth/booth-guide.html) covers start, play and score recovery. The [verification notes](docs/STATUS.md) distinguish simulated input, observed behavior and open checks.

## Staff instructions

Show visitors the normal board at `http://127.0.0.1:8765/board.html`. Keep this README with staff and outside the served folder. Use kiosk controls to restrict address entry, history, developer tools and access to the local profile. Anyone who can type the staff URL can reach the same confirmation. The URL supplies no authentication.

Between guests, open `http://127.0.0.1:8765/board.html?operator=1` in the booth's browser profile. Check the displayed date and route. Select **Reset today’s board**, then choose **Cancel** to keep the results or **Clear scores** to permanently remove today's completed scores for this version and route. If the day changes, review the new board before confirming again. Close the staff page before handing back the controls.

The game and board independently check the local date at startup and on their normal refresh timers. They retain today and the previous 13 calendar days across releases. Failed cleanup retries on the next poll. A suspended page catches up on return. A run crossing midnight keeps its start date.

## Quality of the Idea

The first crossings use still air. Later crossings change direction and introduce wind. Dropping directly over the hatch can miss because both the mailbag and ferry keep moving. The game uses that difference as the skill to learn. A missed postcard stamp stays visible so spectators can follow the whole run.

## Presentation

Open the board in a second window before playing. Keep the game window active. Watch one ghost drop on the title, try a practice crossing and restart a ranked run. After each landing, compare the ring, where the bag came down, with the white dot, the middle of the hatch.

## Build and test

To run the offline booth, download the ZIP from [the release page](https://github.com/Midknight56/cloud9-2026-gullpost-regatta/releases/latest) and unzip it. Install Python 3, and use a browser with WebGL 2. On Windows, open `Start-Booth.cmd`. It opens your default browser. Press Ctrl+C in the server terminal to stop.

Use Godot **4.7.2.stable**, the matching Web export templates, Node 24 and Python 3. Windows PowerShell packages the versioned release. The [WebGL adjustment](tools/gl-pool.cjs) checks the stock loader by SHA-256 and reuses released buffer, vertex array and sync IDs in the exported copy. A different template stops the build for review. Neither the installed engine nor the WebAssembly file changes. Packaging tests 150,000 release and reuse cycles.

```powershell
godot --headless --path . --import
godot --headless --path . --script res://tests/run.gd
godot --headless --path . --script res://tests/controls.gd
powershell -NoProfile -ExecutionPolicy Bypass -File tools/package.ps1
python -B tests/package_check.py --manifest
python dist/gullpost-0.5.0/serve.py
```

If the first import stops with an engine error, run it again.

Open [the game](http://127.0.0.1:8765/) and [the board](http://127.0.0.1:8765/board.html). Press Ctrl+C in the server terminal to stop. Open both links in the same browser profile. The offline ZIP goes to `dist/gullpost-0.5.0-offline.zip`. Packaging checks all 34 files and matches the ZIP contents against the served release.

For browser automation, use installed Google Chrome, Node 24 and the Playwright package declared in [package.json](tests/package.json). The runners launch an isolated, headless Chrome session and own their own loopback server. Stop an existing booth server before running them.

```powershell
npm ci --prefix tests
python -m pip install opencv-python
node tests/booth-input.cjs
node tests/booth-portrait.cjs
node tests/booth.cjs
node tests/booth-faults.cjs
node tests/booth-repeat.cjs
node tests/slow-pc.cjs
$env:GULLPOST_MEMORY_GL = '1'
node tests/booth-memory.cjs
node tests/gl-pool.cjs --memory
$env:GULLPOST_MEMORY_GL = $null
$env:GULLPOST_PROBES = '1'
node tests/booth.cjs
python -B tests/mix_check.py
$env:GULLPOST_PROBES = $null
node tests/e2e.cjs
```

OpenCV reads the QR code from the screen, the way a phone does. The last one, `e2e.cjs`, plays the whole booth day at two screen sizes and writes `docs/e2e-results.json`. It takes about 10 minutes, and more on a busy PC.

The run with `GULLPOST_PROBES` measures real time: the picture must change within 100 ms of a key press. Run it when the PC does nothing else. On a busy PC it can fail once.

More suites stand in `tests`. The Godot ones run like the two above: `hud.gd`, `screens.gd`, `scene.gd`, `look.gd`, `action.gd`, `difficulty.gd` and `booth_godot.gd`. The Node ones run with `node`: `logic.cjs`, `launch_keys.cjs`, `retention.cjs`, `look-pages.cjs` and `host.cjs`.

Leave `GULLPOST_TURNS` unset for the standard run. The repeat test advances the browser clock through 100 muted turns. The real-time test extracts the ZIP and compares the sum of each visitor's eight deliveries with the saved score. Its regular feedback figure measures the state event. The separate probe records the first changed countdown pixels, the browser mix and timing evidence under `dist/evidence-0.5.0/output`.

The optional GL observer adds a registry reference to the Godot script in a disposable browser session. It leaves the package on disk intact. Omit `GULLPOST_MEMORY_GL` and the separate `--memory` check for a memory run with the ordinary script.

To test artwork recovery, run the picture tests. They take out the harbor, the crane, the ferry and the gull, one at a time, and check that the older vector layer shows in its place. They need `Godot_v4.7.2-stable_win64_console.exe` on the PATH.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/test_pixels.ps1
```

See the [license](LICENSE) and [asset notices](THIRD-PARTY-NOTICES.md).

## Version notes

The [release notes and measurements](docs/STATUS.md) keep results from the 0.2.0, 0.3.0, 0.3.1 and 0.4.0 packages separate. The daily board groups entries by release and course.
