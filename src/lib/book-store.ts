// Uzywa's own books, sold one by one (20261222130000_books_store.sql): a section of the library
// for books written by Uzywa. Each has a price and one switch, `locked`: unlocked it opens like any
// other book of the library; locked, only an admin and whoever bought it can open it (a
// subscription is not enough), and it stays theirs. Pure parts, tested with node.

/** One book of the section, as book_store() sends it (without the book's own row). */
export type BookOffer = {
  slug: string;
  bookId: string;
  /** Null until the owner sets a price. */
  priceCents: number | null;
  currency: string;
  locked: boolean;
  /** Bought by the signed-in learner. */
  owned: boolean;
};

const SLUG = /^[a-z0-9_]{3,40}$/;

/** A row of book_store(), or null when it cannot be used. */
export function toOffer(row: unknown): BookOffer | null {
  const r = row as Record<string, unknown> | null;
  const book = r?.book as { id?: unknown } | null | undefined;
  if (!r || typeof r.slug !== "string" || !SLUG.test(r.slug) || typeof book?.id !== "string")
    return null;
  const cents = Number(r.price_cents);
  return {
    slug: r.slug,
    bookId: book.id,
    priceCents: r.price_cents !== null && Number.isInteger(cents) && cents > 0 ? cents : null,
    currency: typeof r.currency === "string" ? r.currency : "USD",
    locked: r.locked === true,
    owned: r.owned === true,
  };
}

/** What a learner can do with a book of the section: buy it, read it as its owner, or just read. */
export type OfferState = "buy" | "yours" | "open";

export function offerState(offer: BookOffer, isAdmin = false): OfferState {
  if (offer.owned) return "yours";
  // A locked book always has a price (the database insists); without one it is not sold.
  return offer.locked && !isAdmin ? "buy" : "open";
}

/** "$9" or "$9.50". */
export function offerPrice(offer: Pick<BookOffer, "priceCents" | "currency">): string {
  if (offer.priceCents === null) return "";
  const whole = offer.priceCents % 100 === 0;
  const amount = (offer.priceCents / 100).toFixed(whole ? 0 : 2);
  return offer.currency === "USD" ? `$${amount}` : `${amount} ${offer.currency}`;
}

/** Where a book is bought. */
export const bookCheckoutHref = (offer: Pick<BookOffer, "slug">) =>
  `/checkout?book=${encodeURIComponent(offer.slug)}`;

/** The price typed by the admin ("9", "9.5", "٩٫٥٠") in cents; null for none, NaN for a bad one. */
export function centsFromText(text: string): number | null {
  const plain = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace("٫", ".")
    .replace(/^\$/, "");
  if (!plain) return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(plain)) return NaN;
  const cents = Math.round(Number(plain) * 100);
  return cents >= 50 && cents <= 100_000 ? cents : NaN;
}

// ---- files ----------------------------------------------------------------------------------

/**
 * The books whose PDF is inside the site's server (src/server-files/own-books), not a public file:
 * the server hands one over only after my_book_state() says «open» (/api/books/file). Their rows
 * keep the address the file had when it was public.
 */
export const OWN_BOOK_SLUGS = [
  "de-woerter-alltag",
  "de-woerter-arbeit",
  "de-woerter-kennenlernen",
] as const;
export type OwnBookSlug = (typeof OWN_BOOK_SLUGS)[number];

/** The own book a row's file_path means, or null for every other file. */
export function ownBookSlug(path: string | null | undefined): OwnBookSlug | null {
  const slug = /^\/starter-books\/([a-z0-9-]+)\.pdf$/.exec(path ?? "")?.[1];
  return OWN_BOOK_SLUGS.find((own) => own === slug) ?? null;
}

/** Why the server did not hand over a book, as its answer's `code`. */
export type BookRefusal = "book_not_bought" | "subscription_required" | "book_unavailable";

export class BookRefusedError extends Error {
  readonly reason: BookRefusal;
  constructor(reason: BookRefusal) {
    super(reason);
    this.reason = reason;
    this.name = "BookRefusedError";
  }
}

/** The id in a reading address (/books/<id>/read), or null for any other page. */
export function readingBookId(pathname: string): string | null {
  return /^\/books\/([0-9a-f-]{36})\/read\/?$/i.exec(pathname)?.[1] ?? null;
}
