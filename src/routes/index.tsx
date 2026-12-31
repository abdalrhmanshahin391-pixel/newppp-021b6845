import { createFileRoute } from "@tanstack/react-router";
import { ProHome } from "@/components/home/procreate/ProHome";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Uzywa: language lessons from A1 to C1" },
      {
        name: "description",
        content:
          "Learn German, English, French, Spanish, Armenian, Japanese or Korean with lessons from A1 to C1, books at your level, flashcards, games and speaking practice with an AI tutor.",
      },
      { property: "og:title", content: "Uzywa: language lessons from A1 to C1" },
      {
        property: "og:description",
        content:
          "Short language lessons, books at your level, flashcards, and speaking practice with an AI tutor.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl("/") },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content:
          siteUrl("/__l5e/assets-v1/e715e252-b093-484d-98d9-8e3144845769/home-ipad-restored.webp"),
      },
      {
        name: "twitter:image",
        content:
          siteUrl("/__l5e/assets-v1/e715e252-b093-484d-98d9-8e3144845769/home-ipad-restored.webp"),
      },
    ],
    links: [
      { rel: "canonical", href: siteUrl("/") },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="rita-cream edith-light edith-premium min-h-screen bg-black text-white">
      <ProHome />
    </div>
  );
}
