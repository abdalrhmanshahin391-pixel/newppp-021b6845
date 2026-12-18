import { lazy, Suspense, useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { bannerMayShow, CONSENT_OPEN_EVENT, currentConsent } from "@/lib/cookie-consent";

const CookieBanner = lazy(() =>
  import("@/components/cookies/CookieBanner").then((m) => ({ default: m.CookieBanner })),
);

/**
 * Mounted once for the whole site. Shows the cookie banner to a visitor who has not chosen yet
 * (not on the checkout, the reactivation screen, the admin or the full-screen study and call
 * pages), and again whenever the footer's «Cookie settings» asks. The banner's code and look are
 * fetched only when it shows, so pages for people who already chose download nothing extra.
 */
export function CookieConsentGate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [needed, setNeeded] = useState(false);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    setNeeded(currentConsent() === null);
    const onOpen = () => setReopened(true);
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
  }, []);

  const shown = reopened || (needed && bannerMayShow(pathname));
  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <CookieBanner
        onDone={() => {
          setNeeded(false);
          setReopened(false);
        }}
      />
    </Suspense>
  );
}
