# Gullpost Regatta workflow evidence

The runs of the JetBrains tools are logged in [docs/JETBRAINS-LOG.md](docs/JETBRAINS-LOG.md). The Junie task files are in [docs/tasks](docs/tasks).

## Tools

JetBrains Junie (the Junie Lite plan, run by script with the model fixed) wrote the 0.4.0 changes task by task. For the 0.5.0 look pass it ran ten more tasks (gp-07 to gp-11b) and five reviews, each with its own row in the log. An earlier WebStorm 2026.3.1 command line inspection of the host pages (three promise findings, recorded in [docs/STATUS.md](docs/STATUS.md)) led to tests of blocked storage. JetBrains Rider 2026.3.1 ran its command line inspection on the Godot project with [scripts/inspect.ps1](scripts/inspect.ps1). JetBrains Air ran a fault hunt on the finished code on December 23, and Junie fixed the next fault on its list (gp-13). A lead engineer wrote each task file, read every diff, ran the tests and fixed what Junie got wrong.

## One real problem

A booth game needs a fair tie-break and a way to make the late ferries winnable. Junie added a Booth difficulty that widens ferries 5 to 8, with tests written first. The test measured the real catch window against the old course, ferry by ferry. A 1.4 times wider deck gave windows 1.31 to 1.60 times bigger. The lead tuned the factor to 1.33 so the average growth is the 40 percent the plan asked for. The 57,700 model checks still pass on Pro.

## A fault hunt with JetBrains Air

On 23 December, with every test green, a coding agent ran inside JetBrains Air. Its brief was one page: find one real fault that the tests miss, prove it with a test that fails, then fix it. It checked 8 possible faults in 2.3 minutes. The worst one: a guest who saved initials still took a QR code with the bird name home. Junie then fixed the next fault on the list: Enter in the initials bar saved nothing. Junie's review of the whole branch found no defect. An earlier review run showed a check that failed on a slow PC, and that test is fixed too. A day later the other two real faults on the list were fixed too: a run over midnight got no bar for initials, and a slow booth file left the default name on the title. [The table, the failing test and the fix](docs/AIR-FAULT-HUNT.md)

## Mistakes caught

- Junie's review of the booth logic module found that a 24 character emoji name made the QR link 375 characters and the code too big to fit its box. Names are now letters, digits and spaces. A test checks it.
- Junie's review of the Godot side said the JavaScript bridge check could disable every host call. It was right to flag it: Godot reports no methods for a JavaScript object. The lead fixed the check and the browser run proves the calls work.
- Junie's review of the host page found that the initials bar could reopen after Skip. The lead fixed it with a per run flag.
- Junie's review of the last task found that a long link could push the QR code over the footer rule. The code now drops from 3 to 2 pixels per module past 176 pixels. A test covers QR sizes from version 1 to version 12. Since 24 December the link is short enough for 3 pixels on every run, and a test checks the longest one.
- In the 0.5.0 look pass, Junie's first scene and HUD tests waited for a frame that a run without a window never draws, so they hung. The lead stopped them by process id. Task gp-10b made them safe to run without a window, and the picture checks now run in a tiny off screen window with `tools/test_pixels.ps1`.
- After the new look, the booth test still clicked fixed page positions and failed, and a window resize rule no longer matched the new button dock. Task gp-11 moved the clicks onto the canvas rectangle and gp-11b fixed the resize rule.
- Junie's review of the screens task flagged the 8 second reset row of the end to end table: it read 7,994 ms against a lower limit of 8,000 ms. The row measures game time with some jitter, so the test now allows 100 ms less.
- Junie's first board page hid the points column (a text effect set on a table cell) and the sky picture never showed because a page background rule covered it. Tasks gp-07b and gp-07c fixed both.
- Junie's review of the staff PIN called it exposed. That is true: `booth.json` is a readable file. The README says the PIN only keeps a guest from tapping the staff page by mistake.

## Proof

- `res://tests/run.gd`: 57,700 checks, 0 failures. Plus 504 control checks, 3,397 difficulty checks, 88 booth checks, 6,153 action checks, 123 look checks, 82 scene checks, 323 screen checks and 352,942 HUD checks. The last number is so high because that suite moves the ferry and the bag through every place they can reach and checks that no card on the screen covers them. The picture checks (18 + 76 + 27) run in a tiny off screen window.
- `node tests/e2e.cjs`: 36 of 36 rows on the packaged 0.5.0 build at 1280 by 720 and 1920 by 1080, offline, with 100 guests in a row and memory growth of less than 3 percent. [docs/E2E.md](docs/E2E.md)
- `node tests/host.cjs`: three ranked turns in headless Chrome with every booth feature on. A second program (OpenCV) decodes the game's QR code to the same link as the postcard page.
- `node tests/booth.cjs` and five more packaged checks pass on the 0.5.0 ZIP.
- `node tests/slow-pc.cjs`: a whole ranked run on a processor four times slower reaches the board.
- Rider inspection: 1,001 reports on December 25, 93 of them GDScript style hints. Most of the others are grammar notes and names that Rider does not know from the test files. An earlier run listed 156 more, from nine lines that Rider's GDScript reader did not accept. We fixed those lines. [docs/RIDER.md](docs/RIDER.md)
