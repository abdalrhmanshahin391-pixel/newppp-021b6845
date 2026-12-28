"""The first listener (GigaAM) writes down every wav of a folder with rows.json: python listen.py <folder>..."""
import json, pathlib, subprocess, sys
import torch
from huggingface_hub import snapshot_download
from transformers import AutoModel
import re, unicodedata
source = (pathlib.Path(__file__).parent / "light.py").read_text(encoding="utf-8")
exec(source[source.index("def letters"): source.index("from transformers")])
torch.set_num_threads(4)
ears = AutoModel.from_pretrained(snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="c21483b5e185ff32f6fb2e2c801f92f4e7fbfee8"), trust_remote_code=True).eval()
for folder in map(pathlib.Path, sys.argv[1:]):
    rows = json.load(open(folder / "rows.json", encoding="utf-8"))
    for r in rows:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(folder / f"{r['n']:03d}.wav"), "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
        with torch.no_grad():
            r["heard"] = ears.transcribe("ear.wav", language="hy")["raw"].text or ""
        r["best"].update(heard=r["heard"], wrong=distance(letters(r["text"]), letters(r["heard"])))
    json.dump(rows, open(folder / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
    for kind, name in (("w", "words"), ("s", "sentences")):
        some = [r for r in rows if r["kind"] == kind]
        print(f"== first listener, {folder} {name}: letters wrong {100 * sum(r['best']['wrong'] for r in some) / sum(len(letters(r['text'])) for r in some):.1f}%, right {sum(r['best']['wrong'] == 0 for r in some)} of {len(some)}")
        print("    ", "  ".join(f"{r['text']}→{r['heard']}" for r in some if r["best"]["wrong"]))
