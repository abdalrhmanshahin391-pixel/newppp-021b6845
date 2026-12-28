"""Draws the Japanese shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of
the French, Spanish and Armenian story books (a picture filling the cover, a dark box near the foot
with the title in white and the author under it). The pictures are drawn here from simple shapes, so
every cover is original artwork with no outside source: the old tales and classics are drawn from
what their text says, not from any film, comic or printed edition. The drawing tools (the pen,
people, houses, skies) are those of scripts/french-books/build_covers.py; the titles are set in
Noto Sans JP (scripts/japanese-books/fonts), because the Liberation fonts have no Japanese letters.

Run from the repository root:  python3 scripts/japanese-books/build_covers.py [slug ...]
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
DATA = ROOT / "supabase" / "japanese-books" / "books.json"
OUT = ROOT / "public" / "book-covers"

_spec = importlib.util.spec_from_file_location(
    "french_covers", ROOT / "scripts" / "french-books" / "build_covers.py"
)
french = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(french)
french.german.BOLD = str(Path(__file__).resolve().parent / "fonts" / "NotoSansJP-Bold.ttf")

W, H, INK = french.W, french.H, french.INK
SKIN, HAIR = "#f0c9a4", "#231d22"


def scene(name):
    def keep(fn):
        french.SCENES["ja-" + name] = fn
        return fn
    return keep


# ---- things that come back in several pictures -------------------------------------------------


def tilted(cx, cy, degrees, s=1.0):
    """Turns points drawn flat around (0, 0) and puts them at (cx, cy)."""
    a = math.radians(degrees)
    return lambda x, y: (cx + (x * math.cos(a) - y * math.sin(a)) * s,
                         cy + (x * math.sin(a) + y * math.cos(a)) * s)


def moon(p, x, y, r, c="#fdf3cf", alpha=80):
    p.glow(x, y, r * 2.4, c, alpha)
    p.dot(x, y, r, c)


def fuji(p, x, base, high, c, snow="#ffffff", spread=1.55):
    """Mount Fuji: two long curved sides, a flat top and a ragged white cap."""
    half = high * spread
    left = [(x - half + (half - 26) * i / 24, base - high * (i / 24) ** 1.7) for i in range(25)]
    right = [(x + half - (half - 26) * i / 24, base - high * (i / 24) ** 1.7) for i in range(24, -1, -1)]
    p.poly(left + right, c)
    k = 0.36  # how far down the cap reaches

    def at(t):  # half width of the mountain, t of the way down from the top
        return half - (half - 26) * (1 - t) ** (1 / 1.7)

    top = base - high
    edge = []
    n = 9
    for i in range(n + 1):
        u = -1 + 2 * i / n
        down = k * (0.78 if i % 2 else 1.08) * (1 - 0.18 * abs(u))
        edge.append((x + u * at(down), top + high * down))
    p.poly([(x - 26, top), (x + 26, top), *reversed(edge)], snow)


def torii(p, x, base, s, c="#d8412f", dark="#2b2326"):
    """A shrine gate."""
    for k in (-1, 1):
        p.poly([(x + k * 92 * s, base), (x + k * 80 * s, base - 250 * s), (x + k * 62 * s, base - 250 * s),
                (x + k * 70 * s, base)], c)
        p.box(x + k * 81 * s - 15 * s, base - 16 * s, x + k * 81 * s + 15 * s, base, dark)
    p.box(x - 112 * s, base - 204 * s, x + 112 * s, base - 184 * s, c)
    p.box(x - 9 * s, base - 252 * s, x + 9 * s, base - 200 * s, c)
    p.poly([(x - 150 * s, base - 284 * s), (x, base - 268 * s), (x + 150 * s, base - 284 * s), (x + 138 * s, base - 246 * s),
            (x - 138 * s, base - 246 * s)], c)
    p.poly([(x - 158 * s, base - 304 * s), (x, base - 286 * s), (x + 158 * s, base - 304 * s), (x + 150 * s, base - 280 * s),
            (x, base - 264 * s), (x - 150 * s, base - 280 * s)], dark)


def lantern(p, x, y, s, c="#e2452f", glow="#ffb45e", word=None):
    p.glow(x, y, 78 * s, glow, 120)
    p.box(x - 15 * s, y - 49 * s, x + 15 * s, y - 38 * s, INK, 3 * s)
    p.box(x - 15 * s, y + 38 * s, x + 15 * s, y + 49 * s, INK, 3 * s)
    p.oval(x, y, 33 * s, 42 * s, c)
    p.soft(lambda q: q.oval(x, y, 18 * s, 30 * s, "#ffe2a0"), 120, 7 * s)
    for k in (-24, -12, 0, 12, 24):
        w = 33 * s * math.sqrt(1 - (k / 42) ** 2)
        p.soft(lambda q, k=k, w=w: q.line([(x - w, y + k * s), (x + w, y + k * s)], "#7a1f14", 1.6 * s), 120)
    if word:
        french.lettering(p, x, y, word, int(30 * s), "#2b1a16")


def blossoms(p, rnd, x, y, r, n, colors=("#f7b7cb", "#fbd3df", "#f193b1", "#fde6ec")):
    """A cloud of cherry flowers."""
    for _ in range(n):
        a, d = rnd.uniform(0, 6.283), r * math.sqrt(rnd.random())
        p.dot(x + d * math.cos(a) * 1.25, y + d * math.sin(a) * 0.8, rnd.uniform(6, 15), rnd.choice(colors))


def petals(p, rnd, n, y0=0, y1=720, c="#fbd3df"):
    for _ in range(n):
        x, y, t = rnd.uniform(0, W), rnd.uniform(y0, y1), rnd.uniform(0, 180)
        at = tilted(x, y, t, rnd.uniform(0.7, 1.2))
        p.poly([at(-6, 0), at(0, -4), at(7, -1), at(4, 3), at(0, 4)], c)


def onigiri(p, x, y, s, turn=0, rice="#fffdf6"):
    at = tilted(x, y, turn, s)
    pts = [at(0, -46), at(14, -40), at(46, 18), at(48, 30), at(38, 38), at(-38, 38), at(-48, 30), at(-46, 18), at(-14, -40)]
    p.poly(pts, rice)
    p.poly([at(-19, 0), at(19, 0), at(19, 38), at(-19, 38)], "#22342b")


def umbrella(p, x, y, r, c, dark, stick=INK, handle=190):
    """An open umbrella seen from the side."""
    p.line([(x, y - r * 0.72), (x, y + handle)], stick, 6)
    p.arc(x + 14, y + handle, 14, 14, 0, 180, stick, 6)
    p.pie(x, y, r, r * 0.78, 180, 360, c)
    for k in (-0.5, 0.5):
        p.arc(x, y, r * abs(k), r * 0.78, 180 if k < 0 else 270, 270 if k < 0 else 360, dark, 3)
    for i in range(4):
        cx = x - r + r / 4 + i * r / 2
        p.pie(cx, y, r / 4, r * 0.09, 180, 360, dark)


def bamboo(p, x, base, top, w, c, dark, light):
    p.box(x - w / 2, top, x + w / 2, base, c)
    p.box(x - w * 0.3, top, x - w * 0.12, base, light)
    y = base - 40
    while y > top:
        p.box(x - w / 2 - 2, y - 3, x + w / 2 + 2, y + 3, dark, 2)
        y -= 92


def leaves(p, x, y, s, c, turn=0):
    """A few bamboo leaves on a twig."""
    for a in (-50, -15, 20, 55):
        at = tilted(x, y, 90 + a + turn, s)
        p.poly([at(0, 0), at(20, -6), at(58, 0), at(20, 6)], c)


def robe(p, x, base, s, c, dark, sash, hair=HAIR, skin=SKIN, bun=False, long_hair=False, arms=(0, 0), hat=None):
    """A standing figure in a kimono, 200 units tall at s=1, with no face."""
    if long_hair:
        p.box(x - 27 * s, base - 194 * s, x + 27 * s, base - 70 * s, hair, 22 * s)
    p.poly([(x - 30 * s, base - 148 * s), (x + 30 * s, base - 148 * s), (x + 34 * s, base - 90 * s), (x + 40 * s, base - 4 * s),
            (x - 40 * s, base - 4 * s), (x - 34 * s, base - 90 * s)], c)
    p.poly([(x - 6 * s, base - 96 * s), (x + 6 * s, base - 96 * s), (x + 20 * s, base - 4 * s), (x + 8 * s, base - 4 * s)], dark)
    for k, lift in zip((-1, 1), arms):
        hx, hy = x + k * (50 + lift * 0.1) * s, base - (92 + lift) * s
        p.line([(x + k * 22 * s, base - 138 * s), (hx, hy)], c, 22 * s)
        p.poly([(hx - 15 * s, hy - 8 * s), (hx + 15 * s, hy - 8 * s), (hx + 13 * s, hy + 36 * s), (hx - 13 * s, hy + 36 * s)], c)
        p.dot(hx + k * 10 * s, hy, 8 * s, skin)
    p.box(x - 33 * s, base - 112 * s, x + 33 * s, base - 84 * s, sash, 4 * s)
    p.box(x - 7 * s, base - 162 * s, x + 7 * s, base - 144 * s, skin)
    p.poly([(x - 12 * s, base - 150 * s), (x + 12 * s, base - 150 * s), (x, base - 122 * s)], "#fff8ee")
    p.dot(x, base - 178 * s, 21 * s, skin)
    p.pie(x, base - 182 * s, 24 * s, 24 * s, 175, 365, hair)
    if bun:
        p.dot(x, base - 210 * s, 12 * s, hair)
    if hat:  # a straw hat
        p.poly([(x - 48 * s, base - 184 * s), (x, base - 224 * s), (x + 48 * s, base - 184 * s)], hat)


def cat(p, x, base, s, c, eye="#8ac77a", ear="#f4a6a0", belly=None, tail=1):
    """A cat sitting and looking at us, with a short round face."""
    p.line([(x + tail * 52 * s, base - 14 * s), (x + tail * 104 * s, base - 26 * s), (x + tail * 116 * s, base - 70 * s)], c, 20 * s)
    p.poly([(x - 62 * s, base), (x - 46 * s, base - 130 * s), (x + 46 * s, base - 130 * s), (x + 62 * s, base)], c)
    p.oval(x, base - 24 * s, 66 * s, 26 * s, c)
    if belly:
        p.oval(x, base - 62 * s, 32 * s, 54 * s, belly)
    for k in (-1, 1):
        p.oval(x + k * 26 * s, base - 7 * s, 24 * s, 12 * s, belly or c)
        p.poly([(x + k * 66 * s, base - 186 * s), (x + k * 60 * s, base - 262 * s), (x + k * 10 * s, base - 222 * s)], c)
        p.poly([(x + k * 56 * s, base - 200 * s), (x + k * 53 * s, base - 242 * s), (x + k * 26 * s, base - 222 * s)], ear)
    p.oval(x, base - 170 * s, 70 * s, 58 * s, c)
    for k in (-1, 1):
        p.oval(x + k * 28 * s, base - 176 * s, 13 * s, 15 * s, eye)
        p.oval(x + k * 28 * s, base - 175 * s, 5 * s, 12 * s, INK)
        for j in (-5, 6):
            p.line([(x + k * 34 * s, base - (150 + j * 0.4) * s), (x + k * 96 * s, base - (154 + j * 2) * s)], "#cfc8c0", 2)
    p.poly([(x - 8 * s, base - 158 * s), (x + 8 * s, base - 158 * s), (x, base - 148 * s)], "#d9676b")


def tiled_roof(p, x0, x1, base, high, c, dark):
    """A temple or farmhouse roof whose corners turn up."""
    m = (x0 + x1) / 2
    p.poly([(x0 - 34, base - 14), (x0 + (m - x0) * 0.45, base - high), (x1 - (x1 - m) * 0.45, base - high), (x1 + 34, base - 14),
            (x1 + 18, base + 8), (x0 - 18, base + 8)], c)
    p.box(x0 + (m - x0) * 0.42, base - high - 10, x1 - (x1 - m) * 0.42, base - high + 6, dark, 4)
    for i in range(1, 10):
        t = i / 10
        p.line([(x0 + (m - x0) * 0.45 + ((x1 - x0) - (x1 - x0) * 0.45) * t, base - high + 8), (x0 - 18 + (x1 - x0 + 36) * t, base + 4)], dark, 2.4)


def shoji(p, x, y, w, h, paper="#ffe7b0", wood="#5b3a26", cols=3, rows=4):
    p.box(x, y, x + w, y + h, paper)
    for i in range(cols + 1):
        p.box(x + w * i / cols - 2, y, x + w * i / cols + 2, y + h, wood)
    for i in range(rows + 1):
        p.box(x, y + h * i / rows - 2, x + w, y + h * i / rows + 2, wood)


def waves(p, y0, y1, c, line, r=44):
    """The old pattern of round waves, row over row."""
    row, y = 0, y0
    while y < y1 + r:
        for i in range(-1, int(W / r) + 2):
            x = i * r * 2 + (r if row % 2 else 0)
            p.pie(x, y, r, r, 180, 360, line)
            p.pie(x, y, r - 5, r - 5, 180, 360, c)
            p.pie(x, y, r - 15, r - 15, 180, 360, line)
            p.pie(x, y, r - 20, r - 20, 180, 360, c)
        y += r * 0.5
        row += 1


# ---- A1 ----------------------------------------------------------------------------------------


@scene("konbini-no-neko")
def _(p, rnd):
    p.sky("#1c2a5e", "#f2a97e", 0.62)
    p.stars(rnd, 50, 220)
    p.box(0, 560, W, H, "#4a5068")
    p.box(56, 190, 544, 570, "#f4f6f8", 6)
    p.box(40, 170, 560, 250, "#2f9e77", 8)
    p.box(40, 206, 560, 218, "#ffffff")
    french.lettering(p, 300, 190, "コンビニ", 30, "#ffffff")
    p.glow(300, 420, 250, "#fff3c4", 200)
    for x0, x1 in ((76, 212), (388, 524)):  # the windows and their shelves
        p.box(x0, 272, x1, 520, "#fff6d8", 4)
        for r in range(4):
            y = 326 + r * 58
            p.box(x0 + 6, y, x1 - 6, y + 6, "#b9c0c9")
            for k in range(5):
                c = rnd.choice(["#e4572e", "#f3b23b", "#5fa8d3", "#7bb661", "#c86fc9"])
                h = rnd.uniform(18, 34)
                p.box(x0 + 11 + k * 24, y - h, x0 + 29 + k * 24, y, c, 4)
    p.box(222, 272, 378, 570, "#cfe9f2")
    p.box(230, 280, 370, 570, "#fff9e2")
    p.box(296, 272, 304, 330, "#9aa7b2")
    p.poly([(230, 570), (370, 570), (470, 728), (130, 728)], "#8f8574")
    p.soft(lambda q: q.poly([(230, 570), (370, 570), (470, 728), (130, 728)], "#ffe9a8"), 150, 6)
    cat(p, 300, 640, 0.98, "#fbfbfb", "#4aa3d6", belly="#ffffff")
    onigiri(p, 176, 650, 0.9, -8)
    onigiri(p, 446, 660, 0.7, 10)


@scene("aoi-kasa")
def _(p, rnd):
    p.sky("#5f7387", "#a9b9c4", 0.8)
    for x, w, h, c in ((-10, 130, 330, "#53657a"), (130, 110, 250, "#5d7086"), (360, 120, 290, "#5d7086"), (480, 140, 370, "#53657a")):
        p.box(x, 560 - h, x + w, 560, c)
        for r in range(int(h / 48)):
            for k in range(3):
                p.box(x + 14 + k * 36, 580 - h + r * 48, x + 34 + k * 36, 606 - h + r * 48, "#ffdf95" if rnd.random() < 0.4 else "#6f849b", 2)
    p.box(0, 556, W, H, "#64717d")
    p.rain(rnd, 190, "#dfeaf2", 720, 130)
    r = 224
    p.pie(300, 330, r, 204, 180, 360, "#2467b3")
    p.oval(300, 330, r, 44, "#8fd0f2")  # inside it, a painted sky
    p.cloud(200, 326, 0.62)
    p.cloud(398, 338, 0.44)
    for x, y in ((290, 312), (326, 324), (354, 308)):
        p.arc(x - 9, y, 9, 7, 180, 360, INK, 3)
        p.arc(x + 9, y, 9, 7, 180, 360, INK, 3)
    p.dot(262, 316, 11, "#ffd84d")
    for k in (-0.62, -0.22, 0.22, 0.62):
        p.line([(300, 128), (300 + k * r, 300)], "#1a4f8f", 3)
    p.dot(300, 126, 9, "#1a4f8f")
    p.person(236, 660, 1.35, "#d9a273", "#f3c44f", "#31456b", "#3a2318", long_hair=True, arms=(6, 40))
    p.line([(300, 330), (300, 516)], INK, 7)
    p.arc(311, 516, 11, 12, 0, 180, INK, 6)
    p.dot(301, 487, 12, "#d9a273")
    for x, y, a in ((120, 668, 46), (250, 672, 84), (478, 672, 52)):
        p.soft(lambda q, x=x, y=y, a=a: q.oval(x, y, a, 10, "#cfe0ec"), 120, 3)


@scene("ramen-o-kudasai")
def _(p, rnd):
    p.box(0, 0, W, H, "#7c2f22")
    for x in range(0, W, 50):
        p.box(x, 0, x + 3, 460, "#6b2519")
    for i in range(5):  # the shop's curtain
        x = i * 120
        p.box(x + 3, 60, x + 117, 230, "#d8412f")
    p.box(0, 46, W, 68, "#3d1d14")
    for i, ch in enumerate("ラーメン屋"):
        french.lettering(p, 60 + i * 120, 146, ch, 64, "#fff3dc")
    p.glow(300, 420, 260, "#ffcf7a", 170)
    for k, dx in enumerate((-78, 0, 74)):  # steam
        pts = [(300 + dx + 16 * math.sin(t / 3.2 + k), 372 - t * 7) for t in range(0, 22)]
        p.soft(lambda q, pts=pts: q.line(pts, "#ffffff", 15), 120, 7)
    p.box(0, 640, W, H, "#c98a4b")
    p.box(0, 632, W, 652, "#e0a868")
    p.pie(300, 440, 236, 250, 0, 180, "#f7f1e6")
    p.box(214, 672, 386, 700, "#e4dac8", 6)
    p.oval(300, 440, 236, 66, "#f7f1e6")
    p.oval(300, 442, 214, 55, "#c4651f")
    p.oval(300, 446, 200, 48, "#e08a35")
    for j in range(9):
        y = 432 + j * 6
        p.line([(180 + 14 * math.sin(j), y), (240, y + 9), (300 + 9 * math.cos(j), y + 2), (354, y + 8)], "#ffe2a0", 5)
    p.oval(396, 430, 46, 30, "#fffaf0")  # half an egg
    p.oval(396, 430, 26, 17, "#f5a11c")
    for x, y in ((196, 414), (222, 406), (180, 428)):
        p.oval(x, y, 24, 11, "#6f9e45")
    p.poly([(298, 372), (356, 366), (362, 432), (306, 436)], "#24382c")
    for _ in range(22):
        p.dot(rnd.uniform(250, 370), rnd.uniform(446, 484), 4, "#9ccc65")
    for i in range(11):  # the pattern round the bowl
        a = math.radians(24 + i * 13.2)
        p.dot(300 + 214 * math.cos(a), 454 + 200 * math.sin(a), 10, "#d8412f")
    p.line([(414, 398), (580, 250)], "#6a3a1e", 9)
    p.line([(434, 412), (598, 276)], "#6a3a1e", 9)


@scene("obaachan-no-sumaho")
def _(p, rnd):
    p.sky("#bfe3ef", "#f7f3dc", 0.6)
    p.peaks([(110, 170, 210), (320, 110, 250), (520, 190, 200)], 420, "#7fa98c")
    p.hill(410, 16, "#95bf72", 0.4)
    p.hill(500, 14, "#c9b26a", 1.6)
    p.poly([(16, 330), (74, 250), (190, 250), (246, 330)], "#8a6a45")
    p.box(40, 330, 222, 420, "#efe0c0")
    shoji(p, 60, 346, 66, 74, "#fff2cf")
    p.box(150, 348, 200, 420, "#6b4a30")
    for x in range(20, 600, 56):  # rows of radishes
        for y in (560, 640):
            p.poly([(x - 12, y), (x + 12, y), (x + 3, y + 40)], "#fbfbf4")
            for a in (-24, 0, 24):
                at = tilted(x, y, a)
                p.line([at(0, 0), at(0, -28)], "#4f8f4a", 6)
    p.box(190, 120, 430, 610, "#22252c", 26)  # the phone with grandmother's picture
    p.box(204, 148, 416, 580, "#ffe9c9", 8)
    p.dot(310, 596, 7, "#5b6270")
    p.dot(310, 300, 64, SKIN)
    p.pie(310, 286, 72, 72, 180, 360, "#d5d7dc")
    p.dot(310, 206, 28, "#d5d7dc")
    p.poly([(214, 470), (246, 372), (374, 372), (406, 470)], "#8d5fa8")
    p.poly([(284, 372), (336, 372), (310, 410)], "#fff8ee")
    for k in (-1, 1):
        p.arc(310 + k * 26, 304, 13, 10, 190, 350, INK, 4)
        p.arc(310 + k * 26, 304, 21, 20, 0, 360, "#7a5a3a", 3)
        p.dot(310 + k * 42, 326, 9, "#f0a58f")
    p.line([(302, 302), (318, 302)], "#7a5a3a", 3)
    p.arc(310, 324, 22, 16, 20, 160, "#b5493c", 4)
    p.poly([(330, 470), (366, 400), (384, 408), (356, 478)], "#fbfbf4")  # she holds up a radish
    for a in (-10, 14, 34):
        at = tilted(376, 402, a)
        p.line([at(0, 0), at(0, -42)], "#4f8f4a", 8)
    p.box(204, 470, 416, 580, "#ffffff", 6)
    for i, c in enumerate(("#e63946", "#f4a261", "#e63946")):  # hearts under it
        x = 246 + i * 62
        p.dot(x - 9, 514, 11, c)
        p.dot(x + 9, 514, 11, c)
        p.poly([(x - 19, 519), (x + 19, 519), (x, 542)], c)
    p.oval(440, 470, 34, 60, SKIN)  # the big thumb
    p.oval(424, 440, 16, 22, "#fbe3cd")
    p.box(420, 470, 520, 540, SKIN, 26)


@scene("densha-no-wasuremono")
def _(p, rnd):
    p.sky("#8fd3ea", "#fdf2d2", 0.5)
    p.cloud(430, 90, 0.8)
    p.cloud(120, 130, 0.6)
    p.sea(rnd, 300, "#2f8fb3", "#e6f7fb", 70)
    p.box(0, 460, W, H, "#cbb994")
    for y in (474, 500):
        p.box(0, y, W, y + 6, "#8b7a66")
    for x in range(-10, W, 44):
        p.box(x, 468, x + 16, 512, "#a3835f")
    p.box(-20, 330, 210, 476, "#e4572e", 16)  # the little train leaves
    p.box(-20, 396, 210, 414, "#fff3dc")
    for x in (14, 78, 142):
        p.box(x, 348, x + 48, 392, "#d9f1f7", 5)
    for x in (30, 100, 170):
        p.dot(x, 478, 13, INK)
    p.box(0, 540, W, H, "#e9dfc8")
    p.box(0, 540, W, 556, "#f6c945")
    p.box(478, 240, 492, 556, "#6b7a86")
    p.box(420, 236, 566, 300, "#ffffff", 6)
    p.box(420, 280, 566, 292, "#2f8fb3")
    french.lettering(p, 493, 258, "うみのえき", 22, INK)
    p.box(150, 500, 434, 690, "#8a5230", 16)  # the brown suitcase
    p.box(150, 582, 434, 598, "#6b3c20")
    for x in (196, 370):
        p.box(x, 500, x + 22, 690, "#6b3c20")
        p.box(x - 2, 576, x + 24, 604, "#e6bf5a", 4)
    p.arc(292, 502, 44, 34, 180, 360, "#6b3c20", 13)
    p.glow(292, 440, 120, "#ffffff", 150)
    for i in range(9):  # the white shell on top of it
        a = math.radians(200 + i * 17.5)
        p.line([(292, 494), (292 + 74 * math.cos(a), 494 + 78 * math.sin(a))], "#fff6ee" if i % 2 else "#f3d9cf", 19)
    p.box(270, 484, 314, 500, "#f3d9cf", 5)
    for x, y in ((520, 640), (552, 662), (84, 664)):
        p.soft(lambda q, x=x, y=y: q.oval(x, y, 24, 6, "#b7a780"), 130, 2)


@scene("ohanami-no-obento")
def _(p, rnd):
    p.sky("#a7dcef", "#eef9f3", 0.6)
    p.hill(430, 12, "#86bf6a", 0.8)
    p.line([(70, 470), (96, 300), (180, 170), (330, 90)], "#6a4637", 40)
    p.line([(100, 300), (30, 190)], "#6a4637", 24)
    p.line([(180, 180), (420, 170), (560, 110)], "#6a4637", 18)
    for x, y, r, n in ((60, 120, 90, 90), (210, 70, 100, 110), (370, 80, 100, 110), (520, 110, 90, 90), (330, 190, 60, 50)):
        blossoms(p, rnd, x, y, r, n)
    p.box(0, 470, W, H, "#7db35f")
    p.poly([(60, 520), (540, 520), (620, 728), (-20, 728)], "#4a90c9")
    for i in range(1, 6):
        p.line([(60 + i * 80, 520), (-20 + i * 107, 728)], "#6fabd9", 3)
    p.box(130, 500, 470, 690, "#7d1f22", 14)  # the lunch box
    p.box(144, 514, 456, 676, "#b5322f", 8)
    p.box(152, 522, 298, 668, "#2b2022", 4)
    p.box(304, 522, 448, 592, "#2b2022", 4)
    p.box(304, 598, 448, 668, "#2b2022", 4)
    onigiri(p, 190, 566, 0.72, -6)
    onigiri(p, 262, 572, 0.72, 9)
    onigiri(p, 226, 632, 0.72, 2)
    for i, x in enumerate((326, 366, 406)):  # rolled egg
        p.box(x - 17, 532 + (i % 2) * 5, x + 19, 580 + (i % 2) * 5, "#ffd24d", 9)
        p.arc(x + 1, 556 + (i % 2) * 5, 10, 14, 0, 300, "#e0a21c", 4)
    for x, y in ((326, 624), (358, 640), (332, 652)):
        p.dot(x, y, 13, "#d62839")
        p.poly([(x - 9, y - 11), (x + 9, y - 11), (x, y - 4)], "#4f9d48")
    for x, y in ((398, 628), (426, 646), (400, 654)):
        p.dot(x, y, 17, "#5fa04a")
        p.dot(x - 7, y - 7, 9, "#7cbf5c")
    p.dog(520, 700, 0.95, "#fdf6ea", "#d39a5a")  # Momo, waiting
    petals(p, rnd, 46, 60, 700, "#fbc6d6")


@scene("tanabata-no-negai")
def _(p, rnd):
    p.sky("#101a4a", "#3c3f86", 0.85)
    p.stars(rnd, 160, 640)
    for i in range(420):  # the river of stars
        t = rnd.random()
        x, y = -30 + 660 * t, 520 - 470 * t + rnd.gauss(0, 34)
        p.dot(x, y, rnd.choice([0.9, 1.3, 1.9, 2.6]), rnd.choice(["#fff8e0", "#d8e2ff", "#ffe0ef"]))
    p.soft(lambda q: q.line([(-30, 520), (630, 50)], "#aab8ff", 100), 70, 26)
    for x, y, c in ((150, 170, "#ffe9a0"), (470, 410, "#bfe4ff")):  # the two who meet
        p.glow(x, y, 60, c, 190)
        for a in range(0, 180, 45):
            at = tilted(x, y, a)
            ln = 30 if a % 90 == 0 else 15
            p.poly([at(-ln, 0), at(0, -5), at(ln, 0), at(0, 5)], c)
    p.box(0, 640, W, H, "#1a1f3f")
    bamboo(p, 516, 728, 130, 24, "#5fa35a", "#3f7d43", "#86c47a")
    p.line([(516, 150), (470, 70), (400, 40)], "#5fa35a", 9)
    for x, y, ex, ey in ((516, 250, 330, 196), (516, 370, 372, 330), (516, 480, 340, 470), (516, 200, 600, 140), (516, 420, 600, 380)):
        p.line([(x, y), ((x + ex) / 2, min(y, ey) - 8), (ex, ey)], "#5fa35a", 6)
        for t in (0.35, 0.7, 1):
            leaves(p, x + (ex - x) * t, y + (ey - y) * t - 8 * (1 - t), 0.9, "#7cc06c", rnd.uniform(-20, 20))
    for x, y, c in ((342, 214, "#f26a8d"), (408, 238, "#ffd166"), (384, 350, "#7bdff2"), (450, 372, "#ffffff"), (352, 490, "#b8f2a0"), (424, 498, "#f7a072"), (300 + 288, 170, "#ffd166")):
        at = tilted(x, y, rnd.uniform(-9, 9))
        p.line([at(0, 0), at(0, 22)], "#ffffff", 2)
        p.poly([at(-14, 20), at(14, 20), at(14, 96), at(-14, 96)], c)
        for k in range(4):
            p.line([at(-1, 34 + k * 14), at(2, 42 + k * 14)], INK, 2.4)
    p.person(170, 712, 1.16, SKIN, "#fdfdfd", "#34508a", HAIR, long_hair=True, skirt=True, arms=(10, 88))
    at = tilted(226, 500, 8)
    p.poly([at(-14, 0), at(14, 0), at(14, 74), at(-14, 74)], "#f26a8d")


@scene("yuki-no-hi-no-boushi")
def _(p, rnd):
    p.sky("#9db9d6", "#eaf2f8", 0.7)
    p.hill(430, 22, "#d6e4ef", 0.5)
    for x, s in ((40, 1.1), (120, 0.8), (500, 1.2), (570, 0.9)):
        p.pine(x, 470, s, "#4b6f78")
        p.soft(lambda q, x=x, s=s: q.poly([(x, 470 - 150 * s), (x - 16 * s, 470 - 108 * s), (x + 16 * s, 470 - 108 * s)], "#ffffff"), 210)
    p.box(200, 290, 420, 440, "#c96f4a")  # the school
    p.poly([(180, 294), (226, 236), (394, 236), (440, 294)], "#ffffff")
    for x in (222, 282, 342):
        p.box(x, 318, x + 40, 360, "#ffe3a1", 3)
    p.box(288, 384, 332, 440, "#6b3c2a", 3)
    p.hill(476, 10, "#f7fbfe", 1.2)
    p.dot(300, 600, 108, "#ffffff")  # the snowman
    p.soft(lambda q: q.dot(338, 622, 84, "#c5d8e8"), 90, 18)
    p.dot(300, 440, 74, "#ffffff")
    p.soft(lambda q: q.dot(326, 456, 54, "#c5d8e8"), 90, 14)
    for k in (-1, 1):
        p.dot(300 + k * 25, 430, 8, INK)
        p.line([(300 + k * 92, 560), (300 + k * 184, 500), (300 + k * 214, 508)], "#6b4630", 9)
        p.line([(300 + k * 184, 500), (300 + k * 198, 472)], "#6b4630", 7)
    p.poly([(296, 446), (300, 462), (246, 460)], "#f08a24")
    for i in range(6):
        a = math.radians(35 + i * 22)
        p.dot(300 + 38 * math.cos(a), 446 + 34 * math.sin(a), 4.5, INK)
    p.box(232, 494, 368, 520, "#d8412f", 12)
    p.poly([(330, 512), (364, 508), (376, 590), (342, 594)], "#d8412f")
    p.oval(300, 386, 122, 24, "#e7bd63")  # the summer straw hat
    p.pie(300, 384, 66, 72, 180, 360, "#f0cd7c")
    p.box(234, 366, 366, 384, "#3b7dbd")
    p.poly([(364, 370), (420, 352), (410, 376), (432, 392), (366, 384)], "#3b7dbd")
    for y in (330, 344):
        p.arc(300, y + 34, 60, 48, 200, 340, "#d3a548", 2.4)
    p.snow(rnd, 150, 720)


# ---- A2 ----------------------------------------------------------------------------------------


@scene("kyoto-no-mikkakan")
def _(p, rnd):
    p.sky("#f6c48a", "#fdeed3", 0.6)
    p.dot(420, 170, 60, "#fff3cf")
    p.hill(330, 24, "#d08a5a", 0.3)
    p.hill(370, 18, "#b56b4a", 2.0)
    for k, (base, w) in enumerate(((210, 46), (268, 60), (330, 76))):  # a far pagoda
        p.box(120 - w * 0.5, base - 14, 120 + w * 0.5, base + 34, "#7a4636")
        p.poly([(120 - w * 1.25, base - 8), (120 - w * 0.5, base - 30), (120 + w * 0.5, base - 30), (120 + w * 1.25, base - 8)], "#4a2f33")
    p.line([(120, 184), (120, 130)], "#4a2f33", 5)
    for x0, x1, wall in ((-30, 210, "#8a5a3c"), (390, 640, "#7c4f36")):  # the old lane
        p.poly([(x0, 330), (x1, 330 + (60 if x0 < 0 else 60)), (x1, 640), (x0, 700)] if x0 < 0 else
               [(x0, 390), (x1, 330), (x1, 700), (x0, 640)], wall)
    p.poly([(-30, 300), (236, 376), (222, 410), (-30, 372)], "#3f3a45")
    p.poly([(630, 300), (364, 376), (378, 410), (630, 372)], "#3f3a45")
    for x, y, h in ((20, 420, 190), (112, 434, 160), (424, 434, 160), (506, 420, 190)):
        shoji(p, x, y, 66, h, "#ffe2a0", "#4a2c1e", 3, 5)
    p.poly([(206, 640), (394, 640), (640, 728), (-40, 728)], "#a8a29a")
    p.poly([(206, 440), (394, 440), (394, 646), (206, 646)], "#d9b27c")
    p.glow(300, 470, 110, "#fff3cf", 170)
    for i in range(4):
        y = 660 + i * 20
        p.line([(180 - i * 50, y), (420 + i * 50, y)], "#8f8981", 3)
    lantern(p, 214, 448, 0.72, "#fff3dc", word="宿")
    lantern(p, 388, 448, 0.72, "#fff3dc", word="茶")
    for x, y, s in ((470, 60, 1.2), (560, 110, 1.4), (400, 30, 1.0), (590, 40, 1.3), (520, 160, 1.0), (330, 20, 0.8)):  # maple
        for a in range(-90, 271, 60):
            at = tilted(x, y, a + 12, s)
            p.poly([at(0, -7), at(38, 0), at(0, 7)], rnd.choice(["#d8412f", "#e4672f", "#c22f2a"]))
    for _ in range(12):
        x, y, r = rnd.uniform(60, 560), rnd.uniform(150, 690), rnd.uniform(0, 90)
        for a in range(0, 360, 60):
            at = tilted(x, y, a + r, 0.34)
            p.poly([at(0, -7), at(38, 0), at(0, 7)], "#d8412f")
    p.person(300, 690, 1.02, SKIN, "#3f7f86", "#2f3550", "#5a3826", long_hair=True)
    p.box(270, 546, 330, 612, "#e9a23b", 14)
    p.box(280, 572, 320, 602, "#c98420", 6)


@scene("kieta-dorayaki")
def _(p, rnd):
    p.box(0, 0, W, H, "#efe0c2")
    for x in range(0, W, 100):
        p.box(x, 0, x + 4, 460, "#dfcba5")
    p.box(0, 96, W, 112, "#8a5a36")
    for i, c in enumerate(("#d86f8c", "#7da35b", "#e8b04a", "#6f8fc0", "#d86f8c")):
        p.box(44 + i * 112, 44, 110 + i * 112, 98, c, 8)
        p.box(40 + i * 112, 38, 114 + i * 112, 54, "#fff8ea", 6)
    p.box(380, 150, 560, 470, "#6f8a5a")  # the back door is open
    p.box(396, 166, 560, 470, "#bfe3ee")
    p.box(396, 380, 560, 470, "#8fbf6c")
    p.poly([(380, 150), (330, 176), (330, 500), (380, 470)], "#9b6b3f")
    p.dot(342, 336, 6, "#e6bf5a")
    p.box(0, 460, W, H, "#c08a55")
    for y in (500, 560, 630):
        p.line([(0, y), (W, y)], "#a87443", 3)
    p.oval(200, 470, 150, 34, "#ffffff")  # the plate, one crumb left
    p.oval(200, 466, 118, 23, "#e8edf0")
    p.dot(168, 464, 6, "#a9652b")
    p.dot(228, 470, 4, "#a9652b")
    p.dot(204, 462, 5, "#a9652b")
    for i, (x, y) in enumerate(((440, 500), (392, 528), (440, 556), (384, 588), (432, 620), (372, 652), (424, 690))):
        p.oval(x, y, 15, 12, "#5b3a22")
        for dx in (-13, 0, 13):
            p.dot(x + dx, y - 16 - (3 if dx == 0 else 0), 5, "#5b3a22")
    x, y = 214, 330  # the glass and what it finds
    p.line([(286, 402), (366, 482)], "#6b3c20", 26)
    p.dot(x, y, 112, "#3b3f4a")
    p.dot(x, y, 98, "#e6f5f8")
    p.oval(x, y + 24, 76, 30, "#8a4a1e")
    p.oval(x, y + 6, 78, 30, "#4a1f16")
    p.oval(x, y - 14, 78, 34, "#b5702f")
    p.soft(lambda q: q.oval(x - 18, y - 24, 40, 12, "#e3a35a"), 160, 6)
    p.pie(x + 74, y - 6, 26, 26, 0, 360, "#e6f5f8")  # a bite
    p.arc(x, y, 82, 82, 200, 250, "#ffffff", 7)
    french.lettering(p, 92, 610, "？", 92, "#d8412f")
    french.lettering(p, 236, 640, "？", 60, "#8a5a36")


@scene("fujisan-no-asahi")
def _(p, rnd):
    p.sky("#2b3a78", "#ffb36b", 0.55)
    p.stars(rnd, 60, 170)
    p.glow(420, 330, 230, "#fff0b8", 220)
    p.dot(420, 336, 62, "#fff6d6")
    for i in range(16):
        at = tilted(420, 336, i * 22.5)
        p.soft(lambda q, at=at: q.poly([at(80, -4), at(230, -14), at(230, 14), at(80, 4)], "#ffe7a6"), 70, 3)
    for y, c in ((360, "#f7c9a8"), (392, "#f2b7a4"), (424, "#dca0ab")):  # a sea of clouds
        for i in range(9):
            p.oval(i * 80 + (y % 50) - 20, y, 74, 26, c)
        p.box(0, y, W, y + 60, c)
    p.poly([(0, 470), (120, 452), (250, 478), (360, 540), (480, 640), (620, 700), (620, H), (0, H)], "#7a3b36")
    p.poly([(0, 520), (140, 500), (260, 540), (380, 620), (500, 728), (0, 728)], "#5e2b2c")
    for _ in range(40):
        x = rnd.uniform(0, 420)
        p.oval(x, rnd.uniform(560 + x * 0.25, 720), rnd.uniform(8, 20), rnd.uniform(5, 10), rnd.choice(["#7a3b36", "#4a2022"]))
    torii(p, 150, 500, 0.62, "#f0e6da", "#4a2022")
    for x, base, s, top, legs in ((250, 540, 0.92, "#e4572e", "#2b3350"), (330, 590, 0.86, "#f3c44f", "#3b4a3f")):
        p.person(x, base, s, SKIN, top, legs, HAIR, arms=(24, 40))
        p.box(x - 32 * s, base - 150 * s, x + 6 * s, base - 88 * s, "#2f6f8f", 10 * s)
    p.line([(293, 440), (300, 566)], "#c99a5b", 7)  # his father's stick
    for y in (470, 492, 514):
        p.line([(289, y), (301, y)], "#6b3c20", 3)
    p.line([(372, 490), (384, 622)], "#c99a5b", 6)


@scene("shima-no-toudai")
def _(p, rnd):
    p.sky("#0f1b33", "#34506b", 0.7)
    for x, y, s in ((90, 90, 1.3), (300, 50, 1.6), (520, 110, 1.4), (200, 160, 1.1), (430, 180, 1.0)):
        p.cloud(x, y, s, "#26374f")
    p.soft(lambda q: q.poly([(388, 214), (-60, 60), (-60, 330)], "#fff3b0"), 170, 6)
    p.soft(lambda q: q.poly([(388, 214), (640, 150), (640, 290)], "#fff3b0"), 120, 6)
    p.sea(rnd, 440, "#17364f", "#7fb0c8", 70)
    for k in range(4):  # big waves
        y = 470 + k * 52
        pts = [(x, y + 20 * math.sin(x / 46 + k * 1.7)) for x in range(-10, W + 20, 10)]
        p.poly([*pts, (W + 10, H), (-10, H)], ("#1d4562", "#215172", "#1a3f5b", "#16354d")[k])
        p.line(pts, "#cfe6f0", 3)
        if k == 1:  # the little boat that lost its way
            at = tilted(120, 494, -11)
            p.poly([at(-66, -8), at(74, -8), at(50, 28), at(-48, 28)], "#f4f1ea")
            p.poly([at(-66, -8), at(74, -8), at(69, 2), at(-60, 2)], "#d8412f")
            p.poly([at(-30, -46), at(18, -46), at(24, -8), at(-30, -8)], "#dfe7ec")
            p.poly([at(-22, -38), at(10, -38), at(12, -20), at(-22, -20)], "#ffd98a")
            p.line([at(-6, -46), at(-6, -84)], "#dfe7ec", 4)
    p.poly([(270, 728), (290, 600), (330, 560), (450, 548), (540, 580), (620, 640), (620, 728)], "#2a2f3a")
    p.poly([(346, 560), (360, 268), (416, 268), (430, 560)], "#f4f1ea")
    for y, h in ((330, 44), (430, 48)):
        a = (y - 268) / 292 * 14
        p.poly([(360 - a, y), (416 + a, y), (418 + a, y + h), (358 - a, y + h)], "#d8412f")
    p.box(344, 252, 432, 270, "#7d8896", 3)
    p.box(362, 196, 414, 254, "#fff3b0", 4)
    p.glow(388, 224, 80, "#fff8cf", 220)
    p.pie(388, 198, 34, 34, 180, 360, "#d8412f")
    p.box(376, 510, 402, 560, "#5b3a26", 3)
    p.rain(rnd, 200, "#bcd3e2", 720, 110)
    for x, c in ((306, "#e8a04a"), (478, "#f4f1ea"), (520, "#4a4a55")):  # some of the island's cats
        p.cat(x, 606 if x < 400 else 590, 0.42, c)


@scene("kitsune-no-men")
def _(p, rnd):
    p.sky("#1a1440", "#4a2a5e", 0.8)
    p.stars(rnd, 60, 240)
    torii(p, 300, 560, 1.35, "#c8372b", "#241a2c")
    p.box(0, 552, W, H, "#2d2036")
    p.poly([(190, 556), (410, 556), (560, 728), (40, 728)], "#5a4252")
    for k in (-1, 1):
        p.line([(300 + k * 300, 90), (300 + k * 150, 170), (300, 196)], "#120e26", 4)
    for x, y, s in ((36, 190, 0.92), (124, 246, 0.8), (564, 190, 0.92), (476, 246, 0.8), (200, 276, 0.66), (400, 276, 0.66)):
        lantern(p, x, y, s, word="祭" if s > 0.85 else None)
    p.glow(300, 440, 210, "#ffb45e", 150)
    # The mask: white, with red lines, drawn as the old paper ones are.
    for k in (-1, 1):
        p.poly([(300 + k * 128, 262), (300 + k * 134, 396), (300 + k * 30, 344)], "#fbf7ef")
        p.poly([(300 + k * 116, 296), (300 + k * 118, 372), (300 + k * 60, 344)], "#d8412f")
    p.poly([(168, 392), (214, 338), (300, 322), (386, 338), (432, 392), (412, 478), (352, 560), (300, 606), (248, 560), (188, 478)], "#fbf7ef")
    for k in (-1, 1):
        p.poly([(300 + k * 34, 446), (300 + k * 60, 416), (300 + k * 104, 404), (300 + k * 84, 440), (300 + k * 56, 454)], "#d8412f")
        p.poly([(300 + k * 42, 442), (300 + k * 64, 424), (300 + k * 92, 414), (300 + k * 76, 436), (300 + k * 56, 446)], INK)
        for j in range(3):
            p.line([(300 + k * 46, 540 + j * 13), (300 + k * (112 - j * 12), 512 + j * 19)], "#d8412f", 4)
        p.dot(300 + k * 128, 420, 7, "#e6bf5a")
        p.line([(300 + k * 128, 420), (300 + k * 142, 520)], "#d8412f", 5)
        p.dot(300 + k * 142, 528, 11, "#e6bf5a")
    p.poly([(300, 344), (314, 374), (300, 402), (286, 374)], "#d8412f")
    p.oval(300, 566, 17, 12, INK)
    p.arc(300, 574, 28, 16, 20, 160, "#d8412f", 4)
    robe(p, 300, 716, 0.52, "#3b5ea8", "#2c4885", "#f3c44f")


@scene("momotarou")
def _(p, rnd):
    p.sky("#8fd3ea", "#f3f8e2", 0.6)
    p.dot(486, 110, 50, "#fff0b8")
    p.peaks([(100, 180, 190), (270, 130, 220), (470, 210, 200)], 410, "#7eab88", None)
    p.hill(396, 14, "#8fc268", 0.6)
    p.poly([(236, 400), (330, 400), (520, 560), (640, 728), (-40, 728), (90, 560)], "#4fa3cf")
    for i in range(16):
        y = rnd.uniform(430, 720)
        x = rnd.uniform(300 - (y - 380) * 0.8, 300 + (y - 380) * 0.8)
        p.line([(x, y), (x + rnd.uniform(24, 60), y)], "#d5eff9", 4)
    p.soft(lambda q: q.oval(300, 636, 170, 26, "#1f5f86"), 120, 8)
    for x, y, r, c in ((222, 510, 128, "#f39aa8"), (378, 510, 128, "#f7b0b0"), (300, 520, 140, "#f7a6ad")):  # the great peach
        p.dot(x, y, r, c)
    p.soft(lambda q: q.dot(236, 470, 74, "#ffd9c2"), 190, 24)
    p.soft(lambda q: q.dot(400, 560, 80, "#e2607c"), 130, 24)
    p.line([(300, 388), (280, 450), (276, 520), (288, 590), (306, 646)], "#dc6f86", 6)
    p.poly([(296, 398), (190, 330), (150, 356), (214, 398)], "#5fa04a")
    p.poly([(306, 398), (400, 316), (452, 340), (390, 392)], "#4f8f42")
    p.line([(300, 400), (302, 360)], "#6b4630", 11)
    for y in (612, 640, 668):
        p.arc(300, y, 176 + (y - 612), 24, 20, 160, "#e6f6fb", 5)
    # On the bank: the dog, the monkey and the pheasant he will meet.
    p.dog(76, 470, 0.62, "#ffffff", "#e8d6bd", "#3b7dbd")
    s, x, b = 0.62, 530, 476
    p.line([(x + 34 * s, b - 20 * s), (x + 84 * s, b - 30 * s), (x + 80 * s, b - 96 * s)], "#8a5a36", 9 * s)
    p.oval(x, b - 50 * s, 42 * s, 52 * s, "#8a5a36")
    p.dot(x - 4 * s, b - 124 * s, 38 * s, "#8a5a36")
    for k in (-1, 1):
        p.dot(x - 4 * s + k * 38 * s, b - 126 * s, 12 * s, "#e8b48f")
        p.dot(x - 4 * s + k * 12 * s, b - 126 * s, 4.5 * s, INK)
        p.oval(x + k * 24 * s, b - 6 * s, 20 * s, 9 * s, "#8a5a36")
    p.oval(x - 4 * s, b - 114 * s, 25 * s, 22 * s, "#e8b48f")
    for k in (-1, 1):
        p.dot(x - 4 * s + k * 11 * s, b - 122 * s, 4.5 * s, INK)
    x, y = 210, 250  # the pheasant, flying over
    p.poly([(x - 30, y + 4), (x - 150, y - 8), (x - 146, y + 6), (x - 34, y + 18)], "#a3672f")
    p.oval(x, y + 6, 44, 20, "#2f7f62")
    p.dot(x + 44, y - 8, 15, "#27578f")
    p.dot(x + 48, y - 8, 7, "#d8412f")
    p.poly([(x + 56, y - 12), (x + 76, y - 6), (x + 56, y - 2)], "#f2c14e")
    p.poly([(x - 20, y), (x - 50, y - 74), (x + 10, y - 60), (x + 22, y - 2)], "#46987a")


@scene("tsuru-no-ongaeshi")
def _(p, rnd):
    p.sky("#1f2d50", "#6f86ab", 0.75)
    moon(p, 420, 150, 58, "#fdf6dc", 110)
    p.peaks([(80, 270, 180), (250, 230, 200), (560, 280, 200)], 450, "#46587c", "#c9d6e6")
    for x, s in ((40, 1.1), (560, 1.0)):
        p.pine(x, 500, s, "#2c3a55")
    p.box(0, 470, W, H, "#e8eff6")
    p.hill(478, 10, "#f5f9fc", 0.9)
    p.box(56, 400, 290, 560, "#5b4030")  # the poor man's house, one window lit
    p.poly([(16, 412), (90, 292), (256, 292), (330, 412)], "#f7fbfe")
    p.poly([(30, 416), (316, 416), (326, 430), (20, 430)], "#7a5a3c")
    p.glow(172, 486, 100, "#ffd27a", 170)
    shoji(p, 120, 442, 104, 104, "#ffe4a3", "#4a2f20", 4, 4)
    p.poly([(150, 546), (156, 478), (164, 466), (196, 462), (206, 446), (212, 462), (196, 478), (200, 546)], "#8b6a46")  # a shadow with a long neck
    x, y = 392, 330  # the crane
    p.poly([(x - 10, y + 6), (x - 196, y - 96), (x - 160, y - 34), (x - 178, y - 24), (x - 130, y + 6), (x - 146, y + 18), (x - 70, y + 40)], "#ffffff")
    p.poly([(x - 196, y - 96), (x - 160, y - 34), (x - 178, y - 24), (x - 130, y + 6), (x - 146, y + 18), (x - 110, y + 26), (x - 128, y - 24)], "#20242e")
    p.poly([(x + 10, y + 4), (x + 150, y - 150), (x + 136, y - 78), (x + 156, y - 72), (x + 118, y - 16), (x + 134, y - 6), (x + 54, y + 36)], "#ffffff")
    p.poly([(x + 150, y - 150), (x + 136, y - 78), (x + 156, y - 72), (x + 118, y - 16), (x + 134, y - 6), (x + 98, y + 12), (x + 108, y - 62)], "#20242e")
    p.poly([(x - 60, y + 26), (x, y - 12), (x + 58, y + 10), (x + 20, y + 52), (x - 40, y + 60)], "#ffffff")
    p.line([(x + 44, y + 14), (x + 96, y + 40), (x + 128, y + 26)], "#ffffff", 15)
    p.line([(x + 74, y + 34), (x + 104, y + 42), (x + 124, y + 32)], "#20242e", 9)
    p.dot(x + 134, y + 22, 13, "#ffffff")
    p.pie(x + 134, y + 18, 13, 12, 180, 360, "#d8412f")
    p.poly([(x + 144, y + 18), (x + 184, y + 26), (x + 144, y + 30)], "#8d7a4a")
    for d in (0, 9):
        p.line([(x - 44, y + 50 + d), (x - 118, y + 74 + d)], "#20242e", 4)
    pts = []  # the cloth that shines like the moon
    for i in range(41):
        pts.append((190 + i * 11, 600 + 34 * math.sin(i / 6.5)))
    p.soft(lambda q: q.poly([(a, b + 12) for a, b in pts] + [(a, b + 76) for a, b in reversed(pts)], "#8fa3c4"), 150, 6)
    p.poly(pts + [(a, b + 62) for a, b in reversed(pts)], "#fdf0c2")
    p.soft(lambda q: q.poly([(a, b + 12) for a, b in pts] + [(a, b + 26) for a, b in reversed(pts)], "#f3cf6b"), 180)
    p.soft(lambda q: q.poly([(a, b + 40) for a, b in pts] + [(a, b + 46) for a, b in reversed(pts)], "#d8412f"), 190)
    p.snow(rnd, 170, 720)


@scene("kaguyahime")
def _(p, rnd):
    p.sky("#0c1f33", "#1f4a4c", 0.85)
    p.stars(rnd, 70, 300)
    moon(p, 300, 190, 118, "#fdf3c4", 130)
    for x, y, r in ((262, 160, 18), (338, 214, 24), (322, 140, 11)):
        p.soft(lambda q, x=x, y=y, r=r: q.dot(x, y, r, "#e4d193"), 110, 4)
    for x, w in ((30, 26), (96, 20), (150, 14), (452, 14), (506, 22), (570, 28)):
        bamboo(p, x, 728, 0, w, "#2f6b4f", "#1d4a38", "#4a8c68")
    for x, y in ((52, 90), (110, 220), (30, 330), (500, 130), (560, 260), (480, 360), (150, 60), (450, 40)):
        leaves(p, x, y, 1.0, "#3f8a5c", 0 if x < 300 else 40)
    p.box(0, 690, W, H, "#16302a")
    # The one stalk that shone, cut open.
    p.glow(300, 560, 230, "#ffe07a", 220)
    p.box(222, 610, 378, 728, "#7fae4f", 10)
    p.box(236, 610, 256, 728, "#a5cf6e")
    p.box(216, 676, 384, 690, "#567d33", 6)
    p.oval(300, 610, 78, 22, "#fff3b0")
    p.oval(300, 610, 62, 15, "#ffe07a")
    p.poly([(222, 610), (222, 470), (262, 430), (240, 604)], "#7fae4f")
    # The girl, no bigger than a hand, in many robes.
    for k, c in enumerate(("#7a2f63", "#b5476f", "#e07a86", "#f6c1a8", "#fff3dc")):
        w = 74 - k * 10
        p.poly([(300 - 26, 500), (300 + 26, 500), (300 + w, 612), (300 - w, 612)], c)
    p.box(272, 440, 328, 590, HAIR, 26)
    p.poly([(284, 500), (316, 500), (330, 612), (270, 612)], "#d8412f")
    p.dot(300, 470, 26, SKIN)
    p.pie(300, 464, 31, 30, 180, 360, HAIR)
    p.box(269, 462, 278, 540, HAIR, 4)
    p.box(322, 462, 331, 540, HAIR, 4)
    for _ in range(46):
        a, d = rnd.uniform(0, 6.283), rnd.uniform(70, 210)
        p.dot(300 + d * math.cos(a), 540 + d * 0.75 * math.sin(a), rnd.uniform(1.4, 3.4), "#fff0a8")


@scene("manjuu-kowai")
def _(p, rnd):
    p.box(0, 0, W, H, "#28517a")
    for i in range(12):  # rays behind the storyteller, like an old playbill
        at = tilted(300, 420, i * 30 + 15)
        p.poly([at(0, 0), at(760, -100), at(760, 100)], "#336594")
    p.box(0, 560, W, H, "#b98a55")
    p.box(0, 552, W, 568, "#8a5f36")
    for i, ch in enumerate("こわい！"):
        french.lettering(p, 524, 96 + i * 74, ch, 60, "#fff3dc")
    p.oval(270, 614, 220, 46, "#7d2a55")  # the cushion
    p.oval(270, 600, 220, 44, "#a83b70")
    # A man on his knees, hands up, hiding from a mountain of sweet buns.
    p.poly([(150, 610), (190, 430), (330, 430), (392, 610)], "#3f6f58")
    p.oval(270, 598, 128, 34, "#3f6f58")
    p.poly([(238, 430), (302, 430), (270, 500)], "#fff3dc")
    p.box(196, 520, 346, 552, "#d9a441", 4)
    p.dot(270, 366, 56, SKIN)
    p.pie(270, 350, 60, 50, 180, 360, HAIR)
    p.oval(270, 300, 14, 20, HAIR)
    for k in (-1, 1):
        p.line([(270 + k * 66, 452), (270 + k * 120, 400), (270 + k * 100, 330)], "#3f6f58", 38)
        p.dot(270 + k * 98, 318, 20, SKIN)
        p.dot(270 + k * 21, 362, 13, "#ffffff")
        p.dot(270 + k * 19, 364, 5, INK)
        p.line([(270 + k * 10, 338), (270 + k * 32, 332)], HAIR, 5)
    p.oval(270, 396, 13, 16, "#7a2320")
    p.poly([(330, 322), (342, 344), (320, 342)], "#bfe3f2")
    p.dot(331, 346, 11, "#bfe3f2")
    for row, (n, y) in enumerate(((5, 694), (4, 650), (3, 606), (2, 562))):
        for i in range(n):
            x = 460 - (n - 1) * 34 + i * 68 - 0
            c = "#fff8ea" if (i + row) % 3 else "#c98a55"
            p.oval(x, y, 38, 28, c)
            p.dot(x, y - 14, 6, "#d8412f" if (i + row) % 3 else "#8a4f2a")
            for k in (-1, 1):  # they look a little pleased with themselves
                p.arc(x + k * 13, y + 2, 5, 4, 180, 360, INK, 2.6)
            p.arc(x, y + 6, 8, 6, 20, 160, INK, 2.6)
    p.oval(460, 540 - 14, 38, 28, "#fff8ea")
    p.dot(460, 512, 6, "#d8412f")
    p.oval(90, 660, 46, 12, "#1f3f5e")
    p.box(60, 612, 120, 660, "#e9f0f3", 12)
    p.oval(90, 614, 29, 8, "#6f9e45")


# ---- B1 ----------------------------------------------------------------------------------------


@scene("shuuden-no-otoko")
def _(p, rnd):
    p.box(0, 0, W, H, "#39424f")
    p.box(0, 0, W, 60, "#c9d2d8")
    p.box(60, 18, 540, 32, "#fffbe0", 6)
    p.glow(300, 30, 250, "#fff8d0", 90)
    p.box(-10, 110, 610, 380, "#8d9aa6", 16)
    for x0, x1 in ((20, 290), (310, 580)):  # night outside the windows
        p.box(x0, 130, x1, 360, "#111a33", 12)
        for _ in range(20):
            x, y = rnd.uniform(x0 + 12, x1 - 40), rnd.uniform(200, 346)
            p.box(x, y, x + rnd.uniform(8, 34), y + 5, rnd.choice(["#ffcf6b", "#ff9d5c", "#9fd0ff"]), 2)
    moon(p, 500, 176, 20)
    p.box(0, 82, W, 92, "#e6ebee", 4)
    for x in range(40, 600, 86):  # hand straps
        p.line([(x, 90), (x, 134)], "#f1ede2", 5)
        p.arc(x, 152, 18, 18, 0, 360, "#f6f1e4", 6)
    p.box(0, 396, W, 520, "#2f7f86", 14)
    p.box(0, 508, W, 590, "#256a71", 12)
    for x in (150, 300, 450):
        p.line([(x, 400), (x, 586)], "#1f5a60", 3)
    p.box(0, 588, W, 640, "#59636f")
    p.box(0, 640, W, H, "#7d8792")
    x, b = 176, 700  # the man in grey, head down
    for k in (-1, 1):
        p.line([(x + k * 24, 556), (x + k * 28, 600), (x + k * 28, 676)], "#2a2f3a", 34)
        p.box(x + k * 30 - 24, 672, x + k * 30 + 24, b, INK, 8)
    p.poly([(x - 66, 590), (x - 62, 404), (x - 30, 380), (x + 30, 380), (x + 62, 404), (x + 66, 590)], "#7f8791")
    p.poly([(x - 18, 380), (x + 18, 380), (x, 440)], "#f1f1ee")
    p.line([(x, 440), (x, 586)], "#666d77", 4)
    for k in (-1, 1):
        p.line([(x + k * 54, 414), (x + k * 66, 500), (x + k * 26, 542)], "#737b85", 32)
        p.dot(x + k * 18, 546, 14, SKIN)
    p.dot(x, 340, 38, SKIN)
    p.pie(x, 334, 44, 42, 170, 370, "#4a4a50")
    p.box(x - 44, 326, x + 44, 344, "#4a4a50", 8)
    p.glow(420, 500, 130, "#ffd98a", 150)  # the paper bag he leaves behind
    p.poly([(354, 440), (486, 440), (494, 584), (346, 584)], "#d9b27c")
    p.poly([(486, 440), (510, 456), (514, 572), (494, 584)], "#b98f59")
    for k in (396, 444):
        p.arc(k, 440, 18, 28, 180, 360, "#8a6238", 5)
    for dx in (0, 46):  # small red rain boots
        p.box(378 + dx, 384, 410 + dx, 452, "#d8252f", 8)
        p.box(378 + dx, 384, 410 + dx, 396, "#ffffff", 4)
    p.poly([(354, 440), (486, 440), (486, 462), (354, 462)], "#cda46b")


@scene("zashikiwarashi-no-yado")
def _(p, rnd):
    p.box(0, 0, W, H, "#2b201c")
    p.box(0, 0, W, 70, "#1c1512")
    p.poly([(0, 728), (600, 728), (390, 470), (210, 470)], "#6b4a30")  # the long corridor
    for i in range(1, 8):
        p.line([(210 + i * 22.5, 470), (i * 75, 728)], "#533823", 3)
    for k in (0, 1):  # paper doors on both sides
        for (xa, ya, yb), (xc, yc, yd) in (((0, 60, 728), (96, 130, 612)), ((106, 138, 600), (204, 210, 474))):
            f = (lambda x: x) if k == 0 else (lambda x: W - x)
            p.poly([(f(xa), ya), (f(xc), yc), (f(xc), yd), (f(xa), yb)], "#c9a877" if k == 0 else "#b89766")
            for t in (0.25, 0.5, 0.75):
                x = xa + (xc - xa) * t
                p.line([(f(x), ya + (yc - ya) * t), (f(x), yb + (yd - yb) * t)], "#3d281b", 4)
            for t in (0.2, 0.4, 0.6, 0.8):
                p.line([(f(xa), ya + (yb - ya) * t), (f(xc), yc + (yd - yc) * t)], "#3d281b", 4)
    p.glow(300, 340, 210, "#ffd98a", 200)
    p.box(210, 216, 390, 470, "#ffe9b4")  # the last room, its door a little open
    shoji(p, 210, 216, 66, 254, "#ffdf9c", "#3d281b", 2, 6)
    shoji(p, 324, 216, 66, 254, "#ffdf9c", "#3d281b", 2, 6)
    p.box(200, 206, 400, 220, "#3d281b")
    # The child of the house: a bobbed head and a red kimono, looking out.
    p.soft(lambda q: robe(q, 300, 478, 0.86, "#d8342f", "#a82420", "#f3c44f"), 245)
    p.box(278, 306, 322, 344, HAIR, 10)
    p.dot(300, 328, 16, SKIN)
    p.pie(300, 318, 23, 20, 180, 360, HAIR)
    p.box(278, 312, 322, 322, HAIR)
    p.soft(lambda q: q.poly([(276, 470), (324, 470), (430, 728), (170, 728)], "#ffe9b4"), 110, 8)
    for x, y, s in ((300, 540, 0.7), (322, 578, 0.8), (290, 622, 0.95), (326, 672, 1.1)):  # small wet steps, coming nearer
        p.soft(lambda q, x=x, y=y, s=s: (q.oval(x, y, 9 * s, 14 * s, "#2b1a10"),
                                         [q.dot(x + d * s, y - 19 * s, 3.2 * s, "#2b1a10") for d in (-8, -3, 3, 8)]), 170)
    p.dot(452, 640, 25, "#d8342f")  # her thread ball
    for a in (0, 60, 120):
        p.arc(452, 640, 25, 10 + a / 12, a, a + 170, "#ffe08a", 4)
    p.arc(452, 640, 12, 25, 0, 360, "#6fc0b0", 4)


@scene("saigo-no-sentou")
def _(p, rnd):
    p.box(0, 0, W, H, "#dfeef0")
    p.box(0, 40, W, 380, "#7ec4e2")  # the painting on the wall: Fuji, always clear
    p.cloud(110, 120, 0.8)
    p.cloud(500, 100, 0.6)
    fuji(p, 300, 330, 230, "#3f78b5", spread=1.5)
    p.box(0, 318, W, 380, "#3f9bc4")
    for i in range(16):
        x = rnd.uniform(0, 560)
        p.line([(x, 330 + i * 3), (x + 34, 330 + i * 3)], "#cdeaf4", 3)
    for x, s in ((40, 0.62), (92, 0.46), (548, 0.7), (500, 0.44)):
        p.pine(x, 340, s, "#2f6b4f")
    p.box(0, 28, W, 44, "#8a5a36")
    for y in range(384, 470, 28):  # tiles
        for x in range(0, W, 28):
            p.box(x + 1, y + 1, x + 27, y + 27, "#ffffff" if (x // 28 + y // 28) % 2 else "#cfe4e8", 2)
    p.box(0, 466, W, 494, "#6f9fb0")
    p.box(0, 490, W, H, "#56b3c4")
    for _ in range(26):
        x, y = rnd.uniform(0, 560), rnd.uniform(506, 716)
        p.soft(lambda q, x=x, y=y: q.line([(x, y), (x + rnd.uniform(20, 60), y)], "#e2f6f9", 4), 150)
    for x, c, towel in ((138, "#d7d9dc", "#ffffff"), (300, HAIR, "#f3c44f"), (456, "#8d8f94", "#e88f9a")):  # three who come every day
        p.poly([(x - 60, 580), (x - 50, 530), (x - 18, 512), (x + 18, 512), (x + 50, 530), (x + 60, 580)], SKIN)
        p.dot(x, 480, 36, SKIN)
        p.pie(x, 474, 40, 38, 175, 365, c)
        p.box(x - 30, 430, x + 30, 446, towel, 5)
        p.soft(lambda q, x=x: q.oval(x, 582, 84, 12, "#e2f6f9"), 210, 2)
    for dx in (-190, -60, 90, 210):  # steam
        pts = [(300 + dx + 18 * math.sin(t / 3 + dx), 520 - t * 11) for t in range(0, 24)]
        p.soft(lambda q, pts=pts: q.line(pts, "#ffffff", 34), 80, 14)
    p.oval(300, 672, 62, 15, "#f2b632")  # a yellow washing bowl afloat
    p.pie(300, 672, 62, 46, 0, 180, "#f2b632")
    p.oval(300, 672, 50, 10, "#d99a1c")
    p.box(284, 648, 326, 672, "#ffffff", 5)


@scene("kaizoku-no-chizu")
def _(p, rnd):
    p.sky("#0d1f3d", "#2b5a78", 0.6)
    p.stars(rnd, 90, 280)
    moon(p, 300, 140, 74, "#fff3cf", 120)
    for x, w, h in ((40, 150, 90), (200, 90, 46), (470, 200, 110)):
        p.oval(x, 320, w, h, "#16324a")
    p.sea(rnd, 320, "#1f4f6b", "#a8d5e4", 40)
    p.soft(lambda q: q.poly([(262, 320), (338, 320), (390, 480), (210, 480)], "#fff3cf"), 120, 8)
    p.poly([(120, 372), (236, 372), (214, 408), (142, 408)], "#3a2418")  # an old sea lords' boat
    p.box(176, 262, 182, 374, "#3a2418")
    p.poly([(140, 268), (220, 268), (226, 356), (134, 356)], "#e9dcc0")
    p.dot(180, 312, 26, "#22304a")
    french.lettering(p, 180, 312, "上", 30, "#e9dcc0")
    p.poly([(420, 470), (440, 330), (500, 250), (620, 220), (620, 480)], "#232833")  # the cave
    p.pie(540, 440, 44, 80, 180, 360, "#0a0d14")
    p.box(496, 438, 584, 480, "#0a0d14")
    p.glow(540, 430, 34, "#ffb84d", 200)
    at = tilted(292, 572, -5)  # the map
    p.poly([at(-222, -124), at(-80, -132), at(90, -122), at(226, -130), at(218, 0), at(228, 126), at(60, 134), at(-90, 124),
            at(-226, 132), at(-216, 10)], "#b98f56")
    p.poly([at(-212, -116), at(-80, -122), at(90, -112), at(214, -120), at(206, 0), at(216, 116), at(60, 124), at(-90, 114),
            at(-214, 122), at(-204, 10)], "#ead3a0")
    for cx, cy, w, h in ((-130, -40, 52, 30), (-60, 54, 40, 24), (110, 20, 66, 44)):
        pts = [at(cx + w * math.cos(a / 10 * 6.283) * (1 + 0.13 * math.sin(a * 2.4)), cy + h * math.sin(a / 10 * 6.283)) for a in range(10)]
        p.poly(pts, "#9dac6b")
        p.line([*pts, pts[0]], "#5b4228", 4)
    path = [(-126, -36), (-90, 0), (-62, 44), (-20, 66), (30, 60), (70, 30), (100, 14)]
    for a, b in zip(path, path[1:]):
        for t in (0.15, 0.55):
            q0 = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            q1 = (a[0] + (b[0] - a[0]) * (t + 0.25), a[1] + (b[1] - a[1]) * (t + 0.25))
            p.line([at(*q0), at(*q1)], "#b5322f", 5)
    for d in (-1, 1):
        p.line([at(112 - 15, 8 - 15 * d), at(112 + 15, 8 + 15 * d)], "#b5322f", 8)
    p.arc(*at(-160, 72), 24, 24, 0, 360, "#b5322f", 4)
    french.lettering(p, *at(-160, 72), "上", 28, "#b5322f")
    for k in range(3):
        x, y = -30 + k * 44, -70 + (k % 2) * 16
        p.arc(*at(x, y), 14, 9, 180, 360, "#5b7f86", 3)
        p.arc(*at(x + 26, y), 12, 8, 180, 360, "#5b7f86", 3)
    p.dot(*at(168, -78), 20, "#8a5a36")
    p.dot(*at(168, -78), 15, "#f4e6c4")
    p.poly([at(168, -92), at(173, -78), at(163, -78)], "#b5322f")
    p.poly([at(168, -64), at(173, -78), at(163, -78)], INK)


@scene("chuumon-no-ooi-ryouriten")
def _(p, rnd):
    p.sky("#1c2f3a", "#4a6560", 0.7)
    for x, s in ((20, 2.3), (92, 1.7), (520, 1.8), (590, 2.4), (160, 1.3), (450, 1.3)):
        p.pine(x, 560, s, "#1d3632")
    p.box(0, 540, W, H, "#2a3a2c")
    p.box(130, 190, 470, 610, "#e9dcc0")  # a fine western restaurant, in the middle of nowhere
    p.poly([(96, 200), (300, 84), (504, 200)], "#5a2b2b")
    p.box(110, 192, 490, 212, "#3e1d1f")
    p.box(168, 224, 432, 284, "#1f4a3c", 6)
    french.lettering(p, 300, 254, "山猫軒", 42, "#f3d27a")
    for x in (150, 396):
        p.box(x, 330, x + 54, 440, "#4a2f20", 4)
        p.box(x + 6, 336, x + 48, 434, "#ffd27a", 3)
        p.box(x + 25, 336, x + 29, 434, "#4a2f20")
        p.box(x + 6, 382, x + 48, 386, "#4a2f20")
    p.glow(300, 470, 130, "#ffd27a", 120)
    p.box(222, 316, 378, 610, "#4a2f20", 6)
    p.box(234, 328, 366, 610, "#0d0b10", 4)
    for k in (-1, 1):  # two big eyes behind the door
        p.glow(300 + k * 32, 430, 40, "#b9e04a", 170)
        p.oval(300 + k * 32, 430, 23, 25, "#d7f05a")
        p.oval(300 + k * 32, 430, 6, 22, INK)
        p.poly([(300 + k * 56, 372), (300 + k * 50, 336), (300 + k * 22, 366)], "#2c2730")
    p.poly([(290, 462), (310, 462), (300, 474)], "#5a4a55")
    p.arc(300, 470, 40, 34, 20, 160, "#e9e2d0", 4)
    for i in range(7):
        a = math.radians(32 + i * 19)
        x, y = 300 + 40 * math.cos(a), 470 + 34 * math.sin(a)
        p.poly([(x - 5, y - 2), (x + 5, y - 2), (x, y + 10)], "#f6f1e4")
    p.poly([(234, 328), (180, 352), (180, 634), (234, 610)], "#7a4a2c")  # the door leaf
    p.dot(192, 490, 7, "#f3d27a")
    p.box(262, 610, 338, 626, "#6b6458")
    p.box(244, 624, 356, 642, "#7d7568")
    for i in range(24):
        x, y = rnd.uniform(0, W), rnd.uniform(560, 716)
        p.oval(x, y, 10, 5, rnd.choice(["#b5702f", "#8a4a26", "#c9963f"]))
    for x, c, s in ((226, "#8a6a3c", 0.86), (374, "#6f7a4a", 0.86)):  # the two hunters, from behind
        p.person(x, 706, s, SKIN, c, "#3b2f28", "#4a3324", arms=(4, 6))
        p.oval(x, 706 - 188 * s, 38 * s, 8 * s, c)
        p.pie(x, 706 - 188 * s, 24 * s, 24 * s, 180, 360, c)
        p.line([(x - 30, 604), (x + 30, 520)], "#2b2326", 8)
    p.box(398, 540, 552, 640, "#6b4630", 5)
    p.box(404, 546, 546, 634, "#f4ecd8", 3)
    p.box(468, 640, 482, 712, "#6b4630")
    french.lettering(p, 475, 576, "どうぞ", 32, INK)
    p.poly([(436, 604), (436, 616), (504, 616), (504, 624), (524, 610), (504, 596), (504, 604)][::-1], "#b5322f")


@scene("kumo-no-ito-to-toshishun")
def _(p, rnd):
    p.sky("#bfe9e2", "#f6f1d4", 0.32)
    p.box(0, 250, W, H, "#4a1420")
    for y in range(250, 728, 4):
        t = (y - 250) / 478
        p.box(0, y, W, y + 4, "#%02x%02x%02x" % (int(92 - 60 * t), int(30 - 20 * t), int(44 - 24 * t)))
    for i in range(10):  # the floor of heaven
        p.oval(i * 68 - 10, 246, 56, 24, "#e9f6ee")
    p.box(0, 196, W, 246, "#8fd0c4")
    for x, s in ((90, 1.0), (300, 1.45), (500, 1.1)):  # lotus
        p.oval(x, 226, 78 * s, 14 * s, "#4f9d72")
        for a, c in ((-64, "#f3a9c0"), (64, "#f3a9c0"), (-34, "#f7c3d3"), (34, "#f7c3d3"), (0, "#fde6ec")):
            at = tilted(x, 220, a, s)
            p.poly([at(-13, 0), at(-16, -34), at(0, -68), at(16, -34), at(13, 0)], c)
    p.glow(300, 170, 90, "#fff6cf", 120)
    for i in range(9):  # flames far below
        x = 20 + i * 70
        h = rnd.uniform(60, 130)
        p.poly([(x - 34, 728), (x - 20, 728 - h * 0.5), (x - 4, 728 - h), (x + 12, 728 - h * 0.45), (x + 34, 728)], "#d8412f")
        p.poly([(x - 18, 728), (x - 2, 728 - h * 0.6), (x + 16, 728)], "#f6a13b")
    p.glow(300, 700, 210, "#ff7a3b", 90)
    p.line([(300, 226), (300, 690)], "#f2f4f7", 3)  # one thread
    p.glow(300, 380, 60, "#ffffff", 70)
    x, y = 300, 330  # the spider he once let live
    for k in (-1, 1):
        for j, (a, b) in enumerate(((-18, -34), (-6, -14), (8, 12), (18, 34))):
            p.line([(x, y + a * 0.5), (x + k * 26, y + a - 8), (x + k * 38, y + b)], "#e6bf5a", 3.4)
    p.oval(x, y + 10, 14, 17, "#e6bf5a")
    p.dot(x, y - 10, 9, "#e6bf5a")

    def climber(cx, cy, s, body, hands=1):
        for k in (-1, 1):
            p.line([(cx + k * 13 * s, cy - 40 * s), (cx + k * 26 * s, cy - 76 * s), (cx + k * 3, cy - (112 + k * 12) * s)], body, 11 * s)
            p.line([(cx + k * 9 * s, cy + 8 * s), (cx + k * 25 * s, cy + 36 * s), (cx + k * 5 * s, cy + 66 * s)], body, 13 * s)
        p.box(cx - 19 * s, cy - 48 * s, cx + 19 * s, cy + 18 * s, body, 9 * s)
        p.dot(cx, cy - 66 * s, 16 * s, body)

    climber(300, 510, 1.0, "#e8c3a0")
    p.box(279, 508, 321, 532, "#5b3a4a", 4)
    p.pie(300, 440, 18, 16, 180, 360, HAIR)
    for cx, cy, s in ((302, 664, 0.62), (298, 736, 0.62)):
        climber(cx, cy, s, "#1c0a12")
    for x in (90, 160, 236, 372, 446, 520):  # and all who saw it too
        p.dot(x, 676, 12, "#1c0a12")
        p.line([(x, 690), (x + (12 if x < 300 else -12), 640)], "#1c0a12", 8)
        p.box(x - 14, 686, x + 14, 728, "#1c0a12", 6)


@scene("yukionna-to-houichi")
def _(p, rnd):
    p.sky("#0e1830", "#31466b", 0.85)
    moon(p, 128, 120, 42, "#e9f0fb", 100)
    p.peaks([(60, 260, 200), (300, 190, 240), (560, 250, 200)], 470, "#22314f", "#b9cbe4")
    for x, s in ((30, 1.6), (110, 1.2), (560, 1.6)):
        p.pine(x, 540, s, "#17233c")
    p.box(0, 500, W, H, "#c9d8ea")
    p.hill(520, 14, "#dde8f4", 0.7)
    x, b = 376, 640  # the snow woman, white as the night around her
    p.glow(x, 380, 200, "#cfe4ff", 130)
    p.poly([(x - 34, 330), (x + 34, 330), (x + 62, 470), (x + 104, 640), (x + 150, 690), (x - 128, 690), (x - 78, 620), (x - 58, 470)], "#f6faff")
    p.poly([(x - 8, 430), (x + 8, 430), (x + 34, 684), (x + 6, 684)], "#cfdff2")
    p.box(x - 40, 262, x + 40, 420, "#10131f", 30)
    p.poly([(x + 30, 300), (x + 150, 360), (x + 210, 350), (x + 130, 410), (x + 36, 430)], "#10131f")  # hair in the wind
    p.poly([(x - 26, 336), (x + 26, 336), (x + 40, 450), (x - 40, 450)], "#f6faff")
    p.box(x - 42, 420, x + 42, 456, "#a9c4e6", 5)
    p.dot(x, 290, 34, "#fdfdff")
    p.pie(x, 282, 40, 38, 178, 362, "#10131f")
    p.line([(x - 6, 308), (x + 6, 308)], "#c2405a", 4)
    p.line([(x - 34, 356), (x - 96, 380), (x - 134, 340)], "#f6faff", 28)
    p.poly([(x - 150, 336), (x - 118, 336), (x - 100, 430), (x - 140, 424)], "#e6effa")
    p.dot(x - 140, 328, 11, "#fdfdff")
    for i in range(70):  # her breath
        t = rnd.random()
        p.dot(x - 60 - t * 330, 310 + 60 * math.sin(t * 5) + rnd.gauss(0, 10 + 34 * t), rnd.uniform(1.4, 4), "#ffffff")
    # Hoichi and his biwa, small in the snow, with letters written all over him.
    x, b = 140, 700
    p.oval(x, b - 14, 78, 24, "#5a4a78")
    p.poly([(x - 56, b - 12), (x - 34, b - 118), (x + 34, b - 118), (x + 56, b - 12)], "#5a4a78")
    p.dot(x, b - 146, 32, "#eac7a4")
    for dx, dy, ch in ((-12, -160, "空"), (10, -158, "無"), (0, -138, "色")):
        french.lettering(p, x + dx, b + dy, ch, 14, "#3a2a2a")
    at = tilted(x + 14, b - 58, -34)
    p.oval(x + 6, b - 52, 36, 30, "#a3622e")
    p.poly([at(-20, -20), at(94, -7), at(94, 7), at(-20, 20)], "#a3622e")
    p.line([at(-20, -4), at(100, -2)], "#f3e2bd", 1.6)
    p.line([at(-20, 4), at(100, 2)], "#f3e2bd", 1.6)
    p.dot(x + 2, b - 46, 10, "#eac7a4")
    p.dot(x + 78, b - 104, 10, "#eac7a4")
    p.snow(rnd, 190, 720)


@scene("hitofusa-no-budou")
def _(p, rnd):
    p.box(0, 0, W, H, "#e8d9bd")
    p.box(60, 40, 540, 430, "#ffffff", 4)  # the window over the harbour
    p.box(76, 56, 524, 416, "#8fd0ea")
    p.cloud(180, 120, 0.7)
    p.cloud(430, 96, 0.5)
    p.box(76, 270, 524, 416, "#1f66b8")
    for _ in range(26):
        x, y = rnd.uniform(84, 480), rnd.uniform(280, 408)
        p.line([(x, y), (x + rnd.uniform(10, 34), y)], "#9ccbf0", 3)
    for x, s, c in ((190, 1.0, "#b5322f"), (400, 0.72, "#24303f")):  # ships, white above and red below
        p.poly([(x - 74 * s, 292), (x + 80 * s, 292), (x + 60 * s, 322), (x - 60 * s, 322)], c)
        p.poly([(x - 74 * s, 284), (x + 82 * s, 284), (x + 80 * s, 296), (x - 73 * s, 296)], "#ffffff")
        p.box(x - 40 * s, 262, x + 34 * s, 284, "#ffffff", 3)
        for m in (-34, 26):
            p.line([(x + m * s, 284), (x + m * s, 180 + 40 * (1 - s))], "#5b4030", 4)
            p.poly([(x + (m + 3) * s, 190 + 40 * (1 - s)), (x + (m + 44) * s, 254), (x + (m + 3) * s, 256)], "#fdf6e6")
    p.box(292, 56, 308, 416, "#ffffff")
    p.box(76, 228, 524, 240, "#ffffff")
    for y, x, r in ((56, 470, 20), (74, 500, 24), (110, 512, 22), (60, 540, 24), (150, 520, 18), (190, 528, 16), (90, 556, 20), (130, 556, 18)):
        p.dot(x, y, r, "#6f9e45")  # the vine at the window
    p.box(0, 440, W, H, "#9b6b3f")
    p.box(0, 430, W, 456, "#b98550")
    at = tilted(130, 610, -8)  # paper with the sea on it, and two colours
    p.poly([at(-108, -76), at(108, -76), at(108, 82), at(-108, 82)], "#fffdf6")
    p.poly([at(-94, 4), at(94, 4), at(94, 66), at(-94, 66)], "#2f7fd0")
    p.poly([at(-40, -8), at(44, -8), at(30, 14), at(-28, 14)], "#d8252f")
    p.line([at(0, -8), at(0, -54)], INK, 3)
    p.poly([at(4, -52), at(34, -14), at(4, -14)], "#f3e2bd")
    for x, y, a, c in ((222, 690, -16, "#1f66b8"), (250, 652, -30, "#c2203a")):
        t = tilted(x, y, a)
        p.poly([t(-38, -11), t(38, -11), t(38, 11), t(-38, 11)], c)
        p.poly([t(-14, -11), t(16, -11), t(16, 11), t(-14, 11)], "#fff8ea")
    x0, y0 = 420, 500  # one bunch of grapes in a white hand
    p.line([(620, 494), (512, 492)], "#f7e3d3", 40)
    for a, b in (((512, 482), (446, 494)), ((512, 496), (442, 508)), ((512, 508), (456, 520))):
        p.line([a, b], "#f7e3d3", 14)
    p.box(560, 464, 620, 526, "#ffffff", 8)
    p.line([(x0 + 16, 494), (x0, 540)], "#6b4630", 9)
    p.poly([(x0, 524), (x0 - 72, 486), (x0 - 92, 530), (x0 - 56, 560), (x0 - 16, 552)], "#6f9e45")
    p.line([(x0 - 4, 530), (x0 - 70, 522)], "#4f7a2f", 3)
    rows = [(5, 560), (5, 586), (4, 612), (4, 638), (3, 662), (2, 686), (1, 706)]
    for r, (n, y) in enumerate(rows):
        for i in range(n):
            x = x0 + 2 - (n - 1) * 16 + i * 32
            p.dot(x, y, 20, "#5b2a7a" if (i + r) % 2 else "#6f3a92")
            p.dot(x - 6, y - 7, 5, "#c9a6e0")


# ---- B2 ----------------------------------------------------------------------------------------


@scene("wagahai-wa-neko-de-aru")
def _(p, rnd):
    p.box(0, 0, W, H, "#c9b48a")
    p.box(0, 0, W, 500, "#d9c79f")
    shoji(p, 30, 60, 250, 380, "#f7efda", "#5b3a26", 4, 6)
    p.box(320, 60, 570, 440, "#8a6440")  # the teacher's shelves
    for r in range(4):
        y = 150 + r * 94
        x = 332
        while x < 548:
            w = rnd.uniform(12, 26)
            h = rnd.uniform(54, 78)
            p.box(x, y - h, x + w, y, rnd.choice(["#7a2f2b", "#2f4a5e", "#c9a24a", "#3f5a3c", "#e6d9b8", "#5a3a5e"]), 2)
            x += w + 2
        p.box(320, y, 570, y + 9, "#5b3a26")
    p.box(0, 500, W, H, "#a9b077")  # straw mats
    for y in (560, 640):
        p.box(0, y, W, y + 8, "#5e6b3a")
    p.poly([(20, 620), (580, 620), (600, 656), (0, 656)], "#6b3f26")
    p.box(0, 652, W, 700, "#54301c")
    cat(p, 300, 624, 1.36, "#c8a878", "#d8b23a", belly="#efe0c0")
    for k in (-1, 1):  # his stripes
        for j in range(3):
            p.line([(300 + k * 88, 482 + j * 40), (300 + k * 56, 490 + j * 40)], "#8a6a40", 9)
        p.line([(300 + k * 20, 320), (300 + k * 15, 350)], "#8a6a40", 9)
    p.line([(300, 316), (300, 350)], "#8a6a40", 9)
    # A moustache fit for a professor, and a high collar.
    for k in (-1, 1):
        p.poly([(300, 424), (300 + k * 40, 414), (300 + k * 76, 420), (300 + k * 98, 396), (300 + k * 88, 436), (300 + k * 46, 446)], "#3a2a20")
        p.poly([(300 + k * 4, 462), (300 + k * 58, 452), (300 + k * 66, 482), (300 + k * 10, 500)], "#fdf8ec")
    p.poly([(300, 484), (270, 468), (270, 506)], "#7a2f2b")
    p.poly([(300, 484), (330, 468), (330, 506)], "#7a2f2b")
    p.dot(300, 486, 9, "#5a1f1e")
    p.box(66, 604, 176, 622, "#f7efda", 2)
    p.box(60, 590, 170, 606, "#fffaf0", 2)
    p.line([(120, 596), (206, 520)], "#7a4a2c", 8)
    p.poly([(120, 598), (128, 582), (136, 590)], INK)
    p.box(452, 584, 520, 622, "#2b2f38", 8)
    p.oval(486, 584, 30, 8, "#10131f")


@scene("botchan")
def _(p, rnd):
    p.sky("#f4b268", "#fdebc4", 0.55)
    p.dot(300, 210, 118, "#e4572e")
    p.hill(334, 10, "#5f8a5e", 0.4)
    p.box(236, 236, 364, 300, "#f4f0e4")  # the castle on its hill
    p.poly([(204, 246), (240, 206), (360, 206), (396, 246)], "#3b4452")
    p.box(258, 158, 342, 206, "#f4f0e4")
    p.poly([(234, 168), (264, 128), (336, 128), (366, 168)], "#3b4452")
    for x in (256, 290, 324):
        p.box(x, 262, x + 16, 284, "#3b4452")
    p.poly([(196, 340), (226, 296), (374, 296), (404, 340)], "#8f8a80")
    p.hill(372, 18, "#4a7550", 1.8)
    p.box(-10, 380, 180, 560, "#d8c39a")
    tiled_roof(p, 0, 160, 384, 60, "#4a4f5c", "#343844")
    p.box(430, 380, 620, 560, "#d8c39a")
    tiled_roof(p, 446, 610, 384, 60, "#4a4f5c", "#343844")
    for x in (24, 90, 458, 524):
        shoji(p, x, 414, 50, 90, "#fff2cf", "#5b3a26", 2, 4)
    p.box(0, 552, W, H, "#cdb389")
    # Botchan strides in, in the middle; Redshirt behind him on one side, his students on the other.
    p.person(300, 712, 1.5, SKIN, "#2f3f66", "#2f3f66", HAIR, arms=(70, 24), shoes="#6b3c20")
    p.poly([(282, 488), (318, 488), (300, 540)], "#ffffff")
    p.poly([(296, 496), (304, 496), (308, 540), (300, 552), (292, 540)], "#b5322f")
    p.box(258, 418, 342, 430, "#e9d9a6", 5)  # a straw boater
    p.box(272, 390, 328, 420, "#f0e2b4", 5)
    p.box(272, 408, 328, 419, "#22304a")
    p.box(366, 572, 446, 640, "#8a5230", 8)
    p.arc(406, 572, 16, 14, 180, 360, "#5b3216", 6)
    p.person(106, 690, 1.04, SKIN, "#d8252f", "#3b3b46", "#4a3324", arms=(52, 6))
    p.arc(97, 505, 9, 9, 0, 360, "#e6bf5a", 2.6)
    p.arc(116, 505, 9, 9, 0, 360, "#e6bf5a", 2.6)
    for x, b in ((484, 684), (540, 696)):
        p.person(x, b, 0.86, SKIN, "#20242e", "#20242e", HAIR, arms=(10, 60 if x > 500 else 8))
        p.box(x - 23, b - 182 * 0.86, x + 23, b - 168 * 0.86, "#20242e", 3)
    for x, y, t in ((210, 640, 0), (194, 694, 20), (426, 700, -14), (240, 700, 8), (380, 676, 30)):  # grasshoppers
        at = tilted(x, y, t, 0.8)
        p.poly([at(-26, 0), at(18, -8), at(26, 0), at(18, 8), at(-24, 6)], "#6f9e35")
        p.line([at(-6, 2), at(-18, -20), at(-32, 10)], "#4f7a22", 4)
        p.dot(*at(22, -2), 3, INK)


@scene("saigo-no-ikku")
def _(p, rnd):
    p.sky("#c9ccd2", "#efe9de", 0.5)
    p.box(0, 90, W, 520, "#efe6d4")
    p.box(0, 300, W, 316, "#4a3226")
    for x in (0, 150, 434, 584):
        p.box(x, 90, x + 18, 520, "#4a3226")
    p.poly([(-20, 100), (-20, 30), (620, 30), (620, 100)], "#3b3f4a")
    for x in range(-10, 620, 34):
        p.dot(x + 17, 100, 13, "#2b2e37")
        p.box(x + 14, 30, x + 19, 96, "#2f333d")
    p.box(168, 130, 434, 300, "#d8c39a")
    p.dot(301, 214, 52, "#4a3226")  # a plain crest that belongs to nobody
    p.dot(301, 214, 43, "#efe6d4")
    for a in range(0, 360, 90):
        at = tilted(301, 214, a)
        p.poly([at(0, -5), at(20, -17), at(37, 0), at(20, 17), at(0, 5)], "#4a3226")
    p.box(0, 510, W, H, "#e3dccb")  # raked white sand
    p.box(60, 440, 540, 516, "#8a6440")
    p.box(50, 430, 550, 450, "#a67c52")
    robe(p, 301, 446, 0.92, "#3a4660", "#2c3548", "#1f2533")  # the magistrate, high up
    for k in (-1, 1):
        p.poly([(301 + k * 18, 316), (301 + k * 74, 302), (301 + k * 60, 350), (301 + k * 24, 362)], "#59688a")
    for x in (122, 480):
        robe(p, x, 446, 0.72, "#6b6458", "#555045", "#3b3630")
        p.line([(x + 40, 330), (x + 40, 446)], "#5b3216", 6)
    for i in range(6):
        y = 540 + i * 30
        p.arc(300, y, 380, 26, 0, 180, "#cfc6b0", 3)
    # Ichi, on her knees, very straight, with one white sheet of paper.
    p.oval(300, 700, 110, 20, "#c4b99f")
    p.poly([(212, 700), (252, 590), (348, 590), (388, 700)], "#c2405a")
    p.oval(300, 690, 92, 20, "#c2405a")
    p.poly([(262, 600), (276, 544), (324, 544), (338, 600)], "#c2405a")
    for k in (-1, 1):
        p.line([(300 + k * 28, 560), (300 + k * 50, 612), (300 + k * 20, 638)], "#ad3650", 24)
    p.box(258, 586, 342, 618, "#f0c987", 4)
    p.box(270, 580, 330, 624, "#dfae5f", 4)
    p.dot(300, 512, 32, HAIR)
    p.dot(300, 478, 15, HAIR)
    p.box(292, 534, 308, 550, SKIN)
    p.poly([(316, 474), (344, 462), (340, 482)], "#e9a23b")
    at = tilted(300, 556, 0)  # laid on the sand before her
    p.poly([at(96, 60), at(156, 60), at(168, 104), at(100, 104)], "#fffdf6")
    for k in range(4):
        p.line([at(107 + k * 13, 67), at(110 + k * 14, 96)], INK, 2.4)


@scene("ginga-tetsudou-no-yoru")
def _(p, rnd):
    p.sky("#070d2b", "#2a2f6e", 0.9)
    p.stars(rnd, 220, 700)
    p.soft(lambda q: q.line([(620, 40), (330, 230), (120, 470), (-30, 640)], "#8ea2ff", 150), 60, 40)
    p.soft(lambda q: q.line([(620, 70), (330, 250), (120, 480), (-30, 640)], "#ffd9f0", 60), 70, 22)
    for _ in range(620):
        t = rnd.random()
        x = 620 - 650 * t
        y = 50 + 590 * t ** 1.35 + rnd.gauss(0, 40)
        p.dot(x, y, rnd.choice([0.8, 1.1, 1.6, 2.2]), rnd.choice(["#ffffff", "#cfd8ff", "#ffe6f2", "#fff3c4"]))
    p.glow(486, 130, 70, "#ffffff", 120)  # the cross of the north
    p.box(480, 70, 492, 214, "#f4f8ff", 4)
    p.box(446, 112, 526, 124, "#f4f8ff", 4)
    p.glow(90, 180, 60, "#ff4a4a", 170)  # the fire of the scorpion
    p.dot(90, 180, 11, "#ffb0a0")
    track = lambda t: (650 - 720 * t, 330 + 210 * t + 70 * math.sin(t * 3.1))
    for dy in (56, 70):
        p.soft(lambda q, dy=dy: q.line([(track(i / 40)[0], track(i / 40)[1] + dy) for i in range(41)], "#ffe9a8", 4), 200)
    for i in range(41):
        x, y = track(i / 40)
        p.soft(lambda q, x=x, y=y: q.line([(x - 5, y + 50), (x + 5, y + 78)], "#ffe9a8", 3), 120)
    for n in range(3):  # the little night train, seen from the side, going down the river of stars
        t0 = 0.46 + n * -0.16
        (x0, y0), (x1, y1) = track(t0 + 0.145), track(t0)
        ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
        at = tilted((x0 + x1) / 2, (y0 + y1) / 2, ang)
        ln = math.hypot(x1 - x0, y1 - y0) / 2 - 3
        p.poly([at(-ln, -34), at(-ln + 6, -44), at(ln - 6, -44), at(ln, -34), at(ln, 44), at(-ln, 44)], "#1f3b5e")
        p.poly([at(-ln, 26), at(ln, 26), at(ln, 32), at(-ln, 32)], "#e6bf5a")
        for k in range(3):
            c = -ln + ln * 2 * (k + 0.5) / 3
            p.poly([at(c - 13, -26), at(c + 13, -26), at(c + 13, 12), at(c - 13, 12)], "#ffdf8f")
            if (n, k) in ((0, 0), (0, 1)):
                p.dot(*at(c, -4), 7, HAIR)
                p.poly([at(c - 10, 12), at(c - 7, 2), at(c + 7, 2), at(c + 10, 12)], HAIR)
        for c in (-ln * 0.6, ln * 0.6):
            p.dot(*at(c, 50), 10, "#0b1020")
            p.dot(*at(c, 50), 5, "#8ea2c8")
    (x0, y0) = track(0.70)
    at = tilted(x0, y0, -12)  # the engine
    p.poly([at(-64, -18), at(46, -18), at(46, 40), at(-64, 40)], "#15233f")
    p.poly([at(6, -48), at(56, -48), at(56, 40), at(6, 40)], "#1f3b5e")
    p.poly([at(16, -38), at(44, -38), at(44, -8), at(16, -8)], "#ffdf8f")
    p.poly([at(-52, -48), at(-32, -48), at(-34, -18), at(-50, -18)], "#15233f")
    for c in (-44, -8, 32):
        p.dot(*at(c, 46), 14, "#0b1020")
        p.dot(*at(c, 46), 7, "#8ea2c8")
    p.glow(*at(-72, 8), 60, "#fff6c4", 220)
    p.dot(*at(-68, 8), 9, "#fff6c4")
    for i in range(6):
        p.soft(lambda q, i=i: q.dot(at(-42, 0)[0] + 24 + i * 30, at(-42, 0)[1] - 72 - i * 11 - 4 * (i % 2), 13 + i * 3.4, "#dfe6ff"), 110 - i * 13, 4)
    p.hill(664, 16, "#0a1026", 0.2)  # the hill where he fell asleep
    for i in range(40):
        x = i * 16
        p.line([(x, 676), (x + rnd.uniform(-7, 7), 676 - rnd.uniform(14, 44))], "#0a1026", 3)
    p.person(478, 700, 0.62, "#0a1026", "#0a1026", "#0a1026", "#0a1026", arms=(20, 90), shoes="#0a1026")


@scene("koe-wo-azukaru-mise")
def _(p, rnd):
    p.box(0, 0, W, H, "#2a1c22")
    p.box(24, 20, 576, 640, "#4a2f26")
    p.glow(300, 330, 330, "#ffbf6b", 110)
    glass = ["#4fb3bf", "#e07a5f", "#f2cc5b", "#81b29a", "#b58ad6", "#6fa8dc", "#e88fb0", "#c8e06f"]
    for r in range(5):  # thousands of bottles
        y = 122 + r * 104
        p.box(36, y, 564, y + 12, "#6b4432")
        p.box(36, y + 12, 564, y + 16, "#33201a")
        x = 58
        while x < 556:
            if not (196 < x < 404 and 2 <= r):
                c, w, h = rnd.choice(glass), rnd.uniform(13, 19), rnd.uniform(46, 72)
                p.soft(lambda q, x=x, y=y, c=c, w=w, h=h: (q.box(x - w, y - h, x + w, y, c, 8), q.box(x - 6, y - h - 14, x + 6, y - h + 6, c, 2)), 220)
                p.box(x - 7, y - h - 20, x + 7, y - h - 12, "#c99a5b", 2)
                p.soft(lambda q, x=x, y=y, w=w, h=h: q.box(x - w + 4, y - h + 8, x - w + 8, y - 10, "#ffffff", 2), 140)
                p.box(x - w + 3, y - h * 0.5, x + w - 3, y - h * 0.5 + 15, "#f4e6c4", 2)
            x += rnd.uniform(38, 48)
    p.box(0, 610, W, H, "#7a4a30")
    p.box(0, 600, W, 624, "#93603f")
    # The one bottle that holds her mother's voice.
    p.glow(300, 470, 190, "#ffe7a0", 230)
    p.soft(lambda q: (q.box(232, 424, 368, 604, "#7fd0e6", 34), q.box(276, 356, 324, 440, "#7fd0e6", 8)), 215)
    p.box(270, 336, 330, 364, "#c99a5b", 6)
    p.soft(lambda q: q.box(246, 446, 258, 580, "#ffffff", 6), 190)
    pts = [(250 + i * 5, 520 + 26 * math.sin(i / 1.6) * math.sin(i / 20 * math.pi)) for i in range(21)]
    p.glow(300, 520, 60, "#fff6cf", 220)
    p.line(pts, "#fff8dc", 5)
    p.line([(272, 352), (228, 392), (222, 420)], "#d8412f", 5)
    p.poly([(198, 416), (246, 416), (246, 482), (198, 482)], "#fff8ea")
    french.lettering(p, 222, 448, "母", 32, INK)
    for i in range(7):  # and what comes out of it
        t = i / 6
        x, y = 300 + 60 * math.sin(t * 5), 316 - t * 230
        p.soft(lambda q, x=x, y=y, t=t: q.dot(x, y, 8 - 3 * t, "#fff3c4"), int(230 - 120 * t))
        p.soft(lambda q, x=x, y=y, t=t: q.arc(x, y, 22 + 12 * t, 14 + 8 * t, 200, 340, "#fff3c4", 3), int(190 - 100 * t))
    for k in (-1, 1):  # two hands round it
        p.line([(300 + k * 190, 700), (300 + k * 120, 640), (300 + k * 78, 590)], "#6f7fa8", 52)
        p.oval(300 + k * 74, 566, 22, 34, SKIN)
        for j in range(4):
            p.line([(300 + k * 74, 546 + j * 15), (300 + k * 46, 536 + j * 16)], SKIN, 13)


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
