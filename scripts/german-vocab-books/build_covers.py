"""Draws the vocabulary shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of
the other covers (a picture filling the cover, a dark box near the foot with the title in white
capitals and the author under it). Each picture is a soft colour field with a simple motif and
German words from the book on small cards, drawn here from shapes, so every cover is original.

Run from the repository root:  python3 scripts/german-vocab-books/build_covers.py
Needs Pillow with WebP support and the Liberation fonts.
"""

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-vocab-books" / "books.json"
OUT = ROOT / "public" / "book-covers"
W, H = 600, 900
BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
ARTICLE = {"der": (31, 79, 184), "die": (184, 50, 58), "das": (43, 122, 61)}

STYLE = {
    "de-woerter-alltag": {
        "top": "#ffd59a", "bottom": "#f08a5d", "glow": "#fff3c4", "motif": "home",
        "words": ["der Tisch", "das Brot", "die Küche", "der Bus", "das Wetter", "die Wohnung",
                  "der Apfel", "das Handy"],
    },
    "de-woerter-arbeit": {
        "top": "#9cc3e6", "bottom": "#28497a", "glow": "#e8f2ff", "motif": "office",
        "words": ["der Beruf", "die Stelle", "das Büro", "der Termin", "die Besprechung",
                  "das Gehalt", "der Vertrag", "die Pause"],
    },
    "de-woerter-kennenlernen": {
        "top": "#f6c4c9", "bottom": "#8c5a9e", "glow": "#fff0f2", "motif": "cups",
        "words": ["das Date", "die Liebe", "der Charakter", "das Lächeln", "die Beziehung",
                  "der Treffpunkt", "das Gespräch", "die Rose"],
    },
}


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def background(style):
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    top, bottom = rgb(style["top"]), rgb(style["bottom"])
    for y in range(H):
        d.line([(0, y), (W, y)], fill=mix(top, bottom, y / H) + (255,))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    g = rgb(style["glow"])
    ld.ellipse([W * 0.45, 40, W * 0.45 + 300, 340], fill=g + (150,))
    ld.ellipse([-120, 420, 220, 760], fill=g + (60,))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(50)))
    return img


def motif_home(d, c):
    # a row of town houses with lit windows
    base = 600
    for i, (x, w, h) in enumerate([(30, 120, 170), (150, 100, 220), (250, 130, 150), (380, 110, 200), (490, 100, 160)]):
        d.rectangle([x, base - h, x + w, base], fill=c)
        d.polygon([(x - 6, base - h), (x + w / 2, base - h - 55), (x + w + 6, base - h)], fill=c)
        for wy in range(base - h + 22, base - 40, 42):
            for wx in range(x + 16, x + w - 26, 34):
                d.rectangle([wx, wy, wx + 18, wy + 24], fill=(255, 226, 150, 255))
        d.rectangle([x + w / 2 - 12, base - 46, x + w / 2 + 12, base], fill=(255, 226, 150, 255))
    d.rectangle([0, base, W, H], fill=c)


def motif_office(d, c):
    # office towers with a grid of windows
    base = 610
    for x, w, h in [(20, 150, 300), (180, 120, 380), (310, 160, 260), (480, 110, 330)]:
        d.rectangle([x, base - h, x + w, base], fill=c)
        for wy in range(base - h + 18, base - 20, 26):
            for wx in range(x + 12, x + w - 14, 22):
                d.rectangle([wx, wy, wx + 12, wy + 14], fill=(214, 232, 255, 220))
    d.rectangle([0, base, W, H], fill=c)


