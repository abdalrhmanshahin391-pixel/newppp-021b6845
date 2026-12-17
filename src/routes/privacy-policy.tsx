import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { PRIVACY_EN } from "@/lib/legal-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Privacy Policy — Uzywa";
const DESCRIPTION =
  "How Uzywa collects, uses and protects your personal data, and how to access or delete it.";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: siteUrl("/privacy-policy") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/privacy-policy") }],
  }),
  component: () => (
    <LegalPage
      title="Privacy Policy"
      lead="What personal data Uzywa collects, why we use it, who processes it, and the choices you have."
      content={PRIVACY_EN}
      current="/privacy-policy"
    />
  ),
});
