// The visitor's cookie choice (Dec 2026). Uzywa itself only keeps what it needs to work (the
// sign-in, the language, settings and progress on this device, the payment page's own cookies while paying),
// and none of that waits for this choice. The choice is for anything optional added later, such as
// visit statistics: such a script must start through whenOptionalAllowed(), so it never runs
// before Accept and stops being added after Decline.
//
// The choice is kept in this browser's local storage, the same way the site keeps its other
// settings, and a «Cookie settings» button in the footer opens the banner again to change it.
// A signed-out visitor is asked again on every visit (owner, 18 Dec 2026); the answer given on
// this visit is the one that counts for it, ahead of any stored one.

export type CookieChoice = "accepted" | "declined";

export const CONSENT_KEY = "uz-cookie-consent-v1";
/** Fired on window when the choice changes; detail is the new choice. */
export const CONSENT_EVENT = "uz:cookie-consent";
/** Fired on window to open the banner again (the footer's «Cookie settings»). */
export const CONSENT_OPEN_EVENT = "uz:open-cookie-settings";

type Stored = { choice: CookieChoice; at: string };

/** Reads a stored value; anything unknown or broken counts as no choice yet. */
export function parseConsent(raw: string | null): CookieChoice | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    return value.choice === "accepted" || value.choice === "declined" ? value.choice : null;
  } catch {
    return null;
  }
}

export function getConsent(): CookieChoice | null {
  if (typeof window === "undefined") return null;
  try {
    return parseConsent(window.localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

/** Saves the choice and tells the page. If storage is blocked the choice holds for this visit. */
export function setConsent(choice: CookieChoice, now = new Date()) {
  if (typeof window === "undefined") return;
  memory = choice;
  try {
    const value: Stored = { choice, at: now.toISOString() };
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
  } catch {
    /* private mode: the banner simply asks again next visit */
  }
  window.dispatchEvent(new CustomEvent<CookieChoice>(CONSENT_EVENT, { detail: choice }));
}

/** The choice for this visit: one made on this visit, otherwise the stored one. */
let memory: CookieChoice | null = null;
export const currentConsent = () => memory ?? getConsent();
/** Whether the visitor has answered the banner on this visit (opening the site again resets it). */
export const answeredThisVisit = () => memory !== null;

export const optionalAllowed = () => currentConsent() === "accepted";

/**
 * Runs `start` once optional cookies are allowed: at once if they already are, otherwise when the
 * visitor presses Accept. Returns a function that stops waiting.
 */
export function whenOptionalAllowed(start: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (optionalAllowed()) {
    start();
    return () => {};
  }
  const onChange = (event: Event) => {
    if ((event as CustomEvent<CookieChoice>).detail !== "accepted") return;
    window.removeEventListener(CONSENT_EVENT, onChange);
    start();
  };
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

export function openCookieSettings() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

/** Pages where the banner waits: signing in, paying and the full-screen working surfaces. */
const QUIET_PAGES = ["/checkout", "/locked", "/admin", "/rita-live", "/rita-study"];

export function bannerMayShow(pathname: string) {
  return !QUIET_PAGES.some(
    (p) => pathname === p || pathname.startsWith(p + "/") || pathname.startsWith(p + "."),
  );
}
