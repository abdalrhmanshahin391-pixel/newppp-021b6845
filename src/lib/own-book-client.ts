// In the browser: the PDF of one of Uzywa's own books, asked from the site's server with the
// learner's session (/api/books/file). Refused books throw a BookRefusedError saying why.
import { supabase } from "@/integrations/supabase/legacy-client";
import { BookRefusedError, type BookRefusal } from "@/lib/book-store";

/** A book that has not come by then says so, instead of leaving the opening screen up. */
const WAIT_MS = 45_000;

export async function ownBookBlob(bookId: string): Promise<Blob> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("signed out");
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  try {
    const response = await fetch(`/api/books/file?book=${encodeURIComponent(bookId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: stop.signal,
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { code?: string } | null;
      if (response.status === 402) throw new BookRefusedError(body?.code as BookRefusal);
      throw new Error(`book file ${response.status}`);
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error("empty book file");
    return blob;
  } finally {
    clearTimeout(timer);
  }
}
