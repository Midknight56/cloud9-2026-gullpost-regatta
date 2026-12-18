"""Check the game's own captured browser mix, never a microphone or other app."""
from array import array
from hashlib import sha256
from math import cos, hypot, sin, tau
from pathlib import Path
import json
import sys
import wave

folder = Path(__file__).resolve().parents[1] / "dist/evidence-0.4.1/output"
if len(sys.argv) == 2:
    folder = Path(sys.argv[1])
report = json.loads((folder / "booth.json").read_text())
recorded = json.loads((folder / "samples.json").read_text())
blocks = recorded["audio"]["blocks"]
# Preference changes republish the current label. They do not replay a cue.
events = []
for message in recorded["events"]:
    if events and (message["phase"], message["label"]) == (events[-1]["phase"], events[-1]["label"]):
        continue
    events.append(message)
frames = 2048
with wave.open(str(folder / "game.wav"), "rb") as file:
    assert file.getnchannels() == 1 and file.getsampwidth() == 2
    rate = file.getframerate()
    assert rate == recorded["audio"]["rate"]
    assert file.getnframes() == len(blocks) * frames
    pcm = array("h", file.readframes(len(blocks) * frames))
    if sys.byteorder == "big":
        pcm.byteswap()


def amplitude(first, last, hz):
    """Normalized magnitude of a known frequency in the mono downmix."""
    i = first * frames
    j = last * frames
    step = tau * hz / rate
    real = sum(pcm[n] * cos(step * n) for n in range(i, j))
    imag = sum(pcm[n] * sin(step * n) for n in range(i, j))
    return 2 * hypot(real, imag) / (j - i) / 32768


def start(ms):
    return next(i for i, b in enumerate(blocks) if b["t"] >= ms)


def isolation(ms, note):
    key = 440 * 2 ** ((note - 69) / 12)
    i = start(ms)
    j = i + 6
    measured = amplitude(i, j, key)
    nearby = max(amplitude(i, j, key + detune) for detune in (-30, 30))
    return {"midi": note, "hz": round(key, 3), "amplitude": round(measured, 6),
            "offPitch": round(nearby, 6)}


result = {
    "releaseSha256": report["releaseSha256"],
    "wavSha256": sha256((folder / "game.wav").read_bytes()).hexdigest(),
    "rate": rate, "blockMs": frames * 1000 / rate,
    "maxPeak": recorded["audio"]["peak"], "clippedFrames": recorded["audio"]["clipping"],
    "quietWindows": {}, "cueRanges": {}, "musicChecks": []
}
assert 0.01 < result["maxPeak"] < 1 and not result["clippedFrames"]
for part, phrase in [("ready", "First ferry"), ("release", "Mail in flight"),
                     ("seal", "Hatch sealed"), ("catch", "Deck catch"),
                     ("miss", "Overboard"), ("timeout", "Too late"),
                     ("postcard", "Saving daily score")]:
    peaks = []
    for event in events:
        if phrase in event["label"]:
            begin = start(event["t"])
            peaks.append(max(block["peak"] for block in blocks[begin:begin+9]))
    assert peaks and min(peaks) > .01, (part, peaks)
    result["cueRanges"][part] = {"count": len(peaks), "min": min(peaks), "max": max(peaks)}

# Use the unmasked second beat at stop one and third beat at stop three. Presses in
# the measured test occur much later, so the drop cannot explain the peaks.
for event in events:
    if not event["label"].endswith("Tap to drop") or event["phase"] != "play":
        continue
    note = 66 if event["label"].startswith("Breakwater") else 54 if event["label"].startswith("Sunward Shoal") else 0
    if not note or event["t"] > next(e["t"] for e in events if e["phase"] == "paused"):
        continue
    onset = event["t"] + (625 if note == 66 else 1250)
    check = isolation(onset, note)
    assert check["amplitude"] > .001 and check["amplitude"] > 3 * check["offPitch"], check
    result["musicChecks"].append(check)
assert len(result["musicChecks"]) == 4
if "windows" in report["audio"]:
    result["quietWindows"] = {name: report["audio"]["windows"][name] for name in ("title", "pause", "reset", "mute")}
    assert not any(result["quietWindows"].values())
print(json.dumps(result, indent=2))
