// The subscribers-only rule in the browser (see src/lib/service-access.ts). A learner without a
// subscription sees every service and lesson; opening one shows a calm note that points to the
// plans instead. The server refuses the same requests on its own, so this is the polite half.
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Lock, X } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { useServiceAccess } from "@/hooks/useServiceAccess";
import { isServicePath } from "@/lib/service-access";

type Lang = "en" | "ar";

const COPY = {
  title: { ar: "هاي الخدمة للمشتركين", en: "This is for subscribers" },
  body: {
    ar: "بتقدر تتفرّج على كل الخدمات والدروس. لما تشترك بتنفتح إلك كلها: الدروس، المحادثة الحرة، الفلاش كاردز، الكتب وEmith.",
    en: "You can look around every service and lesson. Subscribe and they all open for you: lessons, free conversation, flashcards, books and Emith.",
  },
  plans: { ar: "شوف الخطط", en: "See plans" },
  later: { ar: "مش هلأ", en: "Not now" },
  back: { ar: "رجوع", en: "Back" },
  close: { ar: "إغلاق", en: "Close" },
} as const;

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
    <div className="p-6 text-center" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-primary/15 text-primary">
        <Lock size={26} aria-hidden="true" />
      </div>
      <h2 id={headingId} className="mt-4 font-display text-xl font-black tracking-tight">
        {COPY.title[lang]}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{COPY.body[lang]}</p>
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        {primary}
        {secondary}
      </div>
    </div>
  );
}

const PRIMARY =
  "inline-flex h-12 flex-1 items-center justify-center rounded-full bg-primary px-6 text-sm font-black text-primary-foreground";
const SECONDARY =
  "inline-flex h-12 flex-1 items-center justify-center rounded-full border border-border px-6 text-sm font-bold";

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
      className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-lock-title"
      data-service-lock="dialog"
      onClick={() => setOpen(false)}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-border bg-card shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={COPY.close[lang]}
          className="absolute end-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-background/80 text-muted-foreground hover:text-foreground"
        >
          <X size={16} />
        </button>
        <Note
          lang={lang}
          headingId="service-lock-title"
          primary={
            <Link to="/pricing" className={PRIMARY} onClick={() => setOpen(false)} autoFocus>
              {COPY.plans[lang]}
            </Link>
          }
          secondary={
            <button type="button" className={SECONDARY} onClick={() => setOpen(false)}>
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
      <main className="mx-auto grid max-w-md place-items-center px-4 py-16 md:py-24">
        <section
          aria-labelledby="service-lock-page-title"
          className="w-full overflow-hidden rounded-[28px] border border-border bg-card shadow-sm"
        >
          <Note
            lang={lang}
            headingId="service-lock-page-title"
            primary={
              <Link to="/pricing" className={PRIMARY}>
                {COPY.plans[lang]}
              </Link>
            }
            secondary={
              <button
                type="button"
                className={SECONDARY}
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
 * instead of the page; every other page is left as it is.
 */
export function ServiceGate({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const access = useServiceAccess();
  const service = isServicePath(pathname);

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
      event.preventDefault();
      event.stopPropagation();
      openServiceUpgrade();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [access.locked]);

  if (!service) return <>{children}</>;
  if (access.loading) return <Waiting />;
  if (access.locked) return <LockedServicePage />;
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
