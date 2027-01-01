"""Reads the same lines with each free voice and writes down what a speech recogniser hears.
    python try.py <kokoro|supertonic|qwen> <fr|es|ja|ko> <voice,voice>
"""
import base64, json, os, pathlib, re, subprocess, sys, time, unicodedata
import numpy as np
import soundfile as sf

engine, lang, voices = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
here = pathlib.Path(__file__).parent
texts = json.loads((here / "texts.json").read_text(encoding="utf-8"))[lang]
out = pathlib.Path("out"); out.mkdir(exist_ok=True)
from huggingface_hub import hf_hub_download, snapshot_download
NAMES = {"fr": "French", "es": "Spanish", "ja": "Japanese", "ko": "Korean"}
spoken = lambda t: t if t[-1] in ".!?。" else t + ("。" if lang == "ja" else ".")

if engine == "kokoro":
    from kokoro import KModel
    import torch
    BASE = "hexgrad/Kokoro-82M"
    model = KModel(repo_id=BASE).eval()
    if lang == "ja":
        from misaki.ja import JAG2P
        g = JAG2P(version="pyopenjtalk"); g2p = lambda t: g(t)[0][: len(g(t)[0]) // 2]
    else:
        from misaki.espeak import EspeakG2P
        e = EspeakG2P(language={"fr": "fr-fr", "es": "es"}[lang]); g2p = lambda t: e(t)[0]
    def load(v):
        style = torch.load(hf_hub_download(BASE, f"voices/{v}.pt"), map_location="cpu", weights_only=True)
        def say(t):
            p = g2p(spoken(t))
            with torch.no_grad():
                return model(p, style[len(p) - 1], 1.0).numpy(), 24000, p
        return say
elif engine == "supertonic":
    import onnxruntime as ort
    root = pathlib.Path(snapshot_download("supertone-oss-archive/supertonic-3", revision="aafc6e32416a594460b32413efc49d7fe4ce6d46"))
    for f in sorted(root.rglob("*")):
        if f.is_file(): print("FILE", f.relative_to(root), f.stat().st_size)
    print("LICENSE", (root / "LICENSE").read_text()[:20000] if lang == "ko" and (root / "LICENSE").exists() else "")
    cfg = json.loads((root / "onnx/tts.json").read_text()); index = json.loads((root / "onnx/unicode_indexer.json").read_text())
    s = {n: ort.InferenceSession(str(root / f"onnx/{n}.onnx"), providers=["CPUExecutionProvider"]) for n in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")}
    if lang == "ko":
        for n, x in s.items(): print("IO", n, [(i.name, i.shape, i.type) for i in x.get_inputs()], [(o.name, o.shape) for o in x.get_outputs()])
    rate, size, dim = cfg["ae"]["sample_rate"], cfg["ae"]["base_chunk_size"] * cfg["ttl"]["chunk_compress_factor"], cfg["ttl"]["latent_dim"] * cfg["ttl"]["chunk_compress_factor"]
    def load(v):
        st = json.loads((root / f"voice_styles/{v}.json").read_text())
        ttl, dp = (np.array(st[k]["data"], dtype=np.float32).reshape(st[k]["dims"]) for k in ("style_ttl", "style_dp"))
        rng = np.random.default_rng(7)
        def say(t, steps=8, speed=1.0):
            line = f"<{lang}>{unicodedata.normalize('NFKD', spoken(t))}</{lang}>"
            ids = np.array([[index[ord(c)] for c in line]], dtype=np.int64); mask = np.ones((1, 1, ids.shape[1]), np.float32)
            d = s["duration_predictor"].run(None, {"text_ids": ids, "style_dp": dp, "text_mask": mask})[0] / speed
            emb = s["text_encoder"].run(None, {"text_ids": ids, "style_ttl": ttl, "text_mask": mask})[0]
            n = int(np.ceil(float(d[0]) * rate / size)); x = rng.standard_normal((1, dim, n)).astype(np.float32); lm = np.ones((1, 1, n), np.float32)
            for k in range(steps):
                x = s["vector_estimator"].run(None, {"noisy_latent": x, "text_emb": emb, "style_ttl": ttl, "text_mask": mask, "latent_mask": lm, "current_step": np.array([k], np.float32), "total_step": np.array([steps], np.float32)})[0]
            return s["vocoder"].run(None, {"latent": x})[0].squeeze()[: int(float(d[0]) * rate)], rate, ""
        return say
else:
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(4)
    tts = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice", device_map="cpu", dtype=torch.float32)
    def load(v):
        v, _, how = v.partition("+")
        ask = "Speak clearly and calmly, at a slightly slow pace, like a friendly language teacher." if how else None
        def say(t):
            torch.manual_seed(7)
            w, r = tts.generate_custom_voice(text=spoken(t), speaker=v, language=NAMES[lang], instruct=ask, temperature=0.6, max_new_tokens=len(t) * 4 + 60)
            return np.asarray(w[0], np.float32), r, ""
        return say

from faster_whisper import WhisperModel
made = {}
for v in voices:
    say = load(v)
    for i, t in enumerate(texts):
        began = time.time()
        try: wave, rate, p = say(t)
        except Exception as problem:
            print("FAILED", v, t, repr(problem)[:300], flush=True); continue
        took = time.time() - began
        name = f"{engine}-{lang}-{v.replace('+', '_')}-{i:02d}"
        level = np.sqrt(np.mean(wave[np.abs(wave) > 0.05 * np.abs(wave).max()] ** 2)); wave = wave * min(0.12 / level, 0.95 / np.abs(wave).max())
        sf.write("x.wav", wave, rate)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "x.wav", "-ac", "1", "-b:a", "64k", str(out / f"{name}.mp3")], check=True)
        made[name] = (v, t, wave.size / rate, took, p)
