import { createFileRoute } from "@tanstack/react-router";
import { ProHome } from "@/components/home/procreate/ProHome";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Uzywa: learn a language by speaking it" },
      {
        name: "description",
        content:
          "Speak English or German out loud with Uzywa, an AI voice tutor that explains in Jordanian Arabic or in English. Lessons, books at your level and flashcards in one place.",
      },
      { property: "og:title", content: "Uzywa: learn a language by speaking it" },
      {
        property: "og:description",
        content:
          "Speak a new language with an AI voice tutor, short lessons, books at your level and flashcards.",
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
