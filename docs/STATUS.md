# Gullpost Regatta verification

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
