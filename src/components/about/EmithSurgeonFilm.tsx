// Emith on the About page (Dec 2026, the owner's request): a surgeon in scrubs, whole and standing,
// who operates on a hard book (emith-film/operation.ts draws her). Her place is kept from the first
// paint; she is fetched after the words, draws herself in, then plays her round again and again. She
// stops when she is off the screen, and reduced motion gets one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";

const PAINT: Record<Fill, string> = {
  ink: "#121117",
  bg: "#fff",
  blue: "#3c82f6",
  white: "#fff",
  sky: "#9dbcff",
  mist: "#d5e2fc",
};
/** Seconds she takes to draw herself in. */
const DRAW_IN = 2;
/** Milliseconds between two pictures: 30 a second at most. */
const STEP = 30;

export function EmithSurgeonFilm() {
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
      const { operationFilm } = await import("@/components/rita/emith-film/operation");
      if (gone) return;
      const film = operationFilm();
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
        paint(film.scene(Math.max(0, clock - DRAW_IN), seed, Math.min(1, clock / DRAW_IN)));
      };
      watch = new IntersectionObserver(
        (entries) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entries[entries.length - 1].isIntersecting) request = requestAnimationFrame(tick);
        },
        { threshold: 0.2 },
      );
      watch.observe(svg);
    };
    // If the drawing can't be fetched, the page is just its words and pictures.
    start().catch(() => undefined);
    return () => {
      gone = true;
      watch?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
    };
  }, []);

  return (
    <svg
      ref={art}
      className="uz-ab-emith"
      viewBox="-244 -486 508 500"
      role="img"
      aria-label="Emith, dressed as a surgeon, operates on a book: she takes a knot out of the page and stitches it closed"
      focusable="false"
    >
      <g ref={lines} />
    </svg>
  );
}
