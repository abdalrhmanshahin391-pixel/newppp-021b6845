"""Draws the Korean shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of the
French, Spanish, Armenian and Japanese story books (a picture filling the cover, a dark box near the
foot with the title in white and the author under it). The pictures are drawn here from simple shapes,
so every cover is original artwork with no outside source: the old tales and classics are drawn from
what their text says, not from any film, comic or printed edition. The drawing tools (the pen,
people, houses, skies, tiled roofs) are those of scripts/french-books and scripts/japanese-books; the
titles are set in Noto Sans KR (scripts/korean-books/fonts), because the other fonts have no Hangul.

Run from the repository root:  python3 scripts/korean-books/build_covers.py [slug ...]
Needs Pillow with WebP support.
"""

import importlib.util
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "korean-books" / "books.json"
OUT = ROOT / "public" / "book-covers"

_spec = importlib.util.spec_from_file_location(
    "japanese_covers", ROOT / "scripts" / "japanese-books" / "build_covers.py"
)
japanese = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(japanese)
french = japanese.french
french.german.BOLD = str(Path(__file__).resolve().parent / "fonts" / "NotoSansKR-Bold.ttf")
tilted, moon, umbrella, tiled_roof = japanese.tilted, japanese.moon, japanese.umbrella, japanese.tiled_roof
shoji, lantern, cat = japanese.shoji, japanese.lantern, japanese.cat

W, H, INK = french.W, french.H, french.INK
SKIN, HAIR = "#f0c9a4", "#231d22"


def scene(name):
    def keep(fn):
        french.SCENES["ko-" + name] = fn
        return fn
    return keep


def word(p, x, y, text, size, color):
    french.lettering(p, x, y, text, size, color)


# ---- things that come back in several pictures -------------------------------------------------


def head(p, x, y, s, hair=HAIR, skin=SKIN, bun=False, braid=False, ribbon="#d8412f"):
    """A round head with no face, seen from the front."""
    if braid:
        p.line([(x + 14 * s, y + 4 * s), (x + 27 * s, y + 46 * s), (x + 24 * s, y + 88 * s)], hair, 11 * s)
        p.poly([(x + 16 * s, y + 84 * s), (x + 33 * s, y + 84 * s), (x + 36 * s, y + 112 * s), (x + 14 * s, y + 112 * s)], ribbon)
    if bun:
        p.oval(x, y - 25 * s, 13 * s, 9 * s, hair)
    p.dot(x, y, 21 * s, skin)
    p.pie(x, y - 4 * s, 24 * s, 24 * s, 175, 365, hair)


def hanbok(p, x, base, s, top, skirt, tie="#d8412f", arms=(0, 0), **hair):
    """A woman in hanbok, 200 units tall at s=1: a short jacket over a wide bell of a skirt."""
    bell = [(x + k * (16 + 58 * (t / 10) ** 0.7) * s, base - (128 - 124 * t / 10) * s) for k in (-1,) for t in range(11)]
    bell += [(x + (16 + 58 * (t / 10) ** 0.7) * s, base - (128 - 124 * t / 10) * s) for t in range(10, -1, -1)]
    p.poly(bell, skirt)
    for k in (-0.55, -0.2, 0.2, 0.55):
        p.soft(lambda q, k=k: q.line([(x + k * 26 * s, base - 118 * s), (x + k * 118 * s, base - 8 * s)], "#000000", 2 * s), 40)
    for k, lift in zip((-1, 1), arms):
        hx, hy = x + k * (44 + lift * 0.1) * s, base - (100 + lift) * s
        mid = (x + k * 42 * s, base - (112 + lift * 0.4) * s)
        p.line([(x + k * 18 * s, base - 146 * s), mid, (hx, hy)], top, 20 * s)
        p.dot(hx, hy, 8 * s, SKIN)
    p.poly([(x - 28 * s, base - 158 * s), (x + 28 * s, base - 158 * s), (x + 31 * s, base - 120 * s), (x - 31 * s, base - 120 * s)], top)
    p.line([(x - 12 * s, base - 160 * s), (x + 5 * s, base - 134 * s), (x + 14 * s, base - 160 * s)], "#ffffff", 5 * s)
    p.line([(x + 5 * s, base - 134 * s), (x + 9 * s, base - 78 * s)], tie, 6 * s)
    p.line([(x + 5 * s, base - 134 * s), (x - 5 * s, base - 88 * s)], tie, 6 * s)
    p.box(x - 7 * s, base - 168 * s, x + 7 * s, base - 152 * s, SKIN)
    head(p, x, base - 182 * s, s, **hair)


def coat(p, x, base, s, c, dark, gat=True, arms=(0, 0), beard=None, hair=HAIR, sash=None):
    """A man in a long white coat, with the wide black horsehair hat of a gentleman."""
    p.poly([(x - 28 * s, base - 156 * s), (x + 28 * s, base - 156 * s), (x + 48 * s, base - 12 * s), (x - 48 * s, base - 12 * s)], c)
    for k in (-1, 1):
        p.box(x + k * 16 * s - 13 * s, base - 14 * s, x + k * 16 * s + 13 * s, base, INK, 5 * s)
    p.line([(x + 4 * s, base - 130 * s), (x + 10 * s, base - 14 * s)], dark, 3 * s)
    for k, lift in zip((-1, 1), arms):
        hx, hy = x + k * (50 + lift * 0.1) * s, base - (88 + lift) * s
        p.line([(x + k * 20 * s, base - 144 * s), (x + k * 44 * s, base - (108 + lift * 0.4) * s), (hx, hy)], c, 22 * s)
        p.dot(hx, hy, 8 * s, SKIN)
    p.line([(x - 13 * s, base - 158 * s), (x + 4 * s, base - 130 * s), (x + 14 * s, base - 158 * s)], dark, 4 * s)
    if sash:
        p.box(x - 36 * s, base - 108 * s, x + 36 * s, base - 98 * s, sash, 3 * s)
    p.box(x - 7 * s, base - 168 * s, x + 7 * s, base - 152 * s, SKIN)
    head(p, x, base - 182 * s, s, hair)
    if beard:
        p.poly([(x - 13 * s, base - 172 * s), (x + 13 * s, base - 172 * s), (x, base - 134 * s)], beard)
    if gat:
        p.oval(x, base - 196 * s, 56 * s, 10 * s, "#17151b")
        p.poly([(x - 22 * s, base - 198 * s), (x - 17 * s, base - 236 * s), (x + 17 * s, base - 236 * s), (x + 22 * s, base - 198 * s)], "#17151b")


def tiger(p, x, y, s, c="#ef9a35", mouth=True):
    """A tiger's head as in the old folk paintings: round, striped, more funny than fierce."""
    for k in (-1, 1):
        p.dot(x + k * 82 * s, y - 88 * s, 34 * s, c)
        p.dot(x + k * 82 * s, y - 88 * s, 18 * s, "#3a2a22")
    p.oval(x, y, 122 * s, 108 * s, c)
    for k in (-1, 1):
        p.oval(x + k * 40 * s, y + 44 * s, 52 * s, 40 * s, "#fff4df")
        for i, (dx, dy, ln) in enumerate(((112, -34, 46), (118, -4, 44), (108, 28, 36))):
            p.poly([(x + k * dx * s, y + (dy - 9) * s), (x + k * (dx + 6) * s, y + (dy + 6) * s), (x + k * (dx - ln) * s, y + (dy + 6) * s)], INK)
        p.oval(x + k * 44 * s, y - 22 * s, 27 * s, 25 * s, "#fffbe8")
        p.oval(x + k * 40 * s, y - 20 * s, 12 * s, 15 * s, INK)
        p.dot(x + k * 40 * s - 4 * s, y - 26 * s, 4 * s, "#ffffff")
        p.arc(x + k * 44 * s, y - 40 * s, 34 * s, 18 * s, 200, 340, INK, 7 * s)
        for j in (-10, 4, 18):
            p.line([(x + k * 62 * s, y + (46 + j * 0.4) * s), (x + k * 138 * s, y + (40 + j * 1.6) * s)], "#fff4df", 2.6 * s)
    for i, w in enumerate((44, 32, 18)):
        p.poly([(x - w * s, y - (96 - i * 17) * s), (x + w * s, y - (96 - i * 17) * s), (x, y - (84 - i * 17) * s)], INK)
    p.poly([(x - 19 * s, y + 12 * s), (x + 19 * s, y + 12 * s), (x, y + 32 * s)], "#c8474c")
    if mouth:
        p.pie(x, y + 52 * s, 44 * s, 34 * s, 0, 180, "#8e1f2b")
        p.pie(x, y + 66 * s, 22 * s, 18 * s, 0, 180, "#e87a7d")
        for k in (-1, 1):
            p.poly([(x + k * 34 * s, y + 52 * s), (x + k * 18 * s, y + 52 * s), (x + k * 26 * s, y + 74 * s)], "#ffffff")


def hanok(p, x0, x1, base, high, roof_h=70, wall="#f3e7cf", wood="#6b4226", roof="#3d434f", doors=2):
    """A house with paper doors under a tiled roof whose corners turn up."""
    p.box(x0, base - high, x1, base, wall)
    n = doors * 2 + 1
    w = (x1 - x0) / n
    for i in range(n + 1):
        p.box(x0 + i * w - 4, base - high, x0 + i * w + 4, base, wood)
    for i in range(1, n, 2):
        shoji(p, x0 + i * w + 6, base - high + 14, w - 12, high - 18, "#ffe7b0", wood, 3, 5)
    p.box(x0 - 8, base - 6, x1 + 8, base + 10, wood)
    tiled_roof(p, x0 - 8, x1 + 8, base - high, roof_h, roof, "#2a2e38")


def thatch(p, x0, x1, base, high, c="#c9a45c", dark="#a98343", wall="#d8b98a"):
    """A poor man's straw roof, round like a mushroom."""
    m = (x0 + x1) / 2
    p.box(x0, base - high, x1, base, wall)
    p.box(m - 20, base - high * 0.78, m + 20, base, "#ffdd95")
    for k in (-0.5, 0, 0.5):
        p.box(m + k * 40 - 1.5, base - high * 0.78, m + k * 40 + 1.5, base, "#6b4226")
    p.pie(m, base - high + 12, (x1 - x0) / 2 + 30, high * 0.95, 180, 360, c)
    for k in (0.32, 0.6, 0.86):
        p.arc(m, base - high + 12, ((x1 - x0) / 2 + 30) * k, high * 0.95 * k, 184, 356, dark, 2.5)


def persimmon(p, x, y, r, c="#ee7a1f"):  # fresh, on the tree
    p.oval(x, y, r, r * 0.9, c)
    p.soft(lambda q: q.oval(x - r * 0.35, y - r * 0.3, r * 0.35, r * 0.25, "#ffd19a"), 170, 3)
    for a in (20, 110, 200, 290):
        at = tilted(x, y - r * 0.72, a, r / 30)
        p.poly([at(0, -5), at(20, 0), at(0, 5)], "#5b7a35")


def steam(p, x, y, high, dxs=(-40, 0, 40), w=12, alpha=120):
    for k, dx in enumerate(dxs):
        pts = [(x + dx + 13 * math.sin(t / 3.1 + k), y - t * high / 20) for t in range(21)]
        p.soft(lambda q, pts=pts: q.line(pts, "#ffffff", w), alpha, 6)


# ---- A1 ----------------------------------------------------------------------------------------


@scene("tteokbokki")
def _(p, rnd):
    p.box(0, 0, W, H, "#c22d24")
    for i in range(14):
        a = i * 360 / 14
        at = tilted(300, 430, a)
        p.poly([at(0, 0), at(620, -62), at(620, 62)], "#d63a2c")
    word(p, 300, 86, "떡볶이", 92, "#fff1d6")
    p.oval(300, 520, 262, 166, "#2c2430")  # the pan
    p.oval(300, 510, 250, 152, "#8b1a12")
    p.oval(300, 508, 236, 140, "#e0301a")
    for r, n in ((190, 13), (112, 8), (30, 2)):
        for i in range(n):
            a = 360 / n * i + r
            x, y = 300 + r * math.cos(math.radians(a)), 508 + r * 0.56 * math.sin(math.radians(a))
            at = tilted(x, y, rnd.uniform(0, 180), 0.95)
            p.line([at(-34, 5), at(34, 5)], "#a81b10", 28)
            p.line([at(-34, 0), at(34, 0)], "#fff0e0", 25)
            p.soft(lambda q, at=at: q.line([at(-34, 6), at(34, 6)], "#f0482c", 13), 150, 3)
    for x, y in ((214, 470), (392, 545)):  # eggs
        p.oval(x, y, 40, 31, "#fffaf0")
        p.oval(x, y, 21, 17, "#f7a823")
    for _ in range(26):
        x, y = rnd.uniform(130, 470), rnd.uniform(430, 590)
        p.box(x, y, x + 12, y + 6, rnd.choice(["#4f9d48", "#7cc05a"]), 2)
    steam(p, 300, 380, 180, (-110, -30, 60, 130), 15)
    for k in (-1, 1):
        p.dot(300 + k * 66, 256, 14, "#e04a2c")
    p.oval(300, 250, 66, 62, "#ef5a3a")  # a very red face
    p.pie(300, 238, 72, 60, 180, 360, "#2b1d18")
    for k in (-1, 1):
        p.arc(300 + k * 26, 258, 12, 9, 190, 350, INK, 5)
        p.poly([(300 + k * 34, 268), (300 + k * 44, 292), (300 + k * 26, 288)], "#9fe0ff")
        p.dot(300 + k * 35, 285, 8, "#9fe0ff")
    p.oval(300, 288, 15, 17, "#7d1410")
    p.oval(300, 299, 10, 12, "#ff9a9a")


