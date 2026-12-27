"""Builds the Gullpost Regatta film from the takes made by capture.mjs.

    python docs/film/assemble.py <films folder>

Cuts between the recorded pages (game, second screen, staff page) and the drawn scenes, moves the camera with one slow zoom
at most in each shot, burns in the captions and writes the exact .srt from the same times. The game's own sound is kept, and
the game's own tune plays under the drawn scenes. The voice is added afterwards with a free text to speech model.
"""
import bisect
import json
import re
import shutil
import subprocess
import sys
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import ImageFont

from tune import RATE, tune

if len(sys.argv) < 2:
    sys.exit("Usage: python docs/film/assemble.py <films folder>")
OUT = Path(sys.argv[1]).resolve()
REPO = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or sys.exit("ffmpeg is not on the PATH")
FPS = 30
data = json.loads((OUT / "marks.json").read_text())
M = data["mark"]
shots = []  # name, source, first second in the take, seconds, zoom (starts after, size, x and y of the point in the middle)


def run(*args):
    subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-y", *map(str, args)], check=True, cwd=OUT)


def shot(name, source, start, seconds, zoom=None):
    shots.append((name, source, start, round(seconds * FPS) / FPS, zoom))


def film_time(name, take_time=None, after=0.0):
    """When the film shows this moment of the take. Without a take time: the start of the shot."""
    begin = 0.0
    for label, _, start, seconds, _ in shots:
        if label == name:
            return begin + (take_time - start if take_time is not None else 0) + after
        begin += seconds
    raise KeyError(name)


P1, P2 = M["press1"], M["press2"]
shot("story", "story", M["story"], 9.6)
shot("run", "game", P1 - 8.9, 8.9 + 16.9)                                     # the title, the start, two landings, the breeze
shot("miss", "game", P1 + 16.9, 5.3, (2.1, 1.4, 0.17, 0.6))                    # stop 4: the gull's advice
shot("deck", "deck", M["deck"], 6.2)                                          # the same drop on both decks
shot("sixth", "game", P1 + 27.3, 4.5)                                         # stop 6, on the wider deck
shot("frames", "frames", M["frames"], 6.9)                                    # one press at 30, 60 and 120 frames a second
shot("rest", "game", P1 + 32.0, M["results1"] - P1 - 32.0)                     # stops 7 and 8
shot("card", "game", M["results1"], M["saved"] + 1.4 - M["results1"], (3.6, 1.5, 0.433, 0.333))   # the postcard, then the initials
shot("board", "board", M["saved"] - 1.3, 4.2, (0.9, 1.3, 0.5, 0.34))
shot("phone", "phone", M["phone"], 6.4)
shot("next", "game", P2 - 1.7, 6.4)
shot("last", "game", P2 + 37.0, M["results2"] + 2.3 - P2 - 37.0)
shot("first place", "board", M["results2"] - 0.45, 4.6, (1.5, 1.3, 0.5, 0.34))
shot("reset", "game", M["reset"] - 2.2, 4.9)
shot("practice", "game", M["practice"] + 1.7, 8.6)
shot("staff", "staff", M["staff"], M["cleared"] + 0.1 - M["staff"], (1.3, 1.7, 0.5, 0.5))
shot("cleared", "staff", M["cleared"] + 0.1, 3.0)
shot("offline", "offline", M["offline"], 11.6)
shot("outside", "outside", M["outside"], 6.4)
shot("tools", "tools", M["tools"], 11.2)
shot("fault", "fault", M["fault"], 6.6)
shot("fixed", "fixed", M["fixed"], 6.0)
shot("close", "game", M["title"] + 0.6, 5.0)
total = sum(s[3] for s in shots)

