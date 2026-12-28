"""What the steps of the Armenian recording share: the texts of a part, and how a hearing is marked."""
import json
import pathlib
import re
import sys
import unicodedata

WORK = pathlib.Path("work")
WORK.mkdir(exist_ok=True)

ONES = " մեկ երկու երեք չորս հինգ վեց յոթ ութ ինը".split(" ")
TENS = " տասը քսան երեսուն քառասուն հիսուն վաթսուն յոթանասուն ութսուն իննսուն".split(" ")


def number(n):
    parts = []
    if n >= 1000:
        parts.append("հազար" if n < 2000 else f"{ONES[n // 1000]} հազար")
    if n % 1000 >= 100:
        parts.append("հարյուր" if n % 1000 < 200 else f"{ONES[n % 1000 // 100]} հարյուր")
    tens, ones = n % 100 // 10, n % 10
    if tens and ones:
        parts.append(("տասն" if tens == 1 else TENS[tens]) + ONES[ones])
    elif tens or ones:
        parts.append(TENS[tens] or ONES[ones])
    return " ".join(parts)


def spoken(text):
    """The text as it is read: numbers in words, a full stop at the end."""
    text = text.replace("Մ., ", "Մեն, ")
    text = re.sub(r"(\d+)(?:-(?=[ա-և]))?", lambda m: number(int(m[1])), text)
    text = re.sub(r"[՝,\s]+$", "", text)
    return text if text[-1] in "։." else text + "։"


def letters(text):
    """Only the sounds that are written: no marks, and today's spelling where a listener uses the old one."""
    text = unicodedata.normalize("NFC", text).lower().replace("և", "եվ")
    # The marks first: they stand inside a word, and "ու" is two letters.
    text = re.sub(r"[^\u0561-\u0587\s]", "", text).replace("իւ", "յու")
    return re.sub(r"\s", "", re.sub(r"(?<!ո)ւ", "վ", text))


def slips(said, heard):
    a, b = letters(said), letters(heard)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def part_texts():
    """[key, text] of this part: <script> voice-texts.json <part> <parts>"""
    file, part, parts = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    return json.loads(pathlib.Path(file).read_text(encoding="utf-8"))["hy"][part::parts]


def load(name):
    path = WORK / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def save(name, data):
    (WORK / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
