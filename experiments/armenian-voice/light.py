"""Can the model that already runs on a learner's device (Kokoro, 115 MB, Apache 2.0) say Armenian?
It was never taught the language, but it knows nearly every sound of it. espeak-ng gives the sounds.

    python light.py <voices, e.g. am_michael,am_michael+hm_omega> texts.json out/
"""
import json, pathlib, re, subprocess, sys, time, unicodedata
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download, snapshot_download
from kokoro import KModel

torch.set_num_threads(4)
names, texts, out = sys.argv[1].split(","), json.load(open(sys.argv[2], encoding="utf-8")), pathlib.Path(sys.argv[3])
out.mkdir(exist_ok=True)
model = KModel(repo_id="hexgrad/Kokoro-82M").eval()

JOINED = [("t͡s", "ʦ"), ("d͡z", "ʣ"), ("t͡ʃ", "ʧ"), ("d͡ʒ", "ʤ"), ("tsʰ", "ʦʰ"), ("tʃʰ", "ʧʰ"), ("ts", "ʦ"), ("dz", "ʣ"), ("tʃ", "ʧ"), ("dʒ", "ʤ"), ("aɪ", "aj"), ("ʀ", "ʁ")]
WAYS = {
    "a": {"ɹ": "ɾ"},
    "b": {"ɹ": "ɾ", "χ": "x", "ʁ": "ɣ"},
    "c": {"ɹ": "ɾ", "χ": "x", "r": "rr"},
}


def sounds(text, way):
    parts = re.split(r"([,.։՝«»–]+)", text)
    said = []
    for part in parts:
        if re.fullmatch(r"[,.։՝«»–]*", part):
            said.append({"։": ".", ".": ".", ",": ",", "՝": ",", "–": ","}.get(part[:1], "") + " ")
            continue
        if not part.strip():
            continue
        ipa = subprocess.run(["espeak-ng", "-v", "hy", "-q", "--ipa", "--", re.sub("[՛՜՞]", "", part)], capture_output=True, text=True).stdout
        ipa = " ".join(ipa.split())
        for a, b in JOINED:
            ipa = ipa.replace(a, b)
        said.append("".join(WAYS[way].get(c, c) for c in ipa))
    line = re.sub(r"\s+([.,?])", r"\1", " ".join("".join(said).split())).strip(" ,")
    line = line.rstrip(".") + ("?" if "՞" in text else ".")
    return line


def letters(t):
    t = unicodedata.normalize("NFC", t).lower().replace("և", "եվ").replace("եւ", "եվ")
    return re.sub(r"[^\u0561-\u0587]", "", t)


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


from transformers import AutoModel
ears = AutoModel.from_pretrained(snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="c21483b5e185ff32f6fb2e2c801f92f4e7fbfee8"), trust_remote_code=True).eval()


def hear(path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
    with torch.no_grad():
        return ears.transcribe("ear.wav", language="hy")["raw"].text or ""


style = lambda name: torch.load(hf_hub_download("hexgrad/Kokoro-82M", f"voices/{name}.pt"), map_location="cpu", weights_only=True)
print("sounds", [(t["text"], sounds(t["text"], "a")) for t in texts[:28]])
print("not known to the model:", {c for t in texts for c in sounds(t["text"], "a") if c not in model.vocab})
rows = []
for name in names:
    voice = sum(style(n) for n in name.split("+")) / len(name.split("+"))
    for way in WAYS:
        folder = out / f"{name}.{way}"
        folder.mkdir(exist_ok=True)
        pairs, spent, length = [], 0.0, 0.0
        for n, item in enumerate(texts):
            line = "".join(c for c in sounds(item["text"], way) if c in model.vocab)
            began = time.time()
            with torch.no_grad():
                audio = model(line, voice[len(line) - 1], 1.0).numpy()
            spent += time.time() - began
            length += len(audio) / 24000
            sf.write(folder / f"{n:03d}.wav", audio, 24000)
            pairs.append((item, hear(str(folder / f"{n:03d}.wav"))))
        json.dump([dict(n=n, heard=h, **i) for n, (i, h) in enumerate(pairs)], open(folder / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
        score = {}
        for kind in "ws":
            some = [(letters(i["text"]), letters(h)) for i, h in pairs if i["kind"] == kind]
            score[kind] = 100 * sum(distance(a, b) for a, b in some) / sum(len(a) for a, _ in some)
        rows.append((score["w"] + score["s"], name, way))
        print(f"== {name} {way}: letters wrong, words {score['w']:.1f}% sentences {score['s']:.1f}%; {spent / length:.2f} s of work for a second of sound", flush=True)
        for i, h in pairs:
            if way == "a" and letters(i["text"]) != letters(h):
                print(f"     {i['text']}  →  {h}")
