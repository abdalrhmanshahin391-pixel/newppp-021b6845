import { createFileRoute } from "@tanstack/react-router";
import { RequireSignIn } from "@/components/study/RequireSignIn";
import { RepeatPage } from "@/components/repeat/RepeatPage";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/repeat")({
  head: () => ({
    meta: [
      { title: "Repeat — Uzywa" },
      {
        name: "description",
        content:
          "Repeat: Uzywa says an English sentence out loud and you say it back. Every word you get right is marked, ten sentences a round.",
      },
      { property: "og:url", content: siteUrl("/repeat") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/repeat") }],
  }),
  component: () => (
    <RequireSignIn>
      <RepeatPage />
    </RequireSignIn>
  ),
});
