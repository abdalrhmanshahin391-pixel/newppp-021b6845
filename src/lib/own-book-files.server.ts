// The PDFs of Uzywa's own books, carried inside the server's code instead of being public files, so
// a book that is sold cannot be downloaded from its address. Each is about 280 KB and loaded only
// when it is asked for. Who may have one is decided before this is called (/api/books/file).
import type { OwnBookSlug } from "@/lib/book-store";

const FILES: Record<OwnBookSlug, () => Promise<{ default: string }>> = {
  "de-woerter-alltag": () => import("@/server-files/own-books/de-woerter-alltag.pdf?inline"),
  "de-woerter-arbeit": () => import("@/server-files/own-books/de-woerter-arbeit.pdf?inline"),
  "de-woerter-kennenlernen": () =>
    import("@/server-files/own-books/de-woerter-kennenlernen.pdf?inline"),
};

export async function ownBookFile(slug: OwnBookSlug): Promise<Uint8Array<ArrayBuffer>> {
  // "?inline" gives the file as "data:application/pdf;base64,…".
  const { default: address } = await FILES[slug]();
  const text = atob(address.slice(address.indexOf(",") + 1));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}
