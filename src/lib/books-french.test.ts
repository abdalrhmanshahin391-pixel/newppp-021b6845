// The French shelf (30 graded story books, A1 to B2): the data, the texts, the PDFs and covers the
// site serves, and the migration built from it.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import {
  BOOK_LEVELS,
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICONS,
  isSiteCover,
  searchText,
} from "./books.ts";
import { isSiteBookFile } from "./starter-book-files.ts";
import {
  buildFrenchBooksSql,
  coverPathOf,
  DATA_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-french-books-sql.mjs";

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
};
type Shelf = {
  categories: { key: string; name_ar: string; name_en: string; color: string; icon: string }[];
  books: Entry[];
};
const root = new URL("../../", import.meta.url);
const read = (path: string) => JSON.parse(readFileSync(new URL(path, root), "utf8")) as Shelf;
const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as Shelf;
const books = data.books;
const textOf = (slug: string) =>
  readFileSync(new URL(`supabase/french-books/texts/${slug}.md`, root), "utf8");
const wordsOf = (text: string) => text.replace(/^#.*$/gm, "").match(/\p{L}+/gu) ?? [];

test("thirty French books, each with what the page needs", () => {
  assert.equal(books.length, 30);
  const keys = new Set(data.categories.map((c) => c.key));
  assert.equal(new Set(books.map((b) => b.slug)).size, 30, "slugs are unique");
  assert.equal(new Set(books.map((b) => searchText(`${b.title} ${b.author}`))).size, 30);
  for (const b of books) {
    assert.ok(keys.has(b.category), `${b.slug}: a known category`);
    assert.ok(/^fr-[a-z0-9-]+$/.test(b.slug), `${b.slug}: a plain slug starting fr-`);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    // A learner types ' on a keyboard, and the search only treats that one as a space everywhere.
    assert.ok(!/\u2019/.test(b.title + b.author), `${b.slug}: a plain apostrophe in the names`);
    assert.ok(b.author.length >= 1 && b.author.length <= 160, `${b.slug}: author length`);
    assert.match(b.alt_title, /[\u0600-\u06FF]/, `${b.slug}: an Arabic title`);
    assert.ok(BOOK_LEVELS.includes(b.level as never), `${b.slug}: a CEFR level`);
    assert.ok(
      b.description.length >= 120 && b.description.length <= 1200,
      `${b.slug}: description length ${b.description.length}`,
    );
    assert.ok(b.edition_note.length >= 40, `${b.slug}: a note about the edition`);
    assert.ok(b.pages >= 9 && b.pages <= 40, `${b.slug}: ${b.pages} pages`);
    assert.ok(b.year === null || (b.year >= 1600 && b.year <= 2026), `${b.slug}: year`);
  }
  for (const c of data.categories) {
    assert.ok(CATEGORY_COLOR_KEYS.includes(c.color as never), `${c.key}: colour`);
    assert.ok(CATEGORY_ICONS.includes(c.icon as never), `${c.key}: icon`);
    assert.ok(
      books.some((b) => b.category === c.key),
      `${c.key}: has books`,
    );
  }
});

test("the categories are the German shelf's own, so no new shelf is made", () => {
  assert.deepEqual(data.categories, read("supabase/german-books/books.json").categories);
});

test("no slug is shared with the other shelves, whose files sit in the same folder", () => {
  const taken = new Set(
    ["starter-books", "german-books", "german-medical-books", "german-vocab-books"].flatMap((s) =>
      read(`supabase/${s}/books.json`).books.map((b) => b.slug),
    ),
  );
  for (const b of books) assert.ok(!taken.has(b.slug), b.slug);
});

test("the levels follow the French course, with most books for beginners", () => {
  const at = (level: string) => books.filter((b) => b.level === level).length;
  assert.deepEqual([at("A1"), at("A2"), at("B1"), at("B2")], [8, 9, 8, 5]);
});

test("a retelling names whose tale it is, and an old one is out of copyright", () => {
  for (const b of books) {
    if (b.author === "Uzywa") {
      assert.equal(b.year, 2026, b.slug);
      assert.match(b.edition_note, /histoire originale/, b.slug);
    } else {
      assert.match(b.author, /^d'après /, b.slug);
      assert.ok(b.year === null || b.year < 1890, `${b.slug}: ${b.year}`);
      assert.match(b.edition_note, /domaine public/, b.slug);
      assert.match(b.description, /ملك عام/, b.slug);
    }
  }
});

test("every text is a whole story in chapters, clean, and longer as the level rises", () => {
  const files = readdirSync(new URL("supabase/french-books/texts/", root)).sort();
  assert.deepEqual(files, books.map((b) => `${b.slug}.md`).sort());
  const range: Record<string, [number, number]> = {
    A1: [650, 900],
    A2: [950, 1700],
    B1: [1200, 2200],
    B2: [1600, 2700],
  };
  const sentence: Record<string, number[]> = {};
  for (const b of books) {
    const text = textOf(b.slug);
    const words = wordsOf(text).length;
    const [least, most] = range[b.level];
    assert.ok(words >= least && words <= most, `${b.slug}: ${words} words at ${b.level}`);
    const chapters = text.split(/^# /m).slice(1);
    assert.ok(chapters.length >= 2, `${b.slug}: chapters`);
    for (const c of chapters) assert.ok(wordsOf(c).length > 20, `${b.slug}: no empty chapter`);
    assert.equal(
      text.split("«").length,
      text.split("»").length,
      `${b.slug}: every « has its »`,
    );
    // The typography (’ and the spaces that do not break) is set by the PDF script.
    const slip = /["“”\u2019\u00a0—–]| {2}|\w[!?;:](?=\s|$)/;
    assert.doesNotMatch(text, slip, `${b.slug}: typing`);
    const lines = text.replace(/^#.*$/gm, "").split(/[.!?]+/);
    (sentence[b.level] ??= []).push(words / lines.filter((l) => /\p{L}/u.test(l)).length);
  }
  const mean = (level: string) =>
    sentence[level].reduce((sum, n) => sum + n, 0) / sentence[level].length;
  assert.ok(mean("A1") < mean("A2") && mean("A2") < mean("B1") && mean("B1") < mean("B2"));
  assert.ok(mean("A1") < 7.5, "an A1 sentence is short");
});

test("every book has its PDF in the site, opened as it is", () => {
  let total = 0;
  for (const b of books) {
    const path = filePathOf(b.slug);
    assert.ok(isSiteBookFile(path), `${b.slug}: ${path} is a site file`);
    const file = new URL(`public${path}`, root);
    assert.ok(existsSync(file), `${b.slug}: ${path} exists`);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", b.slug);
    const pages = bytes.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length;
    assert.equal(pages, b.pages, `${b.slug}: the page count is the file's`);
    const size = statSync(file).size;
    assert.ok(size > 20_000 && size < 1024 * 1024, `${b.slug}: ${size} bytes`);
    total += size;
  }
  assert.ok(total < 6 * 1024 * 1024, "the shelf stays light");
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

test("the migration is the one the data builds (run scripts/build-french-books-sql.mjs)", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8");
  assert.equal(sql, buildFrenchBooksSql(data));
  assert.equal(
    readFileSync(new URL("drizzle/migrations/0065_books_french_library.sql", root), "utf8"),
    sql,
    "the drizzle copy is the same file",
  );
});

test("the migration only adds French books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'fr',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
