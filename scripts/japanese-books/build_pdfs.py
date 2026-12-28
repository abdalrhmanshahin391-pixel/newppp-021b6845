"""Builds the Japanese shelf's PDFs from supabase/japanese-books (books.json + texts/<slug>.md).

Each book becomes public/starter-books/<slug>.pdf in the layout of the other story shelves: A5, a title
page, a linked table of contents, one chapter per page start, page numbers at the foot, and a short
note about the edition at the end. The page count of every PDF is written back to books.json ("pages").

What Japanese needs and the other shelves do not:

- Readings. The texts carry one after every word with kanji, as Aozora Bunko writes them: 猫《ねこ》, with
  ｜ where the word starts when that is not plain (6｜時《じ》). At A1 and A2 every kanji shows its
  reading above it; at B1 the first time in a chapter; at B2 the first time in a chapter, for words
  with a kanji the A1 and A2 books do not use.
- The readings are drawn as shapes, not as text. The site's reader takes a page's words from the PDF: a
  reading set as text would stand between the words («猫ねこが»), in every selection and question.
- Lines. Japanese has no spaces, so a line may end after any letter, but no line starts with 。 or ends
  with 「, and a word is not parted from its reading. The A1 texts have a space between phrases, as
  textbooks for beginners do, and there a line ends at a space.
- Faces: Klee One at A1 and A2 (its letters are close to handwriting, as school books in Japan print
  them), Noto Serif JP at B1 and B2, Noto Sans JP Bold for the title block. All SIL Open Font License, cut to
  the letters used (make_fonts.py), and every PDF embeds what it needs.

Run from the repository root:  python3 scripts/japanese-books/build_pdfs.py [slug ...]
Needs fpdf2, fonttools and pypdf (pip install fpdf2 fonttools pypdf).
The output is the same for the same input (fixed date).
"""

import datetime
import io
import json
import re
import sys
from pathlib import Path

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fpdf import FPDF
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "japanese-books" / "books.json"
TEXTS = ROOT / "supabase" / "japanese-books" / "texts"
OUT = ROOT / "public" / "starter-books"
FONTS = Path(__file__).resolve().parent / "fonts"

MM = 72 / 25.4
WIDTH, HEIGHT = 419.53, 595.28  # A5 in points
LEFT, TOP, BOTTOM = 16 * MM, 16 * MM, 18 * MM
MEASURE = WIDTH - 2 * LEFT
INK, LINK = (17, 17, 17), (26, 63, 214)

LEVEL_NAMES = {
    "A1": "レベル A1・入門《にゅうもん》",
    "A2": "レベル A2・初級《しょきゅう》",
    "B1": "レベル B1・中級《ちゅうきゅう》",
    "B2": "レベル B2・中上級《ちゅうじょうきゅう》",
}
CONTENTS, ABOUT = "もくじ", "この本《ほん》について"
READINGS_NOTE = {
    "A1": "漢字《かんじ》の上《うえ》に、いつも読《よ》み方《かた》があります。言葉《ことば》と言葉《ことば》の間《あいだ》に、少《すこ》しスペースがあります。",
    "A2": "漢字《かんじ》の上《うえ》に、いつも読《よ》み方《かた》があります。",
    "B1": "漢字《かんじ》の読《よ》み方《かた》は、それぞれの章《しょう》で、初《はじ》めて出《で》てきたときに書《か》いてあります。",
    "B2": "難《むずか》しい漢字《かんじ》の読《よ》み方《かた》は、それぞれの章《しょう》で、初《はじ》めて出《で》てきたときに書《か》いてあります。",
}

KANJI = "々〆\u3400-\u4dbf\u4e00-\u9fff"
WORD = re.compile(f"｜([^｜《》]+)《([^《》]+)》|([{KANJI}]+)《([^《》]+)》")
NOT_FIRST = set("。、，．・：；？！゛゜ー―々…‥’”）〕］｝〉》」』】〜ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ")
NOT_LAST = set("‘“（〔［｛〈《「『【")


def plain(text: str) -> str:
    """The text as it is read on the page: no readings, no signs of where a word starts."""
    return re.sub("《[^《》]*》|｜", "", text)


def pieces(text: str):
    """[(letters, reading or None)]"""
    out, end = [], 0
    for m in WORD.finditer(text):
        if m.start() > end:
            out.append((text[end : m.start()], None))
        out.append((m.group(1) or m.group(3), m.group(2) or m.group(4)))
        end = m.end()
    if end < len(text):
        out.append((text[end:], None))
    return out


