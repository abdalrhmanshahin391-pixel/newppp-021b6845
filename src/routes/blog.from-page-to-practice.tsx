import { createFileRoute } from "@tanstack/react-router";
import { BlogPage } from "@/components/blog/BlogPage";
import { siteUrl } from "@/lib/site";
export const Route = createFileRoute("/blog/from-page-to-practice")({
  head: () => ({
    meta: [
      { title: "From a page in a book to a phrase you can use | Uzywa" },
      {
        name: "description",
        content:
          "A simple way to take a sentence from your reading into your next conversation: pick one line you could say to someone you know and read it aloud.",
      },
      { property: "og:title", content: "From a page in a book to a phrase you can use" },
      {
        property: "og:description",
        content: "A simple way to take a sentence from your reading into your next conversation.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: siteUrl("/blog/from-page-to-practice") },
      { property: "og:image", content: siteUrl("/media/blog/library.jpg") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: siteUrl("/blog/from-page-to-practice") }],
  }),
  component: () => <BlogPage article />,
});
