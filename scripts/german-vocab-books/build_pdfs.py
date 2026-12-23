"""Builds the vocabulary shelf's PDFs («كتب للمعاني») from supabase/german-vocab-books
(books.json + texts/<slug>.txt).

Each book becomes src/server-files/own-books/<slug>.pdf: A5, a title page, a page on how to use the
book, a linked table of contents, one chapter per topic (words with their meaning and an example
sentence, useful sentences, a short dialogue and a tip), an alphabetical word list, and a note
about the edition. German is set in a serif face, the Arabic meanings in Noto Naskh Arabic. The
page count of every PDF is written back to books.json ("pages").

The text files use one line per item:
  # German chapter title | Arabic chapter title
  > Arabic line that opens the chapter
  W term | Arabic meaning | German example | Arabic example
  P German sentence | Arabic meaning
  D German dialogue line | Arabic meaning
  T Arabic tip

Run from the repository root:  python3 scripts/german-vocab-books/build_pdfs.py
Needs reportlab, arabic-reshaper and python-bidi (pip install reportlab arabic-reshaper
python-bidi), the Liberation fonts and Noto Naskh Arabic (fonts-liberation, fonts-noto-core).
The output is deterministic for the same input (fixed creation date, invariant ids).
"""

import json
import re
import sys
from pathlib import Path

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab import rl_config
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Frame,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.flowables import Flowable

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-vocab-books" / "books.json"
TEXTS = ROOT / "supabase" / "german-vocab-books" / "texts"
OUT = ROOT / "src" / "server-files" / "own-books"

rl_config.invariant = 1  # same bytes for the same input

FONT_DIRS = [
    Path("/usr/share/fonts/truetype/liberation"),
    Path("/usr/share/fonts/liberation"),
    Path("/usr/share/fonts/truetype/noto"),
    Path("/usr/share/fonts/noto"),
]


def font_file(name: str) -> str:
    for d in FONT_DIRS:
        if (d / name).exists():
            return str(d / name)
    sys.exit(f"missing font {name}: install fonts-liberation and fonts-noto-core")


for face, file in [
    ("Serif", "LiberationSerif-Regular.ttf"),
    ("Serif-Bold", "LiberationSerif-Bold.ttf"),
    ("Serif-Italic", "LiberationSerif-Italic.ttf"),
    ("Serif-BoldItalic", "LiberationSerif-BoldItalic.ttf"),
    ("Sans-Bold", "LiberationSans-Bold.ttf"),
    ("Arabic", "NotoNaskhArabic-Regular.ttf"),
    ("Arabic-Bold", "NotoNaskhArabic-Bold.ttf"),
]:
    pdfmetrics.registerFont(TTFont(face, font_file(file)))
pdfmetrics.registerFontFamily(
    "Serif", normal="Serif", bold="Serif-Bold", italic="Serif-Italic", boldItalic="Serif-BoldItalic"
)

INK = HexColor("#111111")
SOFT = HexColor("#555555")
LINK = HexColor("#1a3fd6")
RULE = HexColor("#d9d9d9")
TINT = HexColor("#f3f1ea")
ARTICLE = {"der": HexColor("#1f4fb8"), "die": HexColor("#b8323a"), "das": HexColor("#2b7a3d")}

LEVEL_NAMES = {
    "A1": "Stufe A1 · Anfänger",
    "A2": "Stufe A2 · Grundlagen",
    "B1": "Stufe B1 · Mittelstufe",
    "B2": "Stufe B2 · Gute Mittelstufe",
}

SECTION_NAMES = {
    "W": ("Wörter", "الكلمات"),
    "P": ("Wichtige Sätze", "جمل مهمة"),
    "D": ("Kleiner Dialog", "حوار قصير"),
}


def esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


ARABIC_CHAR = re.compile(r"[\u0600-\u06ff]")


LATIN_FOR = {"Arabic": "Serif", "Arabic-Bold": "Serif-Bold"}


def arabic_has(font: str, ch: str) -> bool:
    return ord(ch) in pdfmetrics.getFont(font).face.charToGlyph


