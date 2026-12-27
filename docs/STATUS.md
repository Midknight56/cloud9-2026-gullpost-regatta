# Gullpost Regatta verification

## 0.5.0 look edition · December 20, 2026

The landing rules and the Pro difficulty are unchanged: 57,700 model checks pass. 0.5.0 adds the harbour look (see the [README](../README.md)). Changes since then:

- **Saved initials, December 23.** [A fault hunt in JetBrains Air](AIR-FAULT-HUNT.md) and one Junie task changed the code for saved initials.
- **Postcard, December 23.** A slow look at the film showed two faults. A guest with the top points and a larger total miss read "Daily rank #2 · Daily best". That guest reads "Tied on points" now. The last line of the card touched the row of dots, and it stands clear now.
- **Second screen, December 23.** We filled it with ten guests. The board was up to 192 pixels taller than the screen, so its buttons were cut, and the heading "Rank" broke in two. A full board fits one landscape screen now, with the same text size.
- **Buttons, December 23.** The dark base of Save and Skip ran into the edge of the initials bar, and two buttons of the booth guide touched their box on a phone on its side. Both stand clear now, with a check on every page.
- **Gull and words, December 23.** The cheering gull floated above the bottom edge of the screen. It stands on the edge now, like the other two, and it is 16 percent bigger. Three wordings are plainer: "Open scoreboard", "Points out of 800", and "scoreboard" as one word.
- **Harbour picture, December 23.** The back pier had a hard line in the water, a patch of beach behind its rail and a loose dark line. The crane, the pier and the gulls had a thin pink edge. A block was pasted over the lids of the mail boat. All are repaired.
- **Midnight, December 24.** A run that began before midnight got no bar for initials, because the bar looked on the board of the new day. It looks on the board of the day the run began now. A booth file that arrives late reaches the title too.
- **Staff page, December 24.** The page opened only at `/board.html`, so its reset button was gone when the game stands in a folder of a site. It opens there too now.
- **Slow PC, December 24.** With a processor four times slower, the first ferry took 0.4 seconds to draw. The game took that for a break and stopped the ranked run. The title prepares the play screen now, so the first ferry comes at once. A stall of up to one second holds the run, and the run stays ranked. A longer one pauses it.
- **Reload, December 24.** After a reload the game said "Spectator window" for five seconds and took no tap, because its own old lease locked it out. A reload keeps the play seat now.
- **Black edge, December 24.** A window is almost never exactly 16 by 9. The picture was then one pixel off, and the engine filled that pixel with a black line down one side, in 12 of 21 usual window sizes. The picture fills the whole stage now.
- **Crane, December 24.** The leg of the crane jumped sideways at a striped board that was painted twice. It runs straight down to its foot now, with one board, as in the picture that set the look.
- **QR code, December 24.** A good run made the link in the QR code longer. From 153 characters on, the code dropped from 3 to 2 pixels for each dot, so the best guests got a code one third smaller than the others. The link holds one digit for each stop now, and every guest gets the big code. It also stood close to the line under it (3 units) and far from the words above it (11 units). It stands in the middle now.
- **Phone, December 24.** We played the game on a real phone, a Galaxy A05 with Chrome: whole runs at 58 pictures a second, upright and on its side. The picture says "TAP", but on a small screen a tap on it did nothing, and only the big button under it worked. A tap on the picture counts now, also on the buttons painted in it. A swipe on it still scrolls the page. Safari on an iPhone can make letters bigger by itself when the phone lies on its side. Each page asks it to leave them at their size.
- **Safari, December 24.** We tested the game in Safari on a Mac and on a simulated iPhone. On the iPhone the guest scoreboard stayed on "Reading the mail ledger". Safari keeps a page that the guest leaves, for the Back button, and that page sleeps at once. Our page started to write in the score store at that moment. The write never ended, and every other page waited behind it. A page stops its store jobs before it sleeps now, and starts none until it wakes. A score that it was saving is saved then. The arrow sign behind "Open scoreboard" was a blue picture there; it is a plain sign now. The same test passes on the simulated iPhone with the new page.

- **Blind check, December 25 and 27.** The game was played and its texts were read with no knowledge of the project. After a miss the gull says whether to press sooner or later, with no star beside it. The postcard stays for 15 seconds. The Scoreboard button opens the board, an early press starts the turn, and a paused phone can end the run.

Each change has a check that failed before the repair, except the gull and the three wordings. Every suite below ran again on the final code, then the package and the end to end run.

