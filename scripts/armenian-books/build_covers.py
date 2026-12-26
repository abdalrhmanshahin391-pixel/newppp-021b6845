"""Draws the Armenian shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout of
the French and Spanish story books (a picture filling the cover, a dark box near the foot with the
title in white capitals and the author under it). The pictures are drawn here from simple shapes, so
every cover is original artwork with no outside source. The drawing tools (the pen, people, houses,
skies) are those of scripts/french-books/build_covers.py; the titles are set in Noto Sans Armenian
(scripts/armenian-books/fonts), because the Liberation fonts have no Armenian letters.

Run from the repository root:  python3 scripts/armenian-books/build_covers.py [slug ...]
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
DATA = ROOT / "supabase" / "armenian-books" / "books.json"
OUT = ROOT / "public" / "book-covers"

_spec = importlib.util.spec_from_file_location(
    "french_covers", ROOT / "scripts" / "french-books" / "build_covers.py"
)
french = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(french)
french.german.BOLD = str(Path(__file__).resolve().parent / "fonts" / "NotoSansArmenian-Bold.ttf")

W, H, INK = french.W, french.H, french.INK
lettering = french.lettering


def scene(name):
    def keep(fn):
        french.SCENES["hy-" + name] = fn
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


def ararat(p, base, c, snow, x=250, s=1.0):
    """The two peaks every window in Yerevan looks at: the great one and the small one."""
    def side(cx, half, high, power=1.55):
        up = [(cx - half + half * i / 20, base - high * (i / 20) ** power) for i in range(21)]
        down = [(cx + half * i / 20, base - high * (1 - i / 20) ** power) for i in range(21)]
        return up + down
    p.poly(side(x + 235 * s, 190 * s, 150 * s, 1.35), c)
    p.poly(side(x, 330 * s, 260 * s), c)
    for cx, top, k in ((x, base - 260 * s, 1.0), (x + 235 * s, base - 150 * s, 0.42)):
        p.poly([(cx, top), (cx + 34 * s * k, top + 34 * s * k), (cx + 78 * s * k, top + 88 * s * k),
                (cx + 52 * s * k, top + 82 * s * k), (cx + 36 * s * k, top + 108 * s * k),
                (cx + 12 * s * k, top + 78 * s * k), (cx - 14 * s * k, top + 112 * s * k),
                (cx - 34 * s * k, top + 80 * s * k), (cx - 62 * s * k, top + 96 * s * k),
                (cx - 76 * s * k, top + 86 * s * k), (cx - 34 * s * k, top + 34 * s * k)], snow)


def tuff(p, x, base, w, h, c, dark, light, rows=3, cols=3, lit=None):
    """A Yerevan house of pink stone: arched windows and a cornice."""
    p.box(x, base - h, x + w, base, c)
    p.box(x - 6, base - h - 10, x + w + 6, base - h + 6, dark)
    cw, ch = w / (cols * 2 + 1), h / (rows * 1.7 + 0.7)
    for r in range(rows):
        for k in range(cols):
            wx, wy = x + cw * (1 + 2 * k), base - h + ch * (0.7 + 1.7 * r)
            c2 = light if lit is None or (r, k) in lit else dark
            p.pie(wx + cw / 2, wy + cw / 2, cw / 2, cw / 2, 180, 360, c2)
            p.box(wx, wy + cw / 2 - 1, wx + cw, wy + ch, c2)


def pomegranate(p, x, y, r, c="#b3202c", light="#d94a4a"):
    p.dot(x, y, r, c)
    p.poly([(x - r * 0.34, y - r * 0.86), (x - r * 0.46, y - r * 1.42), (x - r * 0.18, y - r * 1.14),
            (x, y - r * 1.5), (x + r * 0.18, y - r * 1.14), (x + r * 0.46, y - r * 1.42),
            (x + r * 0.34, y - r * 0.86)], c)
    p.soft(lambda q: q.oval(x - r * 0.36, y - r * 0.32, r * 0.3, r * 0.4, light), 150, 4)


def big_cat(p, x, base, s, c, dark, eye, belly="#fff3dc", shut=False):
    """A cat sitting and looking at us."""
    p.line([(x + 60 * s, base - 16 * s), (x + 118 * s, base - 40 * s), (x + 112 * s, base - 96 * s),
            (x + 88 * s, base - 104 * s)], c, 24 * s)
    p.oval(x, base - 82 * s, 78 * s, 90 * s, c)
    p.oval(x, base - 66 * s, 40 * s, 62 * s, belly)
    for k in (-1, 1):
        p.oval(x + k * 36 * s, base - 8 * s, 30 * s, 15 * s, c)
        p.poly([(x + k * 66 * s, base - 206 * s), (x + k * 62 * s, base - 292 * s), (x + k * 14 * s, base - 246 * s)], c)
        p.poly([(x + k * 56 * s, base - 222 * s), (x + k * 55 * s, base - 270 * s), (x + k * 28 * s, base - 244 * s)], "#f4a6a0")
    p.oval(x, base - 196 * s, 74 * s, 62 * s, c)
    for k in (-1, 0, 1):
        p.line([(x + k * 16 * s, base - 254 * s), (x + k * 12 * s, base - 226 * s)], dark, 7 * s)
    for k in (-1, 1):
        for j in (0, 1):
            p.line([(x + k * 74 * s, base - (100 - j * 28) * s), (x + k * 48 * s, base - (94 - j * 28) * s)], dark, 7 * s)
        if shut:
            p.arc(x + k * 30 * s, base - 206 * s, 16 * s, 12 * s, 20, 160, INK, 4 * s)
        else:
            p.oval(x + k * 30 * s, base - 202 * s, 15 * s, 17 * s, eye)
            p.oval(x + k * 30 * s, base - 201 * s, 5 * s, 14 * s, INK)
        p.oval(x + k * 13 * s, base - 166 * s, 17 * s, 13 * s, belly)
        for j in (-6, 2, 10):
            p.line([(x + k * 30 * s, base - (168 - j * 0.4) * s), (x + k * 98 * s, base - (176 - j * 2) * s)], "#ffffff", 2)
    p.poly([(x - 9 * s, base - 182 * s), (x + 9 * s, base - 182 * s), (x, base - 170 * s)], "#d9676b")


def fox(p, x, base, s, c="#d9622b", pale="#fff1de"):
    """A fox sitting up, with its tail around it."""
    p.line([(x + 30 * s, base - 14 * s), (x + 104 * s, base - 22 * s), (x + 142 * s, base - 78 * s)], c, 44 * s)
    p.poly([(x + 120 * s, base - 74 * s), (x + 164 * s, base - 82 * s), (x + 156 * s, base - 136 * s)], pale)
    p.poly([(x - 56 * s, base), (x - 34 * s, base - 170 * s), (x + 34 * s, base - 170 * s), (x + 56 * s, base)], c)
    p.oval(x, base - 20 * s, 60 * s, 26 * s, c)
    p.poly([(x - 26 * s, base - 160 * s), (x + 26 * s, base - 160 * s), (x, base - 60 * s)], pale)
    for k in (-1, 1):
        p.oval(x + k * 24 * s, base - 6 * s, 22 * s, 11 * s, "#4a2a20")
        p.poly([(x + k * 74 * s, base - 306 * s), (x + k * 72 * s, base - 226 * s), (x + k * 8 * s, base - 250 * s)], c)
        p.poly([(x + k * 66 * s, base - 286 * s), (x + k * 64 * s, base - 236 * s), (x + k * 30 * s, base - 250 * s)], "#4a2a20")
    p.poly([(x - 76 * s, base - 236 * s), (x - 30 * s, base - 262 * s), (x + 30 * s, base - 262 * s),
            (x + 76 * s, base - 236 * s), (x + 34 * s, base - 176 * s), (x, base - 146 * s), (x - 34 * s, base - 176 * s)], c)
    for k in (-1, 1):
        p.poly([(x + k * 76 * s, base - 236 * s), (x + k * 16 * s, base - 200 * s), (x, base - 146 * s), (x + k * 34 * s, base - 176 * s)], pale)
        p.oval(x + k * 28 * s, base - 218 * s, 7 * s, 9 * s, INK)
    p.dot(x, base - 150 * s, 10 * s, INK)


def bird(p, x, y, s, c, wing, beak="#f2a541", flip=1, lift=1.0, eye=INK):
    """A small bird from the side; `lift` opens the wing (0 folded, 1 raised)."""
    def at(a, b):
        return (x + a * s * flip, y + b * s)
    p.poly([at(-46, 6), at(-104, -12), at(-100, 14), at(-44, 26)], wing)
    p.oval(x, y, 54 * s, 34 * s, c)
    p.dot(*at(44, -30), 25 * s, c)
    p.poly([at(20, -44), at(66, -14), at(30, 16), at(-10, -20)], c)
    p.poly([at(65, -36), at(96, -26), at(65, -20)], beak)
    p.dot(*at(51, -35), 4.4 * s, eye)
    if lift:
        p.poly([at(-26, -8), at(-66, -20 - 84 * lift), at(-34, -14 - 72 * lift), at(-20, -18 - 92 * lift),
                at(2, -12 - 66 * lift), at(20, -4)], wing)
    else:
        p.poly([at(-58, 6), at(-20, -20), at(18, -10), at(4, 14)], wing)


def beast(p, x, base, s, c, mane, ears="horse", tail=None, muzzle=None):
    """A horse or a donkey standing, seen from the side, looking right."""
    tail, muzzle = tail or mane, muzzle or c
    p.line([(x - 78 * s, base - 124 * s), (x - 104 * s, base - 92 * s), (x - 100 * s, base - 46 * s)], tail, 15 * s)
    for a, b in ((-58, -4), (-40, 5), (44, -5), (62, 4)):
        p.line([(x + a * s, base - 90 * s), (x + (a + b) * s, base - 8 * s)], c, 17 * s)
        p.box(x + (a + b - 10) * s, base - 13 * s, x + (a + b + 11) * s, base, INK, 3 * s)
    p.oval(x - 34 * s, base - 116 * s, 52 * s, 38 * s, c)
    p.oval(x + 36 * s, base - 114 * s, 48 * s, 34 * s, c)
    p.box(x - 40 * s, base - 148 * s, x + 44 * s, base - 82 * s, c, 20 * s)
    p.poly([(x + 28 * s, base - 140 * s), (x + 78 * s, base - 222 * s), (x + 116 * s, base - 206 * s), (x + 82 * s, base - 104 * s)], c)
    p.poly([(x + 74 * s, base - 218 * s), (x + 112 * s, base - 230 * s), (x + 168 * s, base - 172 * s),
            (x + 152 * s, base - 150 * s), (x + 104 * s, base - 178 * s)], c)
    p.oval(x + 157 * s, base - 163 * s, 16 * s, 15 * s, muzzle)
    p.line([(x + 82 * s, base - 226 * s), (x + 52 * s, base - 186 * s), (x + 26 * s, base - 146 * s)], mane, 15 * s)
    tall = 62 if ears == "donkey" else 32
    for k in (0, 18):
        p.poly([(x + (82 + k) * s, base - 220 * s), (x + (84 + k * 1.2) * s, base - (224 + tall) * s), (x + (100 + k) * s, base - 222 * s)], c)
    p.dot(x + 118 * s, base - 204 * s, 4.5 * s, INK)
    p.dot(x + 163 * s, base - 168 * s, 2.6 * s, INK)


def khachkar(p, x, base, s, c, dark, light):
    """A carved cross-stone: a cross with flowering arms over a round rosette."""
    w = 96 * s
    p.poly([(x - w, base), (x - w * 0.98, base - 340 * s), (x - w * 0.5, base - 376 * s),
            (x + w * 0.52, base - 380 * s), (x + w, base - 338 * s), (x + w * 0.98, base)], c)
    p.box(x - w * 0.84, base - 336 * s, x + w * 0.84, base - 16 * s, dark, 8 * s)
    p.box(x - w * 0.76, base - 328 * s, x + w * 0.76, base - 24 * s, c, 6 * s)
    for i in range(9):  # the braided border
        for k in (-1, 1):
            p.dot(x + k * w * 0.67, base - (44 + i * 33) * s, 6 * s, dark)
    p.dot(x, base - 78 * s, 42 * s, dark)
    p.dot(x, base - 78 * s, 34 * s, light)
    for i in range(8):
        a = i * math.pi / 4
        p.line([(x, base - 78 * s), (x + 30 * s * math.cos(a), base - 78 * s + 30 * s * math.sin(a))], dark, 4 * s)
    p.box(x - 9 * s, base - 296 * s, x + 9 * s, base - 124 * s, light, 3 * s)
    p.box(x - 48 * s, base - 236 * s, x + 48 * s, base - 218 * s, light, 3 * s)
    for ex, ey in ((0, -298), (-50, -227), (50, -227), (0, -122)):
        for dx, dy in ((-9, 0), (9, 0), (0, -9), (0, 9)):
            p.dot(x + (ex + dx) * s, base + (ey + dy) * s, 7 * s, light)
    for k in (-1, 1):
        p.arc(x + k * 26 * s, base - 146 * s, 24 * s, 26 * s, 0 if k > 0 else 90, 90 if k > 0 else 180, light, 5 * s)


def envelope(p, x, y, s, turn, c="#fffaf0", line="#d8c9a8", seal=None):
    at = tilted(x, y, turn, s)
    p.poly([at(-60, -38), at(60, -38), at(60, 38), at(-60, 38)], c)
    p.line([at(-60, -38), at(0, 10), at(60, -38)], line, 3 * s)
    if seal:
        p.dot(*at(0, 8), 11 * s, seal)


def carafe(p, x, base, s, c, dark):
    """A tall clay jar."""
    p.poly([(x - 26 * s, base), (x - 62 * s, base - 84 * s), (x - 50 * s, base - 136 * s), (x - 24 * s, base - 160 * s),
            (x + 24 * s, base - 160 * s), (x + 50 * s, base - 136 * s), (x + 62 * s, base - 84 * s), (x + 26 * s, base)], c)
    p.box(x - 32 * s, base - 176 * s, x + 32 * s, base - 156 * s, dark, 7 * s)
    p.line([(x - 57 * s, base - 104 * s), (x + 57 * s, base - 104 * s)], dark, 4 * s)
    pts = [(x + (-54 + i * 13.5) * s, base - (92 if i % 2 else 78) * s) for i in range(9)]
    p.line(pts, dark, 3 * s)


# ---- one picture per book ---------------------------------------------------------------------


@scene("katun-shukayum")
def _(p, rnd):
    p.sky("#ffe3b3", "#fff6e0", 0.6)
    for x in (40, 230, 420):  # the arches of the market hall
        p.box(x - 6, 120, x + 146, 520, "#e8a87c")
        p.pie(x + 70, 190, 60, 70, 180, 360, "#bfe3ee")
        p.box(x + 10, 188, x + 130, 520, "#bfe3ee")
    p.box(0, 60, W, 116, "#c96f4a")
    for x in range(0, W, 60):
        p.dot(x + 30, 88, 9, "#f3c677")
    for i in range(10):
        c = "#e4572e" if i % 2 else "#fff7ea"
        p.poly([(i * 60, 150), (i * 60 + 60, 150), (i * 60 + 60, 226), (i * 60, 226)], c)
        p.pie(i * 60 + 30, 226, 30, 22, 0, 180, c)
    p.box(0, 500, W, H, "#8a5a36")
    p.box(0, 492, W, 520, "#a9744a")
    p.poly([(16, 520), (584, 520), (560, 440), (40, 440)], "#dff1f6")
    for i in range(26):
        p.dot(rnd.uniform(50, 550), rnd.uniform(450, 512), rnd.uniform(4, 9), "#ffffff")
    for x, y in ((100, 480), (500, 478), (470, 506)):  # fish on ice
        p.oval(x, y, 48, 15, "#7fa6bb")
        p.poly([(x + 40, y), (x + 66, y - 15), (x + 66, y + 15)], "#7fa6bb")
        p.dot(x - 32, y - 3, 3.5, INK)
    big_cat(p, 292, 520, 1.05, "#f2b134", "#c97f16", "#7bc47f")
    p.poly([(238, 240), (232, 188), (262, 214), (292, 176), (322, 214), (352, 188), (346, 240)], "#ffd84d")
    for x in (232, 292, 352):
        p.dot(x, 184 if x != 292 else 174, 7, "#e4572e")
    p.line([(252, 356), (332, 356)], "#7fa6bb", 13)  # the tail end of the missing fish
    p.poly([(326, 356), (352, 340), (352, 372)], "#7fa6bb")
    for x, c in ((60, "#d62839"), (150, "#e9a23b"), (420, "#6a994e"), (510, "#d62839")):
        p.box(x - 48, 590, x + 48, 680, "#b9824f", 6)
        for dx, dy in ((-28, 0), (0, 0), (28, 0), (-14, -18), (14, -18)):
            p.dot(x + dx, 590 + dy, 15, c)


@scene("nor-harevany")
def _(p, rnd):
    p.box(0, 0, W, H, "#5c2a3a")
    p.box(70, 60, 530, 520, "#e9c9a0", 8)
    p.box(88, 78, 512, 520, "#1f2a52")
    for _ in range(46):
        p.dot(rnd.uniform(96, 504), rnd.uniform(84, 300), rnd.choice([0.9, 1.3, 1.8]), "#fff8e0")
    moon(p, 430, 150, 30)
    for x, h, c in ((92, 150, "#3a3a68"), (176, 200, "#454074"), (262, 130, "#3a3a68"), (346, 180, "#454074"), (430, 140, "#3a3a68")):
        p.box(x, 520 - h, x + 80, 520, c)
        for r in range(int(h / 34)):
            for k in range(3):
                if rnd.random() < 0.55:
                    p.box(x + 12 + k * 22, 520 - h + 14 + r * 32, x + 24 + k * 22, 520 - h + 30 + r * 32, "#ffcf6b", 2)
    p.box(292, 78, 308, 520, "#e9c9a0")
    for k in (-1, 1):  # curtains
        x = 300 + k * 262
        p.poly([(x, 40), (x - k * 120, 40), (x - k * 86, 300), (x - k * 40, 520), (x, 560)], "#a83b4f")
        for j in (30, 62, 92):
            p.line([(x - k * j, 44), (x - k * j * 0.55, 520)], "#8d2c40", 4)
    p.box(40, 32, 560, 52, "#d9a441", 8)
    p.box(0, 516, W, H, "#8a4b3a")
    p.box(0, 506, W, 540, "#b56d4f")
    p.glow(300, 470, 170, "#ffd27a", 190)
    pomegranate(p, 236, 508, 82)
    p.dot(392, 530, 70, "#b3202c")  # the open half, full of light
    p.dot(392, 530, 60, "#ffe9b0")
    for r, n in ((0, 1), (17, 6), (35, 12), (50, 17)):
        for i in range(n):
            a = i / n * 6.283
            p.dot(392 + r * math.cos(a), 530 + r * math.sin(a), 7.6, "#e0263c")
            p.dot(390 + r * math.cos(a), 527 + r * math.sin(a), 2.4, "#ff9aa2")
    for x in (110, 520):  # two cups of coffee
        p.oval(x, 640, 46, 13, "#f7efe2")
        p.box(x - 27, 594, x + 27, 638, "#ffffff", 12)
        p.arc(x + 29, 612, 13, 13, 270, 90, "#ffffff", 5)
        p.oval(x, 597, 24, 7, "#4a2a1a")
        p.box(x - 27, 612, x + 27, 619, "#2a6f97")
    for x, y in ((250, 642), (300, 652), (350, 640)):
        p.box(x - 21, y - 13, x + 21, y + 11, "#e0a458", 7)
        p.line([(x - 14, y - 4), (x + 14, y - 4)], "#b9772c", 3)


@scene("karmir-hetsanivy")
def _(p, rnd):
    p.sky("#8fd6e8", "#eaf8e6", 0.65)
    p.cloud(110, 110, 0.8)
    p.cloud(430, 70, 0.6)
    for x, w, h, c in ((-10, 150, 260, "#e8a998"), (150, 130, 210, "#f0c3a8"), (430, 180, 280, "#dc9484")):
        tuff(p, x, 480, w, h, c, "#a85f56", "#fff1cf", 3, 3)
    p.box(0, 474, W, H, "#b9c7a0")
    p.box(0, 560, W, H, "#a6927a")
    p.box(420, 200, 446, 560, "#6b4630")  # the big tree
    for dx, dy, r in ((0, -40, 96), (-86, 6, 70), (84, 0, 72), (-40, -92, 66), (50, -96, 68)):
        p.dot(433 + dx, 190 + dy, r, "#4f9d58")
    for dx, dy, r in ((-60, -60, 34), (30, -70, 40), (80, -10, 30)):
        p.soft(lambda q, dx=dx, dy=dy, r=r: q.dot(433 + dx, 190 + dy, r, "#8fd17a"), 110, 8)
    for a, b in (((0, 640), (190, 606)), ((190, 606), (330, 640))):  # a wet track on the ground
        p.line([a, b], "#7f6d58", 7)
    p.soft(lambda q: q.oval(280, 654, 250, 16, "#3b2f28"), 90, 5)
    for x in (150, 412):
        p.arc(x, 552, 98, 98, 0, 360, INK, 11)
        p.arc(x, 552, 90, 90, 0, 360, "#d9dde2", 4)
        for i in range(12):
            a = i * math.pi / 6
            p.line([(x, 552), (x + 88 * math.cos(a), 552 + 88 * math.sin(a))], "#cfd6db", 1.6)
        p.dot(x, 552, 12, "#7a828a")
    red = "#d81e34"
    p.line([(150, 552), (226, 408), (376, 408), (264, 552), (150, 552)], red, 13)
    p.line([(264, 552), (216, 384)], red, 13)
    p.line([(412, 552), (368, 380)], red, 13)
    p.dot(264, 552, 25, "#7a828a")
    p.dot(264, 552, 15, INK)
    p.line([(264, 552), (292, 590)], "#7a828a", 7)
    p.box(278, 586, 312, 597, INK, 4)
    p.poly([(172, 376), (252, 372), (256, 388), (188, 392)], "#5b3216")
    p.line([(368, 380), (356, 344), (308, 338)], "#9aa3ab", 10)
    p.line([(322, 339), (296, 337)], INK, 15)
    p.dot(366, 336, 19, "#e8edf0")  # the bell
    p.dot(366, 336, 6, "#9aa3ab")
    for r in (34, 48):
        p.arc(366, 336, r, r, 290, 350, "#ffffff", 5)
    p.poly([(388, 414), (448, 430), (438, 470), (398, 456)], "#fff7ea")
    p.line([(400, 432), (436, 441)], "#a85f56", 3)


def grape_leaf(p, x, y, s, turn, c="#5f9e47", vein="#3f7430"):
    at = tilted(x, y, turn, s)
    pts = []
    for i in range(41):
        a = -math.pi / 2 + (i - 20) / 20 * 2.75
        r = 56 + 20 * math.cos(a * 5 + math.pi / 2)
        pts.append(at(r * math.cos(a), r * math.sin(a)))
    p.poly([*pts, at(0, 24)], c)
    for k in (-1.25, -0.62, 0, 0.62, 1.25):
        p.line([at(0, 22), at(56 * math.sin(k), 6 - 56 * math.cos(k))], vein, 3 * s)
    p.line([at(0, 22), at(6, 66)], vein, 5 * s)


def tolma(p, x, y, s, turn=0):
    at = tilted(x, y, turn, s)
    p.poly([at(-40, -17), at(40, -17), at(40, 17), at(-40, 17)], "#6d8f3c")
    for k in (-1, 1):
        p.dot(*at(k * 40, 0), 17 * s, "#6d8f3c")
    p.line([at(-30, -9), at(8, 13)], "#4e6b28", 3 * s)
    p.line([at(-4, -13), at(34, 8)], "#4e6b28", 3 * s)
    p.line([at(-36, -8), at(26, -11)], "#93b45c", 3 * s)


@scene("tolma-ut-hogu-hamar")
def _(p, rnd):
    p.sky("#f6e2b8", "#f4cf8f")
    for y in range(0, 470, 78):  # kitchen tiles
        for x in range(0, W, 78):
            p.box(x + 3, y + 3, x + 75, y + 75, "#fbeecb" if (x // 78 + y // 78) % 2 else "#f3dba3", 5)
    for x, y, s, t in ((66, 96, 1.0, -30), (178, 56, 0.8, 24), (300, 78, 0.95, -6), (424, 54, 0.8, -22), (536, 100, 1.0, 30)):
        grape_leaf(p, x, y, s, t)
    for x in (246, 306, 362):  # steam
        pts = [(x + 13 * math.sin(i * 0.55), 300 - i * 9) for i in range(15)]
        p.soft(lambda q, pts=pts: q.line(pts, "#ffffff", 11), 150, 4)
    p.box(0, 500, W, H, "#a85c3a")
    p.box(0, 490, W, 512, "#c97b4f")
    p.box(150, 330, 450, 500, "#c0392b", 26)
    p.box(150, 352, 450, 380, "#a52d21")
    p.box(136, 318, 464, 346, "#8f2419", 12)
    for i in range(6):
        p.dot(188 + i * 45, 316, 23, "#6d8f3c")
        p.line([(174 + i * 45, 306), (202 + i * 45, 320)], "#4e6b28", 3)
    for k in (-1, 1):
        p.arc(300 + k * 160, 396, 26, 22, 0, 360, "#8f2419", 11)
    for i in range(5):
        p.poly([(206 + i * 47, 416), (220 + i * 47, 440), (206 + i * 47, 464), (192 + i * 47, 440)], "#f2c14e")
    p.oval(300, 610, 246, 66, "#e6dcc8")
    p.oval(300, 602, 246, 66, "#fffaf0")
    p.oval(300, 602, 196, 48, "#f1e8d6")
    for x, y in ((176, 590), (262, 574), (348, 574), (430, 590), (196, 626), (398, 628)):
        tolma(p, x, y, 0.82)
    tolma(p, 300, 616, 1.3, -14)  # the first one, big and crooked
    p.dot(534, 532, 36, "#d9cdb4")  # yoghurt with garlic
    p.dot(534, 528, 36, "#fffaf0")
    p.oval(534, 524, 28, 24, "#f4f7ee")
    p.arc(534, 524, 15, 11, 0, 300, "#cfdcbc", 4)


@scene("papiki-nardin")
def _(p, rnd):
    p.sky("#f79d65", "#ffe0a3", 0.5)
    p.dot(470, 150, 50, "#fff1b8")
    ararat(p, 330, "#8c6a8e", "#fbeef0", 230, 0.86)
    p.hill(338, 8, "#b98a7a", 0.5, 2.0)
    for x in range(10, W, 58):  # the balcony rail
        p.box(x, 320, x + 12, 470, "#6b4630", 5)
    p.box(0, 306, W, 326, "#7f5539")
    p.box(0, 440, W, H, "#7a4a34")
    p.person(98, 520, 1.55, "#e0ac86", "#7d8f69", "#4a4e69", "#f3f1ec", arms=(4, 46))
    p.pie(98, 248, 24, 12, 0, 180, "#f3f1ec")  # his moustache
    p.person(508, 520, 1.12, "#e8b890", "#e76f51", "#355070", "#3b2416", long_hair=True, arms=(62, 4))
    # the open board, seen from above
    p.poly([(40, 690), (110, 420), (490, 420), (560, 690)], "#4a2616")
    p.poly([(66, 678), (128, 432), (472, 432), (534, 678)], "#c58a4e")

    def at(u, v):  # u, v from 0 to 1 on the board
        half = 172 + 62 * v
        return (300 - half + 2 * half * u, 432 + 246 * v)
    for i in range(12):
        c = "#6b2f1c" if i % 2 else "#f0d29b"
        p.poly([at((i + 0.08) / 12, 0.01), at((i + 0.92) / 12, 0.01), at((i + 0.5) / 12, 0.4)], c)
        c = "#f0d29b" if i % 2 else "#6b2f1c"
        p.poly([at((i + 0.08) / 12, 0.99), at((i + 0.92) / 12, 0.99), at((i + 0.5) / 12, 0.58)], c)
    p.poly([at(0.488, 0), at(0.512, 0), at(0.512, 1), at(0.488, 1)], "#4a2616")
    x, y = at(0.25, 0.49)
    for i in range(12):
        a = i * math.pi / 6
        p.line([(x, y), (x + 34 * math.cos(a), y + 24 * math.sin(a))], "#f2c14e", 4)
    p.oval(x, y, 19, 14, "#f2c14e")
    for i, v, n, c in ((0, 0.07, 3, "#fbf3e4"), (4, 0.07, 2, "#2b1a14"), (9, 0.07, 4, "#2b1a14"), (2, 0.92, 3, "#2b1a14"), (7, 0.92, 4, "#fbf3e4"), (11, 0.92, 2, "#fbf3e4")):
        for j in range(n):
            x, y = at((i + 0.5) / 12, v + j * 0.085 * (1 if v < 0.5 else -1))
            p.oval(x, y + 3, 16, 12, "#3b2416")
            p.oval(x, y, 16, 12, c)
    for dx, dy, t in ((0.66, 0.46, 12), (0.8, 0.54, -16)):  # two sixes
        q = tilted(*at(dx, dy), t)
        p.poly([q(-21, -19), q(21, -19), q(21, 19), q(-21, 19)], "#ffffff")
        for a in (-11, 11):
            for b in (-11, 0, 11):
                p.dot(*q(a, b), 3.6, "#c1121f")


@scene("korats-banalin")
def _(p, rnd):
    p.box(0, 0, W, H, "#26394d")
    for r, c in ((420, "#2f4a63"), (350, "#3a5a76"), (280, "#4b7290"), (210, "#6b95ad"), (140, "#a3c4cf"), (76, "#f7e3a8")):
        p.dot(300, 300, r, c)  # the well of the stairs, seen from below
        for i in range(28):
            a = i / 28 * 6.283 + r * 0.01
            p.line([(300 + r * math.cos(a), 300 + r * math.sin(a)), (300 + (r - 24) * math.cos(a), 300 + (r - 24) * math.sin(a))], "#1c2c3d", 3)
    p.glow(300, 300, 90, "#fff3c4", 200)
    p.line([(300, -6), (312, 60), (292, 120), (300, 176)], "#d62839", 6)
    gold, dark = "#f2b933", "#c0861a"
    p.arc(300, 262, 92, 92, 0, 360, dark, 36)
    p.arc(300, 258, 92, 92, 0, 360, gold, 32)
    p.dot(300, 172, 8, "#d62839")
    p.box(283, 344, 323, 654, dark, 8)
    p.box(279, 340, 317, 650, gold, 8)
    for y, w in ((520, 74), (570, 50), (614, 82)):
        p.box(312, y + 4, 316 + w, y + 32, dark, 5)
        p.box(312, y, 312 + w, y + 27, gold, 5)
    p.line([(292, 356), (292, 630)], "#ffe08a", 6)
    # the parrot who gives orders
    p.poly([(196, 520), (166, 652), (200, 660), (226, 540)], "#1d6fa5")
    p.poly([(206, 520), (196, 640), (222, 640), (232, 530)], "#e63946")
    p.oval(212, 452, 50, 84, "#2a9d4f")
    p.oval(186, 466, 28, 70, "#1f7a3d")
    p.dot(228, 366, 46, "#2a9d4f")
    p.dot(246, 366, 25, "#fdf7e3")
    p.dot(248, 362, 8, INK)
    p.pie(278, 380, 26, 26, 180, 340, "#3a3f47")
    p.poly([(256, 380), (302, 376), (284, 408), (268, 392)], "#3a3f47")
    p.poly([(206, 330), (182, 296), (222, 316), (216, 284), (246, 324)], "#ffd84d")
    p.box(236, 520, 284, 534, "#8a7a5c", 6)


@scene("dzyuny-yerevanum")
def _(p, rnd):
    p.sky("#a9c9e6", "#eef5fb", 0.7)
    ararat(p, 330, "#8fb0cf", "#ffffff", 260, 0.8)
    for x, w, h, c in ((-20, 150, 230, "#dba09a"), (134, 110, 180, "#e6b8a4"), (380, 110, 200, "#e6b8a4"), (488, 140, 250, "#d28f8c")):
        tuff(p, x, 460, w, h, c, "#9a5f66", "#ffe7a8", 3, 3)
        p.box(x - 8, 460 - h - 20, x + w + 8, 460 - h - 6, "#ffffff", 7)
    p.hill(456, 10, "#f6faff", 0.4, 1.6)
    p.hill(560, 14, "#e3edf8", 1.4, 1.2)
    for x in (60, 552):
        p.box(x - 6, 360, x + 6, 540, "#5b4636")
        for k in (-1, 1):
            p.line([(x, 440), (x + k * 44, 384)], "#5b4636", 6)
            p.line([(x, 440), (x + k * 44, 380)], "#ffffff", 3)
            p.line([(x, 400), (x + k * 26, 350)], "#5b4636", 5)
    p.soft(lambda q: q.oval(300, 664, 150, 14, "#7d93ad"), 120, 6)
    p.dot(300, 566, 104, "#ffffff")
    p.dot(300, 426, 76, "#ffffff")
    p.dot(300, 316, 54, "#ffffff")
    p.soft(lambda q: (q.oval(340, 580, 58, 80, "#b8cce2"), q.oval(330, 436, 40, 56, "#b8cce2")), 90, 14)
    for k in (-1, 1):
        p.dot(300 + k * 20, 304, 6.5, INK)
        p.line([(300 + k * 66, 418), (300 + k * 142, 360)], "#5b4636", 7)
        p.line([(300 + k * 122, 376), (300 + k * 128, 340)], "#5b4636", 5)
    p.poly([(294, 318), (294, 334), (350, 330)], "#f3722c")
    p.box(248, 352, 352, 376, "#d62839", 11)
    p.poly([(322, 366), (350, 366), (362, 446), (330, 450)], "#d62839")
    p.pie(300, 284, 56, 52, 180, 360, "#2a6fbb")  # the hat that nobody wanted
    p.box(238, 276, 362, 300, "#f2c14e", 11)
    p.dot(300, 226, 17, "#f2c14e")
    for y in (402, 440, 520):
        p.dot(300, y, 7, INK)
    p.person(118, 676, 1.0, "#f1c9a5", "#2a6fbb", "#7a3b4d", "#7a3b4d", arms=(14, 86))
    p.box(98, 512, 138, 528, "#e63946", 7)
    p.person(486, 676, 1.22, "#f1c9a5", "#4a7c59", "#33415c", "#3b2416", arms=(80, 10))
    p.dot(438, 548, 10, "#ffffff")
    p.snow(rnd, 150, 700)


@scene("lavash-tatiki-hamar")
def _(p, rnd):
    p.sky("#8ed1e8", "#fff0cf", 0.62)
    p.dot(90, 100, 36, "#fff3b0")
    p.peaks([(80, 220, 190), (300, 170, 240), (540, 210, 200)], 420, "#a99aa8")
    p.hill(382, 14, "#cfb27a", 0.9, 1.4)
    # the temple of Garni on its hill
    p.box(196, 356, 356, 378, "#8f8a86")
    p.box(206, 340, 346, 358, "#a09a95")
    for i in range(6):
        p.box(212 + i * 24, 254, 222 + i * 24, 342, "#b5aea8")
    p.box(204, 240, 348, 256, "#a09a95")
    p.poly([(196, 242), (276, 200), (356, 242)], "#8f8a86")
    p.hill(450, 16, "#9bb56b", 1.0, 1.7)
    p.box(486, 230, 508, 560, "#6b4630")
    for dx, dy, r in ((0, -30, 74), (-66, 10, 48), (62, 6, 54), (-20, -84, 48), (36, -80, 46)):
        p.dot(497 + dx, 214 + dy, r, "#5c9a4f")
    # one lavash is up in the tree
    p.poly([(398, 168), (468, 146), (546, 168), (600, 150), (596, 196), (532, 214), (470, 194), (410, 220)], "#fbe7c0")
    for x, y in ((430, 186), (478, 172), (520, 192), (566, 178)):
        p.oval(x, y, 8, 5, "#d9a25f")
    p.box(0, 540, W, H, "#b98d5a")
    p.glow(300, 610, 160, "#ff9e45", 170)
    p.oval(300, 620, 142, 48, "#7a4a2c")
    p.oval(300, 614, 122, 38, "#2a120a")
    p.oval(300, 624, 98, 26, "#e4572e")
    p.oval(300, 628, 70, 17, "#ffb703")
    for x, h in ((258, 62), (300, 86), (340, 60)):
        p.poly([(x - 18, 628), (x - 4, 628 - h), (x + 6, 628 - h * 0.6), (x + 18, 628)], "#ff8c2b")
    p.person(120, 620, 1.3, "#e0ac86", "#2d2a3a", "#2d2a3a", "#e4e4ea", skirt=True, arms=(6, 40))
    p.pie(120, 386, 32, 32, 170, 370, "#c94f6d")
    p.poly([(98, 460), (142, 460), (158, 566), (82, 566)], "#f7e1c4")
    for x, y in ((104, 486), (134, 500), (100, 526), (138, 544), (118, 512)):
        p.dot(x, y, 5, "#d1495b")
    p.person(470, 612, 1.16, "#f1c9a5", "#e9b44c", "#355070", "#3b2416", long_hair=True, arms=(92, 96))
    p.dog(530, 680, 0.72, "#fdfaf4", "#efe6d8")


@scene("arajin-shabaty")
def _(p, rnd):
    p.sky("#74b9d6", "#f7e6c8", 0.7)
    # the great white stairs of the city behind the cafe
    for i in range(7):
        w = 70 + i * 44
        y = 90 + i * 48
        p.box(300 - w, y, 300 + w, y + 50, "#f2ead9" if i % 2 else "#e3d6bd")
        for k in range(-3, 4):
            p.box(300 + k * w * 0.26 - 8, y + 14, 300 + k * w * 0.26 + 8, y + 50, "#c9b893", 7)
    p.box(292, 24, 308, 92, "#d9c9a5")
    for x in (40, 560):
        p.tree(x, 440, 1.25, "#6aa564")
    p.box(0, 426, W, H, "#c7a27c")
    for x in range(-40, W, 80):
        p.line([(x, 700), (300 + (x - 300) * 0.5, 430)], "#b08a63", 3)
    for x in (70, 530):  # tables under umbrellas
        p.box(x - 4, 330, x + 4, 610, "#6b4630")
        p.pie(x, 350, 104, 70, 180, 360, "#d1495b")
        p.pie(x, 350, 34, 70, 180, 360, "#fff1dc")
        p.oval(x, 560, 68, 16, "#fff8ec")
        p.box(x - 5, 566, x + 5, 664, "#6b4630")
    p.person(300, 684, 1.75, "#e8b890", "#1f1d2b", "#3f3d56", "#3b2416", arms=(20, 96))
    p.poly([(238, 430), (362, 430), (384, 566), (216, 566)], "#1f1d2b")  # a shirt much too big
    p.poly([(286, 420), (314, 420), (300, 452)], "#e8b890")
    p.box(252, 560, 348, 650, "#f6f1e7", 6)
    for x, y, t, c in ((352, 300, -28, "#ffffff"), (416, 222, 36, "#ffffff"), (478, 286, -14, "#ffffff"), (300, 214, 18, "#ffffff")):
        q = tilted(x, y, t)
        p.poly([q(-22, -18), q(22, -18), q(17, 22), q(-17, 22)], c)
        p.arc(*q(25, 0), 10, 11, 0, 360, c, 5)
        p.poly([q(-19, -18), q(19, -18), q(22, -34), q(4, -27), q(-10, -42)], "#6f4327")
    q = tilted(430, 384, -20)
    p.poly([q(-110, -8), q(110, -8), q(98, 9), q(-98, 9)], "#b8c0c8")
    p.poly([q(-110, -8), q(110, -8), q(108, -3), q(-108, -3)], "#e2e7ec")
    p.dog(120, 678, 0.95, "#fbf7ef", "#8a5a3b")


@scene("anhetatsats-tsirannery")
def _(p, rnd):
    p.sky("#141b44", "#3f4f8f", 0.8)
    p.stars(rnd, 90, 380)
    moon(p, 110, 120, 44)
    p.house(-30, 520, 170, 150, "#59578a", "#2f2f5c", "#ffd98a", 1, 2)
    p.hill(510, 14, "#25405a", 0.6, 1.4)
    p.hill(590, 10, "#1d3448", 1.8, 1.2)
    for a, w in ((((320, 640), (330, 470), (318, 360)), 40), (((322, 430), (210, 330), (176, 260)), 20), (((324, 400), (430, 320), (486, 236)), 22), (((320, 380), (330, 260), (322, 170)), 20)):
        p.line(a, "#4b3428", w)
    for x, y, r in ((322, 150, 78), (420, 170, 72), (236, 190, 64), (488, 240, 60), (380, 252, 66), (300, 250, 58)):
        p.dot(x, y, r, "#2f6b4a")
    for x, y, r in ((300, 130, 40), (430, 150, 38), (370, 230, 34)):
        p.soft(lambda q, x=x, y=y, r=r: q.dot(x, y, r, "#6fae6a"), 100, 10)
    for x, y in ((280, 120), (330, 170), (378, 130), (440, 190), (404, 232), (470, 252), (350, 232), (300, 206), (444, 130), (248, 170), (504, 214), (318, 96)):
        p.dot(x, y, 14, "#ffa62b")
        p.dot(x - 4, y - 4, 5, "#ffd08a")
    p.line([(176, 262), (150, 226)], "#4b3428", 9)  # the empty branch
    p.line([(186, 280), (134, 284)], "#4b3428", 7)
    p.line([(200, 314), (150, 332)], "#4b3428", 7)
    p.soft(lambda q: q.poly([(134, 556), (330, 400), (470, 610), (400, 690)], "#fff3b8"), 120, 5)
    p.box(262, 632, 520, 660, "#f4f1ea", 14)  # flour around the tree
    for i in range(7):  # small round-toed prints and two long lines
        p.oval(300 + i * 32, 640 + (i % 2) * 10, 8, 5, "#8f93a8")
    p.person(92, 690, 1.02, "#f1c9a5", "#e76f51", "#33415c", "#3b2416", long_hair=True, arms=(6, 48))
    p.box(130, 550, 162, 566, "#c9ced6", 5)
    p.person(196, 696, 0.78, "#f1c9a5", "#2a9d8f", "#5b4b8a", "#5b3216", arms=(4, 92))
    p.line([(238, 566), (246, 490)], "#c99a5b", 9)
    p.line([(226, 556), (256, 560)], "#a87b42", 8)
    p.box(454, 594, 520, 634, "#a87b42", 8)  # a basket already full
    for x in (466, 487, 508):
        p.dot(x, 592, 13, "#ffa62b")


@scene("chanaparh-depi-aragats")
def _(p, rnd):
    p.sky("#4aa3d8", "#e6f4fa", 0.6)
    p.peaks([(120, 210, 170), (270, 130, 200), (410, 180, 170), (530, 240, 150)], 470, "#6d7f99", "#ffffff")
    p.peaks([(200, 330, 210), (450, 340, 220)], 500, "#8799ae")
    for y, a in ((380, 150), (430, 190), (480, 215)):  # the fog comes from below
        def bank(q, y=y):
            for i in range(9):
                q.oval(i * 80 - 20 + (y % 7) * 9, y + 12 * math.sin(i * 1.3), 84, 34, "#ffffff")
        p.soft(bank, a, 9)
    p.hill(540, 20, "#7a9a5b", 0.2, 1.5)
    p.oval(500, 560, 130, 22, "#5fa8c9")
    p.hill(600, 12, "#658449", 1.3, 1.5)
    for _ in range(16):
        x, y = rnd.uniform(0, W), rnd.uniform(560, 690)
        p.oval(x, y, rnd.uniform(9, 26), rnd.uniform(6, 13), rnd.choice(["#8d8f94", "#a5a7ab", "#74777d"]))
    for _ in range(26):
        p.dot(rnd.uniform(0, W), rnd.uniform(590, 690), 3.4, "#7f9cf5")
    p.person(116, 660, 1.0, "#f1c9a5", "#e63946", "#33415c", "#3b2416", arms=(10, 90))
    p.person(214, 672, 1.04, "#e8b890", "#f2a541", "#4a5759", "#5b3216", long_hair=True, arms=(16, 30))
    p.box(176, 520, 200, 592, "#2a6f97", 9)
    p.box(228, 520, 252, 592, "#2a6f97", 9)
    p.person(306, 660, 1.1, "#d9a27e", "#2a9d8f", "#3b3f58", "#1f1a17", arms=(8, 14))
    # the shepherds' great dog
    p.dog(446, 684, 1.4, "#efe3cc", "#6b4a35", "#8a5a3b")


@scene("lchi-taki-zangy")
def _(p, rnd):
    p.sky("#5f7f9f", "#dfe9ea", 0.35)
    p.cloud(130, 74, 0.9, "#8a9db0")
    p.cloud(470, 54, 1.0, "#76899d")
    p.hill(236, 12, "#7d8f7a", 0.3, 1.2)
    for x, s in ((92, 1.0), (150, 0.74)):  # the monastery on its hill
        p.box(x - 24 * s, 226 - 46 * s, x + 24 * s, 226, "#4a4a55")
        p.box(x - 12 * s, 226 - 74 * s, x + 12 * s, 226 - 40 * s, "#565664")
        p.poly([(x - 16 * s, 226 - 72 * s), (x, 226 - 108 * s), (x + 16 * s, 226 - 72 * s)], "#3a3a45")
    # the lake is drawn in bands, lighter near the top
    for i, c in enumerate(("#3f8fb0", "#357fa3", "#2b6e94", "#225e84", "#1a4d72", "#133e60", "#0d304d")):
        p.box(0, 262 + i * 92, W, 262 + (i + 1) * 92 + 2, c)
    p.soft(lambda q: [q.poly([(260 + k * 60, 262), (300 + k * 60, 262), (260 + k * 150, 700), (170 + k * 150, 700)], "#bfe9f2") for k in (-1, 0, 1, 2)], 34, 8)
    wave = [(x, 262 + 7 * math.sin(x * 0.07)) for x in range(0, 609, 8)]
    p.line(wave, "#e8f6f8", 5)
    p.poly([(300, 232), (520, 232), (484, 284), (336, 284)], "#2f8f5b")
    p.box(296, 224, 524, 240, "#1f6b42", 6)
    lettering(p, 408, 262, "ԱՆՆԱ", 20, "#f7f3e6")
    p.person(362, 238, 0.52, "#d9a27e", "#f2c14e", "#33415c", "#5b3216", arms=(10, 30))
    p.person(456, 238, 0.44, "#f1c9a5", "#e63946", "#33415c", "#3b2416", long_hair=True, arms=(40, 6))
    p.line([(424, 210), (418, 284), (402, 380), (392, 420)], "#f4e6c0", 3)
    p.glow(230, 540, 150, "#8fe3d0", 120)
    green, dark = "#5fae8d", "#3d8068"  # the bell, green with years
    p.box(206, 378, 254, 404, dark, 9)
    p.pie(230, 470, 78, 76, 180, 360, green)
    p.poly([(152, 468), (308, 468), (334, 606), (126, 606)], green)
    p.box(112, 596, 348, 628, dark, 13)
    p.dot(230, 638, 22, dark)
    p.box(146, 494, 314, 504, dark)
    p.box(138, 562, 322, 570, dark)
    lettering(p, 230, 534, "ՏՈՒՆ ԿԳԱ", 24, "#d9f5e6")
    for r in (150, 180, 210):
        p.soft(lambda q, r=r: (q.arc(230, 520, r, r, 200, 240, "#d9f5e6", 5), q.arc(230, 520, r, r, 300, 340, "#d9f5e6", 5)), 120)
    q = tilted(440, 456, 28)  # the diver
    p.line([q(-58, 0), q(30, 0)], "#12212e", 34)
    p.dot(*q(56, -2), 19, "#12212e")
    p.dot(*q(62, 0), 11, "#bfe9f2")
    p.box(q(-20, -34)[0] - 22, q(-20, -34)[1] - 12, q(-20, -34)[0] + 24, q(-20, -34)[1] + 12, "#f2c14e", 9)
    p.line([q(-58, -4), q(-104, -16)], "#12212e", 13)
    p.line([q(-58, 6), q(-100, 20)], "#12212e", 13)
    p.poly([q(-100, -26), q(-142, -30), q(-112, -8)], "#f2c14e")
    p.poly([q(-96, 10), q(-138, 26), q(-104, 30)], "#f2c14e")
    p.line([q(20, 10), q(-6, 46), q(-44, 70)], "#12212e", 12)
    for x, y, r in ((500, 420, 7), (512, 396, 9), (498, 372, 6), (510, 346, 10)):
        p.arc(x, y, r, r, 0, 360, "#d9f1f5", 2.4)
    for x, y, k in ((80, 420, 1), (520, 600, -1), (470, 640, -1), (60, 660, 1)):
        p.oval(x, y, 24, 10, "#c9d6dc")
        p.poly([(x - k * 20, y), (x - k * 38, y - 11), (x - k * 38, y + 11)], "#c9d6dc")
        p.dot(x + k * 14, y - 2, 2.4, INK)


@scene("kare-trchuny")
def _(p, rnd):
    p.sky("#1c1f4a", "#5a5a94", 0.8)
    p.stars(rnd, 100, 420)
    moon(p, 300, 200, 124, "#fbf2d3", 70)
    p.hill(520, 16, "#2f3a5c", 0.4, 1.4)
    p.box(454, 392, 560, 540, "#3c4468")  # the old monastery
    p.box(484, 330, 530, 400, "#465078")
    p.poly([(474, 334), (507, 262), (540, 334)], "#2c3354")
    p.box(496, 352, 518, 384, "#ffd98a", 10)
    p.hill(580, 12, "#26304c", 1.6, 1.2)
    khachkar(p, 250, 656, 1.02, "#a7a9bb", "#6b6e88", "#cfd1de")
    p.glow(420, 236, 90, "#ffc9b8", 130)
    bird(p, 402, 250, 1.12, "#f2a99a", "#d97f74", "#8f4a44", 1, 1.0)
    bird(p, 236, 268, 0.72, "#d9dbe6", "#a7a9bb", "#6b6e88", -1, 0.9)
    for _ in range(40):  # stone dust in the moonlight
        p.dot(rnd.uniform(240, 470), rnd.uniform(270, 440), rnd.uniform(1, 2.6), "#ffffff")
    p.person(462, 680, 1.12, "#e8b890", "#4a7c9b", "#33304d", "#2b1a14", arms=(70, 12))
    p.line([(508, 582), (508, 628)], "#c99a5b", 7)
    p.box(490, 624, 526, 642, "#8a8d99", 4)


@scene("aghvesagirk")
def _(p, rnd):
    p.box(0, 0, W, H, "#12355b")
    p.box(24, 24, 576, 876, "#d9a441", 6)
    p.box(36, 36, 564, 864, "#7a1f2b")
    p.box(52, 52, 548, 848, "#f3e3bd")
    for i in range(12):  # a border like a painted old book
        for x in (44, 556):
            p.dot(x, 78 + i * 52, 7, "#d9a441" if i % 2 else "#2a9d8f")
    for i in range(10):
        p.dot(78 + i * 49.5, 44, 7, "#2a9d8f" if i % 2 else "#d9a441")
    p.pie(300, 250, 190, 160, 180, 360, "#d9a441")
    p.pie(300, 250, 174, 146, 180, 360, "#1f6f78")
    p.box(110, 246, 490, 262, "#d9a441")
    for i in range(7):
        a = math.pi + (i + 0.5) * math.pi / 7
        x, y = 300 + 118 * math.cos(a), 246 + 98 * math.sin(a)
        pomegranate(p, x, y + 6, 15, "#c1272d", "#f08a8a")
    for k in (-1, 1):
        p.box(300 + k * 166 - 11, 260, 300 + k * 166 + 11, 660, "#c1272d")
        p.box(300 + k * 166 - 5, 260, 300 + k * 166 + 5, 660, "#d9a441")
        p.box(300 + k * 166 - 20, 652, 300 + k * 166 + 20, 672, "#1f6f78")
        bird(p, 300 + k * 214, 236, 0.4, "#2a6fbb", "#1f6f78", "#c1272d", -k, 0)
    fox(p, 292, 650, 1.14)
    p.poly([(168, 588), (292, 612), (292, 676), (160, 648)], "#7a1f2b")  # the book it reads aloud
    p.poly([(292, 612), (416, 588), (424, 648), (292, 676)], "#7a1f2b")
    p.poly([(178, 578), (292, 604), (292, 664), (172, 636)], "#fffaf0")
    p.poly([(292, 604), (406, 578), (412, 636), (292, 664)], "#fff3da")
    for i in range(4):
        p.line([(196, 594 + i * 13), (278, 612 + i * 13)], "#9c8a6a", 2.4)
        p.line([(306, 612 + i * 13), (388, 594 + i * 13)], "#9c8a6a", 2.4)
    for k in (-1, 1):
        p.arc(292 + k * 32, 400, 25, 25, 0, 360, "#2b2b35", 4)
    p.line([(286, 400), (298, 400)], "#2b2b35", 4)


@scene("shunn-u-katun")
def _(p, rnd):
    p.sky("#2b3a67", "#f0a873", 0.85)
    p.stars(rnd, 50, 240)
    moon(p, 118, 130, 46)
    p.snow(rnd, 90, 700)
    p.box(200, 380, 640, 720, "#c78a5a")  # the house
    p.poly([(160, 388), (250, 262), (640, 262), (640, 388)], "#7a3b2e")
    for i in range(5):
        p.line([(176 + i * 16, 372 - i * 22), (640, 372 - i * 22)], "#5f2b22", 3)
    p.poly([(160, 388), (250, 262), (640, 262), (640, 280), (262, 280), (178, 392)], "#ffffff")
    p.box(480, 196, 532, 280, "#8f4a3a")
    p.box(472, 186, 540, 202, "#ffffff", 6)
    p.box(300, 446, 400, 560, "#ffd98a", 6)
    p.box(346, 446, 354, 560, "#7a3b2e")
    p.box(300, 498, 400, 506, "#7a3b2e")
    p.box(462, 470, 566, 700, "#7a3b2e", 6)
    lettering(p, 460, 424, "ԳԼԽԱՐԿՆԵՐ", 26, "#fff1dc")
    big_cat(p, 372, 284, 0.72, "#7a7f8f", "#565a6b", "#ffd84d", "#e8e9ef")
    p.pie(372, 126, 56, 60, 180, 360, "#a4693a")  # the hat, on the wrong head
    p.box(312, 112, 432, 140, "#e8cfa6", 13)
    for i in range(12):
        p.dot(320 + i * 9.5, 126 + (i % 2) * 5, 7, "#f3e2c4")
    p.line([(442, 220), (500, 168)], "#e2e7ec", 5)  # needle and thread
    p.line([(500, 168), (524, 200), (560, 176), (590, 214)], "#d62839", 3)
    p.hill(640, 12, "#eef3fb", 0.6, 1.3)
    p.dog(132, 664, 1.62, "#b5733c", "#6b3f1f")
    for a, b in (((222, 400), (262, 372)), ((232, 424), (280, 412)), ((226, 448), (268, 456))):
        p.line([a, b], "#fff1dc", 6)


@scene("anahit")
def _(p, rnd):
    p.sky("#3a1430", "#8c2f45")
    p.glow(300, 300, 240, "#ffcf6b", 120)
    # the golden cloth: its ornaments are letters
    p.box(96, 40, 504, 60, "#6b4630", 9)
    p.box(120, 54, 480, 640, "#e3aa2f")
    p.box(134, 54, 466, 626, "#b3202c")
    p.box(148, 68, 452, 612, "#e3aa2f")
    p.box(158, 78, 442, 602, "#7a1530")
    for i, (a, b) in enumerate((("Ի", "Մ"), ("Ա", "Ն"), ("Ա", "Հ"), ("Ի", "Տ"))):
        y = 122 + i * 70
        for x, t in ((196, a), (404, b)):
            p.poly([(x, y - 34), (x + 34, y), (x, y + 34), (x - 34, y)], "#e3aa2f")
            lettering(p, x, y + 1, t, 32, "#7a1530")
    for i in range(24):
        for x in (127, 473):
            p.dot(x, 70 + i * 24, 4, "#fff1c4")
    for i in range(13):
        p.line([(130 + i * 28.4, 640), (130 + i * 28.4, 668)], "#e3aa2f", 4)
    # the queen who asked about the craft
    p.poly([(236, 420), (364, 420), (440, 700), (160, 700)], "#1f6f78")
    p.poly([(276, 420), (324, 420), (346, 700), (254, 700)], "#f3e3bd")
    for i in range(6):
        p.poly([(300, 452 + i * 40), (316, 470 + i * 40), (300, 488 + i * 40), (284, 470 + i * 40)], "#c1272d")
    p.box(250, 226, 350, 410, "#2b1a14", 44)
    p.box(236, 362, 364, 440, "#1f6f78", 28)
    p.box(280, 322, 320, 372, "#e8b890")
    p.oval(300, 286, 46, 56, "#e8b890")
    p.pie(300, 268, 52, 56, 180, 360, "#2b1a14")
    p.poly([(246, 246), (240, 186), (270, 216), (300, 168), (330, 216), (360, 186), (354, 246)], "#ffd84d")
    p.dot(300, 224, 9, "#c1272d")
    for k in (-1, 1):
        p.dot(300 + k * 32, 228, 6, "#2a9d8f")
        p.arc(300 + k * 18, 290, 9, 5, 200, 340, "#5b3216", 3)
        p.oval(300 + k * 48, 306, 5, 10, "#ffd84d")
        p.line([(300 + k * 58, 384), (300 + k * 104, 470), (300 + k * 40, 520)], "#1f6f78", 34)
        p.dot(300 + k * 36, 520, 15, "#e8b890")
    p.arc(300, 306, 12, 8, 20, 160, "#b3524f", 4)
    p.box(232, 506, 368, 534, "#ffe08a", 12)  # a roll of golden cloth in her hands
    for x in (236, 364):
        p.oval(x, 520, 8, 14, "#c98f1f")


@scene("hazaran-blbul")
def _(p, rnd):
    p.sky("#0f3b4a", "#f2c879", 0.95)
    p.glow(300, 300, 210, "#fff0b8", 190)
    for k in (-1, 1):  # dry on the outside, flowering where the song reaches
        b = 300 + k * 300
        p.line([(b, 720), (b - k * 26, 520), (b - k * 70, 380), (b - k * 150, 290)], "#3b2620", 26)
        p.line([(b - k * 50, 430), (b - k * 20, 300), (b - k * 50, 200)], "#3b2620", 15)
        p.line([(b - k * 78, 372), (b - k * 106, 250), (b - k * 170, 180)], "#3b2620", 14)
        p.line([(b - k * 30, 520), (b - k * 118, 470), (b - k * 170, 482)], "#3b2620", 13)
        for (x, y, n, spread) in ((b - k * 150, 290, 12, 40), (b - k * 170, 180, 13, 44), (b - k * 170, 482, 9, 30), (b - k * 106, 250, 6, 26)):
            for _ in range(n):
                fx, fy = x + rnd.uniform(-spread, spread), y + rnd.uniform(-spread, spread) * 0.8
                r = rnd.uniform(7, 11)
                for j in range(5):
                    a = j * 1.2566
                    p.dot(fx + r * 0.75 * math.cos(a), fy + r * 0.75 * math.sin(a), r * 0.55, rnd.choice(["#ffd1dc", "#ffb3c6", "#fff0f3"]))
                p.dot(fx, fy, r * 0.32, "#f2a541")
    # the open golden cage
    p.arc(300, 384, 122, 150, 180, 360, "#d9a441", 7)
    for x in (178, 218, 259, 300, 341, 382, 422):
        top = 384 - 150 * math.sqrt(max(0, 1 - ((x - 300) / 122) ** 2))
        p.line([(x, top), (x, 556)], "#d9a441", 5)
    p.box(166, 550, 434, 576, "#b57f22", 9)
    p.box(172, 446, 428, 454, "#d9a441")
    p.dot(300, 222, 13, "#d9a441")
    bird(p, 292, 410, 0.98, "#a29a94", "#7d746e", "#e07a2f", 1, 0)
    p.poly([(270, 398), (318, 392), (322, 416), (284, 428)], "#c9a08c")
    for i, (x, y) in enumerate(((420, 336), (452, 292), (404, 262), (474, 232), (360, 200))):
        c = ("#fff6da", "#ffd84d")[i % 2]
        p.oval(x, y, 10, 7, c)
        p.line([(x + 9, y), (x + 9, y - 34)], c, 3.4)
        p.line([(x + 9, y - 34), (x + 22, y - 26)], c, 4)
    p.hill(640, 12, "#4f7a3f", 0.4, 1.4)
    p.person(300, 694, 0.54, "#e8b890", "#c1272d", "#33415c", "#3b2416", arms=(84, 84))


@scene("yoterord-harki-luysy")
def _(p, rnd):
    p.sky("#0d1230", "#2c3263")
    p.stars(rnd, 70, 200)
    moon(p, 88, 92, 26)
    p.box(150, 60, 560, 760, "#454568")  # the house across the yard: nine floors, one light
    p.box(140, 46, 570, 70, "#35355a")
    for f in range(9):
        y = 88 + f * 70
        p.box(150, y + 52, 560, y + 57, "#393960")
        for k in range(5):
            x = 172 + k * 78
            on = f == 2 and k == 1
            if on:
                p.glow(x + 24, y + 24, 78, "#ffd45e", 200)
            p.box(x, y, x + 48, y + 46, "#ffd45e" if on else "#20223f", 3)
            if on:
                p.box(x + 5, y + 5, x + 43, y + 46, "#ffeaa6", 2)
            p.box(x + 22, y, x + 26, y + 46, "#35355a")
    p.poly([(0, 0), (56, 0), (56, 760), (0, 760)], "#171a38")  # our own window, dark
    p.box(544, 0, 600, 760, "#171a38")
    p.box(0, 0, W, 22, "#171a38")
    p.poly([(560, 20), (600, 20), (600, 640), (520, 640), (548, 330)], "#6b4a5e")
    for x in (560, 580):
        p.line([(x, 24), (x - 14, 636)], "#573a4d", 4)
    p.box(0, 610, W, 770, "#2a2038")
    p.box(0, 600, W, 622, "#3b2d4d")
    p.person(118, 690, 1.65, "#caa08a", "#33304d", "#1d1a30", "#171422", arms=(10, 44))
    p.box(276, 548, 352, 622, "#8c1c2e", 11)  # a jar of cherry jam
    p.box(284, 560, 344, 612, "#b3202c", 7)
    p.box(272, 534, 356, 556, "#e9dcc2", 7)
    p.box(292, 576, 336, 602, "#fff6e0", 3)
    p.dot(404, 584, 34, "#e9dcc2")  # a clock: a quarter past three
    p.dot(404, 584, 28, "#fffaf0")
    p.line([(404, 584), (423, 587)], INK, 5)
    p.line([(404, 584), (426, 583)], INK, 3)


@scene("hin-hyuranotsy")
def _(p, rnd):
    p.sky("#2c3a42", "#a9b7b5", 0.9)
    moon(p, 470, 120, 34, "#e8ecd9", 90)
    for i in range(9):
        p.pine(20 + i * 70, 470 + (i % 3) * 14, 1.9 + (i % 2) * 0.5, "#41555a")
    p.box(168, 300, 432, 560, "#2b2f38")  # two floors, warm windows
    p.poly([(146, 306), (212, 206), (388, 206), (454, 306)], "#1d2028")
    p.box(352, 176, 382, 240, "#1d2028")
    p.box(196, 214, 212, 262, "#1d2028")
    for x in (194, 276, 358):
        p.glow(x + 24, 360, 48, "#ffcf6b", 150)
        p.box(x, 332, x + 48, 392, "#ffcf6b", 3)
        p.box(x + 22, 332, x + 26, 392, "#2b2f38")
        p.box(x, 360, x + 48, 364, "#2b2f38")
    for x in (194, 358):
        p.box(x, 440, x + 48, 506, "#ffcf6b", 3)
        p.box(x + 22, 440, x + 26, 506, "#2b2f38")
    p.box(272, 440, 328, 560, "#ffe6a8", 4)
    p.box(278, 446, 322, 560, "#8a5a2c", 4)
    p.box(236, 408, 364, 432, "#4a4038", 5)
    lettering(p, 300, 421, "ԱՆՏԱՌ", 18, "#f3e3bd")
    p.hill(556, 10, "#38474a", 0.2, 1.4)
    for x, s in ((40, 3.0), (566, 3.2)):
        p.pine(x, 640, s, "#141d21")
    p.poly([(276, 560), (324, 560), (420, 700), (180, 700)], "#59686a")
    for y, a in ((470, 80), (540, 130), (600, 150), (660, 160)):
        def bank(q, y=y):
            for i in range(8):
                q.oval(i * 92 - 30 + (y % 11) * 6, y + 9 * math.sin(i * 1.7), 96, 24, "#dfe6e2")
        p.soft(bank, a, 11)
    p.person(300, 668, 0.86, "#2a2d36", "#22252d", "#1a1c22", "#1a1c22", arms=(6, 6))
    p.box(326, 560, 352, 586, "#1a1c22", 5)
    p.dot(100, 330, 46, "#c9b893")  # the clock that ticks and does not move
    p.dot(100, 330, 39, "#f4ecd6")
    for i in range(12):
        a = i * math.pi / 6
        p.dot(100 + 32 * math.cos(a), 330 + 32 * math.sin(a), 2.4, "#3a322a")
    p.line([(100, 330), (100, 302)], "#3a322a", 4)
    p.line([(100, 330), (100, 310)], "#3a322a", 6)


@scene("namak-antsanotin")
def _(p, rnd):
    p.sky("#a8d8e8", "#fff3d6", 0.7)
    p.dot(500, 96, 38, "#fff1b8")
    p.hill(430, 30, "#a9c98a", 0.3, 1.2)
    p.hill(520, 18, "#7fae62", 1.5, 1.3)
    for a, w in ((((292, 660), (300, 480), (292, 330)), 46), (((296, 440), (180, 330), (120, 260)), 22), (((298, 420), (420, 320), (486, 250)), 22), (((294, 360), (250, 240), (230, 160)), 18), (((296, 350), (350, 230), (372, 150)), 18)):
        p.line(a, "#6b4630", w)
    leaves = []  # a walnut tree whose leaves are letters
    for _ in range(70):
        a, r = rnd.uniform(0, 6.283), rnd.uniform(0.15, 1) ** 0.6
        leaves.append((300 + 238 * r * math.cos(a), 226 + 156 * r * math.sin(a)))
    for i, (x, y) in enumerate(sorted(leaves, key=lambda t: t[1])):
        if i % 3 == 0:
            p.soft(lambda q, x=x, y=y: q.dot(x, y, 34, "#5c9a4f"), 170, 3)
    for x, y in leaves:
        envelope(p, x, y, rnd.uniform(0.38, 0.54), rnd.uniform(-34, 34), rnd.choice(["#fffaf0", "#fdeecb", "#f6dfe0", "#e3eef6"]), "#c9b48c", rnd.choice([None, None, "#d1495b"]))
    for x, y, t in ((86, 470, 24), (520, 430, -20), (452, 520, 12)):
        envelope(p, x, y, 0.5, t, "#fffaf0", "#c9b48c")
    p.box(150, 590, 450, 610, "#8a5a36", 5)  # two old friends on one bench
    for x in (176, 424):
        p.box(x - 7, 606, x + 7, 672, "#6b4630")
    p.person(236, 676, 1.0, "#e0ac86", "#7d8f69", "#4a4e69", "#e4e4ea", arms=(4, 50))
    for x in (227, 246):
        p.oval(x, 500, 8, 7, "#2b2b35")
    p.line([(222, 498), (252, 498)], "#2b2b35", 2.4)
    p.person(352, 676, 0.94, "#d9a27e", "#b5835a", "#5b4b3a", "#f3f1ec", arms=(50, 4))
    p.pie(352, 504, 30, 22, 180, 360, "#fffaf0")
    p.box(316, 500, 388, 508, "#fffaf0", 4)
    p.person(520, 682, 1.12, "#f1c9a5", "#d1495b", "#33415c", "#3b2416", long_hair=True, arms=(56, 8))
    envelope(p, 462, 546, 0.5, -10, "#fffaf0", "#c9b48c", "#d1495b")


@scene("karandzavi-kartezy")
def _(p, rnd):
    p.box(0, 0, W, H, "#1e1620")
    for i, c in enumerate(("#2c2029", "#3b2a31", "#4d363a", "#634542")):
        k = i * 38
        pts = [(30 + k + 14 * math.sin(a * 5 + i) + (270 - k) * (1 + math.cos(a)), 350 + (330 - k * 0.8) * math.sin(a)) for a in [j * 6.283 / 44 for j in range(44)]]
        p.poly(pts, c)
    p.glow(300, 420, 230, "#ffcf7a", 120)
    for x, h in ((150, 110), (210, 70), (404, 90), (456, 130), (330, 46)):  # stone teeth
        p.poly([(x - 20, 90 + abs(x - 300) * 0.25), (x + 20, 90 + abs(x - 300) * 0.25), (x + 2, 90 + abs(x - 300) * 0.25 + h)], "#3b2a31")
    p.box(0, 590, W, H, "#5a4238")
    p.soft(lambda q: q.poly([(108, 500), (430, 330), (470, 600), (330, 640)], "#fff0b8"), 110, 6)
    p.soft(lambda q: q.poly([(504, 486), (220, 340), (180, 590), (330, 640)], "#fff0b8"), 80, 6)
    for x, s, c in ((196, 0.62, "#8a5a40"), (262, 0.66, "#93614a"), (402, 0.64, "#8a5a40")):  # broken jars
        carafe(p, x, 592, s, c, "#5b3827")
        y = 592 - 176 * s
        p.poly([(x - 42 * s, y - 8), (x + 42 * s, y - 8), (x + 42 * s, y + 30 * s), (x + 14 * s, y + 62 * s), (x - 4 * s, y + 26 * s), (x - 26 * s, y + 56 * s), (x - 42 * s, y + 20 * s)], "#634542")
    carafe(p, 330, 610, 1.16, "#c9784a", "#7a4028")  # the eighth, still shut
    p.oval(330, 404, 40, 13, "#e6d3b0")
    p.dot(346, 466, 9, "#a85f38")
    bird(p, 330, 354, 0.5, "#e0a070", "#b8703f", "#7a4028", 1, 0)
    p.person(76, 684, 1.24, "#e8b890", "#e07a2f", "#3b3f58", "#2b1a14", arms=(6, 66))
    p.pie(76, 458, 33, 30, 180, 360, "#f2c14e")
    p.person(534, 684, 1.24, "#f1c9a5", "#2a9d8f", "#3b3f58", "#5b3216", long_hair=True, arms=(66, 6))
    p.pie(534, 458, 33, 30, 180, 360, "#e63946")
    for x in (76, 534):
        p.dot(x, 440, 7, "#fffbe0")
        p.glow(x, 440, 22, "#fffbe0", 220)
    p.dog(196, 690, 0.94, "#8d8f94", "#5b5d64")
    q = tilted(420, 648, -8)  # the leather map
    p.poly([q(-74, -34), q(-20, -40), q(30, -32), q(76, -38), q(70, 34), q(10, 40), q(-40, 32), q(-78, 38)], "#d9b27a")
    p.line([q(-56, 18), q(-26, -10), q(6, 8), q(34, -16), q(52, -6)], "#7a4028", 4)
    for a in (-1, 1):
        p.line([q(50 - 9 * a, -16), q(50 + 9 * a, 4)], "#c1272d", 5)


@scene("kaj-nazary")
def _(p, rnd):
    p.sky("#ffcf70", "#ffeec2", 0.7)
    p.glow(440, 190, 120, "#fff6d0", 200)
    p.dot(440, 190, 62, "#fff1b8")
    for i, (x, h) in enumerate(((60, 330), (160, 390), (270, 350), (390, 400), (500, 340))):  # the giants behind
        c = ("#c9824f", "#b8703f")[i % 2]
        p.box(x - 60, 560 - h + 70, x + 60, 600, c, 40)
        p.dot(x, 560 - h + 40, 44, c)
        for k in (-1, 1):
            p.dot(x + k * 15, 560 - h + 36, 6, "#fff1b8")
    p.hill(520, 24, "#8fae55", 0.5, 1.3)
    p.hill(620, 10, "#6f9142", 1.8, 1.2)
    beast(p, 250, 672, 1.5, "#8d8791", "#5d5863", "donkey", muzzle="#d9d3da")
    p.box(206, 442, 292, 478, "#c1272d", 12)
    # the hero, holding on
    p.box(214, 446, 246, 566, "#4a4e69", 13)
    p.box(208, 556, 256, 576, "#5b3216", 7)
    p.box(206, 334, 286, 462, "#2a9d8f", 26)
    p.box(206, 430, 286, 446, "#d9a441")
    p.line([(276, 356), (318, 388), (344, 366)], "#2a9d8f", 24)
    p.dot(346, 364, 14, "#e0ac86")
    p.dot(246, 296, 41, "#e0ac86")
    p.pie(246, 284, 46, 48, 180, 360, "#7a1f2b")
    p.box(198, 274, 294, 292, "#3b2416", 8)
    for k in (-1, 1):
        p.dot(248 + k * 15, 298, 7, "#ffffff")
        p.dot(250 + k * 15, 299, 3.4, INK)
        p.line([(250, 316), (250 + k * 26, 310)], "#3b2416", 8)
    p.oval(250, 328, 7, 5, "#7a3b2e")
    p.line([(346, 520), (346, 96)], "#6b4630", 9)  # the banner
    p.poly([(350, 100), (560, 116), (536, 164), (562, 214), (350, 226)], "#fffaf0")
    lettering(p, 442, 144, "ՄԻ ԶԱՐԿ՝", 26, "#c1272d")
    lettering(p, 442, 182, "ՀԱԶԱՐ", 30, "#c1272d")
    for x, y in ((128, 250), (176, 214), (320, 262), (150, 300), (190, 344), (100, 330), (306, 224)):  # and the flies
        p.oval(x, y, 7, 5, INK)
        for k in (-1, 1):
            p.oval(x + k * 6, y - 6, 6, 3.6, "#ffffff")
    p.line([(204, 476), (150, 560)], "#9aa3ab", 9)
    p.line([(196, 470), (218, 486)], "#5b3216", 8)


@scene("mi-katil-meghr")
def _(p, rnd):
    p.sky("#6b2d1a", "#f2a541", 0.9)
    for x, k, c in ((70, 1, "#3b1a18"), (530, -1, "#3b1a18")):  # two castles, two flags
        p.box(x - 84, 470, x + 84, 700, c)
        for i in range(5):
            p.box(x - 84 + i * 37, 450, x - 62 + i * 37, 474, c)
        p.box(x - 28, 360, x + 28, 480, c)
        p.poly([(x - 38, 364), (x, 300), (x + 38, 364)], c)
        p.line([(x, 304), (x, 246)], c, 5)
        p.poly([(x, 246), (x + k * 60, 260), (x, 278)], "#c1272d" if k > 0 else "#1f6f78")
        p.box(x - 9, 392, x + 9, 424, "#ffcf6b", 8)
        for wx in (-52, 52):
            p.box(x + wx - 9, 540, x + wx + 9, 576, "#ffcf6b", 8)
    q = tilted(300, 96, 0)
    p.poly([q(-120, -110), q(120, -110), q(96, 34), q(-96, 34)], "#b56a3c")  # the honey pot above
    p.box(180, 118, 420, 146, "#8f4f2a", 12)
    for i in range(7):
        p.dot(206 + i * 31, 64, 9, "#f2c14e")
    honey, light = "#ffb20f", "#ffe08a"
    p.box(206, 138, 394, 164, honey, 13)
    p.poly([(230, 156), (372, 156), (330, 196), (314, 268), (286, 268), (270, 196)], honey)
    p.glow(300, 420, 190, "#ffcf6b", 170)
    p.poly([(300, 236), (346, 330), (390, 410), (210, 410), (254, 330)], honey)  # one drop
    p.dot(300, 430, 102, honey)
    p.soft(lambda r: r.oval(258, 420, 22, 54, light), 210, 5)
    p.arc(300, 430, 84, 84, 20, 80, "#d98a00", 8)
    p.oval(352, 372, 16, 11, INK)  # the fly
    p.dot(368, 366, 8, INK)
    for k, a in ((-1, 12), (1, -4)):
        p.soft(lambda r, k=k, a=a: r.oval(344 + k * 9, 352 + a * 0.4, 9, 17, "#ffffff"), 210)
    p.box(0, 618, W, H, "#4a2418")
    p.oval(300, 640, 150, 22, "#d98a00")
    p.oval(300, 636, 138, 17, honey)
    big_cat(p, 158, 690, 0.5, "#d9d3cc", "#a59d94", "#8fd17a", "#ffffff")
    p.dog(430, 690, 0.86, "#c98a4b", "#7a4a24")


@scene("sasuntsi-davit")
def _(p, rnd):
    p.sky("#5a1a3c", "#ffb347", 0.75)
    p.glow(300, 300, 250, "#ffe08a", 200)
    p.dot(300, 300, 150, "#ffd166")
    for i in range(24):
        a = i * math.pi / 12
        p.soft(lambda q, a=a: q.poly([(300 + 160 * math.cos(a - 0.03), 300 + 160 * math.sin(a - 0.03)), (300 + 420 * math.cos(a - 0.07), 300 + 420 * math.sin(a - 0.07)),
                                     (300 + 420 * math.cos(a + 0.07), 300 + 420 * math.sin(a + 0.07)), (300 + 160 * math.cos(a + 0.03), 300 + 160 * math.sin(a + 0.03))], "#ffd98a"), 60, 3)
    p.peaks([(70, 420, 190), (250, 470, 200), (520, 400, 210)], 700, "#7a2f4a")
    p.poly([(0, 700), (0, 640), (110, 600), (210, 566), (420, 560), (500, 610), (600, 650), (600, 700)], "#3a1428")
    p.box(0, 690, W, H, "#3a1428")
    # the fiery horse of his father
    fire = "#e4572e"
    q = tilted(286, 520, -16, 1.42)
    def limb(pts, c, w):
        p.line([q(a, b) for a, b in pts], c, w)
    limb([(-74, -20), (-112, -8), (-140, 26)], "#ffb703", 24)
    limb([(-76, -14), (-108, 8), (-124, 44)], fire, 14)
    limb([(-54, 0), (-76, 36), (-62, 72)], "#7d1f1a", 22)
    limb([(-40, 6), (-46, 44), (-24, 76)], "#8f2a20", 24)
    limb([(52, 0), (92, 16), (100, 50)], "#7d1f1a", 20)
    limb([(44, 4), (74, 34), (62, 66)], "#8f2a20", 22)
    for x, y, r in ((-44, -10, 42), (-10, -8, 38), (24, -10, 38), (46, -14, 36)):
        p.dot(*q(x, y), r * 1.42, "#8f2a20")
    p.poly([q(30, -34), q(72, -104), q(104, -88), q(82, 4)], "#8f2a20")
    p.poly([q(68, -104), q(102, -116), q(152, -66), q(138, -48), q(94, -70)], "#8f2a20")
    p.poly([q(74, -108), q(76, -136), q(92, -112)], "#8f2a20")
    p.dot(*q(108, -92), 6, "#ffe08a")
    for i in range(6):
        a, b = 72 - i * 9, -106 + i * 15
        p.poly([q(a, b), q(a - 44, b - 16), q(a - 10, b + 18)], ("#ffb703", fire)[i % 2])
    # David in his father's armour, the lightning sword lifted
    p.box(262, 420, 296, 548, "#33415c", 14)
    p.box(256, 536, 308, 558, INK, 7)
    p.box(236, 288, 326, 432, "#d9a441", 26)
    for r in range(5):
        for k in range(4):
            p.arc(250 + k * 21, 318 + r * 22, 11, 9, 0, 180, "#a87420", 3)
    p.box(234, 402, 328, 420, "#c1272d")
    p.poly([(236, 300), (184, 330), (140, 440), (210, 470), (244, 410)], "#c1272d")
    p.line([(316, 312), (360, 262), (372, 206)], "#d9a441", 26)
    p.dot(373, 200, 15, "#e0ac86")
    p.dot(282, 246, 38, "#e0ac86")
    p.pie(282, 236, 43, 44, 180, 360, "#2b1a14")
    p.box(240, 226, 262, 268, "#2b1a14", 9)
    p.line([(352, 190), (394, 206)], "#5b3216", 10)
    p.line([(376, 192), (404, 96)], "#ffffff", 13)
    p.line([(404, 96), (410, 70)], "#ffffff", 6)
    p.glow(396, 120, 46, "#ffffff", 170)
    p.line([(410, 74), (440, 50), (432, 34), (470, 6)], "#fffbe0", 6)


@scene("hin-hayots-legendner")
def _(p, rnd):
    p.sky("#0b1030", "#51407a", 0.75)
    p.stars(rnd, 170, 470)
    p.soft(lambda q: q.poly([(0, 60), (200, 0), (420, 0), (600, 300), (600, 420), (300, 130), (0, 240)], "#8f8ad0"), 46, 40)
    ararat(p, 620, "#2f2a56", "#cdd3ee", 250, 1.0)
    p.hill(616, 10, "#1d1a3a", 0.4, 1.5)
    p.box(0, 640, W, H, "#1d1a3a")
    # the archer Hayk, whom Armenians see in Orion
    pts = {
        "head": (292, 96), "neck": (288, 138), "l": (232, 160), "r": (344, 150), "elbow": (398, 170), "bow": (458, 158),
        "draw": (268, 196), "belt1": (268, 262), "belt2": (290, 256), "belt3": (312, 250), "knee1": (226, 330), "foot1": (212, 402),
        "knee2": (350, 326), "foot2": (376, 398),
    }
    lines = (("head", "neck"), ("neck", "l"), ("neck", "r"), ("r", "elbow"), ("elbow", "bow"), ("l", "draw"), ("draw", "r"), ("l", "belt1"), ("r", "belt3"),
             ("belt1", "belt2"), ("belt2", "belt3"), ("belt1", "knee1"), ("knee1", "foot1"), ("belt3", "knee2"), ("knee2", "foot2"))
    body = [pts[k] for k in ("neck", "l", "belt1", "knee1", "foot1")] + [(262, 404), (290, 320), (330, 404)] + [pts[k] for k in ("foot2", "knee2", "belt3", "r")]
    p.soft(lambda q: (q.poly(body, "#a9b8ff"), q.dot(292, 98, 30, "#a9b8ff"), q.line([pts["r"], pts["elbow"], pts["bow"]], "#a9b8ff", 26), q.line([pts["l"], pts["draw"], pts["r"]], "#a9b8ff", 22)), 60, 4)
    for a, b in lines:
        p.soft(lambda q, a=a, b=b: q.line([pts[a], pts[b]], "#cfd8ff", 2.4), 200)
    p.arc(404, 158, 76, 150, 285, 75, "#ffe08a", 5)
    top, bottom = (404 + 76 * math.cos(math.radians(285)), 158 + 150 * math.sin(math.radians(285))), (404 + 76 * math.cos(math.radians(75)), 158 + 150 * math.sin(math.radians(75)))
    p.line([top, (300, 170), bottom], "#ffe08a", 2)
    p.line([(296, 171), (536, 152)], "#ffe08a", 4)
    p.poly([(530, 140), (560, 150), (532, 166)], "#ffe08a")
    for k, (x, y) in pts.items():
        r = 7 if k in ("l", "r", "foot2", "head") else 5
        p.glow(x, y, r * 3.4, "#dfe6ff", 150)
        p.dot(x, y, r, "#ffffff")
    # a winged dog of the old belief, waiting on the hill
    p.dog(120, 664, 1.0, "#e6e2f5", "#a79fd0", "#ffe08a")
    p.poly([(98, 590), (26, 500), (56, 520), (54, 486), (84, 522), (92, 492), (122, 580)], "#cdc6ea")
    p.person(398, 672, 0.78, "#8f7a96", "#4a3f73", "#2a2450", "#241f45", skirt=True, long_hair=True, arms=(20, 60))
    p.poly([(380, 526), (378, 504), (389, 516), (398, 500), (407, 516), (418, 504), (416, 526)], "#ffe08a")


@scene("gikory")
def _(p, rnd):
    p.sky("#5f6f86", "#b9c2cc", 0.7)
    p.box(0, 60, W, 640, "#8a6a5c")
    for y in range(80, 640, 36):
        for x in range(-30 + (y // 36 % 2) * 34, W, 68):
            p.box(x, y, x + 64, y + 32, "#7d5e51", 3)
    p.box(30, 70, 570, 142, "#2f3b2f", 8)
    p.box(38, 78, 562, 134, "#3f5240", 6)
    lettering(p, 300, 107, "ԱՐՏԵՄ", 40, "#f2d49b")
    p.box(36, 176, 376, 560, "#5b3a24", 8)
    p.box(50, 190, 362, 548, "#ffe6ad")
    p.glow(206, 330, 130, "#fff4cf", 120)
    for x, h, c in ((62, 170, "#c1272d"), (104, 210, "#2a6f97"), (146, 150, "#e9a23b"), (268, 200, "#6a4c93"), (312, 160, "#2a9d8f")):
        p.box(x, 440 - h, x + 36, 440, c, 7)  # rolls of cloth
        for i in range(4):
            p.line([(x + 5, 440 - h + 26 + i * 34), (x + 31, 440 - h + 20 + i * 34)], "#ffffff", 2)
    p.box(50, 440, 362, 454, "#8a5a36")
    for x in (176, 232):  # the little red shoes
        p.box(x - 16, 392, x + 12, 432, "#d81e34", 9)
        p.box(x - 16, 414, x + 32, 440, "#d81e34", 12)
        for i in range(3):
            p.dot(x + 4, 398 + i * 11, 2.8, INK)
    p.box(200, 190, 212, 548, "#5b3a24")
    p.box(410, 176, 560, 640, "#5b3a24", 8)
    p.box(424, 192, 546, 640, "#7a4a2c")
    p.box(436, 206, 534, 380, "#ffe6ad", 4)
    p.dot(438, 440, 8, "#f2c14e")
    p.box(0, 620, W, H, "#dfe6ee")
    p.hill(626, 6, "#eef3f8", 0.4, 3)
    p.person(312, 690, 1.16, "#e8b890", "#6b5a48", "#4a4038", "#4a3626", arms=(4, 68))
    p.poly([(284, 512), (340, 512), (352, 606), (272, 606)], "#6b5a48")
    p.pie(312, 474, 34, 36, 180, 360, "#4a3626")
    p.box(274, 466, 350, 480, "#4a3626", 6)
    p.box(286, 508, 338, 522, "#9a5b4a", 6)
    p.snow(rnd, 210, 700)


@scene("anush")
def _(p, rnd):
    p.sky("#1f2a55", "#e8909c", 0.7)
    p.stars(rnd, 60, 220)
    for x, k in ((252, 1), (348, -1)):  # two stars that meet one night a year
        p.glow(x, 104, 40, "#ffffff", 170)
        p.poly([(x, 80), (x + 6, 98), (x + 24, 104), (x + 6, 110), (x, 128), (x - 6, 110), (x - 24, 104), (x - 6, 98)], "#fffbe6")
        p.soft(lambda q, x=x, k=k: q.poly([(x - k * 10, 100), (x - k * 200, 52), (x - k * 10, 110)], "#fff3c4"), 110, 3)
    p.poly([(0, 230), (90, 200), (150, 260), (196, 420), (214, 700), (0, 700)], "#5a4a72")
    p.poly([(600, 190), (520, 220), (452, 290), (410, 440), (392, 700), (600, 700)], "#4d3f66")
    p.poly([(0, 330), (80, 330), (120, 470), (150, 700), (0, 700)], "#453a5c")
    for x in (508, 534, 560):  # the three small fires on the rock
        p.glow(x, 206 - (x - 508) * 0.3, 18, "#ff9e45", 200)
        p.poly([(x - 7, 214 - (x - 508) * 0.3), (x, 190 - (x - 508) * 0.3), (x + 7, 214 - (x - 508) * 0.3)], "#ffd166")
    p.poly([(250, 300), (356, 300), (330, 420), (380, 540), (470, 700), (120, 700), (230, 540), (272, 420)], "#6fa8c9")
    for _ in range(46):
        y = rnd.uniform(320, 690)
        c = 302 + (y - 300) * 0.02
        half = 40 + max(0, y - 420) * 0.5
        x = rnd.uniform(c - half, c + half)
        p.soft(lambda q, x=x, y=y: q.line([(x, y), (x + rnd.uniform(-6, 6), y + rnd.uniform(16, 40))], "#ffffff", 3), 120)
    p.line([(470, 700), (462, 560), (430, 450), (404, 390)], "#3b2620", 24)  # the willow over the water
    for i in range(17):
        x0 = 330 + i * 14
        y0 = 372 + 22 * math.sin(i * 0.55) - (0 if i > 4 else (4 - i) * -10)
        ln = 120 + 50 * math.sin(i * 1.7) + 30
        pts = [(x0 + 7 * math.sin(j * 0.6 + i), y0 + j * ln / 9) for j in range(10)]
        p.line(pts, ("#5d8f5a", "#74a868")[i % 2], 7)
        for j in range(2, 10, 2):
            p.oval(pts[j][0] + 5, pts[j][1], 4, 9, "#8fbf7a")
    p.oval(420, 372, 104, 34, "#5d8f5a")
    p.poly([(0, 640), (150, 610), (250, 650), (270, 700), (0, 700)], "#3a4a3a")
    p.box(0, 694, W, H, "#2f3d33")
    p.person(150, 668, 1.36, "#f1c9a5", "#c1272d", "#8f1f33", "#2b1a14", long_hair=True, skirt=True, arms=(40, 44))
    p.box(118, 412, 182, 426, "#f2c14e", 6)
    for x, y, c in ((104, 520, "#ffffff"), (120, 506, "#ffd84d"), (134, 522, "#f28fb0"), (150, 508, "#ffffff"), (166, 522, "#ffd84d"), (182, 508, "#f28fb0"), (196, 520, "#ffffff")):
        p.dot(x, y, 10, c)
        p.dot(x, y, 4, "#b5651d")
    for x, y in ((250, 560), (300, 610), (336, 560), (290, 500), (352, 640)):
        p.dot(x, y, 7, "#f28fb0")
        p.dot(x, y, 3, "#ffffff")


@scene("metsapativ-muratskanner")
def _(p, rnd):
    p.sky("#f4b6a0", "#fff0cf", 0.6)
    p.dot(300, 170, 60, "#fff3c4")
    for x, s in ((120, 1.0), (470, 0.8)):  # domes over the harbour
        p.pie(x, 360, 78 * s, 74 * s, 180, 360, "#b58a9c")
        p.box(x - 86 * s, 356, x + 86 * s, 420, "#a87a90")
        for k in (-1, 1):
            p.box(x + k * 108 * s - 6 * s, 210 + 40 * (1 - s), x + k * 108 * s + 6 * s, 420, "#b58a9c")
            p.poly([(x + k * 108 * s - 9 * s, 214 + 40 * (1 - s)), (x + k * 108 * s, 176 + 40 * (1 - s)), (x + k * 108 * s + 9 * s, 214 + 40 * (1 - s))], "#8f6078")
    p.box(0, 412, W, 560, "#4f93a8")
    p.poly([(330, 440), (580, 440), (552, 486), (360, 486)], "#2b2b35")  # the steamer that brought him
    p.box(390, 408, 520, 442, "#f4ecd6", 5)
    p.box(436, 356, 466, 412, "#c1272d")
    for dx, dy, r in ((0, 0, 15), (22, -20, 20), (52, -34, 26)):
        p.soft(lambda q, dx=dx, dy=dy, r=r: q.dot(454 + dx, 340 + dy, r, "#ffffff"), 170, 3)
    p.box(0, 536, W, H, "#b98d6b")
    for x in range(0, W, 66):
        p.line([(x, 540), (x - 30, 700)], "#a47a59", 3)
    # the great man from Trebizond, in his fur
    p.person(300, 690, 1.72, "#e8b890", "#5b3a24", "#2b2b35", "#3b2416", arms=(2, 2))
    p.oval(300, 520, 104, 122, "#5b3a24")
    p.poly([(262, 414), (338, 414), (322, 620), (278, 620)], "#7d2230")
    for k in (-1, 1):
        for i in range(9):
            p.dot(300 + k * (38 - i * 1.6), 416 + i * 24, 16, "#c9a27a")
    p.arc(300, 500, 34, 26, 10, 170, "#ffd84d", 5)
    p.dot(332, 512, 13, "#ffd84d")
    p.pie(300, 384, 21, 14, 0, 180, "#3b2416")
    p.box(262, 278, 338, 350, "#b3202c", 7)
    p.oval(300, 280, 38, 9, "#8f1722")
    p.line([(300, 280), (346, 290), (350, 326)], INK, 4)
    for k in (-1, 1):
        p.dot(300 + k * 11, 372, 4, INK)
    # and everyone who only wants one gold coin
    hands = ((0, 330, 176, 372, "#3f5f7a"), (0, 470, 168, 470, "#6a4c93"), (0, 620, 176, 586, "#2f3b2f"),
             (600, 340, 424, 378, "#8a5a36"), (600, 480, 432, 476, "#2a6f6f"), (600, 616, 424, 588, "#a83b4f"))
    for x0, y0, x1, y1, c in hands:
        p.line([(x0, y0), (x1 + (x0 - x1) * 0.3, y1 + (y0 - y1) * 0.3)], c, 38)
        p.line([(x1 + (x0 - x1) * 0.32, y1 + (y0 - y1) * 0.32), (x1 + (x0 - x1) * 0.25, y1 + (y0 - y1) * 0.25)], "#ffffff", 38)
        p.line([(x1 + (x0 - x1) * 0.24, y1 + (y0 - y1) * 0.24), (x1, y1)], "#e8b890", 24)
        k = 1 if x1 < 300 else -1
        for j in (-14, -4, 6):
            p.line([(x1, y1 + j * 0.5), (x1 + k * 24, y1 + j)], "#e8b890", 8)
        p.line([(x1 - k * 6, y1 - 6), (x1 + k * 8, y1 - 26)], "#e8b890", 8)
    for x, y in ((214, 330), (390, 320), (212, 432), (398, 430), (214, 552), (396, 552), (250, 246), (352, 236)):
        p.oval(x, y, 15, 15, "#d98a00")
        p.oval(x, y - 2, 13, 13, "#ffd84d")
        p.line([(x, y - 8), (x, y + 4)], "#d98a00", 3)


@scene("kaos")
def _(p, rnd):
    p.sky("#1a0d18", "#d9481f", 0.75)
    for x, y, r, a in ((420, 180, 150, 130), (300, 110, 130, 150), (180, 90, 120, 150), (520, 90, 120, 130), (60, 140, 110, 120)):
        p.soft(lambda q, x=x, y=y, r=r: q.dot(x, y, r, "#120a12"), a, 34)

    def derrick(x, base, h, w, c):
        top = w * 0.22
        for k in (-1, 1):
            p.line([(x + k * w, base), (x + k * top, base - h)], c, 9)
        n = 6
        for i in range(n):
            y0, y1 = base - h * i / n, base - h * (i + 1) / n
            w0, w1 = w + (top - w) * i / n, w + (top - w) * (i + 1) / n
            p.line([(x - w0, y0), (x + w1, y1)], c, 5)
            p.line([(x + w0, y0), (x - w1, y1)], c, 5)
            p.line([(x - w1, y1), (x + w1, y1)], c, 5)
        p.box(x - top - 8, base - h - 20, x + top + 8, base - h, c, 3)

    def flame(x, y, s):
        for c, k in (("#ff7a1a", 1.0), ("#ffb703", 0.66), ("#fff1b8", 0.34)):
            p.poly([(x - 40 * s * k, y), (x - 52 * s * k, y - 60 * s * k), (x - 22 * s * k, y - 96 * s * k), (x - 26 * s * k, y - 150 * s * k),
                    (x + 8 * s * k, y - 108 * s * k), (x + 24 * s * k, y - 190 * s * k), (x + 40 * s * k, y - 96 * s * k), (x + 54 * s * k, y - 50 * s * k), (x + 38 * s * k, y)], c)
    p.glow(420, 250, 210, "#ff8c2b", 200)
    for x, h, w in ((40, 210, 34), (110, 180, 30), (250, 200, 32), (560, 230, 36)):
        derrick(x, 560, h, w, "#3b1620")
    flame(412, 250, 1.15)
    derrick(412, 590, 340, 72, "#1c0d14")
    flame(116, 380, 0.5)
    p.box(0, 556, W, H, "#1c0d14")
    p.hill(560, 8, "#1c0d14", 0.5, 3)
    for x, y, rx in ((90, 610, 80), (500, 640, 90)):
        p.oval(x, y, rx, 12, "#0c0509")
        p.soft(lambda q, x=x, y=y, rx=rx: q.oval(x, y - 2, rx * 0.7, 5, "#ff8c2b"), 130, 3)
    p.person(196, 668, 1.24, "#d9a27e", "#2b2b3a", "#17151f", "#17121a", arms=(6, 8))
    p.person(292, 668, 1.18, "#d9a27e", "#6b2f3a", "#17151f", "#3b2416", arms=(8, 60))
    q = tilted(470, 640, -8)  # the will, with its seal
    p.poly([q(-92, -54), q(92, -54), q(92, 54), q(-92, 54)], "#f3e3bd")
    p.line([q(-92, -54), q(0, 16), q(92, -54)], "#c9ad78", 4)
    p.dot(*q(0, 12), 23, "#c1272d")
    p.dot(*q(0, 12), 16, "#8f1722")
    for _ in range(50):
        p.dot(rnd.uniform(180, 600), rnd.uniform(40, 540), rnd.uniform(1, 3), rnd.choice(["#ffb703", "#ff7a1a", "#ffe08a"]))


@scene("matyany-vor-lrum-er")
def _(p, rnd):
    p.sky("#101a2e", "#24405a")
    for i in range(5):  # shelves of the cellar
        y = 90 + i * 104
        for x0, x1 in ((0, 150), (450, 600)):
            p.box(x0, y + 74, x1, y + 84, "#4a3626")
            x = x0 + 6
            while x < x1 - 20:
                w = rnd.uniform(14, 26)
                h = rnd.uniform(46, 70)
                p.box(x, y + 74 - h, x + w, y + 74, rnd.choice(["#6b3a34", "#7a5a34", "#3f5a5a", "#54406b", "#5b4a3a"]), 3)
                p.box(x + 3, y + 84 - h, x + w - 3, y + 88 - h, "#d9b25a")
                x += w + 3
    p.glow(300, 420, 250, "#ffd98a", 150)
    letters = "ՀՌԻՓՍԻՄԵԱԲԳԴԵԶԷԸԹԺԻԼԽԾԿՁՂՃՄՅՆՇՈՉՊՋՍՎՏՐՓՔՕՖ"
    for i in range(44):  # the letters come back, one breath at a time
        t = i / 43
        a = i * 0.62
        x = 300 + (30 + 150 * t) * math.sin(a) + rnd.uniform(-12, 12)
        y = 520 - 460 * t + rnd.uniform(-10, 10)
        c = rnd.choice(["#ffe08a", "#fff6da", "#ff9a8a"])
        p.soft(lambda q, x=x, y=y, i=i, c=c, t=t: lettering(q, x, y, letters[i % len(letters)], int(38 - 18 * t), c), int(255 - 130 * t))
    p.box(0, 620, W, H, "#5b3a24")
    p.box(0, 610, W, 628, "#7a5236")
    p.poly([(96, 560), (300, 604), (300, 640), (88, 606)], "#6b2f1c")
    p.poly([(504, 560), (300, 604), (300, 640), (512, 606)], "#6b2f1c")
    for k in (-1, 1):  # old leaves, wavy from the river
        for j, c in ((10, "#c9ad78"), (5, "#dcc492"), (0, "#f3e3bd")):
            up = [(300 + k * i * 19.6, 580 - 62 * math.sin(min(1, i / 10) * 1.9) + 5 * math.sin(i * 1.4) + j) for i in range(11)]
            p.poly([*up, (300 + k * 204, 592 + j), (300, 616 + j)], c)
        for r in range(4):
            pts = [(300 + k * (26 + i * 19), 594 - 58 * math.sin(min(1, (26 + i * 19) / 196) * 1.9) + r * 13 + 2) for i in range(9)]
            p.line(pts, "#b3524f" if r == 0 else "#6b5a48", 2.6)
    p.line([(300, 584), (300, 636)], "#a8895a", 4)
    p.box(524, 560, 560, 616, "#d9a441", 6)  # the lamp, turned to the wall
    p.line([(542, 562), (550, 480), (520, 440)], "#d9a441", 8)
    p.poly([(498, 416), (546, 430), (560, 474), (486, 452)], "#e9c46a")
    p.glow(560, 440, 50, "#fff3c4", 190)


# A long title makes a tall box: these pictures are moved up, so it does not hide their feet.
LIFT = {
    "hy-mi-katil-meghr": 72,
    "hy-shunn-u-katun": 44,
    "hy-anhetatsats-tsirannery": 18,
    "hy-metsapativ-muratskanner": 14,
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
    # The letter և has no capital of its own: in this spelling its capitals are ԵՎ.
    title, author = (book[k].replace("և", "եվ") for k in ("title", "author"))
    french.german.title_box(img, title, author)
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
