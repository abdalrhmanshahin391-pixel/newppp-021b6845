// The Japanese shelf (30 graded story books, A1 to B2): the data, the texts with the reading of every
// kanji word, the PDFs and covers the site serves, and the migration built from it.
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
  buildJapaneseBooksSql,
  coverPathOf,
  DATA_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-japanese-books-sql.mjs";

type Entry = {
  slug: string;
  title: string;
  title_ruby: string;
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
  readFileSync(new URL(`supabase/japanese-books/texts/${slug}.md`, root), "utf8");

const KANJI = "\\u3005-\\u3007\\u3400-\\u4dbf\\u4e00-\\u9fff";
/** A word and its reading, as the texts write them: 朝《あさ》, or with its start marked by ｜. */
const READING = new RegExp(`(?:｜[^《｜\\n]+|[${KANJI}]+)《([^》]*)》`, "gu");
/** The text as a reader sees it, without the readings. */
const plain = (text: string) => text.replace(/《[^》]*》/g, "").replace(/｜/g, "");
const lettersOf = (text: string) => plain(text).match(/[\p{L}\p{N}]/gu)?.length ?? 0;

test("thirty Japanese books, each with what the page needs", () => {
  assert.equal(books.length, 30);
  const keys = new Set(data.categories.map((c) => c.key));
  assert.equal(new Set(books.map((b) => b.slug)).size, 30, "slugs are unique");
  assert.equal(new Set(books.map((b) => searchText(`${b.title} ${b.author}`))).size, 30);
  for (const b of books) {
    assert.ok(keys.has(b.category), `${b.slug}: a known category`);
    assert.ok(/^ja-[a-z0-9-]+$/.test(b.slug), `${b.slug}: a plain slug starting ja-`);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    assert.ok(b.author.length >= 1 && b.author.length <= 160, `${b.slug}: author length`);
    assert.match(
      b.title,
      new RegExp(`^[\\u3041-\\u3096\\u30a1-\\u30fa・ー${KANJI}]+$`),
      `${b.slug}: a title in Japanese letters`,
    );
    assert.equal(plain(b.title_ruby), b.title, `${b.slug}: the title with its readings`);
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
    ].flatMap((s) => read(`supabase/${s}/books.json`).books.map((b) => b.slug)),
  );
  for (const b of books) assert.ok(!taken.has(b.slug), b.slug);
});

test("the levels follow the Japanese course, with most books for beginners", () => {
  const at = (level: string) => books.filter((b) => b.level === level).length;
  assert.deepEqual([at("A1"), at("A2"), at("B1"), at("B2")], [8, 9, 8, 5]);
});

test("a retelling names whose tale it is, and an old one is out of copyright", () => {
  for (const b of books) {
    if (b.author === "Uzywa") {
      assert.equal(b.year, 2026, b.slug);
      assert.match(plain(b.edition_note), /^オリジナル/, b.slug);
    } else {
      assert.match(b.author, /より$/, b.slug);
      assert.ok(b.year === null || b.year < 1935, `${b.slug}: ${b.year}`);
      assert.match(b.edition_note, /パブリックドメイン/, b.slug);
      assert.match(b.description, /ملك عام/, b.slug);
    }
  }
});

test("every kanji in every text has its reading, in hiragana", () => {
  for (const b of books) {
    const text = `${b.title_ruby}\n${textOf(b.slug)}`;
    let count = 0;
    for (const [, reading] of text.matchAll(READING)) {
      assert.match(reading, /^[\u3041-\u3096ー]+$/, `${b.slug}: «${reading}»`);
      count += 1;
    }
    assert.ok(count > 100, `${b.slug}: ${count} readings`);
    const bare = text.replace(READING, "");
    assert.doesNotMatch(bare, new RegExp(`[${KANJI}《》｜]`), `${b.slug}: a kanji without one`);
  }
});

test("every text is a whole story in chapters, clean, and longer as the level rises", () => {
  const files = readdirSync(new URL("supabase/japanese-books/texts/", root)).sort();
  assert.deepEqual(files, books.map((b) => `${b.slug}.md`).sort());
  // Japanese writes no spaces between its words, so a text is measured in letters.
  const range: Record<string, [number, number]> = {
    A1: [1000, 1900],
    A2: [1500, 2300],
    B1: [1900, 3700],
    B2: [3000, 5400],
  };
  const lengths: Record<string, number[]> = {};
  const sentence: Record<string, number[]> = {};
  for (const b of books) {
    const text = plain(textOf(b.slug));
    const letters = lettersOf(text);
    const [least, most] = range[b.level];
    assert.ok(letters >= least && letters <= most, `${b.slug}: ${letters} letters at ${b.level}`);
    const chapters = text.split(/^# /m).slice(1);
    assert.ok(chapters.length >= 2, `${b.slug}: chapters`);
    for (const c of chapters) assert.ok(lettersOf(c) > 60, `${b.slug}: no empty chapter`);
    assert.equal(text.split("「").length, text.split("」").length, `${b.slug}: 「」`);
    assert.equal(text.split("『").length, text.split("』").length, `${b.slug}: 『』`);
    // Japanese marks only; Latin letters only where the story shows them on a sign or a note.
    for (const word of text.match(/[A-Za-z]+/g) ?? [])
      assert.ok(["T", "RESTAURANT"].includes(word), `${b.slug}: «${word}» in Latin letters`);
    assert.doesNotMatch(text, /[?!;:,."'“”‘’\u00a0]/, `${b.slug}: a mark that is not Japanese`);
    assert.doesNotMatch(text, / {2}| $| [。、」]/m, `${b.slug}: typing`);
    // A1 has spaces between its phrases, as first readers in Japan do; from A2 there are none.
    if (b.level === "A1") assert.match(text, /は \S/, `${b.slug}: spaced`);
    else assert.doesNotMatch(text, /[\u3041-\u3096] \S/, `${b.slug}: no spaces`);
    const lines = text
      .replace(/^#.*$/gm, "")
      .split(/[。！？\n]+/)
      .filter((l) => /\p{L}/u.test(l));
    (lengths[b.level] ??= []).push(letters);
    (sentence[b.level] ??= []).push(letters / lines.length);
  }
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  for (const by of [lengths, sentence]) {
    const [a1, a2, b1, b2] = ["A1", "A2", "B1", "B2"].map((level) => mean(by[level]));
    assert.ok(a1 < a2 && a2 < b1 && b1 < b2, `${a1} ${a2} ${b1} ${b2}`);
  }
  assert.ok(mean(sentence.A1) < 13, "an A1 sentence is short");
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
    const inside = bytes.toString("latin1");
    const pages = inside.match(/\/Type\s*\/Page[^s]/g)?.length;
    assert.equal(pages, b.pages, `${b.slug}: the page count is the file's`);
    const size = statSync(file).size;
    assert.ok(size > 20_000 && size < 1024 * 1024, `${b.slug}: ${size} bytes`);
    // The letters are in the file: a phone with no Japanese font reads it all the same.
    const font = b.level.startsWith("A") ? /KleeOne/ : /NotoSerifJP/;
    assert.match(inside, font, `${b.slug}: its own font`);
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

test("the migration is the one the data builds (run scripts/build-japanese-books-sql.mjs)", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8");
  assert.equal(sql, buildJapaneseBooksSql(data));
  assert.equal(
    readFileSync(new URL("drizzle/migrations/0083_books_japanese_library.sql", root), "utf8"),
    sql,
    "the drizzle copy is the same file",
  );
});

test("the migration only adds Japanese books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'ja',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
