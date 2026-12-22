// Uzywa's own books, sold one by one: what a row means, what a learner may do with it, prices, and
// which files the server keeps for itself.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import {
  bookCheckoutHref,
  centsFromText,
  offerPrice,
  offerState,
  OWN_BOOK_SLUGS,
  ownBookSlug,
  readingBookId,
  toOffer,
} from "./book-store.ts";

const id = "0b5cfd0e-7d5a-4c1c-9b1e-3f1d2a4b5c6d";
const row = {
  slug: "woerter_alltag",
  price_cents: 900,
  currency: "USD",
  locked: true,
  owned: false,
  book: { id },
};
const root = new URL("../../", import.meta.url);

test("a row of the section becomes an offer; a broken one is left out", () => {
  assert.deepEqual(toOffer(row), {
    slug: "woerter_alltag",
    bookId: id,
    priceCents: 900,
    currency: "USD",
    locked: true,
    owned: false,
  });
  assert.equal(toOffer({ ...row, price_cents: null })?.priceCents, null);
  for (const bad of [null, {}, { ...row, slug: "../x" }, { ...row, book: null }])
    assert.equal(toOffer(bad), null);
});

test("locked: buy it, unless it is bought or an admin looks; not locked: it opens", () => {
  const offer = toOffer(row)!;
  assert.equal(offerState(offer), "buy");
  assert.equal(offerState(offer, true), "open");
  assert.equal(offerState({ ...offer, owned: true }), "yours");
  assert.equal(offerState({ ...offer, locked: false }), "open");
});

test("prices, shown and typed", () => {
  assert.equal(offerPrice({ priceCents: 900, currency: "USD" }), "$9");
  assert.equal(offerPrice({ priceCents: 950, currency: "USD" }), "$9.50");
  assert.equal(offerPrice({ priceCents: null, currency: "USD" }), "");
  assert.equal(centsFromText("9"), 900);
  assert.equal(centsFromText(" $9.5 "), 950);
  assert.equal(centsFromText("٩٫٩٩"), 999);
  assert.equal(centsFromText(""), null);
  for (const bad of ["0.1", "abc", "9.999", "-4", "1001"])
    assert.ok(Number.isNaN(centsFromText(bad)), bad);
  assert.equal(bookCheckoutHref({ slug: "woerter_alltag" }), "/checkout?book=woerter_alltag");
});

test("our own books are files of the server, never public ones", () => {
  assert.equal(ownBookSlug("/starter-books/de-woerter-arbeit.pdf"), "de-woerter-arbeit");
  for (const other of [
    "/starter-books/dracula.pdf",
    "x/book-1.pdf",
    "/starter-books/../de-woerter-arbeit.pdf",
    null,
  ])
    assert.equal(ownBookSlug(other), null);
  for (const slug of OWN_BOOK_SLUGS) {
    assert.ok(existsSync(new URL(`src/server-files/own-books/${slug}.pdf`, root)), slug);
    assert.ok(
      !existsSync(new URL(`public/starter-books/${slug}.pdf`, root)),
      `${slug} is not public`,
    );
  }
  // Only the server's own module may bring the files in.
  const client = readFileSync(new URL("src/lib/own-book-client.ts", root), "utf8");
  assert.doesNotMatch(client, /server-files/);
});

test("a reading address names its book", () => {
  assert.equal(readingBookId(`/books/${id}/read`), id);
  for (const other of ["/books", `/books/${id}`, "/books/mine/x", `/books/${id}/read/more`])
    assert.equal(readingBookId(other), null);
});

test("both copies of the migration are the same, and it sets no price", () => {
  const sql = readFileSync(
    new URL("supabase/migrations/20261222130000_books_store.sql", root),
    "utf8",
  );
  assert.equal(readFileSync(new URL("drizzle/migrations/0056_books_store.sql", root), "utf8"), sql);
  assert.match(sql, /insert into public\.book_products \(book_id, slug, sort\)/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\bcron\b|pg_sleep|http_post/i);
});
