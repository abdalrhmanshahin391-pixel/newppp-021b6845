"""Records the shadowing page's voice: German by Thorsten, English by Heart, French by Siwis, Spanish by
Dora, all free and open.

    python make.py voice-texts.json <part> <parts> <output folder> [de,en,fr,es]

A line of the texts may hold a third part, the text as the dictionary should see it ("dos" as "dau").
With OLD set, only those lines and the ones that have no clip yet are recorded.

Each text becomes one small MP3 whose tag holds when every word starts and ends, and each part is
written as one pack, {"de/<key>": "<mp3 in base64>"}, which the admin page copies to the site.
Every sentence is then listened to by a speech recogniser; what it heard differently is listed in
<output>/doubts-<part>.json for a person to check.
"""
import base64
import json
import os
import pathlib
import re
import subprocess
import sys

import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from huggingface_hub import hf_hub_download
from kokoro import KModel, KPipeline
from misaki.espeak import EspeakG2P

from kokoro_weights import BASE, load_strictly

ENGLISH_VOICE = "af_heart"
RATE = 24000
# Words the pronunciation dictionary reads wrongly, with the right sounds written by hand.
FIXES = {"vɛɡlˈeːɡən": "vˈɛklˌeːɡən", "kɾˈankən": "kɾˈaŋkən"}

texts_file, part, parts, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), pathlib.Path(sys.argv[4])
langs = (sys.argv[5] if len(sys.argv) > 5 else "de,en").split(",")
out.mkdir(parents=True, exist_ok=True)
texts = json.loads(pathlib.Path(texts_file).read_text(encoding="utf-8"))
todo = [(lang, *line) for lang in langs for line in texts[lang]]
if os.environ.get("OLD"):  # Only what has no clip yet, and what the dictionary is told to read in another way.
    there = {lang: {line.split()[0] for line in open(f"public/voice/{lang}.txt")} for lang in langs}
    todo = [(lang, key, *line) for lang, key, *line in todo if len(line) > 1 or key[:7] not in there[lang]]
todo = todo[part::parts]


def spoken(text):
    text = re.sub(r"[:;,–—-]+$", "", text).strip()
    return text if text[-1] in ".!?" else text + "."


def german():
    model = KModel(repo_id=BASE)
    load_strictly(model, hf_hub_download("Thorsten-Voice/Kokoro", "model.pth"))
    model.eval()
    style = torch.load(hf_hub_download("Thorsten-Voice/Kokoro", "voices/thorsten.pt"), map_location="cpu", weights_only=True)
    g2p = EspeakG2P(language="de")
    # The voice was trained without the short ü. A spare symbol halfway between ü and ö gives it.
    tables = [model.bert.embeddings.word_embeddings.weight, model.text_encoder.embedding.weight]
    spare = next(i for i in range(1, tables[1].shape[0]) if i not in model.vocab.values())
    with torch.no_grad():
        for table in tables:
            table[spare] = 0.5 * table[model.vocab["y"]] + 0.5 * table[model.vocab["œ"]]
    model.vocab["ʏ"] = spare

    def say(text):
        phonemes = g2p(spoken(text))[0]
        for wrong, right in FIXES.items():
            phonemes = phonemes.replace(wrong, right)
        with torch.no_grad():
            made = model(phonemes, style[len(phonemes) - 1], 1.0, return_output=True)
        known = [p for p in phonemes if p in model.vocab]
        return made.audio.numpy(), known, made.pred_dur, sorted({p for p in phonemes if p not in model.vocab})

    return say


def english():
    pipeline = KPipeline(lang_code="a", repo_id=BASE, model=KModel(repo_id=BASE).eval())

    def say(text):
        made = list(pipeline(spoken(text), voice=ENGLISH_VOICE, speed=1.0, split_pattern=None))
        if len(made) != 1:
            raise ValueError(f"split into {len(made)}")
        known = [p for p in made[0].phonemes if p in pipeline.model.vocab]
        return made[0].audio.numpy(), known, made[0].pred_dur, []

    return say


def romance(dictionary, voice):
    """French and Spanish: the same model as English, in a voice and with the sounds of their own."""
    model = KModel(repo_id=BASE).eval()
    style = torch.load(hf_hub_download(BASE, f"voices/{voice}.pt"), map_location="cpu", weights_only=True)
    g2p = EspeakG2P(language=dictionary)

    def say(text):
        phonemes = g2p(spoken(text))[0]
        with torch.no_grad():
            made = model(phonemes, style[len(phonemes) - 1], 1.0, return_output=True)
        known = [p for p in phonemes if p in model.vocab]
        return made.audio.numpy(), known, made.pred_dur, sorted({p for p in phonemes if p not in model.vocab})

    return say


