// The vocabulary shelf («كتب للمعاني»): three German word books written for Uzywa, each about
// seventy pages, German words with their Arabic meanings. Checks the data, the texts the PDFs are
// built from, the PDFs and covers the site serves, and the migration built from the data.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import {
  BOOK_LEVELS,
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICONS,
  isSiteCover,
  searchText,
} from "./books.ts";
import { OWN_BOOK_SLUGS, ownBookSlug } from "./book-store.ts";
import {
  buildGermanVocabBooksSql,
  coverPathOf,
  DATA_FILE,
  DRIZZLE_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-german-vocab-books-sql.mjs";

type Entry = {
  slug: string;
  title: string;
  alt_title: string;
  author: string;
  year: number | null;
  pages: number;
  level: string;
  category: string;
  description: string;
  edition_note: string;
  how_to: string[];
};
const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as {
  categories: { key: string; name_ar: string; name_en: string; color: string; icon: string }[];
  books: Entry[];
};
const books = data.books;
const root = new URL("../../", import.meta.url);
const otherShelves = [
  "supabase/starter-books/books.json",
  "supabase/german-books/books.json",
  "supabase/german-medical-books/books.json",
].map(
  (p) =>
    JSON.parse(readFileSync(new URL(p, root), "utf8")) as {
      categories?: { name_ar: string; name_en: string }[];
      books: { slug: string; title: string; author: string }[];
    },
);
const ARABIC = /[؀-ۿ]/;

test("one shelf, «كتب للمعاني», with three books: daily life, work and dating", () => {
  assert.equal(data.categories.length, 1);
  const [c] = data.categories;
  assert.equal(c.name_ar, "كتب للمعاني");
  assert.ok(c.name_en.length >= 1 && c.name_en.length <= 60);
  assert.ok(CATEGORY_COLOR_KEYS.includes(c.color as never));
  assert.ok(CATEGORY_ICONS.includes(c.icon as never));
  for (const shelf of otherShelves)
    for (const other of shelf.categories ?? []) {
      assert.notEqual(
        searchText(other.name_ar),
        searchText(c.name_ar),
        "a new shelf, not an old one",
      );
      assert.notEqual(
        searchText(other.name_en),
        searchText(c.name_en),
        "a new shelf, not an old one",
      );
    }
  assert.deepEqual(
    books.map((b) => b.slug),
    ["de-woerter-alltag", "de-woerter-arbeit", "de-woerter-kennenlernen"],
  );
  assert.equal(new Set(books.map((b) => searchText(b.title))).size, books.length, "titles differ");
  for (const b of books) {
    assert.equal(b.category, c.key, b.slug);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    assert.ok(ARABIC.test(b.alt_title), `${b.slug}: the alt title is Arabic`);
    assert.equal(b.author, "Uzywa", b.slug);
    assert.ok(BOOK_LEVELS.includes(b.level as never), `${b.slug}: a CEFR level`);
    assert.ok(
      b.description.length >= 120 && b.description.length <= 1200,
      `${b.slug}: description length ${b.description.length}`,
    );
    assert.ok(b.pages >= 60 && b.pages <= 90, `${b.slug}: about seventy pages (${b.pages})`);
    assert.ok(b.how_to.length >= 3 && b.how_to.every((l) => ARABIC.test(l)), `${b.slug}: how to`);
    assert.ok(b.edition_note.length > 20, `${b.slug}: edition note`);
  }
});

test("each text is well formed: chapters of words with meaning and example, sentences, a dialogue", () => {
  for (const b of books) {
    const lines = readFileSync(
      new URL(`supabase/german-vocab-books/texts/${b.slug}.txt`, root),
      "utf8",
    )
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("//"));
    assert.ok(lines[0].startsWith("# "), `${b.slug}: starts with a chapter`);
    const terms = new Set<string>();
    let chapters = 0;
    let words = 0;
    const kinds = new Set<string>();
    const check = () => {
      if (chapters === 0) return;
      for (const k of ["W", "P", "D", "T"])
        assert.ok(kinds.has(k), `${b.slug} chapter ${chapters}: has ${k}`);
    };
    for (const line of lines) {
      const kind = line.slice(0, line.indexOf(" "));
      const parts = line
        .slice(kind.length + 1)
        .split("|")
        .map((p) => p.trim());
      assert.ok(
        parts.every((p) => p.length > 0),
        `${b.slug}: empty part in «${line}»`,
      );
      const want = { "#": 2, ">": 1, W: 4, P: 2, D: 2, T: 1 }[kind];
      assert.equal(parts.length, want, `${b.slug}: «${line}»`);
      if (kind === "#") {
        check();
        chapters += 1;
        kinds.clear();
        assert.ok(ARABIC.test(parts[1]), `${b.slug}: Arabic chapter title`);
        continue;
      }
      kinds.add(kind);
      if (kind === "W") {
        words += 1;
        assert.ok(!terms.has(parts[0]), `${b.slug}: «${parts[0]}» only once`);
        terms.add(parts[0]);
        assert.ok(
          ARABIC.test(parts[1]) && ARABIC.test(parts[3]),
          `${b.slug}: Arabic meaning of ${parts[0]}`,
        );
        assert.ok(
          !ARABIC.test(parts[0]) && !ARABIC.test(parts[2]),
          `${b.slug}: German side of ${parts[0]}`,
        );
      }
      if (kind === "P" || kind === "D")
        assert.ok(ARABIC.test(parts[1]), `${b.slug}: Arabic of «${parts[0]}»`);
      if (kind === "T") assert.ok(ARABIC.test(parts[0]), `${b.slug}: Arabic tip`);
    }
    check();
    assert.ok(chapters >= 15, `${b.slug}: ${chapters} chapters`);
    assert.ok(words >= 200, `${b.slug}: ${words} words`);
  }
});

