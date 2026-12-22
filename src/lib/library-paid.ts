// The regular side of the library, once some books are sold one by one: the same shelves, lists and
// counts without the paid books, which have a side of their own (PaidBooks.tsx, in rows from `paidShelves`). A search and the
// favourites still find them. Pure: no DOM, no network. The database's answers count every
// published book, so a list's total and its filter counts lose the paid books that match it too.
import {
  browseLocal,
  modeOf,
  type Book,
  type BookCategory,
  type BrowseResult,
  type BrowseState,
  type Facets,
} from "./books.ts";

type Shelved = Pick<Book, "id">;
type Discover<B extends Shelved> = {
  total: number;
  featured: B | null;
  picks: B[];
  newest: B[];
  loose: B[];
  shelves: { books: B[] }[];
  categories: { id: string; total: number; books: B[] }[];
};

/** The discover page without the paid books; a shelf or a category left empty drops out. */
export function regularDiscover<B extends Shelved, D extends Discover<B>>(
  data: D,
  paid: Book[],
): D {
  if (!paid.length) return data;
  const ids = new Set(paid.map((book) => book.id));
  const keep = (list: B[]) => list.filter((book) => !ids.has(book.id));
  const inCategory = (id: string) =>
    paid.filter((book) => book.category_id === id || book.secondary_category_ids.includes(id))
      .length;
  return {
    ...data,
    total: Math.max(0, data.total - paid.length),
    featured: data.featured && ids.has(data.featured.id) ? null : data.featured,
    picks: keep(data.picks),
    newest: keep(data.newest),
    loose: keep(data.loose),
    shelves: data.shelves
      .map((shelf) => ({ ...shelf, books: keep(shelf.books) }))
      .filter((shelf) => shelf.books.length > 0),
    categories: data.categories
      .map((row) => {
        const books = keep(row.books);
        return { ...row, books, total: Math.max(books.length, row.total - inCategory(row.id)) };
      })
      .filter((row) => row.books.length > 0),
  };
}

/** The filter counts of a list (its search and filters in `state`) without the paid books. */
export function regularFacets(facets: Facets, paid: Book[], state: BrowseState): Facets {
  if (!paid.length) return facets;
  const theirs = browseLocal(paid, { ...state, page: 1 }).facets;
  const less = (group: keyof Facets) =>
    Object.fromEntries(
      Object.entries(facets[group]).map(([key, n]) => [
        key,
        Math.max(0, n - (theirs[group][key] ?? 0)),
      ]),
    );
  return {
    category: less("category"),
    level: less("level"),
    language: less("language"),
    length: less("length"),
    tag: less("tag"),
  };
}

/** One page of a list without the paid books. A search and the favourites are left whole. */
export function regularResult<R extends BrowseResult>(
  result: R,
  paid: Book[],
  state: BrowseState,
): R {
  const mode = modeOf(state);
  if (!paid.length || mode === "search" || mode === "favorites") return result;
  const ids = new Set(paid.map((book) => book.id));
  const items = result.items.filter((book) => !ids.has(book.id));
  const theirs = browseLocal(paid, { ...state, page: 1 }).total;
  return {
    ...result,
    items,
    total: Math.max(items.length, result.total - theirs),
    facets: regularFacets(result.facets, paid, state),
  };
}

/** The paid side's rows: one per category in the library's order, then books without one. */
export function paidShelves<C extends Pick<BookCategory, "id">>(
  paid: Book[],
  categories: C[],
): { category: C | null; books: Book[] }[] {
  const rows: { category: C | null; books: Book[] }[] = categories.map((category) => ({
    category,
    books: paid.filter((book) => book.category_id === category.id),
  }));
  const known = new Set(categories.map((c) => c.id));
  rows.push({
    category: null,
    books: paid.filter((book) => !book.category_id || !known.has(book.category_id)),
  });
  return rows.filter((row) => row.books.length > 0);
}
