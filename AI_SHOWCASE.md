# Gullpost Regatta workflow

## Timing at the edge of a stamp

The development task was to implement the 120 Hz mail drop, check the accepted input boundaries, and compare the stamped result with a separately derived contact calculation. The hard case was a bag that crossed the deck between simulation ticks, close enough to change the grade. [Course source](sim/Course.gd) · [Timing and input](sim/Regatta.gd)

The production check solves the first downward crossing of the bag bottom inside a simulation interval. The independent check uses double-precision coordinates and bisection on the vertical equation. A third calculation reads both positions at the next tick to measure the effect of sampling. [Production contact](sim/Flight.gd) · [Experiments](tests/run.gd)

| Stop and release tick | Contact error and score | Next-tick error and score |
| --- | ---: | ---: |
| Breakwater, 18 | +30.458 units, 60 | +28.373 units, 100 |
| Old Lantern, 9 | −30.238 units, 60 | −28.710 units, 100 |
| Old Lantern, 43 | +28.564 units, 100 | +30.724 units, 60 |

The two contact calculations agreed on the grade of all 3,360 possible releases. Next-tick sampling changed 19 grades. At East Lock, one release aligned the bag and current hatch within 0.224 units and missed by 249.047 units at contact. Each stop had at least one continuous centered window of 15 ticks or more, above the 12-tick design minimum. Overshoot tests also covered the final valid input bin and the 251 ms pause threshold. [Course test](tests/run.gd)

## WebStorm inspection and offline recovery

WebStorm 2026.3.1 ran its command-line inspections on the booth source with the project’s Contest profile. It completed with exit code 0 and reported three ignored asynchronous calls, in the initial score-store lease and the board’s visibility and startup refreshes. The review followed those calls to the lease's temporary-score fallback and the board’s visible storage error. That finding prompted a browser check that injects a `SecurityError` during IndexedDB open, expects both the temporary game and scoreboard message, and watches for unhandled promise rejections. [Inspection profile](.idea/inspectionProfiles/Contest.xml) · [Bridge](booth/score-bridge.js) · [Board](booth/board.js) · [Browser fault checks](tests/booth-faults.cjs)

The remaining link and reference reports came from a pre-export source scan. Godot replaces `$GODOT_URL` and `$GODOT_CONFIG` and emits `index.html`, where the loader defines `Engine`. The package checks against the exported folder exercise those references. The `.error` selector is set dynamically by the host/board recovery paths. License wording follows the notices emitted by the installed Godot version. [Shell template](booth/shell.html) · [Boot script](booth/launch.js) · [Booth packaging](tools/package.ps1) · [Godot notices](booth/GODOT-NOTICES.txt)

## Browser resource checks

The first booth package showed retained browser heap growth after collection. We repeated the same direct clock inputs with separate game and board probes. The game also grew while the title was idle. A read-only observer showed that much of the growth was in the WebGL ID tables. Godot’s Compatibility renderer creates a new vertex buffer and vertex array for each freshly submitted canvas polygon. Our animated harbor and rounded panels used that path repeatedly. [Initial profile](docs/verification/booth-memory-0.1.0-initial.json) · [GL table probe](docs/verification/booth-memory-0.1.0.json)

The art pass moved the repeated shapes into pooled canvas primitives and cached textures. The 0.1.1 game looked like the reviewed harbor and kept the same scoring course. Two wall-clock turns after the initial collection left the game at 10.92 and 11.30 MB. The earlier package reached 33.43 and 53.07 MB in that probe. The new board handled an explicitly closed broadcast channel and reopened a deleted disposable store. [Canvas primitives](art/StageInk.gd) · [Panel textures](art/Wayfinding.gd) · [Final wall-clock log](docs/verification/booth-0.1.1.json) · [Final fault log](docs/verification/booth-faults-0.1.1.json)

## Reproduce

```powershell
godot --headless --path . --script res://tests/run.gd
godot --headless --path . --script res://tests/controls.gd
powershell -NoProfile -ExecutionPolicy Bypass -File tools/package.ps1
npm ci --prefix tests
node tests/booth-faults.cjs
```

The timing results exercise the game model. The booth tests launch a packaged local build and inject input or browser faults. These methods supply engineering checks for the game and booth display.
