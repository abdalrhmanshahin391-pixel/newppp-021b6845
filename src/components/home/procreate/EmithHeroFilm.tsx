// Emith in the home page's first line, «Meet [Emith] Uzywa Ultra» (Dec 2026, the owner's request; she
// took the place of a small cube). She sits at her desk, drawn on the words' own line, and throws a
// paper plane that flies round the whole line and lands in her hair bun (emith-film/plane.ts). The
// words are the page's first paint, so she is fetched after them and draws herself into a place kept
// for her. She stops when she is off the screen; reduced motion gets one still picture.
import { useEffect, useRef } from "react";
import type { Fill } from "@/components/rita/emith-film/pen";
import { painter } from "@/components/rita/emith-film/play";

const PAINT: Record<Fill, string> = {
  ink: "#121117",
  bg: "#fff",
  blue: "#2b6df0",
  white: "#fff",
  sky: "#8fb2ff",
  mist: "#cfdfff",
};
/** Seconds she takes to draw herself in. */
const DRAW_IN = 1.5;
/** At this size (picture pixels to a drawing unit) her pen is as full as it was drawn; smaller, fuller. */
const FULL_SIZE = 0.55;

export function EmithHeroFilm({ active }: { active: boolean }) {
  const art = useRef<SVGSVGElement>(null);
  const lines = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = art.current;
    const group = lines.current;
    const words = svg?.parentElement;
    if (!svg || !group || !words) return;
    let gone = false;
    let request = 0;
    let watch: IntersectionObserver | undefined;
    let size: ResizeObserver | undefined;
    // If the drawing can't be fetched, the line is just its words; the page itself works as ever.
    void import("@/components/rita/emith-film/plane").then(
      ({ planeFilm }) => {
        if (gone) return;
        const paint = painter(group, PAINT);
        let film = planeFilm();
        let thick = 1;
        let clock = 0;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const measure = () => {
          const box = svg.getBoundingClientRect();
          const line = words.getBoundingClientRect();
          const scale = box.width / film.box[2];
          if (!scale) return;
          const pen = Math.min(1.2, Math.max(1, Math.round((FULL_SIZE / scale) * 20) / 20));
          if (pen !== thick) film = planeFilm((thick = pen));
          const middle = box.left - film.box[0] * scale;
          film.fly({ left: (line.left - middle) / scale, right: (line.right - middle) / scale });
        };
        const draw = () => {
          if (still) return paint(film.scene(film.still));
          // The pen's wobble, about nine times a second.
          const seed = Math.floor(clock * 8.7) % 6;
          const intro = Math.min(1, clock / DRAW_IN);
          paint(film.scene(Math.max(0, clock - DRAW_IN), seed, intro));
        };
        measure();
        draw();
        svg.dataset.film = "on";
        size = new ResizeObserver(() => {
          measure();
          draw();
        });
        size.observe(words);
        if (still) return;

        let last = 0;
        let cost = 5;
        const tick = (now: number) => {
          request = requestAnimationFrame(tick);
          const step = last ? now - last : 0;
          // A slow device draws half the pictures at the same speed: the page comes first.
          if (last && step < (cost > 9 ? 30 : 12)) return;
          last = now;
          clock += Math.min(step, 100) / 1000;
          const from = performance.now();
          draw();
          cost += (performance.now() - from - cost) * 0.08;
        };
        // She plays only while she is on the screen, and goes on from where she was.
        watch = new IntersectionObserver(([entry]) => {
          cancelAnimationFrame(request);
          last = 0;
          if (entry.isIntersecting) request = requestAnimationFrame(tick);
        });
        watch.observe(svg);
      },
      () => undefined,
    );
    return () => {
      gone = true;
      watch?.disconnect();
      size?.disconnect();
      cancelAnimationFrame(request);
      group.replaceChildren();
      delete svg.dataset.film;
    };
  }, [active]);

  return (
    <svg
      ref={art}
      className="uz-ultra-emith"
      viewBox="-90 -194 186 197"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={lines} />
    </svg>
  );
}
