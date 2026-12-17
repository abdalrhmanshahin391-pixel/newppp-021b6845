"""Builds the German medical shelf's PDFs from German Wikibooks (de.wikibooks.org).

Every book in supabase/german-medical-books/books.json names its Wikibooks book ("wikibook").
For each one this script reads the book's main page, follows its chapter links in the order the
book gives them (pages named "<Book>/<Chapter>" or "<Book>: <Chapter>", one level deeper as well),
takes each chapter's rendered text from the Wikibooks API, removes what does not belong in a
printed reader (pictures, navigation bars, edit links, maintenance boxes, footnote marks, links)
and prints one A5 PDF per book with Chrome: a title page, a page on the source and licence, a
linked table of contents, the chapters, and the list of every chapter with the exact version used.

Output:
  public/starter-books/<slug>.pdf                     the book, opened by the site as it is
  supabase/german-medical-books/manifest.json         per book: chapters, versions, pages, size
  books.json "pages" is updated to the PDF's page count.

Wikibooks texts are under CC BY-SA 4.0; each PDF says so, links the source and every chapter's
version history (the list of authors), says what was changed, and is itself under CC BY-SA 4.0.

Runs in GitHub Actions (.github/workflows/german-medical-books-build.yml), which can reach
Wikibooks. Needs: requests, beautifulsoup4, lxml, playwright, pypdf, and Google Chrome.
Run from the repository root:  python3 scripts/german-medical-books/build_from_wikibooks.py [slug ...]
In CI the books are split over parallel jobs: --shard K/N builds every N-th book starting at K and
writes its results to manifest.shard-K.json; --merge folds those files into manifest.json and the
page counts into books.json.
"""

import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

import requests
from bs4 import BeautifulSoup, Comment

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "supabase" / "german-medical-books" / "books.json"
MANIFEST = ROOT / "supabase" / "german-medical-books" / "manifest.json"
OUT = ROOT / "public" / "starter-books"

API = "https://de.wikibooks.org/w/api.php"
WIKI = "https://de.wikibooks.org/wiki/"
HEADERS = {"User-Agent": "OpenTextbookPdfBuilder/1.0 (GitHub Actions; one request at a time)"}
MAX_PAGES_PER_BOOK = 220
MIN_TEXT_CHARS = 120  # a chapter with less text than this (after cleaning) is left out

SESSION = requests.Session()
SESSION.headers.update(HEADERS)


def api(params):
    params = {**params, "format": "json", "formatversion": "2", "maxlag": "5"}
    for attempt in range(8):
        try:
            r = SESSION.get(API, params=params, timeout=60)
        except requests.RequestException:
            time.sleep(5 * (attempt + 1))
            continue
        if r.status_code == 429 or r.status_code >= 500:
            time.sleep(int(r.headers.get("Retry-After", "0") or 0) or 10 * (attempt + 1))
            continue
        data = r.json()
        if data.get("error", {}).get("code") == "maxlag":
            time.sleep(10)
            continue
        time.sleep(0.4)
        return data
    raise RuntimeError(f"Wikibooks API kept failing for {params}")


def parse(title):
    data = api(
        {
            "action": "parse",
            "page": title,
            "prop": "text|revid|displaytitle",
            "redirects": "1",
            "disableeditsection": "1",
            "disablelimitreport": "1",
        }
    )
    if "error" in data:
        return None
    p = data["parse"]
    return {"title": p["title"], "revid": p["revid"], "html": p["text"]}


def title_of(href):
    if not href or not href.startswith("/wiki/"):
        return None
    t = urllib.parse.unquote(href[len("/wiki/"):].split("#")[0]).replace("_", " ")
    if ":" in t.split("/")[0] and not t.split(":")[0].strip() == "":
        ns = t.split(":", 1)[0]
        if ns in {"Datei", "File", "Bild", "Kategorie", "Vorlage", "Hilfe", "Wikibooks", "Spezial",
                  "Benutzer", "Diskussion", "Regal", "Portal", "Media", "Medium"}:
            return None
    return t


def chapter_links(html_text, book):
    soup = BeautifulSoup(html_text, "lxml")
    out = []
    for a in soup.find_all("a", href=True):
        t = title_of(a["href"])
        if not t or t == book:
            continue
        if t.startswith(book + "/") or t.startswith(book + ": ") or t.startswith(book + ":"):
            if t not in out:
                out.append(t)
    return out


SKIP_WORDS = ("Druckversion", "Autoren", "Vorlage", "Inhaltsverzeichnis", "Navigation",
              "Bilder", "Literatur", "Weblinks", "Lizenz", "Impressum", "Mitmachen", "Neuigkeiten",
              "Aktuelles", "Diskussion")


