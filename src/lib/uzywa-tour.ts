// The tour of Uzywa (Dec 2026): a full-screen set of slides that explains the site, opened from
// the thin strip above the header, from «Resources» and from the phone menu. Anything can open it
// with openUzywaTour(); TourStrip listens and loads the slides only then.

export const TOUR_OPEN_EVENT = "uz:open-tour";
const STRIP_KEY = "uz-tour-strip-closed-v1";
const SEEN_KEY = "uz-tour-seen-v1";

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