@scene("halmeoni-gimjang")
def _(p, rnd):
    p.sky("#a9cfe6", "#f1f2e6", 0.5)
    p.hill(330, 22, "#c8935a", 0.4)
    hanok(p, 90, 510, 420, 120, 86)
    p.box(0, 420, W, H, "#d9bd8c")
    for i, x in enumerate((60, 150, 450, 545)):  # the big jars
        y = 470 + (i % 2) * 16
        p.oval(x, y, 50, 56, "#6b3a22")
        p.soft(lambda q, x=x, y=y: q.oval(x - 18, y - 12, 9, 28, "#d99b6b"), 150, 4)
        p.oval(x, y - 50, 32, 10, "#4a2616")
        p.box(x - 32, y - 62, x + 32, y - 50, "#7d4629", 5)
    for row, (y, n, s) in enumerate(((560, 7, 0.82), (622, 6, 0.95), (690, 7, 1.0))):  # a hundred cabbages
        for i in range(n):
            x = 300 + (i - (n - 1) / 2) * 92 * s + (row % 2) * 8
            if row == 1 and i in (2, 3):
                continue
            p.oval(x, y, 44 * s, 46 * s, "#7fb04c")
            for k in (-1, 0, 1):
                p.oval(x + k * 17 * s, y + 5 * s, 19 * s, 41 * s, "#e9f2c9")
                p.line([(x + k * 17 * s, y - 24 * s), (x + k * 17 * s, y + 40 * s)], "#ffffff", 5 * s)
            p.oval(x, y - 32 * s, 38 * s, 16 * s, "#96c65c")
    p.person(300, 700, 1.3, SKIN, "#c0392b", "#3b4a6b", "#d9d9de", arms=(56, 56))  # grandmother
    p.dot(300, 428, 17, "#d9d9de")
    p.box(268, 520, 332, 596, "#fff3dc", 8)
    for k in (-1, 1):
        p.dot(300 + k * 66, 504, 17, "#e0301a")
    p.oval(300, 520, 40, 36, "#e8542f")  # a finished one
    for k in (-1, 0, 1):
        p.oval(300 + k * 14, 524, 13, 30, "#f6b08a")


@scene("jihacheol-2hoseon")
def _(p, rnd):
    p.box(0, 0, W, H, "#e9f4ee")
    for r, c in ((262, "#cfe8da"), (246, "#e9f4ee")):
        p.dot(300, 330, r, c)
    p.dot(300, 330, 200, "#dff1f8")
    p.poly([(112, 372), (190, 352), (290, 350), (390, 318), (490, 306), (490, 352), (390, 368), (290, 402), (190, 398), (112, 424)], "#4fa8d4")  # the river
    p.line([(120, 392), (190, 370), (290, 369), (390, 337), (482, 324)], "#a6dbf1", 7)
    p.arc(300, 330, 216, 216, 0, 360, "#23a455", 38)  # line 2 is a ring
    for a in range(0, 360, 30):
        x, y = 300 + 197 * math.cos(math.radians(a)), 330 + 197 * math.sin(math.radians(a))
        p.dot(x, y, 13, "#ffffff")
        p.dot(x, y, 7, "#23a455")
    for x, h, c in ((216, 74, "#8a9bb5"), (246, 104, "#73869f"), (284, 60, "#9fb0c6"), (318, 124, "#6b7e99"), (352, 82, "#8a9bb5")):
        p.box(x, 300 - h, x + 28, 306, c, 2)
        for yy in range(int(300 - h) + 10, 296, 17):
            p.box(x + 5, yy, x + 11, yy + 8, "#ffe9a8")
            p.box(x + 16, yy, x + 22, yy + 8, "#ffe9a8")
    p.box(40, 470, 560, 690, "#f5f7f8", 30)  # the train, from the side
    p.box(40, 610, 560, 640, "#23a455")
    p.box(40, 486, 560, 500, "#23a455")
    for i, x in enumerate((66, 232, 398)):
        p.box(x, 516, x + 136, 600, "#7fc4e4", 10)
        p.soft(lambda q, x=x: q.poly([(x + 18, 600), (x + 58, 516), (x + 78, 516), (x + 38, 600)], "#ffffff"), 90)
    for x, hair, cap in ((276, "#3a2318", None), (330, "#dfe1e6", INK)):  # the sleeper and the old man
        p.box(x - 27, 566, x + 27, 600, "#d8643f" if cap is None else "#56657e", 12)
        p.dot(x, 550, 21, SKIN)
        p.pie(x, 546, 24, 24, 175, 365, cap or hair)
        if cap:
            p.box(x - 30, 543, x + 30, 550, cap, 3)
    for i, z in enumerate((14, 19, 25)):
        word(p, 258 - i * 13, 534 - i * 15, "z", z, "#1d5f86")
    for x in (120, 200, 400, 480):
        p.dot(x, 692, 22, INK)
        p.dot(x, 692, 9, "#aab4bd")
    p.box(0, 712, W, H, "#7f8a92")


@scene("cheotnun-bungeoppang")
def _(p, rnd):
    p.sky("#33406f", "#a9b4d3", 0.6)
    for x, w, h in ((-10, 120, 300), (100, 90, 220), (430, 100, 260), (520, 100, 340)):
        p.box(x, 460 - h, x + w, 470, "#2b355c")
        for r in range(int(h / 42)):
            for k in range(3):
                if rnd.random() < 0.6:
                    p.box(x + 14 + k * 32, 476 - h + r * 42, x + 30 + k * 32, 496 - h + r * 42, "#ffd98a", 2)
    p.box(0, 460, W, H, "#dfe6f1")
    p.glow(300, 330, 220, "#ffd07a", 190)
    p.box(120, 250, 480, 470, "#c8622f", 8)  # the cart
    p.box(136, 262, 464, 376, "#ffe9b8")
    p.box(110, 376, 490, 396, "#8c3f1c", 4)
    for i in range(8):
        p.poly([(100 + i * 50, 200), (150 + i * 50, 200), (146 + i * 50 + (i - 3.5) * 3, 262), (104 + i * 50 + (i - 3.5) * 3, 262)],
               "#e8472f" if i % 2 else "#fff6e4")
    p.box(136, 408, 464, 460, "#fff6e4", 6)
    word(p, 300, 434, "붕어빵", 40, "#c22d24")
    p.dot(206, 300, 23, SKIN)
    p.pie(206, 296, 26, 26, 175, 365, "#3a3f52")
    p.box(174, 322, 238, 376, "#3f6b8f", 14)
    steam(p, 340, 366, 110, (-30, 10, 50), 10)
    at = tilted(318, 590, -7, 1.35)  # the fish-shaped bread
    body = [at(-128 + 210 * i / 20, -62 * math.sin(math.pi * (i / 20) ** 0.8)) for i in range(21)]
    under = [at(-128 + 210 * i / 20, 58 * math.sin(math.pi * (i / 20) ** 0.8)) for i in range(20, -1, -1)]
    p.poly([at(66, 0), at(140, -52), at(126, 0), at(140, 50)], "#b9651f")
    p.poly(body + under, "#d98a35")
    p.poly([at(-20, -62), at(26, -80), at(40, -46)], "#b9651f")
    for i in range(4):
        for j in range(3):
            c = at(-22 + i * 27, -26 + j * 25)
            p.arc(c[0], c[1], 17, 17, 100, 260, "#a85718", 4)
    p.line([at(-62, -48), at(-50, 0), at(-62, 46)], "#a85718", 5)
    c = at(-90, -14)
    p.dot(c[0], c[1], 11, "#fff1d2")
    p.dot(c[0], c[1], 6, INK)
    p.line([at(-124, 14), at(-104, 18)], "#a85718", 5)
    p.soft(lambda q: q.line([at(-60, -40), at(30, -42)], "#ffe0a8", 9), 130, 5)
    p.snow(rnd, 190, 720)


@scene("jeju-dolhareubang")
def _(p, rnd):
    p.sky("#59b9e6", "#e6f6f8", 0.55)
    p.cloud(120, 90, 0.9)
    p.cloud(470, 60, 0.6)
    p.poly([(-20, 380), (150, 270), (238, 214), (266, 226), (318, 224), (344, 212), (440, 276), (620, 380)], "#7fae9a")  # Hallasan
    p.sea(rnd, 372, "#2f97bd", "#dff5fb", 40)
    p.hill(470, 10, "#f4cf3c", 0.5)  # rape flowers
    for _ in range(420):
        x, y = rnd.uniform(0, W), rnd.uniform(478, 720)
        p.dot(x, y, rnd.uniform(3, 6), rnd.choice(["#ffe36b", "#f6c51f", "#ffd93b", "#8fae3a"]))
    for x in range(-10, 620, 46):  # a wall of black stones
        for j in range(2):
            p.oval(x + j * 22, 706 - j * 26, 29, 19, rnd.choice(["#4a4b52", "#5a5b63", "#3f4047"]))
    st, dk, lt = "#7b7d82", "#5a5c62", "#96989d"
    p.box(196, 440, 404, 728, st, 46)  # the stone grandfather
    p.box(208, 236, 392, 470, st, 60)
    p.soft(lambda q: q.box(340, 250, 398, 726, "#2c2d33", 40), 70, 16)
    for _ in range(170):
        x, y = rnd.uniform(212, 390), rnd.uniform(250, 720)
        p.dot(x, y, rnd.uniform(2, 5), rnd.choice([dk, lt, "#6a6c72"]))
    for k in (-1, 1):
        p.oval(300 + k * 42, 320, 34, 31, dk)
        p.oval(300 + k * 42, 318, 25, 23, lt)
        p.dot(300 + k * 38, 319, 9, "#3b3c42")
    p.poly([(284, 322), (316, 322), (330, 386), (270, 386)], dk)
    p.poly([(288, 318), (312, 318), (322, 378), (278, 378)], lt)
    p.arc(300, 398, 38, 24, 20, 160, "#45464c", 9)
    p.line([(212, 520), (250, 560), (330, 556)], dk, 30)
    p.line([(212, 516), (250, 554), (326, 550)], lt, 22)
    p.line([(392, 590), (350, 632), (270, 628)], dk, 30)
    p.line([(392, 586), (350, 626), (274, 622)], lt, 22)
    p.oval(300, 246, 128, 24, "#e3ab1f")  # the yellow hat
    p.pie(300, 244, 74, 82, 180, 360, "#ffd23a")
    p.box(226, 222, 374, 240, "#d8412f")
    p.dot(262, 226, 15, "#ffffff")
    p.dot(262, 226, 6, "#f6a21f")
    p.dot(296, 536, 22, "#f58a1f")  # a tangerine in the hand
    p.poly([(296, 516), (314, 504), (308, 520)], "#4f9d48")
    p.person(486, 700, 0.86, SKIN, "#e8506e", "#3f78b5", "#2b1d18", long_hair=True, skirt=True, arms=(20, 92))


