"""Builds the Korean shelf's PDFs from supabase/korean-books (books.json + texts/<slug>.md).

Each book becomes public/starter-books/<slug>.pdf in the layout of the German and French shelves,
whose page parts (title block, bookmarks, styles) are reused from scripts/german-books/build_pdfs.py:
A5, a title page, a linked table of contents, one chapter per page start, page numbers at the foot,
and a short note about the edition at the end. The page count of every PDF is written back to
books.json ("pages").

What Korean needs and the other shelves do not:

- Faces. The Liberation fonts have no Hangul. A1 and A2 are set in Gowun Batang, a soft face close to
  school books, and larger, because a syllable packs two to four letters into one square; B1 and B2
  in Noto Serif KR, the face of a novel; the title block in Noto Sans KR Bold. All SIL Open Font License,
  cut to the letters used (make_fonts.py) and embedded in every PDF. Korean has no italic.
- Lines. A line ends only at a space, never inside a word, though Korean print may cut anywhere: a
  learner sees every word whole with its ending, and a tap in the reader takes the whole word.

Run from the repository root:  python3 scripts/korean-books/build_pdfs.py [slug ...]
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
DATA = ROOT / "supabase" / "korean-books" / "books.json"
TEXTS = ROOT / "supabase" / "korean-books" / "texts"
OUT = ROOT / "public" / "starter-books"
FONTS = Path(__file__).resolve().parent / "fonts"

_spec = importlib.util.spec_from_file_location(
    "german_pdfs", ROOT / "scripts" / "german-books" / "build_pdfs.py"
)
german = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(german)

# The title block names its face "Sans-Bold": the same name, Korean letters. reportlab keeps the first
# font registered under a name, so the Latin one is taken out first.
pdfmetrics._fonts.pop("Sans-Bold", None)
for _name, _file in {
    "Sans-Bold": "NotoSansKR-Bold.ttf",
    "Easy": "GowunBatang-Regular.ttf",
    "Easy-Bold": "GowunBatang-Bold.ttf",
    "Novel": "NotoSerifKR-Regular.ttf",
    "Novel-Bold": "NotoSerifKR-Bold.ttf",
}.items():
    pdfmetrics.registerFont(TTFont(_name, str(FONTS / _file)))
for _name in ("Easy", "Novel"):
    pdfmetrics.registerFontFamily(_name, normal=_name, bold=f"{_name}-Bold", italic=_name, boldItalic=f"{_name}-Bold")

LEVEL_NAMES = {
    "A1": "A1 단계 · 입문",
    "A2": "A2 단계 · 초급",
    "B1": "B1 단계 · 중급",
    "B2": "B2 단계 · 중상급",
}
SIZE = {"A1": 14, "A2": 12.5, "B1": 11, "B2": 10.5}
CONTENTS, ABOUT = "차례", "이 책에 대하여"
ENDING_NOTE = {
    "A1": "문장은 ‘-아요/어요’로 끝납니다. 처음 만난 사람에게도 쓸 수 있는 부드럽고 예의 바른 말입니다.",
    "A2": "문장은 주로 ‘-았어요/었어요’로 끝납니다. 친한 친구나 아이에게 하는 말은 반말로 썼습니다.",
    "B1": "이야기는 ‘-다’로 끝나는 글말로, 대화는 실제로 말하는 것처럼 썼습니다.",
    "B2": "이야기는 ‘-다’로 끝나는 글말로 썼습니다. 옛날 작품의 대화에는 지금은 잘 쓰지 않는 말투도 있습니다.",
}


def esc(text: str) -> str:
    return german.esc(text)


def check(text: str, *faces: str):
    """Stops when a face has no shape for a letter: a PDF would show an empty box."""
    for face in faces:
        have = pdfmetrics.getFont(face).face.charToGlyph
        missing = sorted({c for c in text if ord(c) >= 0x20 and ord(c) not in have})
        if missing:
            sys.exit(f"{face} has no {''.join(missing)}: run make_fonts.py")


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


def styles(level: str):
    """The shared styles in the level's face, with more air: Hangul is dense."""
    face = "Easy" if level in ("A1", "A2") else "Novel"
    st = german.styles(level)
    for name, style in st.items():
        style.fontName = f"{face}-Bold" if name in ("h1", "h2") else face
    st["body"].fontSize = SIZE[level]
    st["body"].leading = SIZE[level] * 1.7
    st["body"].spaceAfter = SIZE[level] * (0.75 if level in ("A1", "A2") else 0.55)
    st["small"].leading = 16
    return st


