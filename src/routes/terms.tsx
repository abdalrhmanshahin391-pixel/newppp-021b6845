import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { TERMS_EN } from "@/lib/legal-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Terms of Service — Uzywa";
const DESCRIPTION =
  "Uzywa terms of service: plans and prices in USD, monthly renewal, cancellation, refunds through Dodo Payments, and the rules of use.";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: siteUrl("/terms") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/terms") }],
  }),
  component: () => (
    <LegalPage
      title="Terms of Service"
      lead="The agreement between you and Uzywa: what you get, how billing and renewals work, and the rules for using the service."
      content={TERMS_EN}
      current="/terms"
    />
  ),
});