def runs(text: str, font: str):
    """Splits a display-order line into runs: Arabic in the Arabic face, the rest (German words,
    brackets, question marks) in the matching serif face, which the Arabic face lacks."""
    out = []
    for ch in text:
        use_ar = arabic_has(font, ch) and not ch.isascii() or ch in " .,!:0123456789" and arabic_has(font, ch)
        f = font if use_ar else LATIN_FOR[font]
        if ch == " " and out:
            f = out[-1][0]
        if out and out[-1][0] == f:
            out[-1][1] += ch
        else:
            out.append([f, ch])
    return out


def mixed_width(text: str, font: str, size: float) -> float:
    return sum(pdfmetrics.stringWidth(t, f, size) for f, t in runs(text, font))


def draw_mixed(c, x_right: float, y: float, text: str, font: str, size: float):
    x = x_right - mixed_width(text, font, size)
    for f, t in runs(text, font):
        c.setFont(f, size)
        c.drawString(x, y, t)
        x += pdfmetrics.stringWidth(t, f, size)


def visual(text: str) -> str:
    """Arabic text shaped and put in display order, for one line."""
    return get_display(arabic_reshaper.reshape(text))


def arabic_lines(text: str, font: str, size: float, width: float) -> list[str]:
    """Wraps Arabic text in reading order first, then shapes each line on its own."""
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if not cur or mixed_width(visual(trial), font, size) <= width:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return [visual(line) for line in lines]


class ArabicText(Flowable):
    """Right-aligned Arabic, wrapped in reading order."""

    def __init__(self, text: str, size=10.5, font="Arabic", color=INK, leading=None, space_after=0,
                 align="right"):
        super().__init__()
        self.text, self.size, self.font, self.color = text, size, font, color
        self.leading = leading or size * 1.55
        self.space_after, self.align = space_after, align
        self.lines: list[str] = []

    def wrap(self, avail_w, _avail_h):
        self.width = avail_w
        self.lines = arabic_lines(self.text, self.font, self.size, avail_w)
        self.height = len(self.lines) * self.leading + self.space_after
        return self.width, self.height

    def draw(self):
        c = self.canv
        c.setFillColor(self.color)
        y = self.height - self.space_after - self.size * 1.05
        for line in self.lines:
            if self.align == "center":
                right = (self.width + mixed_width(line, self.font, self.size)) / 2
            else:
                right = self.width
            draw_mixed(c, right, y, line, self.font, self.size)
            y -= self.leading


class Bookmark(Flowable):
    """An invisible anchor: a named destination plus an outline entry."""

    def __init__(self, key: str, title: str | None, level: int = 0):
        super().__init__()
        self.key, self.title, self.level = key, title, level
        self.width = self.height = 0

    def draw(self):
        self.canv.bookmarkPage(self.key)
        if self.title:
            self.canv.addOutlineEntry(self.title, self.key, level=self.level, closed=False)


class TitleBlock(Flowable):
    """The centred capital title, like the shelf's other title pages."""

    def __init__(self, title: str, width: float):
        super().__init__()
        self.title, self.width = title.upper(), width
        self.lines = self._wrap(self.title, 22, width)
        self.height = len(self.lines) * 27 + 6

    @staticmethod
    def _wrap(text, size, width):
        words, lines, cur = text.split(), [], ""
        for w in words:
            trial = f"{cur} {w}".strip()
            if pdfmetrics.stringWidth(trial, "Sans-Bold", size) <= width or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = w
        if cur:
            lines.append(cur)
        return lines

    def draw(self):
        c = self.canv
        c.setFillColor(INK)
        c.setFont("Sans-Bold", 22)
        y = self.height - 22
        for line in self.lines:
            c.drawCentredString(self.width / 2, y, line)
            y -= 27


