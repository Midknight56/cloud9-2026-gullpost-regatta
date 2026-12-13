# Gullpost Regatta verification

## Current candidate

Version 0.1.1 includes the independent play review’s handoff and layout fixes, closed-channel and stale IndexedDB recovery, and the pooled canvas rendering change. The code revision is `a9ebf007e48befe330df03c1c17794983b7d519b`. The offline ZIP has SHA-256 `1A86A4AC7E073FABDBC221617BA7E44E2D6E95BF6F75F7C49E458F8824EB6905` and is 10,309,542 bytes. A clean extraction served the game and board from loopback. The package includes StageInk and the game scenes and excludes private gallery and publication drafts. The model suite passed 36,238 checks, the scene control suite passed 22, and the independent handoff and text check passed 13 against the integrated source. The exact 0.1.1 browser smoke and faults passed. The 100-turn test is still queued.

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
