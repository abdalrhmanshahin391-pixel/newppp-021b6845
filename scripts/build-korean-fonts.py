#!/usr/bin/env python3
"""Cuts Noto Sans KR (SIL OFL 1.1) into the two pieces the Korean course needs.

A whole Korean font is ten megabytes. The first piece holds the letters, the signs and every syllable of
A1, the second the other syllables of the course and of everyday Korean (the 2350 of KS X 1001), so what a
learner writes looks the same. A browser fetches a piece only when a page shows a letter of it
(unicode-range). Rarer syllables are left to the device's own Korean font, which every phone and computer has.

    pip install fonttools brotli
    python3 scripts/build-korean-fonts.py NotoSansKR[wght].ttf OFL.txt

The font and its licence: https://github.com/google/fonts/tree/main/ofl/notosanskr
Run it again whenever a unit of supabase/korean-course/a1 changes its syllables. It writes the files in
public/fonts/guides and guides-worker/fonts, src/lib/korean-fonts.ts (for the study pages) and
src/assets/korean-fonts.css (for the site).
"""
import json
import re
import shutil
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
COURSE = ROOT / "supabase" / "korean-course"
SERVED = ROOT / "public" / "fonts" / "guides"
PRINTED = ROOT / "guides-worker" / "fonts"

SYLLABLE = re.compile(r"[\uac00-\ud7a3]")
LETTERS = [*range(0x3131, 0x3164)]
# Digits and Latin letters stand inside Korean sentences (3시, KTX), so they come from the same font.
SIGNS = [*range(0x20, 0x7F), 0xB7, 0x2013, 0x2018, 0x2019, 0x201C, 0x201D, 0x2026]
# Written by scripts/build-korean-course-sql.mjs on the pages themselves.
PAGES = "무슨 뜻이에요? 이 단원의 단어 한국어"


def everyday() -> set[int]:
    """The syllables of KS X 1001: the two-byte codes B0A1 to C8FE of EUC-KR."""
    return {
        ord(bytes([high, low]).decode("euc_kr"))
        for high in range(0xB0, 0xC9)
        for low in range(0xA1, 0xFF)
    }


def pieces() -> dict[str, list[int]]:
    def of(folder: str) -> set[int]:
        texts = (path.read_text("utf8") for path in sorted(COURSE.glob(f"{folder}/u*.txt")))
        return {ord(sign) for text in texts for sign in SYLLABLE.findall(text)}

    first = of("a1") | {*LETTERS, *SIGNS, *map(ord, PAGES)}
    return {"a1": sorted(first), "more": sorted((of("*") | everyday()) - first)}


def ranges(points: list[int]) -> str:
    runs: list[list[int]] = []
    for point in points:
        if runs and point == runs[-1][1] + 1:
            runs[-1][1] = point
        else:
            runs.append([point, point])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in runs)


def main(source: str, licence: str) -> None:
    font = TTFont(source)
    # The pages use nothing lighter than 400 and nothing bolder than 700.
    font = instancer.instantiateVariableFont(font, {"wght": (400, 400, 700)})
    cut = ROOT / ".korean-font.ttf"
    font.save(cut)
    slices = []
    try:
        for name, points in pieces().items():
            options = subset.Options()
            options.flavor = "woff2"
            options.layout_features = ["ccmp", "locl", "mark", "mkmk", "kern"]
            options.hinting = False
            options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
            options.notdef_outline = True
            loaded = subset.load_font(str(cut), options)
            maker = subset.Subsetter(options)
            maker.populate(unicodes=points)
            maker.subset(loaded)
            covered = set(loaded.getBestCmap())
            file = f"noto-sans-kr-{name}-wght-normal.woff2"
            subset.save_font(loaded, str(SERVED / file), options)
            shutil.copyfile(SERVED / file, PRINTED / file)
            slices.append({"file": file, "range": ranges([p for p in points if p in covered])})
            size = (SERVED / file).stat().st_size // 1024
            missing = "".join(chr(p) for p in points if p not in covered and p > 0x3130)
            print(f"{file}: {len(points)} letters, {size} KB; not in the font: {missing or 'none'}")
    finally:
        cut.unlink(missing_ok=True)
    for folder in (SERVED, PRINTED):
        shutil.copyfile(licence, folder / "LICENSE-noto-sans-kr.txt")

    rows = "".join(
        f"  {{\n    file: {json.dumps(s['file'])},\n    range:\n      {json.dumps(s['range'])},\n  }},\n"
        for s in slices
    )
    (ROOT / "src" / "lib" / "korean-fonts.ts").write_text(
        "// Written by scripts/build-korean-fonts.py: do not edit by hand.\n"
        "// The pieces of Noto Sans KR (public/fonts/guides): the letters of A1, and everyday Korean beyond.\n"
        f"export const KOREAN_FONTS: {{ file: string; range: string }}[] = [\n{rows}];\n",
        "utf8",
    )
    faces = "".join(
        "@font-face {\n"
        '  font-family: "Noto Sans KR";\n'
        f'  src: url("/fonts/guides/{s["file"]}") format("woff2");\n'
        "  font-style: normal;\n  font-weight: 400 700;\n  font-display: swap;\n"
        f"  unicode-range: {s['range'].replace(',', ', ')};\n}}\n"
        for s in slices
    )
    (ROOT / "src" / "assets" / "korean-fonts.css").write_text(
        "/* Written by scripts/build-korean-fonts.py: do not edit by hand. Loaded by WordSound.tsx when a page\n"
        "   shows Korean; Noto Sans KR, SIL OFL 1.1 (public/fonts/guides/LICENSE-noto-sans-kr.txt). */\n" + faces,
        "utf8",
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
