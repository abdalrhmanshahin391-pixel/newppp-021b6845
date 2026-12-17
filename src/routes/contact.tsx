import { createFileRoute, Link } from "@tanstack/react-router";
import { Clock, CreditCard, Mail, MapPin } from "lucide-react";
import { LegalShell } from "@/components/LegalPage";
import {
  REFUND_DAYS,
  SELLER_CITY,
  SELLER_NAME,
  SITE_NAME,
  SUPPORT_EMAIL,
  SUPPORT_REPLY,
} from "@/lib/legal-content";
import { siteUrl } from "@/lib/site";

const TITLE = "Contact — Uzywa";
const DESCRIPTION =
  "Contact Uzywa support by email. Who runs Uzywa, how fast we reply, and where to get help with a payment or refund.";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: siteUrl("/contact") },
    ],
    links: [{ rel: "canonical", href: siteUrl("/contact") }],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <LegalShell
      title="Contact us"
      lead={`Questions about your account, a lesson, a payment or a refund? Write to us and a person will answer.`}
      current="/contact"
    >
      <div className="legal-cards">
        <section className="legal-card" aria-labelledby="contact-email">
          <Mail size={22} aria-hidden="true" />
          <h2 id="contact-email">Email support</h2>
          <p className="legal-card-strong">
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </p>
          <p>
            For help with your account, lessons, calls with Uzywa, billing and privacy requests.
            Please write from the email address on your account.
          </p>
        </section>
        <section className="legal-card" aria-labelledby="contact-time">
          <Clock size={22} aria-hidden="true" />
          <h2 id="contact-time">When we reply</h2>
          <p className="legal-card-strong">
            {SUPPORT_REPLY[0].toUpperCase() + SUPPORT_REPLY.slice(1)}
          </p>
          <p>We answer every message in English or Arabic, usually much sooner.</p>
        </section>
        <section className="legal-card" aria-labelledby="contact-billing">
          <CreditCard size={22} aria-hidden="true" />
          <h2 id="contact-billing">Payments and refunds</h2>
          <p>
            Our order process is conducted by our online reseller Paddle.com. Paddle.com is the
            Merchant of Record for all our orders. Paddle provides all customer service inquiries
            and handles returns.
          </p>
          <p>
            Ask us by email, or find your order at{" "}
            <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
              paddle.net
            </a>
            . Any payment can be refunded in full within {REFUND_DAYS} days, no reason needed.
          </p>
        </section>
        <section className="legal-card" aria-labelledby="contact-who">
          <MapPin size={22} aria-hidden="true" />
          <h2 id="contact-who">Who runs {SITE_NAME}</h2>
          <p className="legal-card-strong">{SELLER_NAME}</p>
          <p>{SELLER_CITY}</p>
        </section>
      </div>
      <section className="legal-help" aria-label="Policies">
        <div>
          <h2>Our policies</h2>
          <p>
            Read our <Link to="/terms">Terms of Service</Link>,{" "}
            <Link to="/refund-policy">Refund Policy</Link> and{" "}
            <Link to="/privacy-policy">Privacy Policy</Link>, or compare{" "}
            <Link to="/pricing">plans and prices</Link>.
          </p>
        </div>
      </section>
    </LegalShell>
  );
}
