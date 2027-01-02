import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { bannerMayShow, CONSENT_EVENT, CONSENT_OPEN_EVENT, getConsent } from "@/lib/cookie-consent";
import { beginVisit, browserStores, closeVisit, nextTip, type TipVisit } from "@/lib/emith-tips";

const EmithTipCard = lazy(() =>
  import("@/components/tips/EmithTipCard").then((m) => ({ default: m.EmithTipCard })),
);

/** How long after the page opens the card comes in, so it never lands with the first paint. */
const ARRIVE_MS = 1200;
/** Nothing lies over the page where the learner listens and speaks: the tip waits for another page. */
const BUSY_PAGE = "/shadowing";
/** An admin's corner announcement holds the card back while it is on screen. */
const CORNER_BUSY = ".ritax-in, dialog.uz-cookies[open]";

/**
 * Mounted once for the whole site, beside the cookie banner. For a signed-in member who answered
 * the cookie banner on an earlier visit, shows Emith's tip card in the banner's corner on every
 * visit until its × (see src/lib/emith-tips.ts). It waits on the same pages as the banner, while
 * «Cookie settings» has the banner open, and while an announcement sits in the corner. The card's
 * code and look are fetched only when it shows.
 */
export function EmithTipsGate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, loading } = useAuth();
  // The cookie choice as the site opened: one made on this visit counts from the next visit.
  const consentAtOpen = useRef<boolean | null>(null);
  const [visit, setVisit] = useState<TipVisit | null>(null);
  const [arrived, setArrived] = useState(false);
  const [cookieOpen, setCookieOpen] = useState(false);
  const [cornerBusy, setCornerBusy] = useState(false);

  useEffect(() => {
    if (consentAtOpen.current === null) consentAtOpen.current = getConsent() !== null;
    const id = window.setTimeout(() => setArrived(true), ARRIVE_MS);
    const onOpen = () => setCookieOpen(true);
    const onChosen = () => setCookieOpen(false);
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    window.addEventListener(CONSENT_EVENT, onChosen);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
      window.removeEventListener(CONSENT_EVENT, onChosen);
    };
  }, []);

  // The visit begins once the sign-in is known.
  useEffect(() => {
    if (loading || visit) return;
    const { session, local } = browserStores();
    setVisit(
      beginVisit(session, local, {
        signedIn: !!user,
        consentStored: consentAtOpen.current ?? getConsent() !== null,
      }),
    );
  }, [loading, user, visit]);

  const wanted =
    arrived &&
    !!user &&
    !!visit?.show &&
    !visit.closed &&
    !cookieOpen &&
    pathname !== BUSY_PAGE &&
    bannerMayShow(pathname);

  // Something else in the corner (an announcement, the cookie banner): look again shortly.
  useEffect(() => {
    if (!wanted) return;
    const look = () => setCornerBusy(!!document.querySelector(CORNER_BUSY));
    look();
    const id = window.setInterval(look, 2000);
    return () => window.clearInterval(id);
  }, [wanted]);

  if (!wanted || cornerBusy || !visit) return null;
  return (
    <Suspense fallback={null}>
      <EmithTipCard
        tip={visit.tip}
        onClose={() => {
          const { session } = browserStores();
          setVisit(closeVisit(session));
        }}
        onNext={() => {
          const { session, local } = browserStores();
          setVisit(nextTip(session, local));
        }}
      />
    </Suspense>
  );
}
