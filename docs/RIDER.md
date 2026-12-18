# Rider inspection record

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