def skip_title(t):
    rest = t.split("/", 1)[-1] if "/" in t else t.split(":", 1)[-1]
    return any(w.lower() in rest.lower() for w in SKIP_WORDS)


def collect(book):
    main = parse(book)
    if not main:
        raise RuntimeError(f"{book}: no such page")
    book = main["title"]
    order = []
    seen = set()
    links = chapter_links(main["html"], book)
    # a book whose main page only points to a table-of-contents page: read the chapters there
    for t in [t for t in links if "inhalt" in t.lower()][:2]:
        toc = parse(t)
        if toc:
            links += [x for x in chapter_links(toc["html"], book) if x not in links]
    first = [t for t in links if not skip_title(t)]
    pages = {}
    for t in first:
        if len(order) >= MAX_PAGES_PER_BOOK:
            break
        if t in seen:
            continue
        seen.add(t)
        p = parse(t)
        if not p or p["title"] in pages:
            continue
        pages[p["title"]] = p
        order.append(p["title"])
        # one level deeper: sub-chapters this chapter links to, right after it
        for sub in chapter_links(p["html"], book):
            if sub in seen or sub in first or skip_title(sub) or len(order) >= MAX_PAGES_PER_BOOK:
                continue
            if not (sub.startswith(p["title"] + "/") or sub.startswith(p["title"] + ":")):
                continue
            seen.add(sub)
            q = parse(sub)
            if q and q["title"] not in pages:
                pages[q["title"]] = q
                order.append(q["title"])
    if not order:  # a book on one page
        pages[book] = main
        order = [book]
    return main, [pages[t] for t in order]


DROP_SELECTORS = [
    "img", "figure", "picture", "video", "audio", "map", "style", "script", "link", "meta",
    ".thumb", ".gallery", ".mw-editsection", ".navbox", ".noprint", ".metadata", ".ambox",
    ".toc", "#toc", ".mw-empty-elt", "sup.reference", ".mw-references-wrap", "ol.references",
    ".printfooter", ".catlinks", ".mw-kartographer-maplink", ".plainlinks.nourlexpansion",
    "table.navigation", "div.navigation", ".hatnote", ".sisterproject", ".mw-cite-backlink",
    ".wikibooks-navigation", ".BuchNavigation", ".subpages", ".navigation-not-searchable", "[role=navigation]",
    "[typeof~='mw:File']", "[typeof~='mw:File/Thumb']", "[typeof~='mw:File/Frame']",
]


BOOK_TITLE = []  # the current book's title, set per book
NAV_NAMES = []  # the current book's chapter names, set per book
REMOVED = []  # what the menu cleanup took out, printed per book so a person can check it
NAV_SEP = re.compile(r"\s(?:-|–|·|•|\|)\s")


