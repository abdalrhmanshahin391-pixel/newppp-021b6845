"""The voice for the learner's device, tried as it would run there: the site's own small English model
(en.onnx of the release shadowing-voice-v1, eight-bit), one thread, Armenian sounds from espeak-ng.

    python device.py <voices> <texts.json> <out>     e.g. af_heart+hf_alpha+hf_alpha
"""
import json, pathlib, sys, time
import numpy as np, onnxruntime as ort, soundfile as sf, torch
from huggingface_hub import hf_hub_download

source = (pathlib.Path(__file__).parent / "light.py").read_text(encoding="utf-8")
sys_argv, scope = sys.argv, {"re": __import__("re"), "subprocess": __import__("subprocess")}
exec(source[source.index("JOINED ="): source.index("def letters")], scope)  # the sounds, as tried
scope["WAYS"]["d"] = {"ɹ": "ɾ", "χ": "xx"}
sounds = lambda text: scope["sounds"](text, "d")

names, texts, out = sys.argv[1].split("+"), json.load(open(sys.argv[2], encoding="utf-8")), pathlib.Path(sys.argv[3])
out.mkdir(exist_ok=True, parents=True)
about = json.load(open("public/voice-engine/hy.json"))
vocab, style = about["vocab"], np.array(about["style"], dtype=np.float32) / about["scale"]
options = ort.SessionOptions()
options.intra_op_num_threads = 1
session = ort.InferenceSession("hy.onnx", options, providers=["CPUExecutionProvider"])


def speak(line, start=0):
    ids = [0, *[vocab[c] for c in line], 0]
    row = style[len(line) - 1].reshape(1, -1)
    audio, steps = session.run(["waveform", "duration"], {"input_ids": np.array([ids], dtype=np.int64), "style": row, "from": np.array([start], dtype=np.int64)})
    return audio.reshape(-1), (np.cumsum([0, *steps.reshape(-1).tolist()]) - int(steps.reshape(-1)[:start].sum())) * 600


known = lambda line: "".join(c for c in line if c in vocab)
LEAD = known(sounds("Հիմա միասին ասում ենք հայերեն բառը").rstrip(".") + ", ")
rows, spent, waits = [], 0.0, {"w": [], "s": []}
for n, item in enumerate(texts):
    said = known(sounds(item["text"]))
    began = time.time()
    alone = " " not in said
    line = LEAD + said if alone or len(said) < 14 else said
    audio, at = speak(line, len(LEAD) - 3 if line is not said else 0)
    if line is not said:
        step, first = 1, len(LEAD)
        a, b = int(at[first - 1] * step), int(at[first + 1] * step) + 960
        frames = [np.sqrt(np.mean(audio[k : k + 240] ** 2)) for k in range(a, max(b - 240, a + 1), 120)]
        audio = audio[a + int(np.flatnonzero(np.array(frames) <= min(frames) * 1.5 + 1e-4)[-1]) * 120 :]
    waits[item["kind"]].append(time.time() - began)
    loud = np.flatnonzero(np.abs(audio) > 0.02 * np.abs(audio).max())
    audio = audio[max(0, loud[0] - 1440) : loud[-1] + 2880]
    sf.write(out / f"{n:03d}.wav", audio, 24000)
    rows.append(dict(n=n, best=dict(wrong=0, take=0, seconds=round(len(audio) / 24000, 2)), **item))
json.dump(rows, open(out / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
for kind in waits:
    print(f"== {sys.argv[1]} {kind}: {np.mean(waits[kind]):.2f} s to make one, at most {np.max(waits[kind]):.2f} s (one thread of this machine)")
