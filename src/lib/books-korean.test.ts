// The Korean shelf (30 graded story books, A1 to B2): the data, the texts, the PDFs and covers the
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
  buildKoreanBooksSql,
  coverPathOf,
  DATA_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-korean-books-sql.mjs";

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
  readFileSync(new URL(`supabase/korean-books/texts/${slug}.md`, root), "utf8");
const wordsOf = (text: string) => text.replace(/^#.*$/gm, "").match(/[\p{L}\p{N}]+/gu) ?? [];

test("thirty Korean books, each with what the page needs", () => {
  assert.equal(books.length, 30);
  const keys = new Set(data.categories.map((c) => c.key));
  assert.equal(new Set(books.map((b) => b.slug)).size, 30, "slugs are unique");
  assert.equal(new Set(books.map((b) => searchText(`${b.title} ${b.author}`))).size, 30);
  for (const b of books) {
    assert.ok(keys.has(b.category), `${b.slug}: a known category`);
    assert.ok(/^ko-[a-z0-9-]+$/.test(b.slug), `${b.slug}: a plain slug starting ko-`);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    assert.ok(b.author.length >= 1 && b.author.length <= 160, `${b.slug}: author length`);
    assert.match(b.title, /^[가-힣0-9 !]+$/, `${b.slug}: a title in Hangul`);
    assert.match(b.alt_title, /[\u0600-\u06FF]/, `${b.slug}: an Arabic title`);
    assert.ok(BOOK_LEVELS.includes(b.level as never), `${b.slug}: a CEFR level`);
    assert.ok(
      b.description.length >= 120 && b.description.length <= 1200,
      `${b.slug}: description length ${b.description.length}`,
    );
    assert.ok(b.edition_note.length >= 30, `${b.slug}: a note about the edition`);
    assert.ok(b.pages >= 9 && b.pages <= 40, `${b.slug}: ${b.pages} pages`);
    assert.ok(b.year === null || (b.year >= 1200 && b.year <= 2026), `${b.slug}: year`);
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
    [
      "starter-books",
      "german-books",
      "german-medical-books",
      "german-vocab-books",
      "french-books",
      "spanish-books",
      "armenian-books",
      "japanese-books",
    ].flatMap((s) => read(`supabase/${s}/books.json`).books.map((b) => b.slug)),
  );
  for (const b of books) assert.ok(!taken.has(b.slug), b.slug);
});

test("the levels follow the Korean course, with most books for beginners", () => {
  const at = (level: string) => books.filter((b) => b.level === level).length;
  assert.deepEqual([at("A1"), at("A2"), at("B1"), at("B2")], [8, 9, 8, 5]);
});

test("a retelling names whose tale it is, and an old one is out of copyright", () => {
  for (const b of books) {
    if (b.author === "Uzywa") {
      assert.equal(b.year, 2026, b.slug);
      assert.match(b.edition_note, /새로 쓴 이야기입니다/, b.slug);
    } else {
      assert.match(b.author, /(원작|옛이야기|옛이야기 모음)$/, b.slug);
      // Every author here died before 1945; the newest of these works is from 1936.
      assert.ok(b.year === null || b.year <= 1936, `${b.slug}: ${b.year}`);
      assert.match(b.edition_note, /저작권이 끝나/, b.slug);
      assert.match(b.description, /ملك عام/, b.slug);
    }
  }
});

test("every text is a whole story in chapters, clean, and longer as the level rises", () => {
  const files = readdirSync(new URL("supabase/korean-books/texts/", root)).sort();
  assert.deepEqual(files, books.map((b) => `${b.slug}.md`).sort());
  // Korean writes «the», «in» and «I am» onto the word itself, so a story has far fewer words, each
  // of them longer, than in Spanish.
  const range: Record<string, [number, number]> = {
    A1: [310, 450],
    A2: [480, 700],
    B1: [680, 900],
    B2: [950, 1450],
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
    // “…” and ‘…’ are closed on their line.
    for (const line of text.split("\n")) {
      assert.equal(line.split("“").length, line.split("”").length, `${b.slug}: ${line}`);
      assert.equal(line.split("‘").length, line.split("’").length, `${b.slug}: ${line}`);
    }
    // Hangul, digits and Korean marks only (F is the fourth floor's button): no hanja, no straight quotes.
    const others =
      b.slug === "ko-4cheung-beoteun"
        ? /[^가-힣0-9F\s.,?!…“”‘’#]/
        : /[^가-힣0-9\s.,?!…“”‘’:#~–ㄱ-ㅎ]/;
    assert.doesNotMatch(text, others, `${b.slug}: another alphabet's letter or mark`);
    const slip = / {2}|\s[,.?!”’]|[“‘]\s|\.\.|[.,?!][가-힣]|^-/mu;
    assert.doesNotMatch(text, slip, `${b.slug}: typing`);
    // A beginner's story is told politely, a novel is not.
    const told = text
      .replace(/^#.*$/gm, "")
      .replace(/“[^”]*”/g, "")
      .replace(/‘[^’]*’/g, "");
    const plain = told.match(/[가-힣]다\./g)?.length ?? 0;
    const polite = told.match(/요\./g)?.length ?? 0;
    if (/^A/.test(b.level))
      assert.ok(plain <= 2 && polite > 40, `${b.slug}: ${plain} -다, ${polite} -요`);
    else assert.ok(plain > 50 && polite === 0, `${b.slug}: ${plain} -다, ${polite} -요`);
    const lines = text.replace(/^#.*$/gm, "").split(/[.?!…]+/);
    (sentence[b.level] ??= []).push(words / lines.filter((l) => /\p{L}/u.test(l)).length);
  }
  const mean = (level: string) =>
    sentence[level].reduce((sum, n) => sum + n, 0) / sentence[level].length;
  assert.ok(mean("A1") < mean("A2") && mean("A2") < mean("B1") && mean("B1") < mean("B2"));
  assert.ok(mean("A1") < 4, "an A1 sentence is short");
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
    // The letters are in the file: a phone with no Korean font reads it all the same.
    const face = /^A/.test(b.level) ? /GowunBatang/ : /NotoSerifKR/;
    assert.match(bytes.toString("latin1"), face, `${b.slug}: its own font`);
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

test("the migration is the one the data builds (run scripts/build-korean-books-sql.mjs)", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8");
  assert.equal(sql, buildKoreanBooksSql(data));
  assert.equal(
    readFileSync(new URL("drizzle/migrations/0089_books_korean_library.sql", root), "utf8"),
    sql,
    "the drizzle copy is the same file",
  );
});

test("the migration only adds Korean books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'ko',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
