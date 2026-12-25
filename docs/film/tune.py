"""The game's own tune for the drawn scenes of the film: the notes and the two instruments of audio/HarborAudio.gd.

    python docs/film/tune.py <seconds> <out.wav>
"""
import re
import sys
import wave
from pathlib import Path

import numpy as np

RATE = 48000
BEAT = 60 / 96
SOURCE = Path(__file__).resolve().parents[2] / "audio" / "HarborAudio.gd"
STOPS = [[int(n) for n in row.split(",")] for row in re.findall(r"\[(-?\d+(?:,-?\d+){7})\]", SOURCE.read_text(encoding="utf-8"))]
assert len(STOPS) == 8


def tone(note):
    """A positive number plucks a string, a negative one blows the reed, as in the game. Here a note rings a little longer."""
    hz, reed = 440 * 2 ** ((abs(note) - 69) / 12), note < 0
    seconds = 0.8 if reed else 1.1
    t = np.arange(int(RATE * seconds)) / RATE
    u = t / seconds
    parts = (hz, hz * 3, hz * 5) if reed else (hz, hz * 2.003, hz * 3.01)
    shape = 0.5 * np.sin(np.pi * u) ** 0.65 * (1 + 0.06 * np.sin(2 * np.pi * 5 * t)) if reed else np.minimum(1, u * 180) * (1 - u) ** 2.6
    return shape * sum(np.sin(2 * np.pi * part * t) / (i + 1) for i, part in enumerate(parts))


def tune(seconds):
    """Mono sound of that length: all eight stops of the tune one after the other, again and again, with a soft echo."""
    out = np.zeros(int(RATE * (seconds + 3)))
    beat = 0
    while beat * BEAT < seconds:
        note = STOPS[beat // 8 % 8][beat % 8]
        if note:
            sound = tone(note)
            for turn, gain in ((0, 1.0), (1, 0.34), (2, 0.13)):
                first = int(RATE * (beat * BEAT + turn * 0.4688))
                piece = sound[: max(0, len(out) - first)]
                out[first:first + len(piece)] += piece * gain
        beat += 1
    out = out[: int(RATE * seconds)]
    return out / np.abs(out).max()


if __name__ == "__main__":
    with wave.open(sys.argv[2], "wb") as clip:
        clip.setnchannels(1)
        clip.setsampwidth(2)
        clip.setframerate(RATE)
        clip.writeframes((tune(float(sys.argv[1])) * 0.5 * 32767).astype("<i2").tobytes())
