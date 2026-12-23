# Task 13: the Enter key works in the initials bar

The fault hunt of task 12 found one more fault. Fix it. Small change only, in `booth/launch.js`: no new colour, size or position, no new dependency, no change in the Godot project.

## The fault

`booth/launch.js`, the first `keydown` listener. It cancels Enter and Space for everything inside `#initials`. So a guest who types initials and presses Enter saves nothing, and the bar closes after 6 seconds. A guest who moves to Save or Skip with Tab cannot press them with the keyboard either.

## The change

In that listener, for an event inside `#initials`:

1. Keep `heldInputs.clear()`, `event.stopImmediatePropagation()` and `event.preventDefault()` for Enter and Space. The game must never see the key.
2. A held key (`event.repeat`) and a key during text composition (`event.isComposing`) do nothing more.
3. Enter in `#initials-input` calls `initials.requestSubmit()`, so it takes the same path as the Save button. Space in the box does nothing, as today.
4. Enter or Space on the Save or Skip button presses that button (`event.target.click()`).

The same key press must never start a new turn after the bar closes. The game ignores a repeated key and a release without a press, so no more code is needed for that. The test proves it.

## Tests first. Show them fail, then make them pass

`tests/host.cjs`, in the three turns that are already there:

1. First turn: today the test presses `1`, `Space`, `Enter` and then clicks Save. Change it: type the initials, press `1` and `Space`, check that the phase and the run did not change and the bar is still open, then press `Enter`. The bar hides, the focus is on the canvas, the run is the same, the phase is still `results`, and the board shows `ABC`.
2. Third turn: move the focus to Skip with the keyboard and press `Enter` in place of the click. The bar hides, the random name stays and the run is the same.
3. Keep one click on Save in `tests/e2e.cjs` as it is.

`tests/host.cjs` needs a Web export and a browser. If it cannot run in this copy, add the same checks as a small Node test in `tests/launch_keys.cjs` that loads `booth/launch.js` with a small fake page, and say so.

## Done when

`node tests/logic.cjs` and the new or changed test pass. Do not commit. Do not run git. Do not change the Godot files.
