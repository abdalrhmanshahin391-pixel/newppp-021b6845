"""Draws the German medical shelf's covers: public/book-covers/<slug>.webp, 600 x 900, in the layout
of the other covers (a picture filling the cover, a dark box near the foot with the title in white
capitals and the source under it). Each picture is a simple medical motif (a heart trace, a
molecule, cells, an eye, a helix, a cross, pills ...) drawn here from shapes on a night-coloured
ground, so every cover is original artwork with no outside source.

Run from the repository root:  python3 scripts/german-medical-books/build_covers.py
Needs Pillow with WebP support and the Liberation fonts. Uses the German shelf's helpers.
"""

import importlib.util
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-medical-books" / "books.json"
OUT = ROOT / "public" / "book-covers"

_spec = importlib.util.spec_from_file_location(
    "german_covers", ROOT / "scripts" / "german-books" / "build_covers.py")
gc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gc)
W, H, rgb = gc.W, gc.H, gc.rgb

# (top, bottom, motif colour, glow colour)
PALETTES = [
    ("#04252b", "#0d5c63", "#9ff3e6", "#2dd4bf"),
    ("#0b1a3a", "#1e3a8a", "#bfdbfe", "#60a5fa"),
    ("#2a0b1f", "#7a1f45", "#fecdd3", "#fb7185"),
    ("#121212", "#334155", "#e2e8f0", "#94a3b8"),
    ("#1a1033", "#4c1d95", "#ddd6fe", "#a78bfa"),
    ("#06241a", "#166534", "#bbf7d0", "#4ade80"),
    ("#2b1406", "#92400e", "#fde68a", "#fbbf24"),
    ("#04202e", "#075985", "#bae6fd", "#38bdf8"),
]


def layer():
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def paste(img, lay, blur=0):
    if blur:
        glow = lay.filter(ImageFilter.GaussianBlur(blur))
        img.alpha_composite(glow)
    img.alpha_composite(lay)


def m_ecg(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    y0 = 380
    pts = []
    x = 0
    while x < W:
        pts += [(x, y0), (x + 40, y0), (x + 52, y0 - 18), (x + 62, y0), (x + 78, y0),
                (x + 88, y0 + 30), (x + 100, y0 - 170), (x + 112, y0 + 60), (x + 124, y0),
                (x + 150, y0), (x + 170, y0 - 34), (x + 196, y0)]
        x += 200
    d.line(pts, fill=rgb(c) + (255,), width=6, joint="curve")
    paste(img, lay, 10)
    heart(img, c, 300, 590, 70, alpha=110)


def heart(img, c, cx, cy, s, alpha=255):
    lay = layer()
    d = ImageDraw.Draw(lay)
    pts = []
    for i in range(200):
        t = 2 * math.pi * i / 200
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 16, cy - y * s / 16))
    d.polygon(pts, fill=rgb(c) + (alpha,))
    paste(img, lay, 14)