@scene("cheot-pyeonji")
def _(p, rnd):
    p.box(0, 0, W, H, "#f2d9a8")
    p.box(0, 0, W, 470, "#e9c98f")
    for x in range(0, W, 60):
        p.box(x, 0, x + 2, 470, "#dfba79")
    p.box(60, 40, 250, 240, "#6b4226", 6)  # a window over the harbour
    p.box(72, 52, 238, 228, "#8fd0ea")
    p.box(72, 160, 238, 228, "#2f86b5")
    p.poly([(118, 166), (196, 166), (182, 184), (130, 184)], "#d8412f")
    p.line([(156, 166), (156, 118)], INK, 3)
    p.poly([(160, 120), (190, 156), (160, 156)], "#ffffff")
    p.box(150, 52, 160, 228, "#6b4226")
    p.box(0, 470, W, H, "#a8703f")
    p.box(0, 462, W, 484, "#c08a55")
    at = tilted(320, 420, -6)
    p.poly([at(-172, -210), at(172, -210), at(172, 236), at(-172, 236)], "#c99f62")
    p.poly([at(-180, -216), at(164, -216), at(164, 228), at(-180, 228)], "#fffdf4")
    for i in range(6):
        p.line([at(-154, -118 + i * 62), at(138, -118 + i * 62)], "#c9d9e8", 2)
    for i, (ch, wrong) in enumerate((("밥", False), ("방", True), ("국", False), ("곰", True))):
        x, y = at(-92 + (i % 2) * 168, -106 + (i // 2) * 158)
        word(p, x, y, ch, 108, "#c22d24" if wrong else "#23305a")
        if wrong:
            p.arc(x, y + 4, 70, 66, 0, 360, "#e8506e", 6)
    x, y = at(-92, 178)
    p.oval(x, y, 40, 34, "#8a5a36")  # the bear nobody asked for
    for k in (-1, 1):
        p.dot(x + k * 30, y - 28, 14, "#8a5a36")
        p.dot(x + k * 30, y - 28, 7, "#d9a273")
        p.dot(x + k * 14, y - 8, 5, INK)
    p.oval(x, y + 10, 16, 12, "#e8c9a0")
    p.dot(x, y + 5, 6, INK)
    p.line([(560, 700), (452, 566)], "#f3b23b", 22)  # the pencil
    p.poly([(462, 556), (442, 572), (424, 534)], "#f4d9b0")
    p.poly([(434, 552), (442, 546), (424, 534)], INK)
    p.oval(108, 664, 84, 34, "#ffffff")  # a bowl of soup
    p.pie(108, 640, 78, 74, 0, 180, "#4b7f9e")
    p.oval(108, 640, 78, 22, "#dfeef5")
    p.oval(108, 642, 66, 16, "#c9d18a")
    for dx in (-30, 4, 32):
        p.oval(108 + dx, 642, 11, 5, "#4f7d3a")
    steam(p, 108, 620, 120, (-26, 14), 10)


@scene("gangaji-dubu")
def _(p, rnd):
    p.box(0, 0, W, H, "#fbe3b5")
    for i in range(10):  # the stall's awning
        x = i * 60
        p.poly([(x, 0), (x + 60, 0), (x + 60, 130), (x, 130)], "#3f9a6b" if i % 2 else "#fff9ea")
        p.pie(x + 30, 130, 30, 26, 0, 180, "#3f9a6b" if i % 2 else "#fff9ea")
    p.box(150, 176, 450, 256, "#7a4a2a", 10)
    p.box(158, 184, 442, 248, "#fff4d8", 7)
    word(p, 300, 215, "두 부", 52, "#5b3420")
    p.box(0, 380, W, 560, "#9b6236")
    p.box(-10, 366, W + 10, 396, "#c08a55", 4)
    for i in range(6):  # blocks of tofu on the counter
        x = 24 + i * 96
        for j in range(2 if i not in (2, 3) else 1):
            y = 366 - j * 46
            p.poly([(x, y - 44), (x + 12, y - 58), (x + 88, y - 58), (x + 76, y - 44)], "#ffffff")
            p.box(x, y - 44, x + 76, y, "#f7f1e2", 5)
            p.poly([(x + 76, y - 44), (x + 88, y - 58), (x + 88, y - 12), (x + 76, y)], "#e2d8c0")
    p.box(0, 560, W, H, "#d9b27c")
    p.soft(lambda q: q.oval(300, 700, 200, 22, "#6b4226"), 120, 8)
    d = "#fdfcf6"
    p.line([(438, 640), (486, 600), (482, 560)], d, 26)  # the dog, nearly as square as his name
    p.box(176, 530, 440, 690, d, 54)
    for x in (206, 262, 352, 408):
        p.box(x - 21, 650, x + 21, 706, d, 14)
    p.box(180, 396, 420, 612, d, 52)
    p.soft(lambda q: q.box(196, 560, 408, 616, "#c9bfa6", 30), 90, 12)
    for k in (-1, 1):
        p.poly([(300 + k * 118, 414), (300 + k * 88, 402), (300 + k * 150, 508), (300 + k * 158, 470)], "#e6dcc6")
        p.dot(300 + k * 48, 486, 13, INK)
        p.dot(300 + k * 45, 481, 4, "#ffffff")
        p.oval(300 + k * 78, 522, 18, 11, "#f7b9b0")
    p.oval(300, 520, 19, 14, INK)
    p.arc(284, 536, 17, 15, 10, 170, INK, 5)
    p.arc(316, 536, 17, 15, 10, 170, INK, 5)
    p.box(230, 612, 370, 628, "#d8412f", 8)
    p.dot(300, 636, 13, "#f3b23b")
    p.box(258, 550, 344, 602, "#b9ab8b", 7)  # the evidence
    p.box(260, 552, 336, 598, "#ffffff", 6)
    p.box(254, 546, 292, 562, d, 7)
    for x, y in ((96, 690), (128, 704), (476, 700), (516, 684)):
        p.box(x - 11, y - 8, x + 11, y + 8, "#fffdf4", 3)


@scene("chuseok-boreumdal")
def _(p, rnd):
    p.sky("#111b46", "#46508a", 0.75)
    p.stars(rnd, 110, 420)
    p.glow(300, 236, 215, "#ffe6a0", 120)
    p.dot(300, 236, 158, "#ffeeb0")
    p.soft(lambda q: (q.oval(250, 200, 36, 24, "#e8cf86"), q.oval(352, 268, 44, 28, "#e8cf86"), q.oval(290, 306, 24, 14, "#e8cf86")), 120, 6)
    p.hill(440, 26, "#26305e", 0.4)
    p.hill(486, 14, "#1c2449", 2.1)
    hanok(p, 352, 566, 560, 82, 64)
    p.glow(460, 520, 90, "#ffca70", 110)
    p.box(0, 556, W, H, "#2c335c")
    p.hill(566, 6, "#343d6b", 0.8)
    hanbok(p, 160, 700, 1.16, "#ffd23a", "#ee6f9b", braid=True, arms=(38, 38))
    p.dot(160, 551, 9, SKIN)
    p.oval(396, 690, 156, 34, "#8a4a26")  # three moon cakes on a tray
    p.oval(396, 680, 150, 30, "#b5673a")
    for x, r, c in ((324, 50, "#fff7ea"), (408, 40, "#f7c6d3"), (474, 30, "#cfe3a6")):
        p.oval(x, 680 - r * 0.62, r, r * 0.8, c)
        p.soft(lambda q, x=x, r=r: q.oval(x - r * 0.3, 680 - r, r * 0.4, r * 0.24, "#ffffff"), 170, 4)
    for a, s in ((-30, 1.0), (10, 0.9), (40, 1.0)):
        at = tilted(520, 700, a - 90, s)
        p.line([at(0, 0), at(60, 0)], "#5b8f4a", 4)
        for t in range(12, 62, 10):
            p.line([at(t, 0), at(t + 9, -13)], "#5b8f4a", 3)
            p.line([at(t, 0), at(t + 9, 13)], "#5b8f4a", 3)


# ---- A2 ----------------------------------------------------------------------------------------


@scene("902ho-taekbae")
def _(p, rnd):
    p.sky("#1a2350", "#5a5f97", 0.7)
    p.stars(rnd, 90, 260)
    for x, w, h in ((-20, 90, 260), (80, 70, 190), (522, 100, 300)):
        p.box(x, 560 - h, x + w, 600, "#262f5d")
        for r in range(int(h / 34)):
            for k in range(3):
                if rnd.random() < 0.45:
                    p.box(x + 10 + k * 24, 572 - h + r * 34, x + 22 + k * 24, 588 - h + r * 34, "#ffdf95", 1)
    p.box(130, 270, 470, H, "#d8cbb4")  # the building, eight floors of it
    p.soft(lambda q: q.box(400, 270, 470, H, "#4b4a63"), 60)
    for f in range(4):
        y = 340 + f * 82
        p.box(130, y + 56, 470, y + 62, "#b7a88d")
        for k in range(4):
            lit = rnd.random() < 0.4
            p.box(156 + k * 78, y, 206 + k * 78, y + 42, "#ffe09a" if lit else "#6d7a99", 3)
            p.box(179 + k * 78, y, 183 + k * 78, y + 42, "#b7a88d")
        word(p, 494, y + 22, str(8 - f), 24, "#cfd3ee")
    word(p, 494, 246, "9?", 40, "#ffe27a")
    p.box(118, 258, 482, 282, "#b7a88d", 4)
    p.glow(300, 200, 170, "#ffe9a0", 170)
    p.box(330, 160, 440, 258, "#e98a4a", 4)  # the room that is not there
    p.box(318, 146, 452, 164, "#8f4a25", 4)
    p.box(352, 184, 384, 258, "#6b3b22", 3)
    p.box(396, 190, 424, 220, "#fff1b8", 2)
    word(p, 368, 176, "902", 19, "#fff6e0")
    for x in range(146, 326, 26):  # the garden
        hgt = rnd.uniform(34, 76)
        p.line([(x, 258), (x, 258 - hgt)], "#4c8a42", 5)
        for j in range(3):
            y = 258 - hgt * (0.35 + j * 0.3)
            p.oval(x - 10, y, 11, 6, "#69ab55")
            p.oval(x + 10, y - 5, 11, 6, "#69ab55")
        p.dot(x + rnd.uniform(-8, 8), 258 - hgt * 0.7, 8, rnd.choice(["#e23b2e", "#e23b2e", "#ffd23a", "#ffffff"]))
    for i in range(9):
        x = 140 + i * 42
        y = 118 + 14 * math.sin(i / 8 * math.pi)
        p.glow(x, y + 6, 14, "#ffe9a0", 200)
        p.dot(x, y + 6, 5, "#fff8d8")
    p.line([(130 + i * 42.5, 116 + 14 * math.sin(i / 8 * math.pi)) for i in range(9)], "#2a2f4d", 2)
    p.poly([(176, 596), (424, 596), (424, 728), (176, 728)], "#c08a4f")  # the parcel
    p.poly([(176, 596), (206, 566), (454, 566), (424, 596)], "#d9a768")
    p.poly([(424, 596), (454, 566), (454, 700), (424, 728)], "#9c6c39")
    p.box(286, 596, 314, 728, "#e9d3a4")
    p.poly([(286, 596), (314, 566), (344, 566), (314, 596)], "#f3e2bd")
    p.box(196, 628, 276, 690, "#fffdf4", 3)
    word(p, 236, 650, "902호", 23, INK)
    for i in range(10):
        p.box(206 + i * 6.4, 668, 206 + i * 6.4 + rnd.uniform(1.4, 4), 684, INK)


@scene("haenyeo-halmeoni")
def _(p, rnd):
    p.sky("#ffd9a0", "#fff2d4", 0.25)
    p.dot(470, 90, 44, "#fff8dc")
    p.poly([(-20, 170), (90, 124), (150, 110), (220, 126), (330, 170)], "#9ab7a6")
    p.box(0, 166, W, H, "#1f8fb4")
    for y in range(166, H, 6):
        t = min(1, (y - 166) / 594)
        p.box(0, y, W, y + 7, "#%02x%02x%02x" % (int(47 - 37 * t), int(164 - 112 * t), int(196 - 90 * t)))
    for i in range(5):  # light falling through the water
        x = 60 + i * 120
        p.soft(lambda q, x=x: q.poly([(x, 170), (x + 50, 170), (x + 150, 700), (x + 20, 700)], "#dff8ff"), 26, 8)
    p.line([(x, 168 + 5 * math.sin(x / 22)) for x in range(-10, 620, 8)], "#e8fbff", 6)
    p.dot(140, 158, 38, "#f28a2e")  # her orange float
    p.arc(140, 158, 38, 38, 90, 270, "#d96f1b", 6)
    p.pie(140, 178, 34, 34, 0, 180, "#cfa65a")
    p.line([(140, 208), (170, 300), (220, 372)], "#e9d9a8", 3)
    a = tilted(262, 420, 34, 1.28)  # the diver, head down
    p.line([a(-76, 4), a(-140, -14)], "#23252e", 24)
    p.line([a(-76, 16), a(-138, 28)], "#23252e", 24)
    p.poly([a(-130, -26), a(-190, -46), a(-184, -8), a(-136, -2)], "#e5542f")
    p.poly([a(-128, 18), a(-190, 24), a(-180, 58), a(-130, 40)], "#e5542f")
    p.line([a(-70, 8), a(20, 8)], "#2f313c", 60)
    p.line([a(8, 24), a(70, 62)], "#2f313c", 19)
    x, y = a(74, 64)
    p.dot(x, y, 12, SKIN)
    p.line([a(14, -4), a(78, -8)], "#2f313c", 19)
    x, y = a(84, -8)
    p.dot(x, y, 12, SKIN)
    x, y = a(56, 14)
    p.dot(x, y, 34, "#23252e")
    x, y = a(66, 20)
    p.dot(x, y, 25, SKIN)
    p.poly([a(52, 2), a(84, 2), a(88, 24), a(56, 26)], "#2b7f9e")
    p.poly([a(57, 6), a(80, 6), a(83, 20), a(60, 22)], "#bfeaf5")
    for i in range(9):
        p.arc(300 - i * 9 + rnd.uniform(-8, 8), 400 - i * 24, 5 + i * 0.8, 5 + i * 0.8, 0, 360, "#e8fbff", 2)
    # The mother dolphin, and the young one.
    for (cx, cy, s, c) in ((452, 300, 1.05, "#7f98a8"), (380, 560, 0.62, "#9db4c1")):
        d = tilted(cx, cy, 24, s)
        p.poly([d(-120, 0), d(-80, -32), d(-10, -46), d(60, -34), d(98, -4), d(128, 2), d(126, 14), d(92, 16), d(40, 28), d(-40, 22)], c)
        p.poly([d(-14, -42), d(8, -82), d(34, -38)], c)
        p.poly([d(-108, 2), d(-166, -30), d(-148, 4), d(-164, 40)], c)
        p.poly([d(26, 22), d(2, 60), d(50, 26)], c)
        p.poly([d(-40, 18), d(40, 24), d(92, 14), d(110, 12), d(40, 12)], "#dfe9ee")
        x, y = d(84, -2)
        p.dot(x, y, 5 * s, INK)
    for x in range(-10, 620, 34):  # weed
        hgt = rnd.uniform(50, 130)
        pts = [(x + 11 * math.sin(t / 2.2 + x), 740 - hgt * t / 10) for t in range(11)]
        p.line(pts, rnd.choice(["#1e5a4a", "#2f7a4f", "#7a4a2f"]), 11)


@scene("dokkaebi-sijang")
def _(p, rnd):
    p.sky("#120f2e", "#3a2a63", 0.8)
    p.rain(rnd, 70, "#9fb0ff", 560, 70)
    for x0, x1, k in ((-40, 190, 1), (410, 640, -1)):  # stalls on both sides
        p.box(x0, 300, x1, 620, "#4a2e4f")
        p.box(x0, 470, x1, 500, "#8a5a3c")
        for i in range(5):
            w = (x1 - x0) / 5
            p.poly([(x0 + i * w, 240), (x0 + (i + 1) * w, 240), (x0 + (i + 1) * w, 304), (x0 + (i + 0.5) * w, 322), (x0 + i * w, 304)],
                   "#6d3fa0" if i % 2 else "#e0a13a")
        for i in range(6):
            x = x0 + 24 + i * 38
            c = rnd.choice(["#7ff0ff", "#ffe27a", "#ff8fb0", "#9dff9a"])
            p.glow(x, 446, 22, c, 150)
            p.box(x - 11, 432, x + 11, 470, c, 6)
            p.box(x - 5, 422, x + 5, 434, "#d9a768", 2)
    p.poly([(190, 520), (410, 520), (640, 740), (-40, 740)], "#2c2148")
    p.soft(lambda q: q.poly([(230, 520), (370, 520), (520, 740), (80, 740)], "#59d0ff"), 50, 20)
    for x, y, s in ((80, 120, 1.0), (190, 66, 0.8), (300, 116, 1.1), (420, 60, 0.8), (520, 130, 1.0), (240, 200, 0.6), (372, 196, 0.6)):
        p.glow(x, y, 48 * s, "#4fd2ff", 170)  # blue fire
        p.poly([(x - 15 * s, y + 8 * s), (x - 8 * s, y - 16 * s), (x, y - 36 * s), (x + 9 * s, y - 14 * s), (x + 15 * s, y + 8 * s)], "#7fe6ff")
        p.dot(x, y + 7 * s, 15 * s, "#7fe6ff")
        p.dot(x, y + 9 * s, 8 * s, "#ffffff")
    g = "#5fb27a"  # Kkaebi, with gum all over the horn
    p.line([(250, 690), (250, 640)], g, 32)
    p.line([(330, 690), (330, 640)], g, 32)
    p.oval(290, 570, 92, 92, "#d8412f")
    p.poly([(276, 480), (304, 480), (304, 664), (276, 664)], g)
    p.line([(212, 540), (150, 500), (132, 440)], g, 28)
    p.line([(368, 540), (420, 560), (440, 610)], g, 28)
    p.line([(132, 452), (104, 318)], "#7a4a2a", 30)
    p.line([(108, 340), (98, 296)], "#8f5a34", 52)
    for x, y in ((80, 300), (120, 292), (90, 336), (126, 330), (102, 268)):
        p.poly([(x - 7, y + 5), (x + 7, y + 5), (x + (x - 104) * 0.35, y - 9)], "#e9d3a4")
    p.oval(290, 410, 104, 90, g)
    for k in (-1, 1):
        p.oval(290 + k * 104, 414, 20, 26, g)
        p.oval(290 + k * 38, 396, 22, 24, "#fffbe8")
        p.oval(290 + k * 34, 400, 10, 13, INK)
        p.arc(290 + k * 40, 372, 28, 14, 200, 340, "#2c4a38", 8)
        p.dot(290 + k * 66, 434, 13, "#f0908a")
    p.oval(290, 424, 15, 11, "#4a9563")
    p.pie(290, 440, 50, 38, 0, 180, "#6b1d2b")
    p.box(268, 440, 284, 453, "#ffffff", 2)
    p.poly([(270, 330), (310, 330), (290, 256)], "#f0dba6")
    p.soft(lambda q: q.dot(350, 268, 58, "#ff8fc4"), 215)
    p.soft(lambda q: q.oval(332, 246, 15, 11, "#ffffff"), 190, 3)
    p.line([(292, 262), (304, 276)], "#ff8fc4", 14)
    p.glow(450, 640, 72, "#ffe27a", 210)  # the jar of laughter
    p.soft(lambda q: q.box(414, 596, 486, 690, "#fff3b0", 16), 225)
    p.box(426, 580, 474, 600, "#b9813f", 4)
    p.arc(450, 642, 20, 16, 10, 170, "#b9813f", 5)
    p.dot(438, 632, 4, "#b9813f")
    p.dot(462, 632, 4, "#b9813f")


@scene("busan-gicha")
def _(p, rnd):
    p.box(0, 0, W, H, "#d9d3c5")
    p.box(0, 0, W, 60, "#c9c1af")
    p.box(38, 70, 562, 450, "#a59c88", 40)  # the window
    p.box(52, 84, 548, 436, "#8fd0ec", 30)
    p.cloud(420, 130, 0.7)
    p.box(52, 250, 548, 400, "#2f8bb8", 0)
    for _ in range(26):
        x, y = rnd.uniform(60, 490), rnd.uniform(258, 356)
        p.soft(lambda q, x=x, y=y: q.line([(x, y), (x + 40, y)], "#e8fbff", 2), 120)
    p.poly([(52, 262), (120, 226), (180, 238), (250, 206), (330, 256), (330, 266), (52, 280)], "#4c8a63")
    for x, h in ((90, 40), (112, 60), (134, 34), (160, 52), (186, 40)):
        p.box(x, 250 - h, x + 17, 256, "#eef2f4")
    p.line([(330, 250), (548, 238)], "#e9edf0", 6)  # the long bridge
    for x in (390, 480):
        p.line([(x, 268), (x, 190)], "#e9edf0", 7)
        for k in (-60, -34, 34, 60):
            p.line([(x, 192), (x + k, 246)], "#e9edf0", 2)
    p.poly([(52, 372), (180, 350), (330, 366), (548, 348), (548, 420), (520, 436), (80, 436), (52, 420)], "#ecd9a6")
    for x, y in ((250, 150), (300, 176), (214, 190), (350, 120)):
        p.arc(x - 11, y, 11, 8, 190, 360, "#ffffff", 4)
        p.arc(x + 11, y, 11, 8, 180, 350, "#ffffff", 4)
    p.box(0, 470, W, H, "#7a8aa3")
    p.box(-30, 440, 250, H + 60, "#3f5f86", 40)
    p.box(350, 440, 630, H + 60, "#3f5f86", 40)
    p.box(60, 392, 190, 470, "#f4f1e8", 20)
    p.box(410, 392, 540, 470, "#f4f1e8", 20)
    p.box(60, 520, 246, H + 60, "#d62f3a", 46)  # grandmother in her red coat
    p.dot(152, 470, 52, SKIN)
    p.pie(152, 460, 60, 60, 172, 368, "#dcdce2")
    p.dot(152, 392, 24, "#dcdce2")
    p.box(132, 508, 172, 536, "#fff3dc", 8)
    p.box(402, 430, 514, 590, "#3a2318", 40)  # Rina
    p.box(376, 536, 546, H + 60, "#4f9d86", 42)
    p.box(444, 512, 472, 546, "#d9a273", 6)
    p.dot(458, 478, 48, "#d9a273")
    p.pie(458, 466, 56, 56, 172, 368, "#3a2318")
    p.line([(100, 580), (150, 650), (200, 646)], "#b8232e", 38)
    p.box(166, 560, 330, 690, "#c9c3b4", 8)  # the white box and the camera in it
    p.box(160, 552, 324, 684, "#fffdf6", 8)
    p.box(186, 588, 300, 660, "#26272d", 9)
    p.box(200, 574, 236, 592, "#26272d", 4)
    p.box(186, 604, 300, 612, "#8a8d96")
    p.dot(246, 630, 29, "#8a8d96")
    p.dot(246, 630, 23, "#3f434d")
    p.dot(246, 630, 13, "#6fa8c9")
    p.dot(240, 624, 4, "#ffffff")
    p.dot(284, 597, 5, "#ffd23a")
    p.dot(204, 648, 15, SKIN)
    p.line([(400, 600), (366, 650), (350, 650)], "#43887a", 32)
    p.oval(344, 634, 23, 29, "#fff4e2")  # a boiled egg
    p.dot(356, 654, 14, "#d9a273")


@scene("halabeoji-huin-tti")
def _(p, rnd):
    p.box(0, 0, W, 520, "#f3ead6")
    p.box(0, 0, W, 34, "#b98a55")
    p.box(40, 70, 330, 200, "#ffffff", 4)
    word(p, 185, 136, "태권도", 74, "#1f3f7f")
    p.box(400, 70, 560, 250, "#7a5a3c", 6)  # the window and who looks in
    p.box(410, 80, 550, 240, "#a9cfe6", 3)
    p.dot(480, 196, 27, SKIN)
    p.pie(480, 190, 31, 31, 172, 368, "#2b1d18")
    p.box(450, 220, 510, 240, "#f3b23b", 6)
    for k in (-1, 1):
        p.oval(480 + k * 45, 216, 11, 14, SKIN)
    p.box(476, 80, 484, 160, "#7a5a3c")
    for i in range(7):
        for j in range(7):
            y0, y1 = 500 + j * 62, 500 + (j + 1) * 62
            p.box(-30 + i * 96, y0, 66 + i * 96, y1, "#2f6fb0" if (i + j) % 2 else "#d8412f")
    p.soft(lambda q: q.oval(230, 716, 130, 14, "#1a1a2a"), 110, 6)
    w = "#ffffff"
    p.line([(236, 560), (222, 706)], "#e6e2d8", 50)  # the standing leg
    p.line([(236, 560), (222, 704)], w, 44)
    p.oval(214, 712, 26, 11, SKIN)
    p.line([(250, 548), (372, 470), (470, 372)], "#e6e2d8", 48)  # the kick
    p.line([(250, 546), (372, 468), (468, 372)], w, 42)
    at = tilted(486, 352, -52)
    p.poly([at(-14, -12), at(38, -16), at(42, 4), at(-14, 14)], SKIN)
    p.poly([(182, 384), (268, 376), (292, 560), (186, 574)], w)
    p.line([(204, 380), (246, 444), (252, 378)], "#d8d3c6", 6)
    p.line([(266, 402), (328, 420), (336, 372)], "#e6e2d8", 30)
    p.line([(266, 400), (328, 418), (336, 372)], w, 25)
    p.dot(338, 358, 16, SKIN)
    p.line([(190, 404), (142, 452), (166, 500)], "#e6e2d8", 30)
    p.line([(190, 402), (142, 450), (166, 498)], w, 25)
    p.dot(170, 506, 16, SKIN)
    p.line([(186, 500), (286, 490)], "#c9c2b0", 17)
    p.line([(186, 499), (286, 489)], "#fbfaf5", 12)
    p.line([(232, 496), (214, 548)], "#fbfaf5", 11)
    p.line([(232, 496), (252, 552)], "#ded8c8", 11)
    p.dot(220, 330, 46, SKIN)
    p.pie(220, 318, 52, 48, 165, 375, "#f1f1f4")
    for k, x in ((-1, 206), (1, 240)):
        p.line([(x - 9, 322), (x + 9, 320)], "#f1f1f4", 7)
        p.arc(x, 338, 8, 6, 190, 350, INK, 4)
    p.arc(224, 350, 15, 11, 10, 170, "#a8453a", 5)
    bx = tilted(520, 316, 14)  # the board gives way
    p.poly([bx(-70, -52), bx(-6, -60), bx(-18, -20), bx(2, 0), bx(-14, 58), bx(-70, 52)], "#d9a768")
    p.poly([bx(14, -56), bx(74, -48), bx(70, 56), bx(10, 60), bx(22, 6), bx(4, -16)], "#c9935a")
    for a in range(0, 360, 40):
        s = tilted(516, 320, a)
        p.line([s(92, 0), s(116, 0)], "#f3b23b", 7)


@scene("hae-wa-dal")
def _(p, rnd):
    p.box(0, 0, 300, H, "#f7b75a")
    p.box(300, 0, W, H, "#1b2656")
    for i in range(12):
        c = "#%02x%02x%02x" % (247 - i * 18, 183 - i * 12, 90)
        p.box(300 - 12 * 6 + i * 6, 0, 306 - 12 * 6 + i * 6, H, c)
    for _ in range(60):
        p.dot(rnd.uniform(330, W), rnd.uniform(0, 480), rnd.choice([1, 1.4, 2]), "#fff8e0")
    p.glow(130, 140, 130, "#fff1a8", 200)
    for i in range(16):
        at = tilted(130, 140, i * 22.5)
        p.poly([at(78, -8), at(112, 0), at(78, 8)], "#ffe06a")
    p.dot(130, 140, 74, "#ffe27a")
    p.glow(470, 140, 110, "#fdf3cf", 150)
    p.dot(470, 140, 70, "#fbf1cc")
    for x, skin, girl in ((130, "#ffe27a", True), (470, "#fbf1cc", False)):  # the two of them
        for k in (-1, 1):
            p.arc(x + k * 24, 140, 10, 8, 190, 350, "#8a5a2a", 4)
            p.dot(x + k * 36, 158, 9, "#f2a07a")
        p.arc(x, 156, 14, 10, 10, 170, "#8a5a2a", 4)
    for x0, y0, x1, y1 in ((196, 0, 236, 330), (400, 0, 360, 330)):  # ropes from the sky
        p.line([(x0, y0), (x1, y1)], "#c99a4f", 9)
        for t in range(1, 22):
            x, y = x0 + (x1 - x0) * t / 22, y0 + (y1 - y0) * t / 22
            p.line([(x - 4, y - 3), (x + 4, y + 3)], "#8f6428", 2.4)
    p.hill(640, 10, "#4a3a2c", 0.6)
    p.box(276, 330, 326, 730, "#5b3d2e", 12)  # the tree
    p.line([(300, 480), (190, 400), (120, 392)], "#5b3d2e", 24)
    p.line([(300, 440), (420, 370), (500, 366)], "#5b3d2e", 24)
    for x, y, r in ((90, 372, 54), (160, 348, 58), (512, 344, 56), (440, 326, 56), (300, 300, 66), (232, 318, 50), (372, 312, 50)):
        p.dot(x, y, r, "#3f6b3c" if x < 300 else "#28483a")
    for x, top, skirt, girl in ((222, "#ffe06a", "#d8412f", True), (384, "#8fc7ff", "#f5f3ea", False)):  # the children, holding on
        base = 480
        if girl:
            hanbok(p, x, base, 0.76, top, skirt, arms=(74, 74), braid=True)
        else:
            p.person(x, base, 0.76, SKIN, top, skirt, HAIR, arms=(78, 78))
            p.dot(x, base - 164, 8, HAIR)
    tiger(p, 300, 640, 0.92)
    p.poly([(176, 566), (424, 566), (404, 512), (300, 490), (196, 512)], "#f7f3e6")  # in mother's headscarf
    p.poly([(286, 556), (314, 556), (326, 582), (274, 582)], "#e8dfc8")


@scene("horangi-wa-gotgam")
def _(p, rnd):
    p.sky("#1c2a4f", "#7d8fb5", 0.7)
    p.stars(rnd, 70, 240)
    moon(p, 96, 96, 40, "#fdf3cf", 90)
    p.box(40, 190, 560, 480, "#d9b98a")  # the farmhouse wall
    p.poly([(-10, 214), (90, 96), (510, 96), (610, 214)], "#c9a45c")
    for i in range(11):
        p.line([(100 + i * 40, 98), (0 + i * 60, 214)], "#a98343", 3)
    p.poly([(-10, 214), (90, 96), (510, 96), (540, 130), (300, 116), (70, 132)], "#f5f8fc")
    p.glow(300, 330, 170, "#ffd98a", 190)
    shoji(p, 200, 240, 200, 180, "#ffe6a6", "#5b3a26", 5, 5)
    p.soft(lambda q: (q.dot(276, 324, 27, "#7a4a2a"), q.dot(276, 292, 11, "#7a4a2a"), q.poly([(236, 418), (252, 350), (300, 350), (322, 418)], "#7a4a2a"),
                      q.dot(326, 366, 17, "#7a4a2a"), q.box(300, 372, 346, 400, "#7a4a2a", 12)), 170, 2)  # mother and the crying child
    for x in (70, 118, 166, 434, 482, 530):  # persimmons drying on strings
        p.line([(x, 176), (x, 400)], "#e9d9b0", 3)
        for j in range(5):
            y = 216 + j * 45
            p.oval(x, y, 15, 19, rnd.choice(["#d9691f", "#c4561a", "#e67e26"]))
            p.oval(x - 5, y - 4, 4, 8, "#f3ab63")
            p.box(x - 7, y - 20, x + 7, y - 15, "#6e5a34", 2)
    p.box(0, 474, W, H, "#eef3fa")
    p.hill(496, 8, "#f8fbff", 1.0)
    tiger(p, 300, 622, 1.02, mouth=False)
    for k in (-1, 1):  # paws over the mouth
        p.oval(300 + k * 44, 700, 46, 32, "#ef9a35")
        for j in (-18, 0, 18):
            p.line([(300 + k * 44 + j, 682), (300 + k * 44 + j, 694)], INK, 4)
        p.poly([(300 + k * 138, 520), (300 + k * 150, 546), (300 + k * 132, 548)], "#9fdcff")  # cold sweat
        p.dot(300 + k * 141, 548, 9, "#9fdcff")
    p.snow(rnd, 90, 700)


@scene("heungbu-nolbu")
def _(p, rnd):
    p.sky("#6fbfe4", "#fdf0cc", 0.6)
    p.cloud(120, 90, 0.8)
    p.hill(400, 26, "#8dbb62", 0.4)
    p.hill(450, 16, "#6fa24e", 2.0)
    thatch(p, 60, 300, 520, 110)
    for x, y, r in ((110, 400, 34), (180, 366, 42), (250, 400, 34)):  # gourds on the roof
        p.dot(x, y, r, "#e4efb4")
        p.oval(x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.2, "#fbffe0")
        p.line([(x, y - r), (x + 6, y - r - 12)], "#5b7a35", 5)
    p.line([(70, 430), (120, 360), (180, 322), (240, 362), (296, 430)], "#5b7a35", 5)
    for x, y in ((96, 384), (146, 338), (214, 336), (276, 398)):
        p.oval(x, y, 17, 12, "#6f9e45")
    p.box(0, 514, W, H, "#e2c48c")
    s = tilted(410, 170, -14, 1.35)  # the swallow with the seed
    p.poly([s(-20, 4), s(-150, -70), s(-60, 24)], "#1f2a4d")
    p.poly([s(6, -4), s(40, -132), s(56, 12)], "#26335e")
    p.poly([s(-50, 6), s(-140, 24), s(-60, 26), s(-134, 58), s(-24, 30)], "#1f2a4d")
    p.oval(*s(14, 14), 78, 34, "#1f2a4d")
    p.oval(*s(24, 25), 58, 21, "#fff8ec")
    p.dot(*s(74, 2), 29, "#1f2a4d")
    p.dot(*s(82, 14), 16, "#c8512f")
    p.dot(*s(82, -4), 5, "#ffffff")
    p.poly([s(94, -2), s(122, 8), s(94, 12)], "#3a3a44")
    p.oval(*s(132, 10), 12, 7, "#fff3c4")
    p.line([s(6, 46), s(2, 72)], "#8a5a36", 4)
    p.line([s(26, 46), s(26, 72)], "#8a5a36", 4)
    p.box(s(26, 58)[0] - 8, s(26, 58)[1] - 7, s(26, 58)[0] + 8, s(26, 58)[1] + 7, "#ffffff", 3)
    p.glow(400, 600, 190, "#fff0a0", 210)  # the gourd opens
    p.pie(400, 590, 128, 120, 90, 270, "#b4cc5c")
    p.pie(424, 590, 128, 120, 270, 450, "#9fba49")
    p.poly([(400, 470), (424, 470), (424, 710), (400, 710)], "#fff6c0")
    for _ in range(80):
        a, d = rnd.uniform(200, 340), rnd.uniform(30, 190)
        x, y = 412 + d * math.cos(math.radians(a)) * 0.9, 600 + d * math.sin(math.radians(a))
        if rnd.random() < 0.6:
            p.dot(x, y, rnd.uniform(6, 11), "#ffd23a")
            p.dot(x - 2, y - 2, 3, "#fff6c0")
        else:
            p.box(x - 7, y - 5, x + 7, y + 5, rnd.choice(["#ffffff", "#e8506e", "#4fb0d8", "#ffffff"]), 3)
    hanbok(p, 252, 716, 0.98, "#f5f0e0", "#d8c7a0", tie="#a8703f", arms=(50, 64), bun=True)
    p.person(548, 716, 1.0, SKIN, "#f5f0e0", "#d8c7a0", HAIR, arms=(64, 40))
    p.dot(548, 512, 10, HAIR)
    p.line([(302, 588), (510, 588)], "#9aa7b2", 9)
    for x in range(306, 508, 13):
        p.poly([(x, 591), (x + 12, 591), (x + 6, 602)], "#9aa7b2")


@scene("tokki-wa-jara")
def _(p, rnd):
    for y in range(0, 760, 6):
        t = y / 760
        p.box(0, y, W, y + 7, "#%02x%02x%02x" % (int(70 - 56 * t), int(196 - 130 * t), int(214 - 90 * t)))
    for i in range(5):
        x = 20 + i * 130
        p.soft(lambda q, x=x: q.poly([(x, 0), (x + 46, 0), (x + 120, 620), (x - 10, 620)], "#e8fbff"), 28, 8)
    p.glow(300, 330, 190, "#ffe9a0", 130)
    for (x0, x1, base, high, rh) in ((170, 430, 420, 84, 66), (214, 386, 290, 56, 52)):  # the sea king's palace
        p.box(x0, base - high, x1, base, "#f2d7c4")
        n = 5
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            p.box(x - 6, base - high, x + 6, base, "#d8412f")
        p.box(x0 - 10, base - high - 10, x1 + 10, base - high + 8, "#2f8f7a")
        tiled_roof(p, x0 - 14, x1 + 14, base - high - 8, rh, "#2f6f9e", "#e9b93a")
    p.box(268, 352, 332, 420, "#7d1f22")
    p.box(150, 416, 450, 432, "#cbb59f")
    for x, base, s, c in ((60, 660, 1.2, "#ff7f7a"), (548, 650, 1.3, "#ff9f6e"), (120, 690, 0.8, "#f56f9a"), (486, 700, 0.8, "#ff7f7a")):  # coral
        for a, ln in ((-90, 120), (-120, 90), (-60, 90), (-140, 56), (-40, 56)):
            at = tilted(x, base, a, s)
            p.line([at(0, 0), at(ln * 0.6, 8), at(ln, 0)], c, 15 * s)
            q = at(ln, 0)
            p.dot(q[0], q[1], 11 * s, c)
    for _ in range(40):
        x, y, r = rnd.uniform(0, W), rnd.uniform(0, 640), rnd.uniform(3, 10)
        p.arc(x, y, r, r, 0, 360, "#e8fbff", 2)
    p.hill(690, 10, "#d9c48f", 0.8)
    p.oval(300, 640, 180, 74, "#3f5f33")  # the turtle
    p.pie(300, 640, 176, 118, 180, 360, "#5f8f45")
    for x, y, r in ((300, 572, 34), (226, 596, 28), (374, 596, 28), (300, 622, 24), (166, 628, 20), (434, 628, 20)):
        a = [(x + r * math.cos(math.radians(k * 60)), y + r * 0.72 * math.sin(math.radians(k * 60))) for k in range(6)]
        p.poly(a, "#86b05c")
    for x, y, a in ((150, 692, 24), (440, 694, -20)):
        at = tilted(x, y, a)
        p.oval(x, y, 48, 19, "#8fa95a")
    p.line([(462, 640), (506, 594)], "#8fa95a", 42)
    p.oval(522, 574, 40, 32, "#8fa95a")
    p.dot(536, 566, 7, INK)
    p.dot(538, 564, 2.4, "#ffffff")
    p.arc(536, 584, 17, 8, 20, 130, "#4a5a2c", 4)
    p.poly([(500, 546), (530, 540), (526, 520), (498, 526)], "#1f2a4d")  # a small court hat
    p.box(486, 542, 546, 550, "#1f2a4d", 3)
    w = "#fbfbfb"  # the rabbit, thinking fast
    p.oval(276, 512, 56, 62, w)
    p.oval(276, 430, 48, 44, w)
    for k, lean in ((-1, -10), (1, 14)):
        at = tilted(276 + k * 20, 398, lean)
        p.oval(at(0, -46)[0], at(0, -46)[1], 15, 52, w)
        p.oval(at(0, -44)[0], at(0, -44)[1], 7, 38, "#f7b3b3")
        p.dot(276 + k * 18, 426, 7, "#c8303a")
        p.oval(276 + k * 30, 562, 27, 14, w)
    p.poly([(270, 440), (282, 440), (276, 448)], "#e0757a")
    p.arc(276, 446, 12, 8, 20, 160, INK, 3)
    p.line([(316, 500), (344, 470), (316, 446)], w, 18)
    p.line([(240, 506), (262, 540)], "#e8e8ee", 16)


# ---- B1 ----------------------------------------------------------------------------------------


@scene("setakso-paran-koteu")
def _(p, rnd):
    p.box(0, 0, W, H, "#2b2f3f")
    p.box(0, 0, W, 520, "#efe3c8")
    p.glow(300, 190, 280, "#fff3c9", 170)
    p.box(0, 90, W, 104, "#8a8f99")  # the rail
    for x, c, long in ((44, "#c9b79a", 200), (98, "#a96f5a", 150), (152, "#d8d3c6", 210), (446, "#8f9f7a", 170), (500, "#d9b8a4", 210), (556, "#77788a", 160)):
        p.arc(x, 92, 9, 12, 180, 360, "#6b6f79", 4)
        p.poly([(x - 28, 126), (x, 108), (x + 28, 126), (x + 31, 126 + long), (x - 31, 126 + long)], c)
        p.soft(lambda q, x=x, long=long: q.box(x - 33, 118, x + 33, 136 + long, "#ffffff", 6), 80)
        p.box(x - 9, 130, x + 9, 146, "#fff8dc", 2)
    p.arc(300, 92, 13, 17, 180, 360, "#6b6f79", 6)  # the blue coat
    p.line([(238, 146), (300, 112), (362, 146)], "#9b6b3f", 9)
    b, d, l = "#1f5fb8", "#174a92", "#3a7fd6"
    p.poly([(236, 140), (300, 118), (364, 140), (404, 520), (196, 520)], b)
    p.poly([(238, 140), (200, 160), (158, 390), (206, 402), (238, 250)], d)
    p.poly([(362, 140), (400, 160), (442, 390), (394, 402), (362, 250)], d)
    p.poly([(262, 128), (300, 204), (338, 128), (366, 152), (326, 262), (300, 214), (274, 262), (234, 152)], l)
    p.line([(300, 214), (300, 520)], d, 4)
    p.box(200, 336, 400, 358, d, 4)
    for i, y in enumerate((270, 318, 404, 460)):  # one button is not like the others
        p.dot(316, y, 11, "#ffcf4d" if i == 2 else "#0f2f5f")
        p.dot(313, y - 3, 3, "#ffffff")
    p.poly([(348, 400), (392, 396), (394, 412), (350, 416)], d)
    p.poly([(352, 398), (358, 350), (394, 348), (390, 396)], "#fffbe9")  # and a note in the pocket
    for i in range(3):
        p.line([(364, 362 + i * 11), (386, 361 + i * 11)], "#8a8f99", 2)
    p.box(0, 520, W, 548, "#a86f43")
    p.box(0, 548, W, H, "#7a4a2c")
    for x in range(40, 600, 130):
        p.box(x, 572, x + 100, H, "#8b5836", 4)
    p.poly([(424, 520), (448, 456), (524, 456), (560, 520)], "#c9ced6")  # the iron
    p.poly([(420, 520), (424, 508), (560, 508), (566, 520)], "#8a8f99")
    p.arc(486, 456, 34, 32, 180, 360, "#2b2f3f", 11)
    steam(p, 540, 500, 110, (-20, 14), 10)
    p.oval(92, 514, 58, 11, "#ffffff")
    for x, y in ((66, 496), (98, 492), (120, 502)):
        p.dot(x, y, 19, "#f58a1f")
        p.dot(x - 5, y - 6, 4, "#ffc27a")
    p.box(196, 566, 404, 640, "#fff6e0", 6)
    word(p, 300, 603, "세 탁", 50, "#1f5fb8")


@scene("pyegyo-piano")
def _(p, rnd):
    p.box(0, 0, W, H, "#1a2233")
    p.poly([(0, 0), (W, 0), (520, 90), (520, 520), (80, 520), (80, 90), (0, 0)], "#222c42")
    p.box(80, 90, 520, 520, "#28344e")
    for x in (120, 390):  # tall windows, moon outside
        p.box(x, 120, x + 92, 350, "#7f9cc4")
        p.box(x + 43, 120, x + 49, 350, "#1a2233")
        p.box(x, 200, x + 92, 206, "#1a2233")
        p.box(x, 276, x + 92, 282, "#1a2233")
    p.dot(438, 164, 26, "#fbf6dc")
    p.glow(438, 164, 70, "#fbf6dc", 130)
    p.soft(lambda q: q.poly([(120, 350), (212, 350), (330, 720), (80, 720)], "#a9c4ea"), 40, 10)
    p.soft(lambda q: q.poly([(390, 350), (482, 350), (520, 720), (270, 720)], "#a9c4ea"), 50, 10)
    p.box(236, 130, 364, 220, "#24523f", 4)  # the blackboard
    word(p, 300, 162, "얘들아,", 25, "#e6efe6")
    word(p, 300, 194, "잘 가.", 25, "#e6efe6")
    p.poly([(80, 520), (520, 520), (680, H), (-80, H)], "#33405a")
    for i in range(1, 8):
        p.line([(80 + i * 55, 520), (-80 + i * 95, H)], "#2a354d", 3)
    p.box(140, 380, 460, 620, "#3b2419", 8)  # the piano
    p.box(128, 366, 472, 388, "#4d3022", 5)
    p.box(160, 404, 440, 486, "#4d3022", 5)
    p.box(246, 398, 354, 478, "#f4ecd2", 3)
    for i in range(4):
        for j in range(3):
            p.line([(256, 412 + i * 17 + j * 3), (344, 412 + i * 17 + j * 3)], "#b7ab87", 1)
        p.dot(270 + (i * 29) % 70, 413 + i * 17, 3.4, INK)
        p.dot(300 + (i * 17) % 40, 416 + i * 17, 3.4, INK)
    p.box(126, 500, 474, 528, "#5d3b29", 4)
    p.glow(300, 512, 150, "#bfe4ff", 150)
    for i in range(22):
        x = 140 + i * 14.6
        low = 7 if i == 5 else 0
        p.box(x, 494 + low, x + 13, 522 + low, "#fffdf2" if low == 0 else "#ffe9a0", 2)
    for i in range(22):
        if i % 7 not in (2, 6):
            p.box(149 + i * 14.6, 494, 158 + i * 14.6, 510, INK, 1)
    p.box(146, 528, 168, 640, "#3b2419")
    p.box(432, 528, 454, 640, "#3b2419")
    p.soft(lambda q: (q.dot(262, 566, 27, "#dff2ff"), q.pie(262, 560, 32, 32, 165, 375, "#9fc6e6"), q.box(224, 562, 300, 600, "#9fc6e6", 14),
                      q.poly([(236, 596), (288, 596), (312, 676), (212, 676)], "#dff2ff"), q.line([(246, 606), (222, 560), (216, 526)], "#dff2ff", 13),
                      q.line([(280, 606), (300, 560), (304, 526)], "#dff2ff", 13)), 150, 1.5)  # the child nobody sees
    p.box(200, 668, 400, 690, "#4d3022", 4)
    for x in (214, 372):
        p.box(x, 690, x + 14, 740, "#3b2419")
    for i in range(6):  # the song goes out of the window
        x, y = 210 - i * 22 + 12 * math.sin(i), 470 - i * 46
        p.soft(lambda q, x=x, y=y: (q.oval(x, y, 9, 7, "#dff2ff"), q.line([(x + 8, y), (x + 8, y - 28)], "#dff2ff", 3), q.line([(x + 8, y - 28), (x + 18, y - 20)], "#dff2ff", 3)), 210 - i * 22)
    for _ in range(60):
        p.dot(rnd.uniform(90, 510), rnd.uniform(200, 700), rnd.uniform(0.8, 1.8), "#dfeaf7")


@scene("hasukjip-saramdeul")
def _(p, rnd):
    p.sky("#f3b27a", "#fde9c6", 0.6)
    p.hill(330, 20, "#c98a63", 0.3)
    for x, w, h, c in ((-10, 90, 90, "#d9a27a"), (70, 80, 60, "#c98f6a"), (440, 90, 70, "#d9a27a"), (520, 100, 110, "#c98f6a")):
        p.box(x, 330 - h, x + w, 380, c)
        p.poly([(x - 6, 330 - h), (x + w / 2, 296 - h), (x + w + 6, 330 - h)], "#a8553f")
    p.box(110, 220, 490, 560, "#e6d3b0")  # the boarding house
    p.box(96, 206, 504, 226, "#8a5236", 4)
    p.poly([(96, 208), (150, 150), (450, 150), (504, 208)], "#4a5a6b")
    for i, (x, y) in enumerate(((136, 252), (262, 252), (388, 252), (136, 372), (388, 372))):  # five windows
        p.box(x, y, x + 76, y + 78, "#8a5236", 3)
        p.box(x + 6, y + 6, x + 70, y + 72, "#ffdf8c")
        c = ("#5b7a9e", "#b5563f", "#6b8f5a", "#8d5fa8", "#c98420")[i]
        p.dot(x + 38, y + 40, 13, c)
        p.box(x + 18, y + 50, x + 58, y + 72, c, 8)
        p.box(x + 35, y + 6, x + 40, y + 72, "#8a5236")
    p.box(248, 380, 352, 560, "#7a4a2c", 4)
    p.box(256, 388, 344, 560, "#fff0c2")
    p.glow(300, 480, 90, "#ffe9a0", 170)
    word(p, 300, 352, "하숙", 30, "#7a4a2c")
    p.line([(84, 600), (76, 440), (44, 350)], "#5b3d2e", 19)  # the persimmon tree
    p.line([(78, 460), (120, 400)], "#5b3d2e", 11)
    for x, y, r in ((30, 330, 46), (86, 306, 48), (130, 362, 34), (10, 390, 34)):
        p.dot(x, y, r, "#7a9a4a")
    for x, y in ((40, 344), (92, 300), (118, 366), (66, 282), (16, 392), (74, 350)):
        persimmon(p, x, y, 14)
    p.box(0, 556, W, H, "#bfa27e")
    p.poly([(200, 560), (400, 560), (520, 728), (80, 728)], "#d9bd96")
    p.glow(300, 620, 150, "#ffe9a0", 120)
    shoes = ("#2b2f3f", "#ffffff", "#8a5236", "#e8506e", "#3f78b5", "#6b8f5a")
    for i, c in enumerate(shoes):  # six pairs of shoes in a row
        x = 88 + i * 85
        for k in (-1, 1):
            p.oval(x + k * 16, 676, 14, 31, c)
            p.oval(x + k * 16, 658, 9, 12, "#3a2a22" if c != "#2b2f3f" else "#5b6278")
            p.oval(x + k * 16, 692, 8, 6, "#ffffff" if c != "#ffffff" else "#cfd3dc")
    hanb = 556
    p.person(300, hanb, 0.8, SKIN, "#e9a23b", "#5b6b8a", "#3b2f33", arms=(30, 82))
    p.dot(300, hanb - 166, 10, "#3b2f33")
    p.box(280, hanb - 110, 320, hanb - 44, "#fff8ea", 6)


@scene("nun-sok-baljaguk")
def _(p, rnd):
    p.sky("#6f86a8", "#e3ebf3", 0.6)
    p.peaks([(120, 170, 220), (330, 90, 280), (540, 180, 220)], 460, "#8fa5c0", "#ffffff")
    p.soft(lambda q: (tiger(q, 330, 300, 1.25, mouth=False)), 62, 5)  # is it there?
    for x, s, c in ((20, 1.9, "#3f5b68"), (90, 1.5, "#4b6a76"), (560, 2.0, "#3f5b68"), (490, 1.5, "#4b6a76"), (190, 1.0, "#6f8b98"), (420, 1.0, "#6f8b98")):
        p.pine(x, 500, s, c)
        p.soft(lambda q, x=x, s=s: q.poly([(x, 500 - 150 * s), (x - 17 * s, 500 - 106 * s), (x + 17 * s, 500 - 106 * s)], "#ffffff"), 220)
    p.hill(486, 14, "#f2f6fb", 0.4)
    p.hill(560, 10, "#ffffff", 2.2)
    for i in range(6):  # the tracks lead to the trees
        t = i / 5
        s = 1.25 - t * 0.86
        x, y = 392 + 34 * math.sin(i * 1.4) - t * 60, 690 - 178 * t
        x += (18 if i % 2 else -18) * s
        c = "#a9bccf" if i else "#8fa5bd"
        p.oval(x, y + 9 * s, 30 * s, 20 * s, c)
        for k, dy in ((-27, -10), (-10, -21), (10, -21), (27, -10)):
            p.oval(x + k * s, y + dy * s, 9.5 * s, 9 * s, c)
    p.person(150, 716, 1.24, SKIN, "#2f6f5a", "#33405a", "#3a2f2b", arms=(10, 34))  # father
    p.pie(150, 488, 34, 30, 180, 360, "#c9772f")
    p.box(114, 484, 186, 494, "#a85f22", 4)
    p.person(244, 716, 0.98, SKIN, "#d8412f", "#33405a", "#2b1d18", long_hair=True, arms=(20, 62))  # and Haneul
    p.pie(244, 538, 27, 26, 180, 360, "#ffd23a")
    p.dot(244, 510, 8, "#ffffff")
    p.box(224, 562, 264, 576, "#fff3dc", 6)
    p.line([(178, 616), (222, 626)], "#c9b27c", 4)  # the rope between them
    p.snow(rnd, 190, 728)


@scene("simcheong")
def _(p, rnd):
    p.sky("#1c2f5c", "#e9a98f", 0.5)
    p.stars(rnd, 50, 160)
    moon(p, 440, 110, 48, "#fff1cc", 100)
    p.box(0, 380, W, H, "#1f5f82")
    for y, c, ln in ((400, "#2b7596", "#9fd6e6"), (450, "#256a8c", "#8fcbe0"), (510, "#1f5f82", "#7fbfd8"), (580, "#1a5274", "#6fb2ce"), (650, "#154666", "#5fa3c2")):
        pts = [(x, y + 16 * math.sin(x / 46 + y)) for x in range(-10, 620, 8)]
        p.poly([(-10, H), *pts, (620, H)], c)
        p.line(pts, ln, 4)
    p.box(60, 330, 170, 352, "#5b3a26", 4)  # the merchants' ship, going
    p.poly([(44, 336), (190, 336), (166, 372), (70, 372)], "#6b4226")
    p.line([(112, 336), (112, 220)], "#4a2c1e", 6)
    p.poly([(118, 226), (178, 250), (178, 318), (118, 326)], "#e9d3a4")
    for k in range(1, 4):
        p.line([(118, 226 + k * 25), (178, 250 + k * 17)], "#b89a66", 3)
    p.glow(300, 470, 210, "#ffe0ec", 200)
    pk = ("#f7a9c4", "#fbd0de", "#ee86ab", "#fde4ec")
    for a, ln, c in ((-90, 190, 0), (-116, 186, 1), (-64, 186, 1), (-142, 188, 0), (-38, 188, 0)):  # the great lotus
        at = tilted(300, 640, a)
        p.poly([at(0, -36), at(ln * 0.55, -48), at(ln, 0), at(ln * 0.55, 48), at(0, 36)], pk[c])
    hanbok(p, 300, 640, 1.28, "#ffffff", "#f2f6ff", tie="#e8506e", arms=(30, 30), bun=False, braid=True)
    for a, ln, c in ((-168, 196, 2), (-12, 196, 2), (-150, 168, 3), (-30, 168, 3), (-122, 128, 1), (-58, 128, 1), (-90, 104, 3)):
        at = tilted(300, 676, a)
        p.poly([at(0, -34), at(ln * 0.55, -46), at(ln, 0), at(ln * 0.55, 46), at(0, 34)], pk[c])
        p.line([at(ln * 0.3, 0), at(ln * 0.86, 0)], "#e27aa0", 2)
    p.oval(300, 700, 220, 26, "#2f8f6a")
    p.oval(300, 694, 200, 19, "#46a87d")
    for _ in range(36):
        x, y = rnd.uniform(90, 510), rnd.uniform(300, 640)
        p.dot(x, y, rnd.uniform(1.2, 3), "#fff3d6")


@scene("janghwa-hongnyeon")
def _(p, rnd):
    p.sky("#0e1420", "#33445a", 0.6)
    moon(p, 300, 130, 62, "#dfe8e4", 80)
    for x, s in ((20, 1), (90, -1), (520, 1), (585, -1)):  # bare trees
        p.line([(x, 520), (x + s * 8, 380), (x - s * 6, 250), (x + s * 22, 120)], "#0a0e17", 17)
        for y, ln in ((330, 74), (260, 90), (200, 64), (160, 44)):
            p.line([(x, y + 30), (x + s * ln * 0.6, y - 10), (x + s * ln, y - 44)], "#0a0e17", 6)
            p.line([(x, y + 44), (x - s * ln * 0.5, y + 6), (x - s * ln * 0.7, y - 30)], "#0a0e17", 5)
    p.box(0, 500, W, H, "#131c2b")
    p.oval(300, 640, 330, 150, "#0c1320")  # the black pond
    p.oval(300, 640, 316, 138, "#1b2a40")
    for r in (70, 130, 200, 270):
        p.arc(300, 650, r, r * 0.36, 0, 360, "#3a5170", 2.4)
    p.soft(lambda q: q.poly([(260, 510), (340, 510), (400, 728), (200, 728)], "#dfe8e4"), 60, 14)
    # The sisters: red and green for one, white and rose for the other, faces hidden by their hair.
    for x, top, skirt, s, lean in ((214, "#3f8f6a", "#b5232e", 1.62, -1), (388, "#e9e4da", "#d9809a", 1.52, 1)):
        base = 640
        hanbok(p, x, base, s, top, skirt, tie="#7d1f22", arms=(0, 0))
        y = base - 182 * s
        p.dot(x, y, 23 * s, "#dfe5e6")
        p.pie(x, y - 4 * s, 26 * s, 26 * s, 170, 370, "#0a0c12")
        for k in (-1, 1):
            p.line([(x + k * 18 * s, y - 8 * s), (x + k * 23 * s, y + 50 * s), (x + k * 20 * s, y + 104 * s)], "#0a0c12", 13 * s)
            p.soft(lambda q, k=k: q.oval(x + k * 8.5 * s, y + 4 * s, 4 * s, 5.5 * s, "#1a2233"), 230)
        p.soft(lambda q: q.oval(x, base + 2, 72 * s, 13 * s, "#0c1320"), 190, 5)
        for k in range(4):
            dx = x + (-30 + k * 20) * s
            p.line([(dx, base - 60 * s + k * 9), (dx, base - 48 * s + k * 9)], "#9fc4dc", 3)
    p.dot(214 + 73, 478, 9, "#dfe5e6")
    p.dot(388 - 68, 488, 9, "#dfe5e6")
    p.line([(286, 480), (320, 488)], "#dfe5e6", 9)
    p.line([(302, 486), (298, 540), (308, 584)], "#d8412f", 6)  # the ribbon
    for x, y, c in ((120, 684, "#e8506e"), (478, 690, "#f7c6d3")):  # a rose and a lotus
        for a in range(0, 360, 45):
            at = tilted(x, y, a)
            q = at(17, 0)
            p.oval(q[0], q[1] * 0.4 + y * 0.6, 13, 8, c)
        p.dot(x, y, 9, "#ffd98a" if x > 300 else "#b5232e")
    for i, y in enumerate((470, 540, 610)):
        p.soft(lambda q, i=i, y=y: (q.oval(120 + i * 150, y, 230, 20, "#dfe8f0"), q.oval(500 - i * 120, y + 26, 190, 15, "#dfe8f0")), 40, 14)
    b = tilted(462, 356, -10, 0.8)  # the blue bird
    p.poly([b(-30, 0), b(-8, -18), b(22, -16), b(38, -2), b(20, 14), b(-10, 14)], "#4fa8e0")
    p.poly([b(-26, 2), b(-74, 16), b(-24, 12)], "#2f78b5")
    p.poly([b(0, -8), b(-26, -52), b(20, -10)], "#2f78b5")
    p.poly([b(36, -4), b(50, 0), b(36, 5)], "#ffd23a")
    p.dot(*b(26, -7), 2.6, INK)


@scene("hong-gildong")
def _(p, rnd):
    p.sky("#1d2350", "#e98a5a", 0.72)
    p.stars(rnd, 70, 240)
    p.dot(300, 250, 150, "#ffdf9a")
    p.glow(300, 250, 215, "#ffcf80", 110)
    for x0, x1, base, high, rh in ((-60, 220, 640, 70, 66), (380, 660, 640, 70, 66), (150, 450, 690, 60, 74)):  # the roofs of the rich
        p.box(x0, base - high, x1, base + 80, "#3a2c3f")
        tiled_roof(p, x0, x1, base - high, rh, "#2c2f45", "#171a2b")
    p.box(0, 690, W, H, "#241d33")
    for x, y, s in ((70, 420, 0.5), (180, 356, 0.42), (430, 352, 0.42), (536, 424, 0.5), (110, 250, 0.32), (494, 246, 0.32), (300, 60, 0.3)):  # the seven of straw
        at = tilted(x, y, -12 if x < 300 else 12, s)
        c = "#d9b25f"
        p.line([at(-20, 60), at(-46, 120)], c, 21 * s)
        p.line([at(20, 60), at(58, 104)], c, 21 * s)
        p.line([at(-16, -30), at(-76, -66)], c, 19 * s)
        p.line([at(16, -30), at(78, -10)], c, 19 * s)
        p.poly([at(-30, -44), at(30, -44), at(36, 74), at(-36, 74)], c)
        p.line([at(-34, 20), at(34, 20)], "#8f6a2a", 9 * s)
        q = at(0, -72)
        p.dot(q[0], q[1], 26 * s, c)
        p.poly([at(-52, -84), at(0, -122), at(52, -84)], "#8f6a2a")
    s = 1.55  # and the real one, in the air
    at = tilted(300, 380, -8, s)
    p.poly([at(-14, -40), at(-120, 40), at(-150, 130), at(-70, 74), at(-24, 50)], "#b5232e")
    p.line([at(-10, 60), at(-54, 104), at(-92, 96)], "#e9e4da", 30 * s / 1.3)
    p.line([at(14, 60), at(50, 96), at(46, 142)], "#e9e4da", 30 * s / 1.3)
    p.line([at(-88, 96), at(-108, 92)], INK, 24)
    p.line([at(46, 138), at(60, 148)], INK, 24)
    p.poly([at(-30, -46), at(30, -46), at(38, 74), at(-38, 74)], "#2f5fa8")
    p.line([at(-14, -48), at(4, -14), at(16, -48)], "#ffffff", 7)
    p.line([at(-37, 24), at(37, 24)], "#ffd23a", 13)
    p.line([at(22, -36), at(66, -62), at(92, -108)], "#2f5fa8", 27)
    p.line([at(-22, -36), at(-60, -10), at(-84, -34)], "#2f5fa8", 27)
    q = at(94, -114)
    p.dot(q[0], q[1], 14, SKIN)
    q = at(-88, -40)
    p.dot(q[0], q[1], 14, SKIN)
    p.line([at(90, -104), at(120, -214)], "#eef3f7", 9)  # the sword
    p.line([at(82, -112), at(106, -106)], "#ffd23a", 8)
    q = at(0, -72)
    head(p, q[0], q[1], s * 1.12)
    q = at(0, -104)
    p.dot(q[0], q[1], 14, HAIR)
    p.line([at(-24, -80), at(24, -80)], "#d8412f", 8)
    p.line([at(-24, -80), at(-62, -70)], "#d8412f", 6)
    p.line([at(-24, -78), at(-56, -52)], "#d8412f", 6)
    for x, y in ((110, 676), (486, 676)):  # rice left at the poor men's doors
        p.poly([(x - 34, y + 44), (x - 28, y - 8), (x - 9, y - 18), (x + 9, y - 18), (x + 28, y - 8), (x + 34, y + 44)], "#e6d3a4")
        p.line([(x - 11, y - 14), (x + 11, y - 14)], "#a8703f", 6)
        word(p, x, y + 16, "쌀", 27, "#7a4a2c")


@scene("mannyeon-syeocheu")
def _(p, rnd):
    p.sky("#8fa9c4", "#eaf0f5", 0.6)
    p.box(60, 190, 540, 440, "#b5563f")  # a brick school of the 1920s
    for y in range(206, 440, 17):
        p.line([(60, y), (540, y)], "#a34a35", 2)
    p.poly([(36, 192), (110, 120), (490, 120), (564, 192)], "#f4f8fb")
    p.poly([(60, 192), (120, 140), (480, 140), (540, 192)], "#e6edf3")
    for i in range(6):
        for y in (222, 322):
            x = 88 + i * 74
            p.box(x, y, x + 42, y + 64, "#f4ecd8", 3)
            p.box(x + 5, y + 5, x + 37, y + 59, "#6f8ba8")
            p.box(x + 19, y + 5, x + 23, y + 59, "#f4ecd8")
    p.box(262, 366, 338, 440, "#5b3420", 4)
    p.box(0, 436, W, H, "#e9eff4")
    p.hill(450, 6, "#f6f9fc", 0.5)
    for x, s, lean in ((66, 0.92, 0), (140, 0.98, 0), (470, 0.98, 0), (542, 0.92, 0)):  # the others in their shirts
        p.person(x, 600, s, SKIN, "#ffffff", "#33405a", HAIR, arms=(16, 16))
        p.soft(lambda q, x=x, s=s: q.oval(x, 600, 34 * s, 6, "#7f95aa"), 120, 3)
    x, base, s = 300, 712, 1.72  # Changnam: thin summer trousers, straw shoes, and nothing under the jacket
    p.soft(lambda q: q.oval(x, base, 84, 12, "#7f95aa"), 150, 5)
    for k in (-1, 1):
        p.box(x + k * 13 * s - 12 * s, base - 98 * s, x + k * 13 * s + 11 * s, base - 40 * s, "#b9ad92", 5)
        p.box(x + k * 14 * s - 13 * s, base - 16 * s, x + k * 14 * s + 13 * s, base, "#c9a45c", 7)
        for j in (-6, 2):
            p.line([(x + k * 14 * s + j * s, base - 14 * s), (x + k * 14 * s + (j + 6) * s, base - 3 * s)], "#8f6a2a", 3)
        p.box(x + k * 13 * s - 9 * s, base - 46 * s, x + k * 13 * s + 8 * s, base - 14 * s, SKIN)
        p.line([(x + k * 22 * s, base - 138 * s), (x + k * 48 * s, base - 114 * s), (x + k * 30 * s, base - 90 * s)], "#23262f", 16 * s)
        p.dot(x + k * 28 * s, base - 89 * s, 9 * s, SKIN)
    p.box(x - 30 * s, base - 156 * s, x + 30 * s, base - 78 * s, "#2b2f3a", 22)
    p.line([(x, base - 150 * s), (x, base - 80 * s)], "#171920", 3)
    for j in range(5):
        p.dot(x, base - (142 - j * 14) * s, 5, "#e6bf5a")
    p.box(x + 8 * s, base - 116 * s, x + 23 * s, base - 101 * s, "#6b7a99", 2)  # a patch
    p.box(x - 14 * s, base - 160 * s, x + 14 * s, base - 150 * s, "#171920", 5)
    p.dot(x, base - 182 * s, 24 * s, SKIN)
    p.pie(x, base - 187 * s, 27 * s, 25 * s, 178, 362, INK)  # the school cap
    p.box(x - 28 * s, base - 192 * s, x + 28 * s, base - 185 * s, INK, 4)
    p.dot(x, base - 199 * s, 7, "#ffd23a")
    for k in (-1, 1):
        p.arc(x + k * 9 * s, base - 178 * s, 5.5 * s, 4.4 * s, 185, 355, INK, 4)
        p.dot(x + k * 15 * s, base - 170 * s, 5 * s, "#e88f7a")
    p.pie(x, base - 172 * s, 9 * s, 8 * s, 0, 180, "#a8453a")
    for i, (dx, dy) in enumerate(((58, -196), (76, -206), (96, -212))):  # his breath in the cold
        p.soft(lambda q, dx=dx, dy=dy, i=i: q.dot(x + dx * s, base + dy * s + 18, 12 + i * 5, "#ffffff"), 180 - i * 30, 6)
    p.snow(rnd, 130, 728)


# ---- B2 ----------------------------------------------------------------------------------------


@scene("unsu-joeun-nal")
def _(p, rnd):
    p.sky("#4d5563", "#a39f98", 0.7)
    for x, w, h, c in ((-10, 130, 180, "#5f636d"), (110, 90, 130, "#6d6f76"), (430, 100, 150, "#6d6f76"), (510, 120, 210, "#5f636d")):  # old Seoul
        p.box(x, 420 - h, x + w, 440, c)
        for r in range(int(h / 50)):
            for k in range(2):
                p.box(x + 16 + k * 40, 440 - h + r * 48, x + 38 + k * 40, 466 - h + r * 48, "#e9c97a" if rnd.random() < 0.35 else "#7f838c")
    hanok(p, 190, 420, 430, 66, 58, wall="#a39a88", wood="#4a3a30", roof="#454a55")
    p.box(0, 430, W, H, "#6b655e")
    for x in (560,):
        p.box(x, 180, x + 10, 440, "#3a3530")
    p.line([(0, 200), (565, 196)], "#3a3530", 2)
    for x, y, a in ((120, 640, 100), (430, 700, 130), (520, 560, 70), (260, 712, 80)):
        p.soft(lambda q, x=x, y=y, a=a: q.oval(x, y, a, 13, "#b9c3cc"), 120, 3)
    cx, cy, r = 408, 560, 100  # the rickshaw
    p.poly([(330, 400), (500, 400), (514, 520), (356, 540)], "#7d1f22")
    p.pie(420, 404, 104, 108, 180, 360, "#23252c")
    for k in (0.4, 0.72):
        p.arc(420, 404, 104 * k, 108, 180, 360, "#454954", 3)
    p.box(346, 452, 500, 482, "#a83a3a", 8)
    p.poly([(372, 456), (386, 408), (446, 408), (460, 456)], "#4a5a78")  # the passenger under the hood
    p.dot(416, 386, 21, SKIN)
    p.pie(416, 381, 25, 25, 178, 362, INK)
    p.box(388, 376, 444, 383, INK, 3)
    p.dot(cx + 26, cy + 24, r, "#23252c")
    p.dot(cx + 26, cy + 24, r - 9, "#8f8a82")
    for a in range(0, 180, 20):
        at = tilted(cx + 26, cy + 24, a)
        p.line([at(-(r - 6), 0), at(r - 6, 0)], "#23252c", 3)
    p.dot(cx + 26, cy + 24, 13, "#c9a24d")
    p.line([(470, 520), (330, 540), (150, 520)], "#3a2418", 11)
    x, base = 196, 706  # Kim, running
    p.line([(x + 6, base - 116), (x + 60, base - 62), (x + 112, base - 70)], "#cfc6b4", 28)
    p.line([(x, base - 116), (x - 48, base - 72), (x - 44, base - 8)], "#e3dccb", 28)
    p.oval(x - 54, base - 2, 22, 9, "#c9a45c")
    p.oval(x + 122, base - 78, 11, 20, "#c9a45c")
    p.poly([(x - 36, base - 242), (x + 26, base - 230), (x + 34, base - 108), (x - 30, base - 104)], "#e9e2d2")
    p.line([(x - 4, base - 220), (x + 36, base - 174), (x + 2, base - 168)], "#d8cfbc", 23)
    p.dot(x, base - 172, 12, SKIN)
    p.line([(x - 14, base - 222), (x - 46, base - 176), (x - 32, base - 176)], "#e9e2d2", 23)
    p.dot(x - 34, base - 180, 12, SKIN)
    p.dot(x - 22, base - 270, 29, SKIN)
    p.pie(x - 20, base - 276, 33, 32, 178, 362, HAIR)
    p.line([(x - 52, base - 280), (x + 10, base - 276)], "#f4f0e4", 11)
    p.line([(x + 10, base - 276), (x + 32, base - 262)], "#f4f0e4", 7)
    p.oval(92, 690, 52, 13, "#8f8a82")  # a bowl of seolleongtang, still warm
    p.pie(92, 654, 48, 44, 0, 180, "#e6dcc4")
    p.oval(92, 654, 48, 14, "#fffaf0")
    p.oval(92, 655, 40, 10, "#efe6d2")
    for dx in (-16, 6, 20):
        p.oval(92 + dx, 654, 7, 3, "#6f9e45")
    steam(p, 92, 636, 120, (-18, 14), 9, 150)
    p.rain(rnd, 260, "#e3e9ee", 728, 150)


@scene("geum-ttaneun-kongbat")
def _(p, rnd):
    p.sky("#e8743a", "#ffe08f", 0.42)
    p.dot(420, 200, 60, "#fff1b0")
    p.glow(420, 200, 130, "#fff1b0", 170)
    p.hill(290, 34, "#a8553a", 0.3)
    p.hill(330, 16, "#86643a", 2.2)
    for x in range(10, 600, 34):  # beans, what is left of them
        if 176 < x < 430:
            continue
        p.line([(x, 384), (x + 3, 318)], "#4f7d3a", 5)
        for j in range(4):
            p.oval(x + (12 if j % 2 else -10), 372 - j * 15, 13, 8, "#7aa84a")
        p.line([(x + 8, 350), (x + 14, 366)], "#d9c25a", 6)
    p.box(0, 378, W, H, "#8f4f2c")
    for i, (y, c) in enumerate(((378, "#a8622f"), (440, "#8f4f2c"), (520, "#7a4126"), (610, "#663520"))):
        p.poly([(0, y), *[(x, y + 9 * math.sin(x / 40 + i)) for x in range(0, 609, 8)], (W, H), (0, H)], c)
    for _ in range(150):
        p.oval(rnd.uniform(0, W), rnd.uniform(400, 740), rnd.uniform(3, 9), rnd.uniform(2, 6), rnd.choice(["#6b3720", "#a8622f", "#5b2f1b"]))
    for x, w in ((150, 90), (456, 90)):  # heaps of thrown-out earth
        p.poly([(x - w, 388), (x - 30, 330), (x + 16, 322), (x + w, 388)], "#c46a34")
        p.poly([(x - 30, 330), (x + 16, 322), (x + 30, 360), (x - 10, 372)], "#dd8544")
    p.poly([(212, 384), (394, 384), (420, 560), (446, 728), (150, 728), (186, 560)], "#2a1712")  # the pit
    p.glow(236, 520, 130, "#ffb84d", 170)
    p.box(222, 500, 250, 524, "#e9b93a", 4)  # the lamp
    p.poly([(230, 500), (236, 478), (243, 500)], "#fff1b0")
    x, base, s = 306, 716, 1.05  # the digger
    p.person(x, base, s, "#d9a273", "#e3dccb", "#8a7a62", HAIR, arms=(70, 74))
    p.line([(x - 8, base - 178), (x + 24, base - 188)], "#f4f0e4", 8)
    p.line([(256, 552), (378, 500)], "#8a5a36", 10)
    p.poly([(368, 470), (388, 494), (412, 548), (374, 516), (352, 484)], "#aab4bd")
    for _ in range(18):
        x2, y2 = rnd.uniform(176, 430), rnd.uniform(560, 716)
        p.dot(x2, y2, rnd.uniform(1.5, 3), "#ffd23a")
    p.box(206, 452, 214, 640, "#8a5a36")  # the ladder
    p.box(176, 452, 184, 640, "#8a5a36")
    for y in range(470, 640, 28):
        p.line([(180, y), (210, y)], "#8a5a36", 6)
    p.glow(300, 262, 120, "#ffe27a", 170)  # an open pod, and three beans that look like gold
    at = tilted(300, 262, -8, 1.35)
    pod = [(-104 + 208 * i / 20, 46 * math.sin(math.pi * i / 20)) for i in range(21)]
    p.poly([at(x, y - 4) for x, y in pod] + [at(104, -10), at(-104, -10)], "#5f8f3a")
    p.poly([at(x * 0.9, y * 0.8 - 6) for x, y in pod] + [at(94, -12), at(-94, -12)], "#a9c96a")
    p.line([at(102, -8), at(128, -26)], "#4f7d3a", 8)
    for dx, r in ((-46, 24), (2, 28), (50, 23)):
        x, y = at(dx, -6)
        p.dot(x, y, r * 1.35, "#e0a010")
        p.dot(x, y, r * 1.22, "#ffc92e")
        p.oval(x - 9, y - 11, 9, 6, "#fff3b8")


@scene("memilkkot-pil-muryeop")
def _(p, rnd):
    p.sky("#0f1c44", "#4f6394", 0.6)
    p.stars(rnd, 100, 300)
    p.glow(424, 142, 160, "#fff3cc", 140)
    p.dot(424, 142, 80, "#fff6da")
    p.soft(lambda q: (q.oval(400, 122, 17, 11, "#e6d9a8"), q.oval(446, 160, 22, 14, "#e6d9a8")), 130, 4)
    p.hill(330, 40, "#26366a", 0.2)
    p.hill(382, 30, "#1f2d5a", 2.4)
    p.hill(438, 22, "#33446f", 0.9)
    for _ in range(2600):  # buckwheat in flower, like salt under the moon
        y = 440 + 300 * rnd.random() ** 0.8
        x = rnd.uniform(-5, W + 5)
        edge = 438 + 22 * math.sin(x / W * math.pi * 1.3 + 0.9)
        if y < edge + 4:
            continue
        k = (y - 430) / 300
        p.dot(x, y, 1.2 + 3.4 * k * rnd.random(), rnd.choice(["#ffffff", "#eef3ff", "#dfe7fb", "#ffffff"]))
    path = [(-20, 648), (120, 612), (280, 594), (440, 568), (620, 520)]
    p.line(path, "#8b91a8", 40)
    p.line([(x, y - 5) for x, y in path], "#a9aec2", 24)
    for i, (x, base, s) in enumerate(((452, 566, 0.80), (300, 594, 0.92), (136, 616, 1.06))):  # three men, three donkeys
        c = ("#6b5a52", "#5a4b46", "#4a3d3a")[i]
        for dx in (-34, -20, 24, 38):
            p.line([(x + dx * s, base - 44 * s), (x + (dx + rnd.uniform(-5, 5)) * s, base + 2)], c, 8 * s)
        p.oval(x, base - 62 * s, 54 * s, 27 * s, c)
        p.line([(x + 40 * s, base - 72 * s), (x + 68 * s, base - 108 * s)], c, 21 * s)
        p.line([(x + 66 * s, base - 108 * s), (x + 94 * s, base - 92 * s)], c, 18 * s)
        for k in (0, 9):
            p.line([(x + (64 + k) * s, base - 114 * s), (x + (56 + k * 1.4) * s, base - 142 * s)], c, 7 * s)
        p.line([(x - 52 * s, base - 66 * s), (x - 64 * s, base - 34 * s)], c, 5 * s)
        p.box(x - 40 * s, base - 104 * s, x - 2 * s, base - 62 * s, ("#c9a45c", "#a8703f", "#d9c9a0")[i], 6)
        p.line([(x - 40 * s, base - 83 * s), (x - 2 * s, base - 83 * s)], "#6b4226", 3)
        p.dot(x + 58 * s, base - 78 * s, 6 * s, "#ffd23a")
        px = x + 14 * s
        p.poly([(px - 17 * s, base - 134 * s), (px + 17 * s, base - 134 * s), (px + 23 * s, base - 70 * s), (px - 21 * s, base - 70 * s)], "#eef0f4")
        p.line([(px + 6 * s, base - 78 * s), (px + 22 * s, base - 40 * s)], "#d8dbe4", 13 * s)
        p.dot(px, base - 150 * s, 15 * s, SKIN)
        p.pie(px, base - 153 * s, 17 * s, 17 * s, 175, 365, HAIR)
        if i < 2:
            p.poly([(px - 32 * s, base - 158 * s), (px, base - 182 * s), (px + 32 * s, base - 158 * s)], "#c9b27c")
        else:  # the young man holds the whip in his left hand
            p.line([(px + 12 * s, base - 126 * s), (px + 40 * s, base - 118 * s)], "#eef0f4", 11 * s)
            p.line([(px + 40 * s, base - 118 * s), (px + 74 * s, base - 170 * s)], "#8a5a36", 4)
    for x in range(10, 600, 27):  # red stalks near us
        y = rnd.uniform(664, 720)
        p.line([(x, 760), (x + 4, y)], "#b5484f", 4)
        for _ in range(9):
            p.dot(x + 4 + rnd.uniform(-13, 13), y + rnd.uniform(-12, 10), rnd.uniform(3.4, 6), "#ffffff")
        p.oval(x - 9, y + 24, 11, 8, "#4f7a5a")


@scene("heosaengjeon")
def _(p, rnd):
    p.sky("#e6cf9f", "#f7ecd0", 0.7)
    p.dot(130, 130, 52, "#d8512f")
    p.peaks([(420, 150, 220), (560, 200, 180), (270, 230, 160)], 400, "#b9a878")
    p.hill(392, 16, "#8f9a5e", 0.4)
    p.line([(70, 560), (78, 330), (60, 220)], "#6b4a30", 26)  # the ginkgo at the well
    for _ in range(170):
        a, d = rnd.uniform(0, 6.283), 130 * math.sqrt(rnd.random())
        x, y = 70 + d * math.cos(a), 250 + d * 0.8 * math.sin(a)
        at = tilted(x, y, rnd.uniform(0, 360), rnd.uniform(0.7, 1.2))
        p.poly([at(0, 8), at(-13, -7), at(-4, -10), at(0, -5), at(4, -10), at(13, -7)], rnd.choice(["#f3c21f", "#ffd94a", "#e0a818"]))
    thatch(p, 300, 560, 500, 100)
    p.box(0, 494, W, H, "#d9bd8c")
    cols = {"apple": "#d8412f", "pear": "#e0c15a", "persimmon": "#ee7a1f", "tangerine": "#f7a01f", "date": "#8f3f22"}
    rows = ((676, 11), (640, 10), (604, 9), (568, 8), (532, 7))
    for j, (y, n) in enumerate(rows):  # all the fruit in the land
        for i in range(n):
            x = 420 + (i - (n - 1) / 2) * 41
            c = rnd.choice(list(cols.values()))
            if x > 640:
                continue
            p.dot(x, y + 16, 22, c)
            p.soft(lambda q, x=x, y=y: q.dot(x - 7, y + 8, 7, "#ffffff"), 110, 3)
            p.line([(x, y - 5), (x + 3, y - 12)], "#5b4a2a", 3)
    x, base, s = 196, 722, 1.72  # the scholar, in a crushed hat and worn shoes
    coat(p, x, base, s, "#eee8d8", "#b9ad92", arms=(14, 44), beard="#2b2428", sash="#a83a3a")
    p.box(x + 58, base - 268, x + 122, base - 186, "#2f5f8f", 3)  # and his book
    p.box(x + 62, base - 264, x + 118, base - 190, "#fff6dc", 2)
    p.box(x + 88, base - 268, x + 92, base - 186, "#2f5f8f")
    for i in range(4):
        p.line([(x + 98, base - 254 + i * 15), (x + 112, base - 254 + i * 15)], "#8a7a62", 2)
        p.line([(x + 68, base - 254 + i * 15), (x + 82, base - 254 + i * 15)], "#8a7a62", 2)
    p.dot(x + 100, base - 184, 13, SKIN)
    for i, (cx, cy) in enumerate(((42, 690), (70, 706), (98, 694), (54, 670), (84, 676))):  # coins with a square hole
        p.dot(cx, cy, 18, "#b58a35")
        p.dot(cx, cy, 14, "#d9ae52")
        p.box(cx - 5, cy - 5, cx + 5, cy + 5, "#6b4e1c")
    for _ in range(12):
        at = tilted(rnd.uniform(0, 300), rnd.uniform(400, 700), rnd.uniform(0, 360), 0.9)
        p.poly([at(0, 8), at(-13, -7), at(-4, -10), at(0, -5), at(4, -10), at(13, -7)], "#f3c21f")


@scene("4cheung-beoteun")
def _(p, rnd):
    p.box(0, 0, W, H, "#20242f")
    p.box(0, 0, 150, H, "#59606f")  # the lift's doors, half open
    p.box(450, 0, W, H, "#59606f")
    for x0, x1 in ((0, 150), (450, 600)):
        p.soft(lambda q, x0=x0, x1=x1: q.box(x0 + 26, 0, x0 + 54, H, "#aeb7c6"), 90, 10)
    p.box(144, 0, 156, H, "#8a93a4")
    p.box(444, 0, 456, H, "#8a93a4")
    p.box(156, 0, 444, H, "#3a2a22")
    p.glow(300, 330, 230, "#ffcf80", 190)
    for r in range(12):  # drawers up to the ceiling
        for k in range(6):
            x, y = 160 + k * 47, 8 + r * 42
            p.box(x, y, x + 43, y + 38, "#8a5a36", 3)
            p.box(x + 3, y + 3, x + 40, y + 35, "#a56f45", 3)
            p.box(x + 12, y + 8, x + 31, y + 17, "#fff3d0", 1)
            p.dot(x + 21.5, y + 25, 3.4, "#e6bf5a")
    p.box(262, 176, 306, 214, "#2a1c14", 2)  # one of them is open
    p.box(254, 192, 314, 236, "#b8804f", 3)
    p.box(272, 200, 296, 210, "#fff3d0", 1)
    p.dot(284, 222, 4, "#e6bf5a")
    p.glow(284, 186, 60, "#fff1b0", 230)
    for i, (x, y, a) in enumerate(((330, 156, 14), (372, 106, -12), (236, 120, -22), (212, 62, 10), (330, 50, 24))):  # letters, rising
        at = tilted(x, y, a, 0.9 - i * 0.07)
        p.poly([at(-25, -16), at(25, -16), at(25, 16), at(-25, 16)], "#fffbe9")
        p.line([at(-25, -16), at(0, 4), at(25, -16)], "#cdb98a", 2.4)
    p.box(156, 510, 444, 540, "#c08a55")  # the counter
    p.box(156, 540, 444, H, "#6b4226")
    for x in range(168, 400, 68):
        p.box(x, 560, x + 56, H, "#7d5032", 3)
    p.box(336, 420, 396, 512, "#7f8794", 16)  # the clerk
    p.dot(366, 398, 24, SKIN)
    p.pie(366, 392, 28, 28, 172, 368, "#3a2f33")
    p.box(346, 382, 386, 390, "#ffffff", 3)
    p.dot(356, 386, 7, "#9fc4dc")
    p.dot(376, 386, 7, "#9fc4dc")
    p.box(204, 474, 262, 512, "#e6bf5a", 4)  # the scales
    p.dot(233, 480, 17, "#fffbe9")
    p.line([(233, 480), (233, 468)], "#d8412f", 3)
    p.box(214, 506, 252, 512, "#8a6a2a")
    p.soft(lambda q: q.poly([(156, 700), (444, 700), (520, H), (80, H)], "#ffcf80"), 90, 10)
    x, base, s = 300, 742, 1.4  # the night guard, seen from behind
    p.person(x, base, s, SKIN, "#27324f", "#1b2238", HAIR, arms=(8, 8))
    p.dot(x, base - 178 * s, 22 * s, HAIR)
    p.box(x - 27 * s, base - 200 * s, x + 27 * s, base - 186 * s, "#1b2238", 6)
    p.box(x - 7 * s, base - 160 * s, x + 7 * s, base - 150 * s, SKIN)
    p.box(478, 250, 574, 560, "#2b303c", 12)  # the buttons
    for i, ch in enumerate(("5", "4", "3", "2", "1")):
        y = 290 + i * 56
        lit = ch == "4"
        if lit:
            p.glow(526, y, 62, "#ff7a3a", 220)
        p.dot(526, y, 23, "#ff8f45" if lit else "#8a93a4")
        p.dot(526, y, 19, "#fff3d6" if lit else "#d6dce6")
        word(p, 526, y, ch, 25, "#d8412f" if lit else "#39404f")


# How far a picture moves up so that what matters stays over the title box.
LIFT = {}


def draw(book):
    lift = LIFT.get(book["slug"], 0)
    rnd = random.Random(book["slug"])
    big = Image.new("RGBA", (W * french.S, H * french.S), (0, 0, 0, 255))
    french.SCENES[book["slug"]](french.Pen(big), rnd)
    small = big.resize((W, H), Image.LANCZOS)
    img = small.crop((0, H - 1, W, H)).resize((W, H))
    img.paste(small, (0, -lift))
    img = french.german.finish(img, rnd)
    french.german.title_box(img, book["title"], book["author"])
    return img.convert("RGB")


def main():
    only = set(sys.argv[1:])
    OUT.mkdir(parents=True, exist_ok=True)
    for book in json.loads(DATA.read_text(encoding="utf-8"))["books"]:
        if only and book["slug"] not in only:
            continue
        draw(book).save(OUT / f"{book['slug']}.webp", "WEBP", quality=82, method=6)
        print(book["slug"])


if __name__ == "__main__":
    main()