T = film_time
captions = [  # from, to, words. The words between stars are in the sun yellow of the game.
    (0.0, 5.0, "In 1874, Captain Westcott rowed out to *ships that did not stop*."),
    (5.0, 9.4, "The crew lowered *a bucket*. He filled it while the ship moved on."),
    (T("run"), T("run") + 4.6, "Gullpost Regatta makes that a *one tap game* for a Cloud9 booth."),
    (T("run") + 4.6, T("run", P1 + 0.7), "A booth game must *teach itself in seconds*, then hand over to the next guest."),
    (T("run", P1 + 0.7), T("run", P1 + 5.3), "The bag swings and the ferry moves. So *lead the target*, like a skillshot."),
    (T("run", P1 + 5.3), T("run", P1 + 7.9), "The hatch scores *100 points*."),
    (T("run", P1 + 8.4), T("run", P1 + 11.2), "The rest of the deck scores *60*."),
    (T("run", P1 + 11.8), T("run", P1 + 16.8), "From the third ferry on, *a breeze* pushes the bag. The wind card shows where."),
    (T("miss", P1 + 18.2), T("miss", P1 + 22.2), "After a miss, the gull says if you should *press sooner or later*."),
    (T("deck") + 0.1, T("sixth"), "The breeze grows. So on the Booth setting, *the last four ferries have a wider deck*."),
    (T("frames") + 0.1, T("rest"), "A slow PC stays fair: the same press scores the same at *30, 60 or 120 frames a second*."),
    (T("rest") + 2.6, T("rest") + 6.4, "A run is eight ferries, *about 42 seconds*."),
    (T("card") + 0.2, T("card") + 4.5, "Then comes *a postcard*: the points, the rank and a QR code."),
    (T("card") + 4.5, T("board"), "A guest in the top ten *adds initials*."),
    (T("board"), T("phone"), "The board on *the second screen* updates by itself."),
    (T("phone") + 0.1, T("next"), "Scan the code, and *the postcard opens on a phone*. No app, no account."),
    (T("next") + 0.1, T("next") + 4.6, "*The next guest* starts with one press. Nothing is carried over."),
    (T("last", M["results2"] - 0.7), T("reset"), "This guest scores *720* and takes *first place*."),
    (T("reset") + 0.1, T("practice"), "If nobody presses, the title comes back *after 15 seconds*."),
    (T("practice") + 0.05, T("practice") + 4.4, "*Practice* draws the path of the bag. It never touches the board."),
    (T("staff") + 0.3, T("offline") - 0.2, "At the end of the day, *staff clear the board* with a PIN. Tomorrow starts empty."),
    (T("offline") + 0.1, T("offline") + 6.3, "One PC runs it all, with *0 requests to the internet*. Only the guest's phone goes online."),
    (T("offline") + 6.3, T("outside"), "Our test plays *100 guests in a row*: {passed} of {rows} checks pass."),
    (T("outside") + 0.1, T("tools"), "How much fits in *a QR code*? Our sizes match a public table, *10 of 10*."),
    (T("tools") + 0.1, T("tools") + 6.4, "JetBrains *Junie* did {tasks} tasks and {reviews} reviews. *Rider* checked the whole project."),
    (T("tools") + 6.4, T("fault"), "Then *JetBrains Air* found four faults that every test had missed."),
    (T("fault") + 0.1, T("fixed"), "One of the four: a guest saved AB, but *the phone still showed a bird name*."),
    (T("fixed") + 0.1, T("close"), "Now *the game draws the code again*, and the new test passes."),
    (T("close") + 0.1, total, "Gullpost Regatta: *one tap, eight ferries, next guest*."),
]
rows = [r for r in (REPO / "docs" / "JETBRAINS-LOG.md").read_text(encoding="utf-8").splitlines()
        if r.startswith("| 2026") and not re.search("read only the loose fault report|nothing to read", r)]  # a run that read no code does not count
count = {"tasks": sum("| Junie task (" in r for r in rows), "reviews": sum("| Junie review (" in r for r in rows)}
tests = [r["result"] for r in json.loads((REPO / "docs" / "e2e-results.json").read_text(encoding="utf-8"))["rows"]]
count |= {"passed": tests.count("PASS"), "rows": len(tests)}
captions = [(a, b, text.format(**count)) for a, b, text in captions]
SIZE = 43
letters = ImageFont.truetype(str(REPO / "art" / "fonts" / "Fredoka-600.ttf"), SIZE)
for (a, b, text), after in zip(captions, captions[1:] + [(total + 1, 0, "")]):
    assert a < b <= after[0] + 1e-6, ("caption times", text)
    assert letters.getlength(text.replace("*", "")) < 1800, ("too wide", text)


def clip(item):
    """One shot: the page as 90 percent of the frame, over a dark, soft copy of itself. The captions stand in the free band below."""
    number, (name, source, start, seconds, zoom) = item
    listed = json.loads((OUT / f"{source}.frames.json").read_text())["frames"]
    times, files = [t for t, _ in listed], [f for _, f in listed]
    ticks = round(seconds * FPS)
    lines = []
    for i in range(ticks + 1):
        k = max(0, bisect.bisect_right(times, start + i / FPS) - 1)
        lines.append(f"file 'frames/{source}/{files[k]}'" + (f"\nduration {1 / FPS:.6f}" if i < ticks else ""))
    (OUT / f"shot{number:02d}.txt").write_text("\n".join(lines))
    front = "scale=1728:972:flags=lanczos"
    if zoom:
        at, size, x, y = zoom
        ease = f"st(0,clip((on/{FPS}-{at})/0.9,0,1));1+{size - 1:.3f}*ld(0)*ld(0)*(3-2*ld(0))"
        front = (f"scale=3456:1944:flags=lanczos,zoompan=z='{ease}':x='clip({x}*iw-iw/zoom/2,0,iw-iw/zoom)':y='clip({y}*ih-ih/zoom/2,0,ih-ih/zoom)'"
                 f":d=1:s=1728x972:fps={FPS}")
    graph = (f"[0:v]fps={FPS},split[a][b];[b]scale=480:270,boxblur=12:2,scale=1920:1080,eq=brightness=-0.22:saturation=0.85[soft];"
             f"[a]{front}[page];[soft][page]overlay=96:10,format=yuv420p[out]")
    # The last listed picture has no time of its own and would add one picture to every shot. The picture count stops that.
    run("-f", "concat", "-safe", "0", "-i", f"shot{number:02d}.txt", "-filter_complex", graph, "-map", "[out]", "-frames:v", ticks,
        "-c:v", "libx264", "-crf", "15", "-preset", "veryfast", "-an", f"shot{number:02d}.mp4")


