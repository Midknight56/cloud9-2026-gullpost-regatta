"""Builds the Gullpost Regatta film from the takes made by capture.mjs.

    python docs/film/assemble.py <films folder>

Cuts between the recorded pages (game, second screen board, postcard page, the repo files), burns in captions and
writes the exact .srt from the same times. The game's own sound is kept. The voice is added afterwards
with a free text to speech model. Run from the repo root.
"""
import bisect
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

if len(sys.argv) < 2:
    sys.exit("Usage: python docs/film/assemble.py <films folder>")
OUT = Path(sys.argv[1])
REPO = Path(__file__).resolve().parents[2]
FFMPEG = shutil.which("ffmpeg") or sys.exit("ffmpeg is not on the PATH")
FPS = 30
marks = json.loads((OUT / "marks.json").read_text())
T0 = marks["t0"]
M = marks["mark"]
END = M["end-game"]


def run(*args):
    subprocess.run([FFMPEG, "-v", "error", "-y", *map(str, args)], check=True)


def frames(name):
    data = json.loads((OUT / f"{name}.frames.json").read_text())["frames"]
    return [t for t, _ in data], [f for _, f in data]


def clip(name, start_abs, seconds, label):
    """A constant 30 per second clip of one recorded page, from absolute time start_abs."""
    times, files = frames(name)
    folder = OUT / "frames" / name
    listing = OUT / f"{label}.txt"
    lines = []
    ticks = round(seconds * FPS)
    for i in range(ticks):
        at = start_abs + i / FPS
        k = max(0, bisect.bisect_right(times, at) - 1)
        lines.append(f"file '{(folder / files[k]).as_posix()}'\nduration {1 / FPS:.6f}")
    lines.append(f"file '{(folder / files[max(0, bisect.bisect_right(times, start_abs + seconds) - 1)]).as_posix()}'")
    listing.write_text("\n".join(lines))
    target = OUT / f"{label}.mp4"
    if os.environ.get("REUSE") and target.exists():
        return target
    # The last listed frame has no duration of its own and would add one frame to every clip (0.033 s per cut, about 0.47 s
    # over the film), so the picture would drift behind the captions, the voice and the game sound. The frame count fixes that.
    run("-f", "concat", "-safe", "0", "-i", listing, "-vf", f"fps={FPS},scale=1920:1080,format=yuv420p", "-frames:v", ticks,
        "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-an", target)
    listing.unlink()
    return target


segments = []  # (label, name, start_abs, seconds)


def game_cut(label, source, a, b):
    """Part of the first take: a to b seconds after the take began."""
    segments.append((label, source, T0 + a, b - a))


# the first take, always continuous in time, so the game sound stays in step
game_cut("s01", "game", 0.0, 46.5)
game_cut("s02", "board", 46.5, 50.136)
game_cut("s03", "card", 50.136, 56.0)
game_cut("s04", "game", 56.0, 101.5)
game_cut("s05", "board", 101.5, 105.0)
game_cut("s06", "game", 105.0, END)
viewer = [("v-e2e", 10), ("v-state", 5), ("v-outside", 6), ("v-task", 5.5), ("v-log", 5), ("v-guidelines", 4), ("v-air", 6.5), ("v-rider", 5.5)]
for name, seconds in viewer:
    times, _ = frames(name)
    segments.append((name, name, times[0] + 0.15, seconds))
segments.append(("s99", "game", T0 + 0.0, 5.5))  # the close: the product, working, from the first take

parts = []
for label, source, start, seconds in segments:
    parts.append(clip(source, start, seconds, label))
silent = OUT / "silent.mp4"
(OUT / "concat.txt").write_text("\n".join(f"file '{p.as_posix()}'" for p in parts))
run("-f", "concat", "-safe", "0", "-i", OUT / "concat.txt", "-c", "copy", silent)
total = sum(round(s * FPS) for *_, s in segments) / FPS   # whole frames: the sound is exactly as long as the picture

log = (REPO / "docs" / "JETBRAINS-LOG.md").read_text(encoding="utf-8")
rows = [row for row in log.splitlines() if row.startswith("| 2026") and "read only the loose fault report" not in row and "nothing to read" not in row]  # a run that read no code does not count
tasks = sum("| Junie task (" in row for row in rows)
reviews = sum("| Junie review (" in row for row in rows)
rider = re.search(r"with ([\d,]+) reports", (REPO / "docs" / "RIDER.md").read_text(encoding="utf-8")).group(1)  # the newest run is the first section
cum = {}
pos = 0.0
for label, _, _, seconds in segments:
    frames_here = round(seconds * FPS) / FPS
    cum[label] = (pos, pos + frames_here)
    pos += frames_here

