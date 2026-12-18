import { lazy, Suspense, useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import {
  answeredThisVisit,
  bannerMayShow,
  CONSENT_OPEN_EVENT,
  currentConsent,
} from "@/lib/cookie-consent";

const CookieBanner = lazy(() =>
  import("@/components/cookies/CookieBanner").then((m) => ({ default: m.CookieBanner })),
);

/**
 * Mounted once for the whole site. A signed-out visitor sees the cookie banner on every visit
 * until they answer it on that visit (owner, 18 Dec 2026); a signed-in member sees it only while
 * no choice is stored in this browser. It waits on the checkout, the reactivation screen, the
 * admin and the full-screen study and call pages, and comes again whenever the footer's «Cookie
 * settings» asks. The banner's code and look are fetched only when it shows.
 */
export function CookieConsentGate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, loading } = useAuth();
  const [answered, setAnswered] = useState(true);
  const [hasChoice, setHasChoice] = useState(true);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    setAnswered(answeredThisVisit());
    setHasChoice(currentConsent() !== null);
    const onOpen = () => setReopened(true);
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
  }, []);

  const needed = !loading && !answered && (!user || !hasChoice);
  const shown = reopened || (needed && bannerMayShow(pathname));
  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <CookieBanner
        showChoice={reopened}
        onDone={() => {
          setAnswered(true);
          setHasChoice(true);
          setReopened(false);
        }}
      />
    </Suspense>
  );
}