def read_book(slug: str):
    """Chapters as (title, [paragraphs]) from the plain markdown file."""
    chapters = []
    for line in (TEXTS / f"{slug}.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("# "):
            chapters.append((line[2:].strip(), []))
        elif line.strip():
            if not chapters:
                sys.exit(f"{slug}: text before the first heading")
            chapters[-1][1].append(line.strip())
    if not chapters:
        sys.exit(f"{slug}: no chapters")
    return chapters


class Readings:
    """Which readings a level shows. `fresh()` at the start of a chapter."""

    def __init__(self, level: str, easy: set):
        self.level, self.easy, self.seen = level, easy, set()

    def fresh(self):
        self.seen = set()

    def shown(self, word: str, reading: str) -> bool:
        if self.level in ("A1", "A2"):
            return True
        if (word, reading) in self.seen:
            return False
        self.seen.add((word, reading))
        return self.level == "B1" or any(re.match(f"[{KANJI}]", c) and c not in self.easy for c in word)


class ShapePen(BasePen):
    """A letter's outline as PDF path operators, in font units."""

    def __init__(self, glyphs):
        super().__init__(glyphs)
        self.ops = []

    def _put(self, op, *points):
        self.ops.append(" ".join(f"{v:.0f}" for p in points for v in p) + " " + op)

    def _moveTo(self, p):
        self._put("m", p)

    def _lineTo(self, p):
        self._put("l", p)

    def _curveToOne(self, a, b, c):
        self._put("c", a, b, c)

    def _closePath(self):
        self.ops.append("h")


class Shapes:
    """The small letters of the readings: one drawing per letter, used wherever it is needed."""

    def __init__(self, file: Path):
        font = TTFont(file)
        self.glyphs, self.cmap = font.getGlyphSet(), font.getBestCmap()
        self.used = {}

    def name(self, letter: str) -> str:
        if ord(letter) not in self.cmap:
            sys.exit(f"no letter {letter}: run make_fonts.py")
        return self.used.setdefault(letter, f"/Yomi{ord(letter):X}")

    def forms(self):
        for letter, name in sorted(self.used.items()):
            pen = ShapePen(self.glyphs)
            self.glyphs[self.cmap[ord(letter)]].draw(pen)
            form = DecodedStreamObject()
            form.set_data(("\n".join(pen.ops) + "\nf").encode())
            form[NameObject("/Type")] = NameObject("/XObject")
            form[NameObject("/Subtype")] = NameObject("/Form")
            form[NameObject("/BBox")] = ArrayObject(FloatObject(v) for v in (-200, -300, 1200, 1100))
            form[NameObject("/Resources")] = DictionaryObject()
            yield name, form.flate_encode()


class Book:
    """One PDF, written line by line."""

    def __init__(self, book: dict, easy: set):
        self.level = book["level"]
        body = "KleeOne-Regular.ttf" if self.level in ("A1", "A2") else "NotoSerifJP-Regular.ttf"
        self.size = {"A1": 13, "A2": 12.5, "B1": 11, "B2": 10.5}[self.level]
        self.readings = Readings(self.level, easy)
        self.shapes = Shapes(FONTS / body)
        pdf = self.pdf = FPDF(unit="pt", format=(WIDTH, HEIGHT))
        pdf.set_creation_date(datetime.datetime(2026, 12, 27, tzinfo=datetime.timezone.utc))
        pdf.set_auto_page_break(False)
        pdf.set_margin(0)
        pdf.add_font("Body", fname=FONTS / body)
        pdf.add_font("Head", fname=FONTS / "NotoSansJP-Bold.ttf")
        pdf.set_title(plain(book["title"]))
        pdf.set_author(book["author"])
        pdf.set_subject(f"日本語 · {self.level}")
        pdf.set_creator("Uzywa")
        pdf.set_producer("Uzywa")
        pdf.set_lang("ja")
        self.letters = {"Body": set(TTFont(FONTS / body).getBestCmap()),
                        "Head": set(TTFont(FONTS / "NotoSansJP-Bold.ttf").getBestCmap())}
        self.y = 0.0

    def page(self, bookmark: str | None = None):
        self.pdf.add_page()
        self.y = TOP
        number = str(self.pdf.page_no())
        self.face("Body", 8)
        self.pdf.text(WIDTH / 2 - self.pdf.get_string_width(number) / 2, HEIGHT - 9 * MM, number)
        if bookmark:
            self.pdf.start_section(bookmark)

    def face(self, name: str, size: float, color=INK):
        self.pdf.set_font(name, size=size)
        self.pdf.set_text_color(*color)

    # ---- lines ----
    def units(self, text: str, readings: bool = True):
        """What cannot be parted at the end of a line: (letters, reading or None)."""
        out = []
        for letters, reading in pieces(text):
            if reading:
                show = readings and self.readings.shown(letters, reading)
                out.append((letters, reading if show else None))
            else:
                out += [(t, None) for t in re.findall(r"[0-9A-Za-z.]+|.", letters)]
        for letters, _ in out:
            for c in letters:
                if ord(c) not in self.letters["Body"]:
                    sys.exit(f"no letter {c}: run make_fonts.py")
        return out

    def lines(self, units, size: float, first: float, measure: float):
        """The units in lines; `first` is the first line's indent."""
        wide = lambda us: sum(self.pdf.get_string_width(u[0]) for u in us)
        spaced = any(u[0] == " " for u in units)
        out, cur, room = [], [], measure - first
        for unit in units:
            cur.append(unit)
            if wide(cur) <= room + 0.01 or unit[0] == " ":
                continue
            cut = len(cur) - 1
            if spaced:
                spaces = [i for i in range(1, len(cur)) if cur[i - 1][0] in (" ", "。", "、", "？", "！", "」")
                          and cur[i][0][0] not in NOT_FIRST]
                if spaces:
                    cut = spaces[-1]
            while cut > 1 and (cur[cut][0][0] in NOT_FIRST or cur[cut - 1][0][-1] in NOT_LAST):
                cut -= 1
            out.append(cur[:cut])
            cur, room = cur[cut:], measure
        if cur:
            out.append(cur)
        return [self._trim(us) for us in out]

    @staticmethod
    def _trim(units):
        while units and units[-1][0] == " ":
            units = units[:-1]
        while units and units[0][0] == " ":
            units = units[1:]
        return units

    def draw(self, units, x: float, baseline: float, size: float, spread: float = 0.0):
        """One line of text as one string, and its readings above it."""
        pdf, places = self.pdf, []
        at = x
        for letters, reading in units:
            width = pdf.get_string_width(letters) + spread * len(letters)
            places.append((at, width - spread, reading))
            at += width
        pdf.set_char_spacing(spread)
        pdf.text(x, baseline, "".join(u[0] for u in units))
        pdf.set_char_spacing(0)
        small = size * 0.5
        for i, (left, width, reading) in enumerate(places):
            if not reading:
                continue
            # A long reading may stand half a letter over its neighbours, unless they have one too.
            free = [small * 0.95, small * 0.95]
            for side, step in ((0, -1), (1, 1)):
                near = places[i + step] if 0 <= i + step < len(places) else None
                if near and near[2]:
                    free[side] = max(0.0, (near[1] - len(near[2]) * small) / 2 * 0.8)
            natural = len(reading) * small
            room = width + free[0] + free[1]
            narrow = min(1.0, room / natural)
            total = natural * narrow
            start = left + (width - total) / 2
            start = min(max(start, left - free[0]), left + width + free[1] - total)
            gap = max(0.0, (width - total) / len(reading)) if width > total else 0.0
            start = left + gap / 2 if gap else start
            for letter in reading:
                self._shape(letter, start, baseline - size * 0.98, small, narrow)
                start += small * narrow + gap

    def _shape(self, letter: str, x: float, baseline: float, size: float, narrow: float):
        k = size / 1000
        self.pdf._out(f"q {INK[0] / 255:.3f} g {k * narrow:.5f} 0 0 {k:.5f} {x:.2f} {HEIGHT - baseline:.2f} cm "
                      f"{self.shapes.name(letter)} Do Q")

    def paragraph(self, text: str, size: float, pitch: float, after: float, indent: float = 0.0,
                  align: str = "left", justify: bool = False, readings: bool = True, link=None,
                  hang: float = 0.0):
        self.face("Body", size, LINK if link is not None else INK)
        lines = self.lines(self.units(text, readings), size, indent, MEASURE - hang)
        for i, units in enumerate(lines):
            if self.y + pitch * size > HEIGHT - BOTTOM:
                self.page()
                self.face("Body", size, LINK if link is not None else INK)
            width = sum(self.pdf.get_string_width(u[0]) for u in units)
            x = LEFT + hang + (indent if i == 0 else 0)
            room = MEASURE - hang - (indent if i == 0 else 0)
            if align == "center":
                x = LEFT + (MEASURE - width) / 2
            spread, letters = 0.0, sum(len(u[0]) for u in units)
            if justify and i < len(lines) - 1 and 0 < room - width < size * 2.2 and letters > 1:
                spread = (room - width) / (letters - 1)
            baseline = self.y + (pitch - 0.35) * size
            self.draw(units, x, baseline, size, spread)
            if link is not None:
                self.pdf.link(x, self.y, width, pitch * size, link)
            self.y += pitch * size
        self.y += after

    def title_block(self, title: str, author: str):
        """The big title and the author, centred, in the black face of the covers."""
        for text, size, pitch in ((title, 24, 32), (author, 12, 18)):
            self.face("Head", size)
            lines, cur = [], ""
            for part in re.findall(r"[A-Za-z0-9]+|.", text):
                if cur and self.pdf.get_string_width(cur + part) > MEASURE and part not in NOT_FIRST:
                    lines.append(cur)
                    cur = ""
                cur += part
            for line in lines + [cur]:
                self.pdf.text(LEFT + (MEASURE - self.pdf.get_string_width(line)) / 2, self.y + size, line)
                self.y += pitch
            self.y += 8

    def save(self, out: Path) -> int:
        """Adds the readings' drawings to the pages that use them."""
        writer = PdfWriter(clone_from=PdfReader(io.BytesIO(bytes(self.pdf.output()))))
        forms = {name: writer._add_object(form) for name, form in self.shapes.forms()}
        for page in writer.pages:
            page[NameObject("/Resources")] = resources = DictionaryObject(page["/Resources"].get_object())
            used = set(re.findall(rb"/Yomi[0-9A-F]+", page.get_contents().get_data()))
            objects = DictionaryObject(resources.get("/XObject", DictionaryObject()))
            for name in sorted(used):
                objects[NameObject(name.decode())] = forms[name.decode()]
            resources[NameObject("/XObject")] = objects
        with out.open("wb") as file:
            writer.write(file)
        return len(writer.pages)


def build(book: dict, easy: set) -> int:
    chapters = read_book(book["slug"])
    title, author, level = book["title_ruby"], book["author"], book["level"]
    b = Book(book, easy)
    pdf = b.pdf

    b.page("とびら")
    b.y += 6
    b.paragraph(title, 20, 1.75, 4)
    if author == "Uzywa":
        b.paragraph("作《さく》：Uzywa", 10, 1.7, 40)
    else:
        b.paragraph(author, 10, 1.7, 40)
    b.title_block(book["title"], author)
    b.y += 34
    b.paragraph(LEVEL_NAMES[level], 10.5, 1.8, 0, align="center")

    b.page(CONTENTS)
    b.paragraph(CONTENTS, 16, 1.9, 8)
    links = [pdf.add_link() for _ in range(len(chapters) + 1)]
    for i, name in enumerate([name for name, _ in chapters] + [ABOUT], 1):
        b.readings.fresh()
        b.paragraph(f"{i}. {name}", 11, 2.1, 0, link=links[i - 1], hang=14)

    for i, (name, paras) in enumerate(chapters):
        b.readings.fresh()
        b.page(re.sub("[ 　]+", " ", plain(name)))
        pdf.set_link(links[i], page=pdf.page_no())
        b.paragraph(name, 16, 1.9, 10)
        b.readings.fresh()
        for text in paras:
            speech = text[0] in NOT_LAST
            b.paragraph(text, b.size, 1.95, b.size * (0.75 if level == "A1" else 0.35),
                        indent=0 if speech or level == "A1" else b.size, justify=level != "A1")

    letters = sum(len(re.findall(r"[^\W_]", plain(p))) for _n, ps in chapters for p in ps)
    b.readings.fresh()
    b.page(plain(ABOUT))
    pdf.set_link(links[-1], page=pdf.page_no())
    b.paragraph(ABOUT, 16, 1.9, 10)
    for text in (
        f"『{title}』は、日本語《にほんご》を学《まな》ぶ人《ひと》のための読《よ》み物《もの》です。{LEVEL_NAMES[level]}。",
        book["edition_note"],
        READINGS_NOTE[level],
        f"長《なが》さ：約《やく》{round(letters, -1)}｜字《じ》。",
        "Uzywaの図書館《としょかん》のために作《つく》りました。2026｜年《ねん》。どうぞ、楽《たの》しんで読《よ》んでください。",
    ):
        b.paragraph(text, 10, 1.9, 8, justify=True)
    return b.save(OUT / f"{book['slug']}.pdf")


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    easy = set()
    for book in data["books"]:
        if book["level"] in ("A1", "A2"):
            easy |= set(re.findall(f"[{KANJI}]", plain((TEXTS / f"{book['slug']}.md").read_text(encoding="utf-8"))))
    for book in data["books"]:
        if len(sys.argv) > 1 and book["slug"] not in sys.argv[1:]:
            continue
        book["pages"] = build(book, easy)
        print(f"{book['slug']}: {book['pages']} pages, {(OUT / (book['slug'] + '.pdf')).stat().st_size} bytes")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