| Check | Result |
| --- | --- |
| `res://tests/run.gd` | 57,700 checks, 0 failures |
| `res://tests/controls.gd` | 505 injected control checks, 0 failures |
| `res://tests/difficulty.gd` | 3,397 checks, 0 failures |
| `res://tests/booth_godot.gd` | 88 checks, 0 failures |
| `res://tests/action.gd` | 6,153 checks, 0 failures |
| `res://tests/look.gd` | 123 checks, 0 failures |
| `res://tests/scene.gd` | 82 checks, 0 failures |
| `res://tests/hud.gd` | 352,942 checks, 0 failures |
| `res://tests/screens.gd` | 323 checks, 0 failures |
| `tools/test_pixels.ps1` | 18 scene, 79 hud and 27 screen picture checks, 0 failures |
| `node tests/logic.cjs` | 20 checks, 0 failures (QR matrix decoded by OpenCV) |
| `node tests/launch_keys.cjs` | passes: Enter, Space, Tab and 1 in the initials bar, a run over midnight, a booth file that arrives late, the staff page in a folder of a site |
| `node tests/host.cjs`, `look-pages.cjs`, `booth-input.cjs`, `booth-portrait.cjs`, `booth.cjs`, `booth-repeat.cjs` | pass on the 0.5.0 package |
| `node tests/slow-pc.cjs` | a ranked run on a processor four times slower, with one picture held for 0.6 seconds, reaches the board; a break of 1.5 seconds pauses the run |
| `node tests/booth-faults.cjs` | 21 offline cases, 0 errors, 0 outside requests |
| `node tests/e2e.cjs` | 36 of 36 rows pass, see [E2E.md](E2E.md) |

Package: `dist/gullpost-0.5.0-offline.zip`, 34 release files checked, 13,977,602 bytes, SHA-256 `158fc621cd21294c7a2cd4fec72262f0c8af2a6a4a44b3a5363ed4c6f7d97c3f`. A new build of the same code can differ by a few bytes. Pictures are in [evidence/0.5.0](evidence/0.5.0/). The [Rider record](RIDER.md) has a new inspection run on this code: 1,057 reports, triaged.

Not verified: physical controls, a venue display and human play of the Booth setting.

## 0.4.0 booth edition · December 18, 2026

Pro difficulty is unchanged: 57,697 model checks pass. A new Booth setting widens ferries 5 to 8. It is the default for now. Precision (the total distance from the hatch over eight drops) breaks ties. Initials, a QR postcard, a staff PIN and a `booth.json` file are new. The bag is drawn 1.6 times larger with a score pop-up, a splash and a short shake.

| Check | Result |
| --- | --- |
| `res://tests/run.gd` | 57,697 checks, 0 failures |
| `res://tests/controls.gd` | 451 checks, 0 failures |
| `res://tests/difficulty.gd` | 3,397 checks, 0 failures |
| `res://tests/booth_godot.gd` | 45 checks, 0 failures |
| `res://tests/action.gd` | 6,141 checks, 0 failures |
| `node tests/logic.cjs` | 16 checks, 0 failures (QR matrix decoded by OpenCV) |
| `node tests/host.cjs` | passes: three ranked turns, board, initials, QR, postcard page, staff PIN, no outside request |
| `node tests/booth.cjs`, `booth-faults.cjs`, `retention.cjs`, `booth-input.cjs`, `booth-portrait.cjs`, `booth-repeat.cjs` | pass on the 0.4.0 package |

Package: `dist/gullpost-0.4.0-offline.zip`, 24 release files, SHA-256 `dbec7041746c945221abf4758e34141bc3d8f03fe4055c0ddd5767e21d2d41a4` when built. Pictures are in [evidence/0.4.0](evidence/0.4.0/). The [Rider record](RIDER.md) and the [outside check](OUTSIDE-CHECK.md) are new.

Not verified: physical controls, a venue display, human play of the Booth setting and a new film.

## 0.3.1 daily score maintenance · December 14, 2026

The [19-file manifest](verification/manifest-6cee441b.json) covers `dist/gullpost-0.3.1-offline.zip`. The ZIP weighs 10,640,337 bytes. Its SHA-256 is `6cee441b08efec7cce22b7397a099cc19f748cb593f9f7ad7a730d228a1de63c`. The 0.3.0 archive and records remain separate.

**Score retention.** The earlier game and board ran cleanup only on startup. The old test called cleanup itself and could pass even when the windows stayed open past midnight. The [game heartbeat](../booth/score-bridge.js) now checks the local calendar every 1.25 seconds. The [board](../booth/board.js) does the same on its 500 ms refresh. Each page remembers a day only after its own deletion transaction commits. It retries after storage recovery and checks again on return from suspension. Browser scheduling and storage availability determine when a check can run.

