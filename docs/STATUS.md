# Gullpost Regatta status

December 13, 2026. Project branch `main`. Release candidate 0.1.0 and course G01.

## Components

- [project.godot](../project.godot) and [Main.tscn](../ui/Main.tscn) own startup. [Controls.gd](../ui/Controls.gd) maps the primary action, release guard, focus, pause, help, credits and settings.
- [Swing.gd](../sim/Swing.gd), [Flight.gd](../sim/Flight.gd), [Course.gd](../sim/Course.gd) and [Regatta.gd](../sim/Regatta.gd) own the fixed clock, swept contact, ranking eligibility and eight deliveries.
- [Harbor.tscn](../ui/Harbor.tscn) draws the harbor, clockwork gull, crane, ferry, wind sock and landing marks. [Postcard.tscn](../ui/Postcard.tscn) displays every stamp. [HarborAudio.gd](../audio/HarborAudio.gd) synthesizes the harbor ambience and cues.
- [shell.html](../booth/shell.html), [score-bridge.js](../booth/score-bridge.js), [board.html](../booth/board.html) and [serve.py](../booth/serve.py) own the WebGL launch, offline storage, board and loopback package.

## Verified so far

- Godot 4.7.2 headless startup passes and [tests/run.gd](../tests/run.gd) passes 36,238 checks. All 3,360 valid releases hit the expected time, score and bounds. Every slot exceeds both minimum catch windows. Sampling on the next tick changed 19 grades. Fixed render cadences at 30, 60 and 120 FPS produce identical accepted ticks and scores in the model.
- The initial local Chrome 158.0.8127.108 package ran two uninterrupted simulated keyboard turns, 42.130 and 42.112 seconds. Both scored 260. Board arrival took 381 and 314 ms after results were observed. Both entries survived board reload. The initial browser run used an isolated profile and rejected all non-loopback requests. No such request was attempted.
- The initial browser runner also opened a spectator tab, a 1920 × 1080 canvas, a 390-pixel portrait layout, touch-size controls and the pause state. The initial candidate showed an unsupported GLES3 multisampling warning and a white sky. The next candidate removes that MSAA option, draws the blue-to-warm gradient explicitly, adds decor and improves the input release guard. The prior browser measurements apply to the initial candidate.

## Remaining verification

- Repeat the browser smoke check and inspect the actual updated harbor, notes and touch views on the new export.
- Run [storage fault checks](../tests/booth-faults.cjs) and [100 virtual-clock turns](../tests/booth-repeat.cjs) on the updated package. Virtual time checks repeat handoff and score consistency. Native frame timing needs wall-clock measurements.
- Verify controller and audio with physical hardware separately if available. An unbriefed player review, public entry, real Rider workflow and film are separate evidence items.
