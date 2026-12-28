"""Reads the texts with the open Eastern Armenian voice (davitlive5/sonabo-v1, Apache 2.0) in one timbre.

    python make.py <heart|michael|fenrir|zara> texts.json out/

The model takes its timbre from a short recording. ref.py makes it (ref.wav). A recogniser writes down each take; a text with a wrong letter is read again, up to 4 times.
"""
import json, pathlib, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch
from huggingface_hub import snapshot_download

torch.set_num_threads(4)
who, texts, out = sys.argv[1], json.load(open(sys.argv[2], encoding="utf-8")), pathlib.Path(sys.argv[3])
out.mkdir(exist_ok=True)

def letters(t):
    t = unicodedata.normalize("NFC", t).lower().replace("և", "եվ")
    return re.sub(r"[^\u0561-\u0587 ]", "", re.sub(r"[՛՜՞]", "", t)).split()


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


from transformers import AutoModel
# This recogniser brings its own code, which runs here on a throwaway machine with no secrets.
ears_dir = snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="rnnt")
print("recogniser", ears_dir)
ears = AutoModel.from_pretrained(ears_dir, trust_remote_code=True).eval()


def hear(path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
    with torch.no_grad():
        return ears.transcribe("ear.wav", language="hy")["raw"].text or ""


def tidy(a):
    """Cuts the quiet ends, keeping 60 ms."""
    loud = np.flatnonzero(np.abs(a) > 0.02 * np.abs(a).max())
    return a[max(0, loud[0] - 1440): loud[-1] + 2400]


from qwen_tts import Qwen3TTSModel
where = snapshot_download("davitlive5/sonabo-v1")
print("voice", where)
model = Qwen3TTSModel.from_pretrained(where, device_map="cpu", dtype=torch.float32)
voice = model.create_voice_clone_prompt(ref_audio="ref.wav", x_vector_only_mode=True)

start, rows = time.time(), []
for n, item in enumerate(texts):
    if time.time() - start > 95 * 60:
        print("out of time at", n)
        break
    text = item["text"]
    said = text if text[-1] in "։,." else text + "։"
    goal, best, first = "".join(letters(text)), None, None
    for take in range(4):
        torch.manual_seed(100 * take + n)
        wavs, rate = model.generate_voice_clone(text=[said], language=["Auto"], voice_clone_prompt=voice, non_streaming_mode=True, temperature=0.6, max_new_tokens=len(text) * 2 + 60)
        audio = tidy(np.asarray(wavs[0], dtype=np.float32))
        sf.write("take.wav", audio, rate)
        heard = hear("take.wav")
        wrong, seconds = distance(goal, "".join(letters(heard))), len(audio) / rate
        # Far too long for its letters: a pause or an extra sound the recogniser may pass over.
        odd = seconds > 1.0 + 0.14 * len(goal)
        mark = (wrong + 2 * odd, take)
        first = first or dict(wrong=wrong, odd=odd, heard=heard)
        if best is None or mark < best["mark"]:
            best = dict(mark=mark, wrong=wrong, odd=odd, heard=heard, seconds=round(seconds, 2), take=take)
            sf.write(out / f"{n:03d}.wav", audio, rate)
        if mark[0] == 0:
            break
    rows.append(dict(n=n, letters=len(goal), first=first, best=best, **item))
    print(f"{n:3d} {text}  1st {first['wrong']}{'*' if first['odd'] else ''}  kept take {best['take']} {best['wrong']}{'*' if best['odd'] else ''} {best['seconds']}s  {best['heard'] if best['wrong'] else ''}", flush=True)
json.dump(rows, open(out / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
for kind, name in (("w", "words"), ("s", "sentences")):
    some = [r for r in rows if r["kind"] == kind]
    total = sum(r["letters"] for r in some)
    for which in ("first", "best"):
        print(f"== {who} {name} {which}: letters wrong {100 * sum(r[which]['wrong'] for r in some) / total:.1f}%, texts with a slip {sum(r[which]['wrong'] > 0 for r in some)}, odd length {sum(bool(r[which]['odd']) for r in some)}, of {len(some)}")
print(f"{sum(r['best']['seconds'] for r in rows):.0f}s of sound kept, made in {time.time() - start:.0f}s")
