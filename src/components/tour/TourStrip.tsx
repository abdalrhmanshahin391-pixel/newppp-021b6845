import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  closeStrip,
  markAutoOpened,
  mayAutoOpen,
  openUzywaTour,
  stripClosed,
  TOUR_OPEN_EVENT,
} from "@/lib/uzywa-tour";
import "./tour-strip.css";

const UzywaTour = lazy(() => import("./UzywaTour").then((m) => ({ default: m.UzywaTour })));

/**
 * The thin ink strip above the header that invites a visitor to the tour. It comes in after the
 * page has drawn and the sign-in is known. A signed-out visitor sees it on every visit, and its ×
 * hides it only for that visit; a signed-in member keeps it until they press its ×. «Resources»
 * and the phone menu still open the tour after that.
 */
export function TourStrip({ arabic }: { arabic: boolean }) {
  const [shown, setShown] = useState(false);
  const { user, loading } = useAuth();
  const signedIn = !!user;
  useEffect(() => {
    if (loading) return;
    if (stripClosed(signedIn)) {
      setShown(false);
      return;
    }
    const id = window.setTimeout(() => setShown(true), 400);
    return () => window.clearTimeout(id);
  }, [loading, signedIn]);

  return (
    <div className="uz-tour-strip" data-shown={shown} dir={arabic ? "rtl" : "ltr"}>
      <div className="uz-tour-strip-clip" inert={!shown || undefined}>
        <div className="uz-tour-strip-row">
          <button type="button" className="uz-tour-strip-open" onClick={openUzywaTour}>
            <span className="uz-tour-strip-cube" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="uz-tour-strip-text uz-tour-strip-long">
              {arabic
                ? "جديد على يوزيوا؟ خذ جولة بدقيقة"
                : "New to Uzywa? Take the one-minute tour"}
            </span>
            <span className="uz-tour-strip-text uz-tour-strip-short">
              {arabic ? "جولة بيوزيوا بدقيقة" : "Uzywa in one minute"}
            </span>
            <span className="uz-tour-strip-go">
              {arabic ? "افتح الجولة" : "Open the tour"}
              <span aria-hidden="true">{arabic ? " ←" : " →"}</span>
            </span>
          </button>
          <button
            type="button"
            className="uz-tour-strip-close"
            aria-label={arabic ? "إخفاء" : "Hide"}
            onClick={() => {
              closeStrip(signedIn);
              setShown(false);
            }}
          >
            <X size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** How long a signed-out visitor sees the page before the tour opens by itself. */
const AUTO_OPEN_MS = 2000;

/**
 * Mounted once for the whole site: opens the tour whenever anything asks for it, and by itself for
 * a signed-out visitor two seconds after the site opens, once per visit.
 */
export function TourLauncher() {
  const [open, setOpen] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const { user, loading } = useAuth();
  const signedOut = !loading && !user;
  useEffect(() => {
    if (!signedOut || open) return;
    const id = window.setTimeout(() => {
      if (!mayAutoOpen(window.location.pathname)) return;
      markAutoOpened();
      openUzywaTour();
    }, AUTO_OPEN_MS);
    return () => window.clearTimeout(id);
  }, [signedOut, open]);
  useEffect(() => {
    const onOpen = () => {
      returnTo.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(TOUR_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(TOUR_OPEN_EVENT, onOpen);
  }, []);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <UzywaTour
        onClose={() => {
          setOpen(false);
          const back = returnTo.current;
          if (back && back.isConnected) requestAnimationFrame(() => back.focus());
        }}
      />
    </Suspense>
  );
}
