"""Reads the lines out loud, two hundred a run, since the voice holds on to more and more memory. It ends with
3 while there are more:

    python read.py lines.json <ja|ko> <part> <parts> <take>

Take 0 reads everything; a later one only what listen.py was not content with. From the third reading on
a Japanese word is given in kana, for a kanji that the voice keeps reading the wrong way.
"""
import sys
import time

import numpy as np
import soundfile as sf
import torch
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel

from common import LANG, MODEL, RATE, VOICE, WORK, good, length, lines, load, rank, save

torch.set_num_threads(4)
BATCH, LETTERS, A_RUN = 8, 180, 200
take = int(sys.argv[5])
heard = load("heard.json")
todo = []
for line in lines():
    best = min(heard.get(line[0], []), key=rank, default=None)
    if best is None or not good(best, line):
        todo.append(line)
# A line that gave no sound is not asked for again in this take.
asked = load(f"asked-{take}.json") or []
todo = [line for line in todo if line[0] not in asked]
if not todo:
    print("nothing to read")
    raise SystemExit
speaker, language = VOICE
# Asked for this, the voice also adds fewer words of its own than when it is asked for nothing.
STYLE = "Speak clearly and calmly, at a slightly slow pace, like a friendly language teacher."
voice = Qwen3TTSModel.from_pretrained(snapshot_download(MODEL), device_map="cpu", dtype=torch.float32)


def spoken(line):
    _, text, kana = line
    if LANG == "ja" and take >= 2 and len(kana) <= 9:
        text = kana
    return text if text[-1] in ".!?。！？" else text + ("。" if LANG == "ja" else ".")


def trim(sound):
    """Cuts the quiet ends: 60 ms stay before the voice and 120 ms after it."""
    loud = np.flatnonzero(np.abs(sound) > 0.02 * np.abs(sound).max())
    return sound[max(0, loud[0] - int(0.06 * RATE)) : loud[-1] + int(0.12 * RATE)]


todo.sort(key=lambda line: len(line[1]))
more, todo = len(todo) > A_RUN, todo[:A_RUN]
groups = []
for line in todo:
    last = groups[-1] if groups else None
    if last and len(last) < BATCH and (len(last) + 1) * len(line[1]) <= LETTERS:
        last.append(line)
    else:
        groups.append([line])
began, made, at = time.time(), 0.0, 0
for n, group in enumerate(groups):
    torch.manual_seed(1000 * take + at)
    said = [spoken(line) for line in group]
    try:
        sounds, rate = voice.generate_custom_voice(text=said, speaker=speaker, language=language, instruct=STYLE, temperature=0.6, max_new_tokens=max(map(len, said)) * 4 + 40)
        assert rate == RATE
    except Exception as problem:  # one bad group must not lose the others
        print("failed", said, repr(problem)[:200], flush=True)
        sounds = []
    for line, sound in zip(group, sounds):
        sound = np.asarray(sound, dtype=np.float32)
        if sound.size < 0.1 * RATE or np.abs(sound).max() < 1e-3:
            continue
        sound = trim(sound)
        made += sound.size / RATE
        sf.write(WORK / f"{line[0]}.{take}.wav", sound, RATE)
    at += len(group)
    if n % 5 == 0:
        print(f"take {take}: {at} of {len(todo)}, {made:.0f}s of sound in {time.time() - began:.0f}s", flush=True)
save(f"asked-{take}.json", [*asked, *(line[0] for line in todo)])
raise SystemExit(3 if more else 0)
