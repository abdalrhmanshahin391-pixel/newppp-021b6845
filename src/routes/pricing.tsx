import { BooksReaderCard } from "@/components/pricing/BooksReaderCard";
import { BillingTerms } from "@/components/pricing/BillingTerms";
import { CallTimeTopUpCard } from "@/components/pricing/CallTimeTopUpCard";
import { EmithTopUpCard } from "@/components/pricing/EmithTopUpCard";
import { EmithPricingFilm } from "@/components/pricing/EmithPricingFilm";
import { EmithRequestCost } from "@/components/pricing/EmithRequestCost";
import { StudyTermPlans } from "@/components/pricing/StudyTermPlans";
import { listEmithPacks } from "@/lib/emith-packs.functions";
import { listCallTimePacks, myCallTimeTopUp } from "@/lib/call-time-packs.functions";
import {
  mainCallTimePack,
  planHasCallTime,
  timeTopUpHref,
  type CallTimePack,
} from "@/lib/call-time-packs";
import {
  isPaidPlan,
  packPrice,
  packsInWords,
  packsOnSale,
  topUpHref,
  type EmithPack,
} from "@/lib/emith-packs";
import { REFUND_DAYS, SUPPORT_EMAIL } from "@/lib/legal-content";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  Check,
  ChevronDown,
  GraduationCap,
  ListChecks,
  Phone,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { isTermPlanWithoutVoice, periodSuffix, planBillingMonths } from "@/lib/plan-billing";
import { ProHeader } from "@/components/home/procreate/ProHeader";
import { OfferRibbon, discountPercent, offerLive } from "@/components/pricing/offer";
import { myPlanUsage, listPlans, type PlanRow } from "@/lib/plans.functions";
import { useAuth } from "@/hooks/useAuth";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { updateSiteSettings } from "@/lib/site-settings.functions";
import { useQueryClient } from "@tanstack/react-query";
import { RitaCube } from "@/components/rita-study/RitaCube";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import "@/components/pricing/pricing-dark.css";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/pricing")({
  loader: async () => {
    // The Emith top-up and extra call time are read beside the plans; none on sale (or none
    // readable) hides their cards.
    const [plans, packs, timePacks] = await Promise.all([
      (listPlans() as Promise<FullPlan[]>).catch(() => undefined),
      listEmithPacks().catch(() => [] as EmithPack[]),
      listCallTimePacks().catch(() => [] as CallTimePack[]),
    ]);
    return { plans, packs, timePacks };
  },
  head: () => ({
    meta: [
      { title: "Uzywa plans and prices: lessons, books and speaking practice" },
      {
        name: "description",
        content: `Choose a plan: path lessons, book study, Emith requests and daily speaking practice with an AI tutor, or Uzywa Lite without voice for 3 months, 7 months or a year. Every payment has a ${REFUND_DAYS}-day money-back guarantee.`,
      },
      { property: "og:title", content: "Uzywa plans and prices" },
      {
        property: "og:description",
        content:
          "Path lessons, book study, Emith requests and daily speaking practice with an AI tutor.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: siteUrl("/pricing") },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: siteUrl("/pricing") }],
  }),
  component: PricingPage,
});