with ThreadPoolExecutor(4) as pool:
    list(pool.map(clip, enumerate(shots)))
(OUT / "concat.txt").write_text("\n".join(f"file 'shot{n:02d}.mp4'" for n in range(len(shots))))
run("-f", "concat", "-safe", "0", "-i", "concat.txt", "-c", "copy", "silent.mp4")

# The sound: the game where the game is on the screen, the game's tune under the title and the drawn scenes.
raw = subprocess.run([FFMPEG, "-v", "error", "-i", "game.webm", "-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"], cwd=OUT, capture_output=True, check=True).stdout
game = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
bed = np.zeros((round(total * RATE), 2), dtype="float64")


def lay(sound, begin, gain, fade):
    """Puts a sound into the film at `begin` seconds, with a soft start and end."""
    first = round(begin * RATE)
    sound = np.array(sound[: len(bed) - first], dtype="float64")
    n = min(round(fade * RATE), len(sound) // 2)
    ramp = np.linspace(0, 1, n)[:, None]
    sound[:n] *= ramp
    sound[len(sound) - n:] *= ramp[::-1]
    bed[first:first + len(sound)] += sound * gain


loud = np.abs(game).max()
for name, source, start, seconds, _ in shots:
    if name == "close" or source not in ("game", "board"):
        continue
    first = round((start - M["sound"]) * RATE)
    lay(game[max(0, first): first + round(seconds * RATE)], film_time(name), 0.5 / loud, 0.06)
music = np.repeat(tune(total)[:, None], 2, axis=1)
for begin, end in ((0.0, T("run", P1 + 0.8)), (T("phone"), T("next") + 0.5), (T("staff"), total)):
    lay(music[round(begin * RATE): round(end * RATE)], begin, 0.16, 0.7)
with wave.open(str(OUT / "bed.wav"), "wb") as out:
    out.setnchannels(2)
    out.setsampwidth(2)
    out.setframerate(RATE)
    out.writeframes((np.clip(bed, -1, 1) * 32767).astype("<i2").tobytes())


def clock(t, comma):
    whole = round(t * 1000)
    text = f"{whole // 3600000:02d}:{whole // 60000 % 60:02d}:{whole // 1000 % 60:02d}"
    return f"{text},{whole % 1000:03d}" if comma else f"{text[1:]}.{whole % 1000 // 10:02d}"


(OUT / "film.srt").write_text("\n\n".join(f"{i}\n{clock(a, True)} --> {clock(b - 0.05, True)}\n{text.replace('*', '')}" for i, (a, b, text) in enumerate(captions, 1)) + "\n", encoding="utf-8")
(OUT / "fonts").mkdir(exist_ok=True)
shutil.copy2(REPO / "art" / "fonts" / "Fredoka-600.ttf", OUT / "fonts")
head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\n\n[V4+ Styles]\n"
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n"
        f"Style: Cap,{' '.join(letters.getname())},{round(SIZE * 1.21)},&H00FFFFFF,&H00FFFFFF,&H005A2B1B,&H005A2B1B,0,0,0,0,100,100,0,0,1,5,0,2,40,40,20,1\n\n"
        "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
key = lambda text: re.sub(r"\*(.+?)\*", r"{\\c&H3FD2FF&}\1{\\c&HFFFFFF&}", text)
(OUT / "film.ass").write_text(head + "".join(f"Dialogue: 0,{clock(a, False)},{clock(b - 0.05, False)},Cap,,0,0,0,,{key(text)}\n" for a, b, text in captions), encoding="utf-8")
name = "gullpost-regatta-silent-voice.mp4"
run("-i", "silent.mp4", "-i", "bed.wav", "-vf", "ass=film.ass:fontsdir=fonts", "-af", "loudnorm=I=-25:TP=-4:LRA=9,aresample=48000", "-c:v", "libx264", "-crf", "17", "-preset", "medium",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", f"{total:.6f}", "-movflags", "+faststart", name)
for part in OUT.glob("shot??.*"):
    part.unlink()
(OUT / "times.json").write_text(json.dumps({s[0]: round(film_time(s[0]), 2) for s in shots}, indent=1))
print(json.dumps({"seconds": round(total, 2), "film": name, "captions": len(captions), **count, "phone": round(T("phone"), 1)}))
