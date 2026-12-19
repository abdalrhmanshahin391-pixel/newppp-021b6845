import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/study/RequireAuth";
import { PathQuizPage } from "@/components/rita-lessons/quiz-page/PathQuizPage";

// The quiz of a path quiz stop (Lecture Lab questions), on a page of its own.
export const Route = createFileRoute("/path-quiz/$itemId")({
  // The tab's title in the site's language: the root's bootstrap says which (cookie «ysmu-lang»).
  head: ({ matches }) => {
    const site = matches[0]?.loaderData as { language?: string } | undefined;
    const title = site?.language === "ar" ? "اختبار — Uzywa" : "Quiz — Uzywa";
    return { meta: [{ title }, { name: "robots", content: "noindex" }] };
  },
  component: QuizRoute,
});

function QuizRoute() {
  const { itemId } = Route.useParams();
  return (
    <RequireAuth what="this quiz">
      <PathQuizPage itemId={itemId} />
    </RequireAuth>
  );
}