type FullPlan = PlanRow & {
  currency?: string;
  cta_label?: string | null;
  perks?: string[] | null;
  published?: boolean;
  highlight?: boolean;
  feature_ai_import?: boolean;
  feature_review?: boolean;
  feature_lecture_qgen?: boolean;
  feature_archive_qgen?: boolean;
  feature_all_in_one?: boolean;
  billing_kind?: "monthly" | "lifetime";
  once_cents?: number;
  ribbon_label?: string | null;
  ribbon_color?: string | null;
  compare_cents?: number | null;
  offer_ends_at?: string | null;
  /** Groq requests a month; null = no cap. */
  max_emith_requests?: number | null;
  /** "lifetime": the requests are given once per account, not every month. */
  emith_period?: "monthly" | "lifetime" | null;
  /** An account on this plan opens every service without a subscription. */
  services_open?: boolean | null;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

function money(cents: number, currency = "USD") {
  const sym = SYMBOL[currency] ?? `${currency} `;
  if (cents === 0) return `${sym}0`;
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

type Billing = "three_months" | "yearly" | "once";

/** A plan's call time, as the card's first figure: minutes a day, or minutes to try Uzywa once. */
function callTime(p: FullPlan): { value: string; label: string } {
  const minutes = Math.round((p.free_talk_seconds ?? 0) / 60);
  if (p.free_talk_period === "daily")
    return { value: `${minutes} min`, label: "of calls every day" };
  if (p.free_talk_period === "lifetime")
    return { value: `${minutes} min`, label: "of calls to try Uzywa" };
  return { value: `${minutes} min`, label: "of calls a month" };
}

/** The plan has voice calls with Uzywa (Books Reader has none). */
const talks = (p: FullPlan) => (p.free_talk_seconds ?? 0) > 0;

/** Books Reader: a plan for readers, shown in a card of its own under the Uzywa plans. */
const BOOKS_READER = "books_reader";

/** The most call time in a month, for the table: a day's minutes × 30. */
function callsAMonth(p: FullPlan): string {
  if (!talks(p)) return "—";
  const minutes = Math.round((p.free_talk_seconds ?? 0) / 60);
  if (p.free_talk_period === "daily") return `${(minutes * 30).toLocaleString("en-US")} min`;
  if (p.free_talk_period === "lifetime") return `${minutes} min once`;
  return `${minutes.toLocaleString("en-US")} min`;
}

/** Emith requests a month (counted by `max_emith_requests`), as the card's second figure. */
function groqRequests(p: FullPlan): string {
  const cap = p.max_emith_requests;
  return cap === null || cap === undefined ? "Unlimited" : cap.toLocaleString("en-US");
}

/** The requests are given once per account (the free plan), not every month. */
const requestsOnce = (p: FullPlan) => p.emith_period === "lifetime";

/** The same for the table: "1,000", or "15 once". */
function requestsAMonth(p: FullPlan): string {
  return requestsOnce(p) ? `${groqRequests(p)} once` : groqRequests(p);
}

/** What every plan includes; plans differ only in call time and Emith requests. */
const INCLUDED = [
  "Free conversation with Uzywa",
  "Path lessons by voice",
  "Book study with Uzywa",
  "Path exercises",
];

/** The free account opens everything, with minutes and requests given once to try them. */
const FREE_OPEN = [
  "Lessons, books and games are open",
  "Your own flashcards and word lists",
  "Free minutes and requests are given once and don't renew",
];

/** While the free plan's services are switched off (services_open), its card says that plainly. */
const FREE_INCLUDED = [
  "Look around every service and lesson",
  "Lessons, calls, books and Emith open with a paid plan",
];

/** The comparison table: every value comes from the plan in the admin. */
const COMPARE: {
  title: string;
  /** `topUp`: shown only while an Emith top-up is on sale; `time`: while extra call time is. */
  rows: {
    label: string;
    value: (p: FullPlan) => string | true;
    topUp?: boolean;
    time?: boolean;
  }[];
}[] = [
  {
    title: "Calls with Uzywa",
    rows: [
      {
        label: "Every day",
        value: (p) => (p.free_talk_period === "daily" && talks(p) ? callTime(p).value : "—"),
      },
      { label: "In a month, at most", value: callsAMonth },
      { label: "Free conversation", value: (p) => (talks(p) ? true : "—") },
      { label: "Path lessons by voice", value: (p) => (talks(p) ? true : "—") },
      { label: "Book study with Uzywa by voice", value: (p) => (talks(p) ? true : "—") },
      {
        label: "Add extra hours when you run out",
        value: (p) => (planHasCallTime(p) ? true : "—"),
        time: true,
      },
    ],
  },
  {
    title: "Emith requests",
    rows: [
      { label: "Requests a month", value: requestsAMonth },
      { label: "Explain a line or translate a page", value: () => true },
      { label: "Book reading: meaning, pronunciation, flashcards", value: () => true },
      { label: "Exercise checks and word games", value: () => true },
      {
        label: "A board in a call (a rule or a word list)",
        value: (p) => (talks(p) ? "By length, usually under 1 request" : "—"),
      },
      {
        label: "Top up when you run out",
        value: (p) => (isPaidPlan(p) ? true : "—"),
        topUp: true,
      },
    ],
  },
];

/** The services, under the table. Keep every line true for Uzywa. */
const SERVICES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Phone,
    title: "Free conversation",
    text: "Practise speaking the language you learn, on any topic you pick. Uzywa, an AI tutor, answers out loud, corrects you kindly and explains in Jordanian Arabic or English.",
  },
  {
    icon: GraduationCap,
    title: "Path lessons by voice",
    text: "Uzywa's own lessons, level by level from A1 to C1. Uzywa opens each one and teaches it out loud.",
  },
  {
    icon: BookOpen,
    title: "Book study",
    text: "Read a guide with Uzywa beside it. Select a line to have it explained, translated or broken down.",
  },
  {
    icon: ListChecks,
    title: "Path exercises",
    text: "Questions and short clips between lessons, with sounds, a score and another try.",
  },
];

/** How the two allowances are counted, in plain words. */
const COUNTING: { icon: LucideIcon; title: string; text: string; examples: string[] }[] = [
  {
    icon: Phone,
    title: "Call minutes",
    text: "A call counts from the moment it starts until it ends, the same in free conversation, path lessons and book study. Your minutes come back whole every day at midnight (Amman time); minutes you don't use are not carried over.",
    examples: [
      "A 10-minute lesson uses 10 minutes",
      "One call lasts up to an hour",
      "The free plan's minutes are given once",
    ],
  },
  {
    icon: Sparkles,
    title: "Emith requests",
    text: "Every written answer from Emith, Uzywa's study partner, counts by its real length: a short answer takes part of a request, a long one a little more. Most answers take less than one. In a call, talking never uses requests; a board Uzywa writes for you (a rule or a word list) counts by its length too. Requests come back on the 1st of every month (Amman time).",
    examples: [
      "Explaining or translating a line in a book",
      "Checking an exercise, a word game round or a whiteboard step",
      "A board in a call: by its length, usually well under 1 request",
    ],
  },
];

