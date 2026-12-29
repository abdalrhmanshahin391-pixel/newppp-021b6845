"""Keeps the best reading of each text as a small MP3, in the packs that ../index.py and ../pack.mjs read.

    python pack.py voice-texts.json <part> <parts> <output folder>

A text that both listeners hear as something else is left out: no sound is better than a wrong one.
"""
import base64
import json
import pathlib
import subprocess
import sys

import numpy as np
import soundfile as sf

from common import WORK, letters, load, part_texts, slips, spoken

part, out = int(sys.argv[2]), pathlib.Path(sys.argv[4])
out.mkdir(parents=True, exist_ok=True)
takes, second = load("takes.json"), load("second.json")
made, doubts, seconds, clean = {}, [], 0.0, [0, 0, 0]
for key, text in part_texts():
    line = spoken(text)
    count = len(letters(line))

    def mark(r):
        other = second.get(f"{key}.{r['take']}")
        # Not asked means that a better reading was there.
        return (r["odd"], r["slips"] + (slips(line, other) if other is not None else count), r["slips"], r["take"])

    if not takes.get(key):
        doubts.append({"lang": "hy", "key": key, "text": text, "failed": "never read"})
        continue
    best = min(takes[key], key=mark)
    other = second.get(f"{key}.{best['take']}", "")
    one, two = best["slips"], slips(line, other)
    clean[0] += one == 0
    clean[1] += two == 0
    clean[2] += one == 0 and two == 0 and not best["odd"]
    note = {"lang": "hy", "key": key, "text": text, "heard": best["heard"], "second": other, "odd": best["odd"]}
    if best["odd"] or (one and two and min(one, two) > 0.25 * count):
        doubts.append({**note, "failed": "left out: strange length" if best["odd"] else "left out: both listeners hear another word"})
        continue
    if one:
        doubts.append(note)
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
    made[f"hy/{key}"] = base64.b64encode(pathlib.Path("clip.mp3").read_bytes()).decode()
    seconds += sound.size / rate
(out / f"voice-{part:02d}.json").write_text(json.dumps(made), encoding="utf-8")
(out / f"doubts-{part:02d}.json").write_text(json.dumps(doubts, ensure_ascii=False, indent=0), encoding="utf-8")
(out / f"sum-{part:02d}.json").write_text(json.dumps({"clips": len(made), "seconds": seconds, "timed": 0, "failed": sum("failed" in d for d in doubts), "doubts": len(doubts)}))
print(f"== {len(made)} clips, {seconds:.0f}s; first listener right {clean[0]}, second right {clean[1]}, both {clean[2]}")
for d in doubts:
    print("  ", d)
