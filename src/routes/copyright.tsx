import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { COPYRIGHT_EN } from "@/lib/copyright-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Copyright — Uzywa";
const DESCRIPTION =
  "Uzywa copyright: who owns the lessons and material, what you may do with them, the rules for what you upload, and how to report a copyright problem.";

export const Route = createFileRoute("/copyright")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: siteUrl("/copyright") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/copyright") }],
  }),
  component: () => (
    <LegalPage
      title="Copyright"
      lead="Who owns Uzywa's lessons and material, what you may do with them, and how to tell us about a copy of your work."
      content={COPYRIGHT_EN}
      current="/copyright"
    />
  ),
});
