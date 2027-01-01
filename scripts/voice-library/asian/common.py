"""What the steps of the Japanese and Korean recordings share: <script> lines.json <ja|ko> <part> <parts> …"""
import json
import pathlib
import re
import sys
import unicodedata

WORK = pathlib.Path("work")
WORK.mkdir(exist_ok=True)
LANG, PART, PARTS = sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
RATE = 24000
# The open voice's own speakers of the two languages (Qwen3-TTS, Apache 2.0).
MODEL = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
VOICE = {"ja": ("Ono_Anna", "Japanese"), "ko": ("Sohee", "Korean")}[LANG]
SECOND_EAR = {"ja": "vumichien/wav2vec2-large-xlsr-japanese-hiragana", "ko": "kresnik/wav2vec2-large-xlsr-korean"}[LANG]


def lines():
    """[key, text, kana] of this part."""
    return json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))[PART::PARTS]


def load(name):
    path = WORK / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def save(name, data):
    (WORK / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def hiragana(text):
    text = "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in unicodedata.normalize("NFC", text))
    return re.sub(r"[^ぁ-ゖー]", "", text).replace("を", "お").replace("づ", "ず").replace("ぢ", "じ")


def letters(text):
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFC", text)).lower()


def slips(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def length(key_text_kana):
    """How many sounds a line has, near enough: kana, or Korean syllables counted double."""
    _, text, kana = key_text_kana
    return max(1, len(hiragana(kana)) if LANG == "ja" else 2 * len(letters(text)))


def good(reading, line):
    """Nothing to read again: the first listener heard the very words, and the second nearly so."""
    # The second one hears little in a Korean word of a few letters, which the first writes as it is said.
    few = LANG == "ko" and len(letters(line[1])) <= 5
    return not reading["odd"] and reading["first"] == 0 and (few or reading["second"] <= 0.34)


def rank(reading):
    return (reading["odd"], reading["first"] + reading["second"], reading["take"])
