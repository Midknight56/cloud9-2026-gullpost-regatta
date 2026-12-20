# End to end results, Gullpost Regatta 0.5.0

Run: `node tests/e2e.cjs` (both sizes). It tests the packaged `dist/gullpost-0.5.0-offline.zip` in headless Chrome 159.0.8154.110, muted, with every request outside the booth address blocked and counted. Raw rows: [e2e-results.json](e2e-results.json).

Result: 36 of 36 rows pass (18 rows at 1280x720 and 18 at 1920x1080). No row failed. Page errors: 0. Console errors: 0. Requests outside the booth address: 0.

| # | Row | 1280x720 | 1920x1080 | Measured at 1280x720 |
| ---: | --- | --- | --- | --- |
| 1 | Title and runtime health | PASS | PASS | lease=active, phase=attract, title skill line pixels=2699, pageErrors=0, consoleErrors=0 |
| 2 | Ranked run and score | PASS | PASS | run=gullpost-regatta/0.5.0/G01/2026-12-19/45311f7c-f4e8-4b5f-b4a5-4694e516f7c0, screen=520, board=520, elapsed=42182ms |
| 3 | Score screen fit | PASS | PASS | QR=159.0 CSS px, canvas and initials fit 1280x720, scroll=1280x720 |
| 4 | Initials and postcard | PASS | PASS | input=a1b -> AB; board=AB; postcard points=520, total miss=597 |
| 5 | Initials timeout | PASS | PASS | bar hid in 6250ms; board alias remained Heron 904 |
| 6 | QR destination | PASS | PASS | decoded QR link matches http://127.0.0.1:8765/postcard.html#v=1&d=2026-12-19&a=AB&p=520&c=4&k=6&m=597.093&s=100,60,100,0,0,60,100,100; postcard shows AB, 520 points |
| 7 | Live board order and tie break | PASS | PASS | board rows=2; top visitor order=gullpost-regatta/0.5.0/G01/2026-12-19/f3008371-923a-42ec-93be-21746343f295,gullpost-regatta/0.5.0/G01/2026-12-19/45311f7c-f4e8-4b5f-b4a5-4694e516f7c0; ties=Near Tie A:1,Near Tie B:1,Far Tie:3; navigations=1 |
| 8 | Next guest handoff | PASS | PASS | visitor 2 alias=Heron 904; run changed; initials/QR clear; cue remained released; start-to-start=43100ms; second score=520, board=520 |
| 9 | Automatic score reset | PASS | PASS | score screen returned to title after 8000ms of virtual game time |
| 10 | Practice run | PASS | PASS | projected dots=14/15, outline pixels=559, hint pixels=1965; practice unranked; rows stayed 5; initials hidden and QR empty |
| 11 | Settings persistence and credits | PASS | PASS | Sound=false, Music=false, Motion=true, Contrast=true, Difficulty=booth; Credits returned to Settings |
| 12 | Pause, resume and end turn | PASS | PASS | Resume in practice ended unranked; Next guest=gullpost-regatta/0.5.0/G01/2026-12-19/10f81f1d-b901-4edf-b6d5-02d50d4d23ef; Fresh turn=gullpost-regatta/0.5.0/G01/2026-12-19/7034ba86-1a03-49ae-b138-c22ac6c9fb8a; End turn confirmation returned to title |
| 13 | Focus loss interrupt | PASS | PASS | blur + hidden visibility paused run; visible return stayed paused; board rows=5; test cleanup returned to title |
| 14 | Staff reset and guest permissions | PASS | PASS | wrong PIN refused; correct PIN opened confirmation; reset left 0 rows; guest reset controls=0 |
| 15 | Midnight rollover | PASS | PASS | old=2026-12-19 retained but hidden; board day=2026-12-20; new run saved to 2026-12-20 |
| 16 | Offline behavior | PASS | PASS | requests outside http://127.0.0.1:8765=0; network text absent; page errors=0; console errors=0 |
| 17 | 100 accelerated visitors and heap | PASS | PASS | 100 distinct new rows; visible rows=10; heap10=10433344, heap100=10673416, drift=2.30% |
| 18 | QR pixels and rendered size | PASS | PASS | 157x157 interior screenshot, 159.0 CSS px rendered, nonblack/white pixels=0 |

