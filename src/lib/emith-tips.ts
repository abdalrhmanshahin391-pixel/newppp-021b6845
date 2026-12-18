// Emith's tips (Dec 2026, the owner's request): for a signed-in member who already answered the
// cookie banner on an earlier visit, a small black card in the banner's corner shows one light tip
// from Emith on every visit: about Emith, the site's tools, staying safe and reviewing.
//
// A visit is one stay on the site in this tab: it begins when the site is opened and ends when the
// tab or browser is closed. Its record is kept in session storage, so moving between pages or
// reloading keeps the same tip, and the × hides the card until the site is opened again (owner,
// 18 Dec 2026). Whether the card shows is settled once, when the visit begins: a member who was
// not signed in, or had not answered the cookie banner yet, when they opened the site sees no tips
// until their next visit. Each visit that shows the card moves on to the next tip, so a member
// sees them all in turn.

/** How many tips there are: the length of EMITH_TIPS in emith-tips-content.ts. */
export const TIP_COUNT = 16;

/** This visit's record: which tip it shows, whether the card shows at all, and its ×. */
export type TipVisit = { tip: number; show: boolean; closed: boolean };

type KeyStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const VISIT_KEY = "uz-emith-tip-visit-v1";
export const NEXT_KEY = "uz-emith-tip-next-v1";

// When storage is blocked (some private windows) the visit lives in this page's memory instead.
let memoryVisit: TipVisit | null = null;
let memoryNext = 0;

function read(store: KeyStore | null, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function write(store: KeyStore | null, key: string, value: string) {
  try {
    store?.setItem(key, value);
  } catch {
    /* blocked: the page's memory holds it */
  }
}

/** Reads a stored visit; anything broken counts as no visit yet. */
export function parseVisit(raw: string | null, count = TIP_COUNT): TipVisit | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<TipVisit>;
    if (typeof v.tip !== "number" || !Number.isInteger(v.tip) || v.tip < 0) return null;
    return { tip: v.tip % count, show: v.show === true, closed: v.closed === true };
  } catch {
    return null;
  }
}

/** The visit under way, if it has begun. */
export function currentVisit(session: KeyStore | null): TipVisit | null {
  return parseVisit(read(session, VISIT_KEY)) ?? memoryVisit;
}

function saveVisit(session: KeyStore | null, visit: TipVisit) {
  memoryVisit = visit;
  write(session, VISIT_KEY, JSON.stringify(visit));
}

function takeNext(local: KeyStore | null, count: number) {
  const stored = Number.parseInt(read(local, NEXT_KEY) ?? "", 10);
  const at = Number.isInteger(stored) && stored >= 0 ? stored : memoryNext;
  const tip = at % count;
  memoryNext = tip + 1;
  write(local, NEXT_KEY, String(tip + 1));
  return tip;
}

/**
 * Begins the visit once the sign-in is known, or returns the one already under way. The card shows
 * on this visit only for someone signed in when the site opened who had answered the cookie banner
 * before (`consentStored`); only such a visit moves on to the next tip.
 */
export function beginVisit(
  session: KeyStore | null,
  local: KeyStore | null,
  {
    signedIn,
    consentStored,
    count = TIP_COUNT,
  }: {
    signedIn: boolean;
    consentStored: boolean;
    count?: number;
  },
): TipVisit {
  const existing = currentVisit(session);
  if (existing) return existing;
  const show = signedIn && consentStored;
  const visit: TipVisit = { tip: show ? takeNext(local, count) : 0, show, closed: false };
  saveVisit(session, visit);
  return visit;
}

/** The ×: hidden until the site is opened again. */
export function closeVisit(session: KeyStore | null): TipVisit | null {
  const visit = currentVisit(session);
  if (!visit) return null;
  const closed = { ...visit, closed: true };
  saveVisit(session, closed);
  return closed;
}

/** «Next tip»: shows the next one now, and the visit after starts after it. */
export function nextTip(
  session: KeyStore | null,
  local: KeyStore | null,
  count = TIP_COUNT,
): TipVisit | null {
  const visit = currentVisit(session);
  if (!visit) return null;
  const moved = { ...visit, tip: takeNext(local, count) };
  saveVisit(session, moved);
  return moved;
}

/** Browser stores, or null where the page has none (the server, a blocked window). */
export function browserStores(): { session: KeyStore | null; local: KeyStore | null } {
  if (typeof window === "undefined") return { session: null, local: null };
  const pick = (name: "sessionStorage" | "localStorage") => {
    try {
      return window[name] as KeyStore;
    } catch {
      return null;
    }
  };
  return { session: pick("sessionStorage"), local: pick("localStorage") };
}

/** For tests: forget what the page's memory holds. */
export function resetTipMemory() {
  memoryVisit = null;
  memoryNext = 0;
}