ears = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=4)
if lang == "ja":
    import pyopenjtalk
    kana = lambda t: re.sub(r"[^ァ-ヴー]", "", pyopenjtalk.g2p(t, kana=True))
def bare(t):
    t = unicodedata.normalize("NFC", t).lower()
    if lang == "ja": return kana(t)
    return re.sub(r"[^\w]", "", t)
def slips(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1): last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]
pcm = lambda f: np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-af", "apad=pad_dur=0.5", "-ar", "16000", "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32)
total = {}
for name, (v, t, sec, took, p) in made.items():
    heard = "".join(x.text for x in ears.transcribe(pcm(out / f"{name}.mp3"), language=lang, beam_size=5, condition_on_previous_text=False)[0]).strip()
    a, b = bare(t), bare(heard); n = slips(a, b)
    w = total.setdefault(v, dict(slips=0, letters=0, clean=0, n=0, sec=0, took=0, sentence_slips=0, sentence_letters=0))
    w["slips"] += n; w["letters"] += len(a); w["clean"] += n == 0; w["n"] += 1; w["sec"] += sec; w["took"] += took
    if len(t) > 8 and t[-1] in ".!?。": w["sentence_slips"] += n; w["sentence_letters"] += len(a)
    print("LINE", v, n, "|", t, "|", heard, "|", f"{sec:.1f}s in {took:.1f}s", p, flush=True)
for v, w in total.items():
    print("SUM", engine, lang, v, f"CER {w['slips'] / w['letters']:.3f} sentences {w['sentence_slips'] / max(1, w['sentence_letters']):.3f} clean {w['clean']}/{w['n']} sound {w['sec']:.0f}s speed {w['took'] / w['sec']:.2f}x")
# A few of them for the log, so that they can be heard without the artifact.
for name in made:
    if int(name[-2:]) in (10, 12, 18, 24, 1):
        print("MP3", name, base64.b64encode((out / f"{name}.mp3").read_bytes()).decode())
