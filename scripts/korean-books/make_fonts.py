"""Cuts the shelf's Korean faces down to the letters its books and covers use, so the repository keeps
about 2 MB of fonts instead of 50. Run it again after a text or a title brings a new syllable
(build_pdfs.py and build_covers.py stop and say so when a letter is missing).

The whole fonts are Google Fonts' (SIL Open Font License, see fonts/OFL-*.txt): GowunBatang-Regular.ttf,
GowunBatang-Bold.ttf, NotoSerifKR[wght].ttf and NotoSansKR[wght].ttf from
github.com/google/fonts/tree/main/ofl.

Run from the repository root:  python3 scripts/korean-books/make_fonts.py <folder with the four files>
Needs fonttools (pip install fonttools).
"""

import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
SHELF = ROOT / "supabase" / "korean-books"
HERE = Path(__file__).resolve().parent
FONTS = HERE / "fonts"

# Digits, Latin letters and Korean marks are always kept, with what the page parts themselves write.
ALWAYS = "".join(chr(c) for c in range(0x20, 0x7F)) + "…·~「」『』‘’“”–—"
ALWAYS += "".join((HERE / f).read_text(encoding="utf-8") for f in ("build_pdfs.py", "build_covers.py"))


def letters(texts: str) -> set[int]:
    return {ord(c) for c in ALWAYS + texts if ord(c) >= 0x20}


def cut(source: Path, out: str, wanted: set[int], weight: int | None, name: str):
    font = TTFont(source, recalcTimestamp=False)
    if weight is not None:
        font = instantiateVariableFont(font, {"wght": weight})
    options = subset.Options()
    options.layout_features = []
    options.hinting = False
    options.notdef_outline = True
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.drop_tables += ["STAT", "vhea", "vmtx", "VORG", "BASE", "GSUB", "GPOS", "GDEF", "DSIG", "gasp"]
    cutter = subset.Subsetter(options)
    have = set(font.getBestCmap())
    cutter.populate(unicodes=wanted & have)
    cutter.subset(font)
    # A weight taken from a variable font keeps the variable font's name: say which weight it is.
    for record in font["name"].names:
        if record.nameID == 6:
            record.string = name
    font.save(FONTS / out)
    print(f"{out}: {len(wanted & have)} letters, {(FONTS / out).stat().st_size} bytes")


def main():
    source = Path(sys.argv[1])
    books = json.loads((SHELF / "books.json").read_text(encoding="utf-8"))["books"]
    text = lambda b: (SHELF / "texts" / f"{b['slug']}.md").read_text(encoding="utf-8")
    note = lambda b: b["title"] + b["author"] + b["edition_note"]
    easy = [b for b in books if b["level"] in ("A1", "A2")]
    late = [b for b in books if b["level"] not in ("A1", "A2")]
    heads = lambda bs: "".join(line for b in bs for line in text(b).splitlines() if line.startswith("#"))
    body = lambda bs: "".join(text(b) + note(b) for b in bs)
    FONTS.mkdir(exist_ok=True)
    cut(source / "GowunBatang-Regular.ttf", "GowunBatang-Regular.ttf", letters(body(easy)), None, "GowunBatang-Regular")
    cut(source / "GowunBatang-Bold.ttf", "GowunBatang-Bold.ttf", letters(heads(easy) + "".join(map(note, easy))), None, "GowunBatang-Bold")
    cut(source / "NotoSerifKR[wght].ttf", "NotoSerifKR-Regular.ttf", letters(body(late)), 400, "NotoSerifKR-Regular")
    cut(source / "NotoSerifKR[wght].ttf", "NotoSerifKR-Bold.ttf", letters(heads(late) + "".join(map(note, late))), 700, "NotoSerifKR-Bold")
    cut(source / "NotoSansKR[wght].ttf", "NotoSansKR-Bold.ttf", letters("".join(map(note, books))), 700, "NotoSansKR-Bold")


if __name__ == "__main__":
    main()
