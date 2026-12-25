"""Draws the French shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of the
other shelves (a picture filling the cover, a dark box near the foot with the title in white
capitals and the author under it). The pictures are drawn here from simple shapes, so every cover
is original artwork with no outside source. The grain and the title box are those of the German
shelf (scripts/german-books/build_covers.py).

Run from the repository root:  python3 scripts/french-books/build_covers.py [slug ...]
Needs Pillow with WebP support and the Liberation fonts.
"""

import importlib.util
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "french-books" / "books.json"
OUT = ROOT / "public" / "book-covers"
W, H, S = 600, 900, 2  # drawn at twice the size, then made smaller, so edges are smooth

_spec = importlib.util.spec_from_file_location(
    "german_covers", ROOT / "scripts" / "german-books" / "build_covers.py"
)
german = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(german)

INK = "#1d1a26"


def rgba(h, a=255):
    return german.rgb(h) + (a,)


class Pen:
    """Draws on a picture in cover units (600 x 900), whatever its real size."""

    def __init__(self, img):
        self.img, self.d = img, ImageDraw.Draw(img)

    @staticmethod
    def _pts(points):
        flat = [v for p in points for v in (p if isinstance(p, (tuple, list)) else (p,))]
        return [v * S for v in flat]

    def poly(self, points, c):
        self.d.polygon(self._pts(points), fill=rgba(c))

    def oval(self, x, y, rx, ry, c):
        self.d.ellipse(self._pts([(x - rx, y - ry), (x + rx, y + ry)]), fill=rgba(c))

    def dot(self, x, y, r, c):
        self.oval(x, y, r, r, c)

    def box(self, x0, y0, x1, y1, c, r=0):
        self.d.rounded_rectangle(self._pts([(x0, y0), (x1, y1)]), radius=r * S, fill=rgba(c))

    def line(self, points, c, w=4):
        self.d.line(self._pts(points), fill=rgba(c), width=int(w * S), joint="curve")
        for x, y in (points[0], points[-1]):
            self.dot(x, y, w / 2, c)

    def arc(self, x, y, rx, ry, a0, a1, c, w=4):
        self.d.arc(self._pts([(x - rx, y - ry), (x + rx, y + ry)]), a0, a1, fill=rgba(c), width=int(w * S))

    def pie(self, x, y, rx, ry, a0, a1, c):
        self.d.pieslice(self._pts([(x - rx, y - ry), (x + rx, y + ry)]), a0, a1, fill=rgba(c))

    def soft(self, draw, alpha=120, blur=0):
        """Something see-through: `draw` gets a pen on a layer of its own."""
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        draw(Pen(layer))
        if blur:
            # Blurred with its colours weighed by how solid they are, so a glow has no dark rim.
            layer = layer.convert("RGBa").filter(ImageFilter.GaussianBlur(blur * S)).convert("RGBA")
        layer.putalpha(layer.getchannel("A").point(lambda v: v * alpha // 255))
        self.img.alpha_composite(layer)

    # ---- skies and grounds ----
    def sky(self, top, bottom, to=1.0):
        a, b = german.rgb(top), german.rgb(bottom)
        for y in range(H * S):
            self.d.line([(0, y), (W * S, y)], fill=german.mix(a, b, min(1, y / (H * S * to))))

    def glow(self, x, y, r, c, alpha=150):
        self.soft(lambda p: p.dot(x, y, r, c), alpha, r * 0.45)

    def stars(self, rnd, n=90, ymax=420):
        for _ in range(n):
            self.dot(rnd.uniform(0, W), rnd.uniform(0, ymax), rnd.choice([0.8, 1, 1.4, 2]), "#fff8e0")

    def hill(self, base, amp, c, phase=0.0, freq=1.3):
        pts = [(x, base + amp * math.sin(x / W * math.pi * freq + phase)) for x in range(0, W + 9, 8)]
        self.poly([(0, H), *pts, (W + 8, H)], c)

    def peaks(self, tops, base, c, snow=None):
        for x, y, half in tops:
            self.poly([(x - half, base), (x, y), (x + half, base)], c)
            if snow:
                k = 0.28
                h = (base - y) * k
                self.poly([(x, y), (x + half * k, y + h), (x + half * k * 0.4, y + h * 0.75), (x, y + h * 1.15),
                           (x - half * k * 0.45, y + h * 0.7), (x - half * k, y + h)], snow)

    def sea(self, rnd, top, c, light, n=70):
        self.box(0, top, W, H, c)
        for _ in range(n):
            y = rnd.uniform(top + 6, H)
            x, ln = rnd.uniform(-30, W), rnd.uniform(14, 70)
            self.soft(lambda p, x=x, y=y, ln=ln: p.line([(x, y), (x + ln, y)], light, 2), 90)

    def cloud(self, x, y, s, c="#ffffff"):
        for dx, dy, r in ((-46, 8, 26), (-18, -10, 34), (20, -6, 30), (50, 10, 22)):
            self.dot(x + dx * s, y + dy * s, r * s, c)
        self.box(x - 70 * s, y + 6 * s, x + 70 * s, y + 34 * s, c, 14 * s)

    def tree(self, x, base, s, leaf, trunk="#5b3d2e"):
        self.box(x - 6 * s, base - 70 * s, x + 6 * s, base, trunk)
        for dx, dy, r in ((0, -120, 44), (-30, -90, 34), (30, -90, 34)):
            self.dot(x + dx * s, base + dy * s, r * s, leaf)

    def pine(self, x, base, s, c):
        for k in range(4):
            y = base - 150 * s + k * 34 * s
            w = (20 + k * 12) * s
            self.poly([(x, y), (x - w, y + 56 * s), (x + w, y + 56 * s)], c)
        self.box(x - 5 * s, base - 12 * s, x + 5 * s, base + 6 * s, c)

    def rain(self, rnd, n, c, y1=700, alpha=120):
        def drops(p):
            for _ in range(n):
                x, y = rnd.uniform(0, W), rnd.uniform(0, y1)
                p.line([(x, y), (x - 4, y + 17)], c, 1.6)
        self.soft(drops, alpha)

    def snow(self, rnd, n=170, y1=900):
        for _ in range(n):
            self.dot(rnd.uniform(0, W), rnd.uniform(0, y1), rnd.uniform(1, 3.2), "#ffffff")

    # ---- houses ----
    def house(self, x, base, w, h, wall, roof, window="#ffd98a", rows=2, cols=2, door=None):
        self.box(x, base - h, x + w, base, wall)
        self.poly([(x - 8, base - h), (x + w * 0.18, base - h - w * 0.42), (x + w * 0.82, base - h - w * 0.42),
                   (x + w + 8, base - h)], roof)
        cw, ch = w / (cols * 2 + 1), h / (rows * 2 + 1)
        for r in range(rows):
            for c in range(cols):
                wx, wy = x + cw * (1 + 2 * c), base - h + ch * (0.8 + 2 * r)
                self.box(wx, wy, wx + cw, wy + ch * 1.15, window, 2)
        if door:
            self.box(x + w / 2 - w * 0.1, base - h * 0.24, x + w / 2 + w * 0.1, base, door, 3)

    # ---- people and animals (no faces: a reader imagines them) ----
    def person(self, x, base, s, skin, top, legs, hair, long_hair=False, skirt=False, arms=(20, 20), shoes=INK):
        """A standing figure, 200 units tall at s=1. `arms`: how far each hand is lifted (0 to 100)."""
        if skirt:
            self.poly([(x - 20 * s, base - 100 * s), (x + 20 * s, base - 100 * s), (x + 38 * s, base - 40 * s),
                       (x - 38 * s, base - 40 * s)], legs)
            for k in (-1, 1):
                self.box(x + k * 12 * s - 5 * s, base - 42 * s, x + k * 12 * s + 5 * s, base - 4 * s, skin)
        else:
            for k in (-1, 1):
                self.box(x + k * 12 * s - 10 * s, base - 95 * s, x + k * 12 * s + 9 * s, base - 4 * s, legs, 4 * s)
        for k in (-1, 1):
            self.box(x + k * 13 * s - 13 * s, base - 9 * s, x + k * 13 * s + 13 * s, base, shoes, 4 * s)
        if long_hair:
            self.box(x - 25 * s, base - 192 * s, x + 25 * s, base - 128 * s, hair, 18 * s)
        for k, lift in zip((-1, 1), arms):
            hx, hy = x + k * (44 + lift * 0.12) * s, base - (84 + lift * 1.1) * s
            self.line([(x + k * 20 * s, base - 140 * s), (x + k * 38 * s, base - (112 + lift * 0.45) * s), (hx, hy)], top, 14 * s)
            self.dot(hx, hy, 8 * s, skin)
        self.box(x - 27 * s, base - 153 * s, x + 27 * s, base - 82 * s, top, 14 * s)
        self.box(x - 7 * s, base - 163 * s, x + 7 * s, base - 146 * s, skin)
        self.dot(x, base - 178 * s, 21 * s, skin)
        self.pie(x, base - 182 * s, 24 * s, 24 * s, 175, 365, hair)

    def cat(self, x, base, s, c):
        german.m_cat(Units(self), rgba(c), x, base, s)

    def dog(self, x, base, s, c, ear, collar="#d62839"):
        """A small dog sitting, seen from the side, looking right."""
        self.poly([(x - 42 * s, base), (x - 34 * s, base - 62 * s), (x + 8 * s, base - 104 * s), (x + 34 * s, base - 92 * s),
                   (x + 30 * s, base)], c)
        self.oval(x - 22 * s, base - 26 * s, 34 * s, 28 * s, c)
        self.line([(x - 48 * s, base - 14 * s), (x - 74 * s, base - 34 * s), (x - 78 * s, base - 58 * s)], c, 11 * s)
        self.dot(x + 24 * s, base - 122 * s, 32 * s, c)
        self.oval(x + 55 * s, base - 114 * s, 25 * s, 15 * s, c)
        self.dot(x + 78 * s, base - 118 * s, 6 * s, INK)
        self.dot(x + 34 * s, base - 130 * s, 4 * s, INK)
        self.oval(x + 4 * s, base - 118 * s, 13 * s, 28 * s, ear)
        self.line([(x + 2 * s, base - 91 * s), (x + 36 * s, base - 88 * s)], collar, 8 * s)
        for k in (12, 30):
            self.oval(x + k * s, base - 5 * s, 14 * s, 7 * s, c)


class Units:
    """Lets the German shelf's silhouettes (drawn with Pillow's own calls) use a Pen."""

    def __init__(self, pen):
        self.d = pen.d

    @staticmethod
    def _m(xy):
        return [tuple(v * S for v in p) if isinstance(p, (tuple, list)) else p * S for p in xy]

    def ellipse(self, xy, fill=None):
        self.d.ellipse(self._m(xy), fill=fill)

    def polygon(self, xy, fill=None):
        self.d.polygon(self._m(xy), fill=fill)

    def rectangle(self, xy, fill=None):
        self.d.rectangle(self._m(xy), fill=fill)

    def rounded_rectangle(self, xy, radius=0, fill=None):
        self.d.rounded_rectangle(self._m(xy), radius=radius * S, fill=fill)

    def line(self, xy, fill=None, width=1):
        self.d.line(self._m(xy), fill=fill, width=width * S, joint="curve")

    def arc(self, xy, a, b, fill=None, width=1):
        self.d.arc(self._m(xy), a, b, fill=fill, width=width * S)


# ---- one picture per book ---------------------------------------------------------------------

SCENES = {}


def scene(name):
    def keep(fn):
        SCENES["fr-" + name] = fn
        return fn
    return keep


@scene("le-marche-du-samedi")
def _(p, rnd):
    p.sky("#8fd3f0", "#fdf3d8", 0.8)
    p.cloud(120, 110, 0.9)
    p.cloud(470, 70, 0.7)
    for i, (w, h, c) in enumerate(((130, 230, "#f3c9a5"), (120, 280, "#e9a98a"), (140, 210, "#f6dcae"), (130, 260, "#dba58c"), (120, 220, "#f3c9a5"))):
        p.house(-20 + i * 128, 470, w, h, c, "#8c4a3c", "#fff4d6", 3, 2)
    p.box(0, 465, W, H, "#e8d3b0")
    for i in range(10):  # the striped awning
        p.poly([(20 + i * 56, 290), (76 + i * 56, 290), (76 + i * 56, 360), (20 + i * 56, 360)], "#e63946" if i % 2 == 0 else "#ffffff")
        p.pie(48 + i * 56, 360, 28, 20, 0, 180, "#e63946" if i % 2 == 0 else "#ffffff")
    for x in (34, 566):
        p.box(x - 5, 360, x + 5, 640, "#7a5236")
    p.box(20, 540, 580, 660, "#9c6b43", 6)
    p.box(20, 540, 580, 556, "#7a5236")
    for x0, c, r in ((70, "#e63946", 15), (190, "#ffb703", 15), (430, "#6a994e", 17), (530, "#f77f00", 16)):
        for dx, dy in ((-32, 0), (0, 0), (32, 0), (-16, -24), (16, -24), (0, -48)):
            p.dot(x0 + dx, 528 + dy, r, c)
    p.oval(310, 508, 58, 40, "#f4811f")
    for dx in (-30, 0, 30):
        p.arc(310 + dx * 0.6, 508, 24, 40, 0, 360, "#c95f0a", 3)
    p.box(304, 456, 316, 474, "#557a34", 3)
    p.person(300, 700, 0.95, "#f1c9a5", "#2a6fbb", "#33415c", "#5b3a29", arms=(5, 75))


@scene("un-chien-dans-le-bus")
def _(p, rnd):
    p.sky("#ffd6a5", "#fff1dc", 0.7)
    for i, h in enumerate((250, 320, 280, 340, 260)):
        p.house(-30 + i * 130, 520, 124, h, ("#f2b8a0", "#e5989b", "#f7cfa8")[i % 3], "#7d5a5a", "#fff3d6", 4, 2)
    p.box(0, 520, W, H, "#6d6875")
    p.box(0, 505, W, 535, "#cbbfb2")
    p.box(-60, 200, 560, 610, "#2a9d8f", 40)
    p.box(-60, 470, 560, 500, "#f4f1de")
    p.box(-60, 225, 545, 440, "#1f7a70", 26)
    p.box(-30, 240, 175, 425, "#d9f2f7", 12)
    p.box(195, 240, 530, 425, "#d9f2f7", 12)
    p.dog(340, 428, 1.25, "#8a5a3b", "#f7f3ea")
    for x in (110, 450):
        p.dot(x, 610, 48, INK)
        p.dot(x, 610, 22, "#cfd2d6")
    p.dot(535, 540, 15, "#ffe08a")
    p.box(212, 160, 330, 205, "#f4f1de", 8)
    lettering(p, 271, 183, "4", 34, "#1f7a70")


@scene("la-valise-rouge")
def _(p, rnd):
    p.sky("#48bfe3", "#caf0f8", 0.6)
    p.glow(470, 130, 70, "#fff3b0", 220)
    p.dot(470, 130, 46, "#fff3b0")
    p.sea(rnd, 420, "#0096c7", "#ffffff", 50)
    p.hill(600, 14, "#f4d9a6", 0.6)
    for x, c in ((130, "#ffd166"), (180, "#06d6a0"), (225, "#b388eb")):
        p.line([(x, 250 - (x - 130) * 0.5), (240, 470)], "#ffffff", 2)
        p.oval(x, 215 - (x - 130) * 0.5, 30, 38, c)
    p.box(255, 395, 345, 440, "#8d1f2d", 14)
    p.box(270, 410, 330, 450, "#0096c7", 8)
    p.box(150, 430, 450, 650, "#d62839", 24)
    for x in (195, 405):
        p.box(x - 12, 430, x + 12, 650, "#a01c2b")
        p.box(x - 16, 520, x + 16, 548, "#f2c14e", 4)
    p.box(255, 500, 345, 560, "#fff4e0", 8)
    p.glow(300, 530, 16, "#ff8a8a", 160)
    p.dot(300, 530, 17, "#ff2e3d")
    p.dot(294, 524, 5, "#ffb3b8")
    p.oval(516, 640, 66, 17, "#e9b44c")  # a straw hat on the sand
    p.pie(516, 638, 38, 46, 180, 360, "#f2c868")
    p.box(478, 624, 554, 638, "#d62839", 3)


@scene("le-canape-dans-l-escalier")
def _(p, rnd):
    p.sky("#f9dcc4", "#f8c6a4")
    for i in range(7):
        p.box(0, 90 + i * 100, W, 93 + i * 100, "#f3b995")
    p.box(60, 110, 170, 310, "#6d8ea0", 6)
    p.dot(152, 215, 6, "#f2c14e")
    p.box(72, 128, 158, 170, "#5b7a8b", 4)
    for i in range(9):  # the stairs, going up to the right
        x, y = 40 + i * 66, 680 - i * 52
        p.box(x, y, W, y + 60, "#b5785a" if i % 2 == 0 else "#a96c50")
        p.box(x - 4, y, W, y + 9, "#8a523b")
    for i in range(10):
        x, y = 20 + i * 66, 690 - i * 52
        p.line([(x, y - 170), (x, y - 40)], "#fff3e6", 5)
    p.line([(20, 520), (614, 52)], "#8a523b", 9)
    turn = math.radians(-38)

    def at(x, y):  # the sofa is drawn flat, then tilted with the stairs
        return (318 + x * math.cos(turn) - y * math.sin(turn), 408 + x * math.sin(turn) + y * math.cos(turn))

    def part(x0, y0, x1, y1, c, r=14):
        p.poly([at(x0 + r, y0), at(x1 - r, y0), at(x1, y0 + r), at(x1, y1 - r), at(x1 - r, y1), at(x0 + r, y1),
                at(x0, y1 - r), at(x0, y0 + r)], c)
        for cx, cy in ((x0 + r, y0 + r), (x1 - r, y0 + r), (x1 - r, y1 - r), (x0 + r, y1 - r)):
            p.dot(*at(cx, cy), r, c)

    for x in (-140, 140):
        p.line([at(x, 60), at(x * 1.04, 88)], "#5b3a29", 11)
    part(-160, -84, 160, 40, "#2d6a4f", 22)
    part(-118, -66, -4, 14, "#40916c", 12)
    part(4, -66, 118, 14, "#40916c", 12)
    part(-124, 4, 0, 44, "#52b788", 12)
    part(0, 4, 124, 44, "#52b788", 12)
    part(-160, 38, 160, 66, "#2d6a4f", 8)
    part(-184, -30, -122, 66, "#1b4332", 18)
    part(122, -30, 184, 66, "#1b4332", 18)
    p.person(84, 662, 0.95, "#c98f6b", "#ffb703", "#33415c", "#22181c", arms=(30, 96))
    p.person(558, 266, 0.85, "#f1c9a5", "#e63946", "#2b2d42", "#a44a1f", long_hair=True, arms=(52, 20))


@scene("le-gateau-de-leo")
def _(p, rnd):
    p.sky("#ffe5ec", "#ffc2d1")
    for x in range(0, W, 60):
        for y in range(0, 560, 60):
            p.dot(x + (30 if (y // 60) % 2 else 0), y, 5, "#ffb3c6")
    p.box(0, 560, W, H, "#8d5b4c")
    p.box(0, 560, W, 580, "#6f4438")
    p.oval(300, 600, 190, 34, "#ffffff")
    p.oval(300, 594, 160, 24, "#e3eef5")
    for i in range(11):  # the tower of crêpes
        y = 580 - i * 22
        off = (-6, 5, -3, 7, 0, -7, 4)[i % 7]
        p.oval(300 + off, y, 124 - i * 1.6, 19, "#e9b872" if i % 2 == 0 else "#d99a4e")
        p.oval(300 + off, y - 5, 116 - i * 1.6, 14, "#f6d39a")
        if i % 2:
            p.oval(300 + off + 78, y + 4, 14, 9, "#c1121f")
            p.oval(300 + off - 70, y + 5, 16, 8, "#c1121f")
    p.oval(300, 352, 70, 12, "#c1121f")
    p.box(294, 285, 306, 352, "#8ecae6", 3)
    p.glow(300, 262, 34, "#ffd166", 200)
    p.oval(300, 266, 9, 17, "#ff9f1c")
    p.oval(300, 271, 4, 9, "#fff3b0")
    p.cat(506, 600, 0.75, "#5c5470")
    for _ in range(26):
        p.dot(506 + rnd.uniform(-46, 46), 600 - rnd.uniform(10, 150), rnd.uniform(2, 5), "#ffffff")
    p.oval(92, 590, 52, 16, "#2b2118")
    p.oval(92, 582, 44, 12, "#40332a")


@scene("une-journee-a-paris")
def _(p, rnd):
    p.sky("#3d348b", "#f7a072", 0.75)
    p.stars(rnd, 50, 240)
    p.glow(130, 430, 90, "#ffd6a0", 150)
    for i in range(12):
        h = rnd.uniform(70, 150)
        p.house(-20 + i * 54, 640, 54, h, "#4a3b63", "#33284a", "#ffd98a", 3, 2)
    c, x = "#2a1f3d", 300

    def half(y):  # half the width of the tower at a height: wide feet, then a slim top
        return 5 + 118 * ((y - 90) / 550) ** 2.4

    ys = [90 + i * 10 for i in range(56)]
    leg = [(x - half(y), y) for y in ys] + [(x - half(y) * 0.52, y) for y in reversed(ys)]
    p.poly(leg, c)
    p.poly([(2 * x - a, b) for a, b in leg], c)
    p.poly([(x - half(y), y) for y in ys if y <= 330] + [(x + half(y), y) for y in reversed(ys) if y <= 330], c)
    for y in range(330, 640, 22):  # the iron lattice
        w, v = half(y) * 0.95, half(y + 22) * 0.95
        for k in (-1, 1):
            p.line([(x + k * w, y), (x + k * v * 0.55, y + 22)], c, 3)
            p.line([(x + k * w * 0.55, y), (x + k * v, y + 22)], c, 3)
        if y < 400:
            p.line([(x - w * 0.55, y), (x + w * 0.55, y + 22)], c, 3)
            p.line([(x + w * 0.55, y), (x - w * 0.55, y + 22)], c, 3)
    p.line([(x, 60), (x, 100)], c, 4)
    for y, w in ((526, 88), (404, 50), (168, 15)):
        p.box(x - w, y, x + w, y + 14, c, 2)
    p.arc(x, 636, 62, 78, 180, 360, c, 9)
    for _ in range(70):
        y = rnd.uniform(120, 630)
        side = rnd.choice((-1, 1)) * rnd.uniform(0.55, 0.98)
        p.dot(x + side * half(y), y, 2.2, "#ffe8a3")
    p.box(0, 636, W, H, "#231a33")
    p.person(200, 690, 0.62, "#d9a27e", "#ef476f", "#f7f3ea", "#2b1a12", long_hair=True, arms=(8, 60))
    p.person(396, 690, 0.72, "#c98f6b", "#06d6a0", "#33415c", "#1d1310", arms=(70, 8))


@scene("mamie-dans-les-buts")
def _(p, rnd):
    p.sky("#7bdff2", "#d8f8e8", 0.6)
    p.cloud(110, 90, 0.8)
    p.cloud(500, 130, 0.6)
    for x in range(-10, 640, 74):
        p.tree(x, 420, 1.0, "#52b788" if (x // 74) % 2 else "#40916c")
    p.box(0, 410, W, H, "#80c65a")
    for i in range(5):
        p.box(0, 440 + i * 80, W, 480 + i * 80, "#74b84f")
    for x in range(90, 521, 26):
        p.line([(x, 200), (x, 560)], "#eaf6ea", 1.4)
    for y in range(200, 561, 26):
        p.line([(84, y), (516, y)], "#eaf6ea", 1.4)
    p.line([(80, 566), (80, 196), (520, 196), (520, 566)], "#ffffff", 13)
    p.person(290, 640, 1.6, "#f1c9a5", "#ffd60a", "#3a5a78", "#f5f5f5", arms=(98, 98))
    p.dot(290, 312, 19, "#ffffff")  # her white bun
    for k in (-1, 1):
        p.oval(290 + k * 34, 362, 10, 24, "#f5f5f5")
    for k in (-1, 1):
        p.dot(290 + k * 89, 331, 24, "#e63946")
    p.dot(425, 300, 36, "#ffffff")
    p.poly([(425, 284), (440, 295), (434, 313), (416, 313), (410, 295)], INK)
    for a in range(5):
        t = math.radians(a * 72 - 90)
        p.line([(425 + 17 * math.cos(t), 300 + 17 * math.sin(t)), (425 + 33 * math.cos(t), 300 + 33 * math.sin(t))], INK, 3)
    lettering(p, 290, 452, "1", 56, "#1d1a26")


@scene("un-bruit-dans-la-nuit")
def _(p, rnd):
    p.sky("#0b132b", "#1c4f5e", 0.8)
    p.stars(rnd, 110, 380)
    p.dot(470, 120, 36, "#f4f1de")
    p.dot(486, 110, 32, "#101c38")
    for x in range(-10, 640, 58):
        p.pine(x, 500, rnd.uniform(1.4, 2.4), "#0a2a2f")
    p.box(0, 495, W, H, "#123a35")
    p.glow(250, 470, 120, "#ffb347", 150)
    p.poly([(90, 600), (250, 330), (410, 600)], "#f77f00")
    p.poly([(250, 330), (410, 600), (330, 600)], "#c95f0a")
    p.poly([(196, 600), (250, 420), (304, 600)], "#ffe8a3")
    p.dot(246, 545, 19, "#5b3a29")
    p.box(226, 562, 266, 600, "#8a4fff", 10)
    p.soft(lambda q: q.poly([(262, 566), (520, 540), (520, 668), (262, 584)], "#fff3b0"), 90, 4)
    # the terrible beast
    for a in range(180, 361, 9):
        t = math.radians(a)
        p.poly([(462 + 40 * math.cos(t - 0.1), 640 + 34 * math.sin(t - 0.1)), (462 + 66 * math.cos(t), 640 + 58 * math.sin(t)),
                (462 + 40 * math.cos(t + 0.1), 640 + 34 * math.sin(t + 0.1))], "#4a3426")
    p.pie(462, 642, 52, 46, 180, 360, "#6b4b36")
    p.poly([(418, 642), (420, 612), (388, 640)], "#d9b48f")
    p.dot(389, 639, 5, INK)
    p.dot(412, 627, 4, INK)
    p.box(362, 634, 392, 645, "#c8553d", 5)


@scene("le-chat-botte-et-autres-contes")
def _(p, rnd):
    p.sky("#ffcb77", "#fef6e4", 0.75)
    p.glow(130, 170, 90, "#fff6d0", 220)
    p.hill(500, 30, "#c9d8a0", 0.4)
    for sx, sh, sw in ((400, 250, 38), (455, 310, 44), (515, 230, 36)):
        p.box(sx - sw / 2, 500 - sh * 0.7, sx + sw / 2, 505, "#a98fb5")
        p.poly([(sx - sw / 2 - 6, 500 - sh * 0.7), (sx, 500 - sh * 1.05), (sx + sw / 2 + 6, 500 - sh * 0.7)], "#6d597a")
        p.box(sx - 5, 500 - sh * 0.5, sx + 5, 500 - sh * 0.42, "#ffe9a8", 3)
    p.box(385, 400, 530, 505, "#a98fb5")
    p.hill(590, 18, "#90a955", 1.2, 1.6)
    c = "#e07a2f"
    p.line([(130 + 74 * math.cos(math.radians(a)) + 10, 500 + 62 * math.sin(math.radians(a))) for a in range(60, 236, 8)], c, 20)
    p.oval(250, 490, 62, 92, c)
    p.oval(250, 505, 36, 62, "#f7d9b0")
    p.dot(250, 366, 60, c)
    for k in (-1, 1):
        p.poly([(250 + k * 56, 350), (250 + k * 50, 280), (250 + k * 16, 312)], c)
        p.dot(250 + k * 22, 366, 9, "#fefae0")
        p.dot(250 + k * 22, 367, 5, INK)
        for j in (-6, 4, 14):
            p.line([(250 + k * 26, 386 + j * 0.5), (250 + k * 80, 378 + j * 1.4)], "#fefae0", 2)
    p.poly([(242, 382), (258, 382), (250, 392)], "#5b2e10")
    p.poly([(160, 326), (340, 326), (318, 306), (182, 306)], "#264653")  # the hat
    p.poly([(196, 308), (214, 246), (296, 246), (306, 308)], "#264653")
    for i in range(15):  # a long red feather
        t = math.radians(200 + i * 9)
        x, y = 356 + 62 * math.cos(t), 288 + 66 * math.sin(t)
        p.oval(x, y, 15 - i * 0.6, 11 - i * 0.4, "#e63946" if i % 2 else "#d62839")
    p.box(196, 292, 306, 306, "#f2c14e", 3)
    p.line([(302, 452), (356, 420), (376, 380)], c, 20)
    p.line([(198, 452), (166, 500), (206, 524)], c, 20)
    for x in (212, 288):  # the boots
        p.box(x - 28, 560, x + 28, 660, "#7f2020", 8)
        p.poly([(x - 28, 640), (x + 48, 640), (x + 52, 672), (x - 28, 672)], "#7f2020")
        p.box(x - 34, 552, x + 34, 578, "#a83232", 6)


@scene("cendrillon-et-autres-contes")
def _(p, rnd):
    p.sky("#1b1b4b", "#5f4b8b", 0.8)
    p.stars(rnd, 110, 420)
    p.box(196, 40, 404, 400, "#4b3f7a")  # the palace clock tower
    p.poly([(180, 44), (300, -60), (420, 44)], "#37305f")
    p.glow(300, 140, 90, "#fff3c4", 150)
    p.dot(300, 140, 72, "#fdf0c4")
    p.arc(300, 140, 72, 72, 0, 360, "#c9a24b", 7)
    for a in range(12):
        t = math.radians(a * 30)
        p.dot(300 + 57 * math.cos(t), 140 + 57 * math.sin(t), 3.4, "#7a5c1e")
    p.line([(300, 140), (300, 92)], "#3a2b10", 5)
    p.line([(300, 140), (296, 108)], "#3a2b10", 8)
    p.glow(300, 330, 70, "#ffd98a", 190)
    p.box(254, 286, 346, 400, "#ffe2a0")  # the lit door of the ball
    p.pie(300, 288, 46, 44, 180, 360, "#ffe2a0")
    p.line([(300, 246), (300, 400)], "#c9a24b", 3)
    for i in range(7):  # the great stairs, with a red carpet
        w = 130 + i * 44
        y = 396 + i * 44
        p.box(300 - w, y, 300 + w, y + 46, "#8d7bb8" if i % 2 == 0 else "#7d6ba8")
        p.box(300 - w, y, 300 + w, y + 7, "#b8a9dc")
        p.box(246 - i * 12, y, 354 + i * 12, y + 46, "#a4243b" if i % 2 == 0 else "#92203a")
        p.box(246 - i * 12, y, 354 + i * 12, y + 7, "#c9455b")
    g, light = "#c4ecff", "#f2fbff"  # the glass slipper
    p.glow(300, 560, 80, "#e8f8ff", 130)
    sole = [(208, 520), (222, 516), (244, 530), (276, 560), (316, 590), (352, 600), (396, 600), (410, 606), (404, 616),
            (346, 618), (300, 610), (262, 584), (236, 560), (230, 616), (220, 616), (216, 560)]
    p.poly(sole, g)
    p.poly([(206, 522), (204, 494), (216, 486), (232, 500), (262, 532), (304, 556), (348, 560), (386, 574), (410, 606),
            (352, 602), (316, 592), (276, 562), (244, 532)], g)
    p.poly([(216, 496), (232, 508), (262, 540), (304, 564), (330, 568), (300, 574), (262, 552), (232, 522)], light)
    p.dot(352, 572, 9, light)
    p.poly([(352, 560), (334, 548), (338, 572)], light)
    p.poly([(352, 560), (372, 548), (366, 572)], light)
    for x, y, r in ((420, 548, 9), (190, 470, 7), (330, 520, 6), (438, 610, 5)):
        p.line([(x - r * 2, y), (x + r * 2, y)], "#ffffff", 2)
        p.line([(x, y - r * 2), (x, y + r * 2)], "#ffffff", 2)


@scene("fables-et-sagesses")
def _(p, rnd):
    p.sky("#e9f5db", "#fefae0")
    p.dot(450, 170, 58, "#ffe08a")
    p.hill(560, 26, "#cfe1b9", 0.3)
    p.hill(620, 16, "#97a97c", 1.5)
    p.line([(-20, 330), (170, 292), (330, 304), (470, 262)], "#6b4f3a", 20)
    p.line([(170, 292), (230, 220)], "#6b4f3a", 11)
    for x, y in ((230, 214), (252, 236), (208, 238), (440, 262), (478, 250), (40, 306), (80, 300)):
        p.oval(x, y, 20, 11, "#6a994e")
    c = "#22223b"  # the crow
    p.oval(320, 256, 60, 34, c)
    p.dot(376, 226, 27, c)
    p.poly([(398, 216), (436, 230), (396, 238)], "#f4a261")
    p.poly([(268, 246), (196, 276), (270, 278)], c)
    p.dot(384, 220, 5, "#ffffff")
    p.dot(385, 220, 2.6, INK)
    p.poly([(438, 330), (486, 316), (486, 352), (438, 352)], "#ffca3a")  # the falling cheese
    for x, y in ((454, 342), (472, 332), (476, 345)):
        p.dot(x, y, 4, "#e0a100")
    f = "#d1602b"  # the fox looking up
    p.line([(180, 640), (96, 640), (70, 580), (96, 540)], f, 32)
    p.dot(97, 541, 17, "#fff3e6")
    p.poly([(170, 650), (190, 540), (250, 490), (292, 520), (300, 650)], f)
    p.poly([(262, 540), (296, 530), (298, 640), (270, 640)], "#fff3e6")
    p.poly([(236, 500), (250, 430), (300, 420), (366, 398), (330, 474), (290, 512)], f)
    p.dot(364, 401, 7, INK)
    p.poly([(250, 440), (238, 384), (280, 422)], f)
    p.poly([(284, 424), (284, 376), (312, 416)], "#a9481c")
    p.dot(304, 440, 5, INK)


@scene("le-voleur-de-croissants")
def _(p, rnd):
    p.sky("#14213d", "#2b3a67", 0.9)
    p.stars(rnd, 60, 200)
    p.house(60, 660, 480, 420, "#c77b58", "#6d3b2e", "#ffd98a", 1, 1)
    p.box(60, 250, 540, 660, "#c77b58")
    for k in (0, 1):  # half-timbered walls, as in Alsace
        p.box(60 + k * 468, 250, 72 + k * 468, 660, "#6d3b2e")
    p.line([(60, 330), (540, 330)], "#6d3b2e", 10)
    for x in (150, 300, 450):
        p.line([(x - 60, 326), (x, 254), (x + 60, 326)], "#6d3b2e", 7)
    p.glow(300, 490, 170, "#ffd98a", 120)
    p.box(120, 360, 480, 600, "#ffe8b0", 6)
    p.box(120, 360, 480, 600, "#ffe8b0", 6)
    for y in (446, 526):
        p.box(130, y, 470, y + 10, "#8a5a3b")
    for y, xs in ((432, (190, 270, 350)), (512, (190, 410))):
        for x in xs:  # croissants: thick in the middle, two thin horns
            for a in sorted(range(-100, 101, 10), key=lambda v: -abs(v)):
                t = math.radians(a - 90)
                r = 17 * math.cos(math.radians(a * 0.78)) + 1.5
                p.dot(x + 29 * math.cos(t), y + 12 + 25 * math.sin(t), r, "#d98e3f" if (a // 20) % 2 == 0 else "#bf7428")
    for dx, dy in ((410, 440), (396, 446), (424, 445), (300, 522), (318, 524), (280, 525)):
        p.dot(dx, dy, 2.6, "#c47a2c")
    p.soft(lambda q: (q.dot(560, 420, 44, INK), q.box(506, 460, 640, 700, INK, 40), q.box(528, 362, 596, 398, INK, 12)), 190, 3)
    p.cat(110, 690, 0.8, "#0e1526")


@scene("cartes-postales-de-theo")
def _(p, rnd):
    p.sky("#9bd7e8", "#fbe7c6", 0.55)
    p.peaks(((80, 250, 170), (260, 190, 200), (470, 230, 210)), 480, "#8aa6c1", "#ffffff")
    p.hill(450, 26, "#a7c957", 0.2)
    for i in range(6):  # rows of lavender
        y = 500 + i * 26
        p.hill(y, 14, "#9d7bd8" if i % 2 == 0 else "#7fb069", 0.2 + i * 0.07)
    p.poly([(250, 480), (268, 480), (420, H), (120, H)], "#f2e3c9")
    r = "#e63946"
    for x in (190, 410):
        p.arc(x, 590, 66, 66, 0, 360, INK, 7)
        for a in range(0, 180, 30):
            t = math.radians(a)
            p.line([(x - 62 * math.cos(t), 590 - 62 * math.sin(t)), (x + 62 * math.cos(t), 590 + 62 * math.sin(t))], "#9aa0a6", 1.4)
        p.dot(x, 590, 7, INK)
    p.line([(190, 590), (252, 486), (376, 486), (300, 590), (190, 590)], r, 9)
    p.line([(300, 590), (244, 468)], r, 9)
    p.line([(410, 590), (366, 456), (396, 446)], r, 9)
    p.line([(396, 446), (414, 462)], INK, 9)
    p.box(218, 456, 270, 468, INK, 6)
    p.dot(300, 590, 13, INK)
    for x, y, a, c in ((110, 130, -8, "#ffb703"), (470, 110, 9, "#06d6a0"), (300, 80, 3, "#ef476f")):
        t = math.radians(a)
        rot = lambda dx, dy, x=x, y=y, t=t: (x + dx * math.cos(t) - dy * math.sin(t), y + dx * math.sin(t) + dy * math.cos(t))
        p.poly([rot(-66, -42), rot(66, -42), rot(66, 42), rot(-66, 42)], "#fffdf7")
        p.poly([rot(38, -34), rot(58, -34), rot(58, -10), rot(38, -10)], c)
        for k in range(3):
            p.line([rot(-54, -14 + k * 16), rot(10 + k * 6, -14 + k * 16)], "#b8b2a7", 2.4)


@scene("le-piano-de-la-gare")
def _(p, rnd):
    p.sky("#1a2238", "#3b4a6b", 0.9)
    for i in range(5):  # the great arch of the hall
        r = 290 - i * 8
        p.arc(300, 330, r, r, 180, 360, "#5d6f94", 5)
    for a in range(195, 350, 22):
        t = math.radians(a)
        p.line([(300, 330), (300 + 288 * math.cos(t), 330 + 288 * math.sin(t))], "#4a5a7d", 3)
    p.box(0, 330, W, 340, "#5d6f94")
    p.dot(300, 210, 42, "#fdf6e3")
    p.arc(300, 210, 42, 42, 0, 360, "#c9a24b", 6)
    p.line([(300, 210), (318, 192)], INK, 5)
    p.line([(300, 210), (300, 180)], INK, 4)
    p.box(0, 560, W, H, "#27304a")
    p.soft(lambda q: q.poly([(250, 250), (350, 250), (520, 690), (80, 690)], "#ffe8b0"), 70, 14)
    p.box(290, 400, 520, 640, "#0d0f18", 8)
    p.box(270, 500, 520, 530, "#1b1e2b", 4)
    for i in range(16):
        p.box(276 + i * 15, 502, 289 + i * 15, 518, "#fdfaf2")
    for i in range(15):
        if i % 7 not in (2, 6):
            p.box(286 + i * 15, 502, 294 + i * 15, 512, INK)
    p.box(280, 530, 294, 640, "#0d0f18")
    p.box(180, 578, 258, 592, "#6b4b36", 5)
    p.box(188, 592, 196, 640, "#6b4b36")
    p.box(242, 592, 250, 640, "#6b4b36")
    b = "#3d7ea6"  # Elias at the piano
    p.box(196, 440, 250, 582, b, 22)
    p.line([(226, 466), (262, 500), (302, 502)], b, 17)
    p.dot(306, 501, 9, "#c98f6b")
    p.line([(226, 574), (292, 576), (292, 636)], "#22304a", 19)
    p.dot(228, 408, 29, "#c98f6b")
    p.pie(224, 404, 33, 32, 110, 330, "#5a5a63")
    p.line([(100, 640), (134, 420)], "#c9a24b", 6)
    p.box(82, 628, 124, 650, "#e0b050", 5)
    for x, y, s in ((400, 340, 1), (460, 290, 0.8), (352, 300, 0.7), (520, 360, 0.7)):
        p.oval(x, y, 11 * s, 8 * s, "#ffe8a3")
        p.line([(x + 9 * s, y), (x + 9 * s, y - 34 * s), (x + 24 * s, y - 26 * s)], "#ffe8a3", 3)


@scene("zoe-et-le-nuage")
def _(p, rnd):
    p.sky("#3fa7f5", "#ffe3b8", 0.8)
    p.dot(500, 110, 44, "#fff3b0")
    p.hill(520, 26, "#e6b980", 0.4)
    for x, h, w in ((30, 120, 110), (150, 160, 100), (420, 140, 110), (520, 110, 100)):
        p.box(x, 600 - h, x + w, 640, "#fff7ec")
        p.poly([(x - 8, 600 - h), (x + w / 2, 560 - h), (x + w + 8, 600 - h)], "#d1694a")
        p.box(x + w * 0.3, 625 - h, x + w * 0.5, 655 - h, "#5fa8d3", 3)
    p.box(210, 470, 420, H, "#fffaf2")
    p.poly([(196, 474), (315, 408), (434, 474)], "#c8553d")
    p.box(290, 520, 340, 575, "#5fa8d3", 6)
    p.line([(392, 440), (392, 330)], INK, 4)
    for y in (340, 358, 376):
        p.line([(362, y), (422, y)], INK, 3)
    p.person(300, 440, 0.86, "#c98f6b", "#ffd60a", "#e63946", "#2b1a12", long_hair=True, skirt=True, arms=(96, 96))
    p.cloud(300, 238, 1.35)
    p.soft(lambda q: q.box(208, 262, 392, 282, "#9fc4dd", 12), 120, 5)
    p.dot(282, 236, 5, "#4a5a7d")
    p.dot(318, 236, 5, "#4a5a7d")
    p.arc(300, 242, 13, 10, 20, 160, "#4a5a7d", 3)
    for x, y in ((240, 302), (274, 322), (330, 316), (366, 300)):
        p.oval(x, y, 4, 8, "#4ea8de")


@scene("dernier-bus-pour-la-lune")
def _(p, rnd):
    p.sky("#0b0f2b", "#27235c", 0.9)
    p.stars(rnd, 170, 700)
    p.glow(440, 190, 130, "#5aa9e6", 90)
    p.dot(440, 190, 80, "#2f7fd1")  # the Earth
    p.poly([(396, 150), (440, 132), (470, 160), (440, 196), (410, 186)], "#57b87b")
    p.poly([(452, 212), (492, 206), (486, 244), (458, 250)], "#57b87b")
    p.soft(lambda q: (q.oval(430, 150, 40, 7, "#ffffff"), q.oval(462, 200, 34, 6, "#ffffff")), 200, 2)
    p.dot(300, 1010, 420, "#d9d6cf")  # the Moon
    for x, y, r in ((130, 690, 26), (300, 640, 34), (460, 680, 28), (220, 740, 20)):
        p.oval(x, y, r, r * 0.42, "#bdb8ae")
        p.oval(x + 3, y + 3, r * 0.8, r * 0.3, "#a9a398")
    y = "#ffc300"
    p.soft(lambda q: q.poly([(60, 420), (-40, 380), (-40, 500), (60, 470)], "#ff8c42"), 200, 8)
    p.box(50, 350, 420, 520, y, 38)
    p.box(50, 440, 420, 456, "#f8f4e3")
    p.pie(420, 440, 60, 78, 270, 450, "#bfe9ff")
    for i in range(4):
        p.dot(116 + i * 82, 402, 28, "#e09f00")
        p.dot(116 + i * 82, 402, 22, "#cdefff")
    for x, skin, hair, coat in ((280, "#e3b48f", "#3a241a", "#06a77d"), (362, "#6b4630", "#f4f4f4", "#d62839")):
        p.pie(x, 424, 17, 14, 180, 360, coat)
        p.dot(x, 400, 10, skin)
        p.pie(x, 398, 11.5, 12, 175, 365, hair)
    p.poly([(90, 350), (60, 290), (140, 350)], "#d94f30")
    for x in (130, 250, 370):
        p.box(x - 6, 520, x + 6, 545, "#8d99ae")
        p.dot(x, 552, 17, "#495057")
    lettering(p, 236, 490, "LIGNE 9", 30, "#3a2b10")


@scene("la-riviere-cachee")
def _(p, rnd):
    p.sky("#ffd9a0", "#ffeccc", 0.3)
    for i in range(5):
        p.house(-10 + i * 124, 230, 118, 120 + (i % 3) * 26, ("#e8c39e", "#dca98a", "#f0d5b0")[i % 3], "#6f7c85", "#fff6dd", 3, 3)
    p.box(0, 230, W, 262, "#8a8178")
    p.box(0, 262, W, H, "#3b2f2f")
    for _ in range(60):
        x, y = rnd.uniform(0, W), rnd.uniform(270, 400)
        p.oval(x, y, rnd.uniform(5, 14), rnd.uniform(3, 7), "#4a3b3a")
    p.box(110, 400, 490, 720, "#141c24")
    p.pie(300, 440, 200, 150, 180, 360, "#6b5a50")
    for a in range(188, 360, 15):
        t = math.radians(a)
        p.line([(300 + 172 * math.cos(t), 440 + 126 * math.sin(t)), (300 + 200 * math.cos(t), 440 + 150 * math.sin(t))], "#3b2f2f", 3)
    p.pie(300, 440, 172, 126, 180, 360, "#141c24")
    p.box(100, 440, 128, 720, "#6b5a50")
    p.box(472, 440, 500, 720, "#6b5a50")
    p.poly([(276, 470), (324, 470), (440, 720), (160, 720)], "#1f7a8c")
    for i in range(14):
        y = 490 + i * 15
        w = (y - 470) * 0.42
        x = 300 + rnd.uniform(-w, w) * 0.7
        p.line([(x - w * 0.25, y), (x + w * 0.25, y)], "#7fd1de", 2.4)
    p.soft(lambda q: q.poly([(228, 556), (330, 420), (420, 470)], "#ffe8a3"), 110, 6)
    p.person(196, 676, 0.72, "#8a5a3b", "#f77f00", "#22304a", "#1d1310", long_hair=True, arms=(8, 58))
    p.person(420, 676, 0.72, "#f1c9a5", "#43aa8b", "#33415c", "#a44a1f", arms=(30, 8))
    p.oval(300, 246, 30, 9, "#4d4640")


@scene("la-belle-et-la-bete")
def _(p, rnd):
    p.sky("#1f1147", "#7b2d5b", 0.8)
    p.stars(rnd, 80, 330)
    for sx, sh, sw in ((120, 260, 50), (190, 340, 56), (410, 340, 56), (480, 260, 50), (300, 420, 74)):
        p.box(sx - sw / 2, 600 - sh * 0.72, sx + sw / 2, 620, "#2c1a4d")
        p.poly([(sx - sw / 2 - 8, 600 - sh * 0.72), (sx, 600 - sh * 1.08), (sx + sw / 2 + 8, 600 - sh * 0.72)], "#1a0f33")
        p.box(sx - 6, 600 - sh * 0.55, sx + 6, 600 - sh * 0.46, "#ffd98a", 4)
    p.box(100, 440, 500, 640, "#2c1a4d")
    p.hill(640, 10, "#160c2b", 0.4)
    p.glow(300, 440, 150, "#ff6b8b", 130)
    p.line([(300, 650), (304, 560), (300, 470)], "#3a7d44", 9)  # the rose
    p.poly([(302, 590), (356, 556), (372, 590), (330, 606)], "#52a35c")
    p.poly([(302, 560), (250, 524), (232, 556), (272, 576)], "#52a35c")
    for x, y in ((292, 610), (312, 530)):
        p.poly([(x, y), (x + (-13 if x < 300 else 13), y - 6), (x, y - 10)], "#2b5e33")
    p.oval(300, 420, 74, 66, "#c1121f")
    p.oval(256, 408, 44, 56, "#d62839")
    p.oval(344, 408, 44, 56, "#d62839")
    p.oval(300, 392, 48, 46, "#e5383b")
    p.oval(286, 386, 28, 32, "#c1121f")
    p.oval(312, 380, 25, 28, "#f25c66")
    p.arc(302, 382, 14, 14, 20, 300, "#8d0f1a", 5)
    for x, y in ((210, 640), (400, 632), (446, 650)):
        p.oval(x, y, 17, 8, "#d62839")


@scene("barbe-bleue-et-autres-legendes")
def _(p, rnd):
    p.sky("#0d1b2a", "#1b2a41")
    p.box(0, 640, W, H, "#0a121c")
    for y in range(0, 640, 46):
        for x in range(-30 if (y // 46) % 2 else 0, W, 92):
            p.box(x + 2, y + 2, x + 88, y + 42, "#16263a", 5)
    p.box(150, 170, 450, 640, "#0a121c", 4)
    p.pie(300, 230, 150, 130, 180, 360, "#0a121c")
    p.box(168, 230, 432, 640, "#4a2f22")
    p.pie(300, 232, 132, 112, 180, 360, "#4a2f22")
    for x in (234, 300, 366):
        p.line([(x, 130), (x, 640)], "#352016", 4)
    for y in (300, 520):
        p.box(168, y, 432, y + 20, "#22303f")
        for x in range(184, 430, 40):
            p.dot(x, y + 10, 5, "#51677d")
    p.soft(lambda q: (q.box(424, 236, 436, 640, "#ff5a36"), q.box(168, 632, 432, 644, "#ff5a36")), 230, 6)
    p.dot(390, 430, 25, "#22303f")
    p.dot(390, 424, 7, "#ff7a4d")
    p.poly([(386, 426), (394, 426), (398, 446), (382, 446)], "#ff7a4d")
    g = "#f2c14e"  # the little key
    p.arc(180, 560, 40, 40, 0, 360, g, 13)
    p.line([(218, 566), (330, 584)], g, 13)
    p.line([(300, 582), (296, 612)], g, 11)
    p.line([(324, 586), (320, 610)], g, 11)
    p.oval(316, 606, 12, 9, "#b3001b")
    p.oval(322, 636, 6, 9, "#b3001b")


@scene("le-carnet-du-chef")
def _(p, rnd):
    p.sky("#e8dcc8", "#d9c6a5")
    p.box(0, 0, W, 330, "#7a9e9f")
    p.box(60, 40, 540, 300, "#cfe8ef", 6)  # the lake through the window
    p.peaks(((160, 100, 96), (320, 72, 130), (450, 112, 88)), 220, "#6b8fa3", "#ffffff")
    p.box(60, 216, 540, 300, "#4f93b0", 4)
    p.box(294, 40, 306, 300, "#f7f3ea")
    p.box(60, 160, 540, 170, "#f7f3ea")
    p.box(0, 330, W, H, "#b98b5e")
    for y in (420, 520, 620):
        p.box(0, y, W, y + 3, "#a67a4f")
    p.poly([(176, 380), (420, 352), (450, 600), (206, 630)], "#1b1b22")
    p.poly([(196, 390), (412, 366), (438, 588), (224, 612)], "#26262f")
    p.poly([(236, 420), (384, 403), (390, 452), (242, 469)], "#efe6d2")
    p.line([(256, 440), (366, 427)], "#6b5a45", 4)
    p.line([(260, 455), (330, 447)], "#6b5a45", 3)
    p.poly([(398, 356), (412, 354), (440, 660), (420, 640), (408, 664)], "#c1121f")
    for dx, dy, a in ((0, 0, -40), (22, -30, -10), (-8, -44, -70), (30, 10, 20), (4, -76, -30)):
        t = math.radians(a)
        x, y = 104 + dx, 560 + dy
        p.poly([(x, y), (x + 36 * math.cos(t - 0.5), y + 36 * math.sin(t - 0.5)), (x + 60 * math.cos(t), y + 60 * math.sin(t)),
                (x + 36 * math.cos(t + 0.5), y + 36 * math.sin(t + 0.5))], "#4c956c" if dx % 4 else "#2c6e49")
    p.line([(70, 650), (112, 500)], "#2c6e49", 6)
    p.oval(500, 520, 76, 40, "#ffffff")
    p.oval(500, 516, 58, 28, "#6aa84f")
    p.oval(490, 510, 26, 9, "#8fca6f")
    p.oval(500, 420, 34, 18, "#f7f3ea")


@scene("les-mots-dans-les-livres")
def _(p, rnd):
    p.sky("#5b3a29", "#3b2417")
    colors = ("#c1121f", "#2a6f97", "#e9c46a", "#457b5a", "#8e5572", "#f4a261", "#355070", "#b56576", "#e8dcc8")
    for row in range(5):
        base = 150 + row * 128
        x = 8
        while x < W - 10:
            w, h = rnd.uniform(18, 38), rnd.uniform(78, 112)
            c = rnd.choice(colors)
            p.box(x, base - h, x + w, base, c, 3)
            p.box(x + 4, base - h + 14, x + w - 4, base - h + 19, "#f7e9c8")
            if w > 28:
                p.box(x + 4, base - 20, x + w - 4, base - 15, "#f7e9c8")
            x += w + 2
        p.box(0, base, W, base + 16, "#7a4e34")
        p.box(0, base + 12, W, base + 16, "#5b3a29")
    p.glow(300, 440, 190, "#ffdf9e", 170)
    p.poly([(110, 520), (290, 548), (290, 380), (128, 352)], "#fff8ea")  # the open book
    p.poly([(490, 520), (310, 548), (310, 380), (472, 352)], "#fff8ea")
    p.poly([(290, 548), (310, 548), (310, 380), (290, 380)], "#d9c6a5")
    p.poly([(100, 532), (290, 562), (310, 562), (500, 532), (500, 544), (310, 576), (290, 576), (100, 544)], "#8d1f2d")
    for i in range(6):
        y = 392 + i * 22
        p.line([(150, y - 8), (268, y + 10)], "#c9bda6", 3)
        if i > 3:
            p.line([(332, y + 10), (452, y - 8)], "#c9bda6", 3)
    p.poly([(338, 330), (446, 300), (462, 392), (354, 420)], "#8ecae6")  # the blue note
    for i in range(3):
        p.line([(358, 346 + i * 22), (432 - i * 14, 325 + i * 22 + i * 4)], "#2a6f97", 3)


@scene("la-chambre-numero-9")
def _(p, rnd):
    p.sky("#1c2541", "#5b6d92", 0.7)
    p.peaks(((90, 170, 220), (330, 110, 260), (540, 190, 200)), 470, "#33415c", "#dfe7f2")
    for x in range(-10, 640, 50):
        p.pine(x, 480, rnd.uniform(0.8, 1.4), "#17203a")
    p.box(0, 476, W, H, "#e4ebf5")
    p.oval(120, 640, 210, 46, "#a9c3dd")
    p.box(230, 260, 540, 560, "#3d2c3e")
    p.poly([(206, 268), (300, 160), (470, 160), (564, 268)], "#241a2b")
    p.poly([(210, 262), (300, 156), (470, 156), (560, 262), (540, 262), (462, 172), (308, 172), (232, 262)], "#ffffff")
    p.box(470, 120, 496, 200, "#241a2b")
    p.box(466, 112, 500, 126, "#ffffff", 5)
    for r in range(2):
        for c in range(4):
            x, y = 256 + c * 70, 296 + r * 92
            lit = r == 0 and c == 0
            if lit:
                p.glow(x + 20, y + 28, 62, "#ffd98a", 200)
            p.box(x, y, x + 40, y + 56, "#ffe8a3" if lit else "#18121f", 3)
    p.poly([(270, 352), (274, 326), (268, 322), (276, 308), (284, 322), (278, 326), (284, 352)], "#6d8fb8")
    p.box(364, 476, 408, 560, "#18121f", 4)
    p.hill(566, 10, "#f4f8ff", 0.8)
    for i in range(7):  # bare footprints from the lake to the door
        p.oval(150 + i * 32, 640 - i * 9 - (i % 2) * 11, 7, 4, "#7c93b5")
    p.snow(rnd, 210, 720)


@scene("cosette")
def _(p, rnd):
    p.sky("#0b1326", "#22345c", 0.8)
    p.stars(rnd, 60, 260)
    p.dot(300, 150, 48, "#f0ecd8")
    p.glow(300, 150, 110, "#f0ecd8", 60)
    for x, s in ((20, 3.0), (110, 2.4), (500, 2.5), (590, 3.1), (190, 1.7), (430, 1.7)):
        c = "#0a1020"
        p.poly([(x - 13 * s, 640), (x - 6 * s, 220), (x + 6 * s, 220), (x + 13 * s, 640)], c)
        for k, y in ((-1, 300), (1, 340), (-1, 400), (1, 260)):
            p.line([(x, y + 40), (x + k * 30 * s, y - 14 * s), (x + k * 52 * s, y - 20 * s)], c, 4 * s)
    p.box(0, 610, W, H, "#dfe7f2")
    p.hill(612, 10, "#dfe7f2", 0.7)
    # the man in the yellow coat, and the hand on the bucket
    p.poly([(330, 640), (346, 430), (372, 398), (424, 398), (450, 430), (466, 640)], "#b8860b")
    p.dot(398, 364, 31, "#d9a27e")
    p.box(342, 336, 454, 348, "#2b2118", 5)
    p.box(362, 292, 434, 342, "#2b2118", 6)
    p.pie(398, 374, 30, 34, 10, 170, "#e8e4da")
    p.line([(362, 424), (326, 500), (300, 540)], "#a37608", 24)
    p.dot(298, 544, 12, "#d9a27e")
    p.box(358, 636, 392, 654, INK, 5)
    p.box(404, 636, 438, 654, INK, 5)
    p.arc(286, 574, 32, 34, 190, 350, "#8d99ae", 4)
    p.poly([(248, 572), (324, 572), (312, 640), (260, 640)], "#6b4b36")
    p.oval(286, 572, 38, 9, "#9ccbe3")
    for y in (590, 622):
        p.line([(253 + (y - 572) * 0.17, y), (319 - (y - 572) * 0.17, y)], "#8d99ae", 4)
    p.person(196, 654, 0.86, "#f1c9a5", "#6d7a8c", "#56616f", "#c9a24b", long_hair=True, skirt=True, arms=(5, 0), shoes="#7a5236")
    p.line([(214, 538), (240, 560), (258, 558)], "#6d7a8c", 12)
    p.dot(262, 556, 7, "#f1c9a5")
    p.snow(rnd, 90, 620)


@scene("ali-baba-et-les-quarante-voleurs")
def _(p, rnd):
    p.sky("#e76f51", "#f9d58c", 0.7)
    p.dot(470, 140, 46, "#fff0c2")
    p.poly([(0, 640), (0, 300), (70, 210), (180, 150), (330, 130), (450, 200), (530, 330), (600, 390), (600, 640)], "#8a4b32")
    p.poly([(330, 130), (450, 200), (530, 330), (600, 390), (600, 640), (420, 640), (380, 360)], "#74402b")
    p.box(0, 636, W, H, "#e3b778")
    p.glow(270, 500, 170, "#ffd166", 220)
    p.poly([(160, 640), (150, 440), (190, 350), (270, 310), (350, 350), (390, 440), (380, 640)], "#ffe8a3")
    p.poly([(186, 640), (178, 450), (212, 376), (270, 344), (328, 376), (362, 450), (354, 640)], "#5a2e1c")
    for _ in range(170):
        x = rnd.gauss(270, 46)
        y = 640 - rnd.uniform(0, max(8, 92 - abs(x - 270) * 1.2))
        if 192 < x < 348:
            p.oval(x, y, 9, 6, rnd.choice(("#ffd60a", "#ffb703", "#ffc300")))
    for x, y, c in ((230, 590, "#e63946"), (300, 572, "#2a9d8f"), (268, 552, "#8a4fff"), (322, 610, "#e63946")):
        p.poly([(x - 9, y), (x, y - 11), (x + 9, y), (x, y + 11)], c)
    p.box(80, 470, 150, 640, "#c97b4a", 24)  # the jars
    p.box(94, 452, 136, 476, "#a85f34", 6)
    p.box(396, 490, 460, 640, "#c97b4a", 22)
    p.box(408, 474, 448, 496, "#a85f34", 6)
    p.dot(115, 520, 3.6, INK)
    p.box(100, 508, 130, 532, "#3b1f14", 8)
    p.dot(109, 520, 3.6, "#ffffff")
    p.dot(121, 520, 3.6, "#ffffff")
    p.person(510, 660, 0.95, "#a9714b", "#7b2cbf", "#f1e3c6", "#1d1310", long_hair=True, skirt=True, arms=(80, 10))
    p.box(486, 555, 534, 565, "#ffd60a")


@scene("le-tour-du-monde-en-80-jours")
def _(p, rnd):
    p.sky("#f4a261", "#ffe8c2", 0.8)
    p.cloud(90, 130, 0.8, "#fff4e0")
    p.cloud(520, 90, 0.7, "#fff4e0")
    p.dot(300, 420, 210, "#3a86c8")  # the globe
    for pts in (((170, 300), (230, 270), (270, 300), (262, 360), (230, 400), (200, 380), (160, 350)),
                ((236, 420), (276, 430), (280, 490), (252, 550), (232, 480)),
                ((320, 270), (420, 262), (470, 330), (440, 390), (380, 380), (350, 340), (316, 330)),
                ((330, 372), (390, 392), (400, 460), (360, 520), (330, 450)), ((440, 470), (480, 470), (470, 510), (436, 506))):
        p.poly(pts, "#8ab661")
    p.arc(300, 420, 210, 210, 0, 360, "#2b6ca3", 5)
    for r in (80, 150):
        p.arc(300, 420, r, 210, 0, 360, "#6faadb", 1.6)
    p.arc(300, 420, 230, 78, 172, 368, "#b5232f", 4)
    k = "#2b2d42"  # a train over the top
    p.box(208, 172, 268, 206, k, 5)
    p.box(276, 176, 330, 206, "#b5232f", 4)
    p.box(338, 176, 392, 206, "#b5232f", 4)
    p.box(218, 146, 232, 174, k)
    for x in (222, 252, 288, 318, 350, 380):
        p.dot(x, 209, 8, k)
    for x, y, r in ((214, 130, 11), (234, 112, 15), (262, 98, 19)):
        p.dot(x, y, r, "#fff4e0")
    g = "#8d99ae"  # Kiouni the elephant
    p.oval(130, 600, 62, 42, g)
    p.dot(196, 580, 30, g)
    p.line([(218, 584), (240, 620), (232, 648)], g, 13)
    p.oval(184, 580, 17, 23, "#6c788c")
    for x in (96, 124, 152):
        p.box(x - 10, 620, x + 10, 664, g, 4)
    p.dot(206, 572, 3.4, INK)
    p.box(104, 548, 156, 572, "#b5232f", 5)
    german.m_ship(Units(p), rgba("#5b3a29"), 476, 664, 0.52)


@scene("la-parure-et-autres-nouvelles")
def _(p, rnd):
    p.sky("#2b0f24", "#5c1a3b", 0.9)
    for i in range(9):
        p.soft(lambda q, i=i: q.poly([(i * 74 - 30, 0), (i * 74 + 10, 0), (i * 74 + 40, 700), (i * 74 - 20, 700)], "#7b2450"), 90, 12)
    p.poly([(90, 700), (110, 470), (210, 412), (268, 392), (268, 300), (332, 300), (332, 392), (390, 412), (490, 470), (510, 700)], "#17101c")
    p.oval(300, 232, 74, 92, "#17101c")
    p.dot(300, 128, 42, "#17101c")
    p.oval(300, 440, 60, 40, "#17101c")
    p.glow(300, 470, 110, "#dff6ff", 110)
    for i in range(27):  # the river of diamonds
        t = i / 26
        a = math.radians(200 - t * 220)
        x, y = 300 + 96 * math.cos(a), 398 + 92 * math.sin(a)
        r = 7 + 6 * math.sin(math.pi * t)
        p.poly([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], "#e8faff")
        p.poly([(x - r * 0.5, y), (x, y - r * 0.5), (x + r * 0.5, y), (x, y + r * 0.5)], "#9bd8f0")
    for dy, r in ((512, 13), (540, 16), (574, 21)):
        p.poly([(300 - r, dy), (300, dy - r * 1.2), (300 + r, dy), (300, dy + r * 1.3)], "#e8faff")
        p.poly([(300 - r * 0.5, dy), (300, dy - r * 0.6), (300 + r * 0.5, dy), (300, dy + r * 0.7)], "#9bd8f0")
    for x, y, r in ((212, 460, 13), (388, 448, 10), (322, 566, 12)):
        p.line([(x - r, y), (x + r, y)], "#ffffff", 2)
        p.line([(x, y - r), (x, y + r)], "#ffffff", 2)


@scene("le-comte-de-monte-cristo")
def _(p, rnd):
    p.sky("#0f2a43", "#e07a5f", 0.75)
    p.stars(rnd, 50, 200)
    p.dot(130, 430, 52, "#ffd9a0")
    p.sea(rnd, 470, "#12344d", "#ffb48a", 60)
    p.poly([(230, 520), (262, 440), (320, 410), (470, 400), (560, 440), (610, 520)], "#1b1a24")
    p.box(300, 300, 520, 420, "#25232f")
    for x in (300, 410, 520):  # the round towers of the prison
        p.box(x - 38, 240, x + 38, 430, "#2f2c3b")
        for i in range(4):
            p.box(x - 40 + i * 22, 224, x - 27 + i * 22, 244, "#2f2c3b")
        p.box(x - 6, 290, x + 6, 316, "#0e0d14", 5)
    p.glow(410, 303, 22, "#ffd98a", 200)
    p.box(404, 290, 416, 316, "#ffd98a", 5)
    for x in range(330, 390, 14):
        p.box(x, 288, x + 7, 302, "#25232f")
    for i in range(12):
        y = 482 + i * 11
        p.soft(lambda q, y=y, i=i: q.line([(130 - 48 + i * 3, y), (130 + 48 - i * 3, y)], "#ffd9a0", 3), 170)
    p.poly([(150, 578), (300, 578), (276, 610), (174, 610)], "#3a2418")  # a small boat, leaving
    p.line([(226, 578), (226, 462)], "#3a2418", 6)
    p.poly([(232, 466), (232, 566), (300, 566)], "#f7efe0")
    p.poly([(220, 478), (220, 566), (170, 566)], "#e4d8c2")


@scene("le-horla-et-autres-recits")
def _(p, rnd):
    p.sky("#2a1f2d", "#120d16")
    for x in range(0, W, 50):
        p.box(x, 0, x + 25, 640, "#33263a")
    p.box(0, 640, W, H, "#1c1218")
    p.box(150, 90, 450, 560, "#8a6a2f", 12)  # the mirror, empty
    p.box(136, 78, 464, 104, "#a98540", 8)
    p.box(172, 116, 428, 538, "#b9ccd3", 4)
    p.poly([(172, 538), (172, 330), (330, 116), (428, 116), (428, 180), (190, 538)], "#cfdfe4")
    p.soft(lambda q: (q.oval(300, 270, 50, 62, "#ffffff"), q.box(228, 330, 372, 560, "#ffffff", 60)), 120, 18)
    p.soft(lambda q: (q.oval(300, 270, 34, 44, "#8fa7b0"),), 70, 14)
    p.box(60, 560, 540, 584, "#5a3726", 4)
    p.box(84, 584, 104, 700, "#5a3726")
    p.box(496, 584, 516, 700, "#5a3726")
    p.poly([(404, 560), (410, 480), (430, 462), (430, 430), (458, 430), (458, 462), (478, 480), (484, 560)], "#e4f2f6")
    p.poly([(407, 530), (481, 530), (484, 560), (404, 560)], "#9cc7d8")
    p.box(428, 418, 460, 434, "#c9d9df", 4)
    p.glow(126, 452, 70, "#ffb347", 190)
    p.box(114, 480, 138, 560, "#f7efe0", 4)
    p.oval(126, 460, 8, 18, "#ff9f1c")
    p.oval(126, 466, 4, 10, "#fff3b0")
    p.line([(262, 516), (300, 440), (292, 420)], "#3a7d44", 5)  # the rose that floats
    p.dot(292, 410, 20, "#b3001b")
    p.dot(286, 404, 11, "#e5383b")
    p.poly([(282, 478), (318, 470), (304, 494)], "#52a35c")


@scene("candide")
def _(p, rnd):
    p.sky("#ffe066", "#fff8dc", 0.7)
    p.soft(lambda q: [q.poly([(300, 400), (300 + 900 * math.cos(math.radians(a)), 400 + 900 * math.sin(math.radians(a))),
                              (300 + 900 * math.cos(math.radians(a + 9)), 400 + 900 * math.sin(math.radians(a + 9)))], "#ffd23f")
                      for a in range(180, 360, 18)], 130)
    p.poly([(430, 420), (560, 420), (560, 300), (540, 300), (540, 320), (520, 320), (520, 300), (500, 300), (500, 330),
            (470, 330), (470, 300), (450, 300), (450, 340), (430, 340)], "#b08968")  # the castle, far behind
    p.box(486, 380, 510, 420, "#6b4b36", 6)
    p.hill(430, 20, "#b7c96a", 0.4)
    p.hill(500, 14, "#8ab661", 1.4)
    p.box(0, 560, W, H, "#8a5a3b")
    for i in range(5):
        y = 580 + i * 34
        p.box(0, y, W, y + 10, "#74482d")
        for x in range(20 + (i % 2) * 24, W, 48):
            p.oval(x - 8, y - 6, 11, 5, "#52a35c")
            p.oval(x + 8, y - 6, 11, 5, "#6fbf73")
    p.tree(96, 560, 1.7, "#4c956c")
    for x, y in ((60, 380), (104, 336), (140, 400), (84, 420), (122, 360), (62, 345)):
        p.dot(x, y, 10, "#f77f00")
    p.person(330, 640, 1.25, "#f1c9a5", "#3a86c8", "#f7efe0", "#c9a24b", arms=(30, 62))
    p.box(300, 478, 360, 488, "#f7efe0")
    p.poly([(258, 398), (402, 398), (374, 380), (286, 380)], "#7a5236")
    p.poly([(290, 384), (302, 346), (358, 346), (370, 384)], "#7a5236")
    p.line([(396, 424), (404, 640)], "#6b4b36", 8)
    p.poly([(384, 630), (424, 630), (420, 672), (404, 688), (388, 672)], "#8d99ae")


@scene("l-homme-qui-vendait-du-temps")
def _(p, rnd):
    p.sky("#14162b", "#30365c", 0.9)
    p.box(40, 60, 560, 660, "#23344a", 6)
    p.box(40, 60, 560, 140, "#16222f", 6)
    lettering(p, 300, 100, "TEMPS", 46, "#f2c14e")
    p.box(76, 164, 524, 612, "#0f1622", 6)
    p.glow(300, 400, 230, "#ffb84d", 110)
    for r, y in enumerate((296, 438, 580)):
        p.box(76, y, 524, y + 12, "#6b4b36")
        for c in range(4):
            x = 138 + c * 108
            col = ("#ffd166", "#ff9f6b", "#8fe3cf", "#a9c7ff", "#ffc2e2")[(r * 4 + c * 3) % 5]
            p.glow(x, y - 38, 34, col, 210)
            p.box(x - 30, y - 74, x + 30, y, "#dfeef5", 14)
            p.box(x - 25, y - 60, x + 25, y - 5, col, 11)
            p.box(x - 12, y - 96, x + 12, y - 70, "#dfeef5", 4)
            p.box(x - 14, y - 108, x + 14, y - 92, "#8a5a3b", 4)
            p.dot(x - 10, y - 30, 5, "#ffffff")
    p.rain(rnd, 120, "#c9d6ea", 720, 150)
    p.box(0, 660, W, H, "#10131f")
    # a passer-by with an umbrella
    p.person(300, 700, 0.95, "#e3b48f", "#7f2a3a", "#1c1f2e", "#3a241a", long_hair=True, arms=(5, 60))
    p.line([(346, 574), (346, 470)], "#c9a24b", 5)
    p.pie(330, 486, 116, 62, 180, 360, "#b5232f")
    for dx in (-77, 0, 77):
        p.pie(330 + dx, 486, 39, 12, 180, 360, "#8d1f2d")


def lettering(p, x, y, text, size, color):
    """A word that belongs to the picture (a shop sign, a bus number)."""
    font = ImageFont.truetype(german.BOLD, size * S)
    p.d.text((x * S, y * S), text, font=font, fill=rgba(color), anchor="mm")


def draw(book):
    rnd = random.Random(book["slug"])
    big = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 255))
    SCENES[book["slug"]](Pen(big), rnd)
    img = german.finish(big.resize((W, H), Image.LANCZOS), rnd)
    german.title_box(img, book["title"].replace("'", "\u2019"), book["author"].replace("'", "\u2019"))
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
