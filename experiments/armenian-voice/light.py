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
WAY = "a"
FRAME = 600  # samples of sound for each step of the model's own timing


def speak(line, voice, row=None, speed=1.0):
    line = "".join(c for c in line if c in model.vocab)
    with torch.no_grad():
        made = model(line, voice[max(len(line), row or 0) - 1], speed, return_output=True)
    return line, made.audio.numpy(), np.cumsum([0, *made.pred_dur.tolist()])


def cut(line, audio, at, first, last):
    """The sound of line[first:last], from the model's own timing (one silent step stands before the line)."""
    step = len(audio) / at[-1]
    return audio[int(at[first + 1] * step) : int(at[last + 1] * step)]


def plain(text, voice):
    return speak(sounds(text, WAY), voice)[1]


def row(n):
    return lambda text, voice: speak(sounds(text, WAY), voice, row=n)[1]


def slow(text, voice):
    return speak(sounds(text, WAY), voice, row=60, speed=0.85)[1]


def thrice(text, voice):
    """The word three times with commas; the last one is kept."""
    word = sounds(text, WAY).rstrip(".")
    line, audio, at = speak(f"{word}, {word}, {word}.", voice)
    first = line.rindex(", ") + 2
    return cut(line, audio, at, first, len(line))


def carried(before):
    def way(text, voice):
        word = sounds(text, WAY)
        line, audio, at = speak(f"{before} {word}", voice)
        return cut(line, audio, at, len(line) - len("".join(c for c in word if c in model.vocab)), len(line))
    return way


def after(lead, way):
    """The word after a few others and a comma, cut out at the quietest moment of the pause before it."""
    before = sounds(lead, way).rstrip(".?") + ","

    def method(text, voice):
        word = "".join(c for c in sounds(text, way) if c in model.vocab)
        line, audio, at = speak(f"{before} {word}", voice)
        step, first = len(audio) / at[-1], len(line) - len(word)
        # The comma and the space before the word, and its first 40 ms.
        a, b = int(at[first - 1] * step), int(at[first + 1] * step) + 960
        frames = [np.sqrt(np.mean(audio[k : k + 240] ** 2)) for k in range(a, max(b - 240, a + 1), 120)]
        quiet = np.flatnonzero(np.array(frames) <= min(frames) * 1.5 + 1e-4)[-1]
        return audio[a + int(quiet) * 120 :]

    return method


WAYS["d"] = {"ɹ": "ɾ", "χ": "x"}
WAYS["e"] = {"ɹ": "ɾ", "χ": "h", "ʁ": "ɣ"}
LONG, SHORT, MID = "Հիմա միասին ասում ենք հայերեն բառը", "Ասում ենք", "Հայերեն ասում ենք"
METHODS = {"long d": after(LONG, "d"), "mid d": after(MID, "d"), "short d": after(SHORT, "d"), "long b": after(LONG, "b"), "long e": after(LONG, "e")}
words = [t for t in texts if t["kind"] == "w"]
for name in names:
    voice = sum(style(n) for n in name.split("+")) / len(name.split("+"))
    for label, method in METHODS.items():
        folder = out / f"{name}.{label.replace(' ', '-')}"
        folder.mkdir(exist_ok=True)
        wrong, total, whole, misses, lengths = 0, 0, 0, [], 0.0
        for n, item in enumerate(words):
            audio = method(item["text"], voice)
            lengths += len(audio) / 24000
            sf.write(folder / f"{n:03d}.wav", audio, 24000)
            heard = hear(str(folder / f"{n:03d}.wav"))
            a, b = letters(item["text"]), letters(heard)
            wrong += distance(a, b); total += len(a); whole += a == b
            if a != b: misses.append(f"{item['text']}→{heard}")
        print(f"== {name} {label}: letters wrong {100 * wrong / total:.1f}%, right words {whole} of {len(words)}, {lengths / len(words):.2f} s a word", flush=True)
        print("     ", "  ".join(misses))
