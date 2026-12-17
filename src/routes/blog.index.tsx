import { createFileRoute } from "@tanstack/react-router";
import { BlogPage } from "@/components/blog/BlogPage";
import { siteUrl } from "@/lib/site";
export const Route = createFileRoute("/blog/")({
  head: () => ({
    meta: [
      { title: "Blog | Uzywa" },
      {
        name: "description",
        content:
          "The Uzywa blog: short, practical ideas for learning a language by reading and speaking it.",
      },
      { property: "og:title", content: "Blog | Uzywa" },
      {
        property: "og:description",
        content: "Short, practical ideas for learning a language by reading and speaking it.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl("/blog") },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: siteUrl("/blog") }],
  }),
  component: () => <BlogPage />,
});
