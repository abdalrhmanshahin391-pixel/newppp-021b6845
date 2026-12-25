// Emith at the top of the home page's library (Dec 2026, the owner's request; she took the place of a
// cup of tea on two books). In a French general's hat, coat and cape she stands on a pile of books, A1
// to C1, and reads; a gust takes her cape and she catches her hat (emith-film/summit.ts draws her).
// Her place is kept from the start; she is fetched when the library is near, comes in when it is on
// the screen, and stops when it is not. Reduced motion gets one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";

/** White paper and Uzywa's blue on the library's black; her hat and boots are the page's own black. */
const PAINT: Record<Fill, string> = {
  ink: "#0c0c10",
  bg: "#fafaf8",
  blue: "#3c82f6",
  white: "#f5f5f7",
  sky: "#9dbcff",
  mist: "#7d7d88",
};
/** Seconds in which the books pile up and she springs up on them. */
const COME_IN = 1.7;
/** Milliseconds between two pictures: a calm film, so 30 a second at most. */
const STEP = 30;

export function EmithLibraryFilm() {
  const art = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = art.current;
    const group = lines.current;
    if (!svg || !group) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;

    const start = async () => {
      const { summitFilm } = await import("@/components/rita/emith-film/summit");
      if (gone) return;
      const film = summitFilm();
      const paint = painter(group, PAINT);
      svg.dataset.film = "on";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        paint(film.scene(film.still));
        return;
      }
      let clock = 0;
      let last = 0;
      const tick = (now: number) => {
        request = requestAnimationFrame(tick);
        const step = last ? now - last : 0;
        if (last && step < STEP) return;
        last = now;
        clock += Math.min(step, 100) / 1000;
        // The pen's wobble, about nine times a second.
        const seed = Math.floor(clock * 8.7) % 6;
        paint(film.scene(Math.max(0, clock - COME_IN), seed, Math.min(1, clock / COME_IN)));
      };
      watch = new IntersectionObserver(
        (entries) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entries[entries.length - 1].isIntersecting) request = requestAnimationFrame(tick);
        },
        { threshold: 0.25 },
      );
      watch.observe(svg);
    };

    // If the drawing can't be fetched, the library is just its words and its books.
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        near.disconnect();
        start().catch(() => undefined);
      },
      { rootMargin: "900px 0px" },
    );
    near.observe(svg);
    return () => {
      gone = true;
      near.disconnect();
      watch?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
    };
  }, []);

  return (
    <svg
      ref={art}
      className="uz-hl-emith"
      viewBox="-234 -426 452 568"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={lines} />
    </svg>
  );
}
