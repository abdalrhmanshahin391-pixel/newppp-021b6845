"""A second, unrelated recogniser (NVIDIA's Armenian FastConformer) listens to the kept takes, and to people."""
import io, json, re, subprocess, sys, unicodedata
import nemo.collections.asr as nemo_asr, soundfile as sf

ears = nemo_asr.models.ASRModel.from_pretrained("nvidia/stt_hy_fastconformer_hybrid_large_pc")


def letters(t):
    t = unicodedata.normalize("NFC", t).lower().replace("և", "եվ").replace("եւ", "եվ").replace("իւ", "յու").replace("աւ", "ավ")
    return re.sub(r"[^\u0561-\u0587]", "", t)


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def hear(paths):
    ready = []
    for p in paths:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", p, "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", p + ".16.wav"], check=True)
        ready.append(p + ".16.wav")
    got = ears.transcribe(ready, batch_size=8)
    got = got[0] if isinstance(got, tuple) else got
    return [getattr(g, "text", g) for g in got]


def report(name, pairs, show):
    wrong = [distance(letters(a), letters(b)) for a, b in pairs]
    if show:
        for (a, b), c in zip(pairs, wrong):
            if c: print(f"  {c}  {a}  →  {b}")
    print(f"== second listener, {name}: letters wrong {100 * sum(wrong) / sum(len(letters(a)) for a, _ in pairs):.1f}%, texts with a slip {sum(map(bool, wrong))} of {len(pairs)}")


FOLDER = sys.argv[2] if len(sys.argv) > 2 else "out"
rows = json.load(open(f"{FOLDER}/rows.json", encoding="utf-8"))
heard = hear([f"{FOLDER}/{r['n']:03d}.wav" for r in rows])
for r, h in zip(rows, heard): r["second"] = h
json.dump(rows, open(f"{FOLDER}/rows.json", "w", encoding="utf-8"), ensure_ascii=False)
for kind, name in (("w", "words"), ("s", "sentences")):
    report(f"{sys.argv[1]} {name}", [(r["text"], r["second"]) for r in rows if r["kind"] == kind], True)
if sys.argv[1] == "people":
    import pyarrow.parquet as pq
    from huggingface_hub import hf_hub_download
    people = pq.read_table(hf_hub_download("google/fleurs", "parquet-data/hy_am/test-00000-of-00001.parquet", repo_type="dataset")).slice(0, 40).to_pylist()
    texts, files = [], []
    for i, p in enumerate(people):
        a, sr = sf.read(io.BytesIO(p["audio"]["bytes"]), dtype="float32")
        if len(a) / sr < 20:
            sf.write(f"p{i}.wav", a, sr); files.append(f"p{i}.wav"); texts.append(p["transcription"])
    report("real people's recordings (FLEURS)", list(zip(texts, hear(files))), False)
