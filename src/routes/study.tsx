import { Outlet, createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/study/RequireAuth";

export const Route = createFileRoute("/study")({
  // Every page under /study needs an account, so a search engine only ever sees the sign-in
  // prompt there. Keep these pages out of search results.
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: () => (
    <RequireAuth what="your flashcards and study work">
      <Outlet />
    </RequireAuth>
  ),
});
