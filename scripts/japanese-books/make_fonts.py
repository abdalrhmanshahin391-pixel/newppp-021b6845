"""Cuts the shelf's four Japanese faces down to the letters its books and covers use, so the
repository keeps about 1 MB of fonts instead of 40. Run it again after a text or a title brings a new
kanji (build_pdfs.py and build_covers.py stop and say so when a letter is missing).

The whole fonts are Google Fonts' (SIL Open Font License, see fonts/OFL-*.txt): KleeOne-Regular.ttf,
NotoSerifJP[wght].ttf and NotoSansJP[wght].ttf from github.com/google/fonts/tree/main/ofl.

Run from the repository root:  python3 scripts/japanese-books/make_fonts.py <folder with the three files>
Needs fonttools (pip install fonttools).
"""

import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
SHELF = ROOT / "supabase" / "japanese-books"
FONTS = Path(__file__).resolve().parent / "fonts"

# Kana, marks, digits and Latin letters are always kept, with what the page parts themselves write.
ALWAYS = "".join(chr(c) for r in ((0x20, 0x7F), (0x3000, 0x3100), (0xFF01, 0xFF5F)) for c in range(*r))
ALWAYS += "…—―·•’“”" + (Path(__file__).resolve().parent / "build_pdfs.py").read_text(encoding="utf-8")


def letters(texts: str) -> set[int]:
    return {ord(c) for c in ALWAYS + texts if ord(c) >= 0x20}


def cut(source: Path, out: str, wanted: set[int], weight: int | None):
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
    font.save(FONTS / out)
    print(f"{out}: {len(wanted & have)} letters, {(FONTS / out).stat().st_size} bytes")


def main():
    source = Path(sys.argv[1])
    data = (SHELF / "books.json").read_text(encoding="utf-8")
    books = json.loads(data)["books"]
    easy = "".join((SHELF / "texts" / f"{b['slug']}.md").read_text(encoding="utf-8") for b in books if b["level"] in ("A1", "A2"))
    whole = "".join((SHELF / "texts" / f"{b['slug']}.md").read_text(encoding="utf-8") for b in books)
    names = "".join(b["title"] + b["author"] + b["edition_note"] for b in books)
    FONTS.mkdir(exist_ok=True)
    cut(source / "KleeOne-Regular.ttf", "KleeOne-Regular.ttf", letters(easy + names), None)
    cut(source / "NotoSerifJP[wght].ttf", "NotoSerifJP-Regular.ttf", letters(whole + names), 400)
    heads = "".join(line for line in whole.splitlines() if line.startswith("#"))
    cut(source / "NotoSansJP[wght].ttf", "NotoSansJP-Bold.ttf", letters(names + heads), 700)


if __name__ == "__main__":
    main()
