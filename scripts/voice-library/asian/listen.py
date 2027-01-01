"""Two listeners that know nothing of each other write down the new readings in work/:

    python listen.py lines.json <ja|ko> <part> <parts>

The first (Whisper) writes words; the second writes sounds, letter by letter: for Japanese in hiragana,
so that a kanji read the wrong way shows, which the first would hide by writing the same kanji. The
second is far quicker, so it goes first, and what it hears without a slip is not heard again.
"""
import re
import subprocess

import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor

from common import LANG, WORK, hiragana, length, letters, lines, load, save, slips

heard = load("heard.json")  # {key: [{take, first, second, odd, words, sounds, seconds}]}
first = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=4)
name = {"ja": "vumichien/wav2vec2-large-xlsr-japanese-hiragana", "ko": "kresnik/wav2vec2-large-xlsr-korean"}[LANG]
processor, second = Wav2Vec2Processor.from_pretrained(name), Wav2Vec2ForCTC.from_pretrained(name).eval()
if LANG == "ja":
    import pyopenjtalk

    written = lambda text: hiragana(pyopenjtalk.g2p(text, kana=True))
    sounded = hiragana
else:
    written = sounded = letters
count = 0
for line in lines():
    key, text, kana = line
    known = {reading["take"] for reading in heard.get(key, [])}
    for path in sorted(WORK.glob(f"{key}.*.wav")):
        take = int(path.name.split(".")[1])
        if take in known:
            continue
        sound = np.frombuffer(
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", "adelay=300,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout,
            np.float32,
        )
        with torch.no_grad():
            logits = second(processor(sound, sampling_rate=16000, return_tensors="pt").input_values).logits
        sounds = processor.batch_decode(torch.argmax(logits, dim=-1))[0]
        wanted, aim = written(text), sounded(kana or text)
        apart = slips(aim, sounded(sounds)) / max(1, len(aim))
        # Heard sound for sound: the slow listener is not needed for this one.
        words = text if not apart else "".join(part.text for part in first.transcribe(sound, language=LANG, beam_size=5, condition_on_previous_text=False)[0]).strip()
        seconds = sf.info(path).duration
        size = length(line)
        pauses = len(re.findall(r"[、。,.!?！？](?=.)", text))
        heard.setdefault(key, []).append(
            dict(
                take=take,
                first=slips(wanted, written(words)) / max(1, len(wanted)),
                second=apart,
                # Too long for its sounds: an extra sound or a long pause. Too short: cut off.
                odd=bool(seconds > 1.3 + 0.26 * size + 0.7 * pauses or seconds < 0.05 * size),
                words=words,
                sounds=sounds,
                seconds=round(seconds, 2),
            )
        )
        count += 1
        if count % 50 == 0:
            print(count, "heard", flush=True)
            save("heard.json", heard)
save("heard.json", heard)
print(f"== {count} new readings heard")