def build(book: dict) -> int:
    slug, title, author, level = book["slug"], book["title"], book["author"], book["level"]
    chapters = read_book(slug)
    st = styles(level)
    face = st["body"].fontName
    check("".join(name + "".join(paras) for name, paras in chapters) + title + author + book["edition_note"], face)
    check("".join(name for name, _ in chapters) + title, f"{face}-Bold")
    check(title + author, "Sans-Bold")
    width, height = A5
    margin_x, margin_top, margin_bottom = 16 * mm, 16 * mm, 18 * mm
    frame = Frame(margin_x, margin_bottom, width - 2 * margin_x, height - margin_top - margin_bottom,
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont(face, 8)
        canvas.setFillColor(german.INK)
        canvas.drawCentredString(width / 2, 9 * mm, str(canvas.getPageNumber()))
        canvas.restoreState()

    out = OUT / f"{slug}.pdf"
    doc = BaseDocTemplate(
        str(out), pagesize=A5, title=title, author=author,
        subject=f"한국어 · {level}", creator="Uzywa", producer="Uzywa", lang="ko",
        leftMargin=margin_x, rightMargin=margin_x, topMargin=margin_top, bottomMargin=margin_bottom,
    )
    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=footer)])

    byline = f"글: <b>{esc(author)}</b>" if author == "Uzywa" else esc(author)
    story = [
        german.Bookmark("titlepage", "표지"),
        Paragraph(esc(title), st["h1"]),
        Paragraph(byline, st["by"]),
        Spacer(1, 30),
        german.TitleBlock(title, author, frame._width),
        Spacer(1, 40),
        Paragraph(LEVEL_NAMES[level], st["center"]),
        PageBreak(),
        german.Bookmark("contents", CONTENTS),
        Paragraph(CONTENTS, st["h2"]),
    ]
    for i, (name, _paras) in enumerate(chapters, 1):
        story.append(Paragraph(f'{i}. <a href="#ch{i}" color="#1a3fd6">{esc(name)}</a>', st["toc"]))
    story.append(Paragraph(
        f'{len(chapters) + 1}. <a href="#about" color="#1a3fd6">{ABOUT}</a>', st["toc"]))

    for i, (name, paras) in enumerate(chapters, 1):
        story += [PageBreak(), german.Bookmark(f"ch{i}", name), Paragraph(esc(name), st["h2"])]
        story += [Paragraph(esc(p), st["body"]) for p in paras]

    words = sum(len(re.findall(r"\S*\w\S*", p)) for _n, ps in chapters for p in ps)
    story += [
        PageBreak(),
        german.Bookmark("about", ABOUT),
        Paragraph(ABOUT, st["h2"]),
        Paragraph(f"『{esc(title)}』: 한국어를 배우는 사람을 위한 읽기 책입니다. {LEVEL_NAMES[level]}.", st["small"]),
        Paragraph(esc(book["edition_note"]), st["small"]),
        Paragraph(ENDING_NOTE[level], st["small"]),
        Paragraph(f"길이: 약 {round(words, -1)} 어절.", st["small"]),
        Paragraph("Uzywa 도서관을 위해 만들었습니다. 2026년. 즐겁게 읽으세요!", st["small"]),
    ]
    doc.build(story)
    return len(re.findall(rb"/Type\s*/Page[^s]", out.read_bytes()))


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    for book in data["books"]:
        if only and book["slug"] not in only:
            continue
        book["pages"] = build(book)
        size = (OUT / f"{book['slug']}.pdf").stat().st_size
        print(f"{book['slug']}: {book['pages']} pages, {size} bytes")
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
