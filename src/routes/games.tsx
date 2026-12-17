import { createFileRoute } from "@tanstack/react-router";
import { GamesPage } from "@/components/games/GamesPage";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/games")({
  head: () => ({
    meta: [
      { title: "Games — Uzywa" },
      {
        name: "description",
        content:
          "Learning games on Uzywa: Wordcraft, a word-path game for new English words, and Pairs, a matching game made from your own flashcards.",
      },
      { property: "og:title", content: "Games — Uzywa" },
      {
        property: "og:description",
        content: "Word games for language learners: Wordcraft and Pairs.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl("/games") },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: siteUrl("/games") }],
  }),
  component: GamesPage,
});
