# A fault hunt with JetBrains Air

23 December 2026. A coding agent ran inside JetBrains Air (the command line tool) in its own copy of this repo. Its whole brief was one page: [the task file](tasks/12-air-fault-hunt.md). All tests were green before it began. The job: find one real fault that the tests miss, prove it with a test that fails, then fix it. The run took 2.3 minutes.

## What it looked at

| # | Where | How a guest meets it | Real? | What happened then |
| --- | --- | --- | --- | --- |
| 1 | QR code | Reach the top ten, save initials, then scan the code. The phone shows the bird name, not the initials. | Yes | Fixed in this run |
| 2 | Initials bar | Type initials and press Enter. Nothing is saved, and the bar closes after 6 seconds. | Yes | Fixed by Junie, [task 13](tasks/13-enter-key.md) |
| 3 | Title | The booth has its own name. The title can show the default name until the first turn starts. | Only with a slow config file | Fixed on 24 December: the page tells the game when the file arrives |
| 4 | Midnight | A run starts before midnight and ends after it. The bar for initials does not open. | Yes | Fixed on 24 December: the bar looks on the board of the day the run began |
| 5 | Initials bar | The next guest sees the initials of the last guest. | No | The box was empty |
| 6 | booth.json | A missing or wrong value stops the booth. | No | Every bad value gave a working setup |
| 7 | Board | Equal scores get the wrong rank. | No | Equal rows share a rank |
| 8 | Staff PIN | A wrong PIN opens the reset. | No | Refused |

## The fault it fixed

A guest in the top ten can save initials. The board and the postcard on the screen changed, but the QR code did not. So the guest took a postcard with another name home. The game drew the code once, before the guest typed a name. Now it draws the code again when the name changes.

## The test failed first

It also fails today when the fix is taken out:

```text
504 injected control checks, 1 failures
the QR code changes when the guest adds initials
```

## How the result was checked

- The fix was taken out again: the new test fails. With the fix back, every test passes.
- Junie fixed fault 2, with the test first. The host test now presses 1, Space, Enter and Tab in the bar, and the game never sees those keys.
- Junie then reviewed the whole branch and found no defect.
- An earlier review run showed a pause check that failed on a slow PC. The game was right and the test was wrong. The test no longer depends on the speed of the PC.
