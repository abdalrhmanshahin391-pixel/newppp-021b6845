import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import { ProHeader } from "@/components/home/procreate/ProHeader";
import { supabase } from "@/integrations/supabase/legacy-client";
import { useAuth } from "@/hooks/useAuth";
import { useBookStore } from "@/hooks/useBookStore";
import { SUPPORT_EMAIL } from "@/lib/legal-content";

import { activatePlanAfterCheckout } from "@/lib/plans.functions";
import { saveCheckoutPaymentMethod } from "@/lib/subscription.functions";

export const Route = createFileRoute("/checkout/success")({
  head: () => ({
    meta: [
      { title: "Payment successful — Uzywa" },
      {
        name: "description",
        content: "Your Uzywa purchase is confirmed and your study plan is being activated.",
      },
      { property: "og:title", content: "Payment successful — Uzywa" },
      { property: "og:description", content: "Your Uzywa purchase is confirmed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>) => ({
    plan: typeof search.plan === "string" ? search.plan : "",
    free: search.free === "true" || search.free === true,
    // An Emith top-up was bought: requests are added, the plan stays as it is.
    pack: search.pack === "1" || search.pack === 1 || search.pack === true,
    // Extra call time (call_time_packs).
    time: search.time === "1" || search.time === 1 || search.time === true,
    // One of Uzywa's own books (book_products): its slug.
    book:
      typeof search.book === "string" && /^[a-z0-9_]{3,40}$/.test(search.book) ? search.book : "",
  }),
  component: SuccessPage,
});

function SuccessPage() {
  const { plan: slug, free: isFree, pack: isPack, time: isTime, book } = Route.useSearch();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [polling, setPolling] = useState(true);
  const [granted, setGranted] = useState(false);

  // A book: the payment's notification opens it, usually within seconds. Read the section again
  // until it says the book is this learner's.
  const store = useBookStore(Boolean(book && user));
  const bought = store.items.find(({ offer }) => offer.slug === book && offer.owned)?.offer ?? null;
  const rereadStore = store.refetch;
  useEffect(() => {
    if (!book || !user || bought) return;
    let left = 15;
    const timer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(timer);
        setPolling(false);
      } else void rereadStore();
    }, 2000);
    return () => clearInterval(timer);
  }, [book, user, bought, rereadStore]);

  useEffect(() => {
    if (!user) {
      setPolling(false);
      return;
    }
    // A book is followed above; no plan changes.
    if (book) return;
    let cancelled = false;

    // Immediately trigger server plan activation so the user doesn't have to wait on webhooks
    if (slug) {
      void activatePlanAfterCheckout({ data: { planSlug: slug } })
        .then(() => {
          if (!cancelled) {
            setGranted(true);
            setPolling(false);
            void qc.invalidateQueries({ queryKey: ["my-plan-usage"] });
            void qc.invalidateQueries({ queryKey: ["service-access"] });
            void qc.invalidateQueries({ queryKey: ["my-subscription"] });
            void qc.invalidateQueries({ queryKey: ["my-payment-methods"] });
          }
        })
        .catch((err) => {
          console.warn("Immediate plan activation attempt:", err);
        });
    }

    // Save payment method used in checkout if present in session
    try {
      if (typeof window !== "undefined" && window.sessionStorage) {
        const raw = window.sessionStorage.getItem("rita_last_payment_method");
        if (raw) {
          const parsed = JSON.parse(raw);
          window.sessionStorage.removeItem("rita_last_payment_method");
          void saveCheckoutPaymentMethod({ data: parsed }).catch((err) =>
            console.warn("saveCheckoutPaymentMethod from success page failed:", err),
          );
        }
      }
    } catch (e) {
      console.warn("Failed reading cached payment method:", e);
    }

    let attempts = 0;
    const tick = async () => {
      if (cancelled) return;
      attempts++;
      const { data } = await (supabase.from as any)("user_plans")
        .select("plan_slug")
        .eq("user_id", user.id)
        .maybeSingle();
      const ok = slug ? (data as any)?.plan_slug === slug : !!(data as any)?.plan_slug;
      if (cancelled) return;
      if (ok) {
        setGranted(true);
        setPolling(false);
        return;
      }
      if (attempts < 15) setTimeout(tick, 1500);
      else setPolling(false);
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [user, slug, book]);

  return (
    <div
      className="rita-cream min-h-screen bg-black text-white"
      style={{ fontFamily: "var(--font-grotesk)" }}
    >
      <ProHeader variant="solid" />

      <main className="mx-auto max-w-[560px] px-6 pb-28 pt-28 text-center md:px-10">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-white/10 bg-white/[0.06]">
          <CheckCircle2 className="rita-accent h-8 w-8" />
        </div>
        <h1 className="mt-7 text-[28px] font-semibold leading-[1.1] md:text-[34px]">
          {isFree ? "Plan activated!" : "Payment received"}
        </h1>
        <p className="mt-4 text-[16px] leading-[1.6] text-white/50">
          {isFree
            ? "Congratulations! Your plan has been unlocked and added to your Uzywa account with zero payment required."
            : "Thank you — a receipt is on its way to your email from Dodo Payments, our payment partner."}
        </p>

        <div className="mt-9 rounded-[28px] border border-white/10 bg-[#0b0b0f] p-7 text-left">
          {book ? (
            <div className="grid gap-4">
              <p
                className="flex items-center gap-3 text-[15.5px] font-semibold text-white"
                role="status"
              >
                {!bought && polling && <Loader2 className="h-4 w-4 animate-spin" />}
                {bought
                  ? "Your book is ready. It's yours to keep."
                  : polling
                    ? "Opening your book…"
                    : "Your payment went through. The book can take a minute to open; you'll find it in the library."}
              </p>
              {bought ? (
                <Link
                  to="/books/$bookId/read"
                  params={{ bookId: bought.bookId }}
                  className="rita-btn rita-btn-primary gap-2 self-start"
                >
                  Read it now <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                !polling && (
                  <Link to="/books" className="rita-btn rita-btn-secondary gap-2 self-start">
                    Library <ArrowRight className="h-4 w-4" />
                  </Link>
                )
              )}
            </div>
          ) : polling && !granted ? (
            <p className="flex items-center gap-3 text-[15px] font-semibold text-white/50">
              <Loader2 className="h-4 w-4 animate-spin" /> Activating your plan…
            </p>
          ) : granted ? (
            <div className="grid gap-4">
              <p className="text-[15.5px] font-semibold text-white">
                {isTime
                  ? "Your extra call time is added. It's used after your plan's daily minutes."
                  : isPack
                    ? "Your Emith requests are added."
                    : "Your plan is ready."}
              </p>
              <Link to="/" className="rita-btn rita-btn-primary gap-2 self-start">
                Go to Home <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 text-[15px] text-white/55">
              <p>
                Your payment went through. The plan can take a few seconds to appear — refresh this
                page in a moment, or open your account.
              </p>
              <Link
                to="/settings"
                search={{ section: "plan" }}
                className="rita-btn rita-btn-secondary gap-2 self-start"
              >
                My plan <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        <p className="mt-6 text-[13px] text-white/35">
          Need help?{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="rita-accent hover:underline">
            {SUPPORT_EMAIL}
          </a>{" "}
          — we reply within 2 working days.
        </p>
      </main>
    </div>
  );
}
