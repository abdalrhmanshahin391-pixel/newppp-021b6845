"""Silero's Armenian voice hye_zara (v5_cis_base_nostress, MIT) on the same texts, read the way that went best before."""
import json, os, pathlib, re, sys, time, urllib.request
import soundfile as sf, torch
torch.set_num_threads(1)
urllib.request.urlretrieve("https://models.silero.ai/models/tts/ru/v5_cis_base_nostress.pt", "voice.pt")
print(f"== silero file: {os.path.getsize('voice.pt') / 1e6:.0f} MB")
model = torch.package.PackageImporter("voice.pt").load_pickle("tts_models", "model")


def by_sound(t):
    t = re.sub(r"[՛՜՞]", "", t.lower()).replace("։", "?" if "՞" in t else ".").replace("՝", ",").replace("«", "").replace("»", "").replace("–", ",")
    def one(m):
        w = m[0].replace("ու", "\1")
        if w in ("եմ", "ենք", "եք", "են", "ես"): w = "է" + w[1:]
        if w[0] == "ե": w = "յէ" + w[1:]
        if w[0] == "ո" and w not in ("ով", "ովքեր"): w = "վօ" + w[1:]
        if w[0] == "և": w = "յէվ" + w[1:]
        return w.replace("և", "էվ").replace("ե", "է").replace("ո", "օ").replace("\1", "ու")
    return re.sub(r"[ա-և]+", one, t)


for name, folder in zip(sys.argv[1::2], map(pathlib.Path, sys.argv[2::2])):
    folder.mkdir(exist_ok=True, parents=True)
    rows, began, length = [], time.time(), 0.0
    for n, item in enumerate(json.load(open(name, encoding="utf-8"))):
        audio = model.apply_tts(text=by_sound(item["text"]), speaker="hye_zara", sample_rate=24000).numpy()
        sf.write(folder / f"{n:03d}.wav", audio, 24000)
        length += len(audio) / 24000
        rows.append(dict(n=n, best=dict(wrong=0, take=0, seconds=round(len(audio) / 24000, 2)), **item))
    json.dump(rows, open(folder / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(f"== silero: {(time.time() - began) / length:.2f} s of work for a second of sound, one thread")
