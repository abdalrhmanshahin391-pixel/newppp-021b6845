import { Link } from "@tanstack/react-router";
import { REFUND_DAYS } from "@/lib/legal-content";

/**
 * How billing works, in plain words right under the plans: currency and tax, renewal, cancelling,
 * refunds and who takes the payment. A payment provider's reviewer (and a learner) reads this before
 * the policies, so every line has to agree with the Terms and the Refund Policy.
 */
export function BillingTerms({ withoutVoice }: { withoutVoice: boolean }) {
  const link = "underline underline-offset-4 decoration-white/30 hover:text-white";
  return (
    <section
      aria-labelledby="billing-terms-title"
      className="pr-card mt-4 rounded-[24px] p-7"
      data-billing-terms
    >
      <h2
        id="billing-terms-title"
        className="text-[17px] font-medium leading-[1.4] tracking-[-0.01em]"
      >
        How billing works
      </h2>
      <ul className="mt-3 grid gap-2 text-[14px] leading-[1.55] text-white/65 md:grid-cols-2 md:gap-x-10">
        <li>Prices are in US dollars. Tax is added at checkout where it applies.</li>
        <li>
          {withoutVoice
            ? "Uzywa Lite renews at the end of the period you pick, and Books Reader every month, until you cancel."
            : "Plans renew every month until you cancel. Top-ups are paid once and never renew."}
        </li>
        <li>Cancel any time in Settings, with no fee. You keep your plan until the period ends.</li>
        <li>Every payment has a {REFUND_DAYS}-day money-back guarantee, with no reason needed.</li>
      </ul>
      <p className="mt-4 text-[13.5px] leading-[1.6] text-white/55">
        Dodo Payments is our reseller and Merchant of Record: it takes the payment and sends the
        receipt. Read the{" "}
        <Link to="/terms" className={link}>
          Terms of Service
        </Link>
        , the{" "}
        <Link to="/refund-policy" className={link}>
          Refund Policy
        </Link>{" "}
        and the{" "}
        <Link to="/privacy-policy" className={link}>
          Privacy Policy
        </Link>
        , or{" "}
        <Link to="/contact" className={link}>
          contact us
        </Link>
        .
      </p>
    </section>
  );
}
