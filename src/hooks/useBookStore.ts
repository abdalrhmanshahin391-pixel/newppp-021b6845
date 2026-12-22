import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { toOffer, type BookOffer } from "@/lib/book-store";

/** A book of the section with its row, as the library's cards are read. */
export type StoreItem = { offer: BookOffer; row: Record<string, unknown> };

const NOTHING: StoreItem[] = [];

/**
 * The books of the «Uzywa books» section, with their price and lock and which ones the signed-in
 * learner bought. Empty before the database has the section (20261222130000_books_store.sql).
 */
async function readBookStore(): Promise<StoreItem[]> {
  const { getLegacySupabase } = await import("@/integrations/supabase/lazy");
  const { data, error } = await (await getLegacySupabase()).rpc("book_store");
  if (error) {
    if (/PGRST202|42883/.test(error.code ?? "")) return [];
    throw new Error(error.message);
  }
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    const offer = toOffer(row);
    return offer ? [{ offer, row: (row as { book: Record<string, unknown> }).book }] : [];
  });
}

/** Under the library's own key ("library"), so an admin's change to the library reads it again. */
export const bookStoreKey = (userId: string | undefined) =>
  ["library", "store", userId ?? "anon"] as const;

export function useBookStore(enabled = true) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: bookStoreKey(user?.id),
    queryFn: readBookStore,
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
  return {
    /** Still finding out. */
    loading: enabled && query.isLoading,
    items: query.data ?? NOTHING,
    refetch: query.refetch,
  };
}

/** Which books this learner bought (read only when `enabled`). */
export function useBoughtBooks(enabled: boolean): {
  loading: boolean;
  has: (bookId: string) => boolean;
} {
  const { loading, items } = useBookStore(enabled);
  return {
    loading,
    has: (bookId) => items.some(({ offer }) => offer.owned && offer.bookId === bookId),
  };
}
