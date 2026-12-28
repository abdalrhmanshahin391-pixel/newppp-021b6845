#!/usr/bin/env python3
"""Cuts Noto Sans JP (SIL OFL 1.1) into the pieces the Japanese course needs.

A whole Japanese font is several megabytes. The pages get one small file per level instead: the first
holds the kana, the signs and the kanji of A1, each later one only the kanji its level adds. A browser
fetches a piece only when a page shows a letter of it (unicode-range). Letters the course never uses are
left to the device's own Japanese font, which every phone and computer has.

    pip install fonttools brotli
    python3 scripts/build-japanese-fonts.py NotoSansJP[wght].ttf OFL.txt

The font and its licence: https://github.com/google/fonts/tree/main/ofl/notosansjp
Run it again whenever a unit of supabase/japanese-course changes its kanji. It writes the files in
public/fonts/guides and guides-worker/fonts, src/lib/japanese-fonts.ts (for the study pages) and
src/assets/japanese-fonts.css (for the site).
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
LEVELS = ["a1", "a2", "b1", "b2", "c1"]
SERVED = ROOT / "public" / "fonts" / "guides"
PRINTED = ROOT / "guides-worker" / "fonts"

JAPANESE = re.compile(r"[\u3001-\u303f\u3041-\u309f\u30a0-\u30ff\u4e00-\u9fff\uff01-\uff5e]")
KANA = [*range(0x3001, 0x3040), *range(0x3041, 0x3100)]
# Digits and Latin letters stand inside Japanese words (3時, CD), so they come from the same font.
LATIN = [*range(0x20, 0x7F), 0x2026, 0x2013, 0xFF01, 0xFF08, 0xFF09, 0xFF1A, 0xFF1F]
# Written by scripts/build-japanese-course-sql.mjs on the pages themselves.
PAGES = "どういう意味ですか。この課のことば日本語"


def pieces() -> dict[str, list[int]]:
    seen: set[int] = set()
    out = {}
    for level in LEVELS:
        folder = ROOT / "supabase" / "japanese-course" / level
        text = "".join(path.read_text("utf8") for path in sorted(folder.glob("u*.txt")))
        found = {ord(sign) for sign in JAPANESE.findall(text)}
        if level == "a1":
            found |= {*KANA, *LATIN, *map(ord, PAGES)}
        out[level] = sorted(found - seen)
        seen |= found
    return out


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
    cut = ROOT / ".japanese-font.ttf"
    font.save(cut)
    slices = []
    try:
        for level, points in pieces().items():
            if not points:
                continue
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
            name = f"noto-sans-jp-{level}-wght-normal.woff2"
            subset.save_font(loaded, str(SERVED / name), options)
            shutil.copyfile(SERVED / name, PRINTED / name)
            slices.append({"file": name, "range": ranges([p for p in points if p in covered])})
            size = (SERVED / name).stat().st_size // 1024
            print(f"{name}: {len(points)} letters, {size} KB; not in the font: "
                  f"{''.join(chr(p) for p in points if p not in covered and p > 0x3040) or 'none'}")
    finally:
        cut.unlink(missing_ok=True)
    for folder in (SERVED, PRINTED):
        shutil.copyfile(licence, folder / "LICENSE-noto-sans-jp.txt")

    rows = "".join(
        f"  {{\n    file: {json.dumps(s['file'])},\n    range:\n      {json.dumps(s['range'])},\n  }},\n"
        for s in slices
    )
    (ROOT / "src" / "lib" / "japanese-fonts.ts").write_text(
        "// Written by scripts/build-japanese-fonts.py: do not edit by hand.\n"
        "// The pieces of Noto Sans JP (public/fonts/guides), one for each level's new kanji.\n"
        f"export const JAPANESE_FONTS: {{ file: string; range: string }}[] = [\n{rows}];\n",
        "utf8",
    )
    faces = "".join(
        "@font-face {\n"
        '  font-family: "Noto Sans JP";\n'
        f'  src: url("/fonts/guides/{s["file"]}") format("woff2");\n'
        "  font-style: normal;\n  font-weight: 400 700;\n  font-display: swap;\n"
        f"  unicode-range: {s['range'].replace(',', ', ')};\n}}\n"
        for s in slices
    )
    (ROOT / "src" / "assets" / "japanese-fonts.css").write_text(
        "/* Written by scripts/build-japanese-fonts.py: do not edit by hand. Loaded by WordSound.tsx when a page\n"
        "   shows Japanese; Noto Sans JP, SIL OFL 1.1 (public/fonts/guides/LICENSE-noto-sans-jp.txt). */\n" + faces,
        "utf8",
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
