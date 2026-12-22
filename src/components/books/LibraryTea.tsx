// The library's calm top (Dec 2026, owner's pick): the sign-in page's black with its field of white
// marks, and in the middle a white cup of tea on two books, its steam rising slowly. The field rings
// out from the cup every few seconds and stays soft behind the words. Only the steam and the light
// under the cup move (opacity and transform); with reduced motion nothing moves.
import { forwardRef, type RefObject } from "react";
import { SplashField } from "@/components/language/SplashField";
import "./library-dark.css";

/** A ring opens out from the cup this often, in seconds (the sign-in welcome page's pace). */
const RING_EVERY_S = 2.6;

/** The field of white marks behind the library's top, passed to PageHero as `art`. */
export function LibraryField({
  cup,
  words,
}: {
  cup: RefObject<HTMLElement | null>;
  words: RefObject<HTMLElement | null>;
}) {
  return <SplashField origin={cup} quiet={words} tone="white" ringEvery={RING_EVERY_S} />;
}

/** The cup of tea on two books, drawn in white lines. Decorative. */
export const LibraryTea = forwardRef<HTMLSpanElement>(function LibraryTea(_, ref) {
  return (
    <span ref={ref} className="lt-tea" aria-hidden="true">
      <span className="lt-glow" />
      <svg viewBox="0 0 210 200" focusable="false">
        <ellipse className="lt-dim" cx="105" cy="186" rx="86" ry="6" />
        <rect className="lt-ln" x="28" y="150" width="150" height="26" rx="4" />
        <path className="lt-dim" d="M40 158h108M40 166h96" />
        <rect className="lt-ln" x="40" y="124" width="132" height="26" rx="4" />
        <path className="lt-dim" d="M52 132h92M52 140h104" />
        <ellipse className="lt-ln" cx="104" cy="118" rx="54" ry="7" />
        <path className="lt-ln" d="M68 72h72l-6 34a12 12 0 0 1-12 10H86a12 12 0 0 1-12-10z" />
        <ellipse className="lt-in" cx="104" cy="74" rx="34" ry="3" />
        <path className="lt-ln" d="M139 80c14-2 20 6 17 14s-11 11-19 9" />
        <g className="lt-steam">
          <path d="M90 60c-8-9 8-14 0-24" />
          <path d="M104 58c-8-10 8-16 0-28" />
          <path d="M118 60c-8-9 8-14 0-24" />
        </g>
      </svg>
    </span>
  );
});