/** Questions under the services. Edit the wording here; keep every answer true for Uzywa. */
const QUESTIONS: {
  q: string;
  a: string | ((packs: EmithPack[]) => string);
  /** An answer about the free plan, by what it gives now. */
  free?: (plan: FullPlan | undefined) => string;
  /** An answer about extra call time, shown only while it is on sale. */
  time?: (pack: CallTimePack) => string;
  packs?: boolean;
  topUp?: boolean;
  /** Shown only while a plan without voice is on sale. */
  terms?: boolean;
}[] = [
  {
    q: "Can I use Uzywa without a plan?",
    a: "",
    free: (plan) =>
      plan?.services_open
        ? `Yes. A free account opens the lessons, books and games, with ${callTime(plan).value} of calls and ${groqRequests(plan)} Emith requests to try. They are given once per account and don't come back. When they run out, books and lessons stay open; calls and Emith's answers need a plan. Books sold on their own are bought separately, with or without a plan.`
        : "You can sign up for free and look around every service and lesson. Opening a lesson, a book, a call or any of the study tools needs a paid plan.",
  },
  {
    q: "How does the daily call time work?",
    a: "Each plan has its own minutes a day. Free conversation, path lessons and book study all use the same time, counted from when a call starts until it ends. It comes back whole every day at midnight (Amman time); minutes you don't use are not carried over.",
  },
  {
    q: "What if my call minutes run out?",
    a: "",
    time: (pack) =>
      `They come back at midnight (Amman time). Or add extra call time: on a plan with calls you can buy hours at any time, ${packPrice(pack)} for every ${pack.seconds === 3600 ? "hour" : `${Math.round(pack.seconds / 60)} minutes`}, as many as you need, and buy again whenever you like. Extra time is used after your plan's daily minutes, never expires, and works while you're on a plan with calls. Books Reader and Uzywa Lite have no calls, so they can't add time.`,
  },
  {
    q: "What is an Emith request?",
    a: "Emith's written answers: explaining or translating a line in a book, checking an exercise, a word game round, a whiteboard step. Each counts by its real length, so most take less than one request. In a call, talking is counted in minutes; a board Uzywa writes for you (a rule or a word list) counts by its length too. A plan's requests come back on the 1st of every month.",
  },
  {
    q: "What if my Emith requests run out?",
    a: (packs) =>
      `On a plan, calls go on as usual, without new boards, and Emith's written answers wait until the 1st. Or top up: you can add Emith requests at any time, ${packsInWords(packs)}, and buy again whenever you like. Top-ups are used after your monthly requests and don't expire while you're subscribed.`,
    topUp: true,
  },
  {
    q: "Is there a cheaper plan without calls?",
    a: 'Yes. Uzywa Lite is everything in writing: path lessons and exercises, books with Emith beside every page, flashcards and games, with 300 Emith requests every month. It has no voice: no free conversation, no lessons by voice and no whiteboard explanations. You pay for 3 months, 7 months or a year at once, and it renews at the end unless you cancel. Pick "Without voice" at the top to see it.',
    terms: true,
  },
  {
    q: "Can I move to a bigger plan?",
    a: "Yes, any time. The bigger plan's minutes and requests start right away.",
  },
  {
    q: "Can I cancel any time?",
    a: "Yes. Open Settings, then Billing & invoices, and choose Cancel subscription, or email us. There is no fee. You keep your plan until the end of the period you paid for, and nothing is charged after that.",
  },
  {
    q: "Can I get my money back?",
    a: `Yes. Email ${SUPPORT_EMAIL} within ${REFUND_DAYS} days of any payment, renewals and top-ups included, and we refund that payment in full. You don't need to give a reason.`,
  },
  {
    q: "Do request packs expire?",
    a: "No. A pack is paid once and never expires. When it runs out, buy it again and the new requests add on top.",
    packs: true,
  },
  {
    q: "Where do I see what I have left?",
    a: "Your minutes and requests left are in Settings, under Plan.",
  },
];

/**
 * Sample plans for /pricing?demo=1: three plans shaped like the reference page (names, prices and
 * list lengths) so the layout can be seen before real plans are written. Never sold: the buttons
 * do nothing in the preview.
 */