class Rule(Flowable):
    def __init__(self, space=6):
        super().__init__()
        self.space = space

    def wrap(self, avail_w, _h):
        self.width = avail_w
        self.height = self.space * 2
        return self.width, self.height

    def draw(self):
        self.canv.setStrokeColor(RULE)
        self.canv.setLineWidth(0.6)
        self.canv.line(0, self.space, self.width, self.space)


STYLES = {
    "h1": ParagraphStyle("h1", fontName="Serif-Bold", fontSize=20, leading=26, textColor=INK, spaceAfter=10),
    "by": ParagraphStyle("by", fontName="Serif", fontSize=10, leading=14, textColor=INK, spaceAfter=18),
    "h2": ParagraphStyle("h2", fontName="Serif-Bold", fontSize=15, leading=19, textColor=INK, spaceAfter=2),
    "h3": ParagraphStyle("h3", fontName="Serif-Bold", fontSize=11.5, leading=15, textColor=INK, spaceBefore=8,
                         spaceAfter=2),
    "term": ParagraphStyle("term", fontName="Serif-Bold", fontSize=11, leading=14, textColor=INK),
    "ex": ParagraphStyle("ex", fontName="Serif-Italic", fontSize=10, leading=13, textColor=INK, spaceBefore=1),
    "phrase": ParagraphStyle("phrase", fontName="Serif", fontSize=10.5, leading=13.5, textColor=INK),
    "toc": ParagraphStyle("toc", fontName="Serif", fontSize=10, leading=15.5, textColor=INK, leftIndent=12,
                          firstLineIndent=-12),
    "small": ParagraphStyle("small", fontName="Serif", fontSize=9.5, leading=14, textColor=INK, spaceAfter=8),
    "center": ParagraphStyle("center", fontName="Serif-Italic", fontSize=10, leading=14, alignment=TA_CENTER),
    "idx": ParagraphStyle("idx", fontName="Serif", fontSize=8.8, leading=10.6, textColor=INK),
}


def colored_term(term: str) -> str:
    """The term with its article in colour (der blue, die red, das green), as most books do."""
    out = esc(term)
    m = re.match(r"^(der|die|das) ", term)
    if m:
        art = m.group(1)
        out = f'<font color="{ARTICLE[art].hexval().replace("0x", "#")}">{art}</font>' + esc(term[len(art):])
    return out


def read_book(slug: str):
    """Chapters as dicts: title, title_ar, intro, items [(kind, fields)]."""
    chapters = []
    path = TEXTS / f"{slug}.txt"
    for n, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("//"):
            continue
        kind, _, rest = line.partition(" ")
        parts = [p.strip() for p in rest.split("|")]
        where = f"{slug}.txt:{n}"
        if kind == "#":
            if len(parts) != 2:
                sys.exit(f"{where}: a chapter needs 'German | Arabic'")
            chapters.append({"title": parts[0], "title_ar": parts[1], "intro": [], "items": []})
            continue
        if not chapters:
            sys.exit(f"{where}: text before the first chapter")
        ch = chapters[-1]
        want = {">": 1, "W": 4, "P": 2, "D": 2, "T": 1}.get(kind)
        if want is None or len(parts) != want or not all(parts):
            sys.exit(f"{where}: '{kind}' needs {want} parts, got {len(parts)}")
        if kind == ">":
            ch["intro"].append(parts[0])
        else:
            ch["items"].append((kind, parts))
    if not chapters:
        sys.exit(f"{slug}: no chapters")
    return chapters


def entry_block(fields, inner_w):
    term, meaning, ex_de, ex_ar = fields
    left_w = inner_w * 0.56
    head = Table(
        [[Paragraph(colored_term(term), STYLES["term"]), ArabicText(meaning, size=10.5, font="Arabic-Bold")]],
        colWidths=[left_w, inner_w - left_w],
    )
    head.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    return KeepTogether([
        head,
        Paragraph(esc(ex_de), STYLES["ex"]),
        ArabicText(ex_ar, size=9.5, color=SOFT, leading=14),
        Rule(3.5),
    ])


