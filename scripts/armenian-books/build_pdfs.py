"""Builds the Armenian shelf's PDFs from supabase/armenian-books (books.json + texts/<slug>.md).

Each book becomes public/starter-books/<slug>.pdf in the layout of the German and French shelves,
whose page parts (title block, bookmarks, styles) are reused from scripts/german-books/build_pdfs.py:
A5, a serif face, a title page, a linked table of contents, one chapter per page start, page numbers
at the foot, and a short note about the edition at the end. The page count of every PDF is written
back to books.json ("pages").

The texts are in Eastern Armenian, in the reformed spelling used in Armenia, with Armenian marks: a
dash (—) opens a line of dialogue, the sentence ends with ։, and the marks of a question (՞), a
call (՜) and a stress (՛) stand over the vowel they belong to.

The Liberation fonts of the other shelves have no Armenian letters, so the faces here are Noto Serif
Armenian and Noto Sans Armenian (SIL Open Font License, scripts/armenian-books/fonts), embedded in
every PDF. They have no italic, so nothing is set in italic.

Run from the repository root:  python3 scripts/armenian-books/build_pdfs.py
Needs reportlab (pip install reportlab) and the Liberation fonts (fonts-liberation), which the shared
page parts load first.
The output is deterministic for the same input (fixed creation date, invariant ids).
"""

import importlib.util
import json
import re
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A5
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, Frame, PageBreak, PageTemplate, Paragraph, Spacer

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "armenian-books" / "books.json"
TEXTS = ROOT / "supabase" / "armenian-books" / "texts"
OUT = ROOT / "public" / "starter-books"

_spec = importlib.util.spec_from_file_location(
    "german_pdfs", ROOT / "scripts" / "german-books" / "build_pdfs.py"
)
german = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(german)

# The shared page parts name their faces "Serif" and "Sans-Bold": the same names, Armenian letters.
# reportlab keeps the first font registered under a name, so the Latin ones are taken out first.
FONTS = Path(__file__).resolve().parent / "fonts"
for _name, _file in {
    "Serif": "NotoSerifArmenian-Regular.ttf",
    "Serif-Bold": "NotoSerifArmenian-Bold.ttf",
    "Sans-Bold": "NotoSansArmenian-Bold.ttf",
}.items():
    pdfmetrics._fonts.pop(_name, None)
    pdfmetrics.registerFont(TTFont(_name, str(FONTS / _file)))
pdfmetrics.registerFontFamily(
    "Serif", normal="Serif", bold="Serif-Bold", italic="Serif", boldItalic="Serif-Bold"
)

LEVEL_NAMES = {
    "A1": "Մակարդակ A1 · Սկսնակ",
    "A2": "Մակարդակ A2 · Տարրական",
    "B1": "Մակարդակ B1 · Միջին",
    "B2": "Մակարդակ B2 · Միջինից բարձր",
}
# Which Armenian it is, said in every book.
ARMENIAN_NOTE = (
    "Գիրքը գրված է արևելահայերենով և այն ուղղագրությամբ, որ գործածվում է Հայաստանում։ "
    "Արևմտահայերենը, որով խոսում են Սփյուռքի շատ համայնքներում, մի քիչ տարբեր է։"
)


def typeset(text: str) -> str:
    """… for three dots."""
    return text.replace("...", "\u2026")


def for_capitals(text: str) -> str:
    """The letter և has no capital of its own: in this spelling its capitals are ԵՎ."""
    return typeset(text).replace("և", "եվ")


def esc(text: str) -> str:
    return german.esc(typeset(text))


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


def byline(author: str) -> str:
    """«Հեղինակ՝ Uzywa», or «Ըստ Հովհաննես Թումանյանի» for an old book told again."""
    if author.startswith("ըստ "):
        return f"Ըստ <b>{esc(author.removeprefix('ըստ '))}</b>"
    return f"Հեղինակ՝ <b>{esc(author)}</b>"


def build(book: dict) -> int:
    slug, title, author, level = book["slug"], book["title"], book["author"], book["level"]
    chapters = read_book(slug)
    st = german.styles(level)
    st["center"].fontName = "Serif"  # no Armenian italic
    width, height = A5
    margin_x, margin_top, margin_bottom = 16 * mm, 16 * mm, 18 * mm
    frame = Frame(margin_x, margin_bottom, width - 2 * margin_x, height - margin_top - margin_bottom,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Serif", 8)
        canvas.setFillColor(german.INK)
        canvas.drawCentredString(width / 2, 9 * mm, str(canvas.getPageNumber()))
        canvas.restoreState()

    out = OUT / f"{slug}.pdf"
    doc = BaseDocTemplate(
        str(out), pagesize=A5, title=typeset(title), author=typeset(author),
        subject=f"Հայերեն · {level}", creator="Uzywa", producer="Uzywa", lang="hy",
        leftMargin=margin_x, rightMargin=margin_x, topMargin=margin_top, bottomMargin=margin_bottom,
    )
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    name_of = LEVEL_NAMES[level]
    story = [
        german.Bookmark("titlepage", "Տիտղոսաթերթ"),
        Paragraph(esc(title), st["h1"]),
        Paragraph(byline(author), st["by"]),
        Spacer(1, 30),
        german.TitleBlock(for_capitals(title), for_capitals(author), frame._width),
        Spacer(1, 40),
        Paragraph(esc(name_of), st["center"]),
        PageBreak(),
        german.Bookmark("contents", "Բովանդակություն"),
        Paragraph("Բովանդակություն", st["h2"]),
    ]
    for i, (name, _paras) in enumerate(chapters, 1):
        story.append(Paragraph(f'{i}. <a href="#ch{i}" color="#1a3fd6">{esc(name)}</a>', st["toc"]))
    story.append(Paragraph(
        f'{len(chapters) + 1}. <a href="#about" color="#1a3fd6">Այս գրքի մասին</a>', st["toc"]))

    for i, (name, paras) in enumerate(chapters, 1):
        story += [PageBreak(), german.Bookmark(f"ch{i}", typeset(name)), Paragraph(esc(name), st["h2"])]
        story += [Paragraph(esc(p), st["body"]) for p in paras]

    # A mark over a vowel (՞ ՛ ՜) sits inside its word and does not split it.
    words = sum(len(re.findall(r"[^\W\d_]+", re.sub("[՛՜՞]", "", p))) for _n, ps in chapters for p in ps)
    story += [
        PageBreak(),
        german.Bookmark("about", "Այս գրքի մասին"),
        Paragraph("Այս գրքի մասին", st["h2"]),
        Paragraph(f"«{esc(title)}» ընթերցանության գիրք է հայերեն սովորողների համար։ "
                  f"{esc(name_of)}։", st["small"]),
        Paragraph(esc(book["edition_note"]), st["small"]),
        Paragraph(ARMENIAN_NOTE, st["small"]),
        Paragraph(f"Ծավալը՝ մոտ {round(words, -1)} բառ։", st["small"]),
        Paragraph("Գրված է Uzywa-ի գրադարանի համար, 2026։ Հաճելի՜ ընթերցում։", st["small"]),
    ]
    doc.build(story)
    return len(re.findall(rb"/Type\s*/Page[^s]", out.read_bytes()))


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for book in data["books"]:
        book["pages"] = build(book)
        print(f"{book['slug']}: {book['pages']} pages")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
