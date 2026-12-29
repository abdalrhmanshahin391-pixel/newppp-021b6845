// The services' lock in the browser (see src/lib/service-access.ts). While the services are open to
// every account (plans.services_open) it never shows. Switched off, a learner without a
// subscription sees every service and lesson; opening one shows a warm note from Emith that points
// to the plans instead. The server refuses the same requests on its own, so this is the polite half.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowRight, BookOpen, GraduationCap, Layers, Mic, Sparkles, X } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useServiceAccess } from "@/hooks/useServiceAccess";
import { useBoughtBooks } from "@/hooks/useBookStore";
import { readingBookId } from "@/lib/book-store";
import { isServicePath } from "@/lib/service-access";
import "./service-lock.css";

type Lang = "en" | "ar";

// Emith (the site's pixel-art study partner) says it, warmly: everything is waiting, the plans are
// kind to the pocket, and nobody is being told off for looking around. No price is named here
// (owner's choice); the plans page has them.
const COPY = {
  kicker: { ar: "إيمث هون", en: "Emith here" },
  title: { ar: "خلّينا نفتحلك كل إشي", en: "Let's open everything up for you" },
  body: {
    ar: "اشترك مرة وحدة وبيصير يوزيوا كله إلك، وأنا معك كل ما علقت.",
    en: "Subscribe once and all of Uzywa is yours, with me by your side whenever you get stuck.",
  },
  perks: {
    lessons: { ar: "دروس قصيرة", en: "Short lessons" },
    talk: { ar: "احكي مع يوزيوا", en: "Free talk with Uzywa" },
    cards: { ar: "فلاش كاردز", en: "Flashcards" },
    books: { ar: "كتب وقراءة", en: "Books to read" },
  },
  value: {
    ar: "أسعار لطيفة، وفي خطة على قدّ كل جيبة.",
    en: "Friendly prices, and a plan for every pocket.",
  },
  hello: { ar: "أهلين!", en: "Hi there!" },
  plans: { ar: "شوف الخطط", en: "See the plans" },
  later: { ar: "بعدين", en: "Maybe later" },
  back: { ar: "رجوع", en: "Go back" },
  close: { ar: "إغلاق", en: "Close" },
} as const;

const PERKS = [
  { key: "lessons", Icon: GraduationCap },
  { key: "talk", Icon: Mic },
  { key: "cards", Icon: Layers },
  { key: "books", Icon: BookOpen },
] as const;

/** Emith waving hello (the same artwork as her tips and the home page). */
const EMITH_WAVE = "/media/home/emith/emith-wave.webp";

// One dialog for the whole site, opened from anywhere.
let open = false;
const listeners = new Set<() => void>();
function setOpen(next: boolean) {
  open = next;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Shows the "for subscribers" note (used where a service is opened by a tap). */
export function openServiceUpgrade() {
  setOpen(true);
}

/**
 * The note itself, the same in the dialog and on a locked page: a wide card with two sides. On one
 * side Emith waves out of a blue glow over a faint field of marks; on the other her warm line, what
 * opens up, a word on the prices, a white pill to the plans and a quiet way out. On a phone the
 * two sides stack, Emith on top.
 */
function Note({
  lang,
  primary,
  secondary,
  headingId,
}: {
  lang: Lang;
  primary: ReactNode;
  secondary: ReactNode;
  headingId: string;
}) {
  return (
    <div className="uz-lock" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="uz-lock-stage" aria-hidden="true">
        <span className="uz-lock-marks" />
        <span className="uz-lock-glow" />
        <span className="uz-lock-floor" />
        <img
          className="uz-lock-emith"
          src={EMITH_WAVE}
          alt=""
          width={568}
          height={694}
          decoding="async"
          draggable={false}
        />
        <span className="uz-lock-hello">{COPY.hello[lang]}</span>
      </div>
      <div className="uz-lock-words">
        <p className="uz-lock-kicker">
          <span className="uz-lock-dot" aria-hidden="true" />
          {COPY.kicker[lang]}
        </p>
        <h2 id={headingId} className="uz-lock-title">
          {COPY.title[lang]}
        </h2>
        <p className="uz-lock-body">{COPY.body[lang]}</p>
        <ul className="uz-lock-perks">
          {PERKS.map(({ key, Icon }) => (
            <li key={key}>
              <span className="uz-lock-perk-icon" aria-hidden="true">
                <Icon size={16} />
              </span>
              {COPY.perks[key][lang]}
            </li>
          ))}
        </ul>
        <p className="uz-lock-value">
          <Sparkles size={16} aria-hidden="true" />
          <span>{COPY.value[lang]}</span>
        </p>
        <div className="uz-lock-actions">
          {primary}
          {secondary}
        </div>
      </div>
    </div>
  );
}

function PlansLabel({ lang }: { lang: Lang }) {
  return (
    <>
      <span>{COPY.plans[lang]}</span>
      <ArrowRight size={18} aria-hidden="true" className="uz-lock-arrow" />
    </>
  );
}

/** The dialog itself; mounted once at the root. */
export function ServiceUpgradeDialog() {
  const shown = useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
  const lang = useUiLanguage();
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shown]);
  if (!shown) return null;
  return (
    <div
      className="uz-lock-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-lock-title"
      data-service-lock="dialog"
      onClick={() => setOpen(false)}
    >
      <div className="uz-lock-card" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={COPY.close[lang]}
          className="uz-lock-close"
        >
          <X size={18} />
        </button>
        <Note
          lang={lang}
          headingId="service-lock-title"
          primary={
            <Link to="/pricing" className="uz-lock-go" onClick={() => setOpen(false)} autoFocus>
              <PlansLabel lang={lang} />
            </Link>
          }
          secondary={
            <button type="button" className="uz-lock-later" onClick={() => setOpen(false)}>
              {COPY.later[lang]}
            </button>
          }
        />
      </div>
    </div>
  );
}

