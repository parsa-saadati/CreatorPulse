"""Replace soundtrack without re-encoding picture. Requires Python and FFmpeg."""

import array
import math
import random
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RATE = 48000
TOUR = "open slide tap tick ok slide warn tick tap slide ok tap ok tick end"
CASE = "open tap warn tick tick pair slide ok warn ok tap end"


def effects(cues, interval):
    samples = array.array("h", [0]) * (RATE * interval * len(cues))
    rng = random.Random(4242)

    def tone(at, hz, duration, level):
        start = round(at * RATE)
        for i in range(round(duration * RATE)):
            t = i / RATE
            # Rounded attack and rapidly decaying glass/wood resonance.
            env = (1 - math.exp(-600 * t)) * math.exp(-7 * t / duration)
            angle = math.tau * hz * t
            wave = math.sin(angle) + 0.18 * math.sin(2.07 * angle)
            samples[start + i] += round(32767 * level * env * wave)

    def slide(at):
        start = round(at * RATE)
        low = high = 0.0
        length = int(0.33 * RATE)
        for i in range(length):
            phase = i / length
            high += (0.09 + phase * 0.2) * (rng.uniform(-1, 1) - high)
            low += 0.044 * (high - low)
            samples[start + i] += round(4700 * (high - low) * math.sin(math.pi * phase) ** 2)

    for index, cue in enumerate(cues):
        at = index * interval + 0.12
        if cue in ("slide", "open", "end"):
            slide(at)
        if cue in ("tap", "tick", "pair"):
            tone(at, 560 if cue == "tick" else 360, 0.115, 0.31)
            tone(at, 1280, 0.055, 0.095)
            if cue == "pair":
                tone(at + 0.18, 455, 0.11, 0.31)
        elif cue == "warn":
            tone(at, 345, 0.29, 0.25)
            tone(at + 0.14, 270, 0.39, 0.21)
        elif cue in ("ok", "open", "end"):
            tone(at + 0.07, 587, 0.46, 0.18)
            tone(at + 0.19, 880 if cue != "end" else 440, 0.68, 0.15)
        elif cue != "slide":
            raise ValueError(cue)
    if sys.byteorder == "big":
        samples.byteswap()
    return samples.tobytes()


def mix(path, cues, interval=5):
    duration = len(cues) * interval
    actual = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=duration", "-of", "csv=p=0", path,
    ])
    if abs(float(actual.split(b",")[0]) - duration) > 0.04:
        raise ValueError(f"{path} does not match the cue sheet")
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        target = Path(temp) / path.name
        subprocess.run([
            "ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ar", str(RATE),
            "-ac", "1", "-i", "pipe:0", "-map", "0:v:0", "-map", "1:a:0",
            "-map_metadata", "-1", "-map_chapters", "-1", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", target,
        ], input=effects(cues, interval), check=True)
        target.replace(path)


if __name__ == "__main__":
    for lang in ("en", "fa"):
        mix(ROOT / f"frontend/public/tour/{lang}.mp4", TOUR.split())
        suffix = "-fa" if lang == "fa" else ""
        mix(ROOT / f"docs/concurrency-test/CreatorPulse{suffix}.mp4", CASE.split())

