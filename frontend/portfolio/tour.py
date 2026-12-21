"""Run from frontend after tour.mjs and captions.mjs. Requires ffmpeg."""
import json
from pathlib import Path
import subprocess as sp

src = Path(".preview/tour")
scenes = json.loads((src / "frames.json").read_text())
assert len(scenes) == 15
for language in ["en", "fa"]:
    output = Path("public/tour", language + ".mp4")
    with sp.Popen([
        "ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", "10",
        "-vcodec", "mjpeg", "-i", "-", "-framerate", "1/5", "-i", str(src / (language + "-%d.png")),
        "-filter_complex",
        "[0:v]scale=1706:960:flags=lanczos,pad=1920:960:107:0:color=0x082f2b,setsar=1[ui];"
        "[1:v]fps=10[text];[ui][text]vstack=shortest=1[main];"
        "color=c=0xff995e:s=1920x6:r=10[bar];[main][bar]overlay=x='-W+W*t/75':y=H-h:shortest=1[v]",
        "-map", "[v]", "-t", "75", "-an", "-c:v", "libx264", "-threads", "6",
        "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags","+faststart", str(output)
    ], stdin=sp.PIPE) as proc:
        for scene in scenes:
            for n in range(50):
                frame = scene[min(len(scene)-1, int(n*len(scene)/48))]
                proc.stdin.write((src / frame).read_bytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError(output)
    print(language, output.stat().st_size)