def motif_cups(d, c):
    # two cups on a table, with steam that meets in a heart
    table = 600
    d.rectangle([0, table, W, H], fill=c)
    for cx in (210, 390):
        d.rounded_rectangle([cx - 55, table - 110, cx + 55, table], radius=18, fill=c)
        d.ellipse([cx + 40, table - 85, cx + 90, table - 35], outline=c, width=12)
        d.ellipse([cx - 80, table - 12, cx + 80, table + 14], fill=c)
    heart = []
    for k in range(0, 360, 4):
        t = math.radians(k)
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        heart.append((300 + x * 4.2, 360 - y * 4.2))
    d.polygon(heart, fill=(255, 255, 255, 230))
    for cx, sgn in ((210, 1), (390, -1)):
        pts = [(cx + sgn * 10 * math.sin(i / 6) + sgn * (300 - cx) * (i / 40) ** 2 * 0, table - 120 - i * 4)
               for i in range(0, 40)]
        pts = [(cx + (300 - cx) * (i / 39) ** 1.6 + 8 * math.sin(i / 4), table - 120 - i * 3.6) for i in range(40)]
        d.line(pts, fill=(255, 255, 255, 200), width=5, joint="curve")


def word_card(img, rnd, text, x, y):
    art, _, noun = text.partition(" ")
    font = ImageFont.truetype(SERIF, 24)
    d = ImageDraw.Draw(img)
    w = d.textlength(text, font=font) + 28
    h = 42
    card = Image.new("RGBA", (int(w) + 20, h + 20), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle([10, 10, 10 + w, 10 + h], radius=12, fill=(255, 255, 255, 235))
    cd.text((24, 19), art, font=font, fill=ARTICLE.get(art, (30, 30, 30)) + (255,))
    cd.text((24 + cd.textlength(art + " ", font=font), 19), noun, font=font, fill=(25, 25, 25, 255))
    card = card.rotate(rnd.uniform(-7, 7), resample=Image.BICUBIC, expand=True)
    shadow = Image.new("RGBA", card.size, (0, 0, 0, 0))
    shadow.paste((0, 0, 0, 60), mask=card.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(6))
    img.alpha_composite(shadow, (int(x) + 3, int(y) + 6))
    img.alpha_composite(card, (int(x), int(y)))


def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if d.textlength(trial, font=font) <= width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def title_box(img, title, author):
    d = ImageDraw.Draw(img)
    box_w = W - 44
    size = 48
    while True:
        font = ImageFont.truetype(BOLD, size)
        lines = wrap(d, title.upper(), font, box_w - 50)
        if len(lines) <= 3 or size <= 30:
            break
        size -= 2
    afont = ImageFont.truetype(BOLD, 22)
    line_h = int(size * 1.08)
    box_h = 46 + line_h * len(lines) + 22 + 30
    top = H - 22 - box_h
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(overlay).rectangle([22, top, W - 22, H - 22], fill=(20, 16, 14, 215))
    img.alpha_composite(overlay)
    d = ImageDraw.Draw(img)
    y = top + 26
    for line in lines:
        d.text((W / 2, y), line, font=font, fill=(255, 255, 255), anchor="ma")
        y += line_h
    d.text((W / 2, y + 14), author.upper(), font=afont, fill=(255, 255, 255), anchor="ma")


def cover(book):
    style = STYLE[book["slug"]]
    rnd = random.Random(book["slug"])
    img = background(style)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dark = mix(rgb(style["bottom"]), (20, 16, 24), 0.55) + (255,)
    {"home": motif_home, "office": motif_office, "cups": motif_cups}[style["motif"]](ImageDraw.Draw(layer), dark)
    img.alpha_composite(layer)
    spots = [(40, 50), (330, 40), (160, 120), (390, 150), (30, 200), (300, 235), (120, 300), (380, 320)]
    for word, (x, y) in zip(style["words"], spots):
        if style["motif"] == "cups" and 210 < x + 60 < 390 and 300 < y < 420:
            y -= 40
        word_card(img, rnd, word, x + rnd.uniform(-10, 10), y + rnd.uniform(-8, 8))
    title_box(img, book["title"], book["author"])
    return img


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for book in data["books"]:
        cover(book).convert("RGB").save(OUT / f"{book['slug']}.webp", "WEBP", quality=82, method=6)
        print(book["slug"])


if __name__ == "__main__":
    main()