captions = [
    (0.0, 4.6, "Gullpost Regatta: a one tap mail drop game for a Cloud9 booth."),
    (4.6, 9.6, "Tap once. The bag swings, so lead the moving ferry."),
    (9.6, 14.6, "A booth game must teach itself in seconds, then hand over to the next guest."),
    (14.6, 22.0, "Cloud9's own booth game, the AWS Aim Trainer, generated 83 leads. Source: Cloud9 case study."),
    (22.0, 28.0, "Lead the target. The same timing as a skillshot."),
    (28.0, 34.5, "Eight ferries, one tap each. The wind card shows where the breeze pushes the bag."),
    (34.5, 41.0, "A direct hit on the hatch scores 100. The rest of the deck scores 60."),
    (41.0, 46.5, "The postcard shows points, total miss and a QR code. Top ten add initials."),
    (46.5, 50.1, "The second screen board updates by itself."),
    (50.1, 56.0, "Scan this code and the same postcard opens on your phone."),
    (56.0, 62.0, "Next guest. A second visitor starts at once, with nothing carried over."),
    (62.0, 69.0, "Eight ferries, each on its own path. A run takes about 42 seconds."),
    (69.0, 76.0, "On the Booth setting the last four ferries have a wider deck, so late ferries stay winnable."),
    (76.0, 83.0, "Everything runs offline from the booth PC. The tests block every network request."),
    (83.0, 92.5, "Every landing shows its distance from the hatch, in plain units."),
    (92.5, 98.0, "The gull cheers a hit, winks at a catch and gasps at a miss."),
    (98.0, 101.5, "Second visitor done: new name, new QR code."),
    (101.5, 105.0, "Both guests ranked. Ties go to total miss."),
    (105.0, 108.4, "After eight seconds the screen resets by itself."),
    (108.4, END, "Practice shows the projected path. It never touches the board."),
    (cum["v-e2e"][0], cum["v-e2e"][1], "We tested the packaged build end to end: 36 of 36 checks pass at 1280 by 720 and 1920 by 1080."),
    (cum["v-state"][0], cum["v-state"][1], "All 57,697 model checks pass."),
    (cum["v-outside"][0], cum["v-outside"][1], "The QR encoder matches a public capacity table, 10 of 10."),
    (cum["v-task"][0], cum["v-task"][1], "JetBrains Junie took its work from task files like this one."),
    (cum["v-log"][0], cum["v-log"][1], f"Every Junie run is logged: {tasks} tasks and {reviews} reviews."),
    (cum["v-guidelines"][0], cum["v-guidelines"][1], "Junie's guidelines keep commits clean and tests first."),
    (cum["v-air"][0], cum["v-air"][1], "JetBrains Air hunted for a fault our tests had missed. It found one, and fixed it."),
    (cum["v-rider"][0], cum["v-rider"][1], f"Rider checked the Godot project: {rider} reports, triaged."),
    (cum["s99"][0], cum["s99"][1], "Gullpost Regatta. Open source and ready for the booth."),
]


def stamp(t):
    h, rest = divmod(t, 3600)
    m, s = divmod(rest, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}".replace(",1000", ",999")


srt = OUT / "film.srt"
srt.write_text("\n\n".join(f"{i}\n{stamp(a)} --> {stamp(b - 0.05)}\n{text}" for i, (a, b, text) in enumerate(captions, 1)) + "\n", encoding="utf-8")

# the game sound: normalised, padded with silence to the film length
audio = OUT / "sound.wav"
run("-i", OUT / "game.webm", "-af", "loudnorm=I=-22:TP=-3:LRA=8,aresample=48000:async=1:first_pts=0,apad", "-ac", "2", "-t", f"{total:.6f}", audio)
# loudnorm starts its output 2 ms late. The resample fills that gap with silence, then endless silence follows and the cut at
# the film length makes the sound exactly as long as the picture.

film = OUT / "gullpost-regatta-silent-voice.mp4"
# The picture is 90 percent of the frame, over a dark, soft copy of itself. The captions stand in the free band below it, so they
# never lie over a button, a score or a mask.
# While the postcard page shows, its QR code stands beside it, large enough to scan from the film.
CODE = f"overlay=118:280:enable='between(t,{cum['s03'][0]:.3f},{cum['s03'][1] - 0.02:.3f})'"
LAYOUT = ("[0:v]split[front][back];[back]scale=480:270,boxblur=12:2,scale=1920:1080,eq=brightness=-0.22:saturation=0.85[soft];"
          "[front]scale=1728:972:flags=lanczos[small];[soft][small]overlay=96:10[page];" + f"[page][2:v]{CODE},ass=film.ass[out]")


def ass_time(t):
    h, rest = divmod(t, 3600)
    m, sec = divmod(rest, 60)
    return f"{int(h)}:{int(m):02d}:{sec:05.2f}"


# captions as ASS so the size is in real pixels of the 1920 x 1080 picture
head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\n"
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n"
        "Style: Cap,Segoe UI,40,&H00FFFFFF,&H00FFFFFF,&H4A140E08,&H4A140E08,-1,0,0,0,100,100,0,0,3,14,0,2,60,60,26,1\n\n"
        "[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n")
events = "".join(f"Dialogue: 0,{ass_time(a)},{ass_time(b - 0.05)},Cap,,0,0,0,,{text}\n" for a, b, text in captions)
(OUT / "film.ass").write_text(head + events, encoding="utf-8")
os.chdir(OUT)
run("-i", "silent.mp4", "-i", "sound.wav", "-i", "code.png", "-filter_complex", LAYOUT, "-map", "[out]", "-map", "1:a", "-c:v", "libx264", "-crf", "17", "-preset", "medium",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", film.name)
print(json.dumps({"seconds": round(total, 2), "film": str(film), "captions": len(captions), "tasks": tasks, "reviews": reviews}))