def is_nav_text(text):
    if not text:
        return False
    if text.startswith(("Buch-Navigation", "Zurück zur Übersicht")) and len(text) < 5000:
        return True
    if text.startswith("Haben Ihnen die Informationen") and len(text) < 600:
        return True
    # "< Buch | Kapitel" path line (not a value like "< 35" in a table)
    if BOOK_TITLE and text.startswith("< " + BOOK_TITLE[0]) and len(text) < 200:
        return True
    # a list made of this book's own chapter names (the menu many books repeat on every page)
    hits = [n for n in NAV_NAMES if n in text]
    if len(hits) >= max(6, len(NAV_NAMES) // 2) and len(text) < 1.8 * sum(map(len, hits)) + 200:
        return True
    if text.startswith("Haftungsausschluss und allgemeiner Hinweis") and len(text) < 1500:
        return True
    if len(text) > 1500:
        return False
    parts = [x.strip() for x in NAV_SEP.split(text) if x.strip()]
    if len(parts) < 5:
        return False
    # "Hauptseite - Einleitung - Anatomie - ..." : a menu of the book's chapters
    if parts[0].startswith(("Hauptseite", "Übersicht")) and sum(map(len, parts)) / len(parts) < 45:
        return True
    # "A · B · C · D ..." : a menu of letters
    short = sum(1 for x in parts if len(x) <= 2 or x.endswith((" A", " Z")))
    return short / len(parts) >= 0.8


def clean(html_text, chapter_title):
    soup = BeautifulSoup(html_text, "lxml")
    root = soup.find(class_="mw-parser-output") or soup.body or soup
    for c in root.find_all(string=lambda s: isinstance(s, Comment)):
        c.extract()
    # maths: keep the formula's own text instead of its picture
    for m in root.select(".mwe-math-element"):
        ann = m.find("annotation")
        tex = ann.get_text() if ann else m.get_text(" ")
        m.replace_with(soup.new_string(f" {tex.strip()} "))
    for sel in DROP_SELECTORS:
        for el in root.select(sel):
            el.decompose()
    # navigation boxes written as tables of links (zurück / vor / hoch)
    for t in root.find_all(["table", "div"]):
        text = t.get_text(" ", strip=True)
        if not text:
            t.decompose()
            continue
        links = sum(len(a.get_text(strip=True)) for a in t.find_all("a"))
        low = text.lower()
        if len(text) < 300 and links / max(1, len(text)) > 0.6:
            t.decompose()
        elif len(text) < 200 and any(w in low for w in ("zurück", "weiter zu", "nächstes kapitel",
                                                         "inhaltsverzeichnis", "druckversion")):
            t.decompose()
    # chapter lists repeated on every page ("Hauptseite - Einleitung - ...", "Buch-Navigation",
    # "A · B · C ...") and the disclaimer box that every chapter repeats (the book has it once)
    # innermost first, so a box that only holds the list goes, not the page around it
    for el in reversed(root.find_all(["div", "table", "center", "p", "dl", "ul", "span"])):
        if el.decomposed:
            continue
        t = el.get_text(" ", strip=True)
        if is_nav_text(t):
            REMOVED.append(t[:70])
            el.decompose()
    for s in root.find_all(string=True):
        if s.strip() in ("Vorlage:Überarbeiten", "Vorlage:Unvollständig") or "[[image:" in s:
            s.extract()
    for a in root.find_all("a"):
        a.unwrap()
    for tag in root.find_all(True):
        for attr in list(tag.attrs):
            if attr not in ("colspan", "rowspan"):
                del tag.attrs[attr]
    for h in root.find_all(["h1", "h2", "h3", "h4", "h5", "h6"]):
        if not h.get_text(strip=True):
            h.decompose()
    # headings inside the chapter move down one step (the chapter title is the h1)
    for level in (5, 4, 3, 2, 1):
        for h in root.find_all(f"h{level}"):
            h.name = f"h{min(6, level + 1)}"
    body = "".join(str(c) for c in root.contents).strip()
    text = BeautifulSoup(body, "lxml").get_text(" ", strip=True)
    return body, len(text)


CSS = """
@page { size: A5; margin: 16mm 14mm 18mm 14mm; }
html { font-family: 'Liberation Serif', 'DejaVu Serif', serif; font-size: 10.5pt; color: #111; }
body { margin: 0; line-height: 1.42; hyphens: auto; -webkit-hyphens: auto; text-align: justify; }
h1, h2, h3, h4, h5, h6 { font-family: 'Liberation Sans', 'DejaVu Sans', sans-serif;
  text-align: left; hyphens: manual; break-after: avoid; line-height: 1.2; }
h1 { font-size: 17pt; margin: 0 0 10pt; break-before: page; }
h2 { font-size: 13pt; margin: 14pt 0 6pt; }
h3 { font-size: 11.5pt; margin: 12pt 0 5pt; }
h4, h5, h6 { font-size: 10.5pt; margin: 10pt 0 4pt; }
p { margin: 0 0 6pt; orphans: 2; widows: 2; }
ul, ol { margin: 0 0 6pt 0; padding-left: 16pt; }
li { margin: 0 0 2pt; }
dl { margin: 0 0 6pt; } dt { font-weight: bold; margin-top: 4pt; } dd { margin: 0 0 2pt 12pt; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 8pt; font-size: 8.6pt;
  text-align: left; hyphens: auto; break-inside: auto; }
th, td { border: 0.5pt solid #999; padding: 2pt 3pt; vertical-align: top; }
th { background: #eee; }
tr { break-inside: avoid; }
pre, code { font-family: 'Liberation Mono', 'DejaVu Sans Mono', monospace; font-size: 8.5pt;
  white-space: pre-wrap; }
blockquote { margin: 6pt 10pt; font-style: italic; }
.titlepage { height: 172mm; display: flex; flex-direction: column; justify-content: center;
  text-align: center; break-after: page; }
.titlepage .shelf { font-family: 'Liberation Sans', sans-serif; letter-spacing: 1.5pt;
  font-size: 8.5pt; text-transform: uppercase; color: #0f766e; }
.titlepage .t { font-family: 'Liberation Sans', sans-serif; font-size: 22pt; font-weight: bold;
  margin: 14pt 0 10pt; line-height: 1.15; }
.titlepage .a { font-size: 11pt; }
.titlepage .s { margin-top: 26pt; font-size: 9pt; color: #444; }
.about { font-size: 9pt; text-align: left; break-after: page; }
.about h1 { break-before: auto; }
.about p { margin-bottom: 7pt; }
.contents ol { list-style: none; padding: 0; }
.contents li { margin: 0 0 3pt; text-align: left; }
.contents a { color: #111; text-decoration: none; }
.versions { font-size: 7.6pt; text-align: left; }
.versions li { word-break: break-all; }
"""


def esc(s):
    return html.escape(s, quote=True)


def short(title, book):
    for sep in ("/", ": ", ":"):
        if title.startswith(book + sep):
            return title[len(book + sep):].replace("/", " – ").strip()
    return title


def compose(entry, book_title, chapters, today):
    url = WIKI + urllib.parse.quote(book_title.replace(" ", "_"))
    head = f"""<!doctype html><html lang="de"><head><meta charset="utf-8">
<title>{esc(entry['title'])}</title><style>{CSS}</style></head><body>"""
    title = f"""<section class="titlepage"><div class="shelf">Deutsch für die Medizin</div>
<div class="t">{esc(entry['title'])}</div><div class="a">aus Wikibooks, der freien Bibliothek</div>
<div class="s">Lizenz: CC BY-SA 4.0</div></section>"""
    about = f"""<section class="about"><h1>Über diese Ausgabe</h1>
<p><b>Quelle.</b> Dieser Text ist das Buch „{esc(book_title)}“ aus Wikibooks, der freien Bibliothek:
{esc(url)}. Abgerufen am {today}.</p>
<p><b>Autorinnen und Autoren.</b> Geschrieben von den Freiwilligen von Wikibooks. Wer an welchem
Kapitel mitgeschrieben hat, steht in der Versionsgeschichte des Kapitels; die genaue Version jedes
Kapitels steht am Ende dieses Buches.</p>
<p><b>Lizenz.</b> Der Text steht unter der Lizenz Creative Commons Namensnennung – Weitergabe unter
gleichen Bedingungen 4.0 International (CC BY-SA 4.0):
https://creativecommons.org/licenses/by-sa/4.0/deed.de. Dieses PDF steht unter derselben Lizenz und
darf unter ihren Bedingungen frei weitergegeben werden.</p>
<p><b>Änderungen.</b> Für die Bibliothek von Uzywa zum Lesen als PDF gesetzt. Bilder,
Navigationsleisten, Bearbeitungslinks, Wartungshinweise, Fußnotenverweise und Verlinkungen wurden
entfernt und die Überschriften neu gestuft; der Wortlaut des Textes ist sonst unverändert.
Kapitel mit sehr wenig Text wurden ausgelassen.</p>
<p><b>Hinweis.</b> Dieses Buch dient hier zum Lernen der deutschen medizinischen Fachsprache. Es
ersetzt keinen ärztlichen Rat, und Wikibooks übernimmt keine Gewähr für Richtigkeit und
Aktualität.</p></section>"""
    toc = ['<section class="contents about"><h1>Inhalt</h1><ol>']
    for i, ch in enumerate(chapters, 1):
        toc.append(f'<li><a href="#k{i}">{i}. {esc(ch["name"])}</a></li>')
    toc.append("</ol></section>")
    body = []
    for i, ch in enumerate(chapters, 1):
        body.append(f'<h1 id="k{i}">{esc(ch["name"])}</h1>\n{ch["html"]}')
    versions = ['<h1>Kapitel und Versionen</h1><ol class="versions">']
    for ch in chapters:
        v = "https://de.wikibooks.org/w/index.php?" + urllib.parse.urlencode(
            {"title": ch["title"].replace(" ", "_"), "oldid": ch["revid"]})
        hist = "https://de.wikibooks.org/w/index.php?" + urllib.parse.urlencode(
            {"title": ch["title"].replace(" ", "_"), "action": "history"})
        versions.append(f"<li>{esc(ch['title'])}: {esc(v)} (Autoren: {esc(hist)})</li>")
    versions.append("</ol>")
    return head + title + about + "".join(toc) + "\n".join(body) + "".join(versions) + "</body></html>"


FOOTER = ('<div style="width:100%;font-size:7.5pt;font-family:Liberation Sans,sans-serif;'
          'color:#666;text-align:center;"><span class="pageNumber"></span></div>')


def merge():
    data = json.loads(DATA.read_text(encoding="utf-8"))
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    for part in sorted(MANIFEST.parent.glob("manifest.shard-*.json")):
        manifest.update(json.loads(part.read_text(encoding="utf-8")))
        part.unlink()
    for entry in data["books"]:
        m = manifest.get(entry["slug"])
        if m and "pages" in m:
            entry["pages"] = m["pages"]
    slugs = {e["slug"] for e in data["books"]}
    manifest = {k: manifest[k] for k in sorted(manifest) if k in slugs}
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def set_info(pdf, book_title, today):
    """Title, authors, source and licence in the PDF's own document details."""
    from pypdf import PdfReader, PdfWriter

    writer = PdfWriter(clone_from=PdfReader(str(pdf)))
    url = WIKI + urllib.parse.quote(book_title.replace(" ", "_"))
    writer.add_metadata({
        "/Title": book_title,
        "/Author": "Wikibooks-Autorinnen und -Autoren",
        "/Subject": f"Aus Wikibooks ({url}), abgerufen am {today}. "
                    "Lizenz: CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).",
        "/Keywords": "Medizin; Deutsch; Wikibooks; CC BY-SA 4.0",
    })
    with open(pdf, "wb") as fh:
        writer.write(fh)


def main(only, shard=None):
    from playwright.sync_api import sync_playwright
    from pypdf import PdfReader

    data = json.loads(DATA.read_text(encoding="utf-8"))
    manifest = {}
    today = dt.date.today().isoformat()
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page()
        for i, entry in enumerate(data["books"]):
            if only and entry["slug"] not in only:
                continue
            if shard and i % shard[1] != shard[0]:
                continue
            slug = entry["slug"]
            try:
                main_page, raw = collect(entry["wikibook"])
            except Exception as e:  # report and go on with the next book
                print(f"!! {slug}: {e}", flush=True)
                manifest[slug] = {"error": str(e)}
                continue
            book_title = main_page["title"]
            chapters = []
            BOOK_TITLE[:] = [book_title]
            NAV_NAMES[:] = sorted({n for n in (short(p["title"], book_title) for p in raw)
                                   if len(n) >= 4})
            for p in raw:
                body, n = clean(p["html"], p["title"])
                if n < MIN_TEXT_CHARS:
                    continue
                if "Klicken Sie" in body and "Bearbeiten" in body:
                    continue  # a page that asks readers to edit the wiki, not book text
                chapters.append({"title": p["title"], "name": short(p["title"], book_title),
                                 "revid": p["revid"], "html": body, "chars": n})
            if REMOVED:
                seen_r = {}
                for r in REMOVED:
                    seen_r[r] = seen_r.get(r, 0) + 1
                print(f"   {slug}: removed {len(REMOVED)} menu boxes", flush=True)
                for r, n in list(seen_r.items())[:12]:
                    print(f"      {n}x {r}", flush=True)
                REMOVED.clear()
            if not chapters:
                print(f"!! {slug}: no chapter with text", flush=True)
                manifest[slug] = {"error": "no chapter with text"}
                continue
            doc = compose(entry, book_title, chapters, today)
            page.set_content(doc, wait_until="load")
            pdf = OUT / f"{slug}.pdf"
            page.pdf(path=str(pdf), format="A5", print_background=False,
                     display_header_footer=True, header_template="<span></span>",
                     footer_template=FOOTER, prefer_css_page_size=True,
                     outline=True, tagged=False)
            set_info(pdf, book_title, today)
            n_pages = len(PdfReader(str(pdf)).pages)
            entry["pages"] = n_pages
            chars = sum(c["chars"] for c in chapters)
            manifest[slug] = {
                "wikibook": book_title,
                "source": WIKI + urllib.parse.quote(book_title.replace(" ", "_")),
                "license": "CC BY-SA 4.0",
                "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
                "fetched": today,
                "pages": n_pages,
                "bytes": pdf.stat().st_size,
                "chars": chars,
                "chapters": [{"title": c["title"], "revid": c["revid"], "chars": c["chars"]}
                             for c in chapters],
            }
            print(f"ok {slug}: {len(chapters)} chapters, {chars} chars, {n_pages} pages, "
                  f"{pdf.stat().st_size // 1024} KB", flush=True)
        browser.close()
    k = shard[0] if shard else 0
    part = MANIFEST.parent / f"manifest.shard-{k}.json"
    part.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--merge"]:
        merge()
    else:
        shard = None
        if args[:1] == ["--shard"]:
            k, n = args[1].split("/")
            shard, args = (int(k), int(n)), args[2:]
        main(set(args), shard)
        if not shard:
            merge()