test("no book clashes with the other shelves (same folder for files, same title rule)", () => {
  const slugs = new Set(otherShelves.flatMap((s) => s.books.map((b) => b.slug)));
  const keys = new Set(
    otherShelves.flatMap((s) => s.books.map((b) => searchText(`${b.title} ${b.author}`))),
  );
  for (const b of books) {
    assert.ok(!slugs.has(b.slug), b.slug);
    assert.ok(!keys.has(searchText(`${b.title} ${b.author}`)), b.slug);
  }
});

test("every book has its PDF inside the server, and no public copy", () => {
  assert.deepEqual([...OWN_BOOK_SLUGS].sort(), books.map((b) => b.slug).sort());
  for (const b of books) {
    const path = filePathOf(b.slug);
    assert.equal(ownBookSlug(path), b.slug, `${b.slug}: ${path} is one of our own books`);
    assert.ok(!existsSync(new URL(`public${path}`, root)), `${b.slug}: not a public file`);
    const file = new URL(`src/server-files/own-books/${b.slug}.pdf`, root);
    assert.ok(existsSync(file), `${b.slug}: its file exists`);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", b.slug);
    const pages = bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
    assert.equal(pages, b.pages, `${b.slug}: books.json has the PDF's page count`);
    const size = statSync(file).size;
    assert.ok(size > 20_000 && size < 4 * 1024 * 1024, `${b.slug}: ${size} bytes`);
  }
});

test("every book has a real WebP cover the page can show", () => {
  for (const b of books) {
    const path = coverPathOf(b.slug);
    assert.ok(isSiteCover(path), `${b.slug}: ${path} is a site cover`);
    const file = new URL(`public${path}`, root);
    assert.ok(existsSync(file), `${b.slug}: ${path} exists`);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 4).toString(), "RIFF", `${b.slug}: a RIFF container`);
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP", `${b.slug}: WebP`);
    assert.ok(statSync(file).size <= 200 * 1024, `${b.slug}: a light cover`);
  }
});

test("the migration is the one the data builds (run scripts/build-german-vocab-books-sql.mjs)", () => {
  const sql = buildGermanVocabBooksSql(data);
  assert.equal(readFileSync(MIGRATION_FILE, "utf8"), sql);
  assert.equal(readFileSync(DRIZZLE_FILE, "utf8"), sql, "the drizzle copy is the same");
  const journal = JSON.parse(
    readFileSync(new URL("drizzle/migrations/meta/_journal.json", root), "utf8"),
  ) as { entries: { tag: string }[] };
  assert.ok(journal.entries.some((e) => e.tag === "0054_books_german_vocab"));
});

test("the migration only adds books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'de',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
