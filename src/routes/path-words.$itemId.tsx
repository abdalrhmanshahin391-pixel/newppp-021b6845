import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/study/RequireAuth";
import { PathWordsPage } from "@/components/rita-lessons/words-page/PathWordsPage";

// The words of a path «كلمات» stop (vocabulary with voice), on a page of its own.
export const Route = createFileRoute("/path-words/$itemId")({
  // The tab's title in the site's language: the root's bootstrap says which (cookie «ysmu-lang»).
  head: ({ matches }) => {
    const site = matches[0]?.loaderData as { language?: string } | undefined;
    const title = site?.language === "ar" ? "كلمات — Uzywa" : "Words — Uzywa";
    return { meta: [{ title }, { name: "robots", content: "noindex" }] };
  },
  component: WordsRoute,
});

function WordsRoute() {
  const { itemId } = Route.useParams();
  return (
    <RequireAuth what="these words">
      <PathWordsPage itemId={itemId} />
    </RequireAuth>
  );
}
