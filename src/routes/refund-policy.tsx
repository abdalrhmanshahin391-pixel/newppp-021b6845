import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { REFUND_EN } from "@/lib/legal-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Refund Policy — Uzywa";
const DESCRIPTION =
  "Uzywa refund policy: a 14-day money-back guarantee on first payments, plus renewals and top-ups, refunded through Paddle.";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: siteUrl("/refund-policy") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/refund-policy") }],
  }),
  component: () => (
    <LegalPage
      title="Refund Policy"
      lead="A full refund within 14 days of your first payment, no reason needed, and how renewals and top-ups are handled."
      content={REFUND_EN}
      current="/refund-policy"
    />
  ),
});
