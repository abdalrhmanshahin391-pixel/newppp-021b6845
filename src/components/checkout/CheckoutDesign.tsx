// The checkout in two halves, like a hosted card checkout, in the home page's language: a dark order
// summary with the home hero's field of marks (white here) and the payment step on white.
// The card is taken by Dodo Payments' secure form, shown inside the white half of this page (Dodo's
// inline checkout, in our colours: CHECKOUT_LOOK). Dodo is the Merchant of Record; the form is
// Dodo's own frame, so our page never sees card details. Our server opens a checkout for the order
// (startCheckout) and the form loads it; after paying, Dodo brings the learner to
// /checkout/success, and the webhook gives what was bought. Only credit and debit cards are
// offered. Tax comes from the buyer's country: the form tells us the figures (checkout.breakdown)
// and the summary shows them. A promotion code typed here opens the form again with the code.
// If the form cannot load, a button opens the same checkout as Dodo's own page instead.
// The same page sells an Emith top-up (?pack=emith_pack_500): one pack of requests on top of a plan,
// for subscribers only. Every pack on sale can be picked here; the plan stays as it is, and the
// learner may buy again whenever they like. A pack's price has a service fee in it (EMITH_FEE_CENTS):
// the whole price is shown everywhere, with the fee on a line of its own. An old link (250 a step)
// opens on the nearest pack.
// It also sells extra call time (?time=call_hour&qty=3): hours of calls on top of a plan with calls
// (not Books Reader or Uzywa Lite), an hour for $3 a step, chosen here with − / +.
// And one of Uzywa's own books (?book=woerter_alltag), bought once: no plan needed, no quantity.
// A learner who already pays for a plan and picks another one is not sold a second subscription:
// the page shows what is due today and changes the running subscription instead (switchMyPlan).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronDown, Loader2, Lock, Minus, Plus, X } from "lucide-react";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { useDotField } from "@/components/page-hero/useDotField";
import { useAuth } from "@/hooks/useAuth";
import { useBookStore } from "@/hooks/useBookStore";
import { listEmithPacks, myEmithTopUp } from "@/lib/emith-packs.functions";
import { askedPack, clampSteps, maxSteps, packPrice, packsOnSale } from "@/lib/emith-packs";
import { listCallTimePacks, myCallTimeTopUp } from "@/lib/call-time-packs.functions";
import { hoursFigure, hoursWords, timeStepsTotal } from "@/lib/call-time-packs";
import { listPlans } from "@/lib/plans.functions";
import { adminSendOneToDodo } from "@/lib/plans-admin.functions";
import type { PayEnv } from "@/lib/dodo-payments";
import {
  checkoutInfo,
  startCheckout,
  switchMyPlan,
  type CheckoutStart,
  type NotOnSaleReason,
} from "@/utils/payments.functions";
import { periodName, periodWords, planBillingMonths } from "@/lib/plan-billing";
import { REFUND_DAYS } from "@/lib/legal-content";
import "./checkout.css";

type Rung = {
  slug: string;
  name: string;
  price_cents: number;
  currency?: string;
  free_talk_seconds: number;
  free_talk_period: "monthly" | "lifetime" | "daily";
  max_emith_requests?: number | null;
  /** How often it renews: 1 month, or 3, 7 or 12 for the plans without voice. */
  billing_months?: number;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };
const money = (cents: number, currency = "USD") =>
  `${SYMBOL[currency] ?? `${currency} `}${(cents / 100).toFixed(2)}`;
const shortName = (name: string) => name.replace(/^Uzywa\s+/i, "") || name;

type Phase = "signin" | "loading" | "ready" | "error" | "switch" | "redirecting";

/**
 * Dodo's form in this page: being prepared, loading, shown, being paid, or (when it cannot load)
 * replaced by a button to Dodo's own page.
 */
type Frame = "off" | "creating" | "loading" | "open" | "paying" | "fallback";
/** The totals Dodo's form works out for the buyer's country (cents, in `currency`). */
type Breakdown = {
  subTotal: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
};
type DodoCheckoutSdk = (typeof import("dodopayments-checkout"))["DodoPayments"];

const FRAME_ID = "co-dodo";
/** How long the form may take to show before the button to Dodo's own page is offered. */
const FRAME_WAIT_MS = 20_000;

const cents = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/** The figures in a checkout.breakdown event, or null when they are not there. */
function readBreakdown(data: Record<string, unknown> | undefined): Breakdown | null {
  const m = (data?.message ?? data) as Record<string, unknown> | undefined;
  if (!m || typeof m !== "object") return null;
  const currency = String(m.finalTotalCurrency ?? m.currency ?? "").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return null;
  const total = cents(m.finalTotal ?? m.total);
  return {
    subTotal: cents(m.subTotal),
    discount: cents(m.discount),
    tax: cents(m.tax),
    total,
    currency,
  };
}

