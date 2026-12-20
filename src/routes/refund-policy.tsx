import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { REFUND_DAYS, REFUND_EN } from "@/lib/legal-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Refund Policy — Uzywa";
const DESCRIPTION = `Uzywa refund policy: a ${REFUND_DAYS}-day money-back guarantee on every payment, first payments, renewals and top-ups alike, refunded through Dodo Payments.`;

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
      lead={`A full refund within ${REFUND_DAYS} days of any payment, no reason needed, for first payments, renewals and top-ups.`}
      content={REFUND_EN}
      current="/refund-policy"
    />
  ),
});
