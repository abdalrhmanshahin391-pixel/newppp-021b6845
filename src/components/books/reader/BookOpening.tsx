// What a book shows while it opens (Dec 2026, the owner's request): a calm black-and-white screen
// with an open book whose page turns, Uzywa's cube in white looking over it, Emith (in greys)
// standing beside it, the book's title and how far the opening is (styles in book-opening.css).
//
// The route puts the reader underneath once the book is ready and this screen has had its moment
// (MIN_MS, so a fast book still shows it); then Emith cheers, the words fade, the screen fades
// away, and `onGone` lets the route drop it.
import { useEffect, useRef, useState } from "react";
import type { OrbLevels } from "@/components/rita-live/VoiceOrb";
import { RitaCube } from "@/components/rita-study/RitaCube";
import "./book-opening.css";

/** The least time the screen shows, from when it first appears. */
const MIN_MS = 2200;
const MIN_REDUCED_MS = 900;
/** Emith, from the home page's pictures (white sticker edge, shown in greys here). */
const EMITH_THINK = "/media/home/emith/emith-think.webp";
const EMITH_CHEER = "/media/home/emith/emith-cheer.webp";
/** Emith cheers and the words fade, then the screen fades. */
const SETTLE_MS = 750;
const FADE_MS = 600;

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
  const levels = useRef<OrbLevels>({ input: 0, output: 0 });
  const callbacks = useRef({ onReveal, onGone });
  callbacks.current = { onReveal, onGone };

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
      <div className="bov-center">
        <div className="bov-scene" aria-hidden="true">
          <div className="bov-emith">
            <img
              src={EMITH_THINK}
              alt=""
              decoding="async"
              className={phase === "wait" ? "" : "is-hidden"}
            />
            <img
              src={EMITH_CHEER}
              alt=""
              decoding="async"
              className={phase === "wait" ? "is-hidden" : ""}
            />
          </div>
          <div className="bov-reading">
            <div className="bov-cube">
              <RitaCube levelsRef={levels} mode="thinking" label="" active={phase === "wait"} />
            </div>
            <div className="bov-stage">
              <div className={`bov-book${rtlBook ? " is-rtl" : ""}`}>
                <div className="bov-left" />
                <div className="bov-right" />
                <div className="bov-leaf">
                  <div className="bov-face bov-page" />
                  <div className="bov-face bov-page is-back" />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="bov-words">
          {title && (
            <p className="bov-title" dir="auto">
              {title}
            </p>
          )}
          <div className="bov-status">
            <span role="status">{status}</span>
            <span className={`bov-bar${known ? "" : " is-wait"}`} aria-hidden="true">
              <span style={known ? { transform: `scaleX(${share})` } : undefined} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
