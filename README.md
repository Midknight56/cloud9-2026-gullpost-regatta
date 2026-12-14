# Gullpost Regatta

## Judging criteria at a glance

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | The 120 Hz flight model and [3,360-release audit](tests/run.gd). Three [WebStorm findings](AI_SHOWCASE.md) led to a test of what both screens show when the browser blocks score storage. |
| Design | The harbor, one-press controls, crossed-distance feedback and eight-stamp postcard. |
| Potential Impact | A 42-second ranked round, automatic return at 50 seconds and a local spectator display. |
| Quality of the Idea | Carry the bag's momentum while predicting an independently moving ferry and a steady breeze. |
| Presentation | The running booth export, optional practice dots and a genuine score arriving on the second display. |

## In short

Gullpost Regatta is a one-button booth game for visitors waiting for their next match. Time eight crane drops, stamp an illustrated harbor postcard and see your daily rank. The game runs in Godot 4.7.2 with GDScript and WebGL 2. The companion board uses browser-local IndexedDB. It reads results while the booth is offline.

## Play in one minute

1. Open the game. Press **Space**, **Enter**, the bottom controller face button or tap the harbor. Release to arm the controls.
2. On each of eight crossings, press once to drop the swinging bag. Lead the hatch. A hatch hit earns 100 points. The padded deck earns 60.
3. Check the signed distance after landing. Positive is right of the hatch. Negative is left. The postcard records all eight crossings and your daily rank.
4. Start the next visitor with a new press. The title returns after eight seconds without input.

**Practice** draws the flight arc and the ferry's projected deck edges. **Settings** carries sound, contrast and decorative motion preferences across turns. Pause, focus loss, a controller disconnect or a long frame suspends the attempt. Resume within ten seconds in practice or start a fresh ranked run.

## Technological Implementation

The game follows a curated route with a two-second cue, eight five-second slots and an eight-second results hold. The fixed game clock uses a monotonic accumulator with 120 steps per second. It resolves accepted release bins through tick 420 and checks for the bag bottom's exact downward crossing within the last simulation interval. The same contact records feed the points, freeze-frame markers, cue and stamp. See [simulation](sim/Regatta.gd), [course](sim/Course.gd) and [landing](sim/Flight.gd).

The worked route used 3,360 accepted release boundaries. A separate bisection-based calculation in the headless tests reproduced all grades. Sampling at the next simulation frame instead would have changed 19 of those grades. The current course has a longest flight of 0.765651 seconds. See the [test command](#build-and-test) and [test sources](tests/run.gd).

The booth exports a single-threaded Compatibility build. The [versioned bridge](booth/score-bridge.js) commits only the completed score and basic display fields. IndexedDB keeps one active game window, recognizes a unique finish ID and pins each score to its date at departure. Ties share a rank, then sort by finishing order. Fourteen booth days are retained. If storage fails, the game remains playable with temporary scores.

## Design

The coastal post office uses original vector illustrations in blue, amber and mint. A clockwork gull sits above the crane. The foreground tide marker, water trails and distant sail drift on separate cadences. Colors, written outcomes and shape changes show catches and misses. The rectangular mail slot, steady deck boundary and directional breeze arrow remain visible under reduced motion.

## Potential Impact

The second display lets the next visitor see the round's context before taking the controls. Judges and operators can run the same package from a loopback address without an external score service. The [booth guide](booth/booth-guide.html) covers start, reset and score recovery. The [verification notes](docs/STATUS.md) distinguish simulated input, observed behavior and open checks.

## Quality of the Idea

The first crossings use still air. Later crossings change direction and introduce wind. Dropping directly over the hatch can miss because both the mailbag and ferry keep moving. The game uses that difference as the skill to learn. A missed postcard stamp stays visible so spectators can follow the whole run.

## Presentation

Open the board in a second window before playing. Keep the game window active. Watch one ghost drop on the title, try a practice crossing and restart a ranked run. Compare the origin and ferry alignment at release with the two contact positions shown after landing.

## Build and test

Install Python 3 before running the offline booth, and use a browser with WebGL 2. On Windows, unzip the release folder and open `Start-Booth.cmd`. It opens your default browser. Press Ctrl+C in the server terminal to stop.

Use Godot **4.7.2.stable** with its matching Web export templates to build from source. Windows PowerShell packages the versioned release.

```powershell
godot --headless --path . --script res://tests/run.gd
godot --headless --path . --script res://tests/controls.gd
powershell -NoProfile -ExecutionPolicy Bypass -File tools/package.ps1
python dist/gullpost-0.1.1/serve.py
```

Open [the game](http://127.0.0.1:8765/) and [the board](http://127.0.0.1:8765/board.html). Press Ctrl+C in the server terminal to stop. Open both links in the same browser profile. The offline ZIP goes to `dist/gullpost-0.1.1-offline.zip`.

For browser automation, use Node 24 and the Playwright package declared in [package.json](tests/package.json). The runners launch an isolated, headless Chrome session and own their own loopback server. Stop an existing booth server before running them.

```powershell
npm ci --prefix tests
node tests/booth-input.cjs
node tests/booth-portrait.cjs
node tests/booth.cjs
node tests/booth-faults.cjs
node tests/booth-repeat.cjs
```

`node tests/booth-repeat.cjs` advances the game browser's virtual clock for 100 consecutive runs. The browser smoke check uses wall time. Both exercise the packaged Godot game, not the headless model. Use a shorter virtual diagnostic with `$env:GULLPOST_TURNS = '2'` and clear it afterward with `Remove-Item Env:GULLPOST_TURNS`.

See the [license](LICENSE) and [asset notices](THIRD-PARTY-NOTICES.md).


## Future visual work

The [art direction brief](docs/ART-DIRECTION.md) covers proposed artwork and the checks it must pass. The playable build and recorded run use the existing art.