**Guest access.** The guest guide leads to ordinary standings. That page removes the reset button and confirmation dialog, and neither it nor the game exports a clearing function. The [staff instructions](../README.md#staff-instructions) stay outside the ZIP. The staff URL is a local interface choice without authentication. A booth host must limit access to the address bar, browser history, developer tools and the local profile.

**Build checks.** Godot 4.7.2 passed 431 injected control checks. Node passed 19 host input checks and 150,000 WebGL release and reuse cycles. All 19 extracted files matched the ZIP. Five packaged files changed from 0.3.0, covering the game and credits version, board, score bridge and guest guide. The staff query was absent from all 19 files.

**Recovery and access.** All [18 packaged cases](verification/booth-faults-6cee441b.json) passed with zero page errors or outside requests. A game and board stayed open as the simulated local clock moved from December 3 at 23:59:59 to December 4 at 00:00:01. A separate ten-row board retained all ten November 20 records at age 13 and lost all ten at age 14. Neither test called cleanup.

The [recovery test](../tests/retention.cjs) first blocked access to IndexedDB at startup. It restored access to one page at a time. At midnight it then forced cleanup transactions to abort, leaving normal reads available. The game encountered one forced abort and the board encountered four. Each retried without a reload and completed exactly one successful sweep on each day. The test restored the old rows between recoveries, so each page had to delete them itself. Direct inspection of the object store found the following keys on both pages.

| Fixture record | After startup recovery | After midnight recovery |
| --- | --- | --- |
| November 19, this release | Removed | Removed |
| November 20, this release | Kept | Removed |
| November 20, version 0.2.0 | Kept | Removed |
| November 21, this release | Kept | Kept |
| November 19, another game | Kept | Kept |

The game and board both pointed to the guest guide. Following its standings link reached the ordinary board with two scores, no reset button and no confirmation dialog. The separate staff page preserved cancel, explicit confirmation, stale-day refusal and a fresh decision after midnight.

**Two full rounds.** An automated player finished [two consecutive rounds](verification/booth-6cee441b.json) using Space in a separate Chrome 158.0.8127.108 profile on Windows, Ryzen 9 9950X and RTX 5070 Ti. The game ran from the extracted ZIP at 1280 × 720 inside a 1280 × 775 viewport, with a short resize and a second page for standings. Each round earned four 100-point seals and two 60-point deck catches. Both totals matched the postcard and storage. The reloaded board still showed two entries tied for first. No script errors or outside requests were observed.

| Measurement | First round | Second round |
| --- | ---: | ---: |
| Displayed and stored points | 520 | 520 |
| Start to postcard | 42.063 s | 42.028 s |
| Postcard to board update | 183 ms | 207 ms |
| Start to next start or title | 47.060 s manual | 50.021 s automatic |

Of 8,733 active frame intervals, 8,640 (98.94%) took at most 20 ms. The 95th percentile was 10.2 ms. The receipt includes all 93 slower intervals. Five exceeded 100 ms and the longest was 145.4 ms, below the 250 ms suspension threshold. The run recorded no lost drops. It did not isolate the cause of the slow frames. The 95th percentile for 16 input-to-state notifications was 17.8 ms. This is a software event measurement.

**Endurance.** The [100-turn test](verification/booth-repeat-6cee441b.json) advanced a muted browser from simulated local noon in steps up to 200 ms. Each round reached the sampled result after 42.2 virtual seconds and scored 200 points. The board kept exactly 100 distinct finish IDs and displayed ten rows from turn ten onward. The last automatic return passed. There were no browser errors or outside requests. All 11 checkpoints after garbage collection showed one game document and 110 game nodes. From turn 90 to 100 the game heap went from 10,169,600 B to 10,169,012 B and the board heap from 1,824,888 B to 1,825,056 B.

**Scope.** These checks address release packaging, daily score storage, board access, input and replay. The 0.3.0 pixel, waveform, artwork, fallback and WebGL memory measurements below apply to that earlier ZIP. Physical controls, a venue display, human play and a new film remain unverified.

## 0.3.0 illustrated harbor · December 13, 2026

The [19-file manifest](verification/manifest-48b7625e.json) covers `dist/gullpost-0.3.0-offline.zip`. Its SHA-256 is `48b7625e544d7e68f84e875849a77da3a31537b43e5bb8d2b39e1d28c0af473b`. The ZIP weighs 10,639,992 bytes, 94,596 bytes more than 0.2.0. Unzip it, run `python serve.py` there and use the two local links in the [booth guide](../booth/booth-guide.html) in the same browser profile. The previous ZIP and its receipts remain separate.

**Art and rules.** This version has six SVG layers and a simplified board seal. The finished artwork keeps the bird's eye, wing, brass wheel, stop, wind, sea, crane, landing rail and hatch separate. A preview showed ripples over the pier. The final build draws the water and wake behind the posts and darkens the pier end beside the amber hatch. The course, 120 Hz simulation and audio code are unchanged from 0.2.0.

**Headless checks.** Godot 4.7.2 passed 57,697 model and 431 control, audio and art checks. The comparison with a separate bisection calculation covered every one of the 3,360 release ticks at 30, 60 and 120 frames per second. All 10,080 grades agreed. The model found the same 19 incorrect results from using end-of-frame positions instead. Nineteen host checks and 150,000 WebGL name recycling cases passed.

**Fallbacks.** Two disposable copies passed the same 57,697 model checks and their own packing checks. The copy without the landmark sheet passed 415 control checks. The copy with all seven SVG textures removed passed 393. The full build also exercised each missing bird and pier layer independently. Both pairs switch to complete earlier drawings if either part is missing.

The [missing landmark sheet](verification/booth-fallback-83043887.json) left the six new layers in place and centered each postcard grade in its own stamp. The [seven missing textures](verification/booth-bare-71b70fcd.json) restored the previous drawn gull, town, wharf and boat. Each extracted ZIP earned and saved 520 points in a separate eight-drop turn. The results arrived in 42.073 and 42.062 s respectively. The board updated in 187 and 193 ms. One frame interval exceeded 20 ms in the first run and four in the second. The longest was 50 ms.

The [screenshot check](verification/landmarks-48b7625e.json) records 31 image hashes. All 24 ranked views across the three builds showed a 210 px rail. Hatch and rail midpoints aligned exactly on all eight release views and within half a pixel on the two fallback builds. The practice view showed a 270 px rail and aligned centers. The visible amber strokes include the thickness of the ticks. The scoring distances stayed at ±30 and ±90 for ranked play, ±40 and ±120 for practice.

**Two visitors.** An automated player finished [two consecutive rounds](verification/booth-48b7625e.json) from an extraction in headless Chrome 158.0.8127.108 on Windows, Ryzen 9 9950X and RTX 5070 Ti. A separate board page shared the game’s isolated profile. The test blocked outside origins and verified the local game, pack, WebAssembly, board, guide, seal, notices, scripts and styles. The game ran at 1280 × 720 in a 1280 × 775 viewport, with a short live resize. The test also captured the 1920-wide title and portrait controls.

| Measurement | Visitor 1 | Visitor 2 |
| --- | ---: | ---: |
| Centered, deck, missed | 4, 2, 2 | 4, 2, 2 |
| Independently totaled, saved and displayed | 520 | 520 |
| Start to postcard | 42.060 s | 42.031 s |
| Postcard to observed board update | 271 ms | 247 ms |
| Start to next start or automatic return | 47.072 s manual | 50.026 s automatic |

Four sealed bags earned 400 points. Two other catches earned 120. The misses at East Lock and Salt Wharf earned zero. Both entries shared first place after the board reloaded. No browser errors or outside requests appeared. All 10,623 active frame intervals took at most 20 ms, including the practice check. The 95th percentile was 8.5 ms. The 16 Space presses produced a state notification within 13.9 ms at the 95th percentile. That measures the software event. The separate screen capture measures visible feedback.

**100 turns.** The [muted endurance run](verification/booth-repeat-48b7625e.json) started its virtual clock at local noon and advanced in steps of up to 200 ms. All 100 rounds reached the sampled result in 42.2 virtual seconds and earned 200 points each. Every finish had a unique ID. Exactly 100 results were saved, and the board displayed ten rows from the tenth turn onward. The final automatic reset passed. There were no page errors or attempted remote requests.

After garbage collection the game held 110 nodes in one document at each checkpoint. Its JavaScript heap measured 9,905,308 B on turn 1, 10,120,808 B on turn 50, 10,155,060 B on turn 90 and 10,159,988 B on turn 100. Over the last ten turns the game heap grew by 4,928 B and the board heap by 120 B. The ordinary release loader was used for this measurement.

**Visible response.** The [separate capture session](verification/booth-output-48b7625e.json) measured the countdown at game pixel (60,401) from just before Space injection to receipt of the first changed PNG on the same monotonic clock. Gold changed to navy in the first post-press capture on all 16 trials. The observed intervals ranged from 25.97 to 64.12 ms. The nearest-rank 95th percentile was 64.12 ms. Each interval bounds the change from above and includes capture and transport. Physical display and button delays remain unmeasured.

Both capture rounds scored 520, with observed board updates after 312 and 221 ms. Of 11,015 frame intervals, 24 exceeded 20 ms during capture. The slowest was 58.3 ms. The remaining 99.78% met the target. The clean run above had zero intervals over 20 ms. Use its figures for ordinary play.

**Audio.** The [game-only waveform check](verification/booth-mix-48b7625e.json) covered 5,775,360 frames at 48 kHz in 2,048-frame blocks, a total of 120.32 seconds. It sampled Web Audio before device playback. All 191 sample sources ended and at most four played together. Peak amplitude was 0.2319 with no clipping. The measured title, pause, reset and mute windows were silent. Effects alone peaked at 0.2042. Both rounds contained the 370 Hz pluck and the 185 Hz reed response. An automated listening check of 18.15 seconds of mono excerpts distinguished the melody, lower reply, overlapping release and bell, bright seal, lower catch, splash and dry timeout tap.

**Memory and live objects.** The [observer run](verification/booth-memory-48b7625e.json) exposed the loader's registry in a disposable browser. It left the ZIP unchanged. The next WebGL ID stayed at 980 through 15 seconds of title animation and at 1,029 after both full-speed rounds with sound. Each round ended with 72 live buffers, 38 vertex arrays, four syncs, 65 textures, 101 live game nodes, 89 listeners and zero detached trees. The collected game heap changed from 9,975,268 B to 9,971,448 B. Both rounds held 6,276,241 B of backing storage. Two separate 12-round accelerated runs also showed the same registry from turn 3 through 12 and 86 listeners each. These observations cover the sampled sessions and browser counters on this PC.

**Input and recovery.** All [six portrait cases](verification/portrait-input-48b7625e.json) passed in a 390 × 844 viewport. Mixed mouse and touch, Enter, Space, restart, resume and practice each required a release before a fresh press could drop the mail. Captures showed the reduced motion and high contrast settings, the live rail and the large HTML drop button. The [16 fault and layout cases](verification/booth-faults-48b7625e.json) covered competing seats, stale writes, ties, polling after message loss, storage and audio refusal, missing board art, graphics retry, midnight and retention. A separate layout fixture showed ten rows on a 1280 × 720 board and the Caught column at 320 px. Fixture scores are invented for layout testing.

**Landmarks.** The [rendered comparison](verification/landmarks-48b7625e.json) checked all eight 96 px shoreline marks against all eight 36 px stamps. Each one matched its own stamp most closely. Exact solid ink covered at least 63.80% of the union for each matching pair. No other pairing exceeded 45.21%. Filtered edges leave fewer solid pixels on the smaller stamp. A second comparison counted grayscale pixels at least halfway from the local background to the ink, using the missing-atlas view as the shoreline background. Each matching pair reached at least 91.67% overlap. No other pairing exceeded 56.55%.

**Scope.** An automated run used a local game page and a separate board page in one isolated browser profile. Controller and touch input were simulated. Physical controller, venue monitors, speaker playback and human play remain unverified. Earlier film and publicity show earlier builds. Retained screenshots and the game recording are local to `dist/evidence-0.3.0`.

## 0.2.0 offline booth · December 13, 2026

Release archive `dist/gullpost-0.2.0-offline.zip` has SHA-256 `5439917c362a4c446bb8f68694d5e670c8687f608612b3eee1d844ab54469d85`. All 19 files in the [manifest](verification/manifest-5439917c.json) passed verification. The ZIP weighs 10,545,396 bytes. Unzip it and run `python serve.py` from that folder. Open the game and board in the same browser profile as described in the [guide](../booth/booth-guide.html).

**Why the loader changed.** In the [stock comparison](verification/booth-memory-27a1b081.json), 15 seconds of title animation consumed 12,663 additional WebGL IDs. The second live turn alone consumed another 43,009 while the number of live objects stayed flat. The loader kept filling lookup tables with empty entries for those IDs. The [packaging adjustment](../tools/gl-pool.cjs) returns valid released IDs to their own table after deletion, leaving unused names and all other tables on the standard counter. The [binding test](../tests/gl-pool.cjs) exercises 150,000 cycles, simultaneous live objects, invalid and duplicate deletions, a thrown deletion, and a stale slot. A SHA-256 check rejects any change to the expected stock script.

**Memory after the change.** The [new measurements](verification/booth-memory-5439917c.json) used a disposable browser session with a read-only view of the loader's WebGL registry. Garbage collection preceded each measurement. The counter stayed at 1,476 throughout 15 seconds of title animation. It reached 1,525 and 1,529 after the two real-time runs. Both runs ended with 381 live buffers, 235 vertex arrays, four syncs and 59 textures. Each accelerated test used its own clock driver. From turn 3 through turn 12 the entire observed registry stayed identical, including a counter of 1,529. Both held 101 game document nodes and 86 listeners, with no detached trees.

| Game JavaScript heap after collection | Previous loader | Release loader |
| --- | ---: | ---: |
| Title, warmed | 9,690,532 B | 9,689,212 B |
| After 15 seconds | 9,958,632 B | 9,816,108 B |
| First full-speed turn | 11,153,836 B | 9,982,764 B |
| Second full-speed turn | 11,627,984 B | 10,008,900 B |
| Change from first to second turn | +474,148 B | +26,136 B |

**100 turns.** The [muted test](verification/booth-repeat-5439917c.json) used the ordinary loader with no observer. It advanced time in steps of up to 200 ms. Each turn took 42.2 virtual seconds to the sampled result. All 100 turns scored 200 points. The board stored each of the 100 unique finish IDs once. The final turn returned automatically. Zero page errors or attempted remote requests were recorded. Game renderer counts stayed at 110 nodes in one document. Its JavaScript heap measured 9,932,908 B at turn 1, 10,151,412 B at turn 50, 10,187,116 B at turn 90 and 10,187,908 B at turn 100. The final ten turns added 792 B. The board held ten visible rows after turn 10. Memory figures cover browser counters on this machine. They do not establish a fixed lifetime limit or measure all GPU memory.

**Scoring and input.** Godot 4.7.2 passed 57,697 [model checks](../tests/run.gd). Replaying all 3,360 legal releases at 30, 60 and 120 frames per second produced 10,080 matching grades against a separate bisection calculation. A cheaper end-of-frame sample would change 19 grades. East Lock illustrates why a release only 0.224 units from the moving hatch can land 249.047 units away. The controller, illustration and audio suite passed 401 checks. The browser host passed 19 input tests.

**Missing atlas.** The [isolated comparison](verification/booth-fallback-bd6912cc.json) used a second 19-file ZIP with SHA-256 `bd6912ccab386a662b62f4b94db848b24c125b477689f37178880f32eb80f164`. With the atlas absent, the original roofline returned. Eight drops yielded 520 points. Results appeared at 42.049 s and the board updated in 95 ms. That copy passed 57,697 model checks and 385 control checks. The sixteen atlas geometry checks apply only to the illustrated copy.

**Rendered landmarks.** The [comparison](verification/landmarks-5439917c.json) sampled each shoreline image on the same 36 × 36 grid as the postcard. Each of the eight most closely matched its own stamp. The intersection of solid ink pixels divided by their union reached at least 92.18% for all eight matching pairs. No other pairing exceeded 55.06%. The fallback harbor had zero matching ink pixels across all eight captures.

**Two real-time automated turns.** [Chrome evidence](verification/booth-5439917c.json) comes from an extraction on Windows, Chrome 158.0.8127.108, Ryzen 9 9950X and RTX 5070 Ti. The game ran at 1280 × 720 in a 1280 × 775 viewport with a short resize during play. The test drove the game and board in one isolated profile, blocked other origins and checked the WebAssembly, scripts, pack, board, guide, notices, icon and CSS. Both visitors earned 520 points. Four centered deliveries and two deck catches gave each visitor first place. Both sums matched their postcards and the stored scores. Both entries were visible after reloading the board.

| Observation | First visitor | Second visitor |
| --- | ---: | ---: |
| Start to results | 42.050 s | 42.023 s |
| Results to observed board update | 61 ms | 192 ms |
| Start to next start or automatic return | 46.820 s manual | 50.023 s automatic |

Manual handoff uses the difference between the recorded start timestamps. Of 12,708 play-frame intervals, 12,703 (99.96%) took at most 20 ms. This includes the short practice check after the second turn. Frame interval p95 was 7.2 ms. The state notification p95 was 16.7 ms over 16 Space presses. The listener count returned to 89 at reset, matching the settled first postcard. Pixel and audio measurements use a separate instrumented session.

**Visible response.** The [instrumented two-turn run](verification/booth-output-5439917c.json) measured the countdown at game pixel (60,401) before and after every drop. Chrome returned the first post-press PNG with the bar already changed from gold to navy in all 16 trials. The interval from immediately before key injection to first changed screenshot receipt ranged from 25.91 to 50.05 ms. The 95th percentile was 50.05 ms using the nearest rank. Each interval is an upper bound on the observed change, including capture and transport on the same monotonic host clock. Actual onset falls somewhere inside the interval. The monitor and physical controller were outside the test.

**Browser mix.** The [audio monitor](../tests/output-probes.cjs) copied the game’s stereo Web Audio output before the device. It captured 5,726,208 frames at 48 kHz in 2,048-frame blocks. All 191 started sample sources ended. At most four played together. [Waveform checks](verification/booth-mix-5439917c.json) found a maximum absolute sample of 0.2319, zero clipped frames and zero signal in the measured title, pause, reset and master-mute windows. The effects-only window peaked at 0.2042. Both turns showed the plucked 370 Hz note and its lower 185 Hz reed answer. An automated listening check covered 18.15 seconds of mono excerpts, including the dry tap, lower catch, bright seal, splash and overlapping cue. The recording and screenshot buffers belong to the measurement harness. Use the separate memory run to judge retained resources.

**Storage and recovery.** All [16 fault checks](verification/booth-faults-5439917c.json) passed, including an expired seat, duplicate finish, missing board seal, tied ranks, ten-row fixture, blocked audio, unsupported graphics and retry, quota, abort, midnight, operator recovery, and expiry after 14 booth days. The board layout fixtures contain test records. All [six fresh-extraction portrait cases](verification/portrait-input-5439917c.json) required release before a fresh drop. The portrait test exercised master mute, independent music, motion, contrast, credits and help.

**Artwork and sound.** The local build uses the vector [landmark atlas](../art/landmarks.svg), [mast seal](../booth/postmark.svg), procedural gull, original skyline, quay and launch. The [audio code](../audio/HarborAudio.gd) synthesizes every note and sound. No painted plates or recorded samples are included. The optional `art/bay.png`, `art/quay.png` and `art/hull.png` paths require 1920 × 648, 912 × 240 and 1120 × 256 respectively. New plates require their own visual review, rights record and new release tests.

**Scope.** All input and window checks here were automated. Physical controller, venue display, device listening and human play are unverified. Earlier film and publicity belong to prior builds.

### Earlier comparison using the stock WebGL registry

The comparison ZIP weighs 10,545,055 bytes. SHA-256 `27a1b081bae281a8b6da8b6813a9e05e29fefe275829813ecc6ec38401abdfdd`. Seventeen entries match the release byte for byte, including the game pack and WebAssembly binary. Only the WebGL registry in the exported loader and its notice changed. The [previous 100-turn test](verification/booth-repeat-27a1b081.json) ended at 12,210,884 B of JavaScript heap. Its [real-time](verification/booth-27a1b081.json), [output](verification/booth-output-27a1b081.json), [mix](verification/booth-mix-27a1b081.json), [failure](verification/booth-faults-27a1b081.json), [portrait](verification/portrait-input-27a1b081.json), [landmark](verification/landmarks-27a1b081.json) and [fallback](verification/booth-fallback-ee68ed12.json) results remain separate.

## Judging review of 8764bc0

Holding the visible start button could bypass the release check when a second input arrived. All 18 combinations of six buttons and three input types reproduced the problem before the fix. A second review found that Enter on portrait actions and controller Start on resume could still bypass the release rule. The booth now waits for those inputs to lift as well. The Godot run passed 36,244 model checks and 121 control checks. Nineteen host input checks also passed.

Tested offline ZIP SHA-256 `579920e5513a1ff0abc56651d13c267ddc46a2b69088ee185b09452638fc85aa`. The film shows an earlier 0.1.1 build and the same course.

- [Real-time test](verification/booth-579920e5.json). The two runs reached results in 42.070 and 42.034 seconds. The return to the title came 50.028 seconds from the second start. The scoreboard updated in 303 and 71 milliseconds. Of 9,040 measured frame intervals, 99.65% were at most 20 milliseconds. The 95th percentile was 16.7 milliseconds between frames and 17.2 milliseconds for drop feedback.
- [100 accelerated turns](verification/booth-repeat-579920e5.json) produced one saved score per turn. Both sessions reported zero external requests and zero page errors.
- [11 fault and layout checks](verification/booth-faults-579920e5.json) and [six portrait input checks](verification/portrait-input-579920e5.json) passed.

Earlier packages and timings follow for comparison.

## Independent review of `0495ff6` and follow-up tests

The next guest now gets the title screen even when the previous guest left a menu open on the results screen. A long stall counts toward the ten-second interruption limit. Clearing a board requires the displayed date, the confirmation date and the date at the point of deletion to agree. The checks cover both the instant before the board refreshes and a dialog left open at midnight.

The Godot 4.7.2 run passed 36,244 model checks and 31 injected control checks. The exact local 0.1.1 archive has SHA-256 `f91b145d19f67c903a096a5e17f1f8f4065ba905aa6f50201f3bf97200f613be`. The recorded film shows the prior revision.

- [Two real-time turns](verification/booth-f91b145d.json) took 42.078 and 42.037 seconds. The board updated within 272 ms. The automatic reset took 50.024 seconds from the last start.
- 99.97% of active frame intervals were at most 20 ms. The 95th percentile was 8.5 ms between frames and 13.2 ms for feedback.
- [100 accelerated turns](verification/booth-repeat-f91b145d.json) produced 100 stored scores. Both runs reported zero remote requests or browser errors.
- [11 recovery and layout checks](verification/booth-faults-f91b145d.json) and [three packaged portrait checks](verification/portrait-input-f91b145d.json) passed. The ten input simulations passed separately.

## Previous 0.1.1 candidate

Source `96a2c0a16d96eb85d5d6b229747a16e17625645f` plus evidence and documentation. Offline ZIP SHA-256 `E45CB0C3A977B71B23B06493F519E1545D031E0EE718FDC6CE64E9BDF1ED60B7`, 10,249,835 bytes. The prior 0.1.1 archive was preserved before the portrait release-guard and singular label fixes. The final and measured pre-fix archives differ in `launch.js` and `board.js`. The game PCK, Wasm and seventeen other entries match byte for byte. The film uses that preserved game pack. [Archive comparison](verification/host-release-diff-e45cb0.json) · [Clean archive launch](verification/zip-preflight-e45cb0.json)

| Exact final check | Result |
| --- | --- |
| Portrait inputs | Ten isolated host cases and three packaged Chrome cases passed from a fresh extraction of the final ZIP. Overlapping mouse and touch, held Enter and held Space respected the release guard, and fresh inputs released legal drops. |
| Offline and responsive board | Nine browser fault and layout groups passed, including a closed broadcast channel, a deleted disposable database, a single-row status label, 10 rows at 720p and the Caught column at 320 px. |
| Two real-clock turns | Results at 42.086 and 42.046 seconds. Both scored 260. The board updated in 360 and 224 ms. The automatic return occurred at 50.038 seconds. |
| Active frames and input | 7,284 active frame intervals. 99.62% at or below 20 ms, p95 16.8 ms. Drop acknowledgement p95 18.2 ms over sixteen inputs. |
| Memory after collection | Game 9.86, 10.85 and 11.20 MB across the warm baseline and two turns. DOM node count 109 after the initial turn. |
| Browser endurance | 100 consecutive virtual-clock turns, 100 unique committed rows, zero browser errors and zero remote requests. The board capped at ten displayed rows. Collected game heap was 12.23 MB at turn 100, with 105 game DOM nodes. |

- [Final portrait log](verification/portrait-input-e45cb0.json)
- [Final wall-clock log](verification/booth-e45cb0.json)
- [Final fault log](verification/booth-faults-e45cb0.json)
- [Final 100-turn log](verification/booth-repeat-e45cb0.json)

The packaged checks use Chrome 158.0.8127.108 on Windows, Python 3.12.10, a Ryzen 9 9950X and a GeForce RTX 5070 Ti through ANGLE Direct3D 11. Use Python 3 and a WebGL 2 browser for the offline booth. Start both screens from the same loopback address and browser profile. The game model passed 36,238 checks, the scene-input checks passed 22, and the separate integrated handoff check passed 13. The cold gameplay review used inputs from an unbriefed automated player on the earlier 0.1.0 build. Physical controller, listening and second-monitor checks remain separate.

## Earlier 0.1.1 rendering and booth checks


Version 0.1.1 includes the independent play review’s handoff and layout fixes, closed-channel and stale IndexedDB recovery, and the pooled canvas rendering change. The code revision is `a9ebf007e48befe330df03c1c17794983b7d519b`. The offline ZIP has SHA-256 `1A86A4AC7E073FABDBC221617BA7E44E2D6E95BF6F75F7C49E458F8824EB6905` and is 10,309,542 bytes. A clean extraction served the game and board from loopback. The package includes StageInk and the game scenes and excludes private gallery and publication drafts. The model suite passed 36,238 checks, the scene control suite passed 22, and the independent handoff and text check passed 13 against the integrated source. That exact archive passed 100 turns with one committed score per turn, zero browser errors or remote requests, 105 game DOM nodes after warm-up, and 12.24 MB post-collection heap after 100 turns. [Preserved 100-turn log](verification/booth-repeat-0.1.1-1a86a4ac.json)

In a four-turn renderer diagnostic, after forced collection the game grew from 9.82 to 15.08 MB in 0.1.0 and from 9.74 to 10.20 MB in the intermediate build with the 0.1.1 art change. The WebGL ID registry advanced by 313,128 and 7,649 IDs, respectively. The live buffer and vertex-array counts stabilized after the first turn. Those instrumented results explain most of the measured growth in 0.1.0. The final 0.1.1 package keeps that rendering change alongside the later storage, layout and packaging fixes.

| Exact 0.1.1 browser check | Result |
| --- | --- |
| Two real-time turns | Results at 42.119 and 42.036 s. Both earned 260. Board delay 323 and 356 ms. Unattended reset at 50.029 s. |
| Responsiveness | 7,648 active frame intervals, p95 16.8 ms and 99.45% at or below 20 ms. Drop acknowledgement p95 17.5 ms from 16 inputs. |
| Memory after collection | Game heap 9.89, 10.92 and 11.30 MB across baseline and two measured turns. Game DOM node count 106, 109 and 109. The first package measured 10.15, 33.43 and 53.07 MB in the equivalent probe. |
| Nine fault and layout groups | Closed-channel recovery, database reopen, all ten ranks at 720p, a complete Caught column at 320 pixels, midnight pinning, reset confirmation and fallback storage were exercised. |
| Private recording | Two fresh recorded runs at 260 and 800 points, with the live board, unattended reset and practice. |

- [0.1.1 wall-clock log](verification/booth-0.1.1.json)
- [0.1.1 fault log](verification/booth-faults-0.1.1.json)
- [0.1.1 clean archive checks](verification/zip-preflight-0.1.1.json)

## Previous tested release


December 13, 2026. Release 0.1.0, course G01. Game sources at commit `88c16e503ff53874629cf4b88f1b41a68f8effd3`.

## Build and scope

The [game](../ui/Main.tscn) uses a [120 Hz model](../sim/Regatta.gd), [continuous deck contact](../sim/Flight.gd) and the [eight-stop daily course](../sim/Course.gd). The [web booth](../booth/shell.html) and [daily display](../booth/board.html) use loopback. The [board bridge](../booth/score-bridge.js) stores completed scores in IndexedDB. The [booth guide](../booth/booth-guide.html) explains operators’ setup, practice and recovery.

The 10,306,561-byte offline ZIP has SHA-256 `427EC6A23EC46C07E0E6F184B03CD8052DBEB682F933DFAFB740774C6E14AFF5`. Archive CRCs passed and all 19 entries were byte-identical to the exported folder used by the browser runs. Package version text, WebGL loader, Wasm content type and Chrome 158 recovery instructions were checked.

## Checks

| Check | Result |
| --- | --- |
| Godot 4.7.2 headless | 36,238 model and route assertions passed. All 3,360 accepted release boundaries agreed with a bisection reference. Tick-end sampling would change 19 grades. Longest flight 0.765651 s. |
| Headless scene controls | 16 injected assertions passed. Controller menu focus, select and resume, control release guard, focus loss, queued-release cancellation and controller disconnect all exercised. |
| Browser wall-clock turns | Two uninterrupted visits from title or previous results, at 42.102 s and 42.087 s. Both earned 260. Result-to-board arrival 347 ms and 369 ms. Unattended return 50.053 s. |
| Browser input and display | 7,069 active frame intervals. 99.36% at or below 20 ms and p95 16.7 ms. Sixteen drops had p95 immediate feedback of 16.3 ms. Settings, mid-run resize, 1080p view, portrait play, pause and practice resume exercised. |
| Browser virtual endurance | 100 consecutive turns on the same export, with simulated elapsed time advancing in steps of no more than 200 ms. 100 unique committed scores. No duplicate or missing result, zero browser errors, capped display of ten rows. |
| Browser faults | Six groups passed. Early finish rejection, midnight date pinning with duplicate zero, broadcast fallback and reload, quota and aborted writes, reset cancellation and confirmation, and a rejected storage open. |
| WebStorm | 2026.3.1 command-line inspection completed with exit code 0. Three promise findings led to verified blocked storage and unhandled-rejection assertions. [Workflow](../AI_SHOWCASE.md) |

The Chrome context used version 158.0.8127.108 on Windows with a Ryzen 9 9950X and GeForce RTX 5070 Ti through ANGLE Direct3D 11. The package was served from 127.0.0.1, with non-loopback requests blocked in the browser contexts. No non-loopback requests were attempted. The game and board were reopened, and the isolated browser and own server shut down at the end.

The endurance browser held one document and at most ten displayed rows. The sampled JS heap rose from about 20 MB to 150 MB, with interim garbage-collection drops. In two real turns the post-collection game probe reported about 10, 33 and 53 MB, with node counts of 105, 108 and 108. These measurements establish the completed turns and bounded document and row counts. The cause of the heap growth remains open.

- [Wall-clock browser log](verification/booth.json)
- [100-turn log](verification/booth-repeat.json)
- [Fault test log](verification/booth-faults.json)

## Evidence boundaries

The browser, touch-size and gamepad checks used injected input. The two-window board check used Chrome on one PC. Physical controls, a physical second monitor, independent listening and an unbriefed full playthrough remain separate checks. The title reader understood the primary call to action and found the small demo-drop label close in wording to the Practice option. The exact release above retains that wording.
