// The PDF of one of Uzywa's own books (GET /api/books/file?book=<id>), for a signed-in learner who
// may open it: the database decides (my_book_state: an admin, whoever bought it, or, while the book
// is not locked, the library's own rule). Everything else answers with a reason and no file.
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { ownBookSlug, type BookRefusal } from "@/lib/book-store";

const refuse = (status: number, code: BookRefusal | "signed_out") =>
  Response.json({ ok: false, code }, { status, headers: { "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/books/file")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("book") ?? "";
        if (!/^[0-9a-f-]{36}$/i.test(id)) return refuse(404, "book_unavailable");
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (token.split(".").length !== 3) return refuse(401, "signed_out");
        const { url, publishableKey } = getSupabasePublicConfig();
        // The learner's own client: the database sees who is asking.
        const db = createClient(url, publishableKey, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: claims, error: claimsError } = await db.auth.getClaims(token);
        const userId = claims?.claims?.sub;
        if (claimsError || !userId) return refuse(401, "signed_out");

        const { data: book, error } = await db
          .from("books")
          .select("file_path")
          .eq("id", id)
          .maybeSingle();
        if (error) {
          console.error("Own book: its row could not be read:", error.message.slice(0, 200));
          return refuse(503, "book_unavailable");
        }
        const slug = ownBookSlug((book as { file_path?: string | null } | null)?.file_path);
        if (!slug) return refuse(404, "book_unavailable");

        const { data: state, error: stateError } = await db.rpc("my_book_state", { p_book: id });
        if (stateError) {
          // Before 20261222130000_books_store.sql nothing is sold: the library's own rule.
          if (!/PGRST202|42883/.test(stateError.code ?? "")) {
            console.error("Own book: access not read:", stateError.message.slice(0, 200));
            return refuse(503, "book_unavailable");
          }
          const { serviceRefusal } = await import("@/lib/service-access.server");
          if (await serviceRefusal(token, String(userId)))
            return refuse(402, "subscription_required");
        } else if (state !== "open") {
          if (state === "buy") return refuse(402, "book_not_bought");
          if (state === "subscribe") return refuse(402, "subscription_required");
          return refuse(404, "book_unavailable");
        }

        const { ownBookFile } = await import("@/lib/own-book-files.server");
        return new Response(await ownBookFile(slug), {
          headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" },
        });
      },
    },
  },
});