def pack(text, audio, phonemes, frames):
    """Even loudness, a short lead, and the time of every word when the counts agree."""
    frame = int(RATE * 0.02)
    level = np.array([np.sqrt(np.mean(audio[k:k + frame] ** 2)) for k in range(0, max(1, audio.size - frame), frame)])
    quiet = 20 * np.log10((np.sort(level)[: max(2, level.size // 20)].mean() + 1e-9) / level.max())
    if quiet > -12:
        raise ValueError(f"steady noise, not speech ({quiet:.0f} dB)")
    voiced = np.flatnonzero(level > 0.02 * level.max())
    start = max(0, int(voiced[0]) * frame - int(RATE * 0.06))
    clip = audio[start : (int(voiced[-1]) + 1) * frame + int(RATE * 0.12)]
    loud = np.sqrt(np.mean(level[level > 0.1 * level.max()] ** 2))
    clip = clip * min(0.1 / loud, 0.95 / np.abs(clip).max())
    at = np.cumsum([0, *[int(f) for f in frames]]).astype(float)
    at = at * (audio.size / RATE / at[-1]) - start / RATE
    times, begin = [], 1
    for k, p in enumerate([*phonemes, " "]):
        if p == " ":
            times.append((max(0.0, at[begin]), min(clip.size / RATE, at[k + 1])))
            begin = k + 2
    fits = len(times) == len(text.split()) and len(at) == len(phonemes) + 3
    tag = " ".join(f"{a:.2f}-{b:.2f}" for a, b in times) if fits else ""
    sf.write("clip.wav", clip, RATE)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", "clip.wav", "-ac", "1", "-b:a", "48k", *(["-metadata", f"words={tag}"] if tag else []), "clip.mp3"],
        check=True,
    )
    return pathlib.Path("clip.mp3").read_bytes(), clip.size / RATE, bool(tag)


same = lambda t: re.sub(r"[^\w]+", "", t.lower().replace("ß", "ss"))
VOICES = {
    "de": german,
    "en": english,
    "fr": lambda: romance("fr-fr", "ff_siwis"),
    "es": lambda: romance("es", "ef_dora"),
}
say = {lang: VOICES[lang]() for lang in langs}
ears = WhisperModel("small", device="cpu", compute_type="int8")
# The listener's own way of reading files does not fit every version of its library: it gets the sound.
pcm = lambda file: np.frombuffer(
    subprocess.run(["ffmpeg", "-v", "error", "-i", file, "-ar", "16000", "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32
)
made, doubts, seconds, timed = {}, [], 0.0, 0
for n, (lang, key, text, *read) in enumerate(todo):
    try:
        audio, phonemes, frames, unknown = say[lang](read[0] if read else text)
        mp3, length, has_times = pack(text, audio, phonemes, frames)
    except Exception as problem:  # one bad text must not lose the other thousands
        doubts.append({"lang": lang, "key": key, "text": text, "failed": str(problem)})
        continue
    made[f"{lang}/{key}"] = base64.b64encode(mp3).decode()
    seconds += length
    timed += has_times
    note = {}
    if unknown:
        note["unknown"] = unknown
    if len(text.split()) >= 3:
        heard = " ".join(s.text for s in ears.transcribe(pcm("clip.mp3"), language=lang, beam_size=1, vad_filter=False)[0])
        if same(heard) != same(text):
            note["heard"] = heard.strip()
    if note:
        doubts.append({"lang": lang, "key": key, "text": text, "phonemes": "".join(phonemes), **note})
    if n % 50 == 0:
        print(n, "of", len(todo), f"{seconds:.0f}s of sound", flush=True)
(out / f"voice-{part:02d}.json").write_text(json.dumps(made), encoding="utf-8")
(out / f"doubts-{part:02d}.json").write_text(json.dumps(doubts, ensure_ascii=False, indent=0), encoding="utf-8")
(out / f"sum-{part:02d}.json").write_text(json.dumps({"clips": len(made), "seconds": seconds, "timed": timed, "failed": sum("failed" in d for d in doubts), "doubts": len(doubts)}))
print("done", len(made), "clips", f"{seconds:.0f}s", timed, "with word times,", len(doubts), "to check")