/** Shown only to admins on the checkout, so the reason a plan can't be sold is visible here. */
const ADMIN_SALE_HINTS: Record<NotOnSaleReason, string> = {
  no_price:
    "this plan has no Dodo product saved for this payment mode. Open Admin > Plans and press 'Send plans to Dodo', then try again.",
  not_in_catalog:
    "the saved Dodo product is not in the connected Dodo account for this mode. Press 'Send plans to Dodo' in Admin > Plans.",
  inactive:
    "the Dodo product for this plan is archived. Unarchive it in Dodo, or press 'Send plans to Dodo' in Admin > Plans.",
  unreachable:
    "Dodo refused or did not answer. Check the secrets DODO_PAYMENTS_API_KEY and DODO_PAYMENTS_ENVIRONMENT (the key must belong to that mode).",
};

export function CheckoutDesign({
  slug,
  pack = "",
  time = "",
  book = "",
  qty = 1,
  billing = "three_months",
}: {
  slug: string;
  pack?: string;
  /** Extra call time (call_time_packs) instead of a plan. */
  time?: string;
  /** One of Uzywa's own books (book_products) instead of a plan. */
  book?: string;
  /** Hours of call time asked for (from the pricing page); changed here with − / +. */
  qty?: number;
  /** The period asked for on the pricing page (Uzywa plans are monthly). */
  billing?: string;
}) {
  const { user, loading: authLoading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const fetchPlans = useServerFn(listPlans);
  const { data, isLoading: plansLoading } = useQuery({
    queryKey: ["plans"],
    staleTime: 60_000,
    queryFn: async () => (await fetchPlans()) as unknown as Rung[],
  });
  // An Emith top-up instead of a plan: what is sold, and whether this learner may buy it.
  const fetchPacks = useServerFn(listEmithPacks);
  const fetchTopUp = useServerFn(myEmithTopUp);
  const packs = useQuery({
    queryKey: ["emith-packs"],
    staleTime: 60_000,
    enabled: Boolean(pack),
    queryFn: () => fetchPacks(),
  });
  const access = useQuery({
    queryKey: ["emith-top-up", user?.id ?? "anon"],
    enabled: Boolean(pack && user),
    queryFn: () => fetchTopUp(),
  });
  const packsHere = packsOnSale(packs.data);
  const [packPicked, setPackPicked] = useState("");
  const topUp = pack ? (askedPack(packs.data, packPicked || pack, qty) ?? undefined) : undefined;
  // Extra call time instead: what is sold, and whether this learner's plan has calls.
  const wantsTime = Boolean(time && !pack);
  const fetchTimePacks = useServerFn(listCallTimePacks);
  const fetchTimeAccess = useServerFn(myCallTimeTopUp);
  const timePacks = useQuery({
    queryKey: ["call-time-packs"],
    staleTime: 60_000,
    enabled: wantsTime,
    queryFn: () => fetchTimePacks(),
  });
  const timeAccess = useQuery({
    queryKey: ["call-time-top-up", user?.id ?? "anon"],
    enabled: Boolean(wantsTime && user),
    queryFn: () => fetchTimeAccess(),
  });
  const timePack = wantsTime ? (timePacks.data ?? []).find((p) => p.slug === time) : undefined;
  // A book instead: its name, cover and price, and whether this learner has it already.
  const wantsBook = Boolean(book && !pack && !time);
  const store = useBookStore(wantsBook);
  const offered = wantsBook ? store.items.find(({ offer }) => offer.slug === book) : undefined;
  const bookOffer = offered?.offer.locked ? offered.offer : undefined;
  const ownsBook = Boolean(offered?.offer.owned);
  const bookText = (key: string) => {
    const value = offered?.row[key];
    return typeof value === "string" ? value : "";
  };
  const [stepsAsked, setSteps] = useState(qty);
  // Emith packs and books are bought one at a time; call time in steps of an hour.
  const steps = timePack ? clampSteps(timePack, stepsAsked) : 1;
  const timeOrder = timePack ? timeStepsTotal(timePack, steps) : null;
  // Signed in on a free plan: top-ups are for subscribers; call time for plans with calls.
  const notSubscribed = Boolean(topUp && user && access.data && !access.data.canBuy);
  const noCallPlan = Boolean(timePack && user && timeAccess.data && !timeAccess.data.canBuy);
  const isLoading = pack
    ? packs.isLoading
    : wantsTime
      ? timePacks.isLoading
      : wantsBook
        ? store.loading
        : plansLoading;
  // The paid plans with daily call time, cheapest first: Uzywa, Plus, Pro, Max. Books Reader (no
  // calls) can be bought here too, but is not one of the switcher's steps.
  const paid = useMemo(() => (data ?? []).filter((p) => p.price_cents > 0), [data]);
  const rungs = useMemo(
    () =>
      paid
        .filter((p) => p.free_talk_period === "daily" && p.free_talk_seconds > 0)
        .sort((a, b) => a.price_cents - b.price_cents),
    [paid],
  );
  const plan = paid.find((p) => p.slug === slug) ?? rungs[0];
  const onLadder = Boolean(plan && rungs.some((p) => p.slug === plan.slug));
  const currency =
    (pack
      ? topUp?.currency
      : wantsTime
        ? timePack?.currency
        : wantsBook
          ? bookOffer?.currency
          : plan?.currency) ?? "USD";
  const price = plan ? money(plan.price_cents, currency) : "";

  const summary = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef({ input: 0, output: 0 });
  useDotField(summary, canvas, "#ffffff");

  const [details, setDetails] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [promo, setPromo] = useState("");
  const [promoNote, setPromoNote] = useState("");

  // ------------------------------------------------------------------ Dodo Payments
  const getInfo = useServerFn(checkoutInfo);
  const openCheckout = useServerFn(startCheckout);
  const changePlan = useServerFn(switchMyPlan);
  const sendToDodo = useServerFn(adminSendOneToDodo);
  // Admins only: make the missing Dodo product for this item from here, then open the order again.
  const [making, setMaking] = useState(false);
  const [makeNote, setMakeNote] = useState("");
  const [env, setEnv] = useState<PayEnv | null>(null);
  const [phase, setPhase] = useState<Phase>("signin");
  const [error, setError] = useState("");
  const [saleReason, setSaleReason] = useState<NotOnSaleReason | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Dodo's form in the white half (see Frame), the session it shows and the totals it reports.
  const [frame, setFrame] = useState<Frame>("off");
  const [frameError, setFrameError] = useState("");
  const [frameAttempt, setFrameAttempt] = useState(0);
  const [sessionUrl, setSessionUrl] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<Breakdown | null>(null);
  const sdk = useRef<DodoCheckoutSdk | null>(null);
  // A running subscription, when this learner already pays for a plan.
  const [currentPlan, setCurrentPlan] = useState<string | null>(null);
  const [switchDue, setSwitchDue] = useState<{ cents: number; currency: string } | null>(null);
  const [switching, setSwitching] = useState(false);
  const [samePlan, setSamePlan] = useState(false);
  // The promotion code the learner applied; Dodo checks it when the payment page opens.
  const [appliedCode, setAppliedCode] = useState<string | null>(null);

  const item = pack
    ? topUp
      ? ({ kind: "pack", slug: topUp.slug } as const)
      : null
    : wantsTime
      ? timePack
        ? ({ kind: "time", slug: timePack.slug } as const)
        : null
      : wantsBook
        ? bookOffer && !ownsBook
          ? ({ kind: "book", slug: bookOffer.slug } as const)
          : null
        : plan
          ? ({ kind: "plan", slug: plan.slug } as const)
          : null;
  const itemKey = item ? `${item.kind}:${item.slug}` : "";
  // A top-up waits until we know this learner may buy one.
  const packReady = pack
    ? access.isFetched && !notSubscribed
    : wantsTime
      ? timeAccess.isFetched && !noCallPlan
      : true;

  // Check this plan or top-up can be bought (again when the plan or the learner changes).
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPhase("signin");
      return;
    }
    if (!item || !packReady) return;
    let cancelled = false;
    (async () => {
      setPhase("loading");
      setError("");
      setSaleReason(null);
      setSwitchDue(null);
      setSamePlan(false);
      try {
        const res = await getInfo({ data: { kind: item.kind, slug: item.slug } });
        if (cancelled) return;
        if (!res.ok) {
          setError(res.error);
          setSaleReason(res.reason ?? null);
          setPhase("error");
          return;
        }
        setEnv(res.environment);
        if (item.kind === "plan" && res.currentPlan !== null) {
          setCurrentPlan(res.currentPlan);
          setPhase("switch");
          const preview = await changePlan({ data: { planSlug: item.slug, preview: true } });
          if (cancelled) return;
          if (!preview.ok) setError(preview.error);
          else if (preview.samePlan) setSamePlan(true);
          else setSwitchDue({ cents: preview.dueTodayCents, currency: preview.currency });
          return;
        }
        setCurrentPlan(null);
        setPhase("ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "The payment step could not open.");
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, itemKey, packReady, billing, attempt]);

  // Coming back from Dodo's page with the browser's Back button: let the button work again.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setPhase((p) => (p === "redirecting" ? "ready" : p));
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // A refusal from our server or Dodo: a bad promotion code goes back to the code field; anything
  // else is shown (with the reason, for admins).
  const refused = (res: Exclude<CheckoutStart, { ok: true }>) => {
    if ("badCode" in res) {
      setAppliedCode(null);
      setPromoOpen(true);
      setPromoNote(res.error);
      setFrameAttempt((n) => n + 1);
    } else {
      setError(res.error);
      setSaleReason(res.reason ?? null);
    }
  };

  // Dodo's form, in the white half: a checkout for this order (again when the order, the number
  // of steps or the code changes), loaded into #co-dodo. It reports when it is shown, the totals,
  // errors and the move to the success page; a form that does not show leaves a button instead.
  const quantity = item?.kind === "plan" ? 1 : steps;
  const frameWanted = phase === "ready" && Boolean(item) && !notSubscribed && !noCallPlan;
  useEffect(() => {
    if (!frameWanted || !item) {
      setFrame("off");
      return;
    }
    let cancelled = false;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    setFrame("creating");
    setFrameError("");
    setBreakdown(null);
    setSessionUrl(null);
    // A short pause, so tapping − / + several times opens one checkout, not one per tap.
    const start = setTimeout(async () => {
      try {
        const res = await openCheckout({
          data: {
            kind: item.kind,
            slug: item.slug,
            quantity,
            ...(appliedCode ? { discountCode: appliedCode } : {}),
          },
        });
        if (cancelled) return;
        if (!res.ok) {
          refused(res);
          setFrame("off");
          return;
        }
        setSessionUrl(res.url);
        if (appliedCode) setPromoNote(`Code ${appliedCode} is applied.`);
        setFrame("loading");
        const { DodoPayments } = await import("dodopayments-checkout");
        if (cancelled) return;
        sdk.current = DodoPayments;
        DodoPayments.Initialize({
          mode: res.mode,
          displayType: "inline",
          onEvent: (event) => {
            if (cancelled) return;
            switch (event.event_type) {
              case "checkout.opened":
              case "checkout.form_ready":
                setFrame((f) => (f === "loading" ? "open" : f));
                break;
              case "checkout.breakdown": {
                const next = readBreakdown(event.data);
                if (next) setBreakdown(next);
                break;
              }
              case "checkout.error": {
                const m = (event.data?.message ?? "") as unknown;
                setFrameError(
                  typeof m === "string" && m.length < 200
                    ? m
                    : "The payment did not go through. Nothing was charged; please try again.",
                );
                break;
              }
              case "checkout.redirect":
                setFrame("paying");
                break;
              case "checkout.link_expired":
                setFrameAttempt((n) => n + 1);
                break;
            }
          },
        });
        DodoPayments.Checkout.open({
          checkoutUrl: res.url,
          elementId: FRAME_ID,
          options: {
            showTimer: false,
            payButtonText: item.kind === "plan" ? "Subscribe" : "Pay",
          },
        });
        watchdog = setTimeout(() => {
          if (!cancelled) setFrame((f) => (f === "loading" ? "fallback" : f));
        }, FRAME_WAIT_MS);
      } catch {
        if (!cancelled) setFrame("fallback");
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(start);
      clearTimeout(watchdog);
      try {
        if (sdk.current?.Checkout.isOpen()) sdk.current.Checkout.close();
      } catch {
        // Already gone.
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameWanted, itemKey, quantity, appliedCode, frameAttempt, user?.id]);

  /** When the form cannot show: the same checkout as Dodo's own page. */
  const payOnDodo = async () => {
    if (!item || phase !== "ready") return;
    setPhase("redirecting");
    setError("");
    try {
      if (sessionUrl) {
        window.location.assign(sessionUrl);
        return;
      }
      const res = await openCheckout({
        data: {
          kind: item.kind,
          slug: item.slug,
          quantity,
          ...(appliedCode ? { discountCode: appliedCode } : {}),
        },
      });
      if (res.ok) {
        window.location.assign(res.url);
        return;
      }
      refused(res);
      setPhase("ready");
    } catch {
      setError("The secure payment page could not open. Nothing was charged; please try again.");
      setPhase("ready");
    }
  };

  /** Admins: send this one item to Dodo (as Admin > Plans does), then open the order again. */
  const makeProduct = async () => {
    if (!item) return;
    setMaking(true);
    setMakeNote("");
    try {
      const res = await sendToDodo({ data: { kind: item.kind, slug: item.slug } });
      if (res.sync.failed.length > 0) {
        setMakeNote(res.sync.failed.map((f) => f.reason).join("; "));
        return;
      }
      setMakeNote(res.sync.done.join("; "));
      setError("");
      setSaleReason(null);
      setAttempt((n) => n + 1);
      setFrameAttempt((n) => n + 1);
    } catch (e) {
      setMakeNote(e instanceof Error ? e.message : "Could not reach Dodo.");
    } finally {
      setMaking(false);
    }
  };

  const applyPromo = () => {
    const code = promo.trim().toUpperCase();
    if (!code) return;
    if (!user) return signIn();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code)) {
      setPromoNote("That code does not work for this order.");
      return;
    }
    setAppliedCode(code);
    setPromoNote(`Checking code ${code}…`);
  };

  const removePromo = () => {
    setPromoOpen(false);
    setPromo("");
    setPromoNote("");
    setAppliedCode(null);
  };

  const confirmSwitch = async () => {
    if (!plan) return;
    setSwitching(true);
    setError("");
    try {
      const res = await changePlan({ data: { planSlug: plan.slug, preview: false } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      window.location.assign(`/checkout/success?plan=${plan.slug}`);
    } catch {
      setError("Your plan did not change. Please try again.");
    } finally {
      setSwitching(false);
    }
  };

  const signIn = () =>
    navigate({
      to: "/login",
      search: {
        next: pack
          ? `/checkout?pack=${topUp?.slug ?? pack}`
          : wantsTime
            ? `/checkout?time=${time}${steps > 1 ? `&qty=${steps}` : ""}`
            : wantsBook
              ? `/checkout?book=${book}`
              : `/checkout?plan=${plan?.slug ?? slug}`,
      } as never,
    });

  const choose = (next: string) =>
    navigate({
      to: "/checkout",
      search: { plan: next, billing } as never,
      replace: true,
    });

  const currentName =
    (currentPlan && (data ?? []).find((p) => p.slug === currentPlan)?.name) || "your plan";

  const minutes = plan ? Math.round(plan.free_talk_seconds / 60) : 0;
  // The plan's own period: Uzywa every month, the plans without voice every 3, 7 or 12 months.
  const monthly = !plan || planBillingMonths(plan) === 1;
  const period = periodWords(plan);
  const [perWord, ...perRest] = period.charge.split(" ");
  const groq =
    plan?.max_emith_requests === null || plan?.max_emith_requests === undefined
      ? "Unlimited"
      : plan.max_emith_requests.toLocaleString("en-US");

  // Subtotal, promotion code, tax and total: the same for a plan and a top-up. Tax depends on the
  // buyer's country, so Dodo's payment page works it out (and takes off a promotion code there).
  // An Emith top-up's service fee (`fee`) is part of the subtotal and has its own line above it.
  const orderLines = (listTotal: string, fee?: string) => {
    return (
      <div className="co-lines">
        {fee && (
          <div className="co-line">
            <span>Service fee</span>
            <span>{fee}</span>
          </div>
        )}
        <div className="co-line">
          <span>Subtotal</span>
          <span>{listTotal}</span>
        </div>
        {phase !== "switch" &&
          (promoOpen ? (
            <div className="co-promo">
              <input
                value={promo}
                onChange={(e) => setPromo(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyPromo();
                }}
                placeholder="Promotion code"
                aria-label="Promotion code"
                maxLength={32}
                autoFocus
              />
              <button
                type="button"
                className="co-promo-apply"
                disabled={!promo.trim() || promo.trim().toUpperCase() === appliedCode}
                onClick={applyPromo}
              >
                Apply
              </button>
              <button
                type="button"
                className="co-promo-x"
                aria-label="Remove promotion code"
                onClick={removePromo}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <button type="button" className="co-promo-open" onClick={() => setPromoOpen(true)}>
              Add promotion code
            </button>
          ))}
        {promoNote && (
          <p className="co-promo-note" role="status">
            {promoNote}
          </p>
        )}
        {phase !== "switch" && breakdown && breakdown.discount > 0 && (
          <div className="co-line">
            <span>Discount</span>
            <span>−{money(breakdown.discount, breakdown.currency)}</span>
          </div>
        )}
        {phase !== "switch" && (
          <div className={breakdown ? "co-line" : "co-line co-muted"}>
            <span>Tax</span>
            <span>
              {breakdown
                ? money(breakdown.tax, breakdown.currency)
                : "Worked out from your country"}
            </span>
          </div>
        )}
        <div className="co-line co-total">
          <span>Total due today</span>
          <span>
            {phase === "switch" && switchDue
              ? money(switchDue.cents, switchDue.currency)
              : breakdown
                ? money(breakdown.total, breakdown.currency)
                : appliedCode
                  ? `${listTotal} before your code`
                  : listTotal}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="co">
      {/* ------------------------------------------------------------ the order, dark */}
      <section ref={summary} className="co-sum" data-open={details ? "on" : undefined}>
        <canvas ref={canvas} className="co-field" aria-hidden="true" />
        <div className="co-sum-in">
          <div className="co-brand">
            <Link
              to={wantsBook ? "/books" : "/pricing"}
              className="co-back"
              aria-label={wantsBook ? "Back to the library" : "Back to plans"}
            >
              <ArrowLeft size={18} />
            </Link>
            <span className="co-cube" aria-hidden="true">
              <RitaCube levelsRef={levels} mode="idle" label="" />
            </span>
            <span className="co-brand-name">Uzywa</span>
          </div>

          {isLoading && !(pack ? topUp : wantsTime ? timePack : wantsBook ? bookOffer : plan) ? (
            <div className="co-skeleton" aria-label="Loading your order" />
          ) : pack ? (
            !topUp ? (
              <p className="co-empty">
                This top-up is not on sale right now. <Link to="/pricing">See the plans</Link>.
              </p>
            ) : (
              <>
                <h1 className="co-sub">Top up Emith</h1>
                <div className="co-price-row">
                  <p className="co-price">
                    <span key={topUp.price_cents} className="co-price-num">
                      {money(topUp.price_cents, topUp.currency)}
                    </span>
                    <span className="co-per">
                      {topUp.requests.toLocaleString("en-US")}
                      <br />
                      requests
                    </span>
                  </p>
                  <button
                    type="button"
                    className="co-details"
                    aria-expanded={details}
                    onClick={() => setDetails((v) => !v)}
                  >
                    Details <ChevronDown size={16} />
                  </button>
                </div>

                {packsHere.length > 1 && (
                  <div className="co-packs" role="radiogroup" aria-label="How many Emith requests">
                    {packsHere.map((p) => (
                      <button
                        key={p.slug}
                        type="button"
                        role="radio"
                        aria-checked={p.slug === topUp.slug}
                        aria-label={`${p.requests.toLocaleString("en-US")} requests for ${packPrice(p)}`}
                        className="co-pack"
                        disabled={frame === "paying"}
                        onClick={() => setPackPicked(p.slug)}
                      >
                        <b>{p.requests.toLocaleString("en-US")}</b>
                        <span>{packPrice(p)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {topUp.fee_cents ? (
                  <p className="co-muted co-fee">
                    The price includes a {money(topUp.fee_cents, topUp.currency)} service fee.
                  </p>
                ) : null}

                <div className="co-more">
                  <div className="co-item">
                    <div className="co-item-top">
                      <div>
                        <p className="co-item-name">
                          {topUp.requests.toLocaleString("en-US")} Emith requests
                        </p>
                        <p className="co-muted">A top-up, your plan stays the same</p>
                        <p className="co-muted">Used after your monthly requests</p>
                      </div>
                      <span className="co-item-price">
                        {money(topUp.price_cents - (topUp.fee_cents ?? 0), topUp.currency)}
                      </span>
                    </div>
                    <div className="co-figs">
                      <div>
                        <b>{topUp.requests.toLocaleString("en-US")}</b>
                        <span>Emith requests</span>
                      </div>
                      <div>
                        <b>{"< 1"}</b>
                        <span>request for most answers</span>
                      </div>
                    </div>
                    <p className="co-muted co-keep">
                      They don't expire while you're subscribed. Buy again whenever you like.
                    </p>
                  </div>
                  {orderLines(
                    money(topUp.price_cents, topUp.currency),
                    topUp.fee_cents ? money(topUp.fee_cents, topUp.currency) : undefined,
                  )}
                </div>
              </>
            )
          ) : wantsTime ? (
            !timePack ? (
              <p className="co-empty">
                Extra call time is not on sale right now. <Link to="/pricing">See the plans</Link>.
              </p>
            ) : (
              <>
                <h1 className="co-sub">Add call time</h1>
                <div className="co-price-row">
                  <p className="co-price">
                    <span key={timeOrder!.price_cents} className="co-price-num">
                      {money(timeOrder!.price_cents, timeOrder!.currency)}
                    </span>
                    <span className="co-per">
                      {hoursFigure(timeOrder!.seconds)}
                      <br />
                      {timeOrder!.seconds === 3600 ? "hour" : "hours"}
                    </span>
                  </p>
                  <button
                    type="button"
                    className="co-details"
                    aria-expanded={details}
                    onClick={() => setDetails((v) => !v)}
                  >
                    Details <ChevronDown size={16} />
                  </button>
                </div>

                <div className="co-more">
                  <div className="co-qty" role="group" aria-label="How many hours of calls">
                    <button
                      type="button"
                      aria-label={`${hoursWords(timePack.seconds)} less`}
                      disabled={steps <= 1}
                      onClick={() => setSteps(steps - 1)}
                    >
                      <Minus size={16} aria-hidden="true" />
                    </button>
                    <span aria-live="polite">{hoursWords(timeOrder!.seconds)}</span>
                    <button
                      type="button"
                      aria-label={`${hoursWords(timePack.seconds)} more`}
                      disabled={steps >= maxSteps(timePack)}
                      onClick={() => setSteps(steps + 1)}
                    >
                      <Plus size={16} aria-hidden="true" />
                    </button>
                    <small>
                      {money(timePack.price_cents, timePack.currency)} for every{" "}
                      {timePack.seconds === 3600 ? "hour" : hoursWords(timePack.seconds)}
                    </small>
                  </div>
                  <div className="co-item">
                    <div className="co-item-top">
                      <div>
                        <p className="co-item-name">{hoursWords(timeOrder!.seconds)} of calls</p>
                        <p className="co-muted">A top-up, your plan stays the same</p>
                        <p className="co-muted">Used after your plan's daily minutes</p>
                      </div>
                      <span className="co-item-price">
                        {money(timeOrder!.price_cents, timeOrder!.currency)}
                      </span>
                    </div>
                    <div className="co-figs">
                      <div>
                        <b>{hoursFigure(timeOrder!.seconds)} h</b>
                        <span>of calls with Uzywa</span>
                      </div>
                      <div>
                        <b>All calls</b>
                        <span>free talk, lessons and books</span>
                      </div>
                    </div>
                    <p className="co-muted co-keep">
                      It doesn't expire while you're on a plan with calls. Buy again whenever you
                      like.
                    </p>
                  </div>
                  {orderLines(money(timeOrder!.price_cents, timeOrder!.currency))}
                </div>
              </>
            )
          ) : wantsBook ? (
            ownsBook ? (
              <p className="co-empty">
                This book is already yours. <Link to="/books">Open it in the library</Link>.
              </p>
            ) : !bookOffer || bookOffer.priceCents === null ? (
              <p className="co-empty">
                This book is not on sale right now. <Link to="/books">See the library</Link>.
              </p>
            ) : (
              <>
                <h1 className="co-sub">Buy the book</h1>
                <div className="co-price-row">
                  <p className="co-price">
                    <span className="co-price-num">
                      {money(bookOffer.priceCents, bookOffer.currency)}
                    </span>
                    <span className="co-per">
                      paid
                      <br />
                      once
                    </span>
                  </p>
                  <button
                    type="button"
                    className="co-details"
                    aria-expanded={details}
                    onClick={() => setDetails((v) => !v)}
                  >
                    Details <ChevronDown size={16} />
                  </button>
                </div>
                <div className="co-more">
                  <div className="co-item">
                    <div className="co-item-top co-item-book">
                      {bookText("cover_path").startsWith("/") && (
                        <img src={bookText("cover_path")} alt="" width={84} height={126} />
                      )}
                      <div>
                        <p className="co-item-name" dir="auto">
                          {bookText("title")}
                        </p>
                        <p className="co-muted" dir="auto">
                          {bookText("alt_title")}
                        </p>
                        <p className="co-muted">
                          {[
                            bookText("level"),
                            offered?.row.pages ? `${offered.row.pages} pages` : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                    <p className="co-muted co-keep">
                      Read it on Uzywa whenever you like, with or without a plan. Emith's help
                      inside the book comes with a plan.
                    </p>
                  </div>
                  {orderLines(money(bookOffer.priceCents, bookOffer.currency))}
                </div>
              </>
            )
          ) : !plan ? (
            <p className="co-empty">
              We could not load the plans. <Link to="/pricing">Choose one here</Link>.
            </p>
          ) : (
            <>
              <h1 className="co-sub">Subscribe to {plan.name}</h1>
              <div className="co-price-row">
                <p className="co-price">
                  <span key={plan.slug} className="co-price-num">
                    {price}
                  </span>
                  <span className="co-per">
                    {perWord}
                    <br />
                    {perRest.join(" ")}
                  </span>
                </p>
                <button
                  type="button"
                  className="co-details"
                  aria-expanded={details}
                  onClick={() => setDetails((v) => !v)}
                >
                  Details <ChevronDown size={16} />
                </button>
              </div>

              <div className="co-more">
                {onLadder && rungs.length > 1 && (
                  <div className="co-rungs" role="radiogroup" aria-label="Plan">
                    {rungs.map((r) => (
                      <button
                        key={r.slug}
                        type="button"
                        role="radio"
                        aria-checked={r.slug === plan.slug}
                        className="co-rung"
                        onClick={() => choose(r.slug)}
                      >
                        {shortName(r.name)}
                      </button>
                    ))}
                  </div>
                )}

                <div className="co-item">
                  <div className="co-item-top">
                    <div>
                      <p className="co-item-name">{plan.name}</p>
                      <p className="co-muted">
                        {plan.name} {periodName(plan)} subscription
                      </p>
                      <p className="co-muted">
                        {monthly ? "Billed monthly" : `Billed ${period.renews}`}
                      </p>
                    </div>
                    <span className="co-item-price">{price}</span>
                  </div>
                  <div className="co-figs">
                    {minutes > 0 ? (
                      <div>
                        <b>{minutes} min</b>
                        <span>of calls every day</span>
                      </div>
                    ) : (
                      <div>
                        <b>{monthly ? "Books" : "Lessons"}</b>
                        <span>
                          {monthly
                            ? "read with Uzywa beside you"
                            : "and books in writing, no calls"}
                        </span>
                      </div>
                    )}
                    <div>
                      <b>{groq}</b>
                      <span>Emith requests a month</span>
                    </div>
                  </div>
                </div>

                {orderLines(price)}
              </div>
            </>
          )}

          <p className="co-powered">
            Powered by <b>Dodo Payments</b>
            <span aria-hidden="true">|</span>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy-policy">Privacy</Link>
            <Link to="/refund-policy">Refunds</Link>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------ the form, white */}
      <section className="co-pay">
        <div className="co-pay-in">
          {notSubscribed || noCallPlan ? (
            // Not for this learner: no payment form at all, only the way to a plan (the server
            // refuses the payment as well).
            <div className="co-locked" role="note">
              <p className="co-locked-kicker">
                {notSubscribed ? "Emith top-up" : "Extra call time"}
              </p>
              <h2 className="co-locked-title">
                {notSubscribed
                  ? "Top-ups are for subscribers"
                  : "Extra call time is for plans with calls"}
              </h2>
              <p className="co-locked-text">
                {notSubscribed
                  ? "Choose a plan first. Then you can add Emith requests whenever you need more."
                  : "Books Reader and Uzywa Lite have no calls. Choose a plan with calls first, then add time whenever you need more."}
              </p>
              <Link to="/pricing" className="co-paybtn co-locked-go">
                See the plans
              </Link>
            </div>
          ) : (
            <>
              {!user && (
                <>
                  <h2 className="co-h co-h-first">Contact information</h2>
                  <div className="co-email">
                    <label>Email</label>
                    <button type="button" className="co-signin" onClick={signIn}>
                      {authLoading ? "…" : "Sign in to continue"}
                    </button>
                  </div>
                </>
              )}

              {phase === "switch" ? (
                <div className="co-switch">
                  <h2 className="co-h">Change your plan</h2>
                  {samePlan ? (
                    <p className="co-note">
                      You are already on {plan?.name}.{" "}
                      <Link to="/settings" search={{ section: "plan" } as never}>
                        See your plan
                      </Link>
                      .
                    </p>
                  ) : (
                    <>
                      <p className="co-switch-text">
                        You already pay for {currentName}. We move that subscription to {plan?.name}{" "}
                        instead of starting a second one, using the card already on file with Dodo
                        Payments.
                      </p>
                      <p className="co-switch-text">
                        {switchDue
                          ? switchDue.cents > 0
                            ? monthly
                              ? `Due today: ${money(switchDue.cents, switchDue.currency)} for the rest of this month. Then ${price} every month.`
                              : `Due today: ${money(switchDue.cents, switchDue.currency)}. Then ${price} ${period.renews}.`
                            : monthly
                              ? `Nothing is due today; the rest of this month counts toward ${plan?.name}. Then ${price} every month.`
                              : `Nothing is due today. Then ${price} ${period.renews}.`
                          : error
                            ? ""
                            : "Working out what is due today…"}
                      </p>
                      <button
                        type="button"
                        className="co-paybtn"
                        disabled={!switchDue || switching}
                        onClick={() => void confirmSwitch()}
                      >
                        {switching ? <Loader2 size={17} className="co-spin" /> : null}
                        Switch to {plan ? shortName(plan.name) : ""}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <>
                  <h2 className={user ? "co-h co-h-first" : "co-h"}>Payment</h2>
                  {phase === "signin" && !authLoading && !user && (
                    <p className="co-note">
                      Sign in first, then the secure payment form opens here.
                    </p>
                  )}
                  <p className="co-agree">
                    By paying, you agree to our <Link to="/terms">Terms of Service</Link> and{" "}
                    <Link to="/refund-policy">Refund Policy</Link>, and confirm you have read our{" "}
                    <Link to="/privacy-policy">Privacy Policy</Link>.
                    {env === "sandbox" ? " Test mode: no real card is charged." : ""}
                  </p>
                  {(phase === "loading" ||
                    frame === "creating" ||
                    frame === "loading" ||
                    frame === "paying") && (
                    <p className="co-frame-wait" role="status">
                      <Loader2 size={18} className="co-spin" />{" "}
                      {frame === "paying"
                        ? "Finishing your payment…"
                        : "Opening the secure payment form…"}
                    </p>
                  )}
                  {/* Dodo's form goes here (its own frame: card details never reach our page). */}
                  <div
                    id={FRAME_ID}
                    className="co-dodo"
                    data-state={frame}
                    hidden={!(frame === "loading" || frame === "open" || frame === "paying")}
                  />
                  {frameError && (
                    <p className="co-note co-note-error" role="alert">
                      {frameError}
                    </p>
                  )}
                  {frame === "fallback" && (phase === "ready" || phase === "redirecting") && (
                    <>
                      <p className="co-note">
                        The payment form did not load here. You can pay on Dodo Payments’ secure
                        page instead, then come straight back.
                      </p>
                      <button
                        type="button"
                        className="co-paybtn"
                        disabled={phase === "redirecting" || notSubscribed || noCallPlan}
                        onClick={() => void payOnDodo()}
                      >
                        {phase === "redirecting" ? (
                          <Loader2 size={17} className="co-spin" />
                        ) : (
                          <Lock size={16} aria-hidden="true" />
                        )}
                        Continue to secure payment
                      </button>
                    </>
                  )}
                </>
              )}

              {error && (
                <div className="co-note co-note-error" role="alert">
                  <p>{error}</p>
                  {isAdmin && saleReason && (
                    <p className="co-admin-hint">
                      Admin: {ADMIN_SALE_HINTS[saleReason]} (payment mode:{" "}
                      {env === "live" ? "live" : "test"})
                    </p>
                  )}
                  {isAdmin &&
                    item &&
                    (saleReason === "no_price" || saleReason === "not_in_catalog") && (
                      <>
                        <button
                          type="button"
                          className="co-retry"
                          disabled={making}
                          onClick={() => void makeProduct()}
                        >
                          {making ? <Loader2 size={15} className="co-spin" /> : null} Create it in
                          Dodo now
                        </button>
                        {makeNote && <p className="co-admin-hint">{makeNote}</p>}
                      </>
                    )}
                  {phase === "error" && (
                    <button
                      type="button"
                      className="co-retry"
                      onClick={() => setAttempt((n) => n + 1)}
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}

              <p className="co-legal">
                {wantsBook
                  ? `You are charged once for this book and it stays in your account. You can get a full refund within ${REFUND_DAYS} days, no reason needed.`
                  : pack || wantsTime
                    ? `You are charged once for this top-up. It does not renew; buy again whenever you like. You can get a full refund within ${REFUND_DAYS} days, no reason needed.`
                    : monthly
                      ? `Your plan renews every month at the price shown until you cancel. Cancel any time in Settings; you keep access until the end of the month you paid for. Every payment can be refunded in full within ${REFUND_DAYS} days, no reason needed.`
                      : `Your plan renews ${period.renews} at the price shown until you cancel. Cancel any time in Settings; you keep access until the end of the period you paid for. Every payment can be refunded in full within ${REFUND_DAYS} days, no reason needed.`}
              </p>

              <p className="co-mor">
                Our order process is conducted by our online reseller Dodo Payments, the Merchant of
                Record for all our orders. Dodo Payments handles billing, tax and receipts.
                Questions? <Link to="/contact">Contact us</Link>.
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
