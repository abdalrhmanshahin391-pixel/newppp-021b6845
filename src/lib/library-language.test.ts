import assert from "node:assert/strict";
import test from "node:test";
import { booksIn, discoverIn, fillShelves } from "./library-language.ts";

const book = (id: string, language: string) => ({ id, language });
const data = {
  total: 5,
  featured: book("f", "en"),
  picks: [book("p1", "en"), book("p2", "de")],
  newest: [book("n1", "de")],
  loose: [],
  shelves: [{ id: "s", books: [book("s1", "en")] }],
  categories: [
    { id: "c1", total: 9, books: [book("c1a", "en"), book("c1b", "de")] },
    { id: "c2", total: 4, books: [book("c2a", "en")] },
  ],
};

test("a German learner's shelves keep only German books; empty shelves drop out", () => {
  const de = discoverIn(data, "de");
  assert.equal(de.featured, null);
  assert.deepEqual(
    de.picks.map((b) => b.id),
    ["p2"],
  );
  assert.equal(de.shelves.length, 0);
  assert.deepEqual(
    de.categories.map((c) => [c.id, c.total]),
    [["c1", 1]],
  );
  assert.equal(de.total, 5, "the rest of the data is kept");
});

test("an English learner keeps the featured book and every English shelf", () => {
  const en = discoverIn(data, "en");
  assert.equal(en.featured?.id, "f");
  assert.equal(en.shelves.length, 1);
  assert.equal(en.categories.length, 2);
});

test("counting a language's books, and none for a language without books", () => {
  assert.equal(booksIn(data, "de"), 3);
  assert.equal(booksIn(data, "en"), 5);
  assert.equal(booksIn(data, "fr"), 0);
});

test("a shelf the database cut gets the rest of the learner's books, in their order", () => {
  const row = (id: string, category_id: string, sort: number) => ({ id, category_id, sort });
  const easy = { id: "easy", total: 5, books: [row("g1", "easy", 0), row("s1", "easy", 1)] };
  const whole = { id: "gothic", total: 1, books: [row("s9", "gothic", 0)] };
  const own = [
    row("s3", "easy", 4),
    row("s1", "easy", 1),
    row("s2", "easy", 3),
    row("s9", "gothic", 0),
    row("s8", "gothic", 1),
  ];
  const [first, second] = fillShelves([easy, whole], own);
  assert.deepEqual(
    first.books.map((b) => b.id),
    ["g1", "s1", "s2", "s3"],
    "none twice, the missing ones after the others",
  );
  assert.equal(first.total, 5);
  assert.equal(second, whole, "a shelf that came whole is left alone");
  assert.equal(fillShelves([easy], [])[0], easy);
});
