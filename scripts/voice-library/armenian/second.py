"""A second, unrelated listener (NVIDIA's Armenian FastConformer) writes down the readings in work/.

    python second.py voice-texts.json <part> <parts>
"""
import subprocess

import nemo.collections.asr as nemo_asr

from common import WORK, load, part_texts, save, slips, spoken

ears = nemo_asr.models.ASRModel.from_pretrained("nvidia/stt_hy_fastconformer_hybrid_large_pc")
takes, second = load("takes.json"), load("second.json")
names = []
for key, _ in part_texts():
    mine = sorted(takes.get(key, []), key=lambda r: (r["odd"], r["slips"], r["take"]))
    # Of the first readings only the best is worth asking about; of the later ones, each as good as it.
    names += [f"{key}.{r['take']}" for r in mine if r is mine[0] or (r["slips"] <= mine[0]["slips"] and r["odd"] <= mine[0]["odd"])]
names = [n for n in names if n not in second]
for n in names:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(WORK / f"{n}.wav"), "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", str(WORK / f"{n}.ear.wav")], check=True)
got = ears.transcribe([str(WORK / f"{n}.ear.wav") for n in names], batch_size=8) if names else []
got = got[0] if isinstance(got, tuple) else got
for n, said in zip(names, got):
    second[n] = getattr(said, "text", said)
    (WORK / f"{n}.ear.wav").unlink()
save("second.json", second)
text_of = dict(part_texts())
print(f"== second listener: {len(names)} readings, another word in {sum(slips(spoken(text_of[n.rsplit('.', 1)[0]]), second[n]) > 0 for n in names)}")