const DEMO_PLANS: FullPlan[] = [
  {
    slug: "demo-free",
    free_talk_seconds: 600,
    free_talk_period: "lifetime",
    name: "Free",
    tagline: "For trying Uzywa. No card needed.",
    price_cents: 0,
    yearly_cents: 0,
    max_flashcards: 100,
    max_summaries: 3,
    max_ai_questions: 50,
    max_todo_tasks: 20,
    max_calendar_items: 20,
    max_groups: 1,
    max_all_in_one_lectures: 0,
    max_all_in_one_questions: 0,
    max_archive_questions: 0,
    todo_full: false,
    rich_cards: false,
    feature_lecture_qgen: true,
    feature_archive_qgen: false,
    feature_all_in_one: false,
    sort: 1,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: ["Make your own flashcards", "100 AI credits to start", "1 classroom"],
  },
  {
    slug: "demo-pro",
    free_talk_seconds: 21600,
    free_talk_period: "monthly",
    name: "Pro",
    tagline: "For one person, billed yearly.",
    highlight: true,
    price_cents: 2000,
    yearly_cents: 6400,
    max_flashcards: 3000,
    max_summaries: 60,
    max_ai_questions: 3000,
    max_todo_tasks: null,
    max_calendar_items: null,
    max_groups: 5,
    max_all_in_one_lectures: 30,
    max_all_in_one_questions: 0,
    max_archive_questions: 500,
    todo_full: true,
    rich_cards: true,
    feature_lecture_qgen: true,
    feature_archive_qgen: true,
    feature_all_in_one: true,
    sort: 2,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: [
      "3-day free trial. Cancel before day 3 and pay nothing.",
      "Everything in Free",
      "3,000 AI credits a month",
      "5 classrooms",
    ],
  },
  {
    slug: "demo-team",
    free_talk_seconds: 36000,
    free_talk_period: "monthly",
    name: "Team",
    tagline: "For a team, per seat, billed yearly.",
    price_cents: 3200,
    yearly_cents: 10200,
    max_flashcards: null,
    max_summaries: null,
    max_ai_questions: 5000,
    max_todo_tasks: null,
    max_calendar_items: null,
    max_groups: null,
    max_all_in_one_lectures: 100,
    max_all_in_one_questions: 0,
    max_archive_questions: 2000,
    todo_full: true,
    rich_cards: true,
    feature_lecture_qgen: true,
    feature_archive_qgen: true,
    feature_all_in_one: true,
    sort: 3,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: [
      "3-day free trial. Cancel before day 3 and pay nothing.",
      "Everything in Pro",
      "5,000 AI credits a month per seat",
      "Unlimited classrooms",
      "Shared decks and team calendar",
    ],
  },
];

