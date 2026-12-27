# Shot list: the Gullpost Regatta film

Every shot of the game, the board and the staff page is a screen recording of the packaged build (0.5.0), 1920 by 1080, 30 frames a second. Two guests really play. The film shows seven of the eight stops of the first turn, then the start and the end of the next one. Captions 1, 2, 10, 11, 16 and 22 to 28 are pictures from `scene.html`: they are drawn from the files in this repository, the opening story comes from the public source named in `docs/story.json`, or they show the real phone page. Captions are burned in and the same text is in `captions.srt`. The voice is the free Kokoro voice `af_heart` (Apache 2.0). The sound is the game itself, and `tune.py` plays its own tune under the pictures.

| Time | Caption (and voice) | On screen |
| --- | --- | --- |
| 0:00 to 0:04 | In 1874, Captain Westcott rowed out to ships that did not stop. | Story scene: a postcard with the captain, his row boat and the moving ship |
| 0:05 to 0:09 | The crew lowered a bucket. He filled it while the ship moved on. | The bucket goes down on its rope and comes up full while the ship moves on |
| 0:09 to 0:14 | Gullpost Regatta makes that a one tap game for a Cloud9 booth. | The title screen of the packaged game |
| 0:14 to 0:19 | A booth game must teach itself in seconds, then hand over to the next guest. | The guest presses. The start card says what one press does |
| 0:19 to 0:23 | The bag swings and the ferry moves. So lead the target, like a skillshot. | Stop 1: the bag swings, the ferry moves, the guest presses |
| 0:23 to 0:26 | The hatch scores 100 points. | Hatch sealed: 100 points |
| 0:26 to 0:29 | The rest of the deck scores 60. | Stop 2, deck catch: 60 points |
| 0:30 to 0:35 | From the third ferry on, a breeze pushes the bag. The wind card shows where. | Stop 3: the wind card has an arrow |
| 0:36 to 0:40 | After a miss, the gull says if you should press sooner or later. | Close: stop 4 is a miss, and the gull says press sooner |
| 0:40 to 0:46 | The breeze grows. So on the Booth setting, the last four ferries have a wider deck. | One drop on both decks, drawn with the numbers of `sim/Course.gd`: it misses ferries 1 to 4 and lands on ferries 5 to 8 |
| 0:51 to 0:58 | A slow PC stays fair: the same press scores the same at 30, 60 or 120 frames a second. | One press at 30, 60 and 120 frames a second: the same path, the same 60 points. The count comes from `tests/run.gd` |
| 1:00 to 1:04 | A run is eight ferries, about 42 seconds. | Stop 7 and stop 8 |
| 1:08 to 1:12 | Then comes a postcard: the points, the rank and a QR code. | The postcard: 520 points, rank 1, QR code |
| 1:12 to 1:15 | A guest in the top ten adds initials. | Close: the guest types AB and saves. The name on the card changes |
| 1:16 to 1:20 | The board on the second screen updates by itself. | The board on the second screen |
| 1:20 to 1:26 | Scan the code, and the postcard opens on a phone. No app, no account. | The QR code of this postcard, large, and the page that it opens on a phone |
| 1:26 to 1:31 | The next guest starts with one press. Nothing is carried over. | The next guest starts with one press, at 0 points |
| 1:37 to 1:44 | This guest scores 720 and takes first place. | The second postcard, then the board with both guests |
| 1:45 to 1:49 | If nobody presses, the title comes back after 15 seconds. | The title comes back by itself |
| 1:49 to 1:54 | Practice draws the path of the bag. It never touches the board. | Practice: dots show the path of the bag |
| 1:58 to 2:06 | At the end of the day, staff clear the board with a PIN. Tomorrow starts empty. | Staff page: the PIN, then the empty board |
| 2:07 to 2:13 | One PC runs it all, with 0 requests to the internet. Only the guest's phone goes online. | Two screens on one PC, and the requests to the internet that were counted |
| 2:13 to 2:18 | Our test plays 100 guests in a row: 36 of 36 checks pass. | The result of the end to end test |
| 2:18 to 2:24 | How much fits in a QR code? Our sizes match a public table, 10 of 10. | The public table beside our numbers |
| 2:25 to 2:31 | JetBrains Junie did 17 tasks and 11 reviews. Rider checked the whole project. | Tools scene: Junie and Rider, then WebStorm and Air |
| 2:31 to 2:36 | Then JetBrains Air found four faults that every test had missed. | JetBrains Air: 4 real faults |
| 2:36 to 2:42 | One of the four: a guest saved AB, but the phone still showed a bird name. | The phone page with the old name, from a code made before the guest saved |
| 2:42 to 2:48 | Now the game draws the code again, and the new test passes. | The same page before and after the fix |
| 2:48 to 2:53 | Gullpost Regatta: one tap, eight ferries, next guest. | The title screen |
