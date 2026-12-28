"""How little of the lead must be turned into sound? The eight-bit model on one thread, with both listeners' first one.

    python context.py <folder with hy.onnx, hy.json> texts.json fresh.json <out>
"""
import json, pathlib, re, subprocess, sys, time
import numpy as np, onnxruntime as ort, soundfile as sf, torch
from huggingface_hub import snapshot_download
from transformers import AutoModel
sys.path.insert(0, "scripts/voice-library/armenian")
argv, sys.argv = sys.argv, sys.argv[:1]
from common import letters, slips
source = (pathlib.Path(__file__).parent / "light.py").read_text(encoding="utf-8")
exec(source[source.index("JOINED ="): source.index("def letters")])
WAYS["x"] = {"ɹ": "ɾ", "χ": "xx"}
folder = pathlib.Path(argv[1])
about = json.load(open(folder / "all" / "hy.json"))
vocab, style = about["vocab"], np.array(about["style"], dtype=np.float32) / about["scale"]
known = lambda line: "".join(c for c in line if c in vocab)
options = ort.SessionOptions(); options.intra_op_num_threads = 1
ears = AutoModel.from_pretrained(snapshot_download("ai-sage/GigaAM-Multilingual-v2", revision="c21483b5e185ff32f6fb2e2c801f92f4e7fbfee8"), trust_remote_code=True).eval()
words = [t for f in argv[2:4] for t in json.load(open(f, encoding="utf-8")) if t["kind"] == "w"]
lead = known(sounds("Հիմա միասին ասում ենք հայերեն բառը", "x").rstrip(".") + ", ")
alike = lambda t: letters(t).replace("թիուն", "թյուն").replace("թիւն", "թյուն")
everything = [t for f in argv[2:4] for t in json.load(open(f, encoding="utf-8"))]
for file in sorted(folder.glob("*/hy.onnx")):
    session = ort.InferenceSession(str(file), options, providers=["CPUExecutionProvider"])
    print("==", file, "memory", int(open("/proc/self/statm").read().split()[1]) * 4 // 1024, "MB;", round(file.stat().st_size / 1e6, 1), "MB")
    file = file.parent.name
    # The sentences, whole.
    wrong = total = right = 0
    lines = [t for t in everything if t["kind"] == "s"]
    for n, item in enumerate(lines):
        line = known(sounds(item["text"], "x"))
        audio, _ = session.run(["waveform", "duration"], {"input_ids": np.array([[0, *[vocab[c] for c in line], 0]], dtype=np.int64), "style": style[len(line) - 1][None], "from": np.array([0], dtype=np.int64)})
        sf.write("line.wav", audio, 24000)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "line.wav", "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
        with torch.no_grad():
            heard = ears.transcribe("ear.wav", language="hy")["raw"].text or ""
        wrong += slips(item["text"], heard); total += len(letters(item["text"])); right += alike(item["text"]) == alike(heard)
    print(f"== {file} sentences: letters wrong {100 * wrong / total:.1f}%, right {right} of {len(lines)}", flush=True)
    for back in (2, 3):
        out = pathlib.Path(argv[4]) / f"{file}-{back}"
        out.mkdir(parents=True, exist_ok=True)
        rows, spent = [], 0.0
        for n, item in enumerate(words):
            line = lead + known(sounds(item["text"], "x"))
            first = len(lead)  # the word's first symbol in the line; one silent symbol stands before the line
            start = 0 if back is None else first - 1 - back
            began = time.time()
            audio, frames = session.run(["waveform", "duration"], {"input_ids": np.array([[0, *[vocab[c] for c in line], 0]], dtype=np.int64), "style": style[len(line) - 1][None], "from": np.array([start], dtype=np.int64)})
            spent += time.time() - began
            at = np.cumsum([0, *frames.tolist()])
            at = (at - at[start]) * 600
            a, b = int(at[first - 1]), int(at[first + 1]) + 960
            level = [np.sqrt(np.mean(audio[k : k + 240] ** 2)) for k in range(max(0, a), max(b - 240, a + 1), 120)]
            audio = audio[max(0, a) + int(np.flatnonzero(np.array(level) <= min(level) * 1.5 + 1e-4)[-1]) * 120 :]
            sf.write(out / f"{n:03d}.wav", audio, 24000)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / f"{n:03d}.wav"), "-af", "adelay=400,apad=pad_dur=0.4", "-ar", "16000", "-ac", "1", "ear.wav"], check=True)
            with torch.no_grad():
                heard = ears.transcribe("ear.wav", language="hy")["raw"].text or ""
            rows.append(dict(n=n, text=item["text"], kind="w", heard=heard, best=dict(wrong=slips(item["text"], heard), take=0, seconds=0)))
        json.dump(rows, open(out / "rows.json", "w", encoding="utf-8"), ensure_ascii=False)
        bad = [r for r in rows if alike(r["text"]) != alike(r["heard"])]
        print(f"== {file} from {back} symbols back: right {len(rows) - len(bad)} of {len(rows)}, letters wrong {100 * sum(r['best']['wrong'] for r in rows) / sum(len(letters(r['text'])) for r in rows):.1f}%, {spent / len(rows):.2f} s a word on one thread", flush=True)
        print("     ", "  ".join(f"{r['text']}→{r['heard']}" for r in bad))
