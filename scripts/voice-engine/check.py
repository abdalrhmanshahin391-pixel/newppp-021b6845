"""What a listener writes down from the clips the browsers made: python check.py <folder>/said"""
import pathlib
import re
import sys

import numpy as np
from faster_whisper import WhisperModel

ear = WhisperModel("small", device="cpu", compute_type="int8")
plain = lambda t: re.sub(r"[^\w ]", "", t.lower().replace("ß", "ss")).split()
wrong = 0
for sound in sorted(pathlib.Path(sys.argv[1]).glob("*.s16")):
    wave = np.fromfile(sound, dtype=np.int16).astype(np.float32) / 32768
    # 24 to 16 kHz.
    wave = np.interp(np.arange(0, len(wave), 1.5), np.arange(len(wave)), wave).astype(np.float32)
    text = sound.with_suffix(".txt").read_text()
    heard = " ".join(s.text for s in ear.transcribe(wave, language=sound.name[:2], beam_size=5)[0]).strip()
    same = plain(heard) == plain(text)
    wrong += not same
    print("same " if same else "OTHER", text, "|", heard, flush=True)
print("other:", wrong)