def pair_block(de, ar, bold_speaker=False):
    text = esc(de)
    if bold_speaker:
        m = re.match(r"^([^:]{1,20}):\s*(.*)$", de)
        if m:
            text = f"<b>{esc(m.group(1))}:</b> {esc(m.group(2))}"
    return KeepTogether([
        Paragraph(text, STYLES["phrase"]),
        ArabicText(ar, size=9.5, color=SOFT, leading=14, space_after=4),
    ])


class TipBox(Flowable):
    """A tinted box with the Arabic tip and its German heading."""

    def __init__(self, text: str):
        super().__init__()
        self.inner = ArabicText(text, size=10, leading=15.5)
        self.pad = 7

    def wrap(self, avail_w, avail_h):
        self.width = avail_w
        _w, h = self.inner.wrap(avail_w - 2 * self.pad, avail_h)
        self.height = h + 2 * self.pad + 15
        return self.width, self.height

    def draw(self):
        c = self.canv
        c.setFillColor(TINT)
        c.roundRect(0, 0, self.width, self.height, 5, stroke=0, fill=1)
        c.setFillColor(INK)
        c.setFont("Serif-Bold", 9.5)
        c.drawString(self.pad, self.height - self.pad - 8, "Gut zu wissen")
        draw_mixed(c, self.width - self.pad, self.height - self.pad - 8, visual("معلومة مفيدة"), "Arabic-Bold", 9.5)
        self.inner.drawOn(c, self.pad, self.pad)


def section_head(kind):
    de, ar = SECTION_NAMES[kind]
    t = Table([[Paragraph(esc(de), STYLES["h3"]), ArabicText(ar, size=10.5, font="Arabic-Bold")]],
              colWidths=["60%", "40%"])
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LINEBELOW", (0, 0), (-1, -1), 0.8, INK),
    ]))
    return t


def sort_key(term: str) -> str:
    base = re.sub(r"^(der|die|das|sich) ", "", term).lower()
    return base.translate(str.maketrans({"ä": "a", "ö": "o", "ü": "u", "ß": "ss"}))


