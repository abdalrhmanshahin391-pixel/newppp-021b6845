// The regular side of the library leaves the paid books out, with counts that match what it shows.
import assert from "node:assert/strict";
import test from "node:test";
import { browseLocal, NO_BROWSE, searchFromState, stateFromSearch, modeOf } from "./books.ts";
import type { Book, BrowseState } from "./books.ts";
import { paidShelves, regularDiscover, regularFacets, regularResult } from "./library-paid.ts";

const WORDS = "11111111-1111-4111-8111-111111111111";
const NOVELS = "22222222-2222-4222-8222-222222222222";
const book = (id: string, category: string, more: Partial<Book> = {}) =>
  ({
    id,
    title: id,
    alt_title: "",
    author: "",
    description: "",
    isbn: null,
    category_id: category,
    secondary_category_ids: [],
    tag_ids: [],
    level: "A2",
    language: "de",
    pages: 71,
    sort: 0,
    created_at: "2026-12-01T00:00:00Z",
    ...more,
  }) as unknown as Book;
const paid = [book("paid-1", WORDS), book("paid-2", WORDS, { level: "B1" })];
const regular = [
  book("free-1", WORDS),
  book("free-2", NOVELS, { language: "en", pages: 300 }),
  book("free-3", NOVELS, { language: "en", level: "B1" }),
];
const all = [...paid, ...regular];
const list = (books: Book[]) => books.map((b) => b.id);
const browse = (books: Book[], patch: Partial<BrowseState> = {}) => ({
  ...browseLocal(books, { ...NO_BROWSE, view: "all", ...patch }),
  asOf: "2026-12-22T00:00:00Z",
});

test("the shelves lose the paid books, and what is left empty goes", () => {
  const data = {
    total: 5,
    featured: paid[0],
    picks: all,
    newest: [paid[0], regular[0]],
    loose: [],
    shelves: [
      { id: "a", books: paid },
      { id: "b", books: [paid[0], regular[1]] },
    ],
    categories: [
      { id: WORDS, total: 3, books: [...paid, regular[0]] },
      { id: NOVELS, total: 2, books: regular.slice(1) },
    ],
  };
  const now = regularDiscover(data, paid);
  assert.equal(now.total, 3);
  assert.equal(now.featured, null);
  assert.deepEqual(list(now.picks), ["free-1", "free-2", "free-3"]);
  assert.deepEqual(list(now.newest), ["free-1"]);
  assert.deepEqual(
    now.shelves.map((s) => s.id),
    ["b"],
  );
  assert.deepEqual(
    now.categories.map((c) => [c.id, c.total]),
    [
      [WORDS, 1],
      [NOVELS, 2],
    ],
  );
  assert.equal(regularDiscover(data, []), data, "nothing sold: nothing changes");
  const gone = regularDiscover(
    { ...data, categories: [{ id: WORDS, total: 2, books: paid }] },
    paid,
  );
  assert.deepEqual(gone.categories, []);
});

test("a list and its filter counts match a library without the paid books", () => {
  for (const patch of [{}, { level: ["A2"] }, { level: ["B1"], lang: ["de"] }, { cat: [WORDS] }]) {
    const state = { ...NO_BROWSE, view: "all", ...patch } as BrowseState;
    const now = regularResult(browse(all, state), paid, state);
    const want = browse(regular, state);
    assert.deepEqual(list(now.items).sort(), list(want.items).sort());
    assert.equal(now.total, want.total);
    for (const group of ["category", "level", "language", "length"] as const)
      for (const [key, n] of Object.entries(now.facets[group]))
        assert.equal(n, want.facets[group][key] ?? 0, `${group} ${key}`);
  }
  assert.equal(regularFacets(browse(all).facets, paid, NO_BROWSE).language.de, 1);
});

test("a search and the favourites still find a paid book", () => {
  const search = { ...NO_BROWSE, q: "paid-1" };
  const found = browse(all, { ...search, view: null });
  assert.equal(regularResult(found, paid, search), found);
  assert.deepEqual(list(found.items), ["paid-1"]);
});

test("the paid side has an address of its own", () => {
  const state = stateFromSearch({ view: "paid" });
  assert.equal(modeOf(state), "paid");
  assert.deepEqual(searchFromState(state), { view: "paid" });
  assert.equal(stateFromSearch({ view: "other" }).view, null);
});

test("the paid side has a row for each category, then the books without one", () => {
  const loose = book("paid-3", "33333333-3333-4333-8333-333333333333");
  const rows = paidShelves([loose, ...paid], [{ id: NOVELS }, { id: WORDS }]);
  assert.deepEqual(
    rows.map((row) => [row.category?.id ?? null, list(row.books)]),
    [
      [WORDS, ["paid-1", "paid-2"]],
      [null, ["paid-3"]],
    ],
  );
  assert.deepEqual(paidShelves([], [{ id: WORDS }]), []);
});
