// What a book shows while it opens (Dec 2026, the owner's request): the sign-in page's black
// background, its field of white marks with rings opening out (SplashField), here from an open
// white book in the middle whose page turns slowly, and a faint line under it that shows how far
// the opening is (styles in book-opening.css). The words are there for screen readers only.
//
// The route puts the reader underneath once the book is ready and this screen has had its moment
// (MIN_MS, so a fast book still shows it); then one last ring opens out, the book grows a little
// as the screen fades away, and `onGone` lets the route drop it.
import { useEffect, useRef, useState } from "react";
import { SplashField } from "@/components/language/SplashField";
import "./book-opening.css";

/** The least time the screen shows, from when it first appears. */
const MIN_MS = 2200;
const MIN_REDUCED_MS = 900;
/** The page settles and the book draws near, then the screen fades. */
const SETTLE_MS = 450;
const FADE_MS = 650;
/** A ring opens out from the book every this many seconds while it loads (as on sign-in). */
const RING_EVERY_S = 2.6;

export function BookOpening({
  ar,
  title,
  status,
  share = null,
  rtlBook = false,
  ready = false,
  onReveal,
  onGone,
}: {
  /** The screen's own words in Arabic (else English). */
  ar: boolean;
  title: string;
  status: string;
  /** How much of the file has come, 0..1, when that is known. */
  share?: number | null;
  /** An Arabic book turns its page from the other side. */
  rtlBook?: boolean;
  /** The book is ready to be read. */
  ready?: boolean;
  /** The screen's moment is over and the book is ready: put the reader underneath now. */
  onReveal?: () => void;
  /** The screen has faded away. */
  onGone?: () => void;
}) {
  const [shownAt] = useState(() => Date.now());
  const [phase, setPhase] = useState<"wait" | "settle" | "fade">("wait");
  const callbacks = useRef({ onReveal, onGone });
  callbacks.current = { onReveal, onGone };
  const stage = useRef<HTMLDivElement>(null);
  // The field moves all the time, so it stays away when motion is turned down (black only).
  const [still] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (!ready || phase !== "wait") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const left = Math.max(0, (reduced ? MIN_REDUCED_MS : MIN_MS) - (Date.now() - shownAt));
    const timer = window.setTimeout(() => {
      callbacks.current.onReveal?.();
      setPhase("settle");
    }, left);
    return () => window.clearTimeout(timer);
  }, [ready, phase, shownAt]);

  useEffect(() => {
    if (phase === "settle") {
      const timer = window.setTimeout(() => setPhase("fade"), SETTLE_MS);
      return () => window.clearTimeout(timer);
    }
    if (phase === "fade") {
      const timer = window.setTimeout(() => callbacks.current.onGone?.(), FADE_MS);
      return () => window.clearTimeout(timer);
    }
  }, [phase]);

  const known = share !== null && share > 0 && share < 1;

  return (
    <div
      className={`bov${phase !== "wait" ? " is-ready" : ""}${phase === "fade" ? " is-gone" : ""}`}
      dir={ar ? "rtl" : "ltr"}
      aria-busy={phase === "wait"}
    >
      {!still && (
        <SplashField
          origin={stage}
          quiet={stage}
          tone="white"
          ringEvery={RING_EVERY_S}
          answered={phase !== "wait"}
        />
      )}
      <div className="bov-center">
        <div ref={stage} className="bov-stage" aria-hidden="true">
          <div className={`bov-book${rtlBook ? " is-rtl" : ""}`}>
            <div className="bov-left" />
            <div className="bov-right" />
            <div className="bov-leaf">
              <div className="bov-face bov-page" />
              <div className="bov-face bov-page is-back" />
            </div>
          </div>
        </div>
        <span className={`bov-bar${known ? "" : " is-wait"}`} aria-hidden="true">
          <span style={known ? { transform: `scaleX(${share})` } : undefined} />
        </span>
        <p className="bov-sr" role="status">
          {title ? `${title}. ${status}` : status}
        </p>
      </div>
    </div>
  );
}
