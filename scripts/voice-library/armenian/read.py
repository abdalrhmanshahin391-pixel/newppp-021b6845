"""Reads the Armenian lesson texts out loud: sonabo-v1, an open Eastern Armenian voice (davitlive5,
Apache 2.0), in the timbre of timbre.wav.

    python read.py voice-texts.json <part> <parts> 0        the first reading; 1 to 3: again, where
                                                            this listener heard another word
    python read.py voice-texts.json <part> <parts> 4        4 to 6: again, where second.py did

A listener writes down each reading, and a text with a wrong letter or a strange length is read again.
One reading a run: the voice holds on to more and more memory, until the machine stops it. Every reading that may be used stays in work/ as <key>.<take>.wav.
"""
import re
import subprocess
import sys
import time

import numpy as np
import soundfile as sf
import torch
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel
from transformers import AutoModel

from common import WORK, letters, load, part_texts, save, slips, spoken

torch.set_num_threads(4)
BATCH, LETTERS = 8, 300
take = int(sys.argv[4])
RATE = 24000

# This listener brings its own code, so it and the voice are pinned to the files they were tried with.
ears = AutoModel.from_pretrained(snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="c21483b5e185ff32f6fb2e2c801f92f4e7fbfee8"), trust_remote_code=True).eval()
voice = Qwen3TTSModel.from_pretrained(snapshot_download("davitlive5/sonabo-v1", revision="67e25372ab178d533b096745c4a747a4a8f81b3e"), device_map="cpu", dtype=torch.float32)
timbre = voice.create_voice_clone_prompt(ref_audio="timbre.wav", x_vector_only_mode=True)


def hear(path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
    # The listener takes no more than 25 s at once.
    sound, rate = sf.read("ear.wav", dtype="float32")
    heard = []
    for n, at in enumerate(range(0, len(sound), 24 * rate)):
        sf.write("ear.wav", sound[at : at + 24 * rate], rate)
        with torch.no_grad():
            heard.append(ears.transcribe("ear.wav", language="hy")["raw"].text or "")
    return " ".join(heard)


def trim(sound):
    """Cuts the quiet ends: 60 ms stay before the voice and 120 ms after it."""
    loud = np.flatnonzero(np.abs(sound) > 0.02 * np.abs(sound).max())
    return sound[max(0, loud[0] - int(0.06 * RATE)) : loud[-1] + int(0.12 * RATE)]


texts = part_texts()
takes = load("takes.json")  # {key: [{take, slips, odd, heard, seconds}]}
second = load("second.json")  # {"<key>.<take>": what the second listener wrote}
todo = []
for key, text in texts:
    best = min(takes.get(key, []), key=lambda r: (r["odd"], r["slips"], r["take"]), default=None)
    wrong = not best or best["odd"] or best["slips"]
    if take >= 4 and not wrong:
        wrong = slips(spoken(text), second.get(f"{key}.{best['take']}", ""))
    if wrong:
        todo.append((key, text))
print(len(todo), "texts to read")
todo = sorted(todo, key=lambda item: len(item[1]))
began, sound_made = time.time(), 0.0
left, groups = [], []
# Long texts go in smaller groups: eight of them at once are more than these machines can hold.
for item in todo:
    last = groups[-1] if groups else None
    if last and len(last) < BATCH and (len(last) + 1) * len(item[1]) <= LETTERS:
        last.append(item)
    else:
        groups.append([item])
at = 0
for n, group in enumerate(groups):
    said = [spoken(text) for _, text in group]
    torch.manual_seed(1000 * take + at)
    try:
        sounds, rate = voice.generate_voice_clone(text=said, language=["Auto"] * len(said), voice_clone_prompt=timbre, non_streaming_mode=True, temperature=0.6, max_new_tokens=max(map(len, said)) * 2 + 60)
    except Exception as problem:  # one bad group must not lose the others
        print("failed", said, repr(problem)[:200])
        left += group
        at += len(group)
        continue
    for (key, text), line, sound in zip(group, said, sounds):
        sound = np.asarray(sound, dtype=np.float32)
        if sound.size < 0.1 * RATE or np.abs(sound).max() < 1e-3:
            left.append((key, text))
            continue
        sound = trim(sound)
        seconds = sound.size / RATE
        name = f"{key}.{take}"
        sf.write(WORK / f"{name}.wav", sound, RATE)
        heard = hear(str(WORK / f"{name}.wav"))
        wrong, count = slips(line, heard), len(letters(line))
        # Too long for its letters: a pause or an extra sound that a listener may pass over. Too short: cut off.
        # Each mark inside the text may bring a pause of its own.
        pauses = len(re.findall(r"[։,՝–»](?=.)", line))
        odd = seconds > 1.0 + 0.14 * count + 0.5 * pauses or seconds < 0.03 * count
        takes.setdefault(key, []).append(dict(take=take, slips=wrong, odd=odd, heard=heard, seconds=round(seconds, 2)))
        sound_made += seconds
        if wrong or odd:
            left.append((key, text))
    at += len(group)
    if n % 5 == 0:
        print(f"take {take}: {at} of {len(todo)}, {sound_made:.0f}s of sound in {time.time() - began:.0f}s", flush=True)
print(f"== take {take}: {len(todo)} read, {len(left)} to read again")
save("takes.json", takes)
