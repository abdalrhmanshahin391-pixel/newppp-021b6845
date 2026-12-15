import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getLegacySupabase } from "@/integrations/supabase/lazy";
import {
  buildInbox,
  INBOX_LIMIT,
  NEWS_FIELDS,
  NEWS_IMAGE_BUCKET,
  unreadCount,
  type InboxItem,
  type SiteNews,
} from "@/lib/site-news";

export type SiteNewsInbox = {
  items: InboxItem[];
  unread: number;
  loading: boolean;
  error: boolean;
  retry: () => void;
  /** Marks items as read: shown at once, saved in the background. */
  markRead: (ids: string[]) => void;
};

const key = (userId: string | undefined) => ["site-news-inbox", userId ?? "none"] as const;

async function loadInbox(userId: string, accountCreatedAt: string | null): Promise<InboxItem[]> {
  const supabase = await getLegacySupabase();
  const [latest, welcome] = await Promise.all([
    supabase
      .from("site_news")
      .select(NEWS_FIELDS)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(INBOX_LIMIT),
    // The welcome pair stays in the list however much news follows it.
    supabase.from("site_news").select(NEWS_FIELDS).eq("status", "published").eq("kind", "welcome"),
  ]);
  if (latest.error) throw latest.error;
  if (welcome.error) throw welcome.error;
  const byId = new Map<string, SiteNews>();
  for (const row of [...(latest.data ?? []), ...(welcome.data ?? [])] as SiteNews[]) {
    byId.set(row.id, row);
  }
  const rows = [...byId.values()];
  if (!rows.length) return [];

  const reads = await supabase
    .from("site_news_reads")
    .select("news_id")
    .eq("user_id", userId)
    .in(
      "news_id",
      rows.map((r) => r.id),
    );
  if (reads.error) throw reads.error;

  // Pictures are private: each one gets a link that works for a few hours.
  const paths = [...new Set(rows.map((r) => r.image_path).filter((p): p is string => !!p))];
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage
      .from(NEWS_IMAGE_BUCKET)
      .createSignedUrls(paths, 6 * 60 * 60);
    for (const entry of data ?? []) {
      if (entry.path && entry.signedUrl) urls[entry.path] = entry.signedUrl;
    }
  }

  return buildInbox(
    rows,
    (reads.data ?? []).map((r: { news_id: string }) => r.news_id),
    accountCreatedAt,
    urls,
  );
}

/**
 * The signed-in learner's inbox. Loaded once the bar is on screen, kept for a few minutes and
 * looked at again when the learner comes back to the tab (no timers).
 */
export function useSiteNews(): SiteNewsInbox {
  const { user } = useAuth();
  const qc = useQueryClient();
  const userId = user?.id;
  const createdAt = (user as { created_at?: string } | null)?.created_at ?? null;
  const query = useQuery({
    queryKey: key(userId),
    enabled: !!userId,
    queryFn: () => loadInbox(userId!, createdAt),
    staleTime: 3 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const markRead = useCallback(
    (ids: string[]) => {
      if (!userId) return;
      const items = qc.getQueryData<InboxItem[]>(key(userId)) ?? [];
      const fresh = ids.filter((id) => items.some((item) => item.id === id && item.unread));
      if (!fresh.length) return;
      qc.setQueryData<InboxItem[]>(key(userId), (old) =>
        (old ?? []).map((item) => (fresh.includes(item.id) ? { ...item, unread: false } : item)),
      );
      void (async () => {
        const supabase = await getLegacySupabase();
        const { error } = await supabase.from("site_news_reads").upsert(
          fresh.map((news_id) => ({ user_id: userId, news_id })),
          { onConflict: "user_id,news_id", ignoreDuplicates: true },
        );
        // Not saved: show them as new again rather than pretend.
        if (error) void qc.invalidateQueries({ queryKey: key(userId) });
      })().catch(() => void qc.invalidateQueries({ queryKey: key(userId) }));
    },
    [qc, userId],
  );

  const items = query.data ?? [];
  return {
    items,
    unread: unreadCount(items),
    loading: query.isLoading,
    error: query.isError,
    retry: () => void query.refetch(),
    markRead,
  };
}

/** For the admin page: after publishing, the admin's own bar shows the new item. */
export function invalidateSiteNews(qc: ReturnType<typeof useQueryClient>) {
  return qc.invalidateQueries({ queryKey: ["site-news-inbox"] });
}