function PricingPage() {
  const loaderData = Route.useLoaderData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [billing, setBilling] = useState<Billing>("three_months");
  // The switch at the top: the plans with voice (calls with Uzywa), or the ones without (Uzywa
  // Lite and Books Reader). /pricing?voice=without opens on the second.
  const [voice, setVoice] = useState<"with" | "without">("with");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("voice") === "without") setVoice("without");
  }, []);
  const withoutVoice = voice === "without";
  const usageFn = useServerFn(myPlanUsage);
  const settings = useSiteSettings();
  const saveSettings = useServerFn(updateSiteSettings);
  const qc = useQueryClient();
  // Uzywa's cube beside the title, idle (the call window's look). It hears nothing here.
  const cubeLevels = useRef<OrbLevels>({ input: 0, output: 0 });
  const [savingPacks, setSavingPacks] = useState(false);
  // /pricing?demo=1 shows the sample plans (read after hydration so server and client agree).
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).has("demo"));
  }, []);

  const fetchPlans = useServerFn(listPlans);
  const {
    data: realPlans,
    isLoading: loadingPlans,
    isError: plansError,
    isFetching: fetchingPlans,
    refetch: refetchPlans,
  } = useQuery({
    queryKey: ["plans"],
    initialData: loaderData?.plans,
    staleTime: 60_000,
    queryFn: async () => (await fetchPlans()) as FullPlan[],
  });

  const { data: mine } = useQuery({
    queryKey: ["my-plan-usage", user?.id ?? "anon"],
    queryFn: () => usageFn({}),
    enabled: !!user,
  });

  // The Emith top-ups on sale (none: no card, no row, no question).
  const fetchPacks = useServerFn(listEmithPacks);
  const { data: packs } = useQuery({
    queryKey: ["emith-packs"],
    initialData: loaderData?.packs,
    staleTime: 60_000,
    queryFn: () => fetchPacks(),
  });
  const topUps = packsOnSale(packs);
  const topUp = topUps.length > 0;

  // Extra call time on sale, and whether this learner may buy it (a paid plan with calls: not
  // Books Reader or Uzywa Lite). The server decides; null while that is not known.
  const fetchTimePacks = useServerFn(listCallTimePacks);
  const { data: timePacks } = useQuery({
    queryKey: ["call-time-packs"],
    initialData: loaderData?.timePacks,
    staleTime: 60_000,
    queryFn: () => fetchTimePacks(),
  });
  const timePack = mainCallTimePack(timePacks);
  const fetchTimeAccess = useServerFn(myCallTimeTopUp);
  const { data: timeAccess } = useQuery({
    queryKey: ["call-time-top-up", user?.id ?? "anon"],
    enabled: Boolean(user && timePack),
    queryFn: () => fetchTimeAccess(),
  });
  const canBuyTime = user ? (timeAccess ? timeAccess.canBuy : null) : null;

  const plans = demo ? DEMO_PLANS : (realPlans ?? []);
  const showPlansError = !demo && plansError && !realPlans;
  const isLoading = !demo && loadingPlans;
  const isAdmin = !!(mine as any)?.is_admin;
  const packsVisible = settings.credit_packs_enabled || isAdmin;
  const lifetime = billing === "once" && !withoutVoice;
  const yearly = billing === "yearly" && !withoutVoice;

  const togglePacks = async () => {
    setSavingPacks(true);
    try {
      await saveSettings({ data: { credit_packs_enabled: !settings.credit_packs_enabled } });
      await qc.invalidateQueries({ queryKey: ["site-settings"] });
    } finally {
      setSavingPacks(false);
    }
  };

  const published = plans.filter((p) => p.published !== false);
  const live = published.filter(
    (p) => (p.billing_kind ?? "monthly") === (lifetime ? "lifetime" : "monthly"),
  );
  const hasPacks = packsVisible && published.some((p) => p.billing_kind === "lifetime");
  // With voice: the Uzywa plans in a row and the table. Without voice: Books Reader in its own
  // card, then Uzywa Lite (3 months, 7 months, a year) in a row of their own.
  const recurring = published.filter((p) => (p.billing_kind ?? "monthly") === "monthly");
  const terms = demo
    ? []
    : recurring.filter((p) => p.slug !== BOOKS_READER && isTermPlanWithoutVoice(p));
  const ladder = live.filter((p) => p.slug !== BOOKS_READER && !isTermPlanWithoutVoice(p));
  const reader = recurring.find((p) => p.slug === BOOKS_READER);
  const freePlan = recurring.find((p) => p.slug === "starter");
  const compared = live.filter((p) => p.slug !== BOOKS_READER && !isTermPlanWithoutVoice(p));

  // The biggest yearly saving against a year of the plan's own periods, for the switch's note.
  const yearlySave = Math.max(
    0,
    ...recurring
      .filter((p) => p.price_cents && p.yearly_cents)
      .map((p) =>
        Math.round((1 - p.yearly_cents / ((p.price_cents * 12) / planBillingMonths(p))) * 100),
      ),
  );
  const hasYearly = recurring.some((p) => (p.yearly_cents ?? 0) > 0);
  // Uzywa renews every month; the switch says "Monthly" once every paid plan does.
  const allMonthly = recurring
    .filter((p) => (p.price_cents ?? 0) > 0 && !isTermPlanWithoutVoice(p))
    .every((p) => planBillingMonths(p) === 1);

  const priceOf = (p: FullPlan) =>
    lifetime ? (p.once_cents ?? 0) : yearly ? (p.yearly_cents ?? 0) : (p.price_cents ?? 0);

  // Top-ups are for subscribers: null while that is not known (signed out, or still loading).
  const subscriber = mine ? Boolean((mine as any).is_admin || isPaidPlan(mine.plan)) : null;
  const buyTopUp = (pack: EmithPack) => {
    if (demo) return;
    if (!user) {
      navigate({ to: "/register", search: { next: topUpHref(pack) } as any });
      return;
    }
    if (subscriber === false) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate({ to: "/checkout", search: { pack: pack.slug } as any });
  };

  const buyTime = (steps: number) => {
    if (demo || !timePack) return;
    if (!user) {
      navigate({ to: "/register", search: { next: timeTopUpHref(timePack, steps) } as any });
      return;
    }
    if (canBuyTime === false) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate({
      to: "/checkout",
      search: (steps > 1 ? { time: timePack.slug, qty: steps } : { time: timePack.slug }) as any,
    });
  };

  const buy = (p: FullPlan) => {
    if (demo) return; // sample plans are not for sale
    // The plans without voice are sold for their own period only (no yearly or pay-once price).
    const period: Billing = withoutVoice ? "three_months" : billing;
    if (!user) {
      navigate({
        to: "/register",
        search: { next: `/checkout?plan=${p.slug}&billing=${period}` } as any,
      });
      return;
    }
    navigate({ to: "/checkout", search: { plan: p.slug, billing: period } as any });
  };

  const switchOptions: { k: Billing; label: string; note?: string }[] = [
    { k: "three_months", label: allMonthly ? "Monthly" : "3 months" },
    ...(hasYearly
      ? [
          {
            k: "yearly" as const,
            label: "Yearly",
            note: yearlySave > 0 ? `Save ${yearlySave}%` : undefined,
          },
        ]
      : []),
    ...(hasPacks ? [{ k: "once" as const, label: "Pay once" }] : []),
  ];
  // The table's rows; the top-up row only while a top-up is on sale.
  const compare = COMPARE.map((group) => ({
    ...group,
    rows: group.rows.filter((row) => (!row.topUp || topUp) && (!row.time || timePack)),
  }));
  const tableColumns = {
    gridTemplateColumns: `minmax(0, 1.3fr) repeat(${Math.max(compared.length, 1)}, minmax(0, 1fr))`,
  };

  return (
    <div className="pr-dark min-h-screen text-white" style={{ fontFamily: "var(--font-grotesk)" }}>
      <div className="pr-field" aria-hidden="true" />
      <ProHeader variant="solid" />

      <main className="relative mx-auto max-w-[1194px] px-4 pb-28 pt-28 sm:px-6 md:pt-[136px]">
        <div className="pr-hero">
          <div className="flex flex-col gap-6">
            <div className="pr-head">
              <span className="pr-cube" aria-hidden="true">
                <RitaCube levelsRef={cubeLevels} mode="idle" label="" />
              </span>
              <h1 className="text-[36px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[46px]">
                Plans and pricing
              </h1>
              <p className="mt-3 max-w-xl text-[14.5px] leading-[1.5] text-white/45">
                Pick how many minutes of calls a day and how many Emith requests a month, paid
                monthly. Or learn in writing, without calls, for less. Cancel any time.
              </p>
            </div>
            {!withoutVoice && switchOptions.length > 1 && (
              <div
                role="radiogroup"
                aria-label="Billing"
                className="inline-flex w-fit rounded-full bg-[var(--pro-card)] p-1"
              >
                {switchOptions.map((o) => (
                  <button
                    key={o.k}
                    type="button"
                    role="radio"
                    aria-checked={billing === o.k}
                    onClick={() => setBilling(o.k)}
                    className={`rounded-full px-3.5 py-1.5 text-[13.5px] leading-[20px] transition-colors duration-150 ${
                      billing === o.k
                        ? "bg-[var(--pro-page)] text-[var(--pro-ink)] shadow-[0_1px_2px_rgba(18,17,23,0.08)]"
                        : "text-white/45 hover:text-white/75"
                    }`}
                  >
                    {o.label}
                    {o.note && <span className="rita-accent ms-1">{o.note}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label="Voice"
            className="pr-voice mt-8 grid w-full max-w-[440px] grid-cols-2 rounded-full bg-[var(--pro-card)] p-1"
          >
            {(
              [
                { k: "with", label: "With voice", Icon: Phone },
                { k: "without", label: "Without voice", Icon: BookOpen },
              ] as const
            ).map(({ k, label, Icon }) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={voice === k}
                onClick={() => setVoice(k)}
                className={`flex h-11 items-center justify-center gap-2 rounded-full text-[14.5px] font-medium leading-[20px] transition-colors duration-150 ${
                  voice === k
                    ? "bg-[var(--pro-page)] text-[var(--pro-ink)] shadow-[0_1px_2px_rgba(18,17,23,0.08)]"
                    : "text-white/55 hover:text-white/80"
                }`}
              >
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <p className="mt-3 max-w-xl text-[13.5px] leading-[1.5] text-white/45">
            {withoutVoice
              ? "Lessons, books and Emith in writing, for less. No calls, no voice and no whiteboard."
              : "Calls with Uzywa every day, the whiteboard, and every study tool."}
          </p>
          <EmithPricingFilm />
        </div>

        <EmithRequestCost voice={!withoutVoice} />

        {lifetime && (
          <p className="mt-4 max-w-xl text-[14.5px] leading-[1.5] text-white/45">
            Yours for life. Use them at your own pace; when a pack runs out, buy it again and the
            new requests add on top.
          </p>
        )}

        {isLoading && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-[520px] animate-pulse rounded-[24px] bg-[var(--pro-card)]"
              />
            ))}
          </div>
        )}

        {showPlansError && (
          <div role="alert" className="mt-10 rounded-[24px] bg-[var(--pro-card)] p-8 text-center">
            <p>We couldn’t load plans right now.</p>
            <button
              type="button"
              className="rh-btn mt-4 mx-auto"
              disabled={fetchingPlans}
              onClick={() => void refetchPlans()}
            >
              {fetchingPlans ? "Loading plans…" : "Try again"}
            </button>
          </div>
        )}

        {!isLoading && !showPlansError && live.length === 0 && (
          <p className="mt-10 rounded-[24px] bg-[var(--pro-card)] p-10 text-center text-[14.5px] text-white/45">
            No plans are published yet.
          </p>
        )}

        {!isLoading && !withoutVoice && live.length > 0 && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {ladder.map((p) => {
              const priceCents = priceOf(p);
              const isMine = mine?.plan?.slug === p.slug;
              const best = !!p.highlight;
              const liveOffer = offerLive(p.offer_ends_at);
              const off =
                lifetime || yearly || !liveOffer
                  ? 0
                  : discountPercent(p.compare_cents, p.price_cents);
              const calls = callTime(p);
              return (
                <article
                  key={p.slug}
                  className="pr-plan relative flex flex-col overflow-hidden rounded-[24px] p-7"
                  data-popular={best ? "true" : undefined}
                  data-mine={isMine ? "true" : undefined}
                >
                  <OfferRibbon
                    label={p.ribbon_label}
                    color={p.ribbon_color}
                    endsAt={p.offer_ends_at}
                  />
                  <div className="flex min-h-[26px] items-center justify-between gap-3">
                    <h2 className="text-[17px] font-medium leading-[1.5] tracking-[-0.01em]">
                      {p.name}
                    </h2>
                    {isMine ? (
                      <span className="rounded-full bg-white/[0.1] px-2.5 py-0.5 text-[12.5px] font-medium leading-[18.75px] text-white/80">
                        Your plan
                      </span>
                    ) : best && !p.ribbon_label ? (
                      <span className="rita-accent rita-accent-soft rounded-full px-2.5 py-0.5 text-[12.5px] font-medium leading-[18.75px]">
                        Popular
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5">
                    <span className="text-[40px] font-[450] leading-[1.4] tracking-[-0.04em]">
                      {money(priceCents, p.currency)}
                    </span>
                    <span className="text-[15px] leading-[1.5] text-white/40">
                      {priceCents === 0
                        ? ""
                        : lifetime
                          ? "once"
                          : yearly
                            ? "/year"
                            : periodSuffix(p)}
                    </span>
                    {off > 0 && (
                      <span className="ms-1 text-[15px] text-white/30 line-through">
                        {money(p.compare_cents ?? 0, p.currency)}
                      </span>
                    )}
                  </div>

                  <p className="mt-1 min-h-[44px] text-[14px] leading-[1.5] text-white/45">
                    {p.tagline}
                  </p>

                  <dl className="mt-6 grid gap-2">
                    <div className="pr-tile rounded-[16px] px-4 py-3">
                      <dt className="sr-only">Calls</dt>
                      <dd>
                        <span className="block text-[22px] font-[450] leading-[1.3] tabular-nums tracking-[-0.02em]">
                          {calls.value}
                        </span>
                        <span className="text-[13px] leading-[1.4] text-white/55">
                          {calls.label}
                        </span>
                      </dd>
                    </div>
                    <div className="pr-tile rounded-[16px] px-4 py-3">
                      <dt className="sr-only">Emith requests</dt>
                      <dd>
                        <span className="block text-[22px] font-[450] leading-[1.3] tabular-nums tracking-[-0.02em]">
                          {groqRequests(p)}
                        </span>
                        <span className="text-[13px] leading-[1.4] text-white/55">
                          {requestsOnce(p) ? "Emith requests to try" : "Emith requests a month"}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  <ul className="mb-8 mt-6 grid gap-2.5">
                    {(priceCents === 0
                      ? p.services_open
                        ? FREE_OPEN
                        : FREE_INCLUDED
                      : INCLUDED
                    ).map((text) => (
                      <li
                        key={text}
                        className="flex items-start gap-3 text-[14px] leading-[1.5] text-white/85"
                      >
                        <Check
                          size={15}
                          strokeWidth={2}
                          className="pr-check mt-[3px] shrink-0"
                          aria-hidden
                        />
                        {text}
                      </li>
                    ))}
                  </ul>

                  {!lifetime && priceCents === 0 ? (
                    <Link
                      to={user ? "/study" : "/register"}
                      className={`mt-auto flex h-12 items-center justify-center rounded-full text-[14.5px] font-medium transition-transform duration-150 active:scale-[0.98] bg-[var(--pro-ink)] text-[var(--pro-page)]`}
                    >
                      {p.cta_label || "Start free"}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => buy(p)}
                      className={`mt-auto h-12 rounded-full text-[14.5px] font-medium transition-transform duration-150 active:scale-[0.98] bg-[var(--pro-ink)] text-[var(--pro-page)]`}
                    >
                      {p.cta_label ||
                        (lifetime
                          ? isMine
                            ? `Top up ${p.name}`
                            : `Buy ${p.name}`
                          : `Get ${p.name}`)}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!isLoading && withoutVoice && !reader && terms.length === 0 && (
          <p className="mt-10 rounded-[24px] bg-[var(--pro-card)] p-10 text-center text-[14.5px] text-white/45">
            The plans without voice aren't on sale yet.
          </p>
        )}

        {!isLoading && withoutVoice && reader && (
          <BooksReaderCard
            name={reader.name}
            price={money(reader.price_cents ?? 0, reader.currency)}
            per={periodSuffix(reader)}
            requests={groqRequests(reader)}
            tagline={reader.tagline}
            mine={mine?.plan?.slug === reader.slug}
            cta={reader.cta_label || `Get ${reader.name}`}
            onBuy={() => buy(reader)}
          />
        )}

        {!isLoading && withoutVoice && (
          <StudyTermPlans
            plans={terms}
            mySlug={mine?.plan?.slug}
            onBuy={(p) => buy(p as FullPlan)}
          />
        )}

        {!isLoading && !showPlansError && live.length > 0 && (
          <BillingTerms withoutVoice={withoutVoice} />
        )}

        {!isLoading && topUp && !lifetime && live.length > 0 && (
          <EmithTopUpCard packs={topUps} blocked={subscriber === false} onBuy={buyTopUp} />
        )}

        {!isLoading && timePack && !lifetime && !withoutVoice && live.length > 0 && (
          <CallTimeTopUpCard pack={timePack} blocked={canBuyTime === false} onBuy={buyTime} />
        )}

        {!isLoading && !withoutVoice && live.length > 0 && (
          <section aria-label="Compare plans" className="pr-compare mt-16 overflow-x-auto md:mt-20">
            <div className="min-w-[760px]">
              <div className="grid" style={tableColumns}>
                <span />
                {compared.map((p) => (
                  <span
                    key={p.slug}
                    className="pr-compare-name text-center font-mono text-[11px] uppercase leading-[16.5px] tracking-[0.14em] text-white/40"
                    data-popular={p.highlight ? "true" : undefined}
                  >
                    {p.name}
                  </span>
                ))}
              </div>
              {compare.map((group) => (
                <div key={group.title} className="mt-[52px]">
                  <h2 className="mb-6 text-[28px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[34px]">
                    {group.title}
                  </h2>
                  {group.rows.map((row) => (
                    <div
                      key={row.label}
                      className="grid border-t border-white/[0.08]"
                      style={tableColumns}
                    >
                      <span className="flex h-[50px] items-center pe-4 text-[14px] text-white/85">
                        {row.label}
                      </span>
                      {compared.map((p) => {
                        const v = row.value(p);
                        return (
                          <span
                            key={p.slug}
                            className="pr-cell flex h-[50px] items-center justify-center text-[13.5px] tabular-nums text-white/85"
                            data-popular={p.highlight ? "true" : undefined}
                          >
                            {v === true ? (
                              <Check
                                size={15}
                                strokeWidth={2}
                                className="pr-check"
                                aria-label="Included"
                              />
                            ) : (
                              v
                            )}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="counting-title" className="mt-16 md:mt-20">
          <h2
            id="counting-title"
            className="text-[28px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[34px]"
          >
            How we count
          </h2>
          <p className="mt-3 max-w-xl text-[14.5px] leading-[1.5] text-white/45">
            Two allowances, nothing else: minutes for calls, requests for written answers.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {COUNTING.map(({ icon: Icon, title, text, examples }) => (
              <article key={title} className="pr-card rounded-[24px] p-7 md:p-9">
                <span className="pr-icon">
                  <Icon size={20} strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className="mt-4 text-[20px] font-[450] leading-[1.3] tracking-[-0.02em]">
                  {title}
                </h3>
                <p className="mt-2 text-[14px] leading-[1.6] text-white/60">{text}</p>
                <ul className="mt-5 grid gap-2 border-t border-white/[0.08] pt-5">
                  {examples.map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-3 text-[13.5px] leading-[1.5] text-white/80"
                    >
                      <Check
                        size={14}
                        strokeWidth={2}
                        className="pr-check mt-[3px] shrink-0"
                        aria-hidden
                      />
                      {line}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="services-title" className="mt-16 md:mt-20">
          <h2
            id="services-title"
            className="text-[28px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[34px]"
          >
            What you can do with Uzywa
          </h2>
          <p className="mt-3 max-w-xl text-[14.5px] leading-[1.5] text-white/45">
            Every plan with voice has all of it, and bigger plans give more minutes and requests.
            Without voice you keep book study and path exercises.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="pr-card rounded-[24px] p-7">
                <span className="pr-icon">
                  <Icon size={20} strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className="mt-4 text-[17px] font-medium leading-[1.4] tracking-[-0.01em]">
                  {title}
                </h3>
                <p className="mt-1.5 text-[14px] leading-[1.55] text-white/55">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-20 grid gap-8 md:mt-[100px] md:grid-cols-[minmax(0,0.56fr)_minmax(0,1fr)]">
          <div>
            <h2 className="text-[28px] font-[450] leading-[1.06] tracking-[-0.035em] md:text-[34px]">
              Questions
            </h2>
            <p className="mt-3 text-[14px] leading-[1.625] text-white/45">
              Plans, billing and where to find your allowance.
            </p>
          </div>
          <div className="pr-faq border-b border-white/[0.08]">
            {QUESTIONS.filter(
              (item) =>
                (!item.packs || hasPacks) &&
                (!item.topUp || topUp) &&
                (!item.time || timePack) &&
                (!item.terms || terms.length > 0),
            ).map((item) => (
              <details key={item.q} className="group border-t border-white/[0.08]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-[17px] text-[15px] font-medium leading-[1.5] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <ChevronDown
                    size={16}
                    strokeWidth={1.5}
                    className="shrink-0 text-white/35 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                    aria-hidden
                  />
                </summary>
                <p className="max-w-[60ch] pb-5 text-[14px] leading-[1.625] text-white/55">
                  {item.free
                    ? item.free(freePlan)
                    : item.time
                      ? timePack
                        ? item.time(timePack)
                        : ""
                      : typeof item.a === "function"
                        ? topUp
                          ? item.a(topUps)
                          : ""
                        : item.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        {isAdmin && (
          <section className="mt-20 flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-[var(--pro-card)] p-7">
            <div>
              <p className="text-[12.5px] font-medium text-white/40">Admin only</p>
              <p className="mt-1 text-[15px] font-medium">
                Credit packs:{" "}
                <span
                  className={settings.credit_packs_enabled ? "text-[#4ade80]" : "text-[#f87171]"}
                >
                  {settings.credit_packs_enabled ? "visible to everyone" : "hidden from students"}
                </span>
              </p>
              <p className="mt-1 text-[13.5px] text-white/45">
                You always see the packs. This switch decides whether students can.
              </p>
            </div>
            <button
              type="button"
              onClick={togglePacks}
              disabled={savingPacks}
              className="h-10 rounded-full bg-[var(--pro-ink)] px-5 text-[14px] font-medium text-[var(--pro-page)] disabled:opacity-60"
            >
              {savingPacks
                ? "Saving…"
                : settings.credit_packs_enabled
                  ? "Hide for everyone"
                  : "Show to everyone"}
            </button>
          </section>
        )}

        {mine && (
          <section className="mt-6 flex flex-wrap items-center gap-4 rounded-[24px] bg-[var(--pro-card)] p-7">
            <div className="min-w-0">
              <h2 className="text-[17px] font-medium">You are on {mine.plan?.name}</h2>
              <p className="mt-1 text-[14px] text-white/45">
                Your balance, allowances and any offer countdown live on their own page.
              </p>
            </div>
            <Link
              to="/settings"
              search={{ section: "plan" }}
              className="ms-auto flex h-11 items-center rounded-full bg-[var(--pro-ink)] px-5 text-[14.5px] font-medium text-[var(--pro-page)]"
            >
              Open my plan
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