def build(book: dict) -> int:
    slug, title, author, level = book["slug"], book["title"], book["author"], book["level"]
    chapters = read_book(slug)
    width, height = A5
    margin_x, margin_top, margin_bottom = 15 * mm, 15 * mm, 17 * mm
    inner_w = width - 2 * margin_x
    frame = Frame(margin_x, margin_bottom, inner_w, height - margin_top - margin_bottom,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Serif", 8)
        canvas.setFillColor(INK)
        canvas.drawCentredString(width / 2, 9 * mm, str(canvas.getPageNumber()))
        canvas.restoreState()

    out = OUT / f"{slug}.pdf"
    doc = BaseDocTemplate(
        str(out), pagesize=A5, title=title, author=author, subject=f"Deutsch · {level} · Wortschatz",
        creator="Uzywa", producer="Uzywa", lang="de",
        leftMargin=margin_x, rightMargin=margin_x, topMargin=margin_top, bottomMargin=margin_bottom,
    )
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    st = STYLES
    story = [
        Bookmark("titlepage", "Titelseite"),
        Paragraph(esc(title), st["h1"]),
        Paragraph(f"Von <b>{esc(author)}</b>.", st["by"]),
        Spacer(1, 26),
        TitleBlock(title, inner_w),
        Spacer(1, 14),
        ArabicText(book["alt_title"], size=15, font="Arabic-Bold", align="center", leading=26),
        Spacer(1, 30),
        Paragraph(esc(LEVEL_NAMES.get(level, f"Stufe {level}")), st["center"]),
        Paragraph("Deutsch · Arabisch", st["center"]),
        PageBreak(),
        Bookmark("howto", "So benutzt du dieses Buch"),
        Paragraph("So benutzt du dieses Buch", st["h2"]),
        ArabicText("كيف تستعمل هذا الكتاب", size=11, font="Arabic-Bold", space_after=8),
    ]
    for line in book["how_to"]:
        story.append(ArabicText(line, size=10.5, leading=17, space_after=5))
    story += [
        Spacer(1, 6),
        Paragraph('Die Artikel haben Farben: <font color="#1f4fb8"><b>der</b></font> · '
                  '<font color="#b8323a"><b>die</b></font> · <font color="#2b7a3d"><b>das</b></font>.',
                  st["phrase"]),
        PageBreak(),
        Bookmark("inhalt", "Inhalt"),
        Paragraph("Inhalt", st["h2"]),
        ArabicText("المحتويات", size=11, font="Arabic-Bold", space_after=6),
    ]
    for i, ch in enumerate(chapters, 1):
        story.append(Paragraph(f'{i}. <a href="#ch{i}" color="#1a3fd6">{esc(ch["title"])}</a>', st["toc"]))
    story.append(Paragraph(f'{len(chapters) + 1}. <a href="#wortliste" color="#1a3fd6">Wortliste von A bis Z</a>',
                           st["toc"]))
    story.append(Paragraph(f'{len(chapters) + 2}. <a href="#about" color="#1a3fd6">Über dieses Buch</a>', st["toc"]))

    words = []
    for i, ch in enumerate(chapters, 1):
        story += [
            PageBreak(),
            Bookmark(f"ch{i}", f'{i}. {ch["title"]}'),
            Paragraph(f'{i}. {esc(ch["title"])}', st["h2"]),
            ArabicText(ch["title_ar"], size=12, font="Arabic-Bold", space_after=4),
        ]
        for line in ch["intro"]:
            story.append(ArabicText(line, size=10, color=SOFT, leading=16, space_after=2))
        last = None
        for kind, fields in ch["items"]:
            if kind == "T":
                story += [Spacer(1, 6), TipBox(fields[0]), Spacer(1, 2)]
                last = kind
                continue
            if kind != last:
                story += [CondPageBreak(28 * mm), section_head(kind), Spacer(1, 4)]
            last = kind
            if kind == "W":
                story.append(entry_block(fields, inner_w))
                words.append((fields[0], fields[1]))
            else:
                story.append(pair_block(fields[0], fields[1], bold_speaker=(kind == "D")))

    story += [
        PageBreak(),
        Bookmark("wortliste", "Wortliste von A bis Z"),
        Paragraph("Wortliste von A bis Z", st["h2"]),
        ArabicText("قائمة الكلمات مرتبة حسب الحروف", size=11, font="Arabic-Bold", space_after=6),
    ]
    rows = []
    for term, meaning in sorted(words, key=lambda w: sort_key(w[0])):
        rows.append([Paragraph(colored_term(term), st["idx"]),
                     ArabicText(meaning, size=8.8, leading=10.6)])
    index = Table(rows, colWidths=[inner_w * 0.55, inner_w * 0.45], repeatRows=0)
    index.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 1.2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.2),
        ("LINEBELOW", (0, 0), (-1, -1), 0.3, RULE),
    ]))
    story.append(index)

    story += [
        PageBreak(),
        Bookmark("about", "Über dieses Buch"),
        Paragraph("Über dieses Buch", st["h2"]),
        Paragraph(f"<i>{esc(title)}</i> ist ein Wortschatzbuch für Deutschlernende, "
                  f"{esc(LEVEL_NAMES.get(level, level))}.", st["small"]),
        Paragraph(esc(book["edition_note"]), st["small"]),
        Paragraph(f"{len(chapters)} Kapitel, {len(words)} Wörter mit Beispielsätzen, dazu wichtige Sätze und "
                  "kleine Dialoge zu jedem Thema.", st["small"]),
        Paragraph("Für die Bibliothek von Uzywa geschrieben, 2026. Viel Erfolg beim Lernen!", st["small"]),
    ]
    doc.build(story)

    return len(re.findall(rb"/Type\s*/Page[^s]", out.read_bytes()))


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    OUT.mkdir(parents=True, exist_ok=True)
    for book in data["books"]:
        if only and book["slug"] not in only:
            continue
        book["pages"] = build(book)
        print(f"{book['slug']}: {book['pages']} pages")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
