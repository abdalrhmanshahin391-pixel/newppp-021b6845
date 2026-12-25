"""Builds the French shelf's PDFs from supabase/french-books (books.json + texts/<slug>.md).

Each book becomes public/starter-books/<slug>.pdf in the layout of the German shelf, whose page
parts (title block, bookmarks, styles) are reused from scripts/german-books/build_pdfs.py: A5, a
serif face, a title page, a linked table of contents, one chapter per page start, page numbers at
the foot, and a short note about the edition at the end. The page count of every PDF is written
back to books.json ("pages").

The texts are typed with plain spaces and straight apostrophes; the French typography (the
apostrophe, and the spaces that must not break before : ; ! ? and inside « ») is set here.

Run from the repository root:  python3 scripts/french-books/build_pdfs.py
Needs reportlab (pip install reportlab) and the Liberation fonts (fonts-liberation).
The output is deterministic for the same input (fixed creation date, invariant ids).
"""

import importlib.util
import json
import re
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A5
from reportlab.lib.units import mm
from reportlab.platypus import BaseDocTemplate, Frame, PageBreak, PageTemplate, Paragraph, Spacer

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "french-books" / "books.json"
TEXTS = ROOT / "supabase" / "french-books" / "texts"
OUT = ROOT / "public" / "starter-books"

_spec = importlib.util.spec_from_file_location(
    "german_pdfs", ROOT / "scripts" / "german-books" / "build_pdfs.py"
)
german = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(german)

LEVEL_NAMES = {
    "A1": "Niveau A1 · Débutant",
    "A2": "Niveau A2 · Élémentaire",
    "B1": "Niveau B1 · Intermédiaire",
    "B2": "Niveau B2 · Intermédiaire avancé",
}
NBSP = "\u00a0"


def typeset(text: str) -> str:
    """French typography: ’ for ', … for ..., and the spaces that must not break."""
    text = text.replace("'", "\u2019").replace("...", "\u2026")
    text = re.sub(r" ([:;!?»])", NBSP + r"\1", text)
    text = text.replace("« ", "«" + NBSP)
    return re.sub(r"(\d) (\d{3})\b", r"\1" + NBSP + r"\2", text)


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
    """«Par Uzywa», or «D'après Charles Perrault» for an old tale told again."""
    if author.startswith("d'après "):
        return f"D\u2019après <b>{esc(author.removeprefix('d' + chr(39) + 'après '))}</b>."
    return f"Par <b>{esc(author)}</b>."


def build(book: dict) -> int:
    slug, title, author, level = book["slug"], book["title"], book["author"], book["level"]
    chapters = read_book(slug)
    st = german.styles(level)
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
        subject=f"Français · {level}", creator="Uzywa", producer="Uzywa", lang="fr",
        leftMargin=margin_x, rightMargin=margin_x, topMargin=margin_top, bottomMargin=margin_bottom,
    )
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    name_of = LEVEL_NAMES[level]
    story = [
        german.Bookmark("titlepage", "Page de titre"),
        Paragraph(esc(title), st["h1"]),
        Paragraph(byline(author), st["by"]),
        Spacer(1, 30),
        german.TitleBlock(typeset(title), typeset(author), frame._width),
        Spacer(1, 40),
        Paragraph(esc(name_of), st["center"]),
        PageBreak(),
        german.Bookmark("sommaire", "Sommaire"),
        Paragraph("Sommaire", st["h2"]),
    ]
    for i, (name, _paras) in enumerate(chapters, 1):
        story.append(Paragraph(f'{i}. <a href="#ch{i}" color="#1a3fd6">{esc(name)}</a>', st["toc"]))
    story.append(Paragraph(
        f'{len(chapters) + 1}. <a href="#about" color="#1a3fd6">À propos de ce livre</a>', st["toc"]))

    for i, (name, paras) in enumerate(chapters, 1):
        story += [PageBreak(), german.Bookmark(f"ch{i}", typeset(name)), Paragraph(esc(name), st["h2"])]
        story += [Paragraph(esc(p), st["body"]) for p in paras]

    words = sum(len(re.findall(r"[^\W\d_]+(?:['-][^\W\d_]+)*", p)) for _n, ps in chapters for p in ps)
    story += [
        PageBreak(),
        german.Bookmark("about", "À propos de ce livre"),
        Paragraph("À propos de ce livre", st["h2"]),
        Paragraph(f"<i>{esc(title)}</i> est un livre de lecture pour apprendre le français, "
                  f"{esc(name_of[0].lower() + name_of[1:])}.", st["small"]),
        Paragraph(esc(book["edition_note"]), st["small"]),
        Paragraph(f"Longueur{NBSP}: environ {round(words, -1)} mots.", st["small"]),
        Paragraph(f"Écrit pour la bibliothèque d\u2019Uzywa, 2026. Bonne lecture{NBSP}!", st["small"]),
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
