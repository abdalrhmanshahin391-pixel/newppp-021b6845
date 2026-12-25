"""Draws the Spanish shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of the
French and German story books (a picture filling the cover, a dark box near the foot with the title
in white capitals and the author under it). The pictures are drawn here from simple shapes, so
every cover is original artwork with no outside source. The drawing tools (the pen, people, houses,
skies) are those of scripts/french-books/build_covers.py.

Run from the repository root:  python3 scripts/spanish-books/build_covers.py [slug ...]
Needs Pillow with WebP support and the Liberation fonts.
"""

import importlib.util
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "spanish-books" / "books.json"
OUT = ROOT / "public" / "book-covers"

_spec = importlib.util.spec_from_file_location(
    "french_covers", ROOT / "scripts" / "french-books" / "build_covers.py"
)
french = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(french)

W, H, INK = french.W, french.H, french.INK
lettering = french.lettering


def scene(name):
    def keep(fn):
        french.SCENES["es-" + name] = fn
        return fn
    return keep


def tilted(cx, cy, degrees):
    """Turns points drawn flat around (0, 0) and puts them at (cx, cy)."""
    a = math.radians(degrees)
    return lambda x, y: (cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a))


def tiles(p, y0, y1, a, b, c, size=50):
    """A wall of Andalusian tiles: squares with a diamond and a dot."""
    y, row = y0, 0
    while y < y1:
        for i in range(W // size + 1):
            x = i * size
            p.box(x, y, x + size, y + size, a if (i + row) % 2 else b)
            m = size / 2
            p.poly([(x + m, y + 6), (x + size - 6, y + m), (x + m, y + size - 6), (x + 6, y + m)], c)
            p.dot(x + m, y + m, size * 0.13, a if (i + row) % 2 == 0 else b)
        y, row = y + size, row + 1


def guitar(p, x, y, s, turn, wood="#c77b30", dark="#5b3216"):
    at = tilted(x, y, turn)

    def disc(cx, cy, r, c):
        p.dot(*at(cx * s, cy * s), r * s, c)

    p.poly([at(-13 * s, -330 * s), at(13 * s, -330 * s), at(15 * s, -60 * s), at(-15 * s, -60 * s)], dark)
    p.poly([at(-24 * s, -400 * s), at(24 * s, -400 * s), at(16 * s, -326 * s), at(-16 * s, -326 * s)], dark)
    for k in (-1, 1):
        for i in range(3):
            disc(k * 29, -385 + i * 20, 6, "#e9d8a6")
    for r, c in ((0, dark), (-7, wood)):
        disc(0, -28, 74 + r, c)
        disc(0, 78, 98 + r, c)
        p.poly([at(-60 * s, 0), at(60 * s, 0), at(76 * s, 50 * s), at(-76 * s, 50 * s)], c)
    disc(0, -8, 37, "#e9d8a6")
    disc(0, -8, 30, "#2a160a")
    p.poly([at(-44 * s, 88 * s), at(44 * s, 88 * s), at(44 * s, 104 * s), at(-44 * s, 104 * s)], dark)
    for i in range(6):
        k = -10 + i * 4
        p.line([at(k * s, -330 * s), at(k * 1.5 * s, 94 * s)], "#f8f1dc", 1.6)


def moon(p, x, y, r, c="#fdf3cf", alpha=80):
    p.glow(x, y, r * 2.4, c, alpha)
    p.dot(x, y, r, c)


# ---- one picture per book ---------------------------------------------------------------------


@scene("un-gato-en-la-maleta")
def _(p, rnd):
    p.sky("#ffd9a0", "#fff4da", 0.6)
    p.box(0, 60, W, 400, "#7fc8e8", 0)  # the train window
    p.hill(330, 24, "#e9c46a", 0.3)
    p.hill(372, 16, "#8ab17d", 1.7, 1.8)
    for x, w in ((80, 60), (150, 46), (430, 64)):
        p.house(x, 330, w, 44, "#ffffff", "#d8694a", "#7fa7bd", 1, 2)
    p.dot(500, 130, 38, "#fff1b8")
    p.box(0, 390, W, H, "#b23a48")
    p.box(0, 384, W, 404, "#f4f1de")
    for x in (-8, 588):
        p.box(x, 40, x + 22, 404, "#f4f1de", 6)
    p.box(0, 36, W, 62, "#f4f1de")
    for x in range(0, W, 40):
        p.line([(x, 404), (x, 700)], "#a03240", 3)
    # the open suitcase and its passenger
    p.poly([(120, 440), (480, 440), (500, 320), (100, 320)], "#2f6b4f")
    p.poly([(140, 430), (460, 430), (476, 336), (124, 336)], "#dcebd5")
    p.box(150, 420, 330, 470, "#3a86ff", 16)
    p.cat(300, 500, 1.02, "#8a8d99")
    for k in (-1, 1):
        p.oval(300 + k * 20, 340, 12, 14, "#d9f99d")
        p.oval(300 + k * 20, 341, 4, 12, INK)
        for j in (-5, 2, 9):
            p.line([(300 + k * 22, 366 + j * 0.4), (300 + k * 78, 360 + j * 1.6)], "#ffffff", 2)
    p.poly([(292, 356), (308, 356), (300, 366)], "#f4978e")
    p.poly([(270, 300), (330, 300), (342, 262), (258, 262)], "#1d3557")  # a captain's cap
    p.oval(300, 302, 46, 9, "#0f1f38")
    p.dot(300, 282, 9, "#f2c14e")
    p.box(110, 460, 490, 660, "#3d8361", 22)
    for x in (180, 420):
        p.box(x - 12, 460, x + 12, 660, "#2f6b4f")
        p.box(x - 16, 500, x + 16, 526, "#f2c14e", 4)
    p.box(256, 520, 344, 580, "#2f6b4f", 10)
    p.oval(300, 552, 26, 12, "#9fb7c9")  # a tin of tuna
    p.poly([(322, 552), (340, 540), (340, 564)], "#9fb7c9")


@scene("el-piso-numero-6")
def _(p, rnd):
    p.sky("#f7d6bf", "#f2bfa0")
    tiles(p, 470, 660, "#ffffff", "#e8f1f5", "#2a6f97")
    p.box(0, 455, W, 472, "#2a6f97")
    p.box(0, 660, W, H, "#8c5a44")
    p.box(150, 110, 450, 668, "#5a2e1f", 6)
    p.box(168, 128, 432, 668, "#fbe3b0")  # the light of the party inside
    p.glow(300, 420, 160, "#fff6d6", 210)
    for x, y in ((205, 190), (260, 206), (320, 210), (380, 196)):
        p.poly([(x, y), (x + 34, y), (x + 17, y + 34)], ("#e63946", "#2a9d8f", "#f4a261")[(x // 10) % 3])
    p.line([(170, 176), (240, 198), (330, 206), (432, 180)], "#8c5a44", 3)
    for x, c, h, s in ((214, "#2a9d8f", "#3b2416", 0.72), (278, "#e76f51", "#d9d9d9", 0.66), (386, "#457b9d", "#22181c", 0.76)):
        p.person(x, 560, s, ("#f1c9a5", "#e0ac86", "#c98f6b")[x % 3], c, "#33415c", h, arms=(80, 60))
    p.box(180, 470, 420, 560, "#ffffff", 6)
    p.oval(300, 470, 92, 24, "#2b2b2b")
    p.oval(300, 466, 82, 19, "#f6b93b")
    for _ in range(26):
        p.dot(300 + rnd.uniform(-66, 66), 466 + rnd.uniform(-11, 11), rnd.uniform(3, 6), rnd.choice(("#d62828", "#6a994e", "#fff1c9")))
    p.poly([(432, 110), (548, 150), (548, 690), (432, 668)], "#9b4a2f")  # the door, open
    p.poly([(446, 150), (534, 180), (534, 380), (446, 366)], "#863d26")
    p.poly([(446, 400), (534, 416), (534, 640), (446, 622)], "#863d26")
    p.dot(450, 392, 9, "#f2c14e")
    p.dot(490, 270, 35, "#f6ead2")
    at = tilted(490, 270, 24)
    p.d.text((490 * french.S, 270 * french.S), "6", font=french.ImageFont.truetype(french.german.BOLD, 54 * french.S),
             fill=french.rgba("#1d3557"), anchor="mm")
    p.dot(*at(0, -29), 3, "#8c5a44")
    p.person(92, 700, 1.05, "#d2a07a", "#3a6ea5", "#2b2d42", "#17110f", arms=(12, 70))
    p.box(18, 600, 64, 690, "#e9c46a", 8)


@scene("la-tortilla-de-marcos")
def _(p, rnd):
    p.sky("#dff3e4", "#bfe3cf")
    tiles(p, 0, 330, "#f4fbf6", "#e4f4ea", "#9fd3b6", 60)
    p.box(0, 480, W, H, "#7a5236")
    p.box(0, 480, W, 500, "#5f3e28")
    p.box(40, 400, 560, 482, "#4a4e57", 10)
    for x in (110, 170, 430, 490):
        p.dot(x, 444, 13, "#d7dbe0")
    for x in (190, 300, 410):
        p.oval(x, 400, 60, 9, "#22252b")
    at = tilted(300, 356, -8)
    p.poly([at(140, -8), at(330, -16), at(330, 12), at(140, 16)], "#2b2d33")
    p.poly([at(-160, -30), at(160, -30), at(128, 34), at(-128, 34)], "#33363d")
    p.oval(300, 326, 162, 26, "#22252b")
    # the tortilla, in the air
    p.glow(290, 176, 130, "#fff1b8", 170)
    a2 = tilted(290, 176, 16)
    pts = [a2(132 * math.cos(math.radians(t)), 46 * math.sin(math.radians(t))) for t in range(0, 360, 6)]
    p.poly([(x, y + 32) for x, y in pts] + pts, "#d08a1d")
    p.poly([(x, y + 32) for x, y in pts], "#d08a1d")
    p.poly(pts, "#f6c445")
    for _ in range(16):
        t, r = rnd.uniform(0, 6.28), rnd.uniform(0.1, 0.8)
        x, y = a2(132 * r * math.cos(t), 46 * r * math.sin(t))
        p.oval(x, y, rnd.uniform(7, 15), rnd.uniform(4, 7), rnd.choice(("#e0a02b", "#b9761a", "#fbe08a")))
    for x0, y0, x1, y1 in ((120, 120, 96, 86), (460, 120, 490, 90), (110, 250, 78, 268), (470, 250, 500, 272)):
        p.line([(x0, y0), (x1, y1)], "#ffffff", 5)
    for x, y in ((90, 640), (150, 660), (118, 610)):
        p.oval(x, y, 36, 26, "#c9975b")
        p.dot(x - 10, y - 5, 3, "#8f6a3c")
        p.dot(x + 12, y + 6, 3, "#8f6a3c")
    p.oval(470, 630, 50, 46, "#e3a23c")  # an onion
    for dx in (-24, 0, 24):
        p.arc(470 + dx * 0.4, 630, 22 + abs(dx) * 0.3, 46, 0, 360, "#c07f22", 3)
    p.poly([(458, 590), (482, 590), (470, 556)], "#c07f22")
    for x in (270, 330):
        p.oval(x, 634, 25, 33, "#f7e3cf")


@scene("el-paraguas-amarillo")
def _(p, rnd):
    p.sky("#6c7a89", "#b8c4cc", 0.8)
    for i, h in enumerate((300, 380, 330, 410, 350, 300)):
        p.house(-30 + i * 112, 560, 106, h, ("#8d99a6", "#7e8a97", "#98a4b0")[i % 3], "#5c6773", "#c3ccd4", 5, 2)
    p.box(0, 556, W, H, "#59636e")
    p.rain(rnd, 170, "#e6eef4", 700, 130)
    for x, y, r in ((120, 640, 60), (470, 660, 74), (300, 690, 90)):
        p.soft(lambda q, x=x, y=y, r=r: q.oval(x, y, r, r * 0.16, "#dfe9f0"), 120)
    p.glow(300, 350, 170, "#ffe066", 120)
    for x, s, sk, top, leg, hair, lh, sq in (
        (206, 0.8, "#c98f6b", "#e76f51", "#3d405b", "#22181c", True, True),
        (398, 0.88, "#f1c9a5", "#1d4e89", "#1b3a63", "#e4e4e4", False, False),
        (300, 0.95, "#f1c9a5", "#8d99ae", "#2b2d42", "#6b3e26", True, False),
    ):
        p.person(x, 672, s, sk, top, leg, hair, long_hair=lh, skirt=sq, arms=(10, 10) if x != 300 else (10, 92))
    p.person(252, 676, 0.5, "#c98f6b", "#2a9d8f", "#33415c", "#22181c", arms=(96, 96))
    p.line([(346, 500), (346, 330)], "#6b3e26", 8)
    p.pie(300, 400, 232, 200, 180, 360, "#ffc300")
    for i in range(6):
        p.pie(300 - 193.3 + i * 77.3, 402, 38.6, 26, 180, 360, "#e6a800")
    for dx in (-0.62, 0.62):
        p.arc(300, 400, 232 * abs(dx), 200, 180, 360, "#e6a800", 4)
    p.line([(300, 200), (300, 390)], "#e6a800", 4)
    p.line([(300, 204), (300, 176)], "#6b3e26", 8)


@scene("dona-rosa-y-el-robot")
def _(p, rnd):
    p.sky("#fff0d9", "#ffe0b8")
    p.box(0, 90, W, 470, "#fffaf0")
    for x in (110, 300, 490):  # the arches of the patio
        p.box(x - 72, 210, x + 72, 470, "#bfe3ea")
        p.pie(x, 212, 72, 82, 180, 360, "#bfe3ea")
        p.arc(x, 212, 76, 86, 180, 360, "#c8553d", 10)
    for x in (15, 205, 395, 585):
        p.box(x - 12, 210, x + 12, 470, "#f3e3c8")
        p.box(x - 18, 200, x + 18, 216, "#c8553d")
    p.box(0, 90, W, 112, "#c8553d")
    tiles(p, 470, 700, "#f5d7b0", "#efc596", "#e2a06a", 60)
    for x, y in ((110, 250), (490, 260)):
        p.line([(x, 130), (x, y)], "#8c5a44", 3)
        p.box(x - 22, y, x + 22, y + 32, "#c8553d", 6)
        p.oval(x, y - 8, 34, 24, "#4b8059")
        for i in range(12):
            a = i / 12 * 6.28
            p.dot(x + 32 * math.cos(a), y - 8 + 22 * math.sin(a), 11, "#5a9367")
        for i in range(7):
            a = i / 7 * 6.28
            p.dot(x + 26 * math.cos(a), y - 8 + 17 * math.sin(a), 6, "#e63973")
    p.person(196, 660, 1.2, "#e9bd98", "#7b5ea7", "#4b3b6b", "#e8e8ec", skirt=True, arms=(20, 60), shoes="#d96c8a")
    p.dot(196, 412, 15, "#e8e8ec")
    for k in (-1, 1):
        p.arc(196 + k * 10, 446, 9, 9, 0, 360, "#4b3b6b", 3)
    p.soft(lambda q: q.oval(408, 660, 104, 18, "#6b3e26"), 90)
    p.box(312, 604, 504, 656, "#2f3640", 24)
    p.oval(408, 604, 96, 30, "#404a57")
    p.oval(408, 600, 78, 22, "#2f3640")
    p.glow(408, 632, 20, "#80ffb0", 190)
    p.dot(408, 632, 8, "#80ffb0")
    p.cat(408, 604, 0.72, "#f08a24")
    for k in (-1, 1):
        p.line([(408 + k * 8 - 5, 498), (408 + k * 18 + 3, 498)], INK, 3)


@scene("la-guitarra-del-abuelo")
def _(p, rnd):
    p.sky("#ffb385", "#ffe8c7", 0.7)
    p.glow(300, 190, 150, "#fff3c4", 200)
    for i, (w, h, c) in enumerate(((120, 330, "#e98a6d"), (124, 380, "#f2b880"), (118, 340, "#d97a63"), (126, 400, "#f4c999"), (120, 350, "#e59a78"))):
        p.house(-14 + i * 124, 560, w, h, c, "#8c4a3c", "#fff1d0", 4, 2)
    for i, c in enumerate(("#e63946", "#2a9d8f", "#ffb703", "#457b9d")):
        x = 6 + i * 150
        p.poly([(x, 470), (x + 138, 470), (x + 156, 512), (x - 18, 512)], c)
        for k in range(3):
            p.poly([(x + 8 + k * 46, 470), (x + 30 + k * 46, 470), (x + 28 + k * 52, 512), (x + 2 + k * 50, 512)], "#fff6e6")
    p.box(0, 556, W, H, "#c9a27a")
    p.box(0, 600, W, 640, "#7a4a2f")
    p.box(0, 594, W, 608, "#96603e")
    guitar(p, 300, 470, 1.0, 14)
    for x, c in ((70, "#457b9d"), (92, "#e63946"), (114, "#f2c14e")):
        p.box(x - 10, 530, x + 10, 598, c, 2)
    p.oval(500, 592, 52, 12, "#ffffff")
    p.oval(500, 586, 44, 9, "#dfe9ee")
    p.box(150, 566, 214, 600, "#ffe9c4", 3)
    lettering(p, 182, 583, "20 €", 21, "#8c2f39")
    for x, y in ((458, 250), (500, 200), (120, 250), (82, 190)):  # notes in the air
        p.oval(x, y, 11, 8, "#5b3216")
        p.line([(x + 9, y - 2), (x + 9, y - 42), (x + 26, y - 32)], "#5b3216", 4)


@scene("tomas-no-sabe-bailar")
def _(p, rnd):
    p.sky("#7a1f3d", "#d1495b", 0.8)
    p.soft(lambda q: q.poly([(240, -20), (360, -20), (520, 660), (80, 660)], "#ffe8b0"), 70)
    p.box(40, 90, 560, 430, "#a33a55", 8)  # the mirror
    p.box(54, 104, 546, 416, "#c96a7c", 4)
    for x0 in (110, 180, 420):
        p.soft(lambda q, x0=x0: q.line([(x0, 416), (x0 + 120, 104)], "#ffffff", 20), 40)
    p.box(0, 430, W, 442, "#5b1730")
    p.box(0, 442, W, H, "#8f5a3c")
    for i in range(9):
        p.line([(300 + (i - 4) * 60, 442), (300 + (i - 4) * 170, 720)], "#7a4a30", 3)
    for x, s, c in ((112, 0.92, "#f2c14e"), (492, 0.92, "#2a9d8f")):
        p.person(x, 600, s, "#d9a27e", c, c, "#1d1310", long_hair=True, skirt=True, arms=(98, 70) if x < 300 else (70, 98), shoes="#b2182b")
        for k in range(3):
            p.box(x - (30 + k * 7) * s, 600 - (74 - k * 16) * s, x + (30 + k * 7) * s, 600 - (66 - k * 16) * s, "#fff1e0", 4)
        p.dot(x + 20, 600 - 192 * s, 9, "#e63946")
    p.soft(lambda q: q.oval(300, 660, 90, 16, "#2b120a"), 130)
    p.person(300, 660, 1.62, "#f3cfb0", "#f7f7f7", "#33415c", "#d8b26a", arms=(100, 100))
    p.poly([(272, 440), (328, 440), (340, 576), (260, 576)], "#ffffff")  # still in his apron
    p.box(258, 486, 342, 496, "#cfd8dc")
    p.box(278, 510, 322, 548, "#e6ecef", 6)
    p.line([(284, 430), (290, 442)], "#cfd8dc", 5)
    p.line([(316, 430), (310, 442)], "#cfd8dc", 5)
    for k in (-1, 1):
        for i in range(3):
            p.arc(300 + k * 66, 660, 20 + i * 14, 8 + i * 5, 200 if k < 0 else 270, 270 if k < 0 else 340, "#ffe8b0", 4)


@scene("quien-come-el-queso")
def _(p, rnd):
    p.sky("#1b2a49", "#33496f")
    tiles(p, 420, 560, "#2c4066", "#27395c", "#3a5280", 70)
    p.box(0, 560, W, H, "#1f2c47")
    p.poly([(330, 590), (0, 700), (0, 560), (200, 470)], "#34507a")
    p.soft(lambda q: q.poly([(356, 180), (356, 590), (-40, 720), (-40, 250)], "#fff1b8"), 90)
    p.box(350, 110, 570, 600, "#dfe6ee", 16)
    p.box(362, 122, 558, 250, "#fff8dc", 8)
    p.box(362, 264, 558, 588, "#fff8dc", 8)
    for y in (350, 440, 520):
        p.box(362, y, 558, y + 7, "#b9c6d2")
    for x, y, c in ((400, 350, "#e63946"), (440, 350, "#6a994e"), (520, 350, "#f4a261"), (400, 520, "#457b9d"), (500, 520, "#f2c14e")):
        p.box(x - 14, y - 46, x + 14, y, c, 5)
    p.poly([(392, 440), (530, 440), (530, 384), (392, 416)], "#ffc93c")  # the cheese
    p.poly([(392, 416), (530, 384), (500, 372), (392, 408)], "#ffe08a")
    for x, y, r in ((430, 426, 7), (466, 418, 10), (506, 424, 8), (492, 402, 5)):
        p.dot(x, y, r, "#e0a21c")
    # someone tall in striped pyjamas, and a dog who knows everything
    p.person(232, 640, 1.72, "#e0ac86", "#5f8dd3", "#5f8dd3", "#3b2416", arms=(26, 62), shoes="#c8553d")
    for y in range(396, 500, 18):
        p.line([(190, y), (274, y)], "#ffffff", 4)
    for k in (-1, 1):
        for y in range(510, 626, 18):
            p.line([(232 + k * 20 - 14, y), (232 + k * 20 + 14, y)], "#ffffff", 4)
    p.poly([(192, 330), (274, 330), (300, 252)], "#5f8dd3")
    p.dot(300, 252, 12, "#ffffff")
    p.dog(96, 660, 1.1, "#7a4b2c", "#5b3520")
    lettering(p, 160, 120, "Z", 54, "#8fb0e0")
    lettering(p, 118, 176, "z", 40, "#7a9bcc")


@scene("el-cuaderno-de-viaje-de-nadia")
def _(p, rnd):
    p.sky("#38b6c9", "#d8f3e6", 0.7)
    p.glow(480, 120, 80, "#fff3b0", 220)
    p.dot(480, 120, 44, "#fff3b0")
    p.peaks([(120, 210, 170), (330, 160, 210), (520, 230, 160)], 440, "#5a7d9a", "#ffffff")
    p.hill(440, 20, "#7fb069", 0.4)
    p.poly([(60, 470), (100, 420), (100, 400), (130, 400), (130, 380), (160, 380), (160, 362), (190, 362), (190, 380),
            (220, 380), (220, 400), (250, 400), (250, 420), (290, 470)], "#d9a05b")  # a stepped pyramid
    p.box(164, 340, 186, 364, "#b67f3f")
    p.poly([(164, 470), (186, 470), (180, 364), (170, 364)], "#b67f3f")
    p.hill(500, 14, "#e9b44c", 1.4, 1.7)
    for x, s in ((470, 1.0), (540, 0.7)):
        p.box(x - 12 * s, 510 - 130 * s, x + 12 * s, 510, "#3a7d44", 12 * s)
        p.line([(x - 10 * s, 510 - 50 * s), (x - 40 * s, 510 - 54 * s), (x - 40 * s, 510 - 92 * s)], "#3a7d44", 16 * s)
        p.line([(x + 10 * s, 510 - 66 * s), (x + 38 * s, 510 - 68 * s), (x + 38 * s, 510 - 104 * s)], "#3a7d44", 16 * s)
    p.box(60, 520, 380, 640, "#e63973", 22)  # a painted bus
    p.box(60, 584, 380, 600, "#ffd166")
    for i in range(4):
        p.box(82 + i * 70, 538, 136 + i * 70, 576, "#dff6ff", 6)
    for i, c in enumerate(("#8d5b3f", "#2a9d8f", "#f4a261")):
        p.box(90 + i * 84, 492, 160 + i * 84, 522, c, 6)
    for x in (126, 316):
        p.dot(x, 640, 27, INK)
        p.dot(x, 640, 12, "#e5e5e5")
    p.dot(376, 606, 9, "#fff3b0")
    p.person(478, 668, 1.12, "#e0ac86", "#ffffff", "#2a6f97", "#3b2416", long_hair=True, arms=(56, 64))
    p.box(446, 520, 512, 566, "#8d2f3b", 4)  # the notebook
    p.box(452, 524, 506, 562, "#fff8e6", 2)
    p.line([(479, 524), (479, 562)], "#d9c7a0", 2)
    p.box(502, 540, 536, 604, "#f2c14e", 10)


@scene("el-perro-azul")
def _(p, rnd):
    p.sky("#ffd7ba", "#fff1e6", 0.6)
    p.dot(120, 140, 46, "#fff7dc")
    p.sea(rnd, 300, "#8ecae6", "#ffffff", 40)
    p.poly([(410, 300), (520, 300), (500, 330), (430, 330)], "#c8553d")
    p.poly([(462, 296), (462, 210), (516, 288)], "#ffffff")
    p.box(0, 360, W, H, "#ead7b7")
    p.box(0, 340, W, 600, "#c3c0b8")  # the grey wall, with a sea on it
    p.box(0, 332, W, 348, "#aeaba3")
    p.oval(116, 444, 92, 44, "#6fb1de")
    p.poly([(196, 444), (240, 404), (230, 444), (240, 482)], "#6fb1de")
    p.dot(62, 434, 5, "#ffffff")
    p.arc(100, 450, 66, 30, 30, 150, "#e4f1fa", 5)
    for k in (-1, 1):
        p.arc(84 + k * 13, 400, 13, 24, 180 if k > 0 else 270, 270 if k > 0 else 360, "#6fb1de", 5)
    for x, y, k in ((292, 386, 1), (556, 500, -1), (540, 372, 1), (230, 516, -1)):
        p.oval(x, y, 28, 13, "#4a9ad4")
        p.poly([(x + k * 24, y), (x + k * 46, y - 14), (x + k * 46, y + 14)], "#4a9ad4")
    for i in range(12):
        p.arc(26 + i * 50, 556, 25, 15, 180, 360, "#2f7fc1", 6)
    p.soft(lambda q: q.oval(372, 660, 150, 18, "#6b4b36"), 110)
    p.dog(360, 662, 1.95, "#3a8fd6", "#2469a3", "#f2c14e")
    for _ in range(60):
        p.dot(360 + rnd.uniform(-80, 80), 640 - rnd.uniform(0, 250), rnd.uniform(1.2, 3), "#a9d4f5")
    for x, y, c in ((96, 650, "#2f7fc1"), (140, 664, "#4a9ad4"), (520, 656, "#2f7fc1")):
        p.box(x - 22, y - 7, x + 22, y + 7, c, 5)


@scene("el-barco-de-los-libros")
def _(p, rnd):
    p.sky("#ffcf70", "#fff0c2", 0.6)
    p.glow(300, 200, 150, "#fff8d8", 220)
    p.dot(300, 200, 62, "#fffbe6")
    for x, s, c in ((20, 2.1, "#2f6b4f"), (120, 1.7, "#3d8361"), (500, 1.8, "#3d8361"), (590, 2.2, "#2f6b4f"), (210, 1.2, "#5a9d7a"), (410, 1.2, "#5a9d7a")):
        p.tree(x, 440, s, c, "#4a3322")
    p.box(0, 430, W, H, "#4f9d8f")
    for _ in range(60):
        x, y = rnd.uniform(-20, W), rnd.uniform(440, 720)
        p.soft(lambda q, x=x, y=y: q.line([(x, y), (x + rnd.uniform(20, 70), y)], "#fff3c9", 3), 90)
    p.box(120, 300, 470, 320, "#8c3b2a", 6)  # the roof
    for x in (138, 452):
        p.box(x - 6, 316, x + 6, 500, "#6b4b36")
    for r in range(3):  # shelves full of books
        y = 382 + r * 56
        x = 152
        while x < 430:
            bw, bh = rnd.uniform(9, 18), rnd.uniform(34, 46)
            p.box(x, y - bh, x + bw, y, rnd.choice(("#e63946", "#457b9d", "#f2c14e", "#6a994e", "#7b5ea7", "#f4a261", "#fff1dc")), 2)
            x += bw + 2
        p.box(144, y, 446, y + 8, "#8c5a3a")
    p.poly([(50, 494), (560, 494), (506, 604), (112, 604)], "#2f7d4f")
    p.poly([(50, 494), (560, 494), (552, 516), (62, 516)], "#f2c14e")
    p.poly([(560, 494), (590, 462), (552, 516)], "#2f7d4f")
    for i in range(5):
        p.dot(170 + i * 66, 556, 13, "#dff6ff")
        p.arc(170 + i * 66, 556, 14, 14, 0, 360, "#24613d", 4)
    p.person(512, 498, 0.78, "#c98f6b", "#ffffff", "#7a5236", "#6d6d6d", arms=(52, 40))
    p.poly([(476, 352), (548, 352), (532, 334), (492, 334)], "#e9c46a")
    p.oval(540, 380, 9, 15, "#e63946")  # the parrot
    p.poly([(534, 392), (546, 392), (536, 416)], "#ffb703")
    p.box(490, 414, 530, 438, "#fff8e6", 3)
    p.soft(lambda q: q.poly([(112, 604), (506, 604), (470, 660), (150, 660)], "#1f5d46"), 90)


@scene("la-noche-de-las-estatuas")
def _(p, rnd):
    p.sky("#14213d", "#5a4a8a", 0.8)
    p.stars(rnd, 70, 330)
    for x, y, c in ((110, 130, "#ff9f1c"), (480, 100, "#2ec4b6"), (300, 74, "#ff4d6d")):  # fireworks
        p.glow(x, y, 60, c, 110)
        for i in range(14):
            a = i / 14 * 6.28
            p.line([(x + 14 * math.cos(a), y + 14 * math.sin(a)), (x + 50 * math.cos(a), y + 50 * math.sin(a))], c, 3)
            p.dot(x + 58 * math.cos(a), y + 58 * math.sin(a), 3, "#ffffff")
    for i in range(9):
        p.house(-20 + i * 70, 470, 68, rnd.uniform(90, 170), "#2b2350", "#1e183d", "#ffd98a", 3, 2)
    for i in range(6):  # a white stairway
        p.box(60 - i * 22, 460 + i * 40, 540 + i * 22, 502 + i * 40, "#e9e3f2" if i % 2 else "#d8d0e6")
        for k in range(18 + i):
            p.box(64 - i * 22 + k * 27, 488 + i * 40, 86 - i * 22 + k * 27, 500 + i * 40, ("#2ec4b6", "#ff9f1c", "#e63973", "#3a86ff", "#ffd166")[(k + i) % 5], 3)
    # the dragon, all bits of pottery
    body = [(300 + 150 * math.cos(t) * (1 if t < 3.14 else 0.96), 480 + 62 * math.sin(t)) for t in [i / 40 * 6.28 for i in range(40)]]
    p.poly(body, "#1b998b")
    p.line([(436, 486), (506, 500), (540, 456), (516, 410)], "#1b998b", 38)
    p.oval(178, 432, 74, 50, "#1b998b")
    p.oval(120, 446, 42, 27, "#22b8a7")
    for x, y in ((206, 540), (256, 556), (356, 554), (410, 532)):
        p.line([(x, y - 40), (x - 16, y)], "#1b998b", 30)
        p.oval(x - 22, y + 4, 26, 12, "#22b8a7")
    for i in range(9):
        x = 168 + i * 34
        y = 392 + abs(i - 3.5) * 8 - (0 if i else -4)
        p.poly([(x - 15, y + 32), (x, y - 6), (x + 15, y + 32)], ("#ffd166", "#ff7b54")[i % 2])
    for _ in range(150):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0.1, 0.92) ** 0.5
        x, y = 300 + 146 * r * math.cos(a), 482 + 56 * r * math.sin(a)
        d = rnd.uniform(5, 10)
        p.poly([(x - d, y - 3), (x + 2, y - d), (x + d, y + 2), (x - 1, y + d)], rnd.choice(("#ffd166", "#ff7b54", "#3a86ff", "#ffffff", "#8ac926", "#e63973", "#0f6b61")))
    for _ in range(26):
        x, y = 178 + rnd.uniform(-48, 54), 432 + rnd.uniform(-30, 30)
        p.poly([(x - 6, y), (x, y - 7), (x + 7, y), (x, y + 6)], rnd.choice(("#ffd166", "#ff7b54", "#3a86ff", "#ffffff")))
    p.dot(162, 418, 14, "#fffbe6")
    p.dot(159, 419, 7, INK)
    p.arc(118, 446, 28, 14, 20, 150, "#0f6b61", 5)
    p.person(80, 690, 0.95, "#f1c9a5", "#ffb703", "#3a5a98", "#6b3e26", long_hair=True, arms=(10, 72))
    p.person(500, 690, 1.05, "#c9c5d6", "#b5b0c6", "#b5b0c6", "#a29cb8", long_hair=True, skirt=True, arms=(84, 10), shoes="#8f89a6")
    p.line([(450, 520), (450, 640)], "#8f89a6", 6)
    p.pie(450, 548, 72, 56, 180, 360, "#d5d1e0")
    for i in range(3):
        p.pie(402 + i * 48, 549, 24, 9, 180, 360, "#b5b0c6")


@scene("una-voz-desde-marte")
def _(p, rnd):
    p.sky("#0b132b", "#3a2e5c", 0.9)
    p.stars(rnd, 170, 520)
    p.glow(440, 170, 130, "#ff7b54", 130)
    p.dot(440, 170, 80, "#d1603d")
    for x, y, rx, ry, c in ((410, 140, 28, 13, "#b84f30"), (470, 190, 34, 15, "#e07a52"), (430, 214, 22, 9, "#b84f30"), (482, 136, 14, 8, "#e07a52")):
        p.oval(x, y, rx, ry, c)
    for i in range(5):  # the voice on its way
        p.soft(lambda q, i=i: q.arc(440, 170, 116 + i * 40, 116 + i * 40, 112, 158, "#ffd9a0", 6), 190 - i * 28)
    p.hill(560, 34, "#1c2541", 0.5)
    p.box(80, 510, 470, 720, "#f4ede0")
    p.poly([(52, 512), (498, 512), (448, 452), (102, 452)], "#b5523b")
    for i in range(12):
        p.line([(80 + i * 34, 510), (118 + i * 28, 454)], "#96402c", 3)
    for x in (120, 380):
        p.box(x, 560, x + 56, 620, "#ffd98a", 4)
        p.line([(x + 28, 560), (x + 28, 620)], "#8c5a44", 4)
    for x, s in ((40, 1.1), (540, 1.3)):  # banana trees
        p.box(x - 7, 640 - 110 * s, x + 7, 700, "#5b4a2e")
        for a in (-150, -120, -90, -60, -30):
            r = math.radians(a)
            p.line([(x, 640 - 110 * s), (x + 46 * s * math.cos(r), 640 - 110 * s + 46 * s * math.sin(r)), (x + 84 * s * math.cos(r), 640 - 110 * s + 40 * s * math.sin(r) + 24)], "#2f7d4f", 15)
    p.line([(200, 456), (200, 380)], "#9aa5b1", 9)  # the paella pan that listens
    at = tilted(212, 350, 38)
    p.poly([at(92 * math.cos(math.radians(t)), 34 * math.sin(math.radians(t))) for t in range(0, 360, 8)], "#c5cdd6")
    p.poly([at(78 * math.cos(math.radians(t)), 26 * math.sin(math.radians(t))) for t in range(0, 360, 8)], "#8a95a3")
    p.line([at(0, 0), at(6, -72)], "#e5e9ee", 6)
    p.dot(*at(6, -76), 9, "#ff4d6d")
    for t in (0, 180):
        x, y = at(98 * math.cos(math.radians(t)), 0)
        p.arc(x, y, 14, 14, 0, 360, "#c5cdd6", 6)
    p.person(312, 474, 0.72, "#d9a27e", "#2ec4b6", "#33415c", "#22181c", long_hair=True, arms=(20, 86))
    p.person(382, 474, 0.74, "#c98f6b", "#ffffff", "#5b4a2e", "#e8e8ec", arms=(16, 10))


@scene("calila-y-dimna")
def _(p, rnd):
    p.box(0, 0, W, H, "#f3dfb4")
    p.box(24, 24, W - 24, H - 24, "#1d5c63", 10)
    p.box(38, 38, W - 38, H - 38, "#f3dfb4", 6)
    p.box(56, 56, W - 56, 700, "#e8b04a", 4)
    p.glow(300, 210, 130, "#fff2c4", 220)
    p.dot(300, 200, 58, "#d9482b")
    for i in range(16):
        a = i / 16 * 6.28
        p.poly([(300 + 70 * math.cos(a - 0.09), 200 + 70 * math.sin(a - 0.09)), (300 + 100 * math.cos(a), 200 + 100 * math.sin(a)),
                (300 + 70 * math.cos(a + 0.09), 200 + 70 * math.sin(a + 0.09))], "#d9482b")
    p.hill(560, 12, "#2f7d5b", 0.5)
    for x, k in ((96, 1), (504, -1)):  # two trees of a painted page
        p.line([(x, 600), (x + k * 10, 480), (x, 360)], "#6b3e26", 13)
        p.oval(x, 336, 42, 60, "#28704f")
        for i in range(16):
            a = i / 16 * 6.28
            p.oval(x + 40 * math.cos(a), 336 + 58 * math.sin(a), 16, 11, ("#2f7d5b", "#3f9a71")[i % 2])
        for i in range(6):
            p.dot(x + rnd.uniform(-26, 26), 336 + rnd.uniform(-40, 40), 7, "#d9482b")
    for x, k, c, d in ((205, 1, "#c4692d", "#8a4318"), (395, -1, "#8d6b52", "#5b4030")):  # two jackals, talking
        p.oval(x, 540, 62, 40, c)
        for dx in (-42, -24, 26, 44):
            p.box(x + dx - 8, 552, x + dx + 8, 620, c, 5)
            p.box(x + dx - 9, 610, x + dx + 11, 622, d, 4)
        p.line([(x - k * 56, 530), (x - k * 88, 566), (x - k * 80, 606)], c, 20)
        p.dot(x - k * 80, 606, 12, d)
        p.poly([(x + k * 20, 540), (x + k * 58, 540), (x + k * 72, 456), (x + k * 34, 446)], c)
        p.oval(x + k * 54, 448, 32, 26, c)
        p.poly([(x + k * 60, 436), (x + k * 96, 460), (x + k * 60, 470)], c)
        p.dot(x + k * 94, 459, 6, INK)
        for e in (32, 58):
            p.poly([(x + k * (e - 10), 432), (x + k * e, 388), (x + k * (e + 14), 430)], d)
        p.dot(x + k * 62, 444, 4, INK)
    p.hill(626, 6, "#c98f2c", 0.2, 3)
    for i in range(20):
        p.line([(66 + i * 25, 634), (62 + i * 25, 612)], "#2f7d5b", 4)
        p.line([(66 + i * 25, 634), (74 + i * 25, 614)], "#2f7d5b", 4)


@scene("la-ratita-presumida-y-otros-cuentos")
def _(p, rnd):
    p.sky("#bde0fe", "#fefae0", 0.7)
    p.cloud(110, 90, 0.8)
    p.cloud(480, 130, 0.6)
    p.box(120, 170, 480, 640, "#fff1dc")
    p.poly([(80, 190), (520, 190), (420, 60), (180, 60)], "#d8694a")
    for r in range(4):
        for i in range(6 + r):
            p.arc(300 + (i - (5 + r) / 2) * 36, 92 + r * 26, 18, 12, 0, 180, "#b5523b", 4)
    p.box(210, 300, 390, 640, "#5b8e7d", 6)
    p.pie(300, 302, 90, 80, 180, 360, "#5b8e7d")
    p.dot(300, 292, 34, "#fff6d6")
    p.line([(266, 292), (334, 292)], "#46705f", 5)
    p.line([(300, 258), (300, 326)], "#46705f", 5)
    p.dot(368, 470, 8, "#f2c14e")
    for x in (158, 442):
        p.box(x - 26, 330, x + 26, 400, "#ffe8a8", 4)
        p.box(x - 34, 402, x + 34, 422, "#b5523b", 4)
        for i in range(5):
            p.dot(x - 26 + i * 13, 396, 9, ("#e63973", "#ffd166")[i % 2])
    p.box(0, 640, W, H, "#e9d3a7")
    # the little mouse, her broom and her bow
    p.line([(352, 612), (420, 640), (470, 604), (452, 552), (486, 520)], "#b08ea2", 9)
    for k in (-1, 1):
        p.poly([(474, 540), (474 + k * 44, 512), (474 + k * 40, 566)], "#e63946")
    p.dot(474, 540, 11, "#b2182b")
    p.poly([(262, 500), (338, 500), (376, 650), (224, 650)], "#5f8dd3")
    for i in range(6):
        for j in range(3):
            p.dot(254 + i * 19 + (j % 2) * 9, 550 + j * 34, 4, "#ffffff")
    p.poly([(276, 540), (324, 540), (338, 640), (262, 640)], "#fffaf0")
    p.dot(300, 440, 58, "#b9a2b0")
    for k in (-1, 1):
        p.dot(300 + k * 52, 388, 34, "#b9a2b0")
        p.dot(300 + k * 52, 388, 21, "#f7c6d0")
        p.oval(300 + k * 20, 434, 6, 9, INK)
        for j in (-6, 2, 10):
            p.line([(300 + k * 14, 462 + j * 0.3), (300 + k * 70, 456 + j * 1.5)], "#7a6472", 2)
        p.dot(300 + k * 34, 462, 9, "#f2a6b5")
    p.oval(300, 458, 10, 7, "#e5677d")
    p.line([(264, 520), (222, 552), (206, 520)], "#b9a2b0", 15)
    p.line([(336, 520), (372, 546), (344, 566)], "#b9a2b0", 15)
    p.line([(206, 420), (206, 612)], "#8c5a3a", 9)
    p.poly([(190, 600), (222, 600), (240, 662), (172, 662)], "#e0a63c")
    p.dot(130, 662, 14, "#f2c14e")
    p.dot(130, 662, 9, "#ffe08a")


@scene("fabulas-de-samaniego-e-iriarte")
def _(p, rnd):
    p.sky("#f9c784", "#fff4d9", 0.7)
    p.dot(470, 150, 52, "#fff8e0")
    p.hill(400, 28, "#dcb25a", 0.7)
    p.hill(470, 22, "#a7b85a", 1.9, 1.5)
    for x, b, s in ((60, 440, 0.8), (140, 426, 0.6), (540, 446, 0.9)):
        p.box(x - 5, b - 40 * s, x + 5, b, "#6b4b36")
        p.oval(x, b - 72 * s, 26 * s, 58 * s, "#5f7d3a")
    p.hill(600, 12, "#7f9a45", 0.3)
    g, d = "#8d8a94", "#6d6a75"
    p.oval(270, 510, 128, 74, g)
    for x in (178, 214, 330, 366):
        p.box(x - 14, 540, x + 14, 650, g, 6)
        p.box(x - 16, 636, x + 16, 654, "#3b3742", 5)
    p.line([(150, 484), (112, 540), (118, 586)], g, 10)
    p.oval(118, 600, 10, 22, "#3b3742")
    p.poly([(330, 520), (400, 520), (452, 350), (392, 330)], g)
    p.oval(436, 336, 58, 42, g)
    p.oval(486, 366, 40, 28, "#cfcbd6")
    for x, t in ((400, -8), (436, 6)):
        p.poly([(x - 12, 310), (x + t, 206), (x + 16, 306)], g)
        p.poly([(x - 5, 300), (x + t, 228), (x + 9, 298)], "#e8b7b0")
    p.dot(446, 326, 7, INK)
    for i in range(8):
        p.line([(392 - i * 9, 330 + i * 22), (366 - i * 9, 320 + i * 23)], d, 12)
    p.line([(498, 372), (590, 420)], "#8c5a2c", 13)  # the flute
    for i in range(4):
        p.dot(530 + i * 15, 389 + i * 8, 3, "#f3dfb4")
    for x, y, c in ((520, 250, "#c8553d"), (560, 200, "#2a6f97"), (548, 300, "#5f7d3a")):
        p.oval(x, y, 12, 9, c)
        p.line([(x + 10, y - 2), (x + 10, y - 46), (x + 30, y - 34)], c, 5)
    for x in (56, 104):  # the two rabbits stopped arguing to listen
        p.oval(x, 630, 24, 30, "#e9ddcb")
        p.dot(x + 4, 594, 18, "#e9ddcb")
        for e in (-4, 10):
            p.oval(x + e, 562, 6, 24, "#e9ddcb")
        p.dot(x + 11, 591, 3, INK)


@scene("el-raton-perez")
def _(p, rnd):
    p.sky("#1f2a56", "#4a4e8f")
    for x in range(20, W, 80):
        for y in range(20, 420, 80):
            p.poly([(x, y - 9), (x + 7, y), (x, y + 9), (x - 7, y)], "#33407a")
    p.box(380, 60, 560, 300, "#0f1838", 90)
    p.box(396, 76, 544, 300, "#24346e", 74)
    moon(p, 486, 150, 30)
    for _ in range(14):
        p.dot(rnd.uniform(404, 536), rnd.uniform(100, 290), 1.8, "#ffffff")
    p.line([(470, 76), (470, 300)], "#0f1838", 6)
    p.box(0, 420, W, H, "#f7f3ff")  # the king's bed
    p.oval(300, 470, 330, 86, "#ffffff")
    p.oval(300, 480, 280, 58, "#ece6fb")
    p.poly([(0, 560), (W, 540), (W, H), (0, H)], "#a4243b")
    p.poly([(0, 560), (W, 540), (W, 566), (0, 586)], "#f2c14e")
    for i in range(7):
        x, y = 50 + i * 90, 640
        p.poly([(x, y - 22), (x + 6, y - 6), (x + 20, y), (x + 6, y + 6), (x, y + 22), (x - 6, y + 6), (x - 20, y), (x - 6, y - 6)], "#c9485b")
    p.glow(300, 400, 170, "#ffe9b0", 90)
    # Pérez: straw hat, gold glasses, red satchel
    p.line([(352, 470), (430, 486), (452, 440), (420, 414)], "#c69a86", 9)
    p.oval(300, 420, 58, 72, "#a9a3b0")
    p.oval(300, 432, 36, 50, "#e6e0ea")
    p.dot(300, 320, 54, "#a9a3b0")
    for k in (-1, 1):
        p.dot(300 + k * 56, 288, 30, "#a9a3b0")
        p.dot(300 + k * 56, 288, 18, "#f2bcc6")
        p.dot(300 + k * 21, 318, 7, INK)
        p.arc(300 + k * 21, 318, 17, 17, 0, 360, "#f2c14e", 4)
        for j in (-5, 2, 9):
            p.line([(300 + k * 12, 346 + j * 0.4), (300 + k * 62, 342 + j * 1.5)], "#efeaf2", 2)
        p.oval(300 + k * 26, 490, 26, 12, "#e9dcc5")
    p.oval(300, 342, 9, 7, "#e5677d")
    p.oval(300, 276, 76, 13, "#e9c46a")
    p.pie(300, 276, 46, 50, 180, 360, "#f2d27e")
    p.box(255, 262, 345, 274, "#a4243b", 2)
    p.line([(258, 382), (344, 446)], "#8d1f2d", 7)
    p.box(330, 420, 392, 472, "#d62839", 8)
    p.box(330, 420, 392, 442, "#a4243b", 8)
    p.dot(361, 444, 5, "#f2c14e")
    p.line([(254, 398), (214, 420)], "#a9a3b0", 17)
    p.glow(196, 410, 34, "#ffffff", 190)
    p.poly([(176, 392), (186, 386), (196, 392), (206, 386), (216, 392), (212, 430), (204, 438), (197, 418), (190, 438), (181, 430)], "#ffffff")


@scene("el-conde-lucanor")
def _(p, rnd):
    p.sky("#e8c48a", "#f7e6c4", 0.8)
    for x in range(-20, W, 120):  # the hall
        p.box(x + 50, 60, x + 70, 560, "#c79a5e")
        p.arc(x + 120, 190, 60, 110, 180, 360, "#c79a5e", 16)
    for x, c in ((130, "#8d1f2d"), (470, "#1d4e6b")):
        p.poly([(x - 34, 70), (x + 34, 70), (x + 34, 230), (x, 262), (x - 34, 230)], c)
        p.poly([(x, 110), (x + 18, 140), (x, 170), (x - 18, 140)], "#f2c14e")
    p.box(0, 560, W, H, "#9a6a43")
    for i in range(5):
        for j in range(3):
            if (i + j) % 2:
                p.box(i * 120, 560 + j * 60, i * 120 + 120, 620 + j * 60, "#865a38")
    # the king and the cloth nobody can see
    p.box(196, 190, 404, 560, "#8d1f2d", 20)
    p.box(210, 204, 390, 560, "#a83246", 14)
    for x in (196, 404):
        p.dot(x, 186, 14, "#f2c14e")
    p.person(300, 640, 1.75, "#e9bd98", "#f7efe0", "#f7efe0", "#8a8a8a", arms=(30, 30), shoes="#6b3e26")
    p.pie(300, 340, 40, 52, 10, 170, "#8a8a8a")
    p.poly([(258, 300), (258, 262), (280, 284), (300, 250), (320, 284), (342, 262), (342, 300)], "#f2c14e")
    for x in (258, 300, 342):
        p.dot(x, 262 if x != 300 else 250, 6, "#d62839")
    p.soft(lambda q: q.poly([(214, 390), (386, 390), (470, 650), (130, 650)], "#ffffff"), 60)
    for i in range(16):  # only its glitter
        a = i / 16
        for x, y in ((214 - 84 * a, 390 + 260 * a), (386 + 84 * a, 390 + 260 * a), (130 + 340 * a, 650)):
            p.dot(x, y, 3, "#ffffff")
    for x, y, r in ((190, 520, 10), (420, 560, 12), (250, 600, 8), (366, 470, 9)):
        p.poly([(x, y - r), (x + r * 0.25, y - r * 0.25), (x + r, y), (x + r * 0.25, y + r * 0.25), (x, y + r), (x - r * 0.25, y + r * 0.25), (x - r, y), (x - r * 0.25, y - r * 0.25)], "#ffffff")
    p.person(76, 676, 1.1, "#f1c9a5", "#2f6b4f", "#24513b", "#3b2416", arms=(10, 70))
    p.person(526, 676, 1.1, "#d9a27e", "#1d4e6b", "#163a50", "#5b3a29", arms=(70, 10))


@scene("lazarillo-de-tormes")
def _(p, rnd):
    p.sky("#e9a96a", "#fbe6c0", 0.7)
    p.glow(110, 170, 80, "#fff3cf", 200)
    p.dot(110, 170, 44, "#fff3cf")
    c = "#c58a50"  # the golden city
    for x, w, h in ((330, 50, 190), (390, 70, 150), (470, 44, 220), (520, 90, 130)):
        p.box(x, 400 - h, x + w, 410, c)
        p.box(x + w * 0.35, 400 - h * 0.7, x + w * 0.65, 400 - h * 0.45, "#7c4d28", 8)
    p.poly([(322, 212), (355, 150), (388, 212)], "#a86f3b")
    p.poly([(462, 182), (492, 110), (522, 182)], "#a86f3b")
    p.pie(425, 252, 40, 46, 180, 360, "#a86f3b")
    p.box(0, 400, W, 560, "#7fa9a3")
    for _ in range(30):
        x, y = rnd.uniform(0, W), rnd.uniform(480, 560)
        p.soft(lambda q, x=x, y=y: q.line([(x, y), (x + 46, y)], "#ffffff", 3), 90)
    p.box(0, 400, W, 440, "#b98350")  # the Roman bridge
    for i in range(6):
        p.pie(40 + i * 104, 512, 40, 58, 180, 360, "#5f8a84")
        p.box(80 + i * 104, 438, 104 + i * 104, 520, "#b98350")
    p.box(0, 432, W, 446, "#a26f3f")
    p.box(0, 540, W, H, "#c9a26b")
    s = "#8f8a82"  # the stone bull
    p.oval(454, 540, 100, 58, s)
    for x in (384, 420, 494, 530):
        p.box(x - 15, 556, x + 15, 640, s, 5)
    p.box(360, 634, 560, 664, "#78736c", 4)
    p.oval(354, 500, 40, 36, s)
    for k in (-1, 1):
        p.line([(354 + k * 18, 474), (354 + k * 34, 452)], s, 12)
    p.dot(340, 494, 5, "#5d5953")
    p.person(150, 672, 1.32, "#d9a27e", "#5a4a42", "#3f342e", "#b9b4ac", arms=(12, 50), shoes="#2b211c")
    p.pie(150, 452, 28, 58, 5, 175, "#b9b4ac")
    p.poly([(100, 432), (200, 432), (176, 406), (124, 406)], "#3f342e")
    p.box(124, 432, 176, 446, "#2b211c", 3)
    p.line([(94, 560), (74, 680)], "#6b4b2e", 9)
    p.person(256, 676, 0.86, "#e9bd98", "#b5523b", "#6b5a3e", "#4a2c18", arms=(60, 20), shoes="#e9bd98")
    for dx, dy in ((0, 0), (10, 0), (5, 9), (-4, 9), (13, 10), (4, 18)):  # the grapes
        p.dot(296 + dx, 598 + dy, 7, "#5d3a6e")


@scene("cuentos-de-la-alhambra")
def _(p, rnd):
    p.sky("#2b2d6e", "#f29e6d", 0.75)
    p.stars(rnd, 60, 260)
    moon(p, 470, 120, 34)
    p.peaks([(80, 220, 160), (260, 180, 190), (460, 210, 180)], 420, "#6d5a92", "#efe6f5")
    red, dark = "#b5533a", "#8f3f2c"
    for x, w, h in ((-10, 110, 150), (90, 60, 210), (150, 130, 130), (270, 80, 250), (350, 120, 140), (460, 64, 200), (520, 100, 150)):
        p.box(x, 470 - h, x + w, 520, red if w < 90 else dark)
        for i in range(int(w // 18)):
            p.box(x + 3 + i * 18, 470 - h - 12, x + 14 + i * 18, 470 - h + 2, red if w < 90 else dark)
        for i in range(max(1, int(w // 50))):
            cx = x + w * (i + 0.5) / max(1, int(w // 50))
            p.box(cx - 7, 500 - h, cx + 7, 526 - h, "#ffd98a")
            p.pie(cx, 501 - h, 7, 9, 180, 360, "#ffd98a")
    # the bronze rider on the highest tower
    p.line([(310, 208), (310, 172)], "#d9a441", 6)
    p.oval(310, 160, 28, 13, "#d9a441")
    p.line([(332, 156), (346, 134)], "#d9a441", 11)
    p.oval(352, 132, 12, 7, "#d9a441")
    for dx in (-20, -10, 14, 24):
        p.line([(310 + dx, 164), (310 + dx * 1.3, 186)], "#d9a441", 5)
    p.line([(306, 152), (306, 126)], "#d9a441", 10)
    p.dot(306, 116, 8, "#d9a441")
    p.line([(276, 146), (372, 112)], "#d9a441", 4)
    for i in range(16):
        p.pine(i * 42 - 10, 556 + (i % 3) * 8, 0.42 + (i % 4) * 0.05, "#26493a")
    p.hill(560, 10, "#1d3a2f", 0.4)
    p.glow(300, 600, 120, "#ffd98a", 170)  # the door in the ground, and the one candle
    p.pie(300, 690, 110, 130, 180, 360, "#2a160f")
    p.arc(300, 690, 112, 132, 180, 360, "#d9a441", 7)
    for i in range(24):
        a = i / 24 * 3.14
        p.dot(300 + rnd.uniform(-70, 70), 676 - rnd.uniform(0, 26), 7, rnd.choice(("#f2c14e", "#ffe08a", "#e63946", "#2ec4b6")))
    p.person(150, 690, 0.9, "#c98f6b", "#e9ddcb", "#7a5236", "#3b2416", arms=(14, 80))
    p.box(204, 528, 214, 552, "#fff8e6", 2)
    p.glow(209, 516, 20, "#ffd166", 200)
    p.oval(209, 518, 5, 11, "#ffb703")
    p.person(462, 690, 0.98, "#b97f5b", "#f7f3ea", "#f7f3ea", "#f7f3ea", arms=(50, 14))


@scene("el-clavo")
def _(p, rnd):
    p.sky("#20242e", "#4d3b45")
    p.soft(lambda q: q.poly([(600, 60), (600, 330), (-60, 760), (120, 560)], "#ffcf8a"), 60)
    for i in range(7):
        p.box(0, i * 100, W, i * 100 + 3, "#2d303b")
        for k in range(4):
            p.box(k * 180 + (i % 2) * 90, i * 100, k * 180 + (i % 2) * 90 + 3, i * 100 + 100, "#2d303b")
    p.box(0, 560, W, H, "#4a2a1c")
    p.box(0, 552, W, 574, "#6b3e28")
    p.box(150, 500, 450, 560, "#e9ddc6", 4)  # the judge's papers
    p.box(172, 486, 470, 510, "#f7efdd", 3)
    for i in range(3):
        p.line([(200, 524 + i * 12), (400, 524 + i * 12)], "#a89c84", 2)
    p.oval(300, 494, 120, 14, "#8d1f2d")  # a red cloth under the skull
    p.poly([(190, 490), (410, 490), (440, 540), (160, 540)], "#a4243b")
    b = "#efe6d2"
    p.oval(300, 350, 106, 98, b)
    p.box(238, 400, 362, 476, b, 22)
    p.oval(214, 388, 30, 42, b)
    p.oval(386, 388, 30, 42, b)
    p.soft(lambda q: q.oval(340, 350, 70, 90, "#b9a98c"), 80, 10)
    for k in (-1, 1):
        p.oval(300 + k * 42, 380, 27, 30, "#2a1d1a")
    p.poly([(300, 406), (286, 436), (314, 436)], "#2a1d1a")
    for i in range(6):
        p.box(252 + i * 16.5, 452, 265 + i * 16.5, 478, "#fffaf0", 3)
    p.glow(300, 236, 44, "#ffd9a0", 150)
    p.box(293, 210, 307, 262, "#6d7480", 2)  # the nail
    p.oval(300, 210, 25, 9, "#aab2bd")
    p.oval(300, 206, 25, 8, "#d5dbe2")
    p.arc(300, 262, 16, 6, 0, 360, "#8a5a3a", 4)
    p.line([(300, 266), (290, 288), (302, 302)], "#a89c84", 3)
    p.line([(470, 540), (540, 380)], "#1d1a26", 5)  # the pen that fell
    p.poly([(536, 392), (566, 300), (548, 396)], "#f7f3ea")
    p.poly([(536, 392), (532, 310), (566, 300)], "#dcd6c8")
    p.box(60, 470, 116, 556, "#1d4e6b", 8)
    p.oval(88, 470, 20, 6, "#0d2533")


@scene("el-teatro-vacio")
def _(p, rnd):
    p.box(0, 0, W, H, "#120d1c")
    p.glow(300, 380, 210, "#8fb8ff", 120)
    p.box(110, 130, 490, 520, "#1e2b52")
    p.soft(lambda q: q.poly([(280, 110), (320, 110), (420, 520), (180, 520)], "#cfe2ff"), 120)
    p.box(262, 210, 338, 330, "#cfe2ff", 3)  # a window that is only light
    p.line([(300, 210), (300, 330)], "#1e2b52", 4)
    p.line([(262, 268), (338, 268)], "#1e2b52", 4)
    p.soft(lambda q: q.person(300, 512, 0.95, "#e6f0ff", "#b9d0f5", "#b9d0f5", "#8fa9d8", long_hair=True, skirt=True, arms=(6, 6), shoes="#b9d0f5"), 190)
    for k in (-1, 1):  # the blue velvet curtain
        for i in range(6):
            x = 300 + k * (290 - i * 27)
            p.poly([(x - 16, 60), (x + 16, 60), (x + 16 + k * 12, 540), (x - 16 + k * 12, 540)], ("#27407f", "#1c2f63")[i % 2])
        p.line([(300 + k * 180, 390), (300 + k * 292, 420)], "#f2c14e", 9)
    for i in range(10):
        p.pie(30 + i * 60, 70, 34, 62, 0, 180, ("#27407f", "#1c2f63")[i % 2])
    p.box(0, 40, W, 76, "#b98a3c")
    for i in range(20):
        p.dot(15 + i * 30, 58, 6, "#f2d27e")
    p.box(0, 520, W, 552, "#6b3e28")
    for x in range(20, W, 40):
        p.dot(x, 536, 5, "#ffe9a8")
    for r in range(3):  # empty red seats, and one that is not quite
        y = 590 + r * 50
        for i in range(-1, 9):
            x = 30 + i * 72 + (r % 2) * 36
            p.box(x - 30, y - 28, x + 30, y + 40, ("#7a1f2e", "#8f2738", "#a83044")[r], 14)
            p.box(x - 22, y - 20, x + 22, y + 6, ("#8f2738", "#a83044", "#bd3b52")[r], 10)
    p.box(0, 230, 104, 400, "#b98a3c", 6)  # box number five
    p.box(0, 242, 94, 330, "#0a0712")
    p.box(0, 330, 104, 344, "#f2d27e")
    lettering(p, 48, 370, "5", 40, "#5b3216")
    for dx, dy in ((40, 318), (52, 308), (62, 319), (50, 322), (70, 312), (34, 306)):
        p.dot(dx, dy, 7, "#9b6bd1")
    p.glow(52, 300, 40, "#b9a3e8", 110)


@scene("el-mapa-de-nudos")
def _(p, rnd):
    p.sky("#48a9c5", "#fbe8c0", 0.7)
    p.dot(110, 120, 40, "#fff6d6")
    p.cloud(420, 90, 0.7)
    p.peaks([(90, 200, 190), (300, 140, 220), (510, 190, 200)], 500, "#5c6f8f", "#ffffff")
    p.peaks([(190, 290, 170), (430, 270, 190)], 520, "#46684f")
    for i in range(6):  # stone terraces
        p.poly([(0, 470 + i * 34), (W, 440 + i * 38), (W, 480 + i * 38), (0, 506 + i * 34)], ("#7fa650", "#94b85e")[i % 2])
        p.line([(0, 470 + i * 34), (W, 440 + i * 38)], "#8c7a5b", 7)
    # the knotted cords, hung across the valley
    top = [(x, 250 + 60 * math.sin((x + 40) / 680 * 3.14)) for x in range(-20, 640, 20)]
    p.line(top, "#6b3e26", 15)
    for x, y in top[::2]:
        p.line([(x - 5, y - 7), (x + 5, y + 7)], "#a3683c", 4)
    cols = ("#f4e6c8", "#8c4a2b", "#f4e6c8", "#d62839", "#8c4a2b", "#f4e6c8", "#8c4a2b", "#d62839", "#f4e6c8", "#8c4a2b", "#f4e6c8")
    for i, c in enumerate(cols):
        x = 40 + i * 52
        y = 250 + 60 * math.sin((x + 40) / 680 * 3.14)
        ln = 170 + 46 * math.sin(i * 1.7)
        pts = [(x + 5 * math.sin(k * 0.9 + i), y + ln * k / 8) for k in range(9)]
        p.line(pts, c, 7)
        for k in range(1 + (i * 3) % 4):
            q = pts[2 + k * 2 if 2 + k * 2 < 9 else 8]
            p.oval(q[0], q[1], 10, 8, c)
            p.arc(q[0], q[1], 10, 8, 0, 360, "#5b3216", 2)
    p.dot(-2 + 24, 262, 13, "#5fae7a")
    p.person(210, 676, 1.0, "#c98f6b", "#e63973", "#33415c", "#1d1310", long_hair=True, arms=(20, 78))
    p.person(330, 690, 1.05, "#d9a27e", "#f2c14e", "#5b4a2e", "#22181c", arms=(40, 24))
    for x, y in ((210, 540), (330, 545)):
        p.box(x - 46 if x < 300 else x + 20, y + 16, x - 20 if x < 300 else x + 46, y + 70, "#2a6f97", 8)


@scene("numero-equivocado")
def _(p, rnd):
    p.box(0, 0, 300, H, "#23395b")
    p.box(300, 0, W, H, "#f7d08a")
    p.box(40, 90, 200, 300, "#0f1d36", 8)  # her window, at night
    p.box(52, 102, 188, 288, "#2f4a7a", 4)
    p.dot(150, 150, 20, "#fdf3cf")
    for _ in range(12):
        p.dot(rnd.uniform(58, 184), rnd.uniform(110, 280), 1.8, "#ffffff")
    p.line([(120, 102), (120, 288)], "#0f1d36", 6)
    p.box(0, 540, 300, H, "#6b3e28")
    p.box(0, 530, 300, 546, "#8c5a3a")
    for i in range(7):
        p.poly([(24, 522 - i * 7), (112, 518 - i * 7), (118, 526 - i * 7), (30, 530 - i * 7)], "#fffaf0" if i % 2 else "#e6ecf4")
    p.box(300, 540, W, H, "#cf8a4e")
    p.line([(496, 560), (490, 420), (510, 300)], "#7a5236", 20)  # his lemon tree
    for dx, dy, r in ((-60, 210, 62), (10, 170, 72), (70, 220, 58), (0, 250, 66)):
        p.dot(500 + dx, dy, r, "#4f8a4c")
    for _ in range(34):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0, 1) ** 0.5
        p.dot(505 + 118 * r * math.cos(a), 208 + 84 * r * math.sin(a), 5, "#ffffff")
    for x, y in ((430, 250), (486, 170), (548, 244), (512, 276), (560, 180)):
        p.oval(x, y, 12, 16, "#ffe14d")
    p.box(450, 550, 548, 640, "#b5523b", 8)
    p.box(440, 540, 558, 562, "#c8653f", 5)

    def handset(x, y, c, k):
        at = tilted(x, y, 68 * k)
        p.line([at(-34, 0), at(34, 0)], c, 13)
        for e in (-1, 1):
            p.dot(*at(e * 36, 9), 14, c)

    p.person(180, 700, 1.5, "#f1c9a5", "#e76f51", "#2b2d42", "#6b3e26", long_hair=True, arms=(6, 90))
    handset(214, 436, "#f7f3ea", 1)
    p.person(388, 700, 1.5, "#e0ac86", "#6a994e", "#5b4a2e", "#ececf0", arms=(90, 6))
    handset(354, 436, "#2b2d42", -1)
    for k in (-1, 1):
        p.arc(388 + k * 14, 432, 11, 11, 0, 360, "#2b2d42", 3)
    cord = [(214 + i * 1.75, 470 + 46 * math.sin(i / 80 * 3.14) + 8 * math.sin(i * 0.9)) for i in range(81)]
    p.line(cord, "#f7f3ea", 4)
    lettering(p, 96, 380, "7", 74, "#5b7db1")
    lettering(p, 352, 120, "1", 74, "#e0a45a")


@scene("la-jugada-numero-doce")
def _(p, rnd):
    p.sky("#22303c", "#4c6a6f", 0.9)
    for i in range(9):  # the board, going away
        for j in range(8):
            def pt(u, v):
                y = 430 + 290 * (v / 8) ** 1.25
                half = 190 + 260 * (v / 8) ** 1.25
                return (300 - half + 2 * half * u / 8, y)
            if i < 8:
                p.poly([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], "#ecdcc0" if (i + j) % 2 else "#6b4433")
    at = tilted(420, 230, 9)  # the postcard
    p.soft(lambda q: q.poly([at(-128, -78), at(140, -78), at(140, 96), at(-128, 96)], "#000000"), 90, 6)
    p.poly([at(-130, -84), at(130, -84), at(130, 84), at(-130, 84)], "#fff8e6")
    p.line([at(20, -66), at(20, 66)], "#c9b98f", 3)
    p.poly([at(74, -66), at(112, -66), at(112, -20), at(74, -20)], "#d62839")
    p.arc(*at(70, -40), 26, 22, 0, 360, "#4c6a6f", 3)
    for i in range(3):
        p.line([at(38, 8 + i * 22), at(112, 8 + i * 22)], "#c9b98f", 3)
    x, y = at(-56, 0)
    lettering(p, x, y - 22, "12", 40, "#1d3557")
    lettering(p, x, y + 26, "Cf6", 40, "#1d3557")
    c, d = "#16131c", "#3b3547"  # the knight
    p.soft(lambda q: q.oval(200, 640, 120, 20, "#000000"), 120)
    p.oval(200, 628, 104, 26, c)
    p.box(110, 596, 290, 630, c, 14)
    p.oval(200, 594, 82, 20, d)
    p.poly([(136, 592), (150, 500), (196, 440), (176, 426), (128, 452), (98, 440), (92, 404), (146, 342), (160, 290), (186, 320),
            (232, 330), (272, 392), (282, 480), (264, 592)], c)
    p.line([(196, 322), (246, 350), (270, 420), (272, 520)], d, 10)
    p.dot(168, 368, 9, "#f2c14e")
    p.dot(108, 424, 4, d)
    p.glow(168, 368, 22, "#f2c14e", 130)
    for x, h, col in ((470, 1.0, "#f3e8d2"), (540, 0.8, "#f3e8d2"), (396, 0.66, "#f3e8d2")):  # white pawns
        b = 470 + 150 * h
        p.oval(x, b, 40 * h, 12 * h, col)
        p.poly([(x - 32 * h, b), (x + 32 * h, b), (x + 14 * h, b - 78 * h), (x - 14 * h, b - 78 * h)], col)
        p.oval(x, b - 78 * h, 22 * h, 7 * h, "#d8c8a6")
        p.dot(x, b - 104 * h, 24 * h, col)


@scene("don-quijote-de-la-mancha")
def _(p, rnd):
    p.sky("#f08a4b", "#ffe3a3", 0.65)
    p.glow(300, 380, 190, "#fff3c4", 220)
    p.dot(300, 380, 92, "#fff1b8")
    p.hill(470, 26, "#c98a3c", 0.5)

    def mill(x, b, s, turn):
        p.poly([(x - 34 * s, b), (x + 34 * s, b), (x + 25 * s, b - 104 * s), (x - 25 * s, b - 104 * s)], "#fff6e2")
        p.poly([(x + 6 * s, b), (x + 34 * s, b), (x + 25 * s, b - 104 * s), (x + 6 * s, b - 104 * s)], "#ead9b8")
        p.poly([(x - 32 * s, b - 102 * s), (x + 32 * s, b - 102 * s), (x, b - 148 * s)], "#4a3a4f")
        p.box(x - 8 * s, b - 30 * s, x + 8 * s, b, "#6b3e28", 4)
        p.box(x - 5 * s, b - 72 * s, x + 5 * s, b - 58 * s, "#4a3a4f")
        for k in range(4):
            at = tilted(x, b - 108 * s, turn + k * 90)
            p.line([at(0, 0), at(98 * s, 0)], "#4a3a4f", 4 * s)
            p.poly([at(22 * s, 0), at(98 * s, 0), at(98 * s, 22 * s), at(22 * s, 22 * s)], "#fffaf0")
            for i in range(4):
                p.line([at((30 + i * 20) * s, 0), at((30 + i * 20) * s, 22 * s)], "#4a3a4f", 1.6)
        p.dot(x, b - 108 * s, 7 * s, "#4a3a4f")

    mill(84, 470, 1.15, 20)
    mill(506, 458, 1.35, 38)
    mill(224, 456, 0.62, 10)
    mill(396, 452, 0.55, 30)
    p.hill(600, 16, "#8a5a2b", 1.0, 1.4)
    c = "#241a2b"  # the two of them, against the light

    def horse(x, b, s, lean):
        p.oval(x, b - 88 * s, 62 * s, 24 * s * lean, c)
        for dx, f in ((-48, -6), (-36, 6), (40, -4), (52, 8)):
            p.line([(x + dx * s, b - 84 * s), (x + (dx + f) * s, b - 42 * s), (x + (dx + f * 0.3) * s, b)], c, 10 * s)
        p.line([(x + 50 * s, b - 96 * s), (x + 82 * s, b - 146 * s)], c, 22 * s)
        p.line([(x + 80 * s, b - 146 * s), (x + 112 * s, b - 128 * s)], c, 16 * s)
        p.poly([(x + 74 * s, b - 150 * s), (x + 78 * s, b - 172 * s), (x + 88 * s, b - 152 * s)], c)
        p.line([(x - 60 * s, b - 92 * s), (x - 82 * s, b - 50 * s)], c, 8 * s)

    horse(200, 664, 1.25, 0.86)
    p.line([(196, 548), (200, 440)], c, 24)  # thin don Quijote and his lance
    p.dot(204, 412, 17, c)
    p.poly([(200, 420), (226, 424), (214, 452)], c)
    p.oval(204, 398, 28, 7, c)
    p.pie(204, 398, 17, 18, 180, 360, c)
    p.line([(202, 468), (250, 500)], c, 11)
    p.line([(236, 620), (270, 268)], c, 6)
    p.poly([(262, 276), (270, 236), (280, 278)], c)
    p.line([(200, 546), (232, 590), (226, 634)], c, 14)
    p.oval(164, 500, 18, 34, c)
    horse(420, 668, 0.86, 1.3)
    p.oval(412, 548, 42, 46, c)  # round Sancho
    p.dot(416, 494, 21, c)
    p.oval(416, 480, 30, 6, c)
    p.pie(416, 480, 18, 13, 180, 360, c)
    p.line([(428, 582), (446, 622)], c, 15)
    p.box(356, 566, 386, 606, c, 8)
    p.hill(676, 6, "#5b3820", 0.2, 2)


@scene("leyendas-de-becquer")
def _(p, rnd):
    p.sky("#0a1420", "#1f4a4a", 0.8)
    p.stars(rnd, 60, 260)
    moon(p, 300, 140, 52, "#eef7e8", 90)
    for x, s in ((-6, 3.0), (90, 2.2), (510, 2.2), (606, 3.0)):
        c = "#071018"
        p.poly([(x - 14 * s, 560), (x - 6 * s, 60), (x + 6 * s, 60), (x + 14 * s, 560)], c)
        k = 1 if x < 300 else -1
        for y, ln in ((150, 58), (230, 40), (90, 48)):
            p.line([(x, y + 34), (x + k * ln * s * 0.6, y), (x + k * ln * s, y + 6)], c, 5 * s)
    c = "#12242c"  # the ruined chapel
    p.box(214, 260, 386, 440, c)
    p.poly([(206, 262), (260, 186), (290, 214), (310, 196), (394, 262)], c)
    p.box(284, 300, 316, 372, "#2f6b62", 0)
    p.pie(300, 302, 16, 26, 180, 360, "#2f6b62")
    p.box(230, 170, 254, 270, c)
    p.oval(242, 192, 8, 10, "#c9a24b")
    p.box(0, 430, W, H, "#0d2b30")
    p.glow(300, 520, 170, "#3fae8f", 110)
    p.oval(300, 560, 270, 110, "#12453f")  # the spring
    for i in range(5):
        p.soft(lambda q, i=i: q.arc(300, 566, 240 - i * 42, 92 - i * 15, 0, 360, "#7fe0c0", 3), 130)
    p.soft(lambda q: q.poly([(286, 194), (314, 194), (360, 640), (240, 640)], "#eef7e8"), 60, 6)
    # a face in the water: hair and two green eyes
    p.soft(lambda q: (q.oval(300, 560, 92, 78, "#e9c978"), q.oval(300, 556, 58, 62, "#dff5e8")), 150, 5)
    for k in (-1, 1):
        p.glow(300 + k * 25, 548, 20, "#4dff9a", 220)
        p.oval(300 + k * 25, 548, 14, 8, "#eafff2")
        p.dot(300 + k * 25, 548, 7, "#10c469")
        p.dot(300 + k * 25, 548, 3, "#04331b")
    p.arc(300, 582, 13, 7, 20, 160, "#b5566a", 4)
    p.line([(0, 500), (96, 470), (176, 486)], "#071018", 11)  # the blue ribbon, left on a branch
    for k in (-1, 1):
        p.poly([(120, 478), (120 + k * 40, 454), (120 + k * 38, 500)], "#3a7bd5")
        p.line([(120, 482), (120 + k * 15, 528), (120 + k * 9, 578)], "#2f66b5" if k > 0 else "#3a7bd5", 11)
    p.dot(120, 478, 11, "#2f66b5")


@scene("la-vida-es-sueno")
def _(p, rnd):
    for y in range(0, H, 6):  # night on one side, a dream of gold on the other
        k = y / H
        p.box(0, y, 300, y + 6, "#%02x%02x%02x" % (int(18 + 26 * k), int(22 + 26 * k), int(44 + 34 * k)))
        p.box(300, y, W, y + 6, "#%02x%02x%02x" % (int(250 - 20 * k), int(206 - 60 * k), int(120 - 50 * k)))
    for i in range(9):
        for j in range(3):
            p.arc(50 + j * 100 + (i % 2) * 50, 60 + i * 80, 50, 40, 180, 360, "#262c4e", 3)
    p.box(60, 120, 170, 260, "#0c1024", 6)
    p.dot(120, 180, 22, "#dfe6ff")
    for x in (82, 104, 126, 148):
        p.box(x - 4, 120, x + 4, 260, "#3a4066")
    for i in range(10):
        a = math.radians(-90 + i * 20)
        p.poly([(300, 330), (300 + 420 * math.cos(a - 0.07), 330 + 420 * math.sin(a - 0.07)), (300 + 420 * math.cos(a + 0.07), 330 + 420 * math.sin(a + 0.07))], "#ffe6a3")
    p.box(470, 90, 530, 660, "#e0a03c")
    p.box(456, 80, 544, 104, "#f7dc9a", 4)
    for i in range(4):
        p.line([(480 + i * 14, 110), (480 + i * 14, 650)], "#c9862a", 3)
    skin_n, skin_d = "#a58a86", "#f1c9a5"
    # one man, half prisoner, half king
    p.poly([(300, 380), (180, 420), (150, 660), (300, 660)], "#5b4636")
    for i in range(16):
        p.line([(160 + (i * 9) % 130, 440 + (i * 29) % 200), (152 + (i * 9) % 130, 470 + (i * 29) % 200)], "#7a614c", 5)
    p.poly([(300, 380), (420, 420), (450, 660), (300, 660)], "#a4243b")
    p.poly([(300, 380), (340, 390), (330, 660), (300, 660)], "#f7e7c0")
    p.poly([(300, 372), (396, 404), (408, 436), (300, 414)], "#fffaf0")
    for x, y in ((330, 402), (358, 412), (386, 424)):
        p.oval(x, y, 4, 7, INK)
    p.box(276, 340, 300, 396, skin_n)
    p.box(300, 340, 324, 396, skin_d)
    p.pie(300, 280, 76, 88, 90, 270, skin_n)
    p.pie(300, 280, 76, 88, 270, 450, skin_d)
    p.pie(300, 262, 84, 84, 180, 270, "#2a2024")
    p.pie(300, 262, 84, 84, 270, 360, "#5b3a22")
    p.poly([(216, 262), (300, 200), (300, 236), (240, 268), (226, 330)], "#2a2024")
    p.poly([(384, 262), (300, 200), (300, 236), (360, 268), (376, 300)], "#5b3a22")
    p.poly([(300, 212), (300, 130), (322, 168), (348, 122), (362, 170), (392, 140), (380, 222)], "#f2c14e")
    for x, y in ((300, 130), (348, 122), (392, 140)):
        p.dot(x, y, 8, "#d62839")
    p.line([(250, 292), (278, 292)], "#2a2024", 5)  # asleep, awake
    p.oval(336, 290, 15, 10, "#ffffff")
    p.dot(336, 290, 6, "#5b3a22")
    p.line([(286, 330), (314, 330)], "#8a4a44", 5)
    for i in range(7):  # the chain
        p.arc(186 - i * 24, 560 + i * 12, 16, 10, 0, 360, "#8d94b5", 6)
    p.box(180, 540, 226, 572, "#8d94b5", 8)


@scene("marianela")
def _(p, rnd):
    p.sky("#9ad1e3", "#fdf1d2", 0.7)
    p.cloud(130, 100, 0.8)
    p.cloud(440, 150, 1.0)
    p.cloud(300, 70, 0.5)
    p.hill(380, 36, "#c46a4a", 0.2, 1.7)
    p.hill(420, 26, "#a9553a", 1.8, 1.4)
    for x, h in ((470, 96), (500, 74)):
        p.box(x, 404 - h, x + 16, 410, "#7a4030")
    p.soft(lambda q: (q.cloud(486, 280, 0.5, "#ffffff"), q.cloud(520, 240, 0.4, "#ffffff")), 150)
    p.hill(470, 22, "#7fae5a", 0.5)
    p.hill(560, 14, "#94c069", 1.6, 1.5)
    for _ in range(110):
        x, y = rnd.uniform(0, W), rnd.uniform(500, 720)
        p.dot(x, y, 2.4 + (y - 500) / 60, rnd.choice(("#ffffff", "#ffd166", "#e63973", "#7b5ea7", "#ff8fa3")))
    p.person(338, 660, 1.5, "#f1c9a5", "#f7f3ea", "#5b6b85", "#5b3a22", arms=(34, 14))
    for k in (-1, 1):  # his eyes, closed
        p.arc(338 + k * 13, 396, 8, 5, 10, 170, "#5b3a22", 3)
    p.person(222, 662, 1.0, "#c98f6b", "#8c6a4e", "#6f5440", "#3b2416", long_hair=True, skirt=True, arms=(98, 60), shoes="#c98f6b")
    for i in range(6):  # a flower in her hair
        a = i / 6 * 6.28
        p.dot(240 + 8 * math.cos(a), 476 + 8 * math.sin(a), 6, "#ffd166")
    p.dot(240, 476, 5, "#e07a2f")
    p.line([(158, 486), (140, 442)], "#4f8a4c", 4)  # the one she describes to him
    for i in range(7):
        a = i / 7 * 6.28
        p.oval(138 + 13 * math.cos(a), 432 + 13 * math.sin(a), 9, 9, "#e63973")
    p.dot(138, 432, 8, "#ffd166")
    p.dog(470, 668, 0.95, "#e9ddcb", "#8c5a3a")


@scene("la-traductora-de-silencios")
def _(p, rnd):
    p.sky("#1f3b4d", "#e0a47c", 0.8)
    p.box(0, 0, W, 520, "#27485a")
    p.box(60, 60, 540, 500, "#16303e", 8)  # the window on the street
    p.box(76, 76, 524, 500, "#f2b98a", 4)
    p.glow(300, 330, 150, "#fff0cf", 190)
    p.box(76, 380, 524, 500, "#6f97a8")
    p.dot(300, 384, 52, "#fff0cf")
    p.box(76, 384, 524, 500, "#6f97a8")
    for i in range(9):
        p.soft(lambda q, i=i: q.line([(260 - i * 6, 396 + i * 11), (340 + i * 6, 396 + i * 11)], "#fff0cf", 4), 200 - i * 16)
    for i, h in enumerate((130, 190, 150, 0, 0, 0, 120, 170, 210)):
        if h:
            p.house(70 + i * 51, 420, 50, h, "#3a5a6c", "#2c4656", "#ffe0a0", 4, 2)
    p.box(296, 76, 304, 500, "#16303e")
    p.box(0, 500, W, 516, "#8c5a3a")
    p.box(0, 516, W, H, "#6b3e28")
    # the tape recorder and a silence, written like music
    p.box(170, 540, 430, 668, "#d9cfc0", 12)
    p.box(182, 552, 418, 656, "#3a3f47", 8)
    for x in (242, 358):
        p.dot(x, 600, 42, "#8c5a3a")
        p.dot(x, 600, 34, "#5b3216")
        p.dot(x, 600, 14, "#d9cfc0")
        for i in range(3):
            a = i / 3 * 6.28 + 0.4
            p.line([(x, 600), (x + 13 * math.cos(a), 600 + 13 * math.sin(a))], "#3a3f47", 4)
    p.line([(242, 642), (358, 642)], "#5b3216", 3)
    wave = []
    for i in range(121):
        x = 40 + i * 4.35
        k = abs(i - 60) / 60
        wave.append((x, 250 + (46 * k ** 2.2) * math.sin(i * 0.9)))
    p.line(wave, "#fff6e0", 6)
    p.glow(300, 250, 40, "#fff6e0", 150)
    p.person(96, 680, 1.35, "#e0ac86", "#7b3b52", "#3b2a3f", "#3b2416", long_hair=True, arms=(10, 26))
    p.person(508, 680, 1.35, "#d9a27e", "#4b6a7a", "#33415c", "#e4e4ea", arms=(26, 10))
    p.oval(300, 536, 24, 7, "#ffffff")
    p.box(284, 512, 316, 534, "#ffffff", 7)
    p.arc(318, 522, 9, 8, 270, 90, "#ffffff", 4)


# A long title makes a tall box: these pictures are moved up, so it does not hide their feet.
LIFT = {
    "es-don-quijote-de-la-mancha": 40,
    "es-lazarillo-de-tormes": 40,
    "es-fabulas-de-samaniego-e-iriarte": 28,
    "es-la-ratita-presumida-y-otros-cuentos": 36,
}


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