def m_molecule(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    r = 62
    centers = [(220, 300), (220 + r * 1.732, 300), (220 + r * 0.866, 300 + r * 1.5),
               (220 + r * 2.598, 300 + r * 1.5), (220 - r * 0.866, 300 + r * 1.5)]
    for cx, cy in centers:
        pts = [(cx + r * math.cos(math.pi / 6 + k * math.pi / 3),
                cy + r * math.sin(math.pi / 6 + k * math.pi / 3)) for k in range(7)]
        d.line(pts, fill=rgb(c) + (235,), width=5)
        for p in pts[:6]:
            d.ellipse([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8], fill=rgb(g) + (255,))
    paste(img, lay, 9)


def m_cells(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for _ in range(11):
        x, y, r = rnd.uniform(60, 540), rnd.uniform(110, 600), rnd.uniform(34, 78)
        d.ellipse([x - r, y - r, x + r, y + r], outline=rgb(c) + (230,), width=4,
                  fill=rgb(g) + (40,))
        k = r * 0.32
        d.ellipse([x - k, y - k, x + k, y + k], fill=rgb(c) + (200,))
    paste(img, lay, 8)


def m_microbe(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for _ in range(8):  # rod-shaped bacteria with a tail
        x, y = rnd.uniform(90, 510), rnd.uniform(140, 580)
        a = rnd.uniform(0, math.pi)
        L, w = rnd.uniform(70, 110), 34
        rod = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        rd = ImageDraw.Draw(rod)
        rd.rounded_rectangle([300 - L / 2, 360 - w / 2, 300 + L / 2, 360 + w / 2], w / 2,
                             fill=rgb(c) + (230,), outline=rgb(g) + (255,), width=3)
        rd.line([(300 + L / 2, 360), (300 + L / 2 + 20, 350), (300 + L / 2 + 40, 370),
                 (300 + L / 2 + 60, 352)], fill=rgb(g) + (200,), width=3)
        rod = rod.rotate(math.degrees(a), center=(300, 360), translate=(x - 300, y - 360))
        lay.alpha_composite(rod)
    for _ in range(3):  # chains of round cocci
        x, y = rnd.uniform(100, 480), rnd.uniform(150, 560)
        for k in range(5):
            d.ellipse([x + k * 22 - 11, y + k * 6 - 11, x + k * 22 + 11, y + k * 6 + 11],
                      fill=rgb(g) + (230,))
    paste(img, lay, 7)


def m_helix(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for i in range(0, 600, 4):
        y = 90 + i
        t = i / 600 * 4 * math.pi
        x1, x2 = 300 + 120 * math.sin(t), 300 - 120 * math.sin(t)
        d.ellipse([x1 - 6, y - 6, x1 + 6, y + 6], fill=rgb(c) + (255,))
        d.ellipse([x2 - 6, y - 6, x2 + 6, y + 6], fill=rgb(g) + (255,))
        if i % 32 == 0:
            d.line([(x1, y), (x2, y)], fill=rgb(c) + (150,), width=3)
    paste(img, lay, 8)


def m_eye(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    cx, cy = 300, 360
    top = [(cx + 230 * math.cos(t), cy - 120 * math.sin(t)) for t in
           [k * math.pi / 60 for k in range(61)]]
    bot = [(cx + 230 * math.cos(t), cy + 120 * math.sin(t)) for t in
           [k * math.pi / 60 for k in range(61)]]
    d.line(top, fill=rgb(c) + (255,), width=7)
    d.line(bot, fill=rgb(c) + (255,), width=7)
    d.ellipse([cx - 96, cy - 96, cx + 96, cy + 96], fill=rgb(g) + (200,))
    d.ellipse([cx - 42, cy - 42, cx + 42, cy + 42], fill=(10, 10, 20, 255))
    d.ellipse([cx + 10, cy - 34, cx + 30, cy - 14], fill=(255, 255, 255, 230))
    paste(img, lay, 10)


def m_cross(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    cx, cy, a, b = 300, 360, 150, 52
    d.rounded_rectangle([cx - b, cy - a, cx + b, cy + a], 16, fill=rgb(c) + (245,))
    d.rounded_rectangle([cx - a, cy - b, cx + a, cy + b], 16, fill=rgb(c) + (245,))
    paste(img, lay, 18)


def m_pills(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for _ in range(8):
        x, y = rnd.uniform(90, 510), rnd.uniform(140, 590)
        a = rnd.uniform(0, math.pi)
        L = 86
        dx, dy = math.cos(a) * L / 2, math.sin(a) * L / 2
        d.line([(x - dx, y - dy), (x, y)], fill=rgb(c) + (245,), width=40)
        d.line([(x, y), (x + dx, y + dy)], fill=rgb(g) + (245,), width=40)
        for e, col in ((-1, c), (1, g)):
            d.ellipse([x + e * dx - 20, y + e * dy - 20, x + e * dx + 20, y + e * dy + 20],
                      fill=rgb(col) + (245,))
    paste(img, lay, 8)


def m_brain(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for k in range(70):
        a = rnd.uniform(0, 2 * math.pi)
        rr = rnd.uniform(0, 1) ** 0.5
        x, y = 300 + math.cos(a) * 190 * rr, 360 + math.sin(a) * 140 * rr
        r = rnd.uniform(16, 34)
        d.arc([x - r, y - r, x + r, y + r], rnd.uniform(0, 360), rnd.uniform(200, 520),
              fill=rgb(c) + (220,), width=4)
    nodes = [(rnd.uniform(120, 480), rnd.uniform(210, 510)) for _ in range(14)]
    for i, p in enumerate(nodes):
        for q in nodes[i + 1:i + 3]:
            d.line([p, q], fill=rgb(g) + (170,), width=2)
        d.ellipse([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6], fill=rgb(g) + (255,))
    paste(img, lay, 8)


def m_letters(img, c, g, rnd, text="Aa"):
    from PIL import ImageFont
    lay = layer()
    d = ImageDraw.Draw(lay)
    f = ImageFont.truetype("/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf", 250)
    d.text((300, 360), text, font=f, fill=rgb(c) + (245,), anchor="mm")
    paste(img, lay, 14)


def m_ribs(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    d.line([(300, 120), (300, 620)], fill=rgb(c) + (235,), width=14)
    for i in range(8):
        y = 170 + i * 52
        w = 170 - abs(i - 3) * 14
        for e in (-1, 1):
            d.arc([300 - w if e < 0 else 300 - 20, y - 30, 300 + 20 if e < 0 else 300 + w,
                   y + 60], 180 if e < 0 else 270, 270 if e < 0 else 360,
                  fill=rgb(c) + (220,), width=9)
    paste(img, lay, 12)


def m_lungs(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    d.line([(300, 140), (300, 300)], fill=rgb(c) + (240,), width=16)
    for e in (-1, 1):
        d.line([(300, 300), (300 + e * 70, 360)], fill=rgb(c) + (240,), width=12)
        d.ellipse([300 + e * 160 - 100, 250, 300 + e * 160 + 100, 600], outline=rgb(c) + (240,),
                  width=8, fill=rgb(g) + (60,))
        for k in range(6):
            a = math.pi / 2 + e * (0.3 + k * 0.25)
            d.line([(300 + e * 70, 360), (300 + e * 70 + math.cos(a) * -e * 90 * e,
                                          360 + math.sin(a) * 120)], fill=rgb(c) + (170,), width=4)
    paste(img, lay, 10)


def m_organ(img, c, g, rnd, kind="kidney"):
    lay = layer()
    d = ImageDraw.Draw(lay)
    if kind == "kidney":
        for e in (-1, 1):
            cx = 300 + e * 120
            d.ellipse([cx - 80, 230, cx + 80, 500], fill=rgb(c) + (235,))
            d.ellipse([cx - e * 40 - 34, 330, cx - e * 40 + 34, 400], fill=rgb(g) + (255,))
    else:  # liver
        d.polygon([(90, 300), (240, 230), (480, 250), (520, 320), (380, 470), (220, 520),
                   (120, 440)], fill=rgb(c) + (235,))
        d.line([(300, 245), (330, 500)], fill=rgb(g) + (200,), width=6)
    paste(img, lay, 12)


def m_ear(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for k, r in enumerate((210, 160, 110, 60)):
        d.arc([300 - r, 360 - r, 300 + r, 360 + r], 200, 520 - k * 30, fill=rgb(c) + (230,),
              width=8)
    for k in range(4):
        r = 250 + k * 40
        d.arc([300 - r, 360 - r, 300 + r, 360 + r], -40, 40, fill=rgb(g) + (150,), width=4)
    paste(img, lay, 10)


def m_question(img, c, g, rnd):
    m_letters(img, c, g, rnd, "?")


def m_baby(img, c, g, rnd):
    heart(img, c, 300, 340, 150)
    heart(img, g, 300, 330, 70)


def m_stethoscope(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    col = rgb(c) + (240,)
    d.arc([170, 110, 430, 470], 180, 360, fill=col, width=12)
    d.line([(170, 290), (170, 330)], fill=col, width=12)
    d.line([(430, 290), (430, 330)], fill=col, width=12)
    d.arc([170, 200, 430, 600], 0, 180, fill=col, width=12)
    d.line([(300, 600), (300, 640)], fill=col, width=12)
    d.ellipse([255, 600, 345, 690], fill=rgb(g) + (255,), outline=col, width=8)
    for x in (170, 430):
        d.ellipse([x - 16, 274, x + 16, 306], fill=col)
    paste(img, lay, 10)


def m_atom(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    for a in (0, 60, 120):
        e = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(e).ellipse([90, 300, 510, 420], outline=rgb(c) + (230,), width=6)
        lay.alpha_composite(e.rotate(a, center=(300, 360)))
    d.ellipse([272, 332, 328, 388], fill=rgb(g) + (255,))
    paste(img, lay, 10)


def m_microscope_grid(img, c, g, rnd):
    lay = layer()
    d = ImageDraw.Draw(lay)
    d.ellipse([90, 150, 510, 570], outline=rgb(c) + (240,), width=8)
    for _ in range(40):
        x, y = rnd.uniform(150, 450), rnd.uniform(210, 510)
        if (x - 300) ** 2 + (y - 360) ** 2 > 190 ** 2:
            continue
        r = rnd.uniform(10, 24)
        d.polygon([(x + r * math.cos(k * math.pi / 3 + 0.3), y + r * math.sin(k * math.pi / 3))
                   for k in range(6)], outline=rgb(g) + (220,), width=3)
    paste(img, lay, 8)


MOTIFS = {
    "wikijunior-medizin": m_stethoscope, "medizinisches-glossar": m_letters,
    "medizinische-abkuerzungen": lambda *a: m_letters(*a, text="Abk."),
    "anamnese-und-klinische-untersuchung": m_ecg, "erste-hilfe": m_cross,
    "erste-hilfe-im-gelaende": m_cross, "first-responder": m_cross,
    "der-medicus-ein-ratgeber-fuer-die-hausapotheke": m_pills, "babybuch": m_baby,
    "medizinische-fragensammlung": m_question, "pathologie": m_microscope_grid,
    "elementarwissen-medizinische-psychologie-und-medizinische-soziologie": m_brain,
    "biochemie-und-pathobiochemie": m_molecule,
    "physikalische-grundlagen-der-nuklearmedizin": m_atom, "neuroanatomie": m_brain,
    "topographische-anatomie": m_ribs, "histologie": m_microscope_grid,
    "medizinische-biologie": m_cells, "schilddruese": m_molecule,
    "medizinische-mikrobiologie": m_microbe, "klinische-humangenetik": m_helix,
    "pharmakologie-und-toxikologie": m_pills, "paediatrie": m_stethoscope,
    "positivliste-paediatrie": m_stethoscope, "augenheilkunde": m_eye, "hno-heilkunde": m_ear,
    "elektrokardiographie": m_ecg, "radioonkologie-port": m_atom, "dermatologie": m_cells,
    "chirurgie": m_cross, "differentialdiagnose": m_question, "innere-medizin": m_ecg,
    "intensivmedizin": m_ecg, "radiologie": m_ribs, "sonographie": m_ear,
    "medikamente-in-der-praeklinischen-notfallmedizin": m_pills, "labormedizin": m_molecule,
    "rechtsmedizin": m_microscope_grid, "lunge": m_lungs,
    "leber": lambda *a: m_organ(*a, kind="liver"), "niere": m_organ,
}


def title_box(img, title, source):
    """The dark box near the foot, like the other covers; every line fits the box."""
    from PIL import ImageFont
    d = ImageDraw.Draw(img)
    box_w = W - 44
    size = 48
    while True:
        font = ImageFont.truetype(gc.BOLD, size)
        lines = gc.wrap(d, title.upper(), font, box_w - 50)
        widest = max(d.textlength(line, font=font) for line in lines)
        if (len(lines) <= 3 and widest <= box_w - 40) or size <= 22:
            break
        size -= 2
    afont = ImageFont.truetype(gc.BOLD, 20)
    line_h = int(size * 1.08)
    box_h = 46 + line_h * len(lines) + 22 + 26
    top = H - 22 - box_h
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(overlay).rectangle([22, top, W - 22, H - 22], fill=(14, 18, 20, 222))
    img.alpha_composite(overlay)
    d = ImageDraw.Draw(img)
    y = top + 26
    for line in lines:
        d.text((W / 2, y), line, font=font, fill=(255, 255, 255), anchor="ma")
        y += line_h
    d.text((W / 2, y + 14), source.upper(), font=afont, fill=(170, 235, 226), anchor="ma")


def cover(book, index):
    key = book["slug"][len("de-med-"):]
    rnd = random.Random(book["slug"])
    top, bottom, c, g = PALETTES[index % len(PALETTES)]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    gc.sky(img, top, bottom)
    gc.stars(img, rnd, n=60, ymax=0.9)
    MOTIFS.get(key, m_cells)(img, c, g, rnd)
    img = gc.finish(img, rnd)
    title_box(img, book["title"], "Wikibooks")
    return img


def main():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    OUT.mkdir(parents=True, exist_ok=True)
    for i, book in enumerate(data["books"]):
        img = cover(book, i)
        img.convert("RGB").save(OUT / f"{book['slug']}.webp", "WEBP", quality=82, method=6)
        print(book["slug"])


if __name__ == "__main__":
    main()
