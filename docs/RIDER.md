# Rider inspection record

## 0.5.0, final code (24 December 2026, 6:29 AM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran JetBrains Rider 2026.3.1 from the command line with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on the whole project, on a clean copy that holds only the tracked files. It finished in 50 seconds with exit code 0 and wrote 28 result files with 993 reports.

| Inspection | Reports | Note |
| --- | ---: | --- |
| GDScript: field type can be specified | 74 | Type hints: 57 in `tests/`, 8 in `ui/`, 5 in `sim/` and 4 in `art/`. Style only. |
| GDScript: string name member usage | 17 | All in `tests/`. Style only. |
| GDScript reader errors | 0 | 156 before the nine lines below were changed. |
| JavaScript unresolved reference | 444 | Node names such as `require` (124), `process` (94), `__dirname` (22) and `module` (12) in the Node test files, and test helper names such as `waitFor` (26) and `setFixedTime` (17). Rider has no Node typings here. |
| Grammar and style (Grazie) | 225 | Prose in the booth pages (104), the docs (97) and comments. |
| Other (CSS, HTML links, duplicated code, JS style) | 233 | Includes 62 reports about the design mock page `docs/design/tiny-harbour-mock.html`, 51 loose equality reports in the vendored QR encoder `booth/qrcodegen.js` and 18 unused CSS reports in `booth/site.css`. |

The Node names are real in Node, where those tests run. The GDScript hints are style suggestions and the tests pass as written.

## 0.5.0 after the fault hunt (23 December 2026, 12:45 PM to 6:30 PM)

The first run of the day, at 12:45 PM, listed 1,130 reports. 156 of them came from nine lines of GDScript: Rider's reader does not accept a remainder written without spaces, such as `index%3`. We put the spaces in. Nothing else changed in those lines, every Godot suite passed again, and the 156 reports are gone. The runs at 12:48 PM, 4:01 PM and 4:31 PM listed 974 reports each. The runs at 5:41 PM and 6:30 PM listed 972. The run at 7:33 PM listed 974: the two more are type hints on two new lines in `tests/hud_pixels.gd`. The run at 12:11 AM on 24 December lists 976: three more Node names in the longer `tests/launch_keys.cjs`, three fewer notes in the test and film scripts and two more in the docs. The run at 12:48 AM, after a change in three picture tests, lists the same 976. So does the run at 2:21 AM, after the change for the staff page in `booth/score-bridge.js`. The run at 4:28 AM, after the two fixes for a slow PC and a reload, lists 991: 16 more Node names in the new `tests/slow-pc.cjs` and in `tests/booth-faults.cjs`, one wait loop with an empty body, and two fewer notes. None of them is about the game. The run at 6:21 AM, after the change at the edge of the stage, lists 993: two more notes about the longer `tests/look-pages.cjs`. The run at 6:29 AM, with the new crane picture, lists the same 993.

## 0.5.0 (20 December 2026, 4:47 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran JetBrains Rider 2026.3.1 from the command line with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on the whole project, on a clean copy that holds only the tracked files. It needs no window and no licence prompt. It finished in 70 seconds with exit code 0 and wrote 27 result files with 1,098 reports. Rider reads GDScript, so the Godot code was inspected too. The project has grown since the 0.4.0 run below (new pages, tests and art scripts), so the count is higher.

| Inspection | Reports | Note |
| --- | ---: | --- |
| GDScript: field type can be specified | 72 | Type hints: 55 in `tests/`, 8 in `ui/`, 5 in `sim/` and 4 in `art/`. Style only. |
| GDScript: string name member usage | 17 | All in `tests/`. Style only. |
| GDScript reader errors | 156 | 18 lines in 6 files. Nine of them hold a remainder written without spaces, such as `index%3`, which Rider's GDScript reader does not accept. The other nine follow them. Godot runs these files and its test suites pass. |
| JavaScript unresolved reference | 405 | Node names such as `require` (115), `process` (86), `__dirname` (21) and `module` (12) in the Node test files, and test helper names such as `waitFor` (24) and `setFixedTime` (17). Rider has no Node typings here. |
| Grammar and style (Grazie) | 224 | Prose in the booth pages (104), the docs (96) and comments. |
| Other (CSS, HTML links, duplicated code, JS style) | 224 | Includes 62 reports about the design mock page `docs/design/tiny-harbour-mock.html`, 51 loose equality reports in the vendored QR encoder `booth/qrcodegen.js` and 18 unused CSS reports in `booth/site.css`. |

Nothing was changed because of this run. The Node names are real in Node, where those tests run. The GDScript hints are style suggestions and the tests pass as written. A later pass could add types and put spaces round `%`.

## 0.4.0 booth edition (18 December 2026, 2:46 PM)

[scripts/inspect.ps1](../scripts/inspect.ps1) ran JetBrains Rider 2026.3.1 from the command line with the [Contest profile](../.idea/inspectionProfiles/Contest.xml) on the whole project. It needs no window and no licence prompt. It finished in 49 seconds with exit code 0 and wrote 23 result files with 584 reports. Rider reads GDScript, so the Godot code was inspected too.

| Inspection | Reports | Note |
| --- | ---: | --- |
| GDScript: field type can be specified | 54 | Type hints in `art/`, `ui/`, `sim/` and `tests/`. Style only. |
| GDScript: string name member usage | 5 | Style only. |
| JavaScript unresolved reference | 163 | Node names such as `require` (72), `process` (46), `module` (12) and `__dirname` (9) in the Node test files. Rider has no Node typings here. |
| Grammar and style (Grazie) | 144 | Prose in docs and comments. |
| Other (CSS, HTML links, duplicated code, JS style) | 218 | Includes the engine notices file and the vendored QR encoder. |

Nothing was changed because of this run. The Node names are real in Node, where those tests run. The 59 GDScript hints are style suggestions and the tests pass as written. A later pass could add types.
