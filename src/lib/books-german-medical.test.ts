// The German medical shelf («كتب طبية ألمانية»): books from German Wikibooks (CC BY-SA 4.0) for
// learning medical German. Checks the data, the PDFs and covers the site serves, the licence and
// source each book shows, and the migration built from the data.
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
import { isSiteBookFile } from "./starter-book-files.ts";
import {
  buildGermanMedicalBooksSql,
  coverPathOf,
  DATA_FILE,
  DRIZZLE_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-german-medical-books-sql.mjs";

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
  wikibook: string;
};
const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as {
  categories: { key: string; name_ar: string; name_en: string; color: string; icon: string }[];
  books: Entry[];
};
const books = data.books;
const root = new URL("../../", import.meta.url);
const manifest = JSON.parse(
  readFileSync(new URL("supabase/german-medical-books/manifest.json", root), "utf8"),
) as Record<
  string,
  { wikibook: string; license: string; chapters: { title: string; revid: number }[] }
>;
const otherShelves = ["supabase/starter-books/books.json", "supabase/german-books/books.json"].map(
  (p) =>
    JSON.parse(readFileSync(new URL(p, root), "utf8")) as {
      books: { slug: string; title: string; author: string }[];
    },
);

test("one shelf, «كتب طبية ألمانية», and every book has what the page needs", () => {
  assert.equal(data.categories.length, 1);
  const [c] = data.categories;
  assert.equal(c.name_ar, "كتب طبية ألمانية");
  assert.ok(CATEGORY_COLOR_KEYS.includes(c.color as never));
  assert.ok(CATEGORY_ICONS.includes(c.icon as never));
  assert.ok(books.length >= 15, `a full shelf (${books.length})`);
  assert.equal(new Set(books.map((b) => b.slug)).size, books.length, "slugs are unique");
  assert.equal(new Set(books.map((b) => searchText(b.title))).size, books.length, "titles too");
  for (const b of books) {
    assert.equal(b.category, c.key, b.slug);
    assert.ok(/^de-med-[a-z0-9-]+$/.test(b.slug), `${b.slug}: a plain slug starting de-med-`);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    assert.ok(b.alt_title.length >= 1 && b.alt_title.length <= 200, `${b.slug}: Arabic title`);
    assert.ok(/[؀-ۿ]/.test(b.alt_title), `${b.slug}: the alt title is Arabic`);
    assert.ok(b.author.length >= 1 && b.author.length <= 160, `${b.slug}: author`);
    assert.ok(BOOK_LEVELS.includes(b.level as never), `${b.slug}: a CEFR level`);
    assert.ok(["B1", "B2", "C1", "C2"].includes(b.level), `${b.slug}: medical texts start at B1`);
    assert.ok(
      b.description.length >= 120 && b.description.length <= 1200,
      `${b.slug}: description length ${b.description.length}`,
    );
    assert.ok(b.pages >= 8 && b.pages <= 1200, `${b.slug}: pages ${b.pages}`);
  }
});

test("each book names its source and licence, and the manifest keeps every chapter's version", () => {
  for (const b of books) {
    assert.match(b.description, /Wikibooks/, `${b.slug}: names Wikibooks`);
    assert.match(b.description, /CC BY-SA 4\.0/, `${b.slug}: names the licence`);
    const m = manifest[b.slug];
    assert.ok(m, `${b.slug}: in the manifest`);
    assert.equal(m.license, "CC BY-SA 4.0", b.slug);
    assert.equal(m.wikibook, b.wikibook, `${b.slug}: built from the book it names`);
    assert.ok(m.chapters.length >= 1, b.slug);
    for (const ch of m.chapters) assert.ok(Number.isInteger(ch.revid) && ch.revid > 0, ch.title);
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

test("every book has its PDF in the site, opened as it is", () => {
  let total = 0;
  for (const b of books) {
    const path = filePathOf(b.slug);
    assert.ok(isSiteBookFile(path), `${b.slug}: ${path} is a site file`);
    const file = new URL(`public${path}`, root);
    assert.ok(existsSync(file), `${b.slug}: ${path} exists`);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", b.slug);
    // the licence sits in the PDF's document details; PDF strings may write "-" and "." as
    // octal escapes (\055, \056), so either spelling counts
    assert.ok(
      bytes.includes("CC BY-SA 4.0") || bytes.includes("CC BY\\055SA 4\\0560"),
      `${b.slug}: the PDF carries its licence`,
    );
    const size = statSync(file).size;
    assert.ok(size > 20_000 && size < 8 * 1024 * 1024, `${b.slug}: ${size} bytes`);
    total += size;
  }
  assert.ok(total < 60 * 1024 * 1024, `the shelf stays within reason (${total} bytes)`);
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

test("the migration is the one the data builds (run scripts/build-german-medical-books-sql.mjs)", () => {
  const sql = buildGermanMedicalBooksSql(data);
  assert.equal(readFileSync(MIGRATION_FILE, "utf8"), sql);
  assert.equal(readFileSync(DRIZZLE_FILE, "utf8"), sql, "the drizzle copy is the same");
  const journal = JSON.parse(
    readFileSync(new URL("drizzle/migrations/meta/_journal.json", root), "utf8"),
  ) as { entries: { tag: string }[] };
  assert.ok(journal.entries.some((e) => e.tag === "0042_books_german_medical"));
});

test("the migration only adds books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'de',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
