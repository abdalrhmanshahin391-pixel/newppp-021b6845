// The tour of Uzywa (Dec 2026): a square window of slides over the page that explains the site,
// opened from the thin strip above the header, from «Resources» and from the phone menu, and by
// itself for a signed-out visitor two seconds after the page opens. Anything can open it with
// openUzywaTour(); TourLauncher listens and loads the slides only then.
//
// A signed-out visitor sees the strip and the tour on every visit (owner, 18 Dec 2026): closing
// either hides it only while they stay on the site, so the choice is kept in this page's memory and
// a new visit (opening the site again, or reloading it) shows both again. A signed-in member keeps
// the strip until they press its ×, remembered in this browser, and never gets the tour by itself.

export const TOUR_OPEN_EVENT = "uz:open-tour";
const STRIP_KEY = "uz-tour-strip-closed-v1";
const SEEN_KEY = "uz-tour-seen-v1";

/** This visit only: gone when the site is opened again or reloaded. */
let stripClosedThisVisit = false;
let autoOpenedThisVisit = false;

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

/**
 * Whether the strip stays hidden: for anyone, after its × on this visit; for a signed-in member,
 * also after its × on an earlier visit in this browser.
 */
export const stripClosed = (signedIn: boolean) =>
  stripClosedThisVisit || (signedIn && read(STRIP_KEY));
/** The × on the strip: hidden for this visit, and for good only for a signed-in member. */
export function closeStrip(signedIn: boolean) {
  stripClosedThisVisit = true;
  if (signedIn) write(STRIP_KEY);
}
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
  "/copyright",
  "/contact",
  "/share",
];

/**
 * A signed-out visitor sees the tour open by itself once per visit: not after they closed the
 * strip on this visit, not on the quiet pages, and not over another open window. The cookie banner
 * does not count: it is a small card at the bottom, and the tour opens above it.
 */
export function mayAutoOpen(pathname: string) {
  if (autoOpenedThisVisit || stripClosedThisVisit) return false;
  if (
    QUIET_PAGES.some(
      (p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "."),
    )
  )
    return false;
  return !document.querySelector("dialog[open]:not(.uz-cookies)");
}
export const markAutoOpened = () => {
  autoOpenedThisVisit = true;
};
