"""Which voice and which symbols give the clearest single Armenian words on the learner's device?

    python grid.py <voice+voice|thorsten> texts.json fresh.json <out>

Every word is said after a long lead and cut out at the pause; the first listener writes it down.
"""
import json, pathlib, re, subprocess, sys
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download, snapshot_download
from kokoro import KModel
from transformers import AutoModel

sys.path.insert(0, "scripts/voice-library")
sys.path.insert(0, "scripts/voice-library/armenian")
argv, sys.argv = sys.argv, sys.argv[:1]
from kokoro_weights import load_strictly
from common import letters, slips

torch.set_num_threads(4)
source = (pathlib.Path(__file__).parent / "light.py").read_text(encoding="utf-8")
exec(source[source.index("JOINED ="): source.index("def letters")])
model = KModel(repo_id="hexgrad/Kokoro-82M").eval()
if argv[1] == "thorsten":
    load_strictly(model, hf_hub_download("Thorsten-Voice/Kokoro", "model.pth"))
    voice = torch.load(hf_hub_download("Thorsten-Voice/Kokoro", "voices/thorsten.pt"), map_location="cpu", weights_only=True)
else:
    names = argv[1].split("+")
    voice = sum(torch.load(hf_hub_download("hexgrad/Kokoro-82M", f"voices/{n}.pt"), map_location="cpu", weights_only=True) for n in names) / len(names)
# Two symbols no voice was ever taught, given a sound between two known ones.
spare = [i for i in range(1, 178) if i not in model.vocab.values()]
def blend(symbol, parts):
    place = spare.pop()
    with torch.no_grad():
        for table in (model.bert.embeddings.word_embeddings.weight, model.text_encoder.embedding.weight):
            table[place] = sum(share * table[model.vocab[s]] for s, share in parts.items())
    model.vocab[symbol] = place
blend("①", {"x": 0.5, "ʁ": 0.5})
blend("②", {"x": 0.6, "k": 0.4})
blend("③", {"x": 1.5, "h": -0.5})
base = {"ɹ": "ɾ"}
blend("④", {"x": 1.25, "h": -0.25})
R = {**base, "χ": "xx"}
WAYS.clear()
WAYS.update({"xx": R, "xx-h": {**base, "χ": "③③"}, "xx-¼h": {**base, "χ": "④④"}, "xx noʰ": {**R, "ʰ": "h"}, "xx rː": {**R, "r": "rː"},
    "xx ts": {**R, "ʦ": "ts", "ʧ": "tʃ", "ʣ": "dz", "ʤ": "dʒ"}, "xxx": {**base, "χ": "xxx"}})
ears = AutoModel.from_pretrained(snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="c21483b5e185ff32f6fb2e2c801f92f4e7fbfee8"), trust_remote_code=True).eval()
words = [t for f in argv[2:4] for t in json.load(open(f, encoding="utf-8")) if t["kind"] == "w"]
known = lambda line: "".join(c for c in line if c in model.vocab)
LEAD = "Հիմա միասին ասում ենք հայերեն բառը"
for way in WAYS:
    folder = pathlib.Path(argv[4]) / way
    folder.mkdir(parents=True, exist_ok=True)
    lead = known(sounds(LEAD, way).rstrip(".") + ", ")
    rows, right, wrong, total = [], 0, 0, 0
    for n, item in enumerate(words):
        said = known(sounds(item["text"], way))
        # A way that changes nothing about this word needs no second try.
        same = way != "xx" and said == known(sounds(item["text"], "xx"))
        if same:
            rows.append(rows_x[n]); subprocess.run(["cp", str(folder.parent / "xx" / f"{n:03d}.wav"), str(folder)], check=True)
        else:
            with torch.no_grad():
                made = model(lead + said, voice[len(lead + said) - 1], 1.0, return_output=True)
            audio, at = made.audio.numpy(), np.cumsum([0, *made.pred_dur.tolist()])
            step, first = len(audio) / at[-1], len(lead)
            a, b = int(at[first - 1] * step), int(at[first + 1] * step) + 960
            frames = [np.sqrt(np.mean(audio[k : k + 240] ** 2)) for k in range(a, max(b - 240, a + 1), 120)]
            audio = audio[a + int(np.flatnonzero(np.array(frames) <= min(frames) * 1.5 + 1e-4)[-1]) * 120 :]
            sf.write(folder / f"{n:03d}.wav", audio, 24000)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(folder / f"{n:03d}.wav"), "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
            with torch.no_grad():
                heard = ears.transcribe("ear.wav", language="hy")["raw"].text or ""
            rows.append(dict(n=n, text=item["text"], kind="w", heard=heard, best=dict(wrong=slips(item["text"], heard), take=0, seconds=0)))
    if way == "xx": rows_x = rows
    json.dump(rows, open(folder / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
    # -ություն is said alike in the old spelling, which this listener often writes.
    alike = lambda t: letters(t).replace("թիուն", "թյուն").replace("թիւն", "թյուն")
    bad = [r for r in rows if alike(r["text"]) != alike(r["heard"])]
    print(f"== {argv[1]} [{way}] right {len(rows) - len(bad)} of {len(rows)}, letters wrong {100 * sum(r['best']['wrong'] for r in rows) / sum(len(letters(r['text'])) for r in rows):.1f}%", flush=True)
    print("     ", "  ".join(f"{r['text']}→{r['heard']}" for r in bad))
