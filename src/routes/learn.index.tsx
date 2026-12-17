import { createFileRoute } from "@tanstack/react-router";
import { LearnHome } from "@/components/learn/LearnHome";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/learn/")({
  head: () => ({
    meta: [
      { title: "Start learning — Uzywa" },
      {
        name: "description",
        content:
          "Start learning English or German on Uzywa: talk freely with an AI voice tutor that corrects you gently, take short lessons with clear goals and review your words as flashcards.",
      },
      { property: "og:title", content: "Start learning — Uzywa" },
      {
        property: "og:description",
        content: "Free conversation, short lessons and flashcards, all in one place.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl("/learn") },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: siteUrl("/learn") }],
  }),
  component: LearnHome,
});
