/**
 * The way back from Google, kept apart from the network call in `google-sign-in.ts` so it can be
 * tested on its own. The trip to Google leaves the page, so where to go afterwards is kept in
 * sessionStorage, and `AuthReturn` finishes the journey once the person is back and signed in.
 */

const RETURN_KEY = "uzywa-google-return";
const PROBLEM_KEY = "uzywa-google-problem";
/** Older builds kept the next page under this key; it is cleared so it can never be followed. */
const OLD_RETURN_KEY = "rita-auth-next";
/** A trip to Google that has not come back after this long is forgotten. */
const RETURN_TTL_MS = 15 * 60 * 1000;
const DEFAULT_NEXT = "/learn";

export type GoogleProblem = "cancelled" | "popup" | "preview" | "offline" | "failed";

/** Only a path on this site is followed after sign-in; anything else goes to the learning page. */
export function safeNext(next?: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_NEXT;
  }
  return next;
}

/** Turns whatever went wrong into one of a few plain reasons the page can explain. */
export function googleProblemFrom(error: unknown): GoogleProblem {
  const text = (error instanceof Error ? error.message : String(error ?? "")).toLowerCase();
  if (text.includes("cancel") || text.includes("access_denied")) return "cancelled";
  if (text.includes("popup")) return "popup";
  if (text.includes("preview")) return "preview";
  if (
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    text.includes("fetch") ||
    text.includes("network")
  ) {
    return "offline";
  }
  return "failed";
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberTrip(next: string) {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(OLD_RETURN_KEY);
    store.setItem(RETURN_KEY, JSON.stringify({ next, at: Date.now() }));
  } catch {
    /* Private mode with storage full: the person simply lands on the learning page. */
  }
}

export function forgetTrip() {
  const store = storage();
  try {
    store?.removeItem(RETURN_KEY);
    store?.removeItem(OLD_RETURN_KEY);
  } catch {
    /* nothing to clean */
  }
}

/** Where a fresh, unexpired trip to Google wanted to end up, or null when there is none. */
export function pendingGoogleReturn(): string | null {
  const store = storage();
  if (!store) return null;
  try {
    store.removeItem(OLD_RETURN_KEY);
    const raw = store.getItem(RETURN_KEY);
    if (!raw) return null;
    const trip = JSON.parse(raw) as { next?: unknown; at?: unknown };
    if (typeof trip.at !== "number" || Date.now() - trip.at > RETURN_TTL_MS) {
      store.removeItem(RETURN_KEY);
      return null;
    }
    return safeNext(typeof trip.next === "string" ? trip.next : null);
  } catch {
    forgetTrip();
    return null;
  }
}

/** Ends the trip: the next page has been reached or the sign-in did not happen. */
export function finishGoogleReturn() {
  forgetTrip();
}

/** Leaves a reason for the sign-in page to show after an unsuccessful trip to Google. */
export function leaveGoogleProblem(problem: GoogleProblem) {
  try {
    storage()?.setItem(PROBLEM_KEY, problem);
  } catch {
    /* the page just opens without the note */
  }
}

/** Reads, once, the reason a trip to Google did not sign the person in. */
export function takeGoogleProblem(): GoogleProblem | null {
  const store = storage();
  if (!store) return null;
  try {
    const value = store.getItem(PROBLEM_KEY);
    store.removeItem(PROBLEM_KEY);
    return value === "cancelled" ||
      value === "popup" ||
      value === "preview" ||
      value === "offline" ||
      value === "failed"
      ? value
      : null;
  } catch {
    return null;
  }
}

/** The error Google or the sign-in service put in the address when it sent the person back. */
export function googleErrorInAddress(location: Pick<Location, "search" | "hash">): string | null {
  const read = (part: string) => {
    const params = new URLSearchParams(part.replace(/^[?#]/, ""));
    return params.get("error_description") ?? params.get("error");
  };
  return read(location.search) ?? read(location.hash);
}