/** Shown in place of a service page that was opened by its address. */
function LockedServicePage() {
  const lang = useUiLanguage();
  const router = useRouter();
  return (
    <div className="min-h-screen bg-background text-foreground" data-service-lock="page">
      <SiteHeader />
      <main className="mx-auto grid max-w-4xl place-items-center px-4 py-12 md:py-20">
        <section
          aria-labelledby="service-lock-page-title"
          className="uz-lock-card uz-lock-card-page"
        >
          <Note
            lang={lang}
            headingId="service-lock-page-title"
            primary={
              <Link to="/pricing" className="uz-lock-go">
                <PlansLabel lang={lang} />
              </Link>
            }
            secondary={
              <button
                type="button"
                className="uz-lock-later"
                onClick={() => {
                  if (window.history.length > 1) router.history.back();
                  else void router.navigate({ to: "/learn" });
                }}
              >
                {COPY.back[lang]}
              </button>
            }
          />
        </section>
      </main>
    </div>
  );
}

function Waiting() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <div className="mx-auto max-w-5xl px-4 py-24 md:px-8">
        <div className="h-6 w-40 animate-pulse rounded-full bg-black/10" />
        <div className="mt-4 h-4 w-64 animate-pulse rounded-full bg-black/5" />
      </div>
    </div>
  );
}

/**
 * Wraps the page area. On a service page, an account without a subscription gets the note
 * instead of the page; every other page is left as it is. A book the learner bought is theirs: it
 * opens without a subscription.
 */
export function ServiceGate({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const access = useServiceAccess();
  const service = isServicePath(pathname);
  const bought = useBoughtBooks(access.locked);
  const boughtNow = useRef(bought);
  boughtNow.current = bought;

  // A tap on any link to a service, anywhere on the site, opens the note and stays on the page.
  useEffect(() => {
    if (!access.locked) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || !isServicePath(url.pathname)) return;
      const book = readingBookId(url.pathname);
      if (book && boughtNow.current.has(book)) return;
      event.preventDefault();
      event.stopPropagation();
      openServiceUpgrade();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [access.locked]);

  if (!service) return <>{children}</>;
  if (access.loading) return <Waiting />;
  if (access.locked) {
    const book = readingBookId(pathname);
    if (book && bought.loading) return <Waiting />;
    if (!book || !bought.has(book)) return <LockedServicePage />;
  }
  return <>{children}</>;
}

/** For a page that opens a service by code: true when it may go ahead, otherwise shows the note. */
export function useServiceOpen(): () => boolean {
  const access = useServiceAccess();
  return () => {
    if (!access.locked) return true;
    openServiceUpgrade();
    return false;
  };
}
