// The tour of Uzywa (Dec 2026): a square window of slides over the page that explains the site,
// opened from the thin strip above the header, from «Resources» and from the phone menu, and once
// by itself for a signed-out visitor two seconds after the page opens. Anything can open it with
// openUzywaTour(); TourLauncher listens and loads the slides only then.

export const TOUR_OPEN_EVENT = "uz:open-tour";
const STRIP_KEY = "uz-tour-strip-closed-v1";
const SEEN_KEY = "uz-tour-seen-v1";
const AUTO_KEY = "uz-tour-auto-v1";

export function openUzywaTour() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TOUR_OPEN_EVENT));
}

function read(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function write(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    /* private mode: the strip simply shows again next time */
  }
}

/** The strip stays shut once its × was pressed or the tour was seen to its last slide. */
export const stripClosed = () => read(STRIP_KEY) || read(SEEN_KEY);
export const closeStrip = () => write(STRIP_KEY);
export const markTourSeen = () => write(SEEN_KEY);

/** Pages where the tour never opens by itself: signing in, paying, legal text, the admin. */
const QUIET_PAGES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/checkout",
  "/locked",
  "/join",
  "/admin",
  "/privacy-policy",
  "/refund-policy",
  "/terms",
  "/share",
];

/**
 * A signed-out visitor sees the tour open by itself once in this browser: not after they closed
 * the strip or watched the tour, not on the quiet pages, and not over another open window.
 */
export function mayAutoOpen(pathname: string) {
  if (read(AUTO_KEY) || stripClosed()) return false;
  if (
    QUIET_PAGES.some(
      (p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "."),
    )
  )
    return false;
  return !document.querySelector("dialog[open]");
}
export const markAutoOpened = () => write(AUTO_KEY);
