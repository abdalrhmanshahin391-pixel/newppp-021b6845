import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/study/RequireAuth";
import { PathClipsPage } from "@/components/rita-lessons/clips-page/PathClipsPage";

// A film & GIF stop of the lesson path, on a page of its own.
export const Route = createFileRoute("/path-clips/$itemId")({
  // The tab's title in the site's language: the root's bootstrap says which (cookie «ysmu-lang»).
  head: ({ matches }) => {
    const site = matches[0]?.loaderData as { language?: string } | undefined;
    const title = site?.language === "ar" ? "أفلام وGIF — Uzywa" : "Clips & GIFs — Uzywa";
    return { meta: [{ title }, { name: "robots", content: "noindex" }] };
  },
  component: ClipsRoute,
});

function ClipsRoute() {
  const { itemId } = Route.useParams();
  return (
    <RequireAuth what="this practice">
      <PathClipsPage itemId={itemId} />
    </RequireAuth>
  );
}
