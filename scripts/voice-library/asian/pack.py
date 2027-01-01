"""Keeps the best reading of each line as a small MP3, in the packs that ../index.py and ../pack.mjs read.

    python pack.py lines.json <ja|ko> <part> <parts> <output folder>

A line that both listeners hear as something else is left out: then the learner's device says it.
"""
import base64
import json
import pathlib
import subprocess
import sys

import numpy as np
import soundfile as sf

from common import LANG, PART, WORK, good, lines, load, rank

out = pathlib.Path(sys.argv[5])
out.mkdir(parents=True, exist_ok=True)
heard = load("heard.json")
made, doubts, seconds, fine = {}, [], 0.0, 0
for line in lines():
    key, text, _ = line
    best = min(heard.get(key, []), key=rank, default=None)
    if best is None:
        doubts.append({"lang": LANG, "key": key, "text": text, "failed": "never read"})
        continue
    fine += good(best, line)
    if best["odd"] or (best["first"] > 0.25 and best["second"] > 0.4):
        doubts.append({"lang": LANG, "key": key, "text": text, **best, "failed": "left out"})
        continue
    if not good(best, line):
        doubts.append({"lang": LANG, "key": key, "text": text, **best})
    sound, rate = sf.read(WORK / f"{key}.{best['take']}.wav", dtype="float32")
    frame = int(rate * 0.02)
    level = np.array([np.sqrt(np.mean(sound[k : k + frame] ** 2)) for k in range(0, max(1, sound.size - frame), frame)])
    loud = np.sqrt(np.mean(level[level > 0.1 * level.max()] ** 2))
    sound = sound * min(0.1 / loud, 0.95 / np.abs(sound).max())
    edge = np.linspace(0, 1, int(rate * 0.008), dtype=np.float32)
    sound[: edge.size] *= edge
    sound[-edge.size :] *= edge[::-1]
    sf.write("clip.wav", sound, rate)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "clip.wav", "-ac", "1", "-b:a", "48k", "clip.mp3"], check=True)
    made[f"{LANG}/{key}"] = base64.b64encode(pathlib.Path("clip.mp3").read_bytes()).decode()
    seconds += sound.size / rate
(out / f"voice-{PART:02d}.json").write_text(json.dumps(made), encoding="utf-8")
(out / f"doubts-{PART:02d}.json").write_text(json.dumps(doubts, ensure_ascii=False, indent=0), encoding="utf-8")
(out / f"sum-{PART:02d}.json").write_text(json.dumps({"clips": len(made), "seconds": seconds, "timed": 0, "failed": sum("failed" in d for d in doubts), "doubts": len(doubts)}))
print(f"== {len(made)} clips, {seconds:.0f}s; {fine} that both listeners agree on")
for d in doubts[:60]:
    print("  ", json.dumps(d, ensure_ascii=False))
